// Who is signed in, which clinics they belong to, and which one they're working in.
// Server-only: it reads request cookies. Everything here is re-checked by row-level
// security in the database, so it decides what to *show*, never what's *allowed*.

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/supabase/env";
import type { ClinicMembership, ShellUser, StaffRole } from "@/lib/session-types";

export type { ClinicMembership, ShellUser, StaffRole } from "@/lib/session-types";
export { roleLabel } from "@/lib/session-types";

export const ACTIVE_CLINIC_COOKIE = "wardline.clinic";

export type Session = {
  user: ShellUser;
  clinics: ClinicMembership[];
  /** null when the user hasn't been added to any clinic yet. */
  activeClinic: ClinicMembership | null;
  /** True when Supabase isn't configured and the app is showing demo data. */
  demo: boolean;
};

/** Shown when no Supabase keys are set, so the app still runs on mock data. */
const DEMO_SESSION: Session = {
  user: { id: "demo", name: "Dr. Edgar Kiprono", email: "e.kiprono@riverside.example", initials: "EK" },
  clinics: [{ id: "demo-riverside", name: "Riverside Family Clinic", location: "Main campus", role: "doctor" }],
  activeClinic: { id: "demo-riverside", name: "Riverside Family Clinic", location: "Main campus", role: "doctor" },
  demo: true,
};

/**
 * The signed-in user, their clinics and the active clinic. Memoised per request, so the
 * topbar and the page can both call it without extra round trips. Redirects to /login
 * if the session is missing or expired.
 */
export const getSession = cache(async (): Promise<Session> => {
  if (!supabaseConfigured) return DEMO_SESSION;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims?.sub) redirect("/login");

  const [{ data: profile }, { data: memberships, error }, jar] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", claims.sub).maybeSingle(),
    supabase.from("clinic_members").select("role, clinics (id, name, location)").eq("user_id", claims.sub),
    cookies(),
  ]);
  if (error) throw new Error(`Couldn't load your clinics: ${error.message}`);

  const clinics: ClinicMembership[] = (memberships ?? [])
    .flatMap((m) => (m.clinics ? [{ ...(m.clinics as unknown as Omit<ClinicMembership, "role">), role: m.role as StaffRole }] : []))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Only honour the cookie if it names a clinic the user still belongs to.
  const wanted = jar.get(ACTIVE_CLINIC_COOKIE)?.value;
  const activeClinic = clinics.find((c) => c.id === wanted) ?? clinics[0] ?? null;

  const email = typeof claims.email === "string" ? claims.email : "";
  const name = profile?.full_name?.trim() || email.split("@")[0] || "Signed-in user";
  return { user: { id: claims.sub, name, email, initials: initialsOf(profile?.full_name?.trim() || email) }, clinics, activeClinic, demo: false };
});

/** The active clinic, for pages that only make sense inside one. Throws a readable error otherwise. */
export async function requireClinic() {
  const session = await getSession();
  if (!session.activeClinic) throw new NoClinicError();
  return { ...session, activeClinic: session.activeClinic };
}

export class NoClinicError extends Error {
  constructor() {
    super("Your account isn't a member of any clinic yet. Ask a clinic administrator to add you.");
    this.name = "NoClinicError";
  }
}

function initialsOf(s: string) {
  const words = s.replace(/@.*/, "").replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, "").split(/[\s._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}
