-- Demo data: entirely fictional. Safe to run more than once (it skips rows that exist).
--
-- 1. Run the migration first.
-- 2. Create your login: Dashboard → Authentication → Users → Add user (tick "Auto confirm").
-- 3. Put that email on the line marked ▶ below, then run this whole file in the SQL Editor.

-- Clinics -------------------------------------------------------------------------------
insert into public.clinics (id, name, location, tax_rate) values
  ('c0000000-0000-4000-8000-000000000001', 'Riverside Family Clinic', 'Main campus', 8.25),
  ('c0000000-0000-4000-8000-000000000002', 'Northgate Medical Centre', 'Satellite', 8.25),
  ('c0000000-0000-4000-8000-000000000003', 'Hillview Pediatrics', 'Satellite', 8.25)
on conflict (id) do nothing;

-- ▶ Give your account admin access to Riverside and Hillview (but NOT Northgate, so you can
--   check that its data stays hidden).
insert into public.clinic_members (clinic_id, user_id, role)
select c.id, u.id, 'admin'
from auth.users u
cross join (values ('c0000000-0000-4000-8000-000000000001'::uuid), ('c0000000-0000-4000-8000-000000000003'::uuid)) as c(id)
where u.email = 'ekiprono@gmail.com'   -- ▶ change this
on conflict do nothing;

-- Patients ------------------------------------------------------------------------------
insert into public.patients (id, clinic_id, mrn, first_name, last_name, dob, sex, phone, blood_type, allergies, insurance, status) values
  ('a0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'RFC-001042', 'Grace',  'Wanjiru',  '1971-03-12', 'female', '(555) 201-4410', 'O+',  '[{"substance":"Penicillin","reaction":"Hives","severity":"moderate"}]', 'BlueRiver PPO',  'active'),
  ('a0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'RFC-001057', 'Daniel', 'Hoffmann', '1958-08-29', 'male',   '(555) 318-0092', 'A+',  '[]', 'Medicare Part B', 'active'),
  ('a0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'RFC-001063', 'Aisha',  'Bello',    '1994-11-02', 'female', '(555) 410-7781', 'B+',  '[]', 'Northstar HMO',  'active'),
  ('a0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000001', 'RFC-001121', 'Thomas', 'Brennan',  '1976-04-19', 'male',   '(555) 671-8803', 'O+',  '[]', null,             'active'),
  ('a0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000003', 'HVP-000201', 'Mateo',  'Alvarez',  '2019-05-17', 'male',   '(555) 622-3318', 'O+',  '[{"substance":"Peanuts","reaction":"Anaphylaxis","severity":"severe"}]', 'Northstar HMO', 'active'),
  ('a0000000-0000-4000-8000-000000000006', 'c0000000-0000-4000-8000-000000000002', 'NMC-000301', 'Ruth',   'Achieng',  '1949-01-23', 'female', '(555) 207-5530', 'A-',  '[]', 'Medicare Part B', 'active'),
  ('a0000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000002', 'NMC-000302', 'Samuel', 'Otieno',   '1965-10-30', 'male',   '(555) 512-9047', 'B+',  '[]', 'BlueRiver PPO',  'active')
on conflict (id) do nothing;

-- Appointments --------------------------------------------------------------------------
insert into public.appointments (id, clinic_id, patient_id, starts_at, duration_min, visit_type, status, reason) values
  ('b0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', now()::date + time '09:00', 15, 'follow-up',    'booked', 'Blood pressure review'),
  ('b0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', now()::date + time '10:30', 30, 'prenatal',     'booked', 'Prenatal visit'),
  ('b0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', now()::date - 20 + time '14:00', 30, 'consultation', 'done', 'Cholesterol review'),
  ('b0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000005', now()::date + time '11:00', 30, 'well-check',   'booked', 'Well-child check'),
  ('b0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000006', now()::date + time '09:30', 15, 'follow-up',    'booked', 'Thyroid follow-up')
on conflict (id) do nothing;

-- Invoices: inserted as drafts so line items can be added, then issued -------------------
insert into public.invoices (id, clinic_id, number, patient_id, appointment_id, issue_date, due_date, tax_rate) values
  ('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'INV-2026-00001', 'a0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000003', current_date - 20, current_date + 10, 8.25),
  ('d0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'INV-2026-00002', 'a0000000-0000-4000-8000-000000000001', null, current_date - 45, current_date - 15, 8.25),
  ('d0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'INV-2026-00003', 'a0000000-0000-4000-8000-000000000004', null, current_date - 60, current_date - 30, 8.25),
  ('d0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000001', 'INV-2026-00004', 'a0000000-0000-4000-8000-000000000003', null, current_date, current_date + 30, 8.25),
  ('d0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000002', 'INV-2026-00001', 'a0000000-0000-4000-8000-000000000006', null, current_date - 5, current_date + 25, 8.25)
on conflict (id) do nothing;

insert into public.invoice_line_items (clinic_id, invoice_id, position, code, description, quantity, unit_cents, taxable)
select v.clinic_id, v.invoice_id, v.position, v.code, v.description, v.quantity, v.unit_cents, v.taxable
from (values
  ('c0000000-0000-4000-8000-000000000001'::uuid, 'd0000000-0000-4000-8000-000000000001'::uuid, 1, 'VIS-CON',   'Consultation visit',      1, 12000, false),
  ('c0000000-0000-4000-8000-000000000001'::uuid, 'd0000000-0000-4000-8000-000000000001'::uuid, 2, 'SVC-DRAW',  'Lab draw',                1,  4500, false),
  ('c0000000-0000-4000-8000-000000000001'::uuid, 'd0000000-0000-4000-8000-000000000002'::uuid, 1, 'VIS-FUP',   'Follow-up visit',         1,  8500, false),
  ('c0000000-0000-4000-8000-000000000001'::uuid, 'd0000000-0000-4000-8000-000000000002'::uuid, 2, 'SUP-STRIP', 'Glucose test strips (50)', 2,  2800, true),
  ('c0000000-0000-4000-8000-000000000001'::uuid, 'd0000000-0000-4000-8000-000000000003'::uuid, 1, 'VIS-CON',   'Consultation visit',      1, 12000, false),
  ('c0000000-0000-4000-8000-000000000001'::uuid, 'd0000000-0000-4000-8000-000000000004'::uuid, 1, 'VIS-PRN',   'Prenatal visit',          1, 15000, false),
  ('c0000000-0000-4000-8000-000000000002'::uuid, 'd0000000-0000-4000-8000-000000000005'::uuid, 1, 'VIS-FUP',   'Follow-up visit',         1,  8500, false)
) as v(clinic_id, invoice_id, position, code, description, quantity, unit_cents, taxable)
where not exists (select 1 from public.invoice_line_items l where l.invoice_id = v.invoice_id and l.position = v.position)
  and exists (select 1 from public.invoices i where i.id = v.invoice_id and i.state = 'draft');

-- Issue all but the last Riverside invoice (left as a draft).
update public.invoices set state = 'issued'
where state = 'draft' and id <> 'd0000000-0000-4000-8000-000000000004';

-- Skip existing payments with NOT EXISTS rather than ON CONFLICT: the payment guard trigger
-- runs before ON CONFLICT is checked, so a re-run would otherwise trip "more than still owed".
insert into public.invoice_payments (id, clinic_id, invoice_id, paid_on, amount_cents, method, reference)
select v.id, v.clinic_id, v.invoice_id, v.paid_on, v.amount_cents, v.method::public.payment_method, v.reference
from (values
  ('e0000000-0000-4000-8000-000000000001'::uuid, 'c0000000-0000-4000-8000-000000000001'::uuid, 'd0000000-0000-4000-8000-000000000001'::uuid, current_date - 20, 2500, 'card', 'Desk copay'),
  ('e0000000-0000-4000-8000-000000000002'::uuid, 'c0000000-0000-4000-8000-000000000001'::uuid, 'd0000000-0000-4000-8000-000000000003'::uuid, current_date - 40, 8400, 'card', ''),
  ('e0000000-0000-4000-8000-000000000003'::uuid, 'c0000000-0000-4000-8000-000000000001'::uuid, 'd0000000-0000-4000-8000-000000000003'::uuid, current_date - 25, 3600, 'cash', '')
) as v(id, clinic_id, invoice_id, paid_on, amount_cents, method, reference)
where not exists (select 1 from public.invoice_payments p where p.id = v.id);

-- Procurement (needs 20261106000000_procurement.sql) -------------------------------------
-- Suppliers, a product catalogue, stock with 30 days of dispensing history, and one draft
-- purchase order. Stock is written directly here because the seed runs as the database
-- owner; the app itself only changes stock through the stock functions.

insert into public.suppliers (id, clinic_id, name, contact_name, email, phone, lead_time_days) values
  ('51000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'MedSupply Distributors', 'Joyce Kamau',  'orders@medsupply.example',  '(555) 300-1100', 5),
  ('51000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'Crown Healthcare',       'Peter Ndungu', 'sales@crownhealth.example', '(555) 300-2200', 10),
  ('51000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000003', 'MedSupply Distributors', 'Joyce Kamau',  'orders@medsupply.example',  '(555) 300-1100', 5)
on conflict (id) do nothing;

insert into public.products (id, clinic_id, sku, name, unit, category, default_supplier_id, unit_cost_cents, reorder_point, reorder_quantity, tracks_expiry) values
  ('52000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'AMX-500',   'Amoxicillin 500 mg capsules',                'capsule', 'Antibiotics',  '51000000-0000-4000-8000-000000000001',  12, 300,  500, true),
  ('52000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'PCM-500',   'Paracetamol 500 mg tablets',                 'tablet',  'Analgesics',   '51000000-0000-4000-8000-000000000001',   3, 500, 1000, true),
  ('52000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'MET-500',   'Metformin 500 mg tablets',                   'tablet',  'Chronic care', '51000000-0000-4000-8000-000000000002',   5, 200,  500, true),
  ('52000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000001', 'ORS-1L',    'Oral rehydration salts, 1 L sachet',         'sachet',  'Fluids',       '51000000-0000-4000-8000-000000000002',  20,  50,  100, true),
  ('52000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000001', 'SYR-5ML',   'Syringe 5 ml, single use',                   'piece',   'Consumables',  '51000000-0000-4000-8000-000000000001',   8, 200,  500, true),
  ('52000000-0000-4000-8000-000000000006', 'c0000000-0000-4000-8000-000000000001', 'GLV-NIT-M', 'Nitrile examination gloves (M), box of 100', 'box',     'Consumables',  '51000000-0000-4000-8000-000000000002', 650,  10,   20, false),
  ('52000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000001', 'CRO-1G',    'Ceftriaxone 1 g injection',                  'vial',    'Antibiotics',  '51000000-0000-4000-8000-000000000002',  95,  20,   50, true),
  ('52000000-0000-4000-8000-000000000008', 'c0000000-0000-4000-8000-000000000003', 'PCM-SYR',   'Paracetamol 120 mg/5 ml syrup, 100 ml',      'bottle',  'Analgesics',   '51000000-0000-4000-8000-000000000003', 140,  20,   40, true)
on conflict (id) do nothing;

-- Each batch: its opening quantity was booked in 45 days ago, then `daily` was dispensed on
-- each of the last 30 days. The batch's quantity is what's left.
with b(id, clinic_id, product_id, batch_no, expiry_date, opening, daily, unit_cost_cents) as (values
  ('53000000-0000-4000-8000-000000000001'::uuid, 'c0000000-0000-4000-8000-000000000001'::uuid, '52000000-0000-4000-8000-000000000001'::uuid, 'AMX-24117', current_date + 300,  600, 15,  12),
  ('53000000-0000-4000-8000-000000000002'::uuid, 'c0000000-0000-4000-8000-000000000001'::uuid, '52000000-0000-4000-8000-000000000002'::uuid, 'PCM-25031', current_date + 500, 2000, 25,   3),
  ('53000000-0000-4000-8000-000000000003'::uuid, 'c0000000-0000-4000-8000-000000000001'::uuid, '52000000-0000-4000-8000-000000000003'::uuid, 'MET-24890', current_date + 400,  400, 12,   5),
  ('53000000-0000-4000-8000-000000000004'::uuid, 'c0000000-0000-4000-8000-000000000001'::uuid, '52000000-0000-4000-8000-000000000004'::uuid, 'ORS-2407A', current_date + 45,   120,  2,  20),
  ('53000000-0000-4000-8000-000000000005'::uuid, 'c0000000-0000-4000-8000-000000000001'::uuid, '52000000-0000-4000-8000-000000000005'::uuid, 'SY5-0925',  current_date + 700,  150,  0,   8),
  ('53000000-0000-4000-8000-000000000006'::uuid, 'c0000000-0000-4000-8000-000000000001'::uuid, '52000000-0000-4000-8000-000000000006'::uuid, 'GLV-M-118', null::date,          45,  1, 650),
  ('53000000-0000-4000-8000-000000000007'::uuid, 'c0000000-0000-4000-8000-000000000001'::uuid, '52000000-0000-4000-8000-000000000007'::uuid, 'CRO-24022', current_date + 200,   55,  1,  95),
  ('53000000-0000-4000-8000-000000000008'::uuid, 'c0000000-0000-4000-8000-000000000001'::uuid, '52000000-0000-4000-8000-000000000007'::uuid, 'CRO-23310', current_date - 5,     10,  0,  90),
  ('53000000-0000-4000-8000-000000000009'::uuid, 'c0000000-0000-4000-8000-000000000003'::uuid, '52000000-0000-4000-8000-000000000008'::uuid, 'PCS-2433',  current_date + 240,   40,  1, 140)
),
batches as (
  insert into public.stock_batches (id, clinic_id, product_id, batch_no, expiry_date, quantity, unit_cost_cents, received_on)
  select id, clinic_id, product_id, batch_no, expiry_date, opening - 30 * daily, unit_cost_cents, current_date - 45 from b
  on conflict (id) do nothing
  returning id
),
opening as (
  insert into public.stock_movements (clinic_id, product_id, batch_id, kind, quantity, reason, occurred_at)
  select b.clinic_id, b.product_id, b.id, 'adjustment', b.opening, 'Opening balance', now() - interval '45 days'
  from b join batches using (id)
)
insert into public.stock_movements (clinic_id, product_id, batch_id, kind, quantity, reason, occurred_at)
select b.clinic_id, b.product_id, b.id, 'dispense', -b.daily, '', now() - make_interval(days => d) + interval '2 hours'
from b join batches using (id)
cross join generate_series(1, 30) as d
where b.daily > 0;

-- A draft order for Metformin and ORS, waiting for an administrator to approve it.
insert into public.purchase_orders (id, clinic_id, number, supplier_id, order_date, expected_date, notes) values
  ('54000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'PO-' || to_char(current_date, 'YYYY') || '-00001',
   '51000000-0000-4000-8000-000000000002', current_date, current_date + 10, 'Monthly chronic-care top-up')
on conflict (id) do nothing;

insert into public.purchase_order_lines (clinic_id, po_id, position, product_id, quantity, unit_cost_cents)
select 'c0000000-0000-4000-8000-000000000001', '54000000-0000-4000-8000-000000000001', v.position, v.product_id, v.quantity, v.unit_cost_cents
from (values
  (0, '52000000-0000-4000-8000-000000000003'::uuid, 500,  5),
  (1, '52000000-0000-4000-8000-000000000004'::uuid, 100, 20)
) as v(position, product_id, quantity, unit_cost_cents)
where exists (select 1 from public.purchase_orders o where o.id = '54000000-0000-4000-8000-000000000001' and o.state = 'draft')
on conflict (po_id, product_id) do nothing;
