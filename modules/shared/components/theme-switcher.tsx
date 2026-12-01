"use client";

import { Moon, Sun } from "lucide-react";
import { useLanguage } from "@/modules/shared/language";

export function ThemeSwitcher() {
  const { isDark, setIsDark, t } = useLanguage();

  return (
    <div
      aria-label={t("appearance")}
      className="inline-flex items-center gap-0.5 rounded-[4px] border border-border bg-card p-0.5"
      role="group"
    >
      <button
        type="button"
        aria-label={t("darkMode")}
        aria-pressed={isDark}
        onClick={() => setIsDark(true)}
        className={`flex min-w-9 items-center justify-center gap-1 rounded-[2px] px-2 py-1 text-[11px] font-black tracking-wider transition-colors ${
          isDark
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <Moon className="size-3" aria-hidden="true" />
        {t("darkMode")}
      </button>
      <button
        type="button"
        aria-label={t("lightMode")}
        aria-pressed={!isDark}
        onClick={() => setIsDark(false)}
        className={`flex min-w-9 items-center justify-center gap-1 rounded-[2px] px-2 py-1 text-[11px] font-black tracking-wider transition-colors ${
          !isDark
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <Sun className="size-3" aria-hidden="true" />
        {t("lightMode")}
      </button>
    </div>
  );
}
