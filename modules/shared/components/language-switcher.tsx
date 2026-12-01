"use client";

import { useLanguage } from "@/modules/shared/language";

export function LanguageSwitcher() {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div
      aria-label={t("language")}
      className="inline-flex items-center gap-0.5 rounded-[4px] border border-border bg-card p-0.5"
      role="group"
    >
      {(["en", "ms"] as const).map((option) => (
        <button
          key={option}
          type="button"
          aria-label={option === "en" ? "English" : "Bahasa Melayu"}
          aria-pressed={language === option}
          onClick={() => setLanguage(option)}
          className={`min-w-9 rounded-[2px] px-2 py-1 text-[11px] font-black tracking-wider transition-colors ${
            language === option
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {option.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
