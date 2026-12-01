"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Delete, Loader2, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  loginRemoteManagementAction,
  loginWithPinAction,
} from "@/modules/auth/actions";

interface OutletOption {
  id: string;
  name: string;
  isHq: boolean;
}

interface Props {
  outlets: OutletOption[];
  terminal: { id: string; name: string; outletName: string } | null;
}

export function CounterLoginPanel({ outlets, terminal }: Props) {
  const router = useRouter();
  const [pin, setPin] = React.useState("");
  const [pinError, setPinError] = React.useState<string | null>(null);
  const [pinPending, setPinPending] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [bindTerminal, setBindTerminal] = React.useState(false);
  const [terminalName, setTerminalName] = React.useState("");
  const [outletId, setOutletId] = React.useState(
    outlets.find((outlet) => outlet.isHq)?.id ?? outlets[0]?.id ?? "",
  );
  const [emailError, setEmailError] = React.useState<string | null>(null);
  const [emailPending, setEmailPending] = React.useState(false);

  const submitPin = React.useCallback(
    async (value: string) => {
      setPinPending(true);
      setPinError(null);
      const result = await loginWithPinAction(value);
      if (!result.ok) {
        setPinError(result.error);
        setPin("");
        setPinPending(false);
        return;
      }
      router.push("/pos");
      router.refresh();
    },
    [router],
  );

  function pressDigit(digit: string) {
    if (pinPending || pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setPinError(null);
    if (next.length === 4) void submitPin(next);
  }

  React.useEffect(() => {
    if (!terminal) return;
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) return;
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        pressDigit(event.key);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        setPin((value) => value.slice(0, -1));
      } else if (event.key === "Escape") {
        event.preventDefault();
        setPin("");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  async function submitEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmailPending(true);
    setEmailError(null);
    const result = await loginRemoteManagementAction({
      email,
      password,
      bindTerminal,
      terminalName,
      outletId,
    });
    if (!result.ok) {
      setEmailError(result.error);
      setEmailPending(false);
    }
  }

  if (terminal) {
    return (
      <div className="w-full max-w-2xl border border-border bg-card shadow-2xl">
        <div className="space-y-5 p-6">
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 text-sm font-bold tracking-[0.16em] text-primary uppercase">
              <Lock className="h-3.5 w-3.5" /> Staff PIN
            </div>
            <p className="mt-1 text-base text-muted-foreground">
              Enter 4 digits to unlock this terminal
            </p>
          </div>
          <div className="flex justify-center gap-3" aria-label="PIN">
            {[0, 1, 2, 3].map((index) => (
              <div
                key={index}
                className={`flex h-14 w-14 items-center justify-center border-2 text-2xl font-black ${
                  index < pin.length
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-background"
                }`}
              >
                {index < pin.length ? "●" : "—"}
              </div>
            ))}
          </div>
          <div className="min-h-5 text-center text-sm font-semibold text-destructive">
            {pinPending ? "Verifying..." : pinError}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {["1","2","3","4","5","6","7","8","9"].map((digit) => (
              <button
                key={digit}
                type="button"
                disabled={pinPending}
                onClick={() => pressDigit(digit)}
                className="h-14 rounded-none border border-border bg-background text-xl font-extrabold"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              disabled={pinPending || pin.length === 0}
              onClick={() => setPin("")}
              className="h-14 rounded-none border border-border bg-background text-sm font-bold uppercase"
            >
              ESC
            </button>
            <button
              type="button"
              disabled={pinPending}
              onClick={() => pressDigit("0")}
              className="h-14 rounded-none border border-border bg-background text-xl font-extrabold"
            >
              0
            </button>
            <button
              type="button"
              disabled={pinPending || pin.length === 0}
              onClick={() => setPin((value) => value.slice(0, -1))}
              className="flex h-14 items-center justify-center rounded-none border border-border bg-background"
            >
              <Delete className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={submitEmail}
      className="w-full max-w-2xl space-y-4 border border-border bg-card p-6 shadow-2xl"
    >
      <div className="inline-flex items-center gap-1.5 text-sm font-bold tracking-[0.16em] text-primary uppercase">
        <ShieldCheck className="h-3.5 w-3.5" /> Remote Management Sign-In
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="email" className="text-sm font-bold uppercase">
          Email
        </Label>
        <Input
          id="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-11 rounded-none"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password" className="text-sm font-bold uppercase">
          Password
        </Label>
        <Input
          id="password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="h-11 rounded-none"
        />
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          checked={bindTerminal}
          onChange={(event) => setBindTerminal(event.target.checked)}
          className="h-4 w-4 rounded-none"
        />
        Activate and bind this device as a store counter terminal
      </label>
      {bindTerminal && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="terminal-name" className="text-sm font-bold uppercase">
              Terminal Name
            </Label>
            <Input
              id="terminal-name"
              value={terminalName}
              onChange={(event) => setTerminalName(event.target.value)}
              placeholder="e.g. Front Counter 1"
              className="h-10 rounded-none"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="outlet" className="text-sm font-bold uppercase">
              Branch
            </Label>
            <select
              id="outlet"
              value={outletId}
              onChange={(event) => setOutletId(event.target.value)}
              className="h-10 w-full border border-input bg-background px-3 rounded-none"
            >
              {outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}{outlet.isHq ? " (HQ)" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      {emailError && (
        <div className="border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
          {emailError}
        </div>
      )}
      <Button
        type="submit"
        disabled={emailPending}
        className="h-11 w-full rounded-none text-base font-black uppercase"
      >
        {emailPending ? (
          <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Signing In</>
        ) : bindTerminal ? "SIGN IN & BIND TERMINAL" : "SIGN IN"}
      </Button>
    </form>
  );
}
