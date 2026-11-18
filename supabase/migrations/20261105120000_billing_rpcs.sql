-- Wardline: billing write paths
--
-- Run after 20261105000000_init.sql (SQL Editor, or `supabase db push`). Safe to re-run.
--
-- 1. save_invoice_draft(): saves an invoice and its line items in one transaction, and
--    optionally issues it, so a failed save can never leave a half-written draft.
-- 2. Invoice numbers are allocated under a per-clinic lock, so two people creating
--    invoices at the same moment can't get the same number.
-- 3. The database, not just the UI, refuses overpayments and voiding an invoice that
--    has money on it.

------------------------------------------------------------------------------------------
-- Save (and optionally issue) a draft
------------------------------------------------------------------------------------------

-- Returns the invoice id and number.
--
-- payload:
-- {
--   "id": uuid | null,            -- null creates a new draft
--   "clinic_id": uuid,
--   "patient_id": uuid,
--   "provider_id": uuid | null,
--   "issue_date": "YYYY-MM-DD",
--   "due_date": "YYYY-MM-DD",
--   "tax_rate": number,
--   "notes": text,
--   "issue": boolean,             -- true: validate and mark issued in the same transaction
--   "lines": [{ "code": text, "description": text, "quantity": int, "unit_cents": int, "taxable": bool }]
-- }
--
-- SECURITY INVOKER: every statement runs as the caller, so the existing RLS policies and
-- integrity triggers still decide what's allowed.
drop function if exists public.save_invoice_draft(jsonb);
create function public.save_invoice_draft(payload jsonb)
returns table (invoice_id uuid, invoice_number text)
language plpgsql security invoker set search_path = ''
as $$
#variable_conflict use_column
declare
  v_clinic  uuid := (payload ->> 'clinic_id')::uuid;
  v_id      uuid := nullif(payload ->> 'id', '')::uuid;
  v_issue   date := coalesce((payload ->> 'issue_date')::date, current_date);
  v_number  text;
  v_year    text;
  v_next    integer;
  v_lines   integer;
  v_total   bigint;
begin
  if v_clinic is null or v_clinic not in (select public.my_clinic_ids()) then
    raise exception 'You are not a member of this clinic' using errcode = '42501';
  end if;

  if v_id is null then
    -- Serialise numbering per clinic for the rest of this transaction.
    perform pg_advisory_xact_lock(hashtextextended('wardline.invoice_number:' || v_clinic::text, 0));
    v_year := to_char(v_issue, 'YYYY');
    select coalesce(max(nullif(split_part(i.number, '-', 3), '')::integer), 0) + 1
      into v_next
      from public.invoices i
     where i.clinic_id = v_clinic
       and i.number ~ ('^INV-' || v_year || '-[0-9]+$');
    v_number := 'INV-' || v_year || '-' || lpad(v_next::text, 5, '0');

    insert into public.invoices (clinic_id, number, patient_id, provider_id, issue_date, due_date, tax_rate, notes)
    values (
      v_clinic, v_number,
      (payload ->> 'patient_id')::uuid,
      nullif(payload ->> 'provider_id', '')::uuid,
      v_issue,
      (payload ->> 'due_date')::date,
      coalesce((payload ->> 'tax_rate')::numeric, 0),
      coalesce(payload ->> 'notes', '')
    )
    returning invoices.id into v_id;
  else
    update public.invoices i
       set patient_id  = (payload ->> 'patient_id')::uuid,
           provider_id = nullif(payload ->> 'provider_id', '')::uuid,
           issue_date  = v_issue,
           due_date    = (payload ->> 'due_date')::date,
           tax_rate    = coalesce((payload ->> 'tax_rate')::numeric, 0),
           notes       = coalesce(payload ->> 'notes', '')
     where i.id = v_id and i.clinic_id = v_clinic and i.state = 'draft'
    returning i.number into v_number;
    if not found then
      raise exception 'Invoice not found, or it is no longer a draft' using errcode = 'P0002';
    end if;
  end if;

  -- Replace the line items wholesale; positions follow the order the editor sent.
  delete from public.invoice_line_items l where l.invoice_id = v_id;
  insert into public.invoice_line_items (clinic_id, invoice_id, position, code, description, quantity, unit_cents, taxable)
  select v_clinic, v_id, (t.ord - 1)::integer,
         coalesce(t.line ->> 'code', ''),
         t.line ->> 'description',
         (t.line ->> 'quantity')::integer,
         (t.line ->> 'unit_cents')::integer,
         coalesce((t.line ->> 'taxable')::boolean, false)
    from jsonb_array_elements(coalesce(payload -> 'lines', '[]'::jsonb)) with ordinality as t(line, ord);

  if coalesce((payload ->> 'issue')::boolean, false) then
    select count(*) into v_lines from public.invoice_line_items l where l.invoice_id = v_id;
    select s.total_cents into v_total from public.invoice_summaries s where s.id = v_id;
    if v_lines = 0 then
      raise exception 'Add at least one line item before issuing';
    end if;
    if coalesce(v_total, 0) <= 0 then
      raise exception 'The invoice total must be more than zero';
    end if;
    update public.invoices i set state = 'issued' where i.id = v_id;
  end if;

  return query select v_id, v_number;
end $$;

revoke execute on function public.save_invoice_draft(jsonb) from public, anon;
grant execute on function public.save_invoice_draft(jsonb) to authenticated;

------------------------------------------------------------------------------------------
-- Payments can't exceed what's owed
------------------------------------------------------------------------------------------

create or replace function public.guard_payments()
returns trigger language plpgsql set search_path = ''
as $$
declare
  v_state   public.invoice_state;
  v_balance bigint;
begin
  -- Lock the invoice so two payments recorded at once can't both fit the same balance.
  select i.state into v_state from public.invoices i where i.id = new.invoice_id for update;
  if v_state is distinct from 'issued' then
    raise exception 'Payments can only be recorded on issued invoices';
  end if;
  select s.balance_cents + (case when tg_op = 'UPDATE' then old.amount_cents else 0 end)
    into v_balance
    from public.invoice_summaries s where s.id = new.invoice_id;
  if new.amount_cents > v_balance then
    raise exception 'That payment ($%) is more than the $% still owed',
      to_char(new.amount_cents / 100.0, 'FM999,999,990.00'), to_char(greatest(v_balance, 0) / 100.0, 'FM999,999,990.00');
  end if;
  return new;
end $$;

------------------------------------------------------------------------------------------
-- An invoice with payments on it can't be voided
------------------------------------------------------------------------------------------

create or replace function public.guard_invoice_changes()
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
  if old.state = 'issued' and new.state = 'void'
     and exists (select 1 from public.invoice_payments p where p.invoice_id = old.id) then
    raise exception 'Invoice % has payments recorded and can''t be voided', old.number;
  end if;
  if (new.patient_id, new.number, new.issue_date, new.due_date, new.tax_rate, new.clinic_id, new.notes)
     is distinct from (old.patient_id, old.number, old.issue_date, old.due_date, old.tax_rate, old.clinic_id, old.notes) then
    raise exception 'Invoice % is % and can''t be edited. Void it and issue a new one', old.number, old.state;
  end if;
  return new;
end $$;
