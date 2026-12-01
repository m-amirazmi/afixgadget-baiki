"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Outlet } from "@/db/schema";
import {
  createOutletAction,
  updateOutletAction,
} from "@/modules/shop/actions";
import { ManagementPageHeader } from "@/modules/shared/components/management-page-header";

function nullableValue(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  return text === "" ? null : text;
}

export function OutletManagement({
  outlet,
  isFirstOutlet = false,
  initialError = null,
}: {
  outlet?: Outlet;
  isFirstOutlet?: boolean;
  initialError?: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState(initialError);
  const [message, setMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const saveOutlet = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError(null);
    setMessage(null);
    setIsSaving(true);
    const input = {
      name: data.get("name"),
      address: nullableValue(data.get("address")),
      phone: nullableValue(data.get("phone")),
      receiptHeader: nullableValue(data.get("receiptHeader")),
      receiptFooter: nullableValue(data.get("receiptFooter")),
      isHq: data.get("isHq") === "on",
      status: String(data.get("status") ?? "ACTIVE"),
    };

    try {
      const result = outlet
        ? await updateOutletAction({ ...input, id: outlet.id })
        : await createOutletAction(input);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      if (!outlet) {
        router.push(`/manage/outlets/${result.data.id}`);
      } else {
        setMessage("Outlet details saved.");
        router.refresh();
      }
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to save outlet.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <ManagementPageHeader
        title={outlet?.name ?? "Create outlet"}
        description="Configure outlet contact details, receipt text, HQ designation, and status."
        backHref="/manage/outlets"
      />
      {error && (
        <p role="alert" className="border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="border border-primary/30 bg-primary/5 p-3 text-sm">
          {message}
        </p>
      )}
      <form
        onSubmit={saveOutlet}
        className="grid gap-5 border border-border bg-card p-5 sm:grid-cols-2"
      >
        <label className="space-y-2 text-sm font-semibold">
          Outlet name
          <Input
            name="name"
            required
            maxLength={100}
            defaultValue={outlet?.name ?? ""}
            className="h-10 rounded-none"
          />
        </label>
        <label className="space-y-2 text-sm font-semibold">
          Phone
          <Input
            name="phone"
            maxLength={30}
            defaultValue={outlet?.phone ?? ""}
            className="h-10 rounded-none"
          />
        </label>
        <label className="space-y-2 text-sm font-semibold sm:col-span-2">
          Address
          <Input
            name="address"
            maxLength={300}
            defaultValue={outlet?.address ?? ""}
            className="h-10 rounded-none"
          />
        </label>
        <label className="space-y-2 text-sm font-semibold">
          Receipt header
          <textarea
            name="receiptHeader"
            maxLength={500}
            defaultValue={outlet?.receiptHeader ?? ""}
            className="min-h-24 w-full border border-input bg-background p-3 text-sm"
          />
        </label>
        <label className="space-y-2 text-sm font-semibold">
          Receipt footer
          <textarea
            name="receiptFooter"
            maxLength={500}
            defaultValue={outlet?.receiptFooter ?? ""}
            className="min-h-24 w-full border border-input bg-background p-3 text-sm"
          />
        </label>
        <label className="flex items-center gap-3 text-sm font-semibold">
          <input
            type="checkbox"
            name="isHq"
            defaultChecked={outlet?.isHq ?? isFirstOutlet}
            className="size-4 accent-primary"
          />
          Head office
        </label>
        <label className="space-y-2 text-sm font-semibold">
          Status
          <select
            name="status"
            defaultValue={outlet?.status ?? "ACTIVE"}
            className="h-10 w-full border border-input bg-background px-3 text-sm"
          >
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </label>
        <Button
          type="submit"
          disabled={isSaving}
          className="w-fit rounded-none sm:col-span-2"
        >
          {isSaving ? "Saving..." : outlet ? "Save outlet" : "Create outlet"}
        </Button>
      </form>
    </div>
  );
}
