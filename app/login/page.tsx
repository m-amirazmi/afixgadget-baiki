import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { outlets, shopSettings } from "@/db/schema";
import { CounterLoginPage } from "@/modules/auth/components/counter-login-page";
import { getOptionalCounterContext } from "@/modules/auth/guards";
import { getActiveTerminal } from "@/modules/auth/counter-session";

export default async function LoginPage() {
  const ctx = await getOptionalCounterContext();
  const terminal = await getActiveTerminal();

  if (ctx.appSession && ctx.appSession.mode === "REMOTE") {
    redirect("/pos");
  }
  if (terminal && ctx.staff) {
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
      terminal={
        terminal
          ? {
              id: terminal.id,
              name: terminal.name,
              outletName: terminal.outlet.name,
            }
          : null
      }
    />
  );
}
