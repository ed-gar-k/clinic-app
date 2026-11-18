// Mock clinic data shared by Appointments and Patients. Deterministic, so server and
// client renders agree. Replace with real queries when the API exists.

/* ---------- Dates and times ---------- */

/** Dates are ISO strings ("2026-11-04"); times are minutes after midnight. */
export const TODAY = "2026-11-04";
/** Mock "current time" for the clinic day (10:40), consistent with the dashboard figures. */
export const NOW_MIN = 10 * 60 + 40;

export function parseISODate(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

export function toISODate(dt: Date) {
  return dt.toISOString().slice(0, 10);
}

export function addDays(d: string, n: number) {
  const dt = parseISODate(d);
  dt.setUTCDate(dt.getUTCDate() + n);
  return toISODate(dt);
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(d: string) {
  return parseISODate(d).getUTCDay();
}

/** Monday of the week containing `d`. */
export function startOfWeek(d: string) {
  const wd = weekday(d);
  return addDays(d, wd === 0 ? -6 : 1 - wd);
}

export function formatDate(d: string, opts: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts }).format(parseISODate(d));
}

export function formatTime(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function ageOn(dob: string, on = TODAY) {
  const [by, bm, bd] = dob.split("-").map(Number);
  const [y, m, d] = on.split("-").map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

/** Opening hours as [open, close] minutes, or null when closed. */
export function clinicHours(d: string): [number, number] | null {
  const wd = weekday(d);
  if (wd === 0) return null;
  if (wd === 6) return [9 * 60, 13 * 60];
  return [8 * 60, 18 * 60];
}

export const LUNCH: [number, number] = [12 * 60 + 30, 13 * 60 + 30];

/** Small seeded PRNG so mock data is stable between renders. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/* ---------- Doctors ---------- */

export type Doctor = {
  id: string;
  name: string;
  short: string;
  initials: string;
  specialty: string;
  room: string;
  /** Index into the --doc-N color tokens. */
  color: 1 | 2 | 3 | 4;
};

export const doctors: Doctor[] = [
  { id: "d-Kiprono", name: "Dr. Edgar Kiprono", short: "Dr. Kiprono", initials: "EK", specialty: "Family medicine", room: "Room 1", color: 1 },
  { id: "d-Arusei", name: "Dr. Bryan Arusei", short: "Dr. Arusei", initials: "BA", specialty: "Internal medicine", room: "Room 2", color: 2 },
  { id: "d-lindqvist", name: "Dr. Sofia Lindqvist", short: "Dr. Lindqvist", initials: "SL", specialty: "Pediatrics", room: "Room 3", color: 3 },
  { id: "d-rao", name: "Dr. Priya Kumar", short: "Dr. Kumar", initials: "PR", specialty: "Women's health", room: "Room 4", color: 4 },
];

export const doctorById = Object.fromEntries(doctors.map((d) => [d.id, d])) as Record<string, Doctor>;

/* ---------- Conditions (problem list catalogue) ---------- */

export type ConditionKey =
  | "htn"
  | "t2dm"
  | "hld"
  | "asthma"
  | "hypothyroid"
  | "gerd"
  | "anxiety"
  | "prenatal"
  | "wellchild"
  | "otitis"
  | "eczema"
  | "checkup";

export const conditionCatalog: Record<ConditionKey, { code: string; label: string; reason: string }> = {
  htn: { code: "I10", label: "Essential hypertension", reason: "Blood pressure review" },
  t2dm: { code: "E11.9", label: "Type 2 diabetes mellitus", reason: "Diabetes follow-up" },
  hld: { code: "E78.5", label: "Hyperlipidemia", reason: "Cholesterol review" },
  asthma: { code: "J45.909", label: "Asthma, unspecified", reason: "Asthma review" },
  hypothyroid: { code: "E03.9", label: "Hypothyroidism", reason: "Thyroid follow-up" },
  gerd: { code: "K21.9", label: "Gastro-esophageal reflux disease", reason: "Reflux symptoms" },
  anxiety: { code: "F41.1", label: "Generalized anxiety disorder", reason: "Anxiety follow-up" },
  prenatal: { code: "Z34.90", label: "Supervision of normal pregnancy", reason: "Prenatal visit" },
  wellchild: { code: "Z00.129", label: "Routine child health exam", reason: "Well-child check" },
  otitis: { code: "H66.90", label: "Otitis media", reason: "Ear pain" },
  eczema: { code: "L20.9", label: "Atopic dermatitis", reason: "Eczema flare" },
  checkup: { code: "Z00.00", label: "General adult medical exam", reason: "Annual physical" },
};

/* ---------- Patients ---------- */

export type Sex = "Female" | "Male";

export type Patient = {
  id: string;
  mrn: string;
  firstName: string;
  lastName: string;
  dob: string;
  sex: Sex;
  phone: string;
  email?: string;
  bloodType: string;
  allergies: { substance: string; reaction: string; severity: "mild" | "moderate" | "severe" }[];
  conditions: ConditionKey[];
  primaryDoctorId: string;
  insurance: string | null;
  heightCm: number;
  status: "active" | "inactive";
};

type PatientSeed = Omit<Patient, "id" | "mrn" | "email"> & { n: number };

const seeds: PatientSeed[] = [
  { n: 1042, firstName: "Grace", lastName: "Wanjiru", dob: "1971-03-12", sex: "Female", phone: "(555) 201-4410", bloodType: "O+", allergies: [{ substance: "Penicillin", reaction: "Hives", severity: "moderate" }], conditions: ["htn", "t2dm", "hld"], primaryDoctorId: "d-Kiprono", insurance: "BlueRiver PPO", heightCm: 164, status: "active" },
  { n: 1057, firstName: "Daniel", lastName: "Hoffmann", dob: "1958-08-29", sex: "Male", phone: "(555) 318-0092", bloodType: "A+", allergies: [], conditions: ["htn", "hld"], primaryDoctorId: "d-Arusei", insurance: "Medicare Part B", heightCm: 178, status: "active" },
  { n: 1063, firstName: "Aisha", lastName: "Bello", dob: "1994-11-02", sex: "Female", phone: "(555) 410-7781", bloodType: "B+", allergies: [], conditions: ["prenatal"], primaryDoctorId: "d-rao", insurance: "Northstar HMO", heightCm: 168, status: "active" },
  { n: 1071, firstName: "Mateo", lastName: "Alvarez", dob: "2019-05-17", sex: "Male", phone: "(555) 622-3318", bloodType: "O+", allergies: [{ substance: "Peanuts", reaction: "Anaphylaxis", severity: "severe" }], conditions: ["wellchild", "eczema"], primaryDoctorId: "d-lindqvist", insurance: "Northstar HMO", heightCm: 116, status: "active" },
  { n: 1078, firstName: "Ruth", lastName: "Achieng", dob: "1949-01-23", sex: "Female", phone: "(555) 207-5530", bloodType: "A-", allergies: [{ substance: "Sulfonamides", reaction: "Rash", severity: "mild" }], conditions: ["htn", "hypothyroid"], primaryDoctorId: "d-Arusei", insurance: "Medicare Part B", heightCm: 158, status: "active" },
  { n: 1084, firstName: "Liam", lastName: "O'Connell", dob: "1988-07-04", sex: "Male", phone: "(555) 733-1206", bloodType: "O-", allergies: [], conditions: ["asthma"], primaryDoctorId: "d-Kiprono", insurance: "BlueRiver PPO", heightCm: 183, status: "active" },
  { n: 1090, firstName: "Mei", lastName: "Chen", dob: "1982-02-14", sex: "Female", phone: "(555) 845-6620", bloodType: "AB+", allergies: [], conditions: ["hypothyroid", "anxiety"], primaryDoctorId: "d-rao", insurance: "Cascade Health", heightCm: 160, status: "active" },
  { n: 1102, firstName: "Samuel", lastName: "Otieno", dob: "1965-10-30", sex: "Male", phone: "(555) 512-9047", bloodType: "B+", allergies: [{ substance: "Lisinopril", reaction: "Angioedema", severity: "severe" }], conditions: ["t2dm", "htn", "gerd"], primaryDoctorId: "d-Arusei", insurance: "BlueRiver PPO", heightCm: 175, status: "active" },
  { n: 1115, firstName: "Zara", lastName: "Hussain", dob: "2021-09-08", sex: "Female", phone: "(555) 390-2274", bloodType: "A+", allergies: [], conditions: ["wellchild", "otitis"], primaryDoctorId: "d-lindqvist", insurance: "Medicaid", heightCm: 102, status: "active" },
  { n: 1121, firstName: "Thomas", lastName: "Brennan", dob: "1976-04-19", sex: "Male", phone: "(555) 671-8803", bloodType: "O+", allergies: [], conditions: ["gerd", "hld"], primaryDoctorId: "d-Kiprono", insurance: null, heightCm: 180, status: "active" },
  { n: 1136, firstName: "Fatima", lastName: "Diallo", dob: "1990-12-05", sex: "Female", phone: "(555) 204-6619", bloodType: "O+", allergies: [{ substance: "Latex", reaction: "Contact dermatitis", severity: "mild" }], conditions: ["prenatal", "asthma"], primaryDoctorId: "d-rao", insurance: "Cascade Health", heightCm: 171, status: "active" },
  { n: 1142, firstName: "Noah", lastName: "Kim", dob: "2016-03-28", sex: "Male", phone: "(555) 458-3390", bloodType: "B-", allergies: [], conditions: ["wellchild", "asthma"], primaryDoctorId: "d-lindqvist", insurance: "BlueRiver PPO", heightCm: 139, status: "active" },
  { n: 1150, firstName: "Elena", lastName: "Petrova", dob: "1960-06-11", sex: "Female", phone: "(555) 917-4452", bloodType: "A+", allergies: [{ substance: "Codeine", reaction: "Nausea and vomiting", severity: "moderate" }], conditions: ["t2dm", "hld"], primaryDoctorId: "d-Kiprono", insurance: "Medicare Part B", heightCm: 162, status: "active" },
  { n: 1163, firstName: "Joseph", lastName: "Kariuki", dob: "1979-09-21", sex: "Male", phone: "(555) 363-0187", bloodType: "O+", allergies: [], conditions: ["htn", "anxiety"], primaryDoctorId: "d-Arusei", insurance: "Northstar HMO", heightCm: 177, status: "active" },
  { n: 1170, firstName: "Chloe", lastName: "Martin", dob: "1998-01-30", sex: "Female", phone: "(555) 780-5541", bloodType: "AB-", allergies: [], conditions: ["anxiety", "gerd"], primaryDoctorId: "d-rao", insurance: "BlueRiver PPO", heightCm: 166, status: "active" },
  { n: 1184, firstName: "Amir", lastName: "Haddad", dob: "2012-11-14", sex: "Male", phone: "(555) 236-9014", bloodType: "A+", allergies: [{ substance: "Amoxicillin", reaction: "Rash", severity: "mild" }], conditions: ["wellchild", "eczema"], primaryDoctorId: "d-lindqvist", insurance: "Cascade Health", heightCm: 154, status: "active" },
  { n: 1197, firstName: "Patricia", lastName: "Nwosu", dob: "1955-05-03", sex: "Female", phone: "(555) 841-2268", bloodType: "B+", allergies: [], conditions: ["htn", "t2dm", "hypothyroid"], primaryDoctorId: "d-Kiprono", insurance: "Medicare Part B", heightCm: 159, status: "active" },
  { n: 1205, firstName: "Lucas", lastName: "Ferreira", dob: "1985-08-16", sex: "Male", phone: "(555) 652-7730", bloodType: "O-", allergies: [], conditions: ["hld"], primaryDoctorId: "d-Arusei", insurance: null, heightCm: 181, status: "active" },
  { n: 1218, firstName: "Hannah", lastName: "Schulz", dob: "1993-04-07", sex: "Female", phone: "(555) 319-4405", bloodType: "A+", allergies: [{ substance: "Ibuprofen", reaction: "Wheezing", severity: "moderate" }], conditions: ["asthma", "prenatal"], primaryDoctorId: "d-rao", insurance: "Northstar HMO", heightCm: 169, status: "active" },
  { n: 1226, firstName: "Kofi", lastName: "Asante", dob: "2023-02-20", sex: "Male", phone: "(555) 477-1192", bloodType: "O+", allergies: [], conditions: ["wellchild", "otitis"], primaryDoctorId: "d-lindqvist", insurance: "Medicaid", heightCm: 92, status: "active" },
  { n: 1233, firstName: "Margaret", lastName: "Doyle", dob: "1947-12-09", sex: "Female", phone: "(555) 508-6634", bloodType: "A-", allergies: [{ substance: "Penicillin", reaction: "Anaphylaxis", severity: "severe" }], conditions: ["htn", "hld", "gerd"], primaryDoctorId: "d-Arusei", insurance: "Medicare Part B", heightCm: 157, status: "active" },
  { n: 1241, firstName: "Ibrahim", lastName: "Musa", dob: "1969-07-25", sex: "Male", phone: "(555) 263-8851", bloodType: "B+", allergies: [], conditions: ["t2dm"], primaryDoctorId: "d-Kiprono", insurance: "Cascade Health", heightCm: 172, status: "active" },
  { n: 1259, firstName: "Sophie", lastName: "Laurent", dob: "1987-10-12", sex: "Female", phone: "(555) 794-0326", bloodType: "O+", allergies: [], conditions: ["hypothyroid"], primaryDoctorId: "d-rao", insurance: "BlueRiver PPO", heightCm: 165, status: "inactive" },
  { n: 1264, firstName: "Ethan", lastName: "Wright", dob: "1999-06-02", sex: "Male", phone: "(555) 186-5509", bloodType: "A+", allergies: [], conditions: ["asthma", "anxiety"], primaryDoctorId: "d-Kiprono", insurance: null, heightCm: 186, status: "inactive" },
];

/** A larger seeded panel so the schedule doesn't keep recycling the same two dozen people. */
function generatedSeeds(count: number): PatientSeed[] {
  const r = seeded(20261104);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const female = ["Amina", "Olivia", "Nadia", "Rosa", "Yuki", "Esther", "Leila", "Clara", "Imani", "Priya", "Maya", "Joy", "Ana", "Wanjiku", "Ines", "Tara", "Nora", "Adaeze", "Lucia", "Ella"];
  const male = ["David", "Omar", "Peter", "Kenji", "Tunde", "Marco", "Ravi", "Felix", "Jamal", "Erik", "Moses", "Diego", "Arjun", "Simon", "Kwabena", "Paul", "Hugo", "Yusuf", "Leo", "Brian"];
  const last = ["Mwangi", "Garcia", "Novak", "Tanaka", "Adeyemi", "Rossi", "Patel", "Nguyen", "Kamau", "Silva", "Johansson", "Okeke", "Morales", "Cohen", "Baptiste", "Sato", "Kowalski", "Mbeki", "Reyes", "Lindgren", "Owusu", "Murphy", "Ahmed", "Fischer", "Njoroge", "Costa", "Park", "Eze", "Duarte", "Larsen"];
  const insurers = ["BlueRiver PPO", "Northstar HMO", "Cascade Health", "Medicare Part B", "Medicaid", null] as const;
  const blood = ["O+", "O+", "A+", "A+", "B+", "AB+", "O-", "A-"];
  const adultConds: ConditionKey[] = ["htn", "t2dm", "hld", "asthma", "hypothyroid", "gerd", "anxiety"];
  const allergens = [
    { substance: "Penicillin", reaction: "Rash", severity: "moderate" },
    { substance: "Sulfonamides", reaction: "Hives", severity: "mild" },
    { substance: "Shellfish", reaction: "Anaphylaxis", severity: "severe" },
    { substance: "Aspirin", reaction: "Wheezing", severity: "moderate" },
  ] as const;
  const used = new Set(seeds.map((s) => `${s.firstName} ${s.lastName}`));
  const out: PatientSeed[] = [];
  for (let i = 0; out.length < count; i++) {
    const sex: Sex = r() < 0.52 ? "Female" : "Male";
    const firstName = pick(sex === "Female" ? female : male);
    const lastName = pick(last);
    if (used.has(`${firstName} ${lastName}`)) continue;
    used.add(`${firstName} ${lastName}`);
    const roll = r();
    const child = roll < 0.22;
    const prenatal = !child && sex === "Female" && roll < 0.34;
    const age = child ? 1 + Math.floor(r() * 15) : prenatal ? 22 + Math.floor(r() * 18) : 19 + Math.floor(r() * 66);
    const dob = `${2026 - age - 1}-${String(1 + Math.floor(r() * 12)).padStart(2, "0")}-${String(1 + Math.floor(r() * 28)).padStart(2, "0")}`;
    let conditions: ConditionKey[];
    if (child) conditions = r() < 0.4 ? ["wellchild", pick(["asthma", "eczema", "otitis"] as const)] : ["wellchild"];
    else if (prenatal) conditions = ["prenatal"];
    else {
      const n = age > 50 ? 1 + Math.floor(r() * 3) : Math.floor(r() * 2);
      conditions = [...new Set(Array.from({ length: n }, () => pick(adultConds)))];
      if (!conditions.length) conditions = ["checkup"];
    }
    const primaryDoctorId = child ? "d-lindqvist" : prenatal || (sex === "Female" && r() < 0.35) ? "d-rao" : r() < 0.5 ? "d-Kiprono" : "d-Arusei";
    out.push({
      n: 1300 + i * 3,
      firstName,
      lastName,
      dob,
      sex,
      phone: `(555) ${100 + Math.floor(r() * 899)}-${String(Math.floor(r() * 10000)).padStart(4, "0")}`,
      bloodType: pick(blood),
      allergies: r() < 0.15 ? [{ ...pick(allergens) }] : [],
      conditions,
      primaryDoctorId,
      insurance: age >= 66 ? "Medicare Part B" : pick(insurers),
      heightCm: child ? 75 + age * 6 : sex === "Female" ? 155 + Math.floor(r() * 20) : 167 + Math.floor(r() * 22),
      status: r() < 0.06 ? "inactive" : "active",
    });
  }
  return out;
}

export const patients: Patient[] = [...seeds, ...generatedSeeds(380)].map(({ n, ...p }) => ({
  ...p,
  id: `p-${n}`,
  mrn: `RFC-${String(n).padStart(6, "0")}`,
  email: p.dob < "2008-01-01" ? `${p.firstName}.${p.lastName}`.toLowerCase().replace(/[^a-z.]/g, "") + "@mail.example" : undefined,
}));

export const patientById = Object.fromEntries(patients.map((p) => [p.id, p])) as Record<string, Patient>;

export const fullName = (p: Pick<Patient, "firstName" | "lastName">) => `${p.firstName} ${p.lastName}`;

/* ---------- Appointments ---------- */

export const visitTypes = [
  { id: "consultation", label: "Consultation", minutes: 30 },
  { id: "follow-up", label: "Follow-up", minutes: 15 },
  { id: "procedure", label: "Procedure", minutes: 45 },
  { id: "vaccination", label: "Vaccination", minutes: 15 },
  { id: "lab-review", label: "Lab review", minutes: 15 },
  { id: "well-check", label: "Well check", minutes: 30 },
  { id: "prenatal", label: "Prenatal", minutes: 30 },
] as const;

export type VisitTypeId = (typeof visitTypes)[number]["id"];
export const visitTypeLabel = Object.fromEntries(visitTypes.map((t) => [t.id, t.label])) as Record<VisitTypeId, string>;

export type AppointmentStatus = "booked" | "checked-in" | "in-room" | "done" | "no-show";

export const statusLabel: Record<AppointmentStatus, string> = {
  booked: "Booked",
  "checked-in": "Waiting",
  "in-room": "In room",
  done: "Completed",
  "no-show": "No-show",
};

export type Appointment = {
  id: string;
  patientId: string;
  doctorId: string;
  date: string;
  start: number;
  duration: number;
  type: VisitTypeId;
  status: AppointmentStatus;
  reason: string;
};

/** Seeded schedule from Mon 26 Oct to Sat 14 Nov 2026. */
function generateAppointments(): Appointment[] {
  const out: Appointment[] = [];
  const first = "2026-10-26";
  const lastSeen = new Map<string, string>();
  for (let i = 0; i < 20; i++) {
    const date = addDays(first, i);
    const hours = clinicHours(date);
    if (!hours) continue;
    for (const doc of doctors) {
      const rand = seeded(hash(date + doc.id));
      const own = patients.filter((p) => p.primaryDoctorId === doc.id && p.status === "active");
      // Children only see the pediatrician; prenatal care stays with women's health.
      const others = patients.filter(
        (p) =>
          p.status === "active" &&
          p.primaryDoctorId !== doc.id &&
          (doc.id === "d-lindqvist") === p.dob > "2008-01-01" &&
          (doc.id === "d-rao" || !p.conditions.includes("prenatal")),
      );
      // Further out in the future, fewer slots are booked yet.
      const daysAhead = Math.max(0, i - 9);
      const fill = Math.max(0.25, 0.56 - daysAhead * 0.05);
      let t = hours[0] + (rand() < 0.3 ? 15 : 0);
      while (t < hours[1]) {
        if (t >= LUNCH[0] && t < LUNCH[1]) {
          t = LUNCH[1];
          continue;
        }
        if (rand() > fill) {
          t += rand() < 0.5 ? 15 : 30;
          continue;
        }
        const pool = rand() < 0.7 && own.length ? own : others.length ? others : own;
        // Patients come back at most once a week.
        let patient: Patient | undefined;
        for (let k = 0; k < 20 && !patient; k++) {
          const c = pool[Math.floor(rand() * pool.length)];
          const prev = lastSeen.get(c.id);
          if (!prev || addDays(prev, 7) <= date) patient = c;
        }
        if (!patient) {
          t += 15;
          continue;
        }
        const cond = patient.conditions[Math.floor(rand() * patient.conditions.length)];
        const type: VisitTypeId =
          cond === "prenatal"
            ? "prenatal"
            : cond === "wellchild"
              ? rand() < 0.4 ? "vaccination" : "well-check"
              : rand() < 0.12
                ? "procedure"
                : rand() < 0.2
                  ? "lab-review"
                  : rand() < 0.55
                    ? "follow-up"
                    : "consultation";
        const duration = visitTypes.find((v) => v.id === type)!.minutes;
        const end = t + duration;
        if (end > hours[1] || (t < LUNCH[0] && end > LUNCH[0])) {
          t += 15;
          continue;
        }
        const reason =
          type === "vaccination" ? "Scheduled immunizations" : type === "procedure" ? "Minor procedure" : conditionCatalog[cond].reason;
        out.push({
          id: `a-${date.replaceAll("-", "")}-${doc.initials}-${t}`,
          patientId: patient.id,
          doctorId: doc.id,
          date,
          start: t,
          duration,
          type,
          reason,
          status: statusFor(date, t, duration, rand()),
        });
        lastSeen.set(patient.id, date);
        t = end;
      }
    }
  }
  return out;
}

function statusFor(date: string, start: number, duration: number, r: number): AppointmentStatus {
  if (date < TODAY) return r < 0.07 ? "no-show" : "done";
  if (date > TODAY) return "booked";
  if (start + duration <= NOW_MIN) return r < 0.06 ? "no-show" : "done";
  if (start <= NOW_MIN) return "in-room";
  if (start - NOW_MIN <= 50) return r < 0.7 ? "checked-in" : "booked";
  return "booked";
}

export const initialAppointments = generateAppointments();

/** Whether two time ranges overlap. */
export function overlaps(aStart: number, aDur: number, bStart: number, bDur: number) {
  return aStart < bStart + bDur && bStart < aStart + aDur;
}

/** First appointment of the doctor that collides with the proposed slot, ignoring no-shows. */
export function findConflict(
  list: Appointment[],
  slot: { doctorId: string; date: string; start: number; duration: number },
  ignoreId?: string,
) {
  return list.find(
    (a) =>
      a.id !== ignoreId &&
      a.status !== "no-show" &&
      a.doctorId === slot.doctorId &&
      a.date === slot.date &&
      overlaps(a.start, a.duration, slot.start, slot.duration),
  );
}

/** Why a slot can't be booked, or null if it can. Checks opening hours, lunch, and the clock. */
export function slotProblem(slot: { date: string; start: number; duration: number }) {
  const hours = clinicHours(slot.date);
  if (!hours) return "The clinic is closed on Sundays.";
  if (slot.start < hours[0] || slot.start + slot.duration > hours[1])
    return `Outside opening hours (${formatTime(hours[0])}–${formatTime(hours[1])}).`;
  if (overlaps(slot.start, slot.duration, LUNCH[0], LUNCH[1] - LUNCH[0]) && weekday(slot.date) !== 6)
    return `Overlaps the lunch break (${formatTime(LUNCH[0])}–${formatTime(LUNCH[1])}).`;
  if (slot.date < TODAY || (slot.date === TODAY && slot.start < NOW_MIN)) return "That time has already passed.";
  return null;
}
