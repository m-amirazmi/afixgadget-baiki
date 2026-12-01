"use client";

import { Wrench } from "lucide-react";
import { useLanguage, type TranslationKey } from "@/modules/shared/language";

export function WorkInProgress({ title }: { title: TranslationKey }) {
  const { t } = useLanguage();

  return (
    <section className="border border-border border-l-[3px] border-l-primary bg-card p-5 text-card-foreground sm:p-6">
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-primary/40 bg-primary/10 text-primary">
          <Wrench className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
            {t("workInProgress")}
          </p>
          <h1 className="mt-1 text-xl font-black tracking-tight uppercase sm:text-2xl">
            {t(title)}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            {t("workInProgressDescription")}
          </p>
        </div>
      </div>
    </section>
  );
}
