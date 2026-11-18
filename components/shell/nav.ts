import {
  CalendarDays,
  ChartColumn,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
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
  { label: "Lab", href: "/lab", icon: FlaskConical },
  { label: "Reports", href: "/reports", icon: ChartColumn },
];

export const secondaryNav: NavItem[] = [
  { label: "Settings", href: "/settings", icon: Settings },
];

export type Clinic = { id: string; name: string; location: string };

export const clinics: Clinic[] = [
  { id: "riverside", name: "Riverside Family Clinic", location: "Main campus" },
  { id: "northgate", name: "Northgate Medical Centre", location: "Satellite" },
  { id: "hillview", name: "Hillview Pediatrics", location: "Satellite" },
];

export const currentUser = {
  name: "Dr. Amara Okafor",
  role: "Family physician",
  email: "a.okafor@riverside.example",
  initials: "AO",
};
