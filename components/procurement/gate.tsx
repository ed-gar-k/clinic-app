import { ConnectSupabaseNotice, NoClinicNotice } from "@/components/billing/billing-notices";
import { getSession } from "@/lib/session";
import { supabaseConfigured } from "@/lib/supabase/env";

/**
 * Procurement works on real records only. Returns the notice to show instead of the page when
 * Supabase isn't configured or the user isn't in a clinic, otherwise the active clinic's id
 * (used to key client state so it resets when the clinic changes).
 */
export async function procurementGate(): Promise<{ notice: React.ReactNode } | { clinicId: string }> {
  if (!supabaseConfigured) return { notice: <ConnectSupabaseNotice feature="Procurement" stores="stock, suppliers and purchase orders" /> };
  const { activeClinic } = await getSession();
  if (!activeClinic) return { notice: <NoClinicNotice what="Stock and purchase orders" /> };
  return { clinicId: activeClinic.id };
}
