"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { RepairIssueOption } from "@/db/schema";
import {
  saveRepairIssueOptionAction,
  updateRepairIssueOptionStatusAction,
} from "@/modules/repair/actions";
import { useLanguage } from "@/modules/shared/language";

type RepairIssueOptionView = RepairIssueOption & {
  categoryName: string;
};

type RepairCategoryOption = {
  id: string;
  name: string;
};

function sortOptions(options: RepairIssueOptionView[]) {
  return [...options].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label),
  );
}

export function RepairIssueSettings({
  categories,
  initialOptions,
  initialError,
}: {
  categories: RepairCategoryOption[];
  initialOptions: RepairIssueOptionView[];
  initialError: string | null;
}) {
  const { t } = useLanguage();
  const [options, setOptions] = useState(initialOptions);
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [newLabel, setNewLabel] = useState("");
  const [newSortOrder, setNewSortOrder] = useState("0");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");
  const [editingSortOrder, setEditingSortOrder] = useState("0");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [message, setMessage] = useState<string | null>(null);

  const categoryOptions = sortOptions(
    options.filter((option) => option.categoryId === categoryId),
  );
  const selectedCategory = categories.find(
    (category) => category.id === categoryId,
  );

  const saveNewOption = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedCategory) return;

    setIsSaving(true);
    setError(null);
    setMessage(null);
    try {
      const result = await saveRepairIssueOptionAction({
        categoryId,
        label: newLabel,
        sortOrder: Number(newSortOrder),
        status: "ACTIVE",
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setOptions((current) =>
        sortOptions([
          ...current.filter((option) => option.id !== result.data.id),
          { ...result.data, categoryName: selectedCategory.name },
        ]),
      );
      setNewLabel("");
      setNewSortOrder(String(categoryOptions.length + 1));
      setMessage(t("repairIssueSaved"));
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : t("repairIssueLoadError"),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const beginEdit = (option: RepairIssueOptionView) => {
    setEditingId(option.id);
    setEditingLabel(option.label);
    setEditingSortOrder(String(option.sortOrder));
    setError(null);
    setMessage(null);
  };

  const saveEdit = async (option: RepairIssueOptionView) => {
    setIsSaving(true);
    setError(null);
    setMessage(null);
    try {
      const result = await saveRepairIssueOptionAction({
        id: option.id,
        categoryId: option.categoryId,
        label: editingLabel,
        sortOrder: Number(editingSortOrder),
        status: option.status,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setOptions((current) =>
        sortOptions(
          current.map((item) =>
            item.id === option.id
              ? { ...result.data, categoryName: option.categoryName }
              : item,
          ),
        ),
      );
      setEditingId(null);
      setMessage(t("repairIssueSaved"));
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : t("repairIssueLoadError"),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const toggleOptionStatus = async (option: RepairIssueOptionView) => {
    setIsSaving(true);
    setError(null);
    setMessage(null);
    try {
      const result = await updateRepairIssueOptionStatusAction({
        id: option.id,
        status: option.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setOptions((current) =>
        current.map((item) =>
          item.id === option.id
            ? { ...item, status: result.data.status }
            : item,
        ),
      );
      setMessage(t("repairIssueUpdated"));
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : t("repairIssueLoadError"),
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="border border-border border-l-[3px] border-l-primary bg-card p-5 sm:p-6">
        <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          {t("shopSettings")}
        </p>
        <h1 className="mt-1 text-xl font-black tracking-tight sm:text-2xl">
          {t("repairIssueSettingsTitle")}
        </h1>
        <p className="mt-2 text-base text-muted-foreground">
          {t("repairIssueSettingsDescription")}
        </p>
      </header>

      {error && (
        <p
          role="alert"
          className="border border-destructive/40 bg-destructive/5 p-3 text-base text-destructive"
        >
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="border border-primary/30 bg-primary/5 p-3 text-base"
        >
          {message}
        </p>
      )}

      <section className="space-y-5 border border-border bg-card p-5 sm:p-6">
        <div className="max-w-xl space-y-2">
          <label
            htmlFor="repair-issue-category"
            className="text-base font-semibold"
          >
            {t("repairIssueCategory")}
          </label>
          <select
            id="repair-issue-category"
            value={categoryId}
            onChange={(event) => {
              setCategoryId(event.target.value);
              setEditingId(null);
              setError(null);
              setMessage(null);
            }}
            disabled={categories.length === 0 || isSaving}
            className="h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <p className="text-sm text-muted-foreground">
          {t("repairIssueManageHelp")}
        </p>

        <ul className="divide-y divide-border border border-border">
          {categoryOptions.length === 0 ? (
            <li className="p-4 text-base text-muted-foreground">
              {t("repairIssueNoOptions")}
            </li>
          ) : (
            categoryOptions.map((option) => (
              <li
                key={option.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                {editingId === option.id ? (
                  <div className="grid flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
                    <div className="space-y-1">
                      <label
                        htmlFor={`issue-label-${option.id}`}
                        className="text-sm font-semibold"
                      >
                        {t("repairIssueOptionLabel")}
                      </label>
                      <input
                        id={`issue-label-${option.id}`}
                        value={editingLabel}
                        onChange={(event) =>
                          setEditingLabel(event.target.value)
                        }
                        maxLength={100}
                        className="h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor={`issue-order-${option.id}`}
                        className="text-sm font-semibold"
                      >
                        {t("repairIssueSortOrder")}
                      </label>
                      <input
                        id={`issue-order-${option.id}`}
                        type="number"
                        min="0"
                        step="1"
                        value={editingSortOrder}
                        onChange={(event) =>
                          setEditingSortOrder(event.target.value)
                        }
                        className="h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold">{option.label}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {t("repairIssueSortOrder")}: {option.sortOrder}
                      {option.status === "INACTIVE"
                        ? ` · ${t("repairIssueInactive")}`
                        : ""}
                    </p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {editingId === option.id ? (
                    <>
                      <Button
                        type="button"
                        onClick={() => saveEdit(option)}
                        disabled={isSaving}
                      >
                        {t("repairIssueSave")}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setEditingId(null)}
                        disabled={isSaving}
                      >
                        {t("repairIssueCancel")}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => beginEdit(option)}
                        disabled={isSaving}
                      >
                        {t("repairIssueEdit")}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => toggleOptionStatus(option)}
                        disabled={isSaving}
                      >
                        {option.status === "ACTIVE"
                          ? t("repairIssueDeactivate")
                          : t("repairIssueReactivate")}
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))
          )}
        </ul>

        <form
          onSubmit={saveNewOption}
          className="grid gap-4 border-t border-border pt-5 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end"
        >
          <div className="space-y-2">
            <label htmlFor="new-repair-issue" className="text-base font-semibold">
              {t("repairIssueOptionLabel")}
            </label>
            <input
              id="new-repair-issue"
              value={newLabel}
              onChange={(event) => setNewLabel(event.target.value)}
              maxLength={100}
              required
              disabled={!selectedCategory || isSaving}
              className="h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="new-repair-issue-order" className="text-base font-semibold">
              {t("repairIssueSortOrder")}
            </label>
            <input
              id="new-repair-issue-order"
              type="number"
              min="0"
              step="1"
              value={newSortOrder}
              onChange={(event) => setNewSortOrder(event.target.value)}
              required
              disabled={!selectedCategory || isSaving}
              className="h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
            />
          </div>
          <Button
            type="submit"
            disabled={!selectedCategory || isSaving || newLabel.trim() === ""}
          >
            {t("repairIssueAdd")}
          </Button>
        </form>
      </section>
    </div>
  );
}
