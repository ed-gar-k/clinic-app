import type { Metadata } from "next";
import { CalendarDays, Hourglass, Receipt, Wallet } from "lucide-react";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { WeeklyVisitsChart } from "@/components/dashboard/weekly-visits-chart";
import { PageHeader } from "@/components/shell/page-header";
import { kpis, todayLabel } from "@/lib/mock-data";
import { formatMoney } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <PageHeader title="Good morning, Dr. Kiprono" description={`${todayLabel} · Riverside Family Clinic`} />

      <section aria-label="Today at a glance" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Today's appointments"
          value={String(kpis.appointmentsToday.value)}
          icon={CalendarDays}
          detail={kpis.appointmentsToday.detail}
          trend={kpis.appointmentsToday.trend}
        />
        <KpiCard
          label="Waiting patients"
          value={String(kpis.waitingPatients.value)}
          icon={Hourglass}
          detail={kpis.waitingPatients.detail}
          trend={kpis.waitingPatients.trend}
          emphasis="attention"
        />
        <KpiCard
          label="Revenue today"
          value={formatMoney(kpis.revenueToday.value)}
          icon={Wallet}
          detail={kpis.revenueToday.detail}
          trend={kpis.revenueToday.trend}
        />
        <KpiCard
          label="Pending bills"
          value={String(kpis.pendingBills.value)}
          icon={Receipt}
          detail={`${formatMoney(kpis.pendingBills.amount)} outstanding · ${kpis.pendingBills.detail}`}
          trend={kpis.pendingBills.trend}
        />
      </section>

      <WeeklyVisitsChart />
    </div>
  );
}
