"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { RepairIssueOption } from "@/db/schema";
import { saveRepairIssueOptionAction } from "@/modules/repair/actions";
import { ManagementPageHeader } from "@/modules/shared/components/management-page-header";

export function RepairIssueForm({
  issue,
  initialError = null,
}: {
  issue?: RepairIssueOption;
  initialError?: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState(initialError);
  const [isSaving, setIsSaving] = useState(false);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError(null);
    setIsSaving(true);
    try {
      const result = await saveRepairIssueOptionAction({
        id: issue?.id,
        label: data.get("label"),
        sortOrder: data.get("sortOrder"),
        status: data.get("status"),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }

      if (!issue) {
        router.push(`/manage/issues/${result.data.id}`);
      } else {
        router.refresh();
      }
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save repair issue.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <ManagementPageHeader
        title={issue ? issue.label : "Create repair issue"}
        description="Issue choices are global and available for every repair device."
        backHref="/manage/issues"
      />
      {error && (
        <p role="alert" className="border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <form
        onSubmit={save}
        className="grid gap-5 border border-border bg-card p-5 sm:grid-cols-2"
      >
        <label className="space-y-2 text-sm font-semibold">
          Issue label
          <Input
            name="label"
            required
            maxLength={100}
            defaultValue={issue?.label ?? ""}
            className="h-10 rounded-none"
          />
        </label>
        <label className="space-y-2 text-sm font-semibold">
          Display order
          <Input
            name="sortOrder"
            type="number"
            min="0"
            step="1"
            required
            defaultValue={issue?.sortOrder ?? 0}
            className="h-10 rounded-none"
          />
        </label>
        <label className="space-y-2 text-sm font-semibold sm:col-span-2">
          Status
          <select
            name="status"
            defaultValue={issue?.status ?? "ACTIVE"}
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
          {isSaving ? "Saving..." : issue ? "Save issue" : "Create issue"}
        </Button>
      </form>
    </div>
  );
}
