"use client";

import { CounterLoginPanel } from "@/modules/auth/components/counter-login-panel";
import type { User } from "@/db/schema";
import Image from "next/image";
import { LanguageSwitcher } from "@/modules/shared/components/language-switcher";
import { ThemeSwitcher } from "@/modules/shared/components/theme-switcher";
import { useLanguage } from "@/modules/shared/language";

type StaffRole = User["role"];

interface CounterLoginPageProps {
  shopName: string;
  outlets: Array<{
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    isHq: boolean;
  }>;
  initialOutletId: string | null;
  currentOutletName: string | null;
  hasTerminalSession: boolean;
  terminalUserRole: StaffRole | null;
}

export function CounterLoginPage({
  shopName,
  outlets,
  initialOutletId,
  currentOutletName,
  hasTerminalSession,
  terminalUserRole,
}: CounterLoginPageProps) {
  const { t } = useLanguage();

  return (
    <main className="relative flex min-h-screen w-full flex-col justify-between overflow-x-hidden bg-background text-foreground selection:bg-primary selection:text-primary-foreground afix-grid-bg">
      <div
        aria-hidden="true"
        style={{ clipPath: "polygon(22% 0, 100% 0, 100% 100%, 0% 100%)" }}
        className="pointer-events-none fixed inset-y-0 right-0 hidden w-[34%] bg-[#ffd100] lg:block"
      />

      <div className="relative z-10 h-1.5 w-full bg-[#ffd100]" />

      <header className="relative z-10 border-b border-border bg-background/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Image
              src="/pwa-192x192.png"
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 border border-primary object-contain"
            />
            <div>
              <div className="text-base font-black tracking-tight uppercase">
                AFIX <span className="text-primary">GADGET</span>
              </div>
              <div className="text-sm font-medium tracking-[0.16em] text-muted-foreground uppercase">
                {t("baikiPosSystem")}
              </div>
            </div>
          </div>

          <span className="hidden items-center gap-2 border border-border bg-card px-3 py-1.5 font-mono text-xs text-muted-foreground sm:inline-flex">
            <span
              className={`h-2 w-2 rounded-full ${
                hasTerminalSession ? "bg-emerald-400" : "bg-[#ffd100]"
              }`}
            />
            {hasTerminalSession
              ? t("terminalActive")
              : t("activationRequired")}
          </span>
        </div>
      </header>

      <div className="relative z-10 hidden border-b border-border bg-background/80 px-4 py-2 sm:block sm:px-6">
        <div className="mx-auto flex max-w-6xl justify-end gap-2">
          <LanguageSwitcher />
          <ThemeSwitcher />
        </div>
      </div>

      <div className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-10 px-4 py-8 sm:px-6 lg:grid-cols-12">
        <section className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-2 border border-primary/40 bg-primary/10 px-3 py-1 text-sm font-bold tracking-widest text-primary uppercase">
            <span aria-hidden="true">●</span> {t("counterService")}
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl leading-[1.08] font-black tracking-tight uppercase sm:text-5xl">
              {t("counterLoginHeading")}
            </h1>

            <p className="max-w-md text-base leading-relaxed text-muted-foreground">
              {hasTerminalSession
                ? t("terminalVerifiedPrompt")
                : t("newTerminalPrompt")}
            </p>
          </div>

          <div className="grid max-w-md grid-cols-1 gap-3">
            <div className="border border-border border-l-[3px] border-l-primary bg-card p-3.5">
              <div className="text-sm font-bold tracking-widest text-muted-foreground uppercase">
                {t("terminalStatus")}
              </div>
              <div className="mt-1 flex items-center gap-2 text-base font-bold">
                <span
                  className={`h-2 w-2 rounded-full ${
                    hasTerminalSession ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                {hasTerminalSession
                  ? t("terminalActive")
                  : t("activationRequired")}
              </div>
            </div>

            <div className="border border-border border-l-[3px] border-l-primary bg-card p-3.5">
              <div className="text-sm font-bold tracking-widest text-muted-foreground uppercase">
                {t("currentBranch")}
              </div>
              <div className="mt-1 truncate text-base font-bold text-primary uppercase">
                {currentOutletName ?? t("branchNotSelected")}
              </div>
            </div>
          </div>

          {outlets.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="text-sm font-bold tracking-widest text-muted-foreground uppercase">
                {t("registeredBranches")} ({outlets.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {outlets.map((outlet) => {
                  const isCurrent = outlet.id === initialOutletId;
                  return (
                    <span
                      key={outlet.id}
                      className={`border px-2.5 py-1 text-sm font-semibold tracking-wide uppercase ${
                        isCurrent
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-muted-foreground"
                      }`}
                    >
                      {outlet.name} {outlet.isHq ? `(${t("headOffice")})` : ""}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="flex flex-col items-center gap-3 lg:col-span-6 lg:items-end">
          <CounterLoginPanel
            outlets={outlets}
            initialOutletId={initialOutletId}
            hasTerminalSession={hasTerminalSession}
            terminalUserRole={terminalUserRole}
          />
          <div className="flex w-full max-w-2xl justify-center gap-2 sm:hidden">
            <LanguageSwitcher />
            <ThemeSwitcher />
          </div>
        </section>
      </div>

      <footer className="relative z-10 border-t border-border bg-background/90 px-4 py-3 text-sm text-muted-foreground sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <span>
            {shopName || t("defaultShopName")} &bull; BAIKI POS v1.0
          </span>
          <span className="hidden font-mono uppercase sm:inline">
            {t("keyboardHint")}
          </span>
        </div>
      </footer>
    </main>
  );
}
