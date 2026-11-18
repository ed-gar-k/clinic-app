import {
  CalendarDays,
  ChartColumn,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
  Package,
  Pill,
  Receipt,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

export const primaryNav: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Appointments", href: "/appointments", icon: CalendarDays },
  { label: "Patients", href: "/patients", icon: Users },
  { label: "EMR", href: "/emr", icon: ClipboardList },
  { label: "Billing", href: "/billing", icon: Receipt },
  { label: "Pharmacy", href: "/pharmacy", icon: Pill },
  { label: "Procurement", href: "/procurement", icon: Package },
  { label: "Lab", href: "/lab", icon: FlaskConical },
  { label: "Reports", href: "/reports", icon: ChartColumn },
];

export const secondaryNav: NavItem[] = [
  { label: "Settings", href: "/settings", icon: Settings },
];
