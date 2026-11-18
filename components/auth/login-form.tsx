"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** Only same-site paths, so ?next= can't bounce users to another site after sign-in. */
function safeNext() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

const field =
  "h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 aria-[invalid=true]:border-critical";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<{ field: "email" | "password" | "form"; message: string } | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed))
      return setError({ field: "email", message: "Enter an email address like name@clinic.org." });
    if (!password) return setError({ field: "password", message: "Enter your password." });
    setError(null);
    setPending(true);
    const { error: authError } = await createClient().auth.signInWithPassword({ email: trimmed, password });
    if (authError) {
      setPending(false);
      const message =
        authError.code === "invalid_credentials"
          ? "That email and password don't match. Check both and try again."
          : authError.code === "email_not_confirmed"
            ? "Confirm your email first. Check your inbox for the link we sent."
            : authError.status === 429
              ? "Too many attempts. Wait a minute and try again."
              : "We couldn't sign you in right now. Check your connection and try again.";
      return setError({ field: "form", message });
    }
    router.replace(safeNext());
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {error?.field === "form" && (
          <p role="alert" className="flex items-start gap-2 rounded-md bg-critical/10 px-3 py-2.5 text-sm text-critical">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error.message}
          </p>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="login-email" className="text-sm font-medium">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="username"
            inputMode="email"
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={error?.field === "email" || error?.field === "form"}
            aria-describedby={error?.field === "email" ? "login-email-error" : undefined}
            className={field}
            placeholder="name@clinic.org"
          />
          {error?.field === "email" && (
            <p id="login-email-error" className="text-xs text-critical">
              {error.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="login-password" className="text-sm font-medium">
              Password
            </label>
            <span className="text-xs text-muted">Forgot it? Ask your clinic administrator.</span>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={error?.field === "password" || error?.field === "form"}
              aria-describedby={error?.field === "password" ? "login-password-error" : undefined}
              className={cn(field, "pr-11")}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-sunk hover:text-ink"
              aria-label={show ? "Hide password" : "Show password"}
              aria-pressed={show}
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {error?.field === "password" && (
            <p id="login-password-error" className="text-xs text-critical">
              {error.message}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={pending}
          className="mt-2 flex h-11 items-center justify-center gap-2 rounded-md bg-accent text-sm font-semibold text-accent-ink hover:opacity-90 disabled:opacity-70"
        >
          {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
