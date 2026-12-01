"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ShopSettings } from "@/db/schema";
import { updateShopSettingsAction } from "@/modules/shop/actions";
import { ManagementPageHeader } from "@/modules/shared/components/management-page-header";

export function ShopSettingsManagement({
  settings,
  initialError = null,
}: {
  settings?: ShopSettings | null;
  initialError?: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState(initialError);
  const [message, setMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError(null);
    setMessage(null);
    setIsSaving(true);
    try {
      const result = await updateShopSettingsAction({
        shopName: data.get("shopName"),
        registrationNo: data.get("registrationNo"),
        phone: data.get("phone"),
        email: data.get("email"),
        receiptHeader: data.get("receiptHeader"),
        receiptFooter: data.get("receiptFooter"),
        tncContent: data.get("tncContent"),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setMessage("Shop profile saved.");
      router.refresh();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to save shop profile.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <ManagementPageHeader
        title={settings?.shopName ?? "Shop profile"}
        description="Manage contact details, receipt text, and repair terms."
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
        onSubmit={saveSettings}
        className="grid gap-5 border border-border bg-card p-5 sm:grid-cols-2"
      >
        <label className="space-y-2 text-sm font-semibold">
          Shop name
          <Input
            name="shopName"
            required
            maxLength={120}
            defaultValue={settings?.shopName ?? ""}
            className="h-10 rounded-none"
          />
        </label>
        <label className="space-y-2 text-sm font-semibold">
          Registration number
          <Input
            name="registrationNo"
            maxLength={60}
            defaultValue={settings?.registrationNo ?? ""}
            className="h-10 rounded-none"
          />
        </label>
        <label className="space-y-2 text-sm font-semibold">
          Phone
          <Input
            name="phone"
            maxLength={30}
            defaultValue={settings?.phone ?? ""}
            className="h-10 rounded-none"
          />
        </label>
        <label className="space-y-2 text-sm font-semibold">
          Email
          <Input
            name="email"
            type="email"
            defaultValue={settings?.email ?? ""}
            className="h-10 rounded-none"
          />
        </label>
        <label className="space-y-2 text-sm font-semibold">
          Receipt header
          <textarea
            name="receiptHeader"
            maxLength={500}
            defaultValue={settings?.receiptHeader ?? ""}
            className="min-h-24 w-full border border-input bg-background p-3 text-sm"
          />
        </label>
        <label className="space-y-2 text-sm font-semibold">
          Receipt footer
          <textarea
            name="receiptFooter"
            maxLength={500}
            defaultValue={settings?.receiptFooter ?? ""}
            className="min-h-24 w-full border border-input bg-background p-3 text-sm"
          />
        </label>
        <label className="space-y-2 text-sm font-semibold sm:col-span-2">
          Terms &amp; Conditions
          <textarea
            name="tncContent"
            required
            defaultValue={settings?.tncContent ?? ""}
            className="min-h-48 w-full border border-input bg-background p-3 text-sm"
          />
        </label>
        <Button
          type="submit"
          disabled={isSaving}
          className="w-fit rounded-none sm:col-span-2"
        >
          {isSaving
            ? "Saving..."
            : settings
              ? "Save shop profile"
              : "Create shop profile"}
        </Button>
      </form>
    </div>
  );
}
