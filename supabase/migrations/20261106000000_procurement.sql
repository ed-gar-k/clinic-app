-- Wardline: procurement and inventory
--
-- Run after 20261105120000_billing_rpcs.sql (SQL Editor, or `supabase db push`).
--
--   suppliers               The clinic's supplier list, with delivery lead times.
--   products                The clinic's product catalogue. Each product carries this clinic's
--                           reorder point and minimum order quantity.
--   stock_batches           What's on the shelf: one row per batch of a product, with expiry.
--   stock_movements         Append-only ledger of every change to a batch: receipts, dispensing,
--                           count corrections and write-offs. Dispensing history comes from here.
--   purchase_orders (+lines) draft → approved → sent → received, or cancelled before receipt.
--
-- Clinic isolation works exactly like Billing: every row carries clinic_id, composite foreign
-- keys keep references inside one clinic, and RLS only returns rows for the caller's clinics.
--
-- Stock tables are read-only to the API. Stock only changes through the SECURITY DEFINER
-- functions at the end of this file, which check clinic membership themselves and always
-- write the batch and its ledger entry together, so the two can't drift apart.

------------------------------------------------------------------------------------------
-- Types
------------------------------------------------------------------------------------------

create type public.po_state as enum ('draft', 'approved', 'sent', 'received', 'cancelled');
create type public.stock_movement_kind as enum ('receipt', 'dispense', 'adjustment', 'write_off');

------------------------------------------------------------------------------------------
-- Tables
------------------------------------------------------------------------------------------

create table public.suppliers (
  id              uuid primary key default gen_random_uuid(),
  clinic_id       uuid not null references public.clinics (id) on delete cascade,
  name            text not null check (length(trim(name)) > 0),
  contact_name    text not null default '',
  email           text not null default '',
  phone           text not null default '',
  -- Days from sending an order to it arriving. Used by the reorder suggestions.
  lead_time_days  integer not null default 7 check (lead_time_days between 0 and 180),
  notes           text not null default '',
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  unique (clinic_id, name),
  unique (id, clinic_id)
);

create table public.products (
  id                   uuid primary key default gen_random_uuid(),
  clinic_id            uuid not null references public.clinics (id) on delete cascade,
  sku                  text not null check (length(trim(sku)) > 0),
  name                 text not null check (length(trim(name)) > 0),
  -- The unit stock is counted and dispensed in: tablet, vial, box...
  unit                 text not null default 'unit' check (length(trim(unit)) > 0),
  category             text not null default '',
  default_supplier_id  uuid,
  -- Latest purchase cost per unit, in cents. Updated when a delivery is received.
  unit_cost_cents      integer not null default 0 check (unit_cost_cents >= 0),
  -- Reorder when usable stock plus stock on order falls to this level.
  reorder_point        integer not null default 0 check (reorder_point >= 0),
  -- Smallest quantity worth ordering (pack size, supplier minimum).
  reorder_quantity     integer not null default 0 check (reorder_quantity >= 0),
  -- Off for things like gloves that have no expiry date.
  tracks_expiry        boolean not null default true,
  active               boolean not null default true,
  created_at           timestamptz not null default now(),
  unique (clinic_id, sku),
  unique (id, clinic_id),
  foreign key (default_supplier_id, clinic_id)
    references public.suppliers (id, clinic_id) on delete set null (default_supplier_id)
);
create index products_clinic_name_idx on public.products (clinic_id, name);

create table public.stock_batches (
  id               uuid primary key default gen_random_uuid(),
  clinic_id        uuid not null references public.clinics (id) on delete cascade,
  product_id       uuid not null,
  batch_no         text not null check (length(trim(batch_no)) > 0),
  -- null only for products that don't track expiry. Usable through the end of this day.
  expiry_date      date,
  quantity         integer not null check (quantity >= 0),
  unit_cost_cents  integer not null default 0 check (unit_cost_cents >= 0),
  received_on      date not null default current_date,
  created_at       timestamptz not null default now(),
  unique (id, clinic_id),
  unique (product_id, batch_no),
  -- Products with stock history can't be deleted; mark them inactive instead.
  foreign key (product_id, clinic_id) references public.products (id, clinic_id) on delete no action
);
create index stock_batches_clinic_expiry_idx on public.stock_batches (clinic_id, expiry_date) where quantity > 0;

create table public.purchase_orders (
  id             uuid primary key default gen_random_uuid(),
  clinic_id      uuid not null references public.clinics (id) on delete cascade,
  number         text not null,
  supplier_id    uuid not null,
  state          public.po_state not null default 'draft',
  order_date     date not null default current_date,
  expected_date  date,
  notes          text not null default '',
  -- Stamped by guard_purchase_orders(); callers can't set these.
  created_by     uuid default auth.uid() references public.profiles (id) on delete set null,
  approved_by    uuid references public.profiles (id) on delete set null,
  approved_at    timestamptz,
  sent_at        timestamptz,
  received_by    uuid references public.profiles (id) on delete set null,
  received_at    timestamptz,
  cancelled_at   timestamptz,
  created_at     timestamptz not null default now(),
  unique (clinic_id, number),
  unique (id, clinic_id),
  check (expected_date is null or expected_date >= order_date),
  foreign key (supplier_id, clinic_id) references public.suppliers (id, clinic_id) on delete no action
);
create index purchase_orders_clinic_date_idx on public.purchase_orders (clinic_id, order_date desc);

create table public.purchase_order_lines (
  id                 uuid primary key default gen_random_uuid(),
  clinic_id          uuid not null references public.clinics (id) on delete cascade,
  po_id              uuid not null,
  position           integer not null default 0,
  product_id         uuid not null,
  quantity           integer not null check (quantity between 1 and 1000000),
  unit_cost_cents    integer not null check (unit_cost_cents between 0 and 100000000),
  -- Filled in when the order is received. Can be less (short delivery) or more than ordered.
  received_quantity  integer check (received_quantity >= 0),
  unique (po_id, product_id),
  foreign key (po_id, clinic_id) references public.purchase_orders (id, clinic_id) on delete cascade,
  foreign key (product_id, clinic_id) references public.products (id, clinic_id) on delete no action
);
create index purchase_order_lines_product_idx on public.purchase_order_lines (product_id);

create table public.stock_movements (
  id           uuid primary key default gen_random_uuid(),
  clinic_id    uuid not null references public.clinics (id) on delete cascade,
  product_id   uuid not null,
  batch_id     uuid not null,
  kind         public.stock_movement_kind not null,
  -- Signed: positive adds stock, negative removes it.
  quantity     integer not null check (quantity <> 0),
  reason       text not null default '',
  po_id        uuid,
  occurred_at  timestamptz not null default now(),
  created_by   uuid default auth.uid() references public.profiles (id) on delete set null,
  check (
    (kind = 'receipt' and quantity > 0)
    or (kind in ('dispense', 'write_off') and quantity < 0)
    or kind = 'adjustment'
  ),
  foreign key (product_id, clinic_id) references public.products (id, clinic_id) on delete no action,
  foreign key (batch_id, clinic_id) references public.stock_batches (id, clinic_id) on delete no action,
  foreign key (po_id, clinic_id) references public.purchase_orders (id, clinic_id) on delete no action
);
create index stock_movements_product_kind_idx on public.stock_movements (product_id, kind, occurred_at desc);
create index stock_movements_batch_idx on public.stock_movements (batch_id);

------------------------------------------------------------------------------------------
-- Row-level security
------------------------------------------------------------------------------------------

alter table public.suppliers            enable row level security;
alter table public.products             enable row level security;
alter table public.stock_batches        enable row level security;
alter table public.stock_movements      enable row level security;
alter table public.purchase_orders      enable row level security;
alter table public.purchase_order_lines enable row level security;

-- Signed-out visitors get nothing (new tables pick up Supabase's default grants).
revoke all on public.suppliers, public.products, public.stock_batches, public.stock_movements,
  public.purchase_orders, public.purchase_order_lines from anon;

do $$
declare t text;
begin
  -- Any member of the row's clinic can read.
  foreach t in array array['suppliers', 'products', 'stock_batches', 'stock_movements', 'purchase_orders', 'purchase_order_lines'] loop
    execute format(
      'create policy "Clinic members read" on public.%I for select to authenticated
         using (clinic_id in (select public.my_clinic_ids()))', t);
  end loop;
  -- Catalogue and orders: any member can write. `with check` stops rows being created in,
  -- or moved to, another clinic. Order state changes are policed by guard_purchase_orders().
  foreach t in array array['suppliers', 'products', 'purchase_orders', 'purchase_order_lines'] loop
    execute format(
      'create policy "Clinic members insert" on public.%I for insert to authenticated
         with check (clinic_id in (select public.my_clinic_ids()))', t);
    execute format(
      'create policy "Clinic members update" on public.%I for update to authenticated
         using (clinic_id in (select public.my_clinic_ids()))
         with check (clinic_id in (select public.my_clinic_ids()))', t);
  end loop;
end $$;

-- Deletes are narrower. Suppliers and products that have been used are kept by their
-- foreign keys anyway; deactivate them instead.
create policy "Admins delete suppliers" on public.suppliers
  for delete to authenticated using (public.has_clinic_role(clinic_id, array['admin']::public.staff_role[]));
create policy "Admins delete products" on public.products
  for delete to authenticated using (public.has_clinic_role(clinic_id, array['admin']::public.staff_role[]));
create policy "Only draft purchase orders can be deleted" on public.purchase_orders
  for delete to authenticated using (clinic_id in (select public.my_clinic_ids()) and state = 'draft');
create policy "Clinic members delete order lines" on public.purchase_order_lines
  for delete to authenticated using (clinic_id in (select public.my_clinic_ids()));

-- Stock is read-only through the API; see the stock functions below.
revoke insert, update, delete, truncate on public.stock_batches, public.stock_movements from authenticated;

------------------------------------------------------------------------------------------
-- Purchase order workflow
------------------------------------------------------------------------------------------

-- draft → approved → sent → received. approved can go back to draft for changes, and
-- anything not yet received can be cancelled. Only clinic admins approve. Receiving only
-- happens through receive_purchase_order(), which also books the stock in.
create function public.guard_purchase_orders()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.state <> 'draft' then
      raise exception 'New purchase orders start as drafts';
    end if;
    new.approved_by := null; new.approved_at := null; new.sent_at := null;
    new.received_by := null; new.received_at := null; new.cancelled_at := null;
    return new;
  end if;

  if (new.clinic_id, new.number) is distinct from (old.clinic_id, old.number) then
    raise exception 'A purchase order''s number and clinic can''t be changed';
  end if;

  -- Audit stamps are only ever set below.
  new.created_by := old.created_by;
  new.approved_by := old.approved_by; new.approved_at := old.approved_at;
  new.sent_at := old.sent_at;
  new.received_by := old.received_by; new.received_at := old.received_at;
  new.cancelled_at := old.cancelled_at;

  if new.state is distinct from old.state then
    if not (
      (old.state = 'draft'    and new.state in ('approved', 'cancelled'))
      or (old.state = 'approved' and new.state in ('draft', 'sent', 'cancelled'))
      or (old.state = 'sent'     and new.state in ('received', 'cancelled'))
    ) then
      raise exception 'Purchase order % is % and can''t be marked %', old.number, old.state, new.state;
    end if;

    case new.state
      when 'approved' then
        if not public.has_clinic_role(old.clinic_id, array['admin']::public.staff_role[]) then
          raise exception 'Only a clinic administrator can approve purchase orders';
        end if;
        if not exists (select 1 from public.purchase_order_lines l where l.po_id = old.id) then
          raise exception 'Add at least one product before approving';
        end if;
        new.approved_by := auth.uid(); new.approved_at := now();
      when 'draft' then
        new.approved_by := null; new.approved_at := null;
      when 'sent' then
        new.sent_at := now();
      when 'received' then
        if current_setting('wardline.receiving', true) is distinct from old.id::text then
          raise exception 'Use Receive delivery to receive purchase order %', old.number;
        end if;
        new.received_by := auth.uid(); new.received_at := now();
      when 'cancelled' then
        new.cancelled_at := now();
    end case;
  end if;

  if old.state <> 'draft' and (new.supplier_id, new.order_date) is distinct from (old.supplier_id, old.order_date) then
    raise exception 'Purchase order % is % and its supplier and order date are locked', old.number, old.state;
  end if;
  if old.state in ('received', 'cancelled') and (new.expected_date, new.notes) is distinct from (old.expected_date, old.notes) then
    raise exception 'Purchase order % is closed and can''t be edited', old.number;
  end if;
  return new;
end $$;

create trigger purchase_orders_guard before insert or update on public.purchase_orders
  for each row execute function public.guard_purchase_orders();

-- Lines can only change while their order is a draft. The one exception is
-- receive_purchase_order() recording received quantities.
create function public.guard_purchase_order_lines()
returns trigger language plpgsql set search_path = ''
as $$
declare
  v_po    uuid := coalesce(new.po_id, old.po_id);
  v_state public.po_state;
begin
  select o.state into v_state from public.purchase_orders o where o.id = v_po;
  -- v_state is null when the whole order is being deleted (cascade).
  if v_state is null or v_state = 'draft' then
    if tg_op <> 'DELETE' then
      new.received_quantity := null;
    end if;
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE'
     and current_setting('wardline.receiving', true) = v_po::text
     and (new.po_id, new.product_id, new.quantity, new.unit_cost_cents, new.position)
         is not distinct from (old.po_id, old.product_id, old.quantity, old.unit_cost_cents, old.position) then
    return new;
  end if;
  raise exception 'Order lines are locked once a purchase order is approved';
end $$;

create trigger purchase_order_lines_guard before insert or update or delete on public.purchase_order_lines
  for each row execute function public.guard_purchase_order_lines();

-- Saves a draft and its lines in one transaction, allocating PO-YYYY-NNNNN numbers under a
-- per-clinic lock (the same approach as save_invoice_draft). With "approve": true it also
-- approves the order, which the guard trigger only allows for clinic admins.
--
-- payload:
-- {
--   "id": uuid | null, "clinic_id": uuid, "supplier_id": uuid,
--   "order_date": "YYYY-MM-DD", "expected_date": "YYYY-MM-DD" | null, "notes": text,
--   "approve": boolean,
--   "lines": [{ "product_id": uuid, "quantity": int, "unit_cost_cents": int }]
-- }
create function public.save_purchase_order(payload jsonb)
returns table (po_id uuid, po_number text)
language plpgsql security invoker set search_path = ''
as $$
#variable_conflict use_column
declare
  v_clinic  uuid := (payload ->> 'clinic_id')::uuid;
  v_id      uuid := nullif(payload ->> 'id', '')::uuid;
  v_date    date := coalesce(nullif(payload ->> 'order_date', '')::date, current_date);
  v_lines   jsonb := coalesce(payload -> 'lines', '[]'::jsonb);
  v_number  text;
  v_year    text;
  v_next    integer;
begin
  if v_clinic is null or v_clinic not in (select public.my_clinic_ids()) then
    raise exception 'You are not a member of this clinic' using errcode = '42501';
  end if;
  if (select count(*) <> count(distinct e ->> 'product_id') from jsonb_array_elements(v_lines) e) then
    raise exception 'Each product can only appear once on an order. Combine the quantities into one line';
  end if;

  if v_id is null then
    perform pg_advisory_xact_lock(hashtextextended('wardline.po_number:' || v_clinic::text, 0));
    v_year := to_char(v_date, 'YYYY');
    select coalesce(max(nullif(split_part(o.number, '-', 3), '')::integer), 0) + 1
      into v_next
      from public.purchase_orders o
     where o.clinic_id = v_clinic
       and o.number ~ ('^PO-' || v_year || '-[0-9]+$');
    v_number := 'PO-' || v_year || '-' || lpad(v_next::text, 5, '0');

    insert into public.purchase_orders (clinic_id, number, supplier_id, order_date, expected_date, notes)
    values (
      v_clinic, v_number,
      (payload ->> 'supplier_id')::uuid,
      v_date,
      nullif(payload ->> 'expected_date', '')::date,
      coalesce(payload ->> 'notes', '')
    )
    returning purchase_orders.id into v_id;
  else
    update public.purchase_orders o
       set supplier_id   = (payload ->> 'supplier_id')::uuid,
           order_date    = v_date,
           expected_date = nullif(payload ->> 'expected_date', '')::date,
           notes         = coalesce(payload ->> 'notes', '')
     where o.id = v_id and o.clinic_id = v_clinic and o.state = 'draft'
    returning o.number into v_number;
    if not found then
      raise exception 'Purchase order not found, or it is no longer a draft' using errcode = 'P0002';
    end if;
  end if;

  delete from public.purchase_order_lines l where l.po_id = v_id;
  insert into public.purchase_order_lines (clinic_id, po_id, position, product_id, quantity, unit_cost_cents)
  select v_clinic, v_id, (t.ord - 1)::integer,
         (t.line ->> 'product_id')::uuid,
         (t.line ->> 'quantity')::integer,
         (t.line ->> 'unit_cost_cents')::integer
    from jsonb_array_elements(v_lines) with ordinality as t(line, ord);

  if coalesce((payload ->> 'approve')::boolean, false) then
    update public.purchase_orders o set state = 'approved' where o.id = v_id;
  end if;

  return query select v_id, v_number;
end $$;

-- Creates several drafts in one transaction (the Suggested reorders page makes one per
-- supplier). Either all of them are created or none are.
create function public.create_purchase_orders(orders jsonb)
returns table (po_id uuid, po_number text)
language plpgsql security invoker set search_path = ''
as $$
declare o jsonb;
begin
  for o in select * from jsonb_array_elements(coalesce(orders, '[]'::jsonb)) loop
    return query select s.po_id, s.po_number from public.save_purchase_order(o - 'id' - 'approve') s;
  end loop;
end $$;

------------------------------------------------------------------------------------------
-- Stock changes
--
-- SECURITY DEFINER because the stock tables are read-only to the API. Each function checks
-- the caller's clinic membership itself, and reports "not found" for other clinics' rows so
-- their existence isn't leaked.
------------------------------------------------------------------------------------------

-- Internal: adds quantity to a batch, creating it if it's new. Not callable through the API.
create function public.stock_in(
  p_clinic uuid, p_product uuid, p_batch_no text, p_expiry date, p_quantity integer, p_unit_cost_cents integer
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_batch uuid;
begin
  insert into public.stock_batches as b (clinic_id, product_id, batch_no, expiry_date, quantity, unit_cost_cents)
  values (p_clinic, p_product, p_batch_no, p_expiry, p_quantity, p_unit_cost_cents)
  on conflict (product_id, batch_no) do update
    set quantity = b.quantity + excluded.quantity
    where b.expiry_date is not distinct from excluded.expiry_date
  returning b.id into v_batch;
  if v_batch is null then
    raise exception 'Batch % is already in stock with a different expiry date. Check the batch number and expiry', p_batch_no;
  end if;
  return v_batch;
end $$;

-- Checks a batch number and expiry date for stock coming in.
create function public.check_incoming_batch(p_name text, p_tracks_expiry boolean, p_batch_no text, p_expiry date)
returns void language plpgsql stable set search_path = ''
as $$
begin
  if p_batch_no is null or length(p_batch_no) = 0 then
    raise exception 'Enter the batch number for %', p_name;
  end if;
  if length(p_batch_no) > 60 then
    raise exception 'Batch numbers are limited to 60 characters';
  end if;
  if p_tracks_expiry and p_expiry is null then
    raise exception 'Enter the expiry date for % batch %', p_name, p_batch_no;
  end if;
  if p_expiry is not null and p_expiry < current_date then
    raise exception '% batch % expired on %. Expired stock can''t be booked in', p_name, p_batch_no, to_char(p_expiry, 'DD Mon YYYY');
  end if;
end $$;

-- Books in a delivery against a sent purchase order and marks it received.
--
-- p_lines: [{ "line_id": uuid, "quantity": int, "batch_no": text, "expiry_date": "YYYY-MM-DD" | null }]
-- Every line on the order needs an entry. A quantity of 0 records that the item didn't arrive.
create function public.receive_purchase_order(p_po_id uuid, p_lines jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_po      public.purchase_orders;
  v_line    record;
  v_in      jsonb;
  v_qty     integer;
  v_batch   uuid;
  v_no      text;
  v_expiry  date;
  v_total   integer := 0;
begin
  select * into v_po from public.purchase_orders o where o.id = p_po_id for update;
  if not found or v_po.clinic_id not in (select public.my_clinic_ids()) then
    raise exception 'Purchase order not found' using errcode = 'P0002';
  end if;
  if v_po.state <> 'sent' then
    raise exception 'Purchase order % is %. Only sent orders can be received', v_po.number, v_po.state;
  end if;

  perform set_config('wardline.receiving', p_po_id::text, true);

  for v_line in
    select l.id, l.product_id, l.unit_cost_cents, p.name, p.tracks_expiry
      from public.purchase_order_lines l
      join public.products p on p.id = l.product_id
     where l.po_id = p_po_id
     order by l.position
  loop
    select e into v_in from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) e where e ->> 'line_id' = v_line.id::text limit 1;
    if v_in is null then
      raise exception 'Enter how many % arrived (0 if none)', v_line.name;
    end if;
    v_qty := (v_in ->> 'quantity')::integer;
    if v_qty is null or v_qty < 0 or v_qty > 1000000 then
      raise exception 'Enter a valid received quantity for %', v_line.name;
    end if;

    if v_qty > 0 then
      v_no := trim(coalesce(v_in ->> 'batch_no', ''));
      v_expiry := nullif(v_in ->> 'expiry_date', '')::date;
      perform public.check_incoming_batch(v_line.name, v_line.tracks_expiry, v_no, v_expiry);
      v_batch := public.stock_in(v_po.clinic_id, v_line.product_id, v_no, v_expiry, v_qty, v_line.unit_cost_cents);
      insert into public.stock_movements (clinic_id, product_id, batch_id, kind, quantity, reason, po_id)
      values (v_po.clinic_id, v_line.product_id, v_batch, 'receipt', v_qty, 'Received on ' || v_po.number, p_po_id);
      update public.products p set unit_cost_cents = v_line.unit_cost_cents where p.id = v_line.product_id;
      v_total := v_total + v_qty;
    end if;

    update public.purchase_order_lines l set received_quantity = v_qty where l.id = v_line.id;
  end loop;

  if v_total = 0 then
    raise exception 'Nothing was received. Enter the quantities that arrived, or cancel the order';
  end if;

  update public.purchase_orders o set state = 'received' where o.id = p_po_id;
end $$;

-- Dispenses in-date stock, earliest expiry first (FEFO). Returns the quantity dispensed.
-- Fails without changing anything if there isn't enough in-date stock.
create function public.dispense_stock(p_product_id uuid, p_quantity integer, p_note text default '')
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  v_product   public.products;
  v_left      integer := p_quantity;
  v_take      integer;
  v_batch     record;
begin
  select * into v_product from public.products p where p.id = p_product_id;
  if not found or v_product.clinic_id not in (select public.my_clinic_ids()) then
    raise exception 'Product not found' using errcode = 'P0002';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 1000000 then
    raise exception 'Enter a quantity of 1 or more';
  end if;

  for v_batch in
    select b.id, b.quantity
      from public.stock_batches b
     where b.product_id = p_product_id
       and b.quantity > 0
       and (b.expiry_date is null or b.expiry_date >= current_date)
     order by b.expiry_date nulls last, b.received_on, b.created_at
       for update
  loop
    v_take := least(v_batch.quantity, v_left);
    update public.stock_batches b set quantity = b.quantity - v_take where b.id = v_batch.id;
    insert into public.stock_movements (clinic_id, product_id, batch_id, kind, quantity, reason)
    values (v_product.clinic_id, p_product_id, v_batch.id, 'dispense', -v_take, left(trim(coalesce(p_note, '')), 500));
    v_left := v_left - v_take;
    exit when v_left = 0;
  end loop;

  if v_left > 0 then
    raise exception 'Only % in-date % (unit: %) in stock. Nothing was dispensed',
      p_quantity - v_left, v_product.name, v_product.unit;
  end if;
  return p_quantity;
end $$;

-- Adds stock that didn't come from a purchase order: opening balances, stock found in a count.
create function public.add_stock(
  p_product_id uuid, p_batch_no text, p_expiry date, p_quantity integer, p_unit_cost_cents integer, p_reason text
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_product public.products;
  v_batch   uuid;
  v_no      text := trim(coalesce(p_batch_no, ''));
begin
  select * into v_product from public.products p where p.id = p_product_id;
  if not found or v_product.clinic_id not in (select public.my_clinic_ids()) then
    raise exception 'Product not found' using errcode = 'P0002';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 1000000 then
    raise exception 'Enter a quantity of 1 or more';
  end if;
  if p_unit_cost_cents is null or p_unit_cost_cents < 0 then
    raise exception 'Enter a valid unit cost';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Give a reason for adding stock outside a purchase order';
  end if;
  perform public.check_incoming_batch(v_product.name, v_product.tracks_expiry, v_no, p_expiry);

  v_batch := public.stock_in(v_product.clinic_id, p_product_id, v_no, p_expiry, p_quantity, p_unit_cost_cents);
  insert into public.stock_movements (clinic_id, product_id, batch_id, kind, quantity, reason)
  values (v_product.clinic_id, p_product_id, v_batch, 'adjustment', p_quantity, left(trim(p_reason), 500));
  return v_batch;
end $$;

-- Corrects one batch after a count ('adjustment', either direction) or removes damaged or
-- expired stock ('write_off', negative only). A reason is always required.
create function public.adjust_stock_batch(p_batch_id uuid, p_delta integer, p_kind public.stock_movement_kind, p_reason text)
returns integer language plpgsql security definer set search_path = ''
as $$
declare v_batch public.stock_batches;
begin
  select * into v_batch from public.stock_batches b where b.id = p_batch_id for update;
  if not found or v_batch.clinic_id not in (select public.my_clinic_ids()) then
    raise exception 'Batch not found' using errcode = 'P0002';
  end if;
  if p_kind not in ('adjustment', 'write_off') then
    raise exception 'Use Receive delivery or Dispense for that';
  end if;
  if p_delta is null or p_delta = 0 or abs(p_delta) > 1000000 then
    raise exception 'Enter a quantity other than zero';
  end if;
  if p_kind = 'write_off' and p_delta > 0 then
    raise exception 'A write-off removes stock';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Give a reason for this change';
  end if;
  if v_batch.quantity + p_delta < 0 then
    raise exception 'Batch % only has % left', v_batch.batch_no, v_batch.quantity;
  end if;

  update public.stock_batches b set quantity = b.quantity + p_delta where b.id = p_batch_id;
  insert into public.stock_movements (clinic_id, product_id, batch_id, kind, quantity, reason)
  values (v_batch.clinic_id, v_batch.product_id, p_batch_id, p_kind, p_delta, left(trim(p_reason), 500));
  return v_batch.quantity + p_delta;
end $$;

------------------------------------------------------------------------------------------
-- Stock levels and reorder suggestions
--
-- security_invoker makes both views obey the caller's RLS on the underlying tables.
------------------------------------------------------------------------------------------

-- One row per product: usable stock, expired stock waiting to be written off, the next
-- expiry, dispensing over the last 30 days, and what's already on order.
create view public.inventory_levels with (security_invoker = true) as
select
  p.id                              as product_id,
  p.clinic_id,
  p.sku,
  p.name,
  p.unit,
  p.category,
  p.default_supplier_id,
  p.unit_cost_cents,
  p.reorder_point,
  p.reorder_quantity,
  p.tracks_expiry,
  p.active,
  coalesce(s.on_hand, 0)::integer       as on_hand,
  coalesce(s.expired, 0)::integer       as expired_quantity,
  s.next_expiry,
  coalesce(s.stock_value, 0)::bigint    as stock_value_cents,
  coalesce(d.dispensed, 0)::integer     as dispensed_30d,
  coalesce(o.on_order, 0)::integer      as on_order,
  coalesce(o.in_draft, 0)::integer      as in_draft,
  sup.lead_time_days
from public.products p
left join lateral (
  select
    sum(b.quantity) filter (where b.expiry_date is null or b.expiry_date >= current_date)                  as on_hand,
    sum(b.quantity) filter (where b.expiry_date < current_date)                                            as expired,
    min(b.expiry_date) filter (where b.quantity > 0 and b.expiry_date >= current_date)                     as next_expiry,
    sum(b.quantity::bigint * b.unit_cost_cents) filter (where b.expiry_date is null or b.expiry_date >= current_date) as stock_value
  from public.stock_batches b
  where b.product_id = p.id
) s on true
left join lateral (
  select -sum(m.quantity) as dispensed
  from public.stock_movements m
  where m.product_id = p.id and m.kind = 'dispense' and m.occurred_at >= now() - interval '30 days'
) d on true
left join lateral (
  select
    sum(l.quantity) filter (where po.state in ('approved', 'sent')) as on_order,
    sum(l.quantity) filter (where po.state = 'draft')              as in_draft
  from public.purchase_order_lines l
  join public.purchase_orders po on po.id = l.po_id
  where l.product_id = p.id
) o on true
left join public.suppliers sup on sup.id = p.default_supplier_id;

-- Active products that need ordering. "Stock position" is usable stock plus approved and
-- sent orders (drafts aren't counted, but are shown so nobody orders twice).
--
--   below_reorder_point        position is at or below the product's reorder point
--   runs_out_before_delivery   at the last 30 days' rate, stock runs out before an order
--                              placed today would arrive (supplier lead time, default 7 days)
--   suggested_quantity         enough to be back at the reorder point with 30 days' use in
--                              hand once the order arrives, and never below the product's
--                              minimum order quantity
create view public.reorder_suggestions with (security_invoker = true) as
with x as (
  select
    l.*,
    l.on_hand + l.on_order               as stock_position,
    l.dispensed_30d / 30.0               as daily_use,
    coalesce(l.lead_time_days, 7)        as lead_days
  from public.inventory_levels l
  where l.active
)
select
  x.product_id,
  x.clinic_id,
  x.sku,
  x.name,
  x.unit,
  x.default_supplier_id,
  x.unit_cost_cents,
  x.on_hand,
  x.on_order,
  x.in_draft,
  x.reorder_point,
  x.reorder_quantity,
  x.dispensed_30d,
  round(x.daily_use, 2)                                            as daily_use,
  x.lead_days,
  case when x.daily_use > 0 then floor(x.on_hand / x.daily_use)::integer end as days_of_cover,
  (x.reorder_point > 0 and x.stock_position <= x.reorder_point)    as below_reorder_point,
  (x.stock_position < ceil(x.daily_use * x.lead_days))             as runs_out_before_delivery,
  greatest(
    x.reorder_quantity,
    x.reorder_point + ceil(x.daily_use * (x.lead_days + 30))::integer - x.stock_position,
    1
  )                                                                as suggested_quantity
from x
where (x.reorder_point > 0 and x.stock_position <= x.reorder_point)
   or x.stock_position < ceil(x.daily_use * x.lead_days);

revoke all on public.inventory_levels, public.reorder_suggestions from anon;
grant select on public.inventory_levels, public.reorder_suggestions to authenticated;

------------------------------------------------------------------------------------------
-- Function permissions
------------------------------------------------------------------------------------------

revoke execute on function public.stock_in(uuid, uuid, text, date, integer, integer) from public, anon, authenticated;
revoke execute on function public.check_incoming_batch(text, boolean, text, date) from public, anon, authenticated;

revoke execute on function public.save_purchase_order(jsonb) from public, anon;
revoke execute on function public.create_purchase_orders(jsonb) from public, anon;
revoke execute on function public.receive_purchase_order(uuid, jsonb) from public, anon;
revoke execute on function public.dispense_stock(uuid, integer, text) from public, anon;
revoke execute on function public.add_stock(uuid, text, date, integer, integer, text) from public, anon;
revoke execute on function public.adjust_stock_batch(uuid, integer, public.stock_movement_kind, text) from public, anon;

grant execute on function public.save_purchase_order(jsonb) to authenticated;
grant execute on function public.create_purchase_orders(jsonb) to authenticated;
grant execute on function public.receive_purchase_order(uuid, jsonb) to authenticated;
grant execute on function public.dispense_stock(uuid, integer, text) to authenticated;
grant execute on function public.add_stock(uuid, text, date, integer, integer, text) to authenticated;
grant execute on function public.adjust_stock_batch(uuid, integer, public.stock_movement_kind, text) to authenticated;
