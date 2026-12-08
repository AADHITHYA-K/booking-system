"use client";

import {
  Suspense,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  LockKeyhole,
  Loader2,
  Mail,
  ShieldCheck,
  Users,
  LayoutDashboard,
} from "lucide-react";
import { ThemeSwitcher } from "@/components/ui/ThemeSwitcher";
import { InstitutionLogos } from "@/components/InstitutionLogos";

/* -------------------------------------------------------------------------- */
/*  Motion + small helpers                                                     */
/* -------------------------------------------------------------------------- */

const LOGIN_MOTION_CSS = `
@keyframes rf-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}
@keyframes rf-shake {
  10%, 90% { transform: translateX(-1px); }
  20%, 80% { transform: translateX(2px); }
  30%, 50%, 70% { transform: translateX(-4px); }
  40%, 60% { transform: translateX(4px); }
}
@keyframes rf-progress {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}
.rf-in { opacity: 0; animation: rf-in 560ms cubic-bezier(0.22, 1, 0.36, 1) forwards; }
.rf-shake { animation: rf-shake 420ms cubic-bezier(0.36, 0.07, 0.19, 0.97) both; }
.rf-progress { transform-origin: left; animation: rf-progress 3600ms linear forwards; }
@media (prefers-reduced-motion: reduce) {
  .rf-in { opacity: 1; animation: none; }
  .rf-shake { animation: none; }
  .rf-progress { animation: none; transform: scaleX(1); }
}
`;

const BRAND_FEATURES = [
  {
    icon: CalendarDays,
    title: "Easy Reservations",
    description: "Simplified room booking",
  },
  {
    icon: Users,
    title: "Smart Approvals",
    description: "Organised workflows",
  },
  {
    icon: LayoutDashboard,
    title: "Centralised Management",
    description: "Manage institutional spaces from one dashboard",
  },
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getISTSnapshot() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const minutes = hour * 60 + minute;
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const time = `${h12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
  const open =
    get("weekday") !== "Sun" && minutes >= 9 * 60 && minutes < 18 * 60;
  return { time, open };
}

/* Live IST clock + booking-desk status */
function ISTStatusChip() {
  const [snap, setSnap] = useState<ReturnType<typeof getISTSnapshot> | null>(
    null,
  );

  useEffect(() => {
    const initialUpdate = window.setTimeout(() => setSnap(getISTSnapshot()), 0);
    const id = window.setInterval(() => setSnap(getISTSnapshot()), 15000);
    return () => {
      window.clearTimeout(initialUpdate);
      window.clearInterval(id);
    };
  }, []);

  return (
    <div
      className="flex items-center gap-2 rounded-full border border-white/15 bg-white/7.000000000000001 px-3 py-1.5 text-[11px] text-[#D5DCE5]/80"
      aria-live="polite"
    >
      <Clock size={13} className="text-[#D9A441]" aria-hidden="true" />
      <span className="tabular-nums">
        {snap ? `${snap.time} IST` : "-- IST"}
      </span>
      <span aria-hidden="true" className="h-3 w-px bg-white/20" />
      <span className="flex items-center gap-1.5">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            snap?.open ? "bg-[#D9A441]" : "bg-white/40"
          }`}
        />
        {snap
          ? snap.open
            ? "Booking desk open"
            : "Booking desk closed"
          : "Syncing"}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Login form                                                                 */
/* -------------------------------------------------------------------------- */

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // UI-only state (does not touch the sign-in logic)
  const [emailTouched, setEmailTouched] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [activeFeature, setActiveFeature] = useState(0);
  const [featurePaused, setFeaturePaused] = useState(false);
  const brandRef = useRef<HTMLElement>(null);

  const emailInvalid =
    emailTouched &&
    email.trim().length > 0 &&
    !EMAIL_PATTERN.test(email.trim());

  // Cycle the highlighted feature card
  useEffect(() => {
    if (featurePaused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setTimeout(
      () => setActiveFeature((i) => (i + 1) % BRAND_FEATURES.length),
      3600,
    );
    return () => clearTimeout(id);
  }, [activeFeature, featurePaused]);

  // Soft light that follows the pointer on the brand panel
  function handleBrandPointerMove(e: ReactMouseEvent<HTMLElement>) {
    const el = brandRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    el.style.setProperty("--my", `${e.clientY - rect.top}px`);
  }

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      setError("Please enter both your email address and password.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.message || "Invalid email or password.");
        return;
      }

      const redirectTarget = searchParams.get("redirect");

      const safeRedirect =
        redirectTarget &&
        (redirectTarget === "/dashboard" ||
          redirectTarget.startsWith("/dashboard/"))
          ? redirectTarget
          : "/dashboard";

      router.push(safeRedirect);
      router.refresh();
    } catch {
      setError("Unable to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="fixed inset-0 grid h-dvh w-full grid-cols-1 overflow-hidden bg-background lg:grid-cols-2">
      <style>{LOGIN_MOTION_CSS}</style>

      {/* =========================================
          LEFT PANEL - ROOMFLOW BRANDING
      ========================================= */}

      <section
        ref={brandRef}
        onMouseMove={handleBrandPointerMove}
        className="login-brand-panel relative hidden h-full min-h-0 flex-col justify-between overflow-hidden bg-(--sidebar) px-8 py-7 text-white lg:flex xl:px-12"
      >
        {/* Background decorations */}

        {/* <div className="pointer-events-none absolute -right-32 top-10 h-96 w-96 rounded-full border border-white/7.000000000000001" />

        <div className="pointer-events-none absolute -right-16 top-28 h-72 w-72 rounded-full border border-white/7.000000000000001 opacity-25" /> */}

        <div className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-[#D9A441]/10 blur-3xl " />

        <div className="pointer-events-none absolute bottom-24 right-10 h-48 w-48 rounded-full border border-[#D9A441]/10" />

        {/* Pointer-follow light */}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(420px circle at var(--mx, 70%) var(--my, 30%), rgba(217,164,65,0.10), transparent 60%)",
          }}
        />

        {/* Brand header */}

        <div className="relative z-10 flex shrink-0 items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <InstitutionLogos />

            <div>
              <h1 className="font-editorial text-xl font-bold tracking-[0.12em]">
                ROOMFLOW
              </h1>

              <p className="mt-0.5 text-xs tracking-wide text-[#D5DCE5]/65">
                Institutional Space Management
              </p>
            </div>
          </div>

          <ISTStatusChip />
        </div>

        {/* Main branding content */}

        <div className="login-brand-content relative z-10 my-5 w-full max-w-xl">
          {/* Label */}

          <div
            className="rf-in mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/7.000000000000001 px-4 py-2 text-[10px] font-semibold tracking-[0.18em] text-[#D9A441]"
            style={{ animationDelay: "60ms" }}
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#D9A441] opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#D9A441]" />
            </span>
            SMART CAMPUS MANAGEMENT
          </div>

          {/* Heading */}

          <h2
            className="login-brand-title rf-in max-w-lg text-4xl font-bold leading-[1.12] tracking-tight xl:text-[52px]"
            style={{ animationDelay: "140ms" }}
          >
            Every space.
            <br />
            One seamless
            <br />
            <span className="text-[#D9A441]">experience.</span>
          </h2>

          {/* Description */}

          <p
            className="rf-in mt-5 max-w-md text-sm leading-7 text-[#D5DCE5]/75 xl:text-base"
            style={{ animationDelay: "220ms" }}
          >
            Simplifying how your institution discovers, reserves and manages
            shared spaces. Everything you need, organised in one place.
          </p>

          {/* Feature cards */}

          <div
            className="login-feature-grid mt-7 grid grid-cols-2 gap-3"
            onMouseEnter={() => setFeaturePaused(true)}
            onMouseLeave={() => setFeaturePaused(false)}
          >
            {BRAND_FEATURES.map((feature, i) => {
              const Icon = feature.icon;
              const isActive = i === activeFeature;
              return (
                <button
                  key={feature.title}
                  type="button"
                  onClick={() => setActiveFeature(i)}
                  aria-pressed={isActive}
                  className={`login-feature-card rf-in relative flex items-center gap-3 overflow-hidden rounded-xl border p-3.5 text-left transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9A441]/60 ${
                    i === 2 ? "col-span-2" : ""
                  } ${
                    isActive
                      ? "border-[#D9A441]/45 bg-white/11"
                      : "border-white/10 bg-white/6 hover:bg-white/9"
                  }`}
                  style={{ animationDelay: `${300 + i * 80}ms` }}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#D9A441] transition-colors duration-300 ${
                      isActive ? "bg-[#D9A441]/25" : "bg-[#D9A441]/15"
                    }`}
                  >
                    <Icon size={19} />
                  </div>

                  <div>
                    <p className="text-xs font-semibold">{feature.title}</p>

                    <p
                      className={`mt-1 text-[10px] transition-colors duration-300 ${
                        isActive ? "text-white/70" : "text-white/50"
                      }`}
                    >
                      {feature.description}
                    </p>
                  </div>

                  {isActive && (
                    <span
                      key={`progress-${activeFeature}-${featurePaused}`}
                      aria-hidden="true"
                      className="rf-progress absolute inset-x-0 bottom-0 h-0.5 bg-[#D9A441]"
                      style={{
                        animationPlayState: featurePaused
                          ? "paused"
                          : "running",
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Left footer */}

        <div className="relative z-10 flex shrink-0 items-center justify-between gap-3 border-t border-white/15 pt-4">
          <div className="flex items-center gap-2 text-xs text-white/65">
            <ShieldCheck size={16} className="text-[#D9A441]" />
            Secure institutional portal
          </div>

          <p className="text-xs text-white/50">Sri Sairam Institutions</p>
        </div>
      </section>

      {/* =========================================
          RIGHT PANEL - LOGIN
      ========================================= */}

      <section className="login-form-panel relative grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-background px-5 py-2 text-(--text-primary) sm:px-9 lg:px-10 xl:px-16">
        {/* Top navigation */}

        <header className="flex shrink-0 items-center justify-between">
          {/* Mobile brand */}

          <div className="flex items-center gap-2 lg:hidden">
            <InstitutionLogos />

            <div className="hidden sm:block">
              <p className="font-editorial text-sm font-bold tracking-wider">
                ROOMFLOW
              </p>

              <p className="text-[9px] text-[#747B83] dark:text-[#B5BECA]">
                SPACE MANAGEMENT
              </p>
            </div>
          </div>

          {/* Desktop navigation */}

          <Link
            href="/"
            className="group hidden items-center gap-1.5 text-sm font-medium text-[#747B83] transition-colors hover:text-[#1C2D45] dark:text-[#B5BECA] dark:hover:text-white lg:inline-flex"
          >
            <span
              aria-hidden="true"
              className="transition-transform duration-200 group-hover:-translate-x-1"
            >
              ←
            </span>
            Campus Portal
          </Link>

          {/* Theme switcher */}

          <div className="ml-auto">
            <ThemeSwitcher />
          </div>
        </header>

        {/* Login content */}

        <div className="login-content mx-auto grid min-h-0 w-full max-w-110 content-center overflow-hidden py-2">
          {/* Security badge */}

          <div
            className="login-security-badge rf-in mb-2 inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-(--accent-border) bg-(--accent-soft) px-3 py-1.5 text-xs font-medium text-(--warning-text)"
            style={{ animationDelay: "80ms" }}
          >
            <ShieldCheck size={15} />
            Secure institutional sign-in
          </div>

          {/* Heading */}

          <div className="rf-in mb-3" style={{ animationDelay: "150ms" }}>
            <h2 className="text-3xl font-bold tracking-tight text-(--text-primary) sm:text-[34px]">
              Welcome back.
            </h2>

            <p className="login-description mt-2 text-sm leading-6 text-(--text-secondary)">
              Sign in with your authorized operator credentials to manage
              rooms, bookings, and schedules.
            </p>
          </div>

          {/* Login form */}

          <form
            onSubmit={handleLogin}
            className="rf-in space-y-2.5"
            style={{ animationDelay: "230ms" }}
            noValidate={false}
          >
            {/* Institutional email */}

            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-sm font-semibold text-(--text-primary)"
              >
                Institutional email
              </label>

              <div className="group relative">
                <Mail
                  size={17}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-(--text-secondary) transition-colors group-focus-within:text-(--accent)"
                />
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setEmailTouched(true)}
                  readOnly={loading}
                  placeholder="name@sairamtap.edu.in"
                  autoComplete="email"
                  aria-invalid={emailInvalid}
                  aria-describedby={emailInvalid ? "email-hint" : undefined}
                  required
                  className={`h-11 w-full rounded-lg border bg-(--surface) pl-11 pr-4 text-sm text-(--text-primary) outline-none transition-all placeholder:text-(--text-secondary) focus:ring-4 focus:ring-(--accent-soft) ${
                    emailInvalid
                      ? "border-red-400 focus:border-red-400 dark:border-red-800"
                      : "border-(--border) focus:border-(--accent)"
                  }`}
                />
              </div>

              {emailInvalid && (
                <p
                  id="email-hint"
                  className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-300"
                >
                  Enter a complete email address, like name@sairamtap.edu.in.
                </p>
              )}
            </div>

            {/* Password */}

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-semibold text-(--text-primary)"
              >
                Password
              </label>

              <div className="group relative">
                <LockKeyhole
                  size={17}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-(--text-secondary) transition-colors group-focus-within:text-(--accent)"
                />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                  onKeyDown={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                  onBlur={() => setCapsLock(false)}
                  readOnly={loading}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  aria-describedby={capsLock ? "caps-hint" : undefined}
                  required
                  className="h-11 w-full rounded-lg border border-(--border) bg-(--surface) pl-11 pr-12 text-sm text-(--text-primary) outline-none transition-all placeholder:text-(--text-secondary) focus:border-(--accent) focus:ring-4 focus:ring-(--accent-soft)"
                />

                {/* Password visibility */}

                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-(--text-secondary) transition-colors hover:text-(--text-primary) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent-soft)"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {capsLock && (
                <p
                  id="caps-hint"
                  role="status"
                  className="mt-1 text-[11px] font-medium text-(--warning-text)"
                >
                  Caps Lock is on.
                </p>
              )}
            </div>

            {/* Error message */}

            {error && (
              <div
                role="alert"
                className="rf-shake rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {/* Sign in button */}

            <button
              type="submit"
              disabled={loading}
              aria-busy={loading}
              className="group flex h-11 w-full items-center justify-center gap-3 rounded-lg bg-(--accent) px-5 text-sm font-semibold text-(--accent-contrast) shadow-sm transition-all duration-200 hover:bg-(--accent-hover) hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-(--accent-soft) active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:active:scale-100"
            >
              {loading ? (
                <Loader2
                  size={16}
                  className="animate-spin motion-reduce:animate-none"
                />
              ) : (
                <LockKeyhole size={16} />
              )}

              <span>{loading ? "Signing in..." : "Sign in to RoomFlow"}</span>

              {!loading && (
                <ArrowRight
                  size={17}
                  className="transition-transform group-hover:translate-x-1"
                />
              )}
            </button>
          </form>

          {/* Security information */}

          <div
            className="login-security-note rf-in mt-3 border-t border-(--border) pt-2"
            style={{ animationDelay: "320ms" }}
          >
            <div className="flex items-start gap-3">
              <CheckCircle2
                size={17}
                className="mt-0.5 shrink-0 text-(--accent)"
              />

              <p className="text-xs leading-5 text-(--text-secondary)">
                Your institutional account provides access to authorised booking
                and management features. Access is monitored and protected.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom footer */}

        <footer className="login-footer flex shrink-0 flex-col items-center justify-between gap-1 border-t border-(--border) py-2 text-[10px] text-(--text-secondary) md:flex-row">
          <p>© {new Date().getFullYear()} RoomFlow</p>

          <p>Sri Sairam Institutions · Incubation Centre</p>
        </footer>
      </section>
    </main>
  );
}

// =========================================
// LOGIN PAGE
// =========================================

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 flex h-dvh items-center justify-center gap-2.5 overflow-hidden bg-background text-sm text-(--text-secondary)">
          <Loader2
            size={16}
            aria-hidden="true"
            className="animate-spin text-(--accent) motion-reduce:animate-none"
          />
          Loading sign-in portal...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
