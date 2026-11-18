import type { Metadata } from "next";
import { Suspense } from "react";
import { AppointmentsCalendar } from "@/components/appointments/appointments-calendar";
import { PageHeader } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Appointments" };

export default function Page() {
  return (
    <div className="mx-auto flex max-w-[100rem] flex-col">
      <PageHeader title="Appointments" description="Book, reschedule and check in patients." />
      {/* The calendar reads ?new=<patientId>, so it renders inside a Suspense boundary. */}
      <Suspense fallback={<div className="h-[calc(100dvh-14rem)] min-h-[26rem] animate-pulse rounded-lg border border-line bg-surface" />}>
        <AppointmentsCalendar />
      </Suspense>
    </div>
  );
}
