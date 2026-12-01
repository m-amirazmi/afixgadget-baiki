import { Suspense } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { outlets, shopSettings } from "@/db/schema";
import { getOptionalCounterContext } from "@/modules/auth/guards";
import { CounterShell } from "@/modules/auth/components/counter-shell";
import { CounterShellLoadingSkeleton } from "@/modules/shared/components/counter-loading-skeleton";

export default function CounterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<CounterShellLoadingSkeleton />}>
      <CounterLayoutContent>{children}</CounterLayoutContent>
    </Suspense>
  );
}

async function CounterLayoutContent({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getOptionalCounterContext();

  if (!ctx.appSession || !ctx.staff || !ctx.outlet) {
    redirect("/login");
  }

  const [activeOutlets, [settings]] = await Promise.all([
    ctx.staff.role === "OWNER"
      ? db
          .select({
            id: outlets.id,
            name: outlets.name,
            isHq: outlets.isHq,
          })
          .from(outlets)
          .where(eq(outlets.status, "ACTIVE"))
      : Promise.resolve([
          {
            id: ctx.outlet.id,
            name: ctx.outlet.name,
            isHq: ctx.outlet.isHq,
          },
        ]),
    db
      .select({
        shopName: shopSettings.shopName,
      })
      .from(shopSettings)
      .limit(1),
  ]);

  return (
    <CounterShell
      shopName={settings?.shopName ?? "AFIX GADGET"}
      staff={{
        id: ctx.staff.id,
        name: ctx.staff.name,
        role: ctx.staff.role,
      }}
      currentOutlet={{
        id: ctx.outlet.id,
        name: ctx.outlet.name,
        isHq: ctx.outlet.isHq,
      }}
      outlets={activeOutlets}
      mode={ctx.appSession.mode}
      terminalName={
        ctx.appSession.mode === "TERMINAL"
          ? ctx.appSession.terminalName
          : null
      }
    >
      {children}
    </CounterShell>
  );
}
