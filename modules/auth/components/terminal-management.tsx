"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  bindCurrentBrowserTerminalAction,
  revokeTerminalAction,
} from "@/modules/auth/actions";
import { ManagementPageHeader } from "@/modules/shared/components/management-page-header";

type OutletOption = {
  id: string;
  name: string;
  isHq: boolean;
};

export type TerminalDetail = {
  id: string;
  name: string;
  outletName: string;
  status: "ACTIVE" | "REVOKED";
  activatedBy: string;
  lastSeenAt: string | null;
  createdAt: string;
};

export function TerminalCreateForm({
  outlets,
  initialError = null,
}: {
  outlets: OutletOption[];
  initialError?: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState(initialError);
  const [isSaving, setIsSaving] = useState(false);

  const bindTerminal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError(null);
    setIsSaving(true);
    try {
      const result = await bindCurrentBrowserTerminalAction({
        terminalName: String(data.get("terminalName") ?? ""),
        outletId: String(data.get("outletId") ?? ""),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(`/manage/terminals/${result.data.terminalId}`);
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to bind this browser as a terminal.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <ManagementPageHeader
        title="Bind terminal"
        description="Binding a terminal activates this browser and starts the Owner counter session."
        backHref="/manage/terminals"
      />
      {error && (
        <p role="alert" className="border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {outlets.length === 0 ? (
        <p className="border border-border bg-card p-5 text-sm text-muted-foreground">
          Create an active outlet before binding a terminal.
        </p>
      ) : (
        <form
          onSubmit={bindTerminal}
          className="grid gap-5 border border-border bg-card p-5 sm:grid-cols-2"
        >
          <label className="space-y-2 text-sm font-semibold">
            Terminal name
            <Input
              name="terminalName"
              maxLength={100}
              placeholder="Front Counter 1"
              className="h-10 rounded-none"
            />
          </label>
          <label className="space-y-2 text-sm font-semibold">
            Outlet
            <select
              name="outletId"
              required
              defaultValue={outlets[0]?.id}
              className="h-10 w-full border border-input bg-background px-3 text-sm"
            >
              {outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}{outlet.isHq ? " (HQ)" : ""}
                </option>
              ))}
            </select>
          </label>
          <Button
            type="submit"
            disabled={isSaving}
            className="w-fit rounded-none sm:col-span-2"
          >
            {isSaving ? "Binding..." : "Bind this browser"}
          </Button>
        </form>
      )}
    </div>
  );
}

function TerminalDetailView({
  terminal,
}: {
  terminal: TerminalDetail;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const revoke = async () => {
    setError(null);
    setIsSaving(true);
    try {
      const result = await revokeTerminalAction(terminal.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push("/manage/terminals");
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to revoke this terminal.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <ManagementPageHeader
        title={terminal.name}
        description="Terminal activation details and status."
        backHref="/manage/terminals"
      />
      {error && (
        <p role="alert" className="border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <section className="grid gap-5 border border-border bg-card p-5 sm:grid-cols-2">
        <DetailValue label="Outlet" value={terminal.outletName} />
        <DetailValue label="Status" value={terminal.status} />
        <DetailValue label="Activated by" value={terminal.activatedBy} />
        <DetailValue label="Created" value={terminal.createdAt} />
        <DetailValue label="Last seen" value={terminal.lastSeenAt ?? "Never"} />
      </section>
      {terminal.status === "ACTIVE" && (
        <Button
          type="button"
          variant="destructive"
          disabled={isSaving}
          onClick={revoke}
          className="rounded-none"
        >
          {isSaving ? "Revoking..." : "Revoke terminal"}
        </Button>
      )}
    </div>
  );
}

export { TerminalDetailView, TerminalDetailView as default };

function DetailValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
        {label}
      </p>
      <p className="font-medium">{value}</p>
    </div>
  );
}
