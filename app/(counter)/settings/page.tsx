import { redirect } from "next/navigation";
import {
  AuthGuardError,
  requireRole,
} from "@/modules/auth/guards";
import { RepairIssueSettings } from "@/modules/repair/components/repair-issue-settings";
import {
  listRepairIssueOptionsForSettingsAction,
} from "@/modules/repair/actions";
import { getTaxonomyTreeAction } from "@/modules/taxonomy/actions";
import {
  bindCurrentBrowserTerminalAction,
  listTerminalsAction,
  revokeTerminalAction,
} from "@/modules/auth/actions";
import { listOutletsAction } from "@/modules/shop/actions";

export default async function ShopSettingsPage() {
  try {
    await requireRole(["OWNER"]);
  } catch (error) {
    if (error instanceof AuthGuardError && error.code === "FORBIDDEN") {
      redirect("/pos");
    }
    throw error;
  }

  const [taxonomyResult, issueOptionsResult, terminalsResult, outletsResult] = await Promise.all([
    getTaxonomyTreeAction("REPAIR"),
    listRepairIssueOptionsForSettingsAction(),
    listTerminalsAction(),
    listOutletsAction(true),
  ]);
  const errors = [
    ...(!taxonomyResult.ok ? [taxonomyResult.error] : []),
    ...(!issueOptionsResult.ok ? [issueOptionsResult.error] : []),
  ];

  return (
    <div className="space-y-6">
      <section className="border border-border bg-card p-4">
        <h2 className="text-lg font-black uppercase">Counter Terminals</h2>
        <div className="mt-4 grid gap-3">
          {terminalsResult.ok &&
            terminalsResult.data.map((terminal) => (
              <div
                key={terminal.id}
                className="flex flex-wrap items-center justify-between gap-3 border border-border p-3"
              >
                <div>
                  <div className="font-bold">{terminal.name}</div>
                  <div className="text-sm text-muted-foreground">
                    {terminal.outlet.name} · {terminal.status} ·{" "}
                    {terminal.activatedBy?.name ?? "Unknown activator"} ·{" "}
                    {terminal.lastSeenAt
                      ? terminal.lastSeenAt.toLocaleString()
                      : "Never seen"}
                  </div>
                </div>
                {terminal.status === "ACTIVE" && (
                  <form
                    action={async () => {
                      "use server";
                      await revokeTerminalAction(terminal.id);
                    }}
                  >
                    <button
                      type="submit"
                      className="rounded-none border border-destructive px-3 py-2 text-sm font-bold text-destructive uppercase"
                    >
                      Revoke
                    </button>
                  </form>
                )}
              </div>
            ))}
          {terminalsResult.ok && terminalsResult.data.length === 0 && (
            <p className="text-sm text-muted-foreground">No terminals configured.</p>
          )}
        </div>
        <form
          action={async (formData) => {
            "use server";
            await bindCurrentBrowserTerminalAction({
              terminalName: String(formData.get("terminalName") ?? ""),
              outletId: String(formData.get("outletId") ?? ""),
            });
          }}
          className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-[1fr_1fr_auto]"
        >
          <input
            name="terminalName"
            placeholder="e.g. Front Counter 1"
            className="h-10 rounded-none border border-border bg-background px-3"
          />
          <select
            name="outletId"
            className="h-10 rounded-none border border-border bg-background px-3"
            defaultValue={outletsResult.ok ? outletsResult.data[0]?.id : ""}
          >
            {outletsResult.ok &&
              outletsResult.data.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}{outlet.isHq ? " (HQ)" : ""}
                </option>
              ))}
          </select>
          <button
            type="submit"
            className="h-10 rounded-none bg-primary px-4 text-sm font-bold text-primary-foreground uppercase"
          >
            Bind Current Browser
          </button>
        </form>
      </section>
      <RepairIssueSettings
        categories={
          taxonomyResult.ok
            ? taxonomyResult.data.map(({ id, name }) => ({ id, name }))
            : []
        }
        initialOptions={
          issueOptionsResult.ok ? issueOptionsResult.data : []
        }
        initialError={errors.length > 0 ? errors.join(" ") : null}
      />
    </div>
  );
}
