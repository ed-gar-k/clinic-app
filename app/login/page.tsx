import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Brand panel: the clinic's day at a glance, in the sidebar's colors. */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-sidebar px-12 py-10 text-sidebar-ink lg:flex">
        <Link href="/wardline.html" className="flex w-fit items-center gap-3">
          <Logo />
          <span className="font-display text-xl font-extrabold tracking-tight text-white">Wardline</span>
        </Link>

        <div className="relative z-10 flex max-w-md flex-col gap-6">
          <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-balance text-white">
            Charting, scheduling and billing for independent clinics.
          </h1>
          <ul className="flex flex-col gap-3 text-sm">
            {[
              "Day and week calendars with drag-to-reschedule",
              "Full patient record: visits, notes, prescriptions, labs and bills",
              "Allergy alerts wherever a patient's name appears",
            ].map((t) => (
              <li key={t} className="flex gap-3">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        </div>

        <svg viewBox="0 0 600 120" className="pointer-events-none absolute inset-x-0 bottom-24 w-full opacity-25" aria-hidden="true">
          <path
            d="M0 70h170l14-34 22 70 18-56 10 20h120l14-34 22 70 18-56 10 20h182"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <p className="relative z-10 text-xs text-sidebar-ink/70">Riverside Family Clinic · Northgate Medical Centre · Hillview Pediatrics</p>
      </aside>

      <main className="flex flex-col px-4 py-8 sm:px-8">
        <Link href="/wardline.html" className="flex w-fit items-center gap-2.5 lg:hidden">
          <Logo />
          <span className="font-display text-lg font-extrabold tracking-tight">Wardline</span>
        </Link>
        <div className="m-auto flex w-full max-w-sm flex-col gap-8 py-10">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight">Sign in</h2>
            <p className="mt-1.5 text-sm text-muted">Use your clinic email to open Wardline.</p>
          </div>
          <LoginForm />
        </div>
        <p className="text-center text-xs text-muted">
          New to Wardline?{" "}
          <Link href="/wardline.html#pricing" className="font-medium text-accent hover:underline">
            See plans and book a demo
          </Link>
        </p>
      </main>
    </div>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 28 28" className="size-7 shrink-0" aria-hidden="true">
      <rect width="28" height="28" rx="6" fill="var(--accent)" />
      <path d="M4 15h5l2.5-6 4 11 2.5-5H24" fill="none" stroke="var(--accent-ink)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
