import { requireCounterSession } from "@/modules/auth/guards";

export default async function PosPlaceholderPage() {
  const ctx = await requireCounterSession();

  return (
    <div className="space-y-4">
      <div className="border border-border border-l-[3px] border-l-[#ffd100] bg-card p-5">
        <div className="text-[11px] font-bold tracking-widest text-muted-foreground uppercase">
          COUNTER SHELL AKTIF // STEP 5.1 VERIFIED
        </div>
        <h1 className="mt-1 text-2xl font-black tracking-tight uppercase">
          POS CHECKOUT — {ctx.outlet.name}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Log masuk sebagai <strong>{ctx.staff.name}</strong> ({ctx.staff.role}
          ). Modul POS Checkout penuh akan dibina pada Step 5.6.
        </p>
      </div>
    </div>
  );
}
