"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import type { User } from "@/db/schema";
import {
  clearCounterCookiesAction,
  endTerminalSessionAction,
  selectActiveOutletAction,
  switchCounterUserAction,
  verifyCounterUnlockPinAction,
} from "@/modules/auth/actions";
import { authClient } from "@/lib/auth-client";
import { LanguageSwitcher } from "@/modules/shared/components/language-switcher";
import { ThemeSwitcher } from "@/modules/shared/components/theme-switcher";
import { useLanguage, type TranslationKey } from "@/modules/shared/language";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardPlus,
  ChevronDown,
  Delete,
  Lock,
  Loader2,
  LogOut,
  Menu,
  Monitor,
  Package,
  ShoppingCart,
  Store,
  Users,
  UserRound,
  Wrench,
  X,
} from "lucide-react";
import Image from "next/image";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  type CSSProperties,
  type ComponentType,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

type StaffRole = User["role"];

interface NavItem {
  label: TranslationKey;
  href: string;
  icon: ComponentType<{ className?: string }>;
  roles: StaffRole[];
  section: "operations" | "management";
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "posCheckout",
    href: "/pos",
    icon: ShoppingCart,
    roles: ["OWNER", "OUTLET_MANAGER", "FRONTDESK", "TECHNICIAN"],
    section: "operations",
  },
  {
    label: "repairIntake",
    href: "/intake",
    icon: ClipboardPlus,
    roles: ["OWNER", "OUTLET_MANAGER", "FRONTDESK", "TECHNICIAN"],
    section: "operations",
  },
  {
    label: "repairWorkbench",
    href: "/repairs",
    icon: Wrench,
    roles: ["OWNER", "OUTLET_MANAGER", "TECHNICIAN"],
    section: "operations",
  },
  {
    label: "stockCatalog",
    href: "/stock",
    icon: Package,
    roles: ["OWNER", "OUTLET_MANAGER"],
    section: "operations",
  },
  {
    label: "staffPins",
    href: "/manage/staffs",
    icon: Users,
    roles: ["OWNER"],
    section: "management",
  },
  {
    label: "terminals",
    href: "/manage/terminals",
    icon: Monitor,
    roles: ["OWNER"],
    section: "management",
  },
  {
    label: "repairIssues",
    href: "/manage/issues",
    icon: Wrench,
    roles: ["OWNER"],
    section: "management",
  },
  {
    label: "outlets",
    href: "/manage/outlets",
    icon: Building2,
    roles: ["OWNER"],
    section: "management",
  },
  {
    label: "shopProfile",
    href: "/manage/shop",
    icon: Store,
    roles: ["OWNER"],
    section: "management",
  },
];

const ROLE_LABELS: Record<StaffRole, string> = {
  OWNER: "OWNER",
  OUTLET_MANAGER: "MANAGER",
  TECHNICIAN: "TECHNICIAN",
  FRONTDESK: "FRONTDESK",
};

function NavLinkPendingIndicator() {
  const { pending } = useLinkStatus();

  return (
    <span
      aria-hidden="true"
      className={`ml-auto h-1.5 w-1.5 shrink-0 bg-primary transition-opacity ${
        pending ? "animate-pulse opacity-100" : "opacity-0"
      }`}
    />
  );
}

interface CounterShellProps {
  shopName: string;
  mode: "TERMINAL" | "REMOTE";
  terminalName: string | null;
  staff: {
    id: string;
    name: string;
    role: StaffRole;
  };
  currentOutlet: {
    id: string;
    name: string;
    isHq: boolean;
  };
  outlets: Array<{
    id: string;
    name: string;
    isHq: boolean;
  }>;
  children: ReactNode;
}

export function CounterShell({
  shopName,
  mode,
  terminalName,
  staff,
  currentOutlet,
  outlets,
  children,
}: CounterShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isCounterLocked, setIsCounterLocked] = useState(false);
  const [unlockPin, setUnlockPin] = useState("");
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [isSwitchingOutlet, setIsSwitchingOutlet] = useState(false);
  const [isSessionActionPending, setIsSessionActionPending] = useState(false);
  const [sessionActionError, setSessionActionError] = useState<string | null>(
    null,
  );
  const { t } = useLanguage();

  const visibleNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => item.roles.includes(staff.role)),
    [staff.role],
  );
  const navSections = useMemo(
    () =>
      (["operations", "management"] as const)
        .map((section) => ({
          label: t(section),
          items: visibleNavItems.filter((item) => item.section === section),
        }))
        .filter((section) => section.items.length > 0),
    [t, visibleNavItems],
  );

  // Global HID Barcode Scanner Listener (dispatches "baiki:barcode-scan")
  useEffect(() => {
    if (isCounterLocked) return;

    let buffer = "";
    let lastKeyTime = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      const now = Date.now();
      if (now - lastKeyTime > 80) {
        buffer = "";
      }
      lastKeyTime = now;

      if (e.key === "Enter") {
        if (buffer.length >= 4) {
          window.dispatchEvent(
            new CustomEvent("baiki:barcode-scan", {
              detail: { code: buffer },
            }),
          );
        }
        buffer = "";
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        buffer += e.key;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isCounterLocked]);

  function handleLockCounter() {
    setUnlockPin("");
    setUnlockError(null);
    setIsCounterLocked(true);
  }

  const submitUnlockPin = useCallback(
    async (pin: string) => {
      setIsUnlocking(true);
      setUnlockError(null);

      try {
        const result = await verifyCounterUnlockPinAction(pin);
        if (!result.ok) {
          const errorMessage =
            result.code === "INVALID_PIN"
              ? t("invalidPin")
              : result.code === "RATE_LIMITED"
                ? t("pinRateLimited")
                : result.code === "INVALID_FORMAT"
                  ? t("invalidPinFormat")
                  : result.error;
          const lockoutSuffix = result.retryAfterSeconds
            ? ` (${t("tryAgainIn")} ${result.retryAfterSeconds}s)`
            : "";
          setUnlockError(`${errorMessage}${lockoutSuffix}`);
          setUnlockPin("");
          setIsUnlocking(false);
          return;
        }

        setIsCounterLocked(false);
        setUnlockPin("");
        setIsUnlocking(false);
      } catch {
        setUnlockError(t("pinVerificationFailed"));
        setUnlockPin("");
        setIsUnlocking(false);
      }
    },
    [t],
  );

  const handleUnlockDigit = useCallback(
    (digit: string) => {
      if (isUnlocking || unlockPin.length >= 4) return;
      setUnlockError(null);
      const nextPin = unlockPin + digit;
      setUnlockPin(nextPin);
      if (nextPin.length === 4) void submitUnlockPin(nextPin);
    },
    [isUnlocking, submitUnlockPin, unlockPin],
  );

  const handleUnlockBackspace = useCallback(() => {
    if (isUnlocking) return;
    setUnlockError(null);
    setUnlockPin((current) => current.slice(0, -1));
  }, [isUnlocking]);

  useEffect(() => {
    if (!isCounterLocked) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        handleUnlockDigit(event.key);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        handleUnlockBackspace();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleUnlockBackspace, handleUnlockDigit, isCounterLocked]);

  async function handleOwnerOutletSwitch(nextOutletId: string) {
    if (!nextOutletId || nextOutletId === currentOutlet.id) return;
    setIsSwitchingOutlet(true);
    try {
      const res = await selectActiveOutletAction(nextOutletId);
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setIsSwitchingOutlet(false);
    }
  }

  async function handleSwitchUser() {
    setIsSessionActionPending(true);
    setSessionActionError(null);
    try {
      const result = await switchCounterUserAction();
      if (!result.ok) throw new Error(result.error);
      router.replace("/login");
    } catch {
      setSessionActionError(t("sessionActionFailed"));
      setIsSessionActionPending(false);
    }
  }

  async function handleEndSession() {
    setIsSessionActionPending(true);
    setSessionActionError(null);
    try {
      const { error } = await authClient.signOut();
      if (error)
        throw new Error(error.message ?? "Failed to end terminal session");

      const clearResult =
        mode === "TERMINAL"
          ? await endTerminalSessionAction()
          : await clearCounterCookiesAction();
      if (!clearResult.ok) throw new Error(clearResult.error);

      router.replace("/login");
    } catch {
      setSessionActionError(t("sessionActionFailed"));
      setIsSessionActionPending(false);
    }
  }

  if (isCounterLocked) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <div
          aria-hidden="true"
          className="fixed inset-0 overflow-hidden bg-background opacity-70 blur-[3px]"
        >
          <div className="flex min-h-screen">
            <aside className="hidden w-64 shrink-0 border-r border-border bg-card p-4 lg:block">
              <div className="mb-8 flex items-center gap-3 border-b border-border pb-5">
                <Skeleton className="h-9 w-9 rounded-none" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-28 rounded-none" />
                  <Skeleton className="h-3 w-36 rounded-none" />
                </div>
              </div>
              <div className="space-y-7">
                {[0, 1].map((section) => (
                  <div key={section} className="space-y-3">
                    <Skeleton className="ml-3 h-3 w-24 rounded-none" />
                    {[0, 1, 2].map((item) => (
                      <Skeleton
                        key={item}
                        className="h-10 w-full rounded-none"
                      />
                    ))}
                  </div>
                ))}
              </div>
            </aside>
            <div className="min-w-0 flex-1">
              <header className="flex h-16 items-center justify-between border-b border-border px-5">
                <Skeleton className="h-9 w-44 rounded-none" />
                <div className="flex items-center gap-3">
                  <Skeleton className="h-9 w-36 rounded-none" />
                  <Skeleton className="h-9 w-32 rounded-none" />
                </div>
              </header>
              <main className="space-y-6 p-5 sm:p-8">
                <div className="flex items-center justify-between">
                  <div className="space-y-2">
                    <Skeleton className="h-7 w-48 rounded-none" />
                    <Skeleton className="h-4 w-72 rounded-none" />
                  </div>
                  <Skeleton className="h-10 w-36 rounded-none" />
                </div>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {[0, 1, 2, 3].map((card) => (
                    <div
                      key={card}
                      className="space-y-4 border border-border bg-card p-5"
                    >
                      <Skeleton className="h-4 w-28 rounded-none" />
                      <Skeleton className="h-8 w-20 rounded-none" />
                      <Skeleton className="h-3 w-36 rounded-none" />
                    </div>
                  ))}
                </div>
                <div className="border border-border bg-card p-5">
                  <div className="mb-6 flex items-center justify-between">
                    <Skeleton className="h-5 w-40 rounded-none" />
                    <Skeleton className="h-9 w-28 rounded-none" />
                  </div>
                  <div className="space-y-4">
                    {[0, 1, 2, 3, 4].map((row) => (
                      <div
                        key={row}
                        className="flex items-center gap-4 border-b border-border pb-4 last:border-0"
                      >
                        <Skeleton className="h-9 w-9 rounded-none" />
                        <Skeleton className="h-4 flex-1 rounded-none" />
                        <Skeleton className="h-4 w-24 rounded-none" />
                        <Skeleton className="h-4 w-16 rounded-none" />
                      </div>
                    ))}
                  </div>
                </div>
              </main>
            </div>
          </div>
        </div>

        <div
          aria-hidden="true"
          className="fixed inset-0 z-10 bg-background/35 backdrop-blur-[3px]"
        />
        <div className="fixed inset-0 z-20 flex items-center justify-center overflow-y-auto p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="counter-unlock-title"
            className="my-auto w-full max-w-sm border border-border bg-card p-6 shadow-2xl"
          >
            <div className="mb-5 text-center">
              <Lock className="mx-auto mb-3 h-6 w-6 text-destructive" />
              <h2
                id="counter-unlock-title"
                className="text-lg font-black tracking-wider uppercase"
              >
                {t("lockCounter")}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {t("continueWithPin")}
              </p>
              <p className="mt-2 border border-border bg-background px-3 py-2 text-sm font-bold text-foreground">
                Counter locked by {staff.name}
              </p>
            </div>

            <div
              aria-label={t("staffPin")}
              className="mb-3 flex justify-center gap-3"
            >
              {[0, 1, 2, 3].map((index) => (
                <div
                  key={index}
                  className={`flex h-12 w-12 items-center justify-center border-2 font-mono text-2xl font-black ${
                    unlockError
                      ? "border-destructive bg-destructive/10 text-destructive"
                      : index < unlockPin.length
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-muted-foreground"
                  }`}
                >
                  {index < unlockPin.length ? "●" : "—"}
                </div>
              ))}
            </div>

            <div
              role="status"
              aria-live="polite"
              className="mb-3 min-h-10 text-center"
            >
              {isUnlocking ? (
                <span className="inline-flex items-center gap-2 text-xs font-bold tracking-wider text-primary uppercase">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t("unlocking")}
                </span>
              ) : unlockError ? (
                <p className="text-sm font-semibold text-destructive">
                  {unlockError}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={isUnlocking}
                  onClick={() => handleUnlockDigit(digit)}
                  className="h-12 border border-border bg-background font-mono text-lg font-bold hover:border-primary hover:bg-muted disabled:opacity-50"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                disabled={isUnlocking || unlockPin.length === 0}
                onClick={() => {
                  setUnlockError(null);
                  setUnlockPin("");
                }}
                className="h-12 border border-border bg-background text-xs font-bold uppercase text-muted-foreground hover:border-destructive hover:text-destructive disabled:opacity-40"
              >
                {t("clear")}
              </button>
              <button
                type="button"
                disabled={isUnlocking}
                onClick={() => handleUnlockDigit("0")}
                className="h-12 border border-border bg-background font-mono text-lg font-bold hover:border-primary hover:bg-muted disabled:opacity-50"
              >
                0
              </button>
              <button
                type="button"
                disabled={isUnlocking || unlockPin.length === 0}
                onClick={handleUnlockBackspace}
                aria-label={t("deleteDigit")}
                className="flex h-12 items-center justify-center border border-border bg-background text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-40"
              >
                <Delete className="h-5 w-5" />
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen w-full bg-background text-base text-foreground selection:bg-primary selection:text-primary-foreground">
      <div
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-60 h-1.5 bg-[#ffd100] print:hidden"
      />

      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 lg:hidden print:hidden"
        />
      )}

      {/* Left Sidebar (Always Dark Obsidian like afixgadget.com) */}
      <aside
        className={`dark fixed top-1.5 bottom-0 left-0 z-50 flex w-64 flex-col overflow-hidden border-r border-border bg-background text-foreground transition-all duration-200 print:hidden ${
          collapsed ? "lg:w-[72px]" : "lg:w-64"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        {/* Brand Header */}
        <div className="flex h-14 items-center justify-between border-b border-border px-3.5">
          <Link
            href="/pos"
            className="flex items-center gap-2.5 overflow-hidden"
            onClick={() => setMobileOpen(false)}
          >
            <Image
              src="/pwa-192x192.png"
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 shrink-0 border border-primary object-contain"
            />
            {(!collapsed || mobileOpen) && (
              <div className="truncate">
                <div className="truncate text-base font-black tracking-tight uppercase">
                  AFIX <span className="text-primary">GADGET</span>
                </div>
                <div className="truncate text-xs font-medium tracking-[0.14em] text-muted-foreground uppercase">
                  {shopName}
                </div>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="text-muted-foreground hover:text-foreground lg:hidden"
            aria-label={t("closeMenu")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="min-h-0 flex-1 space-y-5 overflow-hidden px-2.5 py-6">
          {navSections.map((section) => (
            <div key={section.label} className="space-y-1">
              {(!collapsed || mobileOpen) && (
                <div className="px-3 pb-1 text-xs font-bold tracking-[0.16em] text-muted-foreground">
                  {section.label}
                </div>
              )}
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed && !mobileOpen ? t(item.label) : undefined}
                    className={`group flex items-center gap-3 rounded-none border-l-[3px] px-3 py-2.5 text-sm font-bold tracking-wider uppercase transition-colors ${
                      isActive
                        ? "border-l-primary bg-muted text-primary"
                        : "border-l-transparent text-muted-foreground hover:bg-card hover:text-foreground"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? "text-primary"
                          : "text-muted-foreground group-hover:text-primary"
                      }`}
                    />
                    {(!collapsed || mobileOpen) && (
                      <span className="truncate">{t(item.label)}</span>
                    )}
                    <NavLinkPendingIndicator />
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-border px-4 py-3 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">
          {(!collapsed || mobileOpen) && (
            <div className="space-y-3">
              <div>{t("counterSystem")}</div>
              <div className="flex flex-wrap gap-2">
                <LanguageSwitcher />
                <ThemeSwitcher />
              </div>
            </div>
          )}
        </div>

        {/* Bottom Collapse Toggle (Desktop) */}
        <div className="hidden border-t border-border p-3 lg:block">
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? t("expandMenu") : t("collapseMenu")}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-none border border-border bg-card text-xs font-bold tracking-wider text-muted-foreground uppercase transition-colors hover:border-primary hover:text-primary"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" />
                <span>{t("collapseMenu")}</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Right Main Column: Top Header + Workspace */}
      <div
        className="afix-grid-bg flex min-h-screen min-w-0 flex-1 flex-col lg:ml-[var(--counter-sidebar-width)]"
        style={
          {
            "--counter-sidebar-width": collapsed ? "72px" : "256px",
          } as CSSProperties
        }
      >
        {/* Top Counter Header */}
        <header className="fixed inset-x-0 top-1.5 z-30 flex h-14 items-center justify-between gap-2 border-b border-border bg-background/95 px-2 text-foreground shadow-sm backdrop-blur print:hidden sm:gap-3 sm:px-6 lg:sticky lg:inset-x-auto">
          {/* Left: Mobile Trigger + Active Branch Switcher / Badge */}
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-none border border-border bg-card p-2 text-muted-foreground hover:border-primary hover:text-primary lg:hidden"
              aria-label={t("openMenu")}
              aria-expanded={mobileOpen}
            >
              <Menu className="h-4 w-4" />
            </button>

            {mode === "REMOTE" && staff.role === "OWNER" && outlets.length > 1 ? (
              <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
                <span className="hidden text-sm font-bold tracking-wider text-muted-foreground uppercase sm:inline">
                  {t("branch")}:
                </span>
                <Select
                  value={currentOutlet.id}
                  disabled={isSwitchingOutlet}
                  onValueChange={(val) =>
                    val && void handleOwnerOutletSwitch(val)
                  }
                >
                  <SelectTrigger className="h-9 min-w-0 w-full rounded-none border border-border border-l-[3px] border-l-primary bg-card text-sm font-extrabold text-foreground uppercase sm:min-w-[190px] sm:w-auto sm:text-base">
                    <div className="flex min-w-0 items-center gap-2">
                      <Building2 className="h-3.5 w-3.5 text-primary" />
                      <span className="truncate">{currentOutlet.name}</span>
                      {currentOutlet.isHq && (
                        <span className="rounded-none bg-primary px-1.5 py-0.5 text-xs font-black text-primary-foreground">
                          HQ
                        </span>
                      )}
                    </div>
                  </SelectTrigger>
                  <SelectContent
                    align="start"
                    alignItemWithTrigger={false}
                    className="w-[280px] max-w-[calc(100vw-2rem)] rounded-none border-border bg-popover text-popover-foreground"
                  >
                    {outlets.map((outlet) => (
                      <SelectItem
                        key={outlet.id}
                        value={outlet.id}
                        className="text-base font-bold uppercase focus:bg-accent focus:text-accent-foreground"
                      >
                        {outlet.name} {outlet.isHq ? "(HQ)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="flex min-w-0 max-w-[calc(100vw-7rem)] flex-1 items-center gap-2 rounded-none border border-border border-l-[3px] border-l-primary bg-card px-2 py-1.5 text-sm font-extrabold uppercase sm:max-w-none sm:flex-none sm:px-3 sm:text-base">
                <Building2 className="h-3.5 w-3.5 text-primary" />
                <span className="truncate">{currentOutlet.name}</span>
                {mode === "TERMINAL" && terminalName && (
                  <span className="hidden truncate border-l border-border pl-2 text-xs sm:inline">
                    {terminalName}
                  </span>
                )}
                {currentOutlet.isHq && (
                  <span className="rounded-none bg-primary px-1.5 py-0.5 text-xs font-black text-primary-foreground">
                    HQ
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right: Active Staff Menu + Counter Lock Button */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <DropdownMenu>
              <DropdownMenuTrigger
                disabled={isSessionActionPending}
                aria-label={t("staff")}
                className="flex h-9 w-9 items-center justify-center gap-2 rounded-none border border-border bg-card px-2 text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 sm:w-auto sm:justify-start sm:px-3"
              >
                <UserRound className="h-4 w-4 sm:hidden" />
                <span className="hidden h-2 w-2 shrink-0 rounded-full bg-emerald-500 sm:inline-block" />
                <span className="hidden max-w-40 truncate text-base font-medium sm:inline">
                  {staff.name}
                </span>
                <span className="hidden rounded-none bg-background px-1.5 py-0.5 font-mono text-xs font-bold text-primary sm:inline">
                  {ROLE_LABELS[staff.role]}
                </span>
                <ChevronDown className="hidden h-3.5 w-3.5 text-muted-foreground sm:inline" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-56 rounded-none border-border bg-popover text-popover-foreground"
              >
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="px-3 pt-1 pb-0 text-xs tracking-wider uppercase">
                    {t("staff")}
                  </DropdownMenuLabel>
                  <div className="px-3 pt-1 text-sm font-bold text-foreground">
                    {staff.name}
                  </div>
                  <div className="px-3 pb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    {ROLE_LABELS[staff.role]}
                  </div>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="px-3 pt-1 pb-0 text-xs tracking-wider uppercase">
                    {t("terminalStatus")}
                  </DropdownMenuLabel>
                  <div className="flex items-center gap-2 px-3 pt-1 pb-2 text-sm font-semibold text-foreground">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 bg-emerald-500"
                    />
                    {t("terminalActive")}
                  </div>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                {mode === "TERMINAL" && (
                  <>
                    <DropdownMenuItem
                      disabled={isSessionActionPending}
                      onClick={() => void handleSwitchUser()}
                      className="font-medium uppercase"
                    >
                      <UserRound />
                      {t("switchUser")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                {(staff.role === "OWNER" || staff.role === "OUTLET_MANAGER") && (
                  <DropdownMenuItem
                    disabled={isSessionActionPending}
                    onClick={() => void handleEndSession()}
                    variant="destructive"
                    className="font-medium uppercase"
                  >
                    <LogOut />
                    {t("endSession")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {mode === "TERMINAL" && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleLockCounter}
                aria-label={t("lockCounter")}
                className="h-9 shrink-0 border-destructive bg-destructive px-2 text-sm tracking-wider text-destructive-foreground uppercase hover:bg-destructive/90 sm:px-4 sm:text-base"
              >
                <Lock className="h-3.5 w-3.5 sm:mr-1.5" />
                <span className="hidden sm:inline">{t("lockCounter")}</span>
              </Button>
            )}
          </div>
        </header>
        <div className="h-14 shrink-0 lg:hidden" aria-hidden="true" />
        {sessionActionError && (
          <p
            role="alert"
            className="px-4 pt-2 text-right text-xs font-medium text-destructive print:hidden"
          >
            {sessionActionError}
          </p>
        )}

        {/* Main Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 print:p-0">{children}</main>
      </div>
    </div>
  );
}
