"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { ACTIVE_CLINIC_COOKIE, getSession } from "@/lib/session";

/** Makes `clinicId` the active clinic for this browser, then re-renders the page's server data. */
export async function switchClinic(clinicId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await getSession();
  // Re-check membership on the server; the client only sends an id.
  if (!session.clinics.some((c) => c.id === clinicId)) {
    return { ok: false, error: "You're not a member of that clinic." };
  }
  (await cookies()).set(ACTIVE_CLINIC_COOKIE, clinicId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
  refresh();
  return { ok: true };
}
