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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { authClient } from "@/lib/auth-client";
import {
  initEmailLoginTerminalAction,
  selectActiveOutletAction,
  switchStaffPinAction,
} from "@/modules/auth/actions";
import type { StaffRole } from "@/modules/auth/guards";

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
        setPinError(
          "Terminal belum diaktifkan. Sila log masuk di tab Owner / Manager dahulu.",
        );
        setPin("");
        return;
      }

      setIsVerifyingPin(true);
      setPinError(null);

      try {
        const result = await switchStaffPinAction(completedPin);

        if (!result.ok) {
          const lockoutSuffix = result.retryAfterSeconds
            ? ` (Cuba semula dalam ${result.retryAfterSeconds}s)`
            : "";
          setPinError(`${result.error}${lockoutSuffix}`);
          setPin("");
          setIsVerifyingPin(false);
          return;
        }

        router.push("/pos");
        router.refresh();
      } catch {
        setPinError("Ralat pelayan semasa mengesahkan PIN.");
        setPin("");
        setIsVerifyingPin(false);
      }
    },
    [hasTerminalSession, router],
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
        setEmailError(error.message ?? "Emel atau kata laluan tidak sah.");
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
      setEmailError("Ralat sambungan semasa log masuk.");
      setIsSigningInEmail(false);
    }
  }

  return (
    <div className="w-full max-w-2xl border border-[#303036] bg-[#1a1a1d] shadow-2xl">
      {/* 1. Active Branch Header Bar */}
      <div className="border-b border-[#303036] bg-[#111114] px-5 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-base">
            <Building2 className="h-4 w-4 text-[#ffd100]" />
            <span className="font-semibold tracking-wider text-[#a1a1aa] uppercase">
              CAWANGAN:
            </span>
            <span className="font-bold text-[#f5f5f5] uppercase">
              {selectedOutlet ? selectedOutlet.name : "PILIH CAWANGAN"}
            </span>
          </div>

          {outlets.length > 1 && canSwitchOutlet && (
            <button
              type="button"
              onClick={() => setShowOutletPicker((prev) => !prev)}
              className="text-sm font-bold tracking-wider text-[#ffd100] uppercase hover:underline"
            >
              {showOutletPicker ? "TUTUP" : "TUKAR"}
            </button>
          )}
        </div>

        {showOutletPicker && canSwitchOutlet && (
          <div className="mt-3">
            <Select
              value={selectedOutletId}
              onValueChange={(val) => val && void handleOutletChange(val)}
            >
              <SelectTrigger className="h-9 rounded-[4px] border-[#303036] bg-[#1a1a1d] text-base font-semibold text-[#f5f5f5] uppercase focus:ring-[#ffd100]">
                <SelectValue placeholder="Pilih Cawangan..." />
              </SelectTrigger>
              <SelectContent className="rounded-[4px] border-[#303036] bg-[#1a1a1d] text-[#f5f5f5]">
                {outlets.map((outlet) => (
                  <SelectItem
                    key={outlet.id}
                    value={outlet.id}
                    className="text-base font-semibold uppercase focus:bg-[#ffd100] focus:text-[#111114]"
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
        aria-label="Kaedah Log Masuk"
        className="grid grid-cols-2 border-b border-[#303036] bg-[#111114]/60"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "PIN"}
          onClick={() => {
            setMode("PIN");
            setEmailError(null);
          }}
          className={`flex cursor-pointer items-center justify-center gap-2 border-b-2 py-3.5 text-base font-bold tracking-wider uppercase transition-colors ${
            mode === "PIN"
              ? "border-[#ffd100] bg-[#1a1a1d] text-[#ffd100]"
              : "border-transparent text-[#a1a1aa] hover:text-[#f5f5f5]"
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" />
          PIN STAF
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === "EMAIL"}
          onClick={() => {
            setMode("EMAIL");
            setPinError(null);
          }}
          className={`flex cursor-pointer items-center justify-center gap-2 border-b-2 py-3.5 text-base font-bold tracking-wider uppercase transition-colors ${
            mode === "EMAIL"
              ? "border-[#ffd100] bg-[#1a1a1d] text-[#ffd100]"
              : "border-transparent text-[#a1a1aa] hover:text-[#f5f5f5]"
          }`}
        >
          <Mail className="h-3.5 w-3.5" />
          OWNER / MANAGER
        </button>
      </div>

      {/* 3. Tab Panel Body */}
      {mode === "PIN" ? (
        <div className="space-y-5 p-6">
          <div className="space-y-1 text-center">
            <div className="inline-flex items-center gap-1.5 text-sm font-bold tracking-[0.16em] text-[#ffd100] uppercase">
              <Lock className="h-3.5 w-3.5" /> PIN KAUNTER STAF
            </div>
            <p className="text-base text-[#a1a1aa]">
              {hasTerminalSession
                ? "Masukkan 4-digit PIN untuk buka sesi POS"
                : "Sila aktifkan terminal di tab Owner / Manager dahulu"}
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
                      ? "border-[#dc2626] bg-[#dc2626]/10 text-[#dc2626]"
                      : filled
                        ? "border-[#ffd100] bg-[#ffd100]/15 text-[#ffd100]"
                        : isCurrent
                          ? "border-[#ffd100]/60 bg-[#111114] text-[#f5f5f5]"
                          : "border-[#303036] bg-[#111114] text-[#68686d]"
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
              <span className="inline-flex items-center gap-2 text-base font-bold tracking-wider text-[#ffd100] uppercase">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                MENGESAHKAN PIN...
              </span>
            ) : pinError ? (
              <p className="text-base font-semibold text-[#ef4444]">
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
                className="h-14 rounded-[4px] border border-[#303036] bg-[#111114] font-mono text-xl font-extrabold text-[#f5f5f5] transition-all hover:border-[#ffd100] hover:bg-[#242428] active:scale-[0.98] active:bg-[#ffd100] active:text-[#111114] disabled:opacity-50"
              >
                {digit}
              </button>
            ))}

            <button
              type="button"
              disabled={isVerifyingPin || pin.length === 0}
              onClick={handleClear}
              className="h-14 rounded-[4px] border border-[#303036] bg-[#111114] text-base font-extrabold tracking-wider text-[#a1a1aa] uppercase transition-colors hover:border-[#dc2626] hover:text-[#ef4444] disabled:opacity-40"
            >
              CLEAR
            </button>

            <button
              type="button"
              disabled={isVerifyingPin}
              onClick={() => handleDigitPress("0")}
              className="h-14 rounded-[4px] border border-[#303036] bg-[#111114] font-mono text-xl font-extrabold text-[#f5f5f5] transition-all hover:border-[#ffd100] hover:bg-[#242428] active:scale-[0.98] active:bg-[#ffd100] active:text-[#111114] disabled:opacity-50"
            >
              0
            </button>

            <button
              type="button"
              disabled={isVerifyingPin || pin.length === 0}
              onClick={handleBackspace}
              aria-label="Padam satu digit"
              className="flex h-14 items-center justify-center rounded-[4px] border border-[#303036] bg-[#111114] text-[#a1a1aa] transition-colors hover:border-[#ffd100] hover:text-[#ffd100] disabled:opacity-40"
            >
              <Delete className="h-5 w-5" />
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleEmailSubmit} className="space-y-4 p-6">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-sm font-bold tracking-[0.16em] text-[#ffd100] uppercase">
              <ShieldCheck className="h-3.5 w-3.5" /> LOG MASUK OWNER / MANAGER
            </div>
            <p className="text-base text-[#a1a1aa]">
              Masukkan emel dan kata laluan pengurusan untuk mengaktifkan sesi
              kaunter.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="staff-email"
              className="text-sm font-bold tracking-wider text-[#a1a1aa] uppercase"
            >
              ALAMAT EMEL
            </Label>
            <Input
              id="staff-email"
              type="email"
              required
              autoComplete="email"
              placeholder="owner@afixgadget.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 rounded-[4px] border-[#303036] bg-[#111114] text-base text-[#f5f5f5] placeholder:text-[#68686d] focus-visible:border-[#ffd100] focus-visible:ring-[#ffd100]"
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="staff-password"
              className="text-sm font-bold tracking-wider text-[#a1a1aa] uppercase"
            >
              KATA LALUAN
            </Label>
            <Input
              id="staff-password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 rounded-[4px] border-[#303036] bg-[#111114] text-base text-[#f5f5f5] placeholder:text-[#68686d] focus-visible:border-[#ffd100] focus-visible:ring-[#ffd100]"
            />
          </div>

          {emailError && (
            <div className="rounded-[4px] border border-[#dc2626]/50 bg-[#dc2626]/10 px-3 py-2 text-base font-medium text-[#ef4444]">
              {emailError}
            </div>
          )}

          <Button
            type="submit"
            disabled={isSigningInEmail}
            className="h-11 w-full rounded-[4px] bg-[#ffd100] text-base font-black tracking-wider text-[#111114] uppercase hover:bg-[#e6b800]"
          >
            {isSigningInEmail ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                MENGESAHKAN AKAUN...
              </>
            ) : (
              "LOG MASUK & AKTIFKAN KAUNTER"
            )}
          </Button>
        </form>
      )}
    </div>
  );
}
