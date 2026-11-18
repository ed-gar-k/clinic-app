import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PatientProfile } from "@/components/patients/patient-profile";
import { patients, fullName, patientById } from "@/lib/clinic-data";
import { getPatientRecord } from "@/lib/patient-record";

export function generateStaticParams() {
  return patients.map((p) => ({ id: p.id }));
}

export async function generateMetadata({ params }: PageProps<"/patients/[id]">): Promise<Metadata> {
  const { id } = await params;
  const p = patientById[id];
  return { title: p ? fullName(p) : "Patient not found" };
}

export default async function Page({ params }: PageProps<"/patients/[id]">) {
  const { id } = await params;
  const record = getPatientRecord(id);
  if (!record) notFound();
  return <PatientProfile record={record} />;
}
