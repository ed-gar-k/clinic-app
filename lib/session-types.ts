// Shapes shared by the server session (lib/session.ts) and client components. No server imports here.

export type StaffRole = "admin" | "doctor" | "nurse" | "reception" | "billing";

export const roleLabel: Record<StaffRole, string> = {
  admin: "Administrator",
  doctor: "Doctor",
  nurse: "Nurse",
  reception: "Reception",
  billing: "Billing",
};

export type ClinicMembership = { id: string; name: string; location: string | null; role: StaffRole };

export type ShellUser = { id: string; name: string; email: string; initials: string };
