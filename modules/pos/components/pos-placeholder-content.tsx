"use client";

import type { User } from "@/db/schema";
import { useLanguage } from "@/modules/shared/language";

type StaffRole = User["role"];

export function PosPlaceholderContent({
  outletName,
  staffName,
  staffRole,
}: {
  outletName: string;
  staffName: string;
  staffRole: StaffRole;
}) {
  const { t } = useLanguage();

  return (
    <div className="space-y-4">
      <div className="border border-border border-l-[3px] border-l-primary bg-card p-5 text-card-foreground">
        <div className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          {t("counterShellReady")}
        </div>
        <h1 className="mt-1 text-2xl font-black tracking-tight uppercase">
          {t("posCheckoutFor")} — {outletName}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("signedInAs")} <strong className="text-foreground">{staffName}</strong>{" "}
          ({staffRole}). {t("posComingSoon")}
        </p>
      </div>
    </div>
  );
}
