"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Delete,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { User } from "@/db/schema";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { authClient } from "@/lib/auth-client";
import { useLanguage } from "@/modules/shared/language";
import {
  initEmailLoginTerminalAction,
  selectActiveOutletAction,
  switchStaffPinAction,
} from "@/modules/auth/actions";

type StaffRole = User["role"];

interface OutletOption {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  isHq: boolean;
}

interface CounterLoginPanelProps {
  outlets: OutletOption[];
  initialOutletId: string | null;
  hasTerminalSession: boolean;
  terminalUserRole: StaffRole | null;
}

const KEYPAD_DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function CounterLoginPanel({
  outlets,
  initialOutletId,
  hasTerminalSession,
  terminalUserRole,
}: CounterLoginPanelProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [mode, setMode] = React.useState<"PIN" | "EMAIL">(
    hasTerminalSession ? "PIN" : "EMAIL",
  );
  const [selectedOutletId, setSelectedOutletId] = React.useState<string>(
    initialOutletId ?? "",
  );
  const [showOutletPicker, setShowOutletPicker] =
    React.useState<boolean>(!initialOutletId);

  // PIN state
  const [pin, setPin] = React.useState<string>("");
  const [pinError, setPinError] = React.useState<string | null>(null);
  const [isVerifyingPin, setIsVerifyingPin] = React.useState<boolean>(false);

  // Email login state
  const [email, setEmail] = React.useState<string>("");
  const [password, setPassword] = React.useState<string>("");
  const [emailError, setEmailError] = React.useState<string | null>(null);
  const [isSigningInEmail, setIsSigningInEmail] =
    React.useState<boolean>(false);

  const selectedOutlet = outlets.find((o) => o.id === selectedOutletId);
  const canSwitchOutlet =
    !hasTerminalSession ||
    terminalUserRole === "OWNER" ||
    terminalUserRole === "OUTLET_MANAGER";

  async function handleOutletChange(newOutletId: string) {
    setSelectedOutletId(newOutletId);
    setPinError(null);

    if (hasTerminalSession) {
      const res = await selectActiveOutletAction(newOutletId);
      if (!res.ok) {
        setPinError(res.error);
        return;
      }
      router.refresh();
    }
  }

  const submitPin = React.useCallback(
    async (completedPin: string) => {
      if (!hasTerminalSession) {
        setPinError(t("terminalNotActivated"));
        setPin("");
        return;
      }

      setIsVerifyingPin(true);
      setPinError(null);

      try {
        const result = await switchStaffPinAction(completedPin);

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
          setPinError(`${errorMessage}${lockoutSuffix}`);
          setPin("");
          setIsVerifyingPin(false);
          return;
        }

        router.push("/pos");
        router.refresh();
      } catch {
        setPinError("Server error while verifying PIN.");
        setPin("");
        setIsVerifyingPin(false);
      }
    },
    [hasTerminalSession, router, t],
  );

  const handleDigitPress = React.useCallback(
    (digit: string) => {
      if (isVerifyingPin || pin.length >= 4) return;
      setPinError(null);
      const nextPin = pin + digit;
      setPin(nextPin);

      if (nextPin.length === 4) {
        void submitPin(nextPin);
      }
    },
    [isVerifyingPin, pin, submitPin],
  );

  const handleBackspace = React.useCallback(() => {
    if (isVerifyingPin) return;
    setPinError(null);
    setPin((prev) => prev.slice(0, -1));
  }, [isVerifyingPin]);

  const handleClear = React.useCallback(() => {
    if (isVerifyingPin) return;
    setPinError(null);
    setPin("");
  }, [isVerifyingPin]);

  React.useEffect(() => {
    if (mode !== "PIN") return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigitPress(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === "Escape") {
        e.preventDefault();
        handleClear();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, handleDigitPress, handleBackspace, handleClear]);

  async function handleEmailSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEmailError(null);
    setIsSigningInEmail(true);

    try {
      const { error } = await authClient.signIn.email({
        email: email.trim(),
        password,
      });

      if (error) {
        setEmailError(error.message ?? "Invalid email or password.");
        setIsSigningInEmail(false);
        return;
      }

      const initRes = await initEmailLoginTerminalAction(
        selectedOutletId || undefined,
      );

      if (!initRes.ok) {
        setEmailError(initRes.error);
        setIsSigningInEmail(false);
        return;
      }

      router.push("/pos");
      router.refresh();
    } catch {
      setEmailError("Connection error while signing in.");
      setIsSigningInEmail(false);
    }
  }

  return (
    <div className="w-full max-w-2xl border border-border bg-card shadow-2xl">
      {/* 1. Active Branch Header Bar */}
      <div className="border-b border-border bg-background px-3 py-3 sm:px-5 sm:py-3.5">
        <div className="flex items-start justify-between gap-2 sm:items-center">
          <div className="flex min-w-0 flex-1 items-start gap-2 text-sm sm:items-center sm:text-base">
            <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-primary sm:mt-0" />
            <div className="min-w-0 flex-1">
              <span className="block text-xs font-semibold tracking-wider text-muted-foreground uppercase sm:inline sm:text-base">
                {t("branch")}:
              </span>
              <span className="block truncate text-sm font-bold text-foreground uppercase sm:ml-2 sm:inline sm:text-base">
                {selectedOutlet ? selectedOutlet.name : t("chooseBranch")}
              </span>
            </div>
          </div>

          {outlets.length > 1 && canSwitchOutlet && (
            <button
              type="button"
              onClick={() => setShowOutletPicker((prev) => !prev)}
              className="shrink-0 pt-0.5 text-xs font-bold tracking-wider text-primary uppercase hover:underline sm:pt-0 sm:text-sm"
            >
              {showOutletPicker ? t("close") : t("change")}
            </button>
          )}
        </div>

        {showOutletPicker && canSwitchOutlet && (
          <div className="mt-3">
            <Select
              value={selectedOutletId}
              onValueChange={(val) => val && void handleOutletChange(val)}
            >
              <SelectTrigger className="h-9 w-full min-w-0 rounded-none border border-border border-l-[3px] border-l-primary bg-card text-sm font-extrabold text-foreground uppercase focus:ring-primary sm:text-base">
                <div className="flex min-w-0 items-center gap-2">
                  <Building2 className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="truncate">
                    {selectedOutlet?.name ?? t("chooseBranch")}
                  </span>
                  {selectedOutlet?.isHq && (
                    <span className="shrink-0 bg-primary px-1.5 py-0.5 text-xs font-black text-primary-foreground">
                      HQ
                    </span>
                  )}
                </div>
              </SelectTrigger>
              <SelectContent className="rounded-none border-border bg-popover text-popover-foreground">
                {outlets.map((outlet) => (
                  <SelectItem
                    key={outlet.id}
                    value={outlet.id}
                    className="text-base font-semibold uppercase focus:bg-accent focus:text-accent-foreground"
                  >
                    {outlet.name} {outlet.isHq ? "(HQ)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {/* 2. Underline Tabs (Always Switchable) */}
      <div
        role="tablist"
        aria-label={t("loginMethod")}
        className="grid grid-cols-2 border-b border-border bg-background/60"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "PIN"}
          aria-label={t("staffPin")}
          onClick={() => {
            setMode("PIN");
            setEmailError(null);
          }}
          className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-sm font-bold tracking-wide uppercase transition-colors sm:gap-2 sm:py-3.5 sm:text-base sm:tracking-wider ${
            mode === "PIN"
              ? "border-primary bg-card text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <KeyRound className="hidden h-3.5 w-3.5 sm:block" />
          <span className="sm:hidden">PIN</span>
          <span className="hidden sm:inline">{t("staffPin")}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === "EMAIL"}
          aria-label={t("ownerManager")}
          onClick={() => {
            setMode("EMAIL");
            setPinError(null);
          }}
          className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-sm font-bold tracking-wide uppercase transition-colors sm:gap-2 sm:py-3.5 sm:text-base sm:tracking-wider ${
            mode === "EMAIL"
              ? "border-primary bg-card text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Mail className="hidden h-3.5 w-3.5 sm:block" />
          <span className="sm:hidden">{t("emailShort")}</span>
          <span className="hidden sm:inline">{t("ownerManager")}</span>
        </button>
      </div>

      {/* 3. Tab Panel Body */}
      {mode === "PIN" ? (
        <div className="space-y-5 p-6">
          <div className="space-y-1 text-center">
            <div className="inline-flex items-center gap-1.5 text-sm font-bold tracking-[0.16em] text-primary uppercase">
              <Lock className="h-3.5 w-3.5" /> {t("pinTabLabel")}
            </div>
            <p className="text-base text-muted-foreground">
              {hasTerminalSession
                ? t("counterPinDescription")
                : t("activateTerminalPrompt")}
            </p>
          </div>

          {/* 4-Digit PIN Boxes */}
          <div className="flex items-center justify-center gap-3">
            {[0, 1, 2, 3].map((index) => {
              const filled = index < pin.length;
              const isCurrent = index === pin.length && !isVerifyingPin;
              return (
                <div
                  key={index}
                  className={`flex h-14 w-14 items-center justify-center rounded-[4px] border-2 font-mono text-2xl font-black transition-all ${
                    pinError
                      ? "border-destructive bg-destructive/10 text-destructive"
                      : filled
                        ? "border-primary bg-primary/15 text-primary"
                        : isCurrent
                          ? "border-primary/60 bg-background text-foreground"
                          : "border-border bg-background text-muted-foreground"
                  }`}
                >
                  {filled ? "●" : "—"}
                </div>
              );
            })}
          </div>

          {/* Feedback */}
          <div className="min-h-[20px] text-center">
            {isVerifyingPin ? (
              <span className="inline-flex items-center gap-2 text-base font-bold tracking-wider text-primary uppercase">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t("verifyingPin")}
              </span>
            ) : pinError ? (
              <p className="text-base font-semibold text-destructive">
                {pinError}
              </p>
            ) : null}
          </div>

          {/* Keypad */}
          <div className="grid grid-cols-3 gap-2.5">
            {KEYPAD_DIGITS.map((digit) => (
              <button
                key={digit}
                type="button"
                disabled={isVerifyingPin}
                onClick={() => handleDigitPress(digit)}
                className="h-14 rounded-[4px] border border-border bg-background font-mono text-xl font-extrabold text-foreground transition-all hover:border-primary hover:bg-muted active:scale-[0.98] active:bg-primary active:text-primary-foreground disabled:opacity-50"
              >
                {digit}
              </button>
            ))}

            <button
              type="button"
              disabled={isVerifyingPin || pin.length === 0}
              onClick={handleClear}
              className="h-14 rounded-[4px] border border-border bg-background text-base font-extrabold tracking-wider text-muted-foreground uppercase transition-colors hover:border-destructive hover:text-destructive disabled:opacity-40"
            >
              {t("clear")}
            </button>

            <button
              type="button"
              disabled={isVerifyingPin}
              onClick={() => handleDigitPress("0")}
              className="h-14 rounded-[4px] border border-border bg-background font-mono text-xl font-extrabold text-foreground transition-all hover:border-primary hover:bg-muted active:scale-[0.98] active:bg-primary active:text-primary-foreground disabled:opacity-50"
            >
              0
            </button>

            <button
              type="button"
              disabled={isVerifyingPin || pin.length === 0}
              onClick={handleBackspace}
              aria-label={t("deleteDigit")}
              className="flex h-14 items-center justify-center rounded-[4px] border border-border bg-background text-muted-foreground transition-colors hover:border-primary hover:text-primary disabled:opacity-40"
            >
              <Delete className="h-5 w-5" />
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleEmailSubmit} className="space-y-4 p-6">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-sm font-bold tracking-[0.16em] text-primary uppercase">
              <ShieldCheck className="h-3.5 w-3.5" /> {t("emailLoginTitle")}
            </div>
            <p className="text-base text-muted-foreground">
              {t("emailLoginDescription")}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="staff-email"
              className="text-sm font-bold tracking-wider text-muted-foreground uppercase"
            >
              {t("emailAddress")}
            </Label>
            <Input
              id="staff-email"
              type="email"
              required
              autoComplete="email"
              placeholder="owner@afixgadget.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 rounded-[4px] border-border bg-background text-base text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary"
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="staff-password"
              className="text-sm font-bold tracking-wider text-muted-foreground uppercase"
            >
              {t("password")}
            </Label>
            <Input
              id="staff-password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 rounded-[4px] border-border bg-background text-base text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary"
            />
          </div>

          {emailError && (
            <div className="rounded-[4px] border border-destructive/50 bg-destructive/10 px-3 py-2 text-base font-medium text-destructive">
              {emailError}
            </div>
          )}

          <Button
            type="submit"
            disabled={isSigningInEmail}
            className="h-11 w-full rounded-[4px] bg-primary text-base font-black tracking-wider text-primary-foreground uppercase hover:bg-secondary"
          >
            {isSigningInEmail ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t("signingIn")}
              </>
            ) : (
              t("signInActivate")
            )}
          </Button>
        </form>
      )}
    </div>
  );
}
