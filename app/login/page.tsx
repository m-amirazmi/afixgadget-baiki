import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { outlets, shopSettings } from "@/db/schema";
import { CounterLoginPage } from "@/modules/auth/components/counter-login-page";
import { getOptionalCounterContext } from "@/modules/auth/guards";

export default async function LoginPage() {
  const ctx = await getOptionalCounterContext();

  if (ctx.terminalSession && ctx.staff && ctx.outlet) {
    redirect("/pos");
  }

  const [activeOutlets, [settings]] = await Promise.all([
    db
      .select({
        id: outlets.id,
        name: outlets.name,
        address: outlets.address,
        phone: outlets.phone,
        isHq: outlets.isHq,
      })
      .from(outlets)
      .where(eq(outlets.status, "ACTIVE")),
    db
      .select({
        shopName: shopSettings.shopName,
      })
      .from(shopSettings)
      .limit(1),
  ]);

  return (
    <CounterLoginPage
      shopName={settings?.shopName ?? "AFIX GADGET"}
      outlets={activeOutlets}
      initialOutletId={ctx.outlet?.id ?? activeOutlets[0]?.id ?? null}
      currentOutletName={ctx.outlet?.name ?? null}
      hasTerminalSession={Boolean(ctx.terminalSession && ctx.terminalUser)}
      terminalUserRole={ctx.terminalUser?.role ?? null}
    />
  );
}
