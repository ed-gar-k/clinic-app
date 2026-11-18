// Mock data for the dashboard. Replace with real queries when the API exists.

export type Trend = { direction: "up" | "down" | "flat"; label: string; good: boolean };

export const todayLabel = "Wednesday, 4 November 2026";

export const kpis = {
  appointmentsToday: {
    value: 42,
    detail: "18 completed · 24 remaining",
    trend: { direction: "up", label: "+6 vs last Wednesday", good: true } as Trend,
  },
  waitingPatients: {
    value: 7,
    detail: "Longest wait 23 min (Room 2 queue)",
    trend: { direction: "up", label: "+3 in the last hour", good: false } as Trend,
  },
  revenueToday: {
    value: 8460,
    detail: "Collected so far today",
    trend: { direction: "up", label: "+12% vs 30-day daily avg", good: true } as Trend,
  },
  pendingBills: {
    value: 23,
    amount: 14980,
    detail: "8 older than 30 days",
    trend: { direction: "down", label: "−4 since Monday", good: true } as Trend,
  },
};

/** Visits per day for the last 7 days, ending today, with the same weekday one week earlier. */
export const weeklyVisits = [
  { day: "Thu", date: "29 Oct", current: 51, previous: 47 },
  { day: "Fri", date: "30 Oct", current: 46, previous: 49 },
  { day: "Sat", date: "31 Oct", current: 19, previous: 22 },
  { day: "Sun", date: "1 Nov", current: 0, previous: 0 },
  { day: "Mon", date: "2 Nov", current: 58, previous: 52 },
  { day: "Tue", date: "3 Nov", current: 54, previous: 50 },
  { day: "Wed", date: "4 Nov", current: 42, previous: 36, partial: true },
];
