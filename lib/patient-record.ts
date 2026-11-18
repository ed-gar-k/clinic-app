// Mock EMR records, derived deterministically from each patient's problem list.

import {
  type Appointment,
  type ConditionKey,
  type Patient,
  type VisitTypeId,
  TODAY,
  addDays,
  ageOn,
  conditionCatalog,
  doctorById,
  hash,
  initialAppointments,
  patientById,
  patients,
  seeded,
  visitTypeLabel,
  weekday,
} from "./clinic-data";

/** The clinic is closed on Sundays, so seeded history never lands on one. */
const openDay = (d: string) => (weekday(d) === 0 ? addDays(d, -1) : d);

export type Vitals = { systolic: number; diastolic: number; heartRate: number; tempC: number; weightKg: number };

export type Visit = {
  id: string;
  date: string;
  doctorId: string;
  type: VisitTypeId;
  reason: string;
  diagnosis: { code: string; label: string };
  vitals: Vitals;
};

export type Note = {
  id: string;
  visitId: string;
  date: string;
  doctorId: string;
  title: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  signed: boolean;
};

export type Prescription = {
  id: string;
  drug: string;
  strength: string;
  sig: string;
  quantity: string;
  refills: number;
  prescriberId: string;
  started: string;
  status: "active" | "completed" | "stopped";
  forCondition: ConditionKey;
};

export type LabFlag = "H" | "L" | null;
export type LabResult = {
  test: string;
  value: number;
  unit: string;
  range: string;
  flag: LabFlag;
  previous?: number;
  decimals: number;
};
export type LabPanel = { id: string; name: string; date: string; orderedBy: string; results: LabResult[] };

export type Bill = {
  id: string;
  number: string;
  date: string;
  description: string;
  amount: number;
  insurancePaid: number;
  patientPaid: number;
  status: "paid" | "partial" | "unpaid" | "overdue";
  /** Source visit details, so Billing can rebuild the line items. */
  doctorId: string;
  visitType: VisitTypeId;
  labFee: number;
};

export type PatientRecord = {
  patient: Patient;
  age: number;
  problems: { key: ConditionKey; code: string; label: string; since: string }[];
  visits: Visit[];
  notes: Note[];
  prescriptions: Prescription[];
  labs: LabPanel[];
  bills: Bill[];
  upcoming: Appointment[];
  balance: number;
};

/* ---------- Catalogues ---------- */

const rxCatalog: Partial<Record<ConditionKey, Omit<Prescription, "id" | "prescriberId" | "started" | "status" | "forCondition">[]>> = {
  htn: [{ drug: "Amlodipine", strength: "5 mg tablet", sig: "1 tablet by mouth once daily", quantity: "90 tablets", refills: 3 }],
  t2dm: [{ drug: "Metformin ER", strength: "1000 mg tablet", sig: "1 tablet by mouth twice daily with meals", quantity: "180 tablets", refills: 3 }],
  hld: [{ drug: "Atorvastatin", strength: "20 mg tablet", sig: "1 tablet by mouth at bedtime", quantity: "90 tablets", refills: 3 }],
  asthma: [
    { drug: "Albuterol HFA", strength: "90 mcg/actuation", sig: "2 puffs every 4–6 hours as needed for wheeze", quantity: "1 inhaler", refills: 2 },
    { drug: "Fluticasone HFA", strength: "110 mcg/actuation", sig: "2 puffs twice daily, rinse mouth after use", quantity: "1 inhaler", refills: 5 },
  ],
  hypothyroid: [{ drug: "Levothyroxine", strength: "75 mcg tablet", sig: "1 tablet by mouth every morning, 30 min before food", quantity: "90 tablets", refills: 3 }],
  gerd: [{ drug: "Omeprazole", strength: "20 mg capsule", sig: "1 capsule by mouth once daily before breakfast", quantity: "30 capsules", refills: 2 }],
  anxiety: [{ drug: "Sertraline", strength: "50 mg tablet", sig: "1 tablet by mouth once daily", quantity: "30 tablets", refills: 5 }],
  prenatal: [{ drug: "Prenatal multivitamin", strength: "with 0.8 mg folic acid", sig: "1 tablet by mouth once daily", quantity: "90 tablets", refills: 2 }],
  eczema: [{ drug: "Hydrocortisone cream", strength: "1%", sig: "Apply thinly to affected areas twice daily for up to 7 days", quantity: "30 g tube", refills: 1 }],
  otitis: [{ drug: "Amoxicillin suspension", strength: "400 mg/5 mL", sig: "Weight-based dose by mouth twice daily for 10 days", quantity: "100 mL", refills: 0 }],
};

type TestDef = { test: string; unit: string; low?: number; high?: number; range: string; normal: [number, number]; decimals: number };

const panels: Record<string, { name: string; tests: TestDef[] }> = {
  bmp: {
    name: "Basic metabolic panel",
    tests: [
      { test: "Sodium", unit: "mmol/L", low: 135, high: 145, range: "135–145", normal: [137, 143], decimals: 0 },
      { test: "Potassium", unit: "mmol/L", low: 3.5, high: 5.1, range: "3.5–5.1", normal: [3.8, 4.8], decimals: 1 },
      { test: "Creatinine", unit: "mg/dL", low: 0.6, high: 1.2, range: "0.6–1.2", normal: [0.7, 1.1], decimals: 2 },
      { test: "Glucose, fasting", unit: "mg/dL", low: 70, high: 99, range: "70–99", normal: [78, 96], decimals: 0 },
    ],
  },
  a1c: {
    name: "Hemoglobin A1c",
    tests: [{ test: "HbA1c", unit: "%", high: 5.6, range: "4.0–5.6", normal: [4.9, 5.5], decimals: 1 }],
  },
  lipid: {
    name: "Lipid panel",
    tests: [
      { test: "Total cholesterol", unit: "mg/dL", high: 199, range: "< 200", normal: [150, 195], decimals: 0 },
      { test: "LDL cholesterol", unit: "mg/dL", high: 99, range: "< 100", normal: [70, 98], decimals: 0 },
      { test: "HDL cholesterol", unit: "mg/dL", low: 40, range: "> 40", normal: [45, 68], decimals: 0 },
      { test: "Triglycerides", unit: "mg/dL", high: 149, range: "< 150", normal: [80, 145], decimals: 0 },
    ],
  },
  cbc: {
    name: "Complete blood count",
    tests: [
      { test: "Hemoglobin", unit: "g/dL", low: 12.0, high: 15.5, range: "12.0–15.5", normal: [12.4, 14.8], decimals: 1 },
      { test: "WBC", unit: "×10⁹/L", low: 4.0, high: 11.0, range: "4.0–11.0", normal: [4.8, 9.6], decimals: 1 },
      { test: "Platelets", unit: "×10⁹/L", low: 150, high: 400, range: "150–400", normal: [180, 360], decimals: 0 },
    ],
  },
  tsh: {
    name: "Thyroid function",
    tests: [
      { test: "TSH", unit: "mIU/L", low: 0.4, high: 4.0, range: "0.4–4.0", normal: [1.0, 3.2], decimals: 2 },
      { test: "Free T4", unit: "ng/dL", low: 0.8, high: 1.8, range: "0.8–1.8", normal: [0.9, 1.5], decimals: 2 },
    ],
  },
};

/** Condition-driven ranges that override the healthy ones, so labs match the problem list. */
const labBias: Partial<Record<ConditionKey, Record<string, [number, number]>>> = {
  t2dm: { HbA1c: [6.6, 8.2], "Glucose, fasting": [112, 168] },
  hld: { "LDL cholesterol": [104, 162], "Total cholesterol": [196, 248], Triglycerides: [140, 210] },
  hypothyroid: { TSH: [2.8, 6.4] },
  prenatal: { Hemoglobin: [10.6, 12.4] },
};

const panelsFor: Partial<Record<ConditionKey, string[]>> = {
  htn: ["bmp"],
  t2dm: ["a1c", "bmp", "lipid"],
  hld: ["lipid"],
  hypothyroid: ["tsh"],
  prenatal: ["cbc"],
};

const notes: Partial<Record<ConditionKey, { s: string[]; a: (r: () => number) => string; p: string }>> = {
  htn: {
    s: [
      "Taking amlodipine daily, no missed doses. Denies headache, chest pain or ankle swelling.",
      "Home readings mostly 130s/80s. Reducing salt and walking 30 minutes most days.",
    ],
    a: (r) => (r() < 0.5 ? "Essential hypertension (I10), at goal." : "Essential hypertension (I10), slightly above goal."),
    p: "Continue amlodipine 5 mg daily. Recheck BMP in 6 months. Return in 3 months with home BP log.",
  },
  t2dm: {
    s: ["Tolerating metformin. Occasional loose stools, improved with the extended-release form.", "Checking fasting glucose 3 times a week, readings 110–140 mg/dL."],
    a: () => "Type 2 diabetes mellitus (E11.9), suboptimal control.",
    p: "Continue metformin ER 1000 mg twice daily. Dietitian referral placed. Repeat HbA1c in 3 months. Annual foot and eye exams due.",
  },
  hld: {
    s: ["No muscle aches on atorvastatin.", "Has cut back on fried food; exercise unchanged."],
    a: () => "Hyperlipidemia (E78.5), LDL above target.",
    p: "Continue atorvastatin 20 mg. Repeat lipid panel in 12 weeks; consider 40 mg if LDL remains above 100.",
  },
  asthma: {
    s: ["Using rescue inhaler about twice a week, more with cold air. No night waking.", "One flare after a viral cold last month, settled with albuterol."],
    a: () => "Asthma (J45.909), partly controlled.",
    p: "Continue fluticasone twice daily; reviewed inhaler technique with spacer. Written asthma action plan updated.",
  },
  hypothyroid: {
    s: ["Energy improved. Taking levothyroxine on an empty stomach.", "Mild fatigue in the afternoons; no weight change."],
    a: () => "Hypothyroidism (E03.9), on replacement.",
    p: "Continue levothyroxine 75 mcg. Recheck TSH in 8 weeks.",
  },
  gerd: {
    s: ["Heartburn after late meals, 2–3 nights a week. No dysphagia or weight loss."],
    a: () => "GERD (K21.9) without alarm features.",
    p: "Omeprazole 20 mg before breakfast for 8 weeks. Raise head of bed, avoid meals within 3 hours of sleep.",
  },
  anxiety: {
    s: ["Sleeping better on sertraline. Worry still high at work. GAD-7 score 9 (was 14)."],
    a: () => "Generalized anxiety disorder (F41.1), improving.",
    p: "Continue sertraline 50 mg. Referred for CBT. Review in 6 weeks.",
  },
  prenatal: {
    s: ["Good fetal movements. No bleeding, leakage of fluid or headaches.", "Mild back ache in the evenings."],
    a: () => "Supervision of normal pregnancy (Z34.90), progressing well.",
    p: "Continue prenatal vitamin. Glucose tolerance test at next visit. Return in 2 weeks.",
  },
  wellchild: {
    s: ["Eating well, sleeping through the night. Meeting developmental milestones per parent."],
    a: () => "Routine child health exam (Z00.129). Growth along centile.",
    p: "Immunizations given per schedule. Anticipatory guidance on safety and screen time. Next well check in 12 months.",
  },
  otitis: {
    s: ["Ear pain and fever for 2 days. Pulling at left ear. Eating less."],
    a: () => "Acute otitis media, left (H66.90).",
    p: "Amoxicillin 10-day course. Paracetamol for pain. Return if no better in 48–72 hours.",
  },
  eczema: {
    s: ["Itchy patches in elbow and knee creases, worse at night."],
    a: () => "Atopic dermatitis (L20.9), mild flare.",
    p: "Emollient at least twice daily. Hydrocortisone 1% for up to 7 days on flares.",
  },
};

export const visitFees: Record<VisitTypeId, number> = {
  consultation: 120,
  "follow-up": 85,
  procedure: 240,
  vaccination: 60,
  "lab-review": 70,
  "well-check": 140,
  prenatal: 150,
};

/* ---------- Generation ---------- */

const between = (r: () => number, [lo, hi]: [number, number], dp: number) => {
  const f = 10 ** dp;
  return Math.round((lo + r() * (hi - lo)) * f) / f;
};

function vitalsFor(p: Patient, r: () => number): Vitals {
  const age = ageOn(p.dob);
  const htn = p.conditions.includes("htn");
  const baseWeight = age < 16 ? 3.5 + age * 2.9 : (p.heightCm / 100) ** 2 * (p.conditions.includes("t2dm") ? 30 : 24.5);
  return {
    systolic: Math.round(age < 16 ? 98 + r() * 12 : htn ? 128 + r() * 22 : 110 + r() * 16),
    diastolic: Math.round(age < 16 ? 58 + r() * 10 : htn ? 80 + r() * 12 : 68 + r() * 12),
    heartRate: Math.round(age < 6 ? 92 + r() * 22 : 62 + r() * 22),
    tempC: Math.round((36.4 + r() * 0.8 + (p.conditions.includes("otitis") && r() < 0.3 ? 1.4 : 0)) * 10) / 10,
    weightKg: Math.round((baseWeight + (r() - 0.5) * 2) * 10) / 10,
  };
}

function typeFor(cond: ConditionKey, r: () => number): VisitTypeId {
  if (cond === "prenatal") return "prenatal";
  if (cond === "wellchild") return "well-check";
  return r() < 0.6 ? "follow-up" : "consultation";
}

export function getPatientRecord(id: string): PatientRecord | null {
  const patient = patientById[id];
  if (!patient) return null;
  const r = seeded(hash(id));
  const age = ageOn(patient.dob);

  const problems = patient.conditions.map((key, i) => ({
    key,
    ...conditionCatalog[key],
    since: addDays(TODAY, -Math.round(120 + r() * 1400 + i * 200)),
  }));

  // Visits: seeded history going back ~18 months, plus completed appointments from the schedule.
  const fromSchedule = initialAppointments.filter((a) => a.patientId === id && a.status === "done");
  const historyCount = patient.status === "inactive" ? 2 : 3 + Math.floor(r() * 3);
  const visits: Visit[] = [];
  let day = patient.status === "inactive" ? -420 : -24;
  for (let i = 0; i < historyCount; i++) {
    day -= 45 + Math.floor(r() * 110);
    const cond = patient.conditions[i % patient.conditions.length];
    const date = openDay(addDays(TODAY, day));
    const type = typeFor(cond, r);
    visits.push({
      id: `v-${id}-${i}`,
      date,
      doctorId: r() < 0.8 ? patient.primaryDoctorId : "d-Kiprono",
      type,
      reason: conditionCatalog[cond].reason,
      diagnosis: conditionCatalog[cond],
      vitals: vitalsFor(patient, r),
    });
  }
  for (const a of fromSchedule) {
    const cond = patient.conditions.find((c) => conditionCatalog[c].reason === a.reason) ?? patient.conditions[0];
    visits.push({
      id: `v-${a.id}`,
      date: a.date,
      doctorId: a.doctorId,
      type: a.type,
      reason: a.reason,
      diagnosis: conditionCatalog[cond],
      vitals: vitalsFor(patient, r),
    });
  }
  visits.sort((a, b) => b.date.localeCompare(a.date));

  // Notes for the four most recent visits.
  const noteList: Note[] = visits.slice(0, 4).map((v, i) => {
    const key = (Object.keys(conditionCatalog) as ConditionKey[]).find((k) => conditionCatalog[k].code === v.diagnosis.code)!;
    const t = notes[key];
    const vt = v.vitals;
    return {
      id: `n-${v.id}`,
      visitId: v.id,
      date: v.date,
      doctorId: v.doctorId,
      title: `${visitTypeLabel[v.type]}: ${v.reason}`,
      subjective: t ? t.s[i % t.s.length] : "No new concerns.",
      objective: `BP ${vt.systolic}/${vt.diastolic} mmHg, HR ${vt.heartRate}/min, T ${vt.tempC.toFixed(1)} °C, weight ${vt.weightKg.toFixed(1)} kg. ${
        age < 16 ? "Alert and playful. Chest clear, ears and throat examined." : "Alert, well appearing. Heart and lung sounds normal. No peripheral edema."
      }`,
      assessment: t ? t.a(r) : `${v.diagnosis.label} (${v.diagnosis.code}).`,
      plan: t ? t.p : "Review as needed.",
      signed: v.date !== TODAY,
    };
  });

  // Prescriptions from the problem list. Acute courses are completed.
  const prescriptions: Prescription[] = [];
  for (const p of problems) {
    for (const [j, rx] of (rxCatalog[p.key] ?? []).entries()) {
      const acute = p.key === "otitis" || p.key === "eczema";
      const stopped = patient.status === "inactive" || (!acute && r() < 0.08);
      prescriptions.push({
        ...rx,
        id: `rx-${id}-${p.key}-${j}`,
        prescriberId: patient.primaryDoctorId,
        started: acute ? addDays(TODAY, -40 - Math.floor(r() * 200)) : addDays(p.since, 7),
        status: acute ? "completed" : stopped ? "stopped" : "active",
        forCondition: p.key,
      });
    }
  }
  // Allergy-safe swap: a penicillin-allergic child would not get amoxicillin.
  for (const rx of prescriptions) {
    if (rx.drug.startsWith("Amoxicillin") && patient.allergies.some((a) => /penicillin|amoxicillin/i.test(a.substance))) {
      Object.assign(rx, { drug: "Azithromycin suspension", strength: "200 mg/5 mL", sig: "Weight-based dose by mouth once daily for 5 days", quantity: "15 mL" });
    }
  }
  prescriptions.sort((a, b) => (a.status === "active" ? 0 : 1) - (b.status === "active" ? 0 : 1) || b.started.localeCompare(a.started));

  // Labs: two draws per relevant panel so results can show a trend.
  const panelKeys = new Set(patient.conditions.flatMap((c) => panelsFor[c] ?? []));
  if (age >= 18 && patient.status === "active") panelKeys.add("cbc");
  const bias = Object.assign({}, ...patient.conditions.map((c) => labBias[c] ?? {})) as Record<string, [number, number]>;
  const drawDates = [addDays(TODAY, -6 - Math.floor(r() * 20)), addDays(TODAY, -170 - Math.floor(r() * 30))];
  if (patient.status === "inactive") drawDates.forEach((_, i) => (drawDates[i] = addDays(drawDates[i], -400)));
  drawDates.forEach((d, i) => (drawDates[i] = openDay(d)));
  const labs: LabPanel[] = [];
  for (const key of panelKeys) {
    const def = panels[key];
    const prior = def.tests.map((t) => between(r, bias[t.test] ?? t.normal, t.decimals));
    const latest = def.tests.map((t, k) => {
      const range = bias[t.test];
      // Treated conditions drift toward normal between draws.
      return range ? between(r, [range[0] * 0.95, (range[1] + prior[k]) / 2], t.decimals) : between(r, t.normal, t.decimals);
    });
    const mk = (values: number[], previous?: number[]): LabResult[] =>
      def.tests.map((t, k) => ({
        test: t.test,
        value: values[k],
        unit: t.unit,
        range: t.range,
        decimals: t.decimals,
        previous: previous?.[k],
        flag: t.high !== undefined && values[k] > t.high ? "H" : t.low !== undefined && values[k] < t.low ? "L" : null,
      }));
    labs.push({ id: `lab-${id}-${key}-0`, name: def.name, date: drawDates[0], orderedBy: patient.primaryDoctorId, results: mk(latest, prior) });
    labs.push({ id: `lab-${id}-${key}-1`, name: def.name, date: drawDates[1], orderedBy: patient.primaryDoctorId, results: mk(prior) });
  }
  labs.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));

  // Bills: one invoice per visit. Older invoices are settled; recent ones may be open.
  const bills: Bill[] = visits.map((v) => {
    const labFee = labs.some((l) => Math.abs(daysBetween(l.date, v.date)) <= 3) ? 45 : 0;
    const amount = visitFees[v.type] + labFee;
    const ageDays = daysBetween(v.date, TODAY);
    const insurancePaid = patient.insurance && ageDays > 14 ? Math.round(amount * (patient.insurance.startsWith("Medica") ? 0.8 : 0.7)) : 0;
    const due = amount - insurancePaid;
    const roll = seeded(hash(v.id))();
    // Most older bills are settled, a few are still open (overdue). Recent ones may have a desk copay (partial).
    const patientPaid =
      ageDays > 30
        ? roll < 0.9 ? due : roll < 0.96 ? Math.round(due / 2) : 0
        : roll < 0.35 ? due : roll < 0.55 ? Math.min(due, 25) : 0;
    const balance = amount - insurancePaid - patientPaid;
    return {
      id: `b-${v.id}`,
      number: `INV-${v.date.slice(0, 4)}-${String(hash(v.id) % 90000 + 10000)}`,
      date: v.date,
      description: `${visitTypeLabel[v.type]}, ${doctorById[v.doctorId].short}${labFee ? " + lab draw" : ""}`,
      amount,
      insurancePaid,
      patientPaid,
      // Same rule as Billing's invoiceStatus(): due 30 days after the visit; any payment makes it partial.
      status: balance === 0 ? "paid" : ageDays > 30 ? "overdue" : insurancePaid + patientPaid > 0 ? "partial" : "unpaid",
      doctorId: v.doctorId,
      visitType: v.type,
      labFee,
    };
  });

  const upcoming = initialAppointments
    .filter((a) => a.patientId === id && (a.status === "booked" || a.status === "checked-in" || a.status === "in-room"))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);

  const balance = bills.reduce((s, b) => s + b.amount - b.insurancePaid - b.patientPaid, 0);

  return { patient, age, problems, visits, notes: noteList, prescriptions, labs, bills, upcoming, balance };
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

/** Row summaries for the patient list. */
export type PatientRow = {
  id: string;
  mrn: string;
  name: string;
  firstName: string;
  lastName: string;
  age: number;
  sex: Patient["sex"];
  phone: string;
  doctorId: string;
  lastVisit: string | null;
  nextAppointment: { date: string; start: number } | null;
  balance: number;
  allergies: Patient["allergies"];
  status: Patient["status"];
  insurance: string | null;
};

export function getPatientRows(): PatientRow[] {
  return patients.map((p) => {
    const rec = getPatientRecord(p.id)!;
    const next = rec.upcoming[0];
    return {
      id: p.id,
      mrn: p.mrn,
      name: `${p.firstName} ${p.lastName}`,
      firstName: p.firstName,
      lastName: p.lastName,
      age: rec.age,
      sex: p.sex,
      phone: p.phone,
      doctorId: p.primaryDoctorId,
      lastVisit: rec.visits[0]?.date ?? null,
      nextAppointment: next ? { date: next.date, start: next.start } : null,
      balance: rec.balance,
      allergies: p.allergies,
      status: p.status,
      insurance: p.insurance,
    };
  });
}
