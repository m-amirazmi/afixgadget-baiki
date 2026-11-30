import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { outlets, shopSettings } from "@/db/schema";
import { getOptionalCounterContext } from "@/modules/auth/guards";
import { CounterLoginPanel } from "@/modules/auth/components/counter-login-panel";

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
        phone: shopSettings.phone,
      })
      .from(shopSettings)
      .limit(1),
  ]);

  const hasTerminalSession = Boolean(ctx.terminalSession && ctx.terminalUser);

  return (
    <main className="relative flex min-h-screen w-full flex-col justify-between overflow-x-hidden bg-[#111114] text-[#f5f5f5] selection:bg-[#ffd100] selection:text-[#111114] afix-grid-bg">
      {/* Signature Diagonal Yellow Architectural Slash */}
      <div
        aria-hidden="true"
        style={{ clipPath: "polygon(22% 0, 100% 0, 100% 100%, 0% 100%)" }}
        className="pointer-events-none fixed inset-y-0 right-0 hidden w-[34%] bg-[#ffd100] lg:block"
      />

      {/* Top Yellow Brand Bar */}
      <div className="relative z-10 h-1.5 w-full bg-[#ffd100]" />

      {/* Top Terminal Status Header */}
      <header className="relative z-10 border-b border-[#303036] bg-[#111114]/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 text-sm tracking-wider uppercase sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center border border-[#ffd100] bg-[#1a1a1d] text-base font-black tracking-tighter text-[#ffd100]">
              AFX
            </div>
            <div>
              <div className="text-base font-black tracking-tight text-[#f5f5f5]">
                AFIX <span className="text-[#ffd100]">GADGET</span>
              </div>
              <div className="text-sm font-medium tracking-[0.16em] text-[#a1a1aa]">
                BAIKI POS SYSTEM
              </div>
            </div>
          </div>

          <span className="inline-flex items-center gap-2 border border-[#303036] bg-[#1a1a1d] px-3 py-1.5 font-mono text-sm text-[#a1a1aa]">
            <span
              className={`h-2 w-2 rounded-full ${
                hasTerminalSession ? "bg-emerald-400" : "bg-[#ffd100]"
              }`}
            />
            {hasTerminalSession ? "TERMINAL AKTIF" : "PERLU AKTIVASI"}
          </span>
        </div>
      </header>

      {/* Main Split Content */}
      <div className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-10 px-4 py-8 sm:px-6 lg:grid-cols-12">
        {/* Left Column: Brand & Status */}
        <section className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-2 border border-[#ffd100]/40 bg-[#ffd100]/10 px-3 py-1 text-sm font-bold tracking-widest text-[#ffd100] uppercase">
            <span>●</span> SISTEM KAUNTER &amp; SERVIS
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl font-black leading-[1.08] tracking-tight text-[#f5f5f5] uppercase sm:text-5xl">
              KAUNTER <span className="text-[#ffd100]">PIN</span> &amp;
              <br />
              PENGURUSAN <span className="text-[#ffd100]">KEDAI</span>
            </h1>

            <p className="max-w-md text-base leading-relaxed text-[#a1a1aa]">
              {hasTerminalSession ? (
                <>
                  Terminal telah disahkan. Masukkan{" "}
                  <strong className="text-[#f5f5f5]">4-digit PIN staf</strong>{" "}
                  untuk memulakan syif kaunter.
                </>
              ) : (
                <>
                  Terminal baharu dikesan. Sila log masuk menggunakan{" "}
                  <strong className="text-[#f5f5f5]">
                    emel Owner atau Outlet Manager
                  </strong>{" "}
                  terlebih dahulu untuk mengaktifkan kaunter.
                </>
              )}
            </p>
          </div>

          {/* 3px Yellow Left-Border Info Blocks */}
          <div className="grid max-w-md grid-cols-1 gap-3">
            <div className="border border-[#303036] border-l-[3px] border-l-[#ffd100] bg-[#1a1a1d] p-3.5">
              <div className="text-sm font-bold tracking-widest text-[#a1a1aa] uppercase">
                STATUS TERMINAL
              </div>
              <div className="mt-1 flex items-center gap-2 text-base font-bold text-[#f5f5f5]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    hasTerminalSession ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                {hasTerminalSession ? "TERMINAL AKTIF" : "PERLU AKTIVASI"}
              </div>
            </div>

            <div className="border border-[#303036] border-l-[3px] border-l-[#ffd100] bg-[#1a1a1d] p-3.5">
              <div className="text-sm font-bold tracking-widest text-[#a1a1aa] uppercase">
                CAWANGAN SEMASA
              </div>
              <div className="mt-1 truncate text-base font-bold text-[#ffd100] uppercase">
                {ctx.outlet ? ctx.outlet.name : "BELUM DITETAPKAN"}
              </div>
            </div>
          </div>

          {/* Registered Branches Strip */}
          {activeOutlets.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="text-sm font-bold tracking-widest text-[#a1a1aa] uppercase">
                CAWANGAN BERDAFTAR ({activeOutlets.length})
              </div>
              <div className="flex flex-wrap gap-2">
                {activeOutlets.map((branch) => {
                  const isCurrent = branch.id === ctx.outlet?.id;
                  return (
                    <span
                      key={branch.id}
                      className={`border px-2.5 py-1 text-sm font-semibold tracking-wide uppercase ${
                        isCurrent
                          ? "border-[#ffd100] bg-[#ffd100] text-[#111114]"
                          : "border-[#303036] bg-[#1a1a1d] text-[#a1a1aa]"
                      }`}
                    >
                      {branch.name} {branch.isHq ? "(HQ)" : ""}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Login Card */}
        <section className="flex justify-center lg:col-span-6 lg:justify-end">
          <CounterLoginPanel
            outlets={activeOutlets}
            initialOutletId={ctx.outlet?.id ?? activeOutlets[0]?.id ?? null}
            hasTerminalSession={hasTerminalSession}
            terminalUserRole={ctx.terminalUser?.role ?? null}
          />
        </section>
      </div>

      {/* Bottom Footer */}
      <footer className="relative z-10 border-t border-[#303036] bg-[#111114]/90 px-4 py-3 text-sm text-[#a1a1aa] sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <span>
            {settings?.shopName ?? "AFIX GADGET"} &bull; BAIKI POS v1.0
          </span>
          <span className="hidden font-mono uppercase sm:inline">
            KEYBOARD: [0-9] &bull; [BACKSPACE] &bull; [ESC]
          </span>
        </div>
      </footer>
    </main>
  );
}
