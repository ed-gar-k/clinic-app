-- Wardline: initial schema
--
-- Multi-tenant model: every business row carries clinic_id. A user can belong to one or
-- more clinics through clinic_members; row-level security only returns rows for clinics
-- the signed-in user is a member of. Cross-clinic references are impossible because
-- child tables use composite foreign keys on (id, clinic_id).
--
-- Run once in the Supabase SQL Editor, or with `supabase db push`.

------------------------------------------------------------------------------------------
-- Types
------------------------------------------------------------------------------------------

create type public.staff_role as enum ('admin', 'doctor', 'nurse', 'reception', 'billing');
create type public.appointment_status as enum ('booked', 'checked_in', 'in_room', 'done', 'no_show', 'cancelled');
create type public.invoice_state as enum ('draft', 'issued', 'void');
create type public.payment_method as enum ('insurance', 'card', 'cash', 'bank');

------------------------------------------------------------------------------------------
-- Clinics and users
------------------------------------------------------------------------------------------

create table public.clinics (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  location    text,
  currency    char(3) not null default 'USD',
  tax_rate    numeric(5, 2) not null default 0 check (tax_rate between 0 and 30),
  created_at  timestamptz not null default now()
);

-- One row per auth user, created automatically on sign-up (see handle_new_user).
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  created_at  timestamptz not null default now()
);

-- Which clinics a user works at, and their role there. This is what RLS checks.
create table public.clinic_members (
  clinic_id   uuid not null references public.clinics (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        public.staff_role not null default 'reception',
  created_at  timestamptz not null default now(),
  primary key (clinic_id, user_id)
);
create index clinic_members_user_idx on public.clinic_members (user_id);

------------------------------------------------------------------------------------------
-- Clinical and billing data
------------------------------------------------------------------------------------------

create table public.patients (
  id                   uuid primary key default gen_random_uuid(),
  clinic_id            uuid not null references public.clinics (id) on delete cascade,
  mrn                  text not null,
  first_name           text not null,
  last_name            text not null,
  dob                  date not null,
  sex                  text not null check (sex in ('female', 'male', 'other', 'unknown')),
  phone                text,
  email                text,
  blood_type           text,
  allergies            jsonb not null default '[]'::jsonb,
  insurance            text,
  primary_provider_id  uuid,
  status               text not null default 'active' check (status in ('active', 'inactive')),
  created_at           timestamptz not null default now(),
  unique (clinic_id, mrn),
  unique (id, clinic_id),
  -- The primary doctor must work at the same clinic.
  foreign key (clinic_id, primary_provider_id)
    references public.clinic_members (clinic_id, user_id) on delete set null (primary_provider_id)
);
create index patients_clinic_name_idx on public.patients (clinic_id, last_name, first_name);

create table public.appointments (
  id            uuid primary key default gen_random_uuid(),
  clinic_id     uuid not null references public.clinics (id) on delete cascade,
  patient_id    uuid not null,
  provider_id   uuid,
  starts_at     timestamptz not null,
  duration_min  integer not null check (duration_min between 5 and 480),
  visit_type    text not null,
  status        public.appointment_status not null default 'booked',
  reason        text not null default '',
  created_at    timestamptz not null default now(),
  unique (id, clinic_id),
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete cascade,
  foreign key (clinic_id, provider_id)
    references public.clinic_members (clinic_id, user_id) on delete set null (provider_id)
);
create index appointments_clinic_start_idx on public.appointments (clinic_id, starts_at);
create index appointments_patient_idx on public.appointments (patient_id);

create table public.invoices (
  id              uuid primary key default gen_random_uuid(),
  clinic_id       uuid not null references public.clinics (id) on delete cascade,
  number          text not null,
  patient_id      uuid not null,
  provider_id     uuid,
  appointment_id  uuid,
  state           public.invoice_state not null default 'draft',
  issue_date      date not null default current_date,
  due_date        date not null default (current_date + 30),
  tax_rate        numeric(5, 2) not null default 0 check (tax_rate between 0 and 30),
  notes           text not null default '',
  created_by      uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (clinic_id, number),
  unique (id, clinic_id),
  check (due_date >= issue_date),
  -- Patients with invoices can't be deleted; mark them inactive instead. (NO ACTION rather
  -- than RESTRICT so deleting a whole clinic, which cascades to both, still works.)
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id) on delete no action,
  foreign key (appointment_id, clinic_id)
    references public.appointments (id, clinic_id) on delete set null (appointment_id),
  foreign key (clinic_id, provider_id)
    references public.clinic_members (clinic_id, user_id) on delete set null (provider_id)
);
create index invoices_clinic_issue_idx on public.invoices (clinic_id, issue_date desc);
create index invoices_patient_idx on public.invoices (patient_id);

-- Money is stored as integer cents everywhere.
create table public.invoice_line_items (
  id           uuid primary key default gen_random_uuid(),
  clinic_id    uuid not null references public.clinics (id) on delete cascade,
  invoice_id   uuid not null,
  position     integer not null default 0,
  code         text not null default '',
  description  text not null check (length(trim(description)) > 0),
  quantity     integer not null default 1 check (quantity > 0),
  unit_cents   integer not null check (unit_cents >= 0),
  taxable      boolean not null default false,
  foreign key (invoice_id, clinic_id) references public.invoices (id, clinic_id) on delete cascade
);
create index invoice_line_items_invoice_idx on public.invoice_line_items (invoice_id, position);

create table public.invoice_payments (
  id            uuid primary key default gen_random_uuid(),
  clinic_id     uuid not null references public.clinics (id) on delete cascade,
  invoice_id    uuid not null,
  paid_on       date not null default current_date,
  amount_cents  integer not null check (amount_cents > 0),
  method        public.payment_method not null,
  reference     text not null default '',
  created_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  foreign key (invoice_id, clinic_id) references public.invoices (id, clinic_id) on delete no action
);
create index invoice_payments_invoice_idx on public.invoice_payments (invoice_id);

------------------------------------------------------------------------------------------
-- Helper functions used by policies
--
-- SECURITY DEFINER so they can read clinic_members without recursing into its own RLS.
-- Policies call them as `(select fn())` so Postgres evaluates them once per query.
------------------------------------------------------------------------------------------

create function public.my_clinic_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select clinic_id from public.clinic_members where user_id = (select auth.uid())
$$;

create function public.has_clinic_role(target_clinic uuid, roles public.staff_role[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.clinic_members
    where clinic_id = target_clinic and user_id = (select auth.uid()) and role = any (roles)
  )
$$;

revoke execute on function public.my_clinic_ids() from public, anon;
revoke execute on function public.has_clinic_role(uuid, public.staff_role[]) from public, anon;
grant execute on function public.my_clinic_ids() to authenticated;
grant execute on function public.has_clinic_role(uuid, public.staff_role[]) to authenticated;

------------------------------------------------------------------------------------------
-- Row-level security
------------------------------------------------------------------------------------------

alter table public.clinics            enable row level security;
alter table public.profiles           enable row level security;
alter table public.clinic_members     enable row level security;
alter table public.patients           enable row level security;
alter table public.appointments       enable row level security;
alter table public.invoices           enable row level security;
alter table public.invoice_line_items enable row level security;
alter table public.invoice_payments   enable row level security;

-- Signed-out visitors get nothing, even if a policy is later written too loosely.
revoke all on all tables in schema public from anon;

-- Clinics: members can read; admins can edit settings. Creating one goes through create_clinic().
create policy "Members read their clinics" on public.clinics
  for select to authenticated using (id in (select public.my_clinic_ids()));
create policy "Admins update their clinic" on public.clinics
  for update to authenticated
  using (public.has_clinic_role(id, array['admin']::public.staff_role[]))
  with check (public.has_clinic_role(id, array['admin']::public.staff_role[]));

-- Profiles: you see yourself and colleagues; you can only rename yourself.
create policy "Read own and colleague profiles" on public.profiles
  for select to authenticated using (
    id = (select auth.uid())
    or exists (
      select 1 from public.clinic_members m
      where m.user_id = profiles.id and m.clinic_id in (select public.my_clinic_ids())
    )
  );
create policy "Update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- Memberships: members see the staff list; only admins add, change or remove staff.
create policy "Members read clinic staff" on public.clinic_members
  for select to authenticated using (clinic_id in (select public.my_clinic_ids()));
create policy "Admins add staff" on public.clinic_members
  for insert to authenticated
  with check (public.has_clinic_role(clinic_id, array['admin']::public.staff_role[]));
create policy "Admins change staff roles" on public.clinic_members
  for update to authenticated
  using (public.has_clinic_role(clinic_id, array['admin']::public.staff_role[]))
  with check (public.has_clinic_role(clinic_id, array['admin']::public.staff_role[]));
create policy "Admins remove staff" on public.clinic_members
  for delete to authenticated
  using (public.has_clinic_role(clinic_id, array['admin']::public.staff_role[]));

-- Patients, appointments, invoices, line items, payments: any member of the row's clinic
-- can read and write. `with check` stops rows being created in, or moved to, another clinic.
do $$
declare t text;
begin
  foreach t in array array['patients', 'appointments', 'invoices', 'invoice_line_items', 'invoice_payments'] loop
    execute format(
      'create policy "Clinic members read" on public.%I for select to authenticated
         using (clinic_id in (select public.my_clinic_ids()))', t);
    execute format(
      'create policy "Clinic members insert" on public.%I for insert to authenticated
         with check (clinic_id in (select public.my_clinic_ids()))', t);
    execute format(
      'create policy "Clinic members update" on public.%I for update to authenticated
         using (clinic_id in (select public.my_clinic_ids()))
         with check (clinic_id in (select public.my_clinic_ids()))', t);
  end loop;
end $$;

-- Deletes are narrower.
create policy "Admins delete patients" on public.patients
  for delete to authenticated using (public.has_clinic_role(clinic_id, array['admin']::public.staff_role[]));
create policy "Clinic members delete appointments" on public.appointments
  for delete to authenticated using (clinic_id in (select public.my_clinic_ids()));
create policy "Only draft invoices can be deleted" on public.invoices
  for delete to authenticated using (clinic_id in (select public.my_clinic_ids()) and state = 'draft');
create policy "Clinic members delete line items" on public.invoice_line_items
  for delete to authenticated using (clinic_id in (select public.my_clinic_ids()));
create policy "Admin and billing staff delete payments" on public.invoice_payments
  for delete to authenticated
  using (public.has_clinic_role(clinic_id, array['admin', 'billing']::public.staff_role[]));

------------------------------------------------------------------------------------------
-- Invoice integrity
------------------------------------------------------------------------------------------

-- Issued invoices are immutable apart from voiding; void is final. Links to staff and
-- appointments may still be cleared (ON DELETE SET NULL) when those rows are removed.
create function public.guard_invoice_changes()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.state = 'draft' then
    return new;
  end if;
  if old.state = 'void' and new.state <> 'void' then
    raise exception 'Invoice % is void and can''t be reopened', old.number;
  end if;
  if old.state = 'issued' and new.state = 'draft' then
    raise exception 'Invoice % is issued and can''t go back to draft', old.number;
  end if;
  if (new.patient_id, new.number, new.issue_date, new.due_date, new.tax_rate, new.clinic_id, new.notes)
     is distinct from (old.patient_id, old.number, old.issue_date, old.due_date, old.tax_rate, old.clinic_id, old.notes) then
    raise exception 'Invoice % is % and can''t be edited. Void it and issue a new one', old.number, old.state;
  end if;
  return new;
end $$;

create trigger invoices_guard before update on public.invoices
  for each row execute function public.guard_invoice_changes();

-- Line items can only change while their invoice is a draft.
create function public.guard_line_items()
returns trigger language plpgsql set search_path = ''
as $$
declare inv_state public.invoice_state;
begin
  select state into inv_state from public.invoices where id = coalesce(new.invoice_id, old.invoice_id);
  -- inv_state is null when the whole invoice is being deleted (cascade), which only drafts allow.
  if inv_state is not null and inv_state <> 'draft' then
    raise exception 'Line items are locked once an invoice is issued';
  end if;
  return coalesce(new, old);
end $$;

create trigger invoice_line_items_guard before insert or update or delete on public.invoice_line_items
  for each row execute function public.guard_line_items();

-- Payments only go on issued invoices.
create function public.guard_payments()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if (select state from public.invoices where id = new.invoice_id) <> 'issued' then
    raise exception 'Payments can only be recorded on issued invoices';
  end if;
  return new;
end $$;

create trigger invoice_payments_guard before insert or update on public.invoice_payments
  for each row execute function public.guard_payments();

-- Totals and payment status, computed the same way as lib/billing.ts.
-- security_invoker makes the view obey the caller's RLS on the underlying tables.
create view public.invoice_summaries with (security_invoker = true) as
select
  i.*,
  t.subtotal_cents,
  t.taxable_cents,
  t.tax_cents,
  t.subtotal_cents + t.tax_cents                                as total_cents,
  coalesce(p.paid_cents, 0)                                     as paid_cents,
  t.subtotal_cents + t.tax_cents - coalesce(p.paid_cents, 0)    as balance_cents,
  case
    when i.state = 'void'  then 'void'
    when i.state = 'draft' then 'draft'
    when t.subtotal_cents + t.tax_cents - coalesce(p.paid_cents, 0) <= 0 then 'paid'
    when i.due_date < current_date then 'overdue'
    when coalesce(p.paid_cents, 0) > 0 then 'partial'
    else 'unpaid'
  end                                                           as status
from public.invoices i
cross join lateral (
  select
    coalesce(sum(l.quantity * l.unit_cents), 0)::bigint                                   as subtotal_cents,
    coalesce(sum(l.quantity * l.unit_cents) filter (where l.taxable), 0)::bigint          as taxable_cents,
    round(coalesce(sum(l.quantity * l.unit_cents) filter (where l.taxable), 0) * i.tax_rate / 100)::bigint as tax_cents
  from public.invoice_line_items l
  where l.invoice_id = i.id
) t
left join lateral (
  select sum(amount_cents)::bigint as paid_cents from public.invoice_payments where invoice_id = i.id
) p on true;

revoke all on public.invoice_summaries from anon;
grant select on public.invoice_summaries to authenticated;

------------------------------------------------------------------------------------------
-- Sign-up and onboarding
------------------------------------------------------------------------------------------

-- Every new auth user gets a profile. Clinic access is granted separately (never from
-- sign-up metadata, which the user controls).
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Lets a signed-in user start a new clinic and become its admin.
create function public.create_clinic(clinic_name text, clinic_location text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to create a clinic';
  end if;
  insert into public.clinics (name, location) values (clinic_name, clinic_location) returning id into new_id;
  insert into public.clinic_members (clinic_id, user_id, role) values (new_id, auth.uid(), 'admin');
  return new_id;
end $$;

revoke execute on function public.create_clinic(text, text) from public, anon;
grant execute on function public.create_clinic(text, text) to authenticated;
