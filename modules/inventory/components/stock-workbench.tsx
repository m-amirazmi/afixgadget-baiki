"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Boxes,
  History,
  PackagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  Tags,
  Warehouse,
} from "lucide-react";
import type { CatalogItem, SerializedUnit, User } from "@/db/schema";
import {
  adjustStockAction,
  listAvailableSerializedUnitsAction,
  listCatalogWithStockAction,
  listStockMovementsAction,
  registerSerializedUnitAction,
  saveCatalogItemAction,
  stockInAction,
  transferStockAction,
} from "@/modules/inventory/actions";
import type {
  ActionResult,
  CatalogItemWithStockDTO,
  InventoryOutletOption,
  InventorySerializedUnitDTO,
  StockMovementDTO,
} from "@/modules/inventory/schema";
import type { TaxonomyTreeNode } from "@/modules/taxonomy/schema";
import {
  useLanguage,
  type TranslationKey,
} from "@/modules/shared/language";

type StockTab = "catalog" | "stock" | "serials" | "movements";

const EMPTY_FORM = {
  type: "RETAIL" as CatalogItem["type"],
  name: "",
  sku: "",
  barcode: "",
  categoryId: "",
  brandId: "",
  modelId: "",
  costPrice: "0.00",
  sellPrice: "0.00",
  trackStock: true,
  trackSerial: false,
  minAlert: "0",
  status: "ACTIVE" as CatalogItem["status"],
};

const TYPE_LABELS: Record<CatalogItem["type"], TranslationKey> = {
  RETAIL: "stockRetail",
  PART: "stockPart",
  SERVICE: "stockService",
};

const STATUS_LABELS: Record<CatalogItem["status"], TranslationKey> = {
  ACTIVE: "stockActive",
  INACTIVE: "stockInactive",
};

const CONDITION_LABELS: Record<
  SerializedUnit["condition"],
  TranslationKey
> = {
  NEW: "stockConditionNew",
  USED: "stockConditionUsed",
  REFURBISHED: "stockConditionRefurbished",
};

const MOVEMENT_LABELS: Record<StockMovementDTO["type"], TranslationKey> = {
  STOCK_IN: "stockMovementSTOCK_IN",
  SALE: "stockMovementSALE",
  REPAIR_PART: "stockMovementREPAIR_PART",
  TRANSFER: "stockMovementTRANSFER",
  ADJUSTMENT: "stockMovementADJUSTMENT",
};

function formatMoney(value: string | number) {
  return `RM ${Number(value).toFixed(2)}`;
}

function getError<T>(result: ActionResult<T>): string | null {
  return result.ok ? null : result.error;
}

export function StockWorkbench({
  initialItems,
  outlets,
  taxonomy,
  activeOutletId,
  staffRole,
  initialError,
}: {
  initialItems: CatalogItemWithStockDTO[];
  outlets: InventoryOutletOption[];
  taxonomy: TaxonomyTreeNode[];
  activeOutletId: string;
  staffRole: User["role"];
  initialError: string | null;
}) {
  const { t } = useLanguage();
  const [items, setItems] = useState(initialItems);
  const [tab, setTab] = useState<StockTab>("catalog");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedItemId, setSelectedItemId] = useState("");
  const [editingItem, setEditingItem] = useState<CatalogItem | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [stockQuantity, setStockQuantity] = useState("1");
  const [stockNote, setStockNote] = useState("");
  const [adjustment, setAdjustment] = useState({
    quantityDelta: "-1",
    note: "",
    managerPin: "",
  });
  const [transfer, setTransfer] = useState({
    fromOutletId: activeOutletId,
    toOutletId: "",
    quantity: "1",
    note: "",
  });
  const [serial, setSerial] = useState({
    imeiOrSerial: "",
    condition: "USED" as SerializedUnit["condition"],
    costPrice: "",
    sellPrice: "",
  });
  const [units, setUnits] = useState<InventorySerializedUnitDTO[]>([]);
  const [movements, setMovements] = useState<StockMovementDTO[]>([]);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const activeOutlet = outlets.find((outlet) => outlet.id === activeOutletId);
  const selectedItem =
    items.find((item) => item.id === selectedItemId) ?? null;
  const filteredItems = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return items.filter((item) => {
      if (typeFilter !== "ALL" && item.type !== typeFilter) return false;
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      return (
        !needle ||
        [
          item.name,
          item.sku ?? "",
          item.barcode ?? "",
          item.categoryName ?? "",
          item.brandName ?? "",
          item.modelName ?? "",
        ]
          .join(" ")
          .toLocaleLowerCase()
          .includes(needle)
      );
    });
  }, [items, search, statusFilter, typeFilter]);
  const selectedCategory = taxonomy.find(
    (category) => category.id === form.categoryId,
  );
  const brands = selectedCategory?.brands ?? [];
  const models =
    brands.find((brand) => brand.id === form.brandId)?.models ?? [];
  const isOwner = staffRole === "OWNER";
  const currentStock =
    selectedItem?.branchStocks.find(
      (branch) => branch.outletId === activeOutletId,
    )?.quantity ?? 0;

  async function refreshCatalog() {
    const result = await listCatalogWithStockAction();
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setItems(result.data);
  }

  async function refreshUnits(catalogItemId: string) {
    const result = await listAvailableSerializedUnitsAction(catalogItemId);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setUnits(result.data);
  }

  async function refreshMovements(catalogItemId?: string) {
    const result = await listStockMovementsAction({
      outletId: activeOutletId,
      catalogItemId,
      limit: 100,
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setMovements(result.data);
  }

  async function finishAction<T>(
    action: () => Promise<ActionResult<T>>,
    successMessage: string,
    afterSuccess?: () => Promise<void>,
  ) {
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      const result = await action();
      const actionError = getError(result);
      if (actionError) {
        setError(actionError);
        return false;
      }
      setNotice(successMessage);
      await afterSuccess?.();
      return true;
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : t("stockUnexpectedError"),
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  function startCreate() {
    setEditingItem(null);
    setForm({ ...EMPTY_FORM });
    setError(null);
    setTab("catalog");
  }

  function startEdit(item: CatalogItem) {
    setEditingItem(item);
    setForm({
      type: item.type,
      name: item.name,
      sku: item.sku ?? "",
      barcode: item.barcode ?? "",
      categoryId: item.categoryId ?? "",
      brandId: item.brandId ?? "",
      modelId: item.modelId ?? "",
      costPrice: item.costPrice,
      sellPrice: item.sellPrice,
      trackStock: item.trackStock,
      trackSerial: item.trackSerial,
      minAlert:
        String(
          items
            .find((entry) => entry.id === item.id)
            ?.branchStocks.find((branch) => branch.outletId === activeOutletId)
            ?.minAlert ?? 0,
        ),
      status: item.status,
    });
    setTab("catalog");
  }

  async function submitCatalogItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = {
      ...form,
      id: editingItem?.id,
      costPrice: form.costPrice,
      sellPrice: form.sellPrice,
      minAlert: Number(form.minAlert),
    };
    const saved = await finishAction(
      () => saveCatalogItemAction(data),
      editingItem ? t("stockItemUpdated") : t("stockItemCreated"),
      async () => {
        await refreshCatalog();
        setEditingItem(null);
        setForm({ ...EMPTY_FORM });
      },
    );
    if (saved && editingItem) setSelectedItemId(editingItem.id);
  }

  async function submitStockIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedItem) return;
    await finishAction(
      () =>
        stockInAction({
          catalogItemId: selectedItem.id,
          quantity: Number(stockQuantity),
          note: stockNote,
        }),
      t("stockStockInSaved"),
      refreshCatalog,
    );
  }

  async function submitAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedItem) return;
    const saved = await finishAction(
      () =>
        adjustStockAction({
          catalogItemId: selectedItem.id,
          quantityDelta: Number(adjustment.quantityDelta),
          note: adjustment.note,
          managerPin: adjustment.managerPin,
        }),
      t("stockAdjustmentSaved"),
      refreshCatalog,
    );
    if (saved)
      setAdjustment({ quantityDelta: "-1", note: "", managerPin: "" });
  }

  async function submitTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedItem) return;
    const saved = await finishAction(
      () =>
        transferStockAction({
          catalogItemId: selectedItem.id,
          fromOutletId: isOwner
            ? transfer.fromOutletId
            : activeOutletId,
          toOutletId: transfer.toOutletId,
          quantity: Number(transfer.quantity),
          note: transfer.note,
        }),
      t("stockTransferSaved"),
      refreshCatalog,
    );
    if (saved)
      setTransfer({
        ...transfer,
        fromOutletId: activeOutletId,
        quantity: "1",
        note: "",
      });
  }

  async function submitSerial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedItem) return;
    const saved = await finishAction(
      () =>
        registerSerializedUnitAction({
          catalogItemId: selectedItem.id,
          imeiOrSerial: serial.imeiOrSerial,
          condition: serial.condition,
          costPrice: serial.costPrice || null,
          sellPrice: serial.sellPrice || null,
        }),
      t("stockSerialSaved"),
      async () => {
        await refreshCatalog();
        await refreshUnits(selectedItem.id);
      },
    );
    if (saved)
      setSerial({
        imeiOrSerial: "",
        condition: "USED",
        costPrice: "",
        sellPrice: "",
      });
  }

  function changeTab(nextTab: StockTab) {
    setTab(nextTab);
    setError(null);
    if (nextTab === "movements") void refreshMovements(selectedItemId || undefined);
    if (nextTab === "serials" && selectedItemId)
      void refreshUnits(selectedItemId);
  }

  function selectItem(id: string) {
    setSelectedItemId(id);
    setError(null);
    if (tab === "serials") void refreshUnits(id);
    if (tab === "movements") void refreshMovements(id);
  }

  const tabButton = (value: StockTab, label: string, icon: ReactNode) => (
    <button
      key={value}
      type="button"
      onClick={() => changeTab(value)}
      aria-pressed={tab === value}
      className={`flex min-h-10 items-center gap-2 border-b-2 px-3 text-xs font-bold tracking-wider uppercase transition-colors ${
        tab === value
          ? "border-primary text-primary"
          : "border-transparent text-muted-foreground hover:text-foreground"
      }`}
    >
      {icon}
      {label}
    </button>
  );

  return (
    <div className="space-y-5">
      <header className="border border-border border-l-[3px] border-l-primary bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
              {t("stockInventory")}
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight uppercase">
              {t("stockCatalog")}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("stockSubtitle")}
            </p>
          </div>
          <div className="flex items-center gap-2 border border-border bg-background px-3 py-2 text-sm font-bold uppercase">
            <Warehouse className="h-4 w-4 text-primary" />
            {activeOutlet?.name ?? t("branch")}
          </div>
        </div>
      </header>

      {error && (
        <p
          role="alert"
          className="border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="border border-emerald-700/40 bg-emerald-700/5 p-3 text-sm text-emerald-800 dark:text-emerald-300"
        >
          {notice}
        </p>
      )}

      <nav className="flex flex-wrap border-b border-border bg-card">
        {tabButton("catalog", t("stockCatalogTab"), <Tags className="h-4 w-4" />)}
        {tabButton("stock", t("stockOperations"), <Boxes className="h-4 w-4" />)}
        {tabButton(
          "serials",
          t("stockSerializedUnits"),
          <Smartphone className="h-4 w-4" />,
        )}
        {tabButton(
          "movements",
          t("stockMovementHistory"),
          <History className="h-4 w-4" />,
        )}
      </nav>

      {tab === "catalog" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[220px] flex-1 text-xs font-bold tracking-wider uppercase">
              {t("stockSearch")}
              <span className="relative mt-1 block">
                <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="h-10 w-full rounded-none border border-border bg-background pl-9 pr-3 text-sm font-normal normal-case outline-none focus:border-primary"
                  placeholder={t("stockSearchPlaceholder")}
                />
              </span>
            </label>
            <label className="text-xs font-bold tracking-wider uppercase">
              {t("stockType")}
              <select
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value)}
                className="mt-1 block h-10 min-w-36 rounded-none border border-border bg-background px-2 text-sm font-normal"
              >
                <option value="ALL">{t("stockAllTypes")}</option>
                <option value="RETAIL">{t("stockRetail")}</option>
                <option value="PART">{t("stockPart")}</option>
                <option value="SERVICE">{t("stockService")}</option>
              </select>
            </label>
            <label className="text-xs font-bold tracking-wider uppercase">
              {t("stockStatus")}
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="mt-1 block h-10 min-w-36 rounded-none border border-border bg-background px-2 text-sm font-normal"
              >
                <option value="ALL">{t("stockAllStatuses")}</option>
                <option value="ACTIVE">{t("stockActive")}</option>
                <option value="INACTIVE">{t("stockInactive")}</option>
              </select>
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => void refreshCatalog()}
              className="inline-flex h-10 items-center gap-2 border border-border bg-card px-3 text-xs font-bold uppercase hover:border-primary disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" />
              {t("stockRefresh")}
            </button>
            <button
              type="button"
              onClick={startCreate}
              className="inline-flex h-10 items-center gap-2 border border-primary bg-primary px-3 text-xs font-bold text-primary-foreground uppercase hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" />
              {t("stockAddItem")}
            </button>
          </div>

          <form
            onSubmit={submitCatalogItem}
            className="border border-border bg-card p-4"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black tracking-wider uppercase">
                {editingItem ? t("stockEditItem") : t("stockNewItem")}
              </h2>
              {editingItem && (
                <button
                  type="button"
                  onClick={startCreate}
                  className="text-xs font-bold text-muted-foreground underline"
                >
                  {t("stockCancelEdit")}
                </button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <label className="text-xs font-bold uppercase">
                {t("stockItemName")}
                <input
                  required
                  maxLength={140}
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal normal-case"
                />
              </label>
              <label className="text-xs font-bold uppercase">
                {t("stockType")}
                <select
                  value={form.type}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      type: event.target.value as CatalogItem["type"],
                      trackStock:
                        event.target.value === "SERVICE" ? false : true,
                      trackSerial: false,
                    })
                  }
                  className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                >
                  <option value="RETAIL">{t("stockRetail")}</option>
                  <option value="PART">{t("stockPart")}</option>
                  <option value="SERVICE">{t("stockService")}</option>
                </select>
              </label>
              <label className="text-xs font-bold uppercase">
                {t("stockSku")}
                <input
                  maxLength={60}
                  value={form.sku}
                  onChange={(event) =>
                    setForm({ ...form, sku: event.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal normal-case"
                />
              </label>
              <label className="text-xs font-bold uppercase">
                {t("stockBarcode")}
                <input
                  maxLength={80}
                  value={form.barcode}
                  onChange={(event) =>
                    setForm({ ...form, barcode: event.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal normal-case"
                />
              </label>
              <label className="text-xs font-bold uppercase">
                {t("stockCategory")}
                <select
                  value={form.categoryId}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      categoryId: event.target.value,
                      brandId: "",
                      modelId: "",
                    })
                  }
                  className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                >
                  <option value="">{t("stockNoCategory")}</option>
                  {taxonomy.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-bold uppercase">
                {t("stockBrand")}
                <select
                  value={form.brandId}
                  disabled={!form.categoryId}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      brandId: event.target.value,
                      modelId: "",
                    })
                  }
                  className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal disabled:opacity-50"
                >
                  <option value="">{t("stockNoBrand")}</option>
                  {brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-bold uppercase">
                {t("stockModel")}
                <select
                  value={form.modelId}
                  disabled={!form.brandId}
                  onChange={(event) =>
                    setForm({ ...form, modelId: event.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal disabled:opacity-50"
                >
                  <option value="">{t("stockNoModel")}</option>
                  {models.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-bold uppercase">
                {t("stockCostPrice")}
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={form.costPrice}
                  onChange={(event) =>
                    setForm({ ...form, costPrice: event.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold uppercase">
                {t("stockSellPrice")}
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={form.sellPrice}
                  onChange={(event) =>
                    setForm({ ...form, sellPrice: event.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold uppercase">
                {t("stockMinAlert")}
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={form.minAlert}
                  onChange={(event) =>
                    setForm({ ...form, minAlert: event.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold uppercase">
                {t("stockStatus")}
                <select
                  value={form.status}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      status: event.target.value as CatalogItem["status"],
                    })
                  }
                  className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                >
                  <option value="ACTIVE">{t("stockActive")}</option>
                  <option value="INACTIVE">{t("stockInactive")}</option>
                </select>
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-5">
              <label className="flex items-center gap-2 text-xs font-bold uppercase">
                <input
                  type="checkbox"
                  checked={form.trackStock && form.type !== "SERVICE"}
                  disabled={form.type === "SERVICE" || form.trackSerial}
                  onChange={(event) =>
                    setForm({ ...form, trackStock: event.target.checked })
                  }
                />
                {t("stockTrackQuantity")}
              </label>
              <label className="flex items-center gap-2 text-xs font-bold uppercase">
                <input
                  type="checkbox"
                  checked={form.trackSerial}
                  disabled={form.type === "SERVICE"}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      trackSerial: event.target.checked,
                      trackStock: event.target.checked || form.trackStock,
                    })
                  }
                />
                {t("stockTrackSerial")}
              </label>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="h-10 border border-primary bg-primary px-4 text-xs font-black text-primary-foreground uppercase disabled:opacity-50"
              >
                {busy ? t("stockSaving") : t("stockSaveItem")}
              </button>
            </div>
          </form>

          <div className="overflow-x-auto border border-border bg-card">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-muted text-xs font-bold tracking-wider uppercase">
                <tr>
                  <th className="p-3">{t("stockItem")}</th>
                  <th className="p-3">{t("stockType")}</th>
                  <th className="p-3">{t("stockPrice")}</th>
                  <th className="p-3">{t("stockActiveOutlet")}</th>
                  <th className="p-3">{t("stockAllBranches")}</th>
                  <th className="p-3">{t("stockStatus")}</th>
                  <th className="p-3">{t("stockActions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredItems.map((item) => {
                  const branch = item.branchStocks.find(
                    (entry) => entry.outletId === activeOutletId,
                  );
                  return (
                    <tr key={item.id} className="hover:bg-muted/40">
                      <td className="p-3">
                        <div className="font-bold">{item.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {[item.sku, item.barcode].filter(Boolean).join(" · ") ||
                            t("stockNoCode")}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {[item.categoryName, item.brandName, item.modelName]
                            .filter(Boolean)
                            .join(" / ")}
                        </div>
                      </td>
                      <td className="p-3 font-bold">
                        {t(TYPE_LABELS[item.type])}
                      </td>
                      <td className="p-3">
                        <div>{formatMoney(item.sellPrice)}</div>
                        <div className="text-xs text-muted-foreground">
                          {t("stockCost")}: {formatMoney(item.costPrice)}
                        </div>
                      </td>
                      <td className="p-3 font-mono">
                        {item.trackStock ? branch?.quantity ?? 0 : "—"}
                      </td>
                      <td className="p-3 font-mono">
                        {item.trackStock ? item.totalStock : "—"}
                      </td>
                      <td className="p-3">
                        <span
                          className={`border px-2 py-1 text-[10px] font-black uppercase ${
                            item.status === "ACTIVE"
                              ? "border-emerald-700/40 text-emerald-700 dark:text-emerald-300"
                              : "border-border text-muted-foreground"
                          }`}
                        >
                          {t(STATUS_LABELS[item.status])}
                        </span>
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="inline-flex items-center gap-1 border border-border px-2 py-1.5 text-xs font-bold uppercase hover:border-primary"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          {t("stockEdit")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredItems.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="p-8 text-center text-sm text-muted-foreground"
                    >
                      {t("stockNoItems")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "stock" && (
        <section className="grid gap-4 xl:grid-cols-[minmax(240px,0.7fr)_minmax(0,1.3fr)]">
          <div className="border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-black tracking-wider uppercase">
              {t("stockSelectItem")}
            </h2>
            <select
              value={selectedItemId}
              onChange={(event) => selectItem(event.target.value)}
              className="h-10 w-full rounded-none border border-border bg-background px-3 text-sm"
            >
              <option value="">{t("stockChooseItem")}</option>
              {items
                .filter((item) => item.trackStock)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {t(TYPE_LABELS[item.type])}
                  </option>
                ))}
            </select>
            {selectedItem && (
              <div className="mt-4 border border-border bg-muted/30 p-3">
                <div className="font-bold">{selectedItem.name}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {t("stockQuantityAtBranch")}:{" "}
                  <strong className="font-mono text-foreground">
                    {currentStock}
                  </strong>
                </div>
                {selectedItem.trackSerial && (
                  <div className="mt-2 text-xs font-bold text-primary">
                    {t("stockSerializedOnly")}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="space-y-4">
            {selectedItem && !selectedItem.trackSerial && (
              <form
                onSubmit={submitStockIn}
                className="border border-border bg-card p-4"
              >
                <h2 className="mb-3 flex items-center gap-2 text-sm font-black uppercase">
                  <PackagePlus className="h-4 w-4 text-primary" />
                  {t("stockAddQuantity")}
                </h2>
                <div className="grid gap-3 sm:grid-cols-[140px_1fr_auto]">
                  <label className="text-xs font-bold uppercase">
                    {t("stockQuantity")}
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={stockQuantity}
                      onChange={(event) => setStockQuantity(event.target.value)}
                      className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="text-xs font-bold uppercase">
                    {t("stockNoteOptional")}
                    <input
                      value={stockNote}
                      onChange={(event) => setStockNote(event.target.value)}
                      maxLength={250}
                      className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                    />
                  </label>
                  <button
                    disabled={busy}
                    className="self-end h-10 border border-primary bg-primary px-4 text-xs font-black text-primary-foreground uppercase disabled:opacity-50"
                  >
                    {t("stockStockIn")}
                  </button>
                </div>
              </form>
            )}
            {selectedItem && !selectedItem.trackSerial && (
              <form
                onSubmit={submitAdjustment}
                className="border border-border bg-card p-4"
              >
                <h2 className="mb-3 text-sm font-black uppercase">
                  {t("stockAdjustQuantity")}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-bold uppercase">
                    {t("stockDelta")}
                    <input
                      type="number"
                      required
                      step="1"
                      value={adjustment.quantityDelta}
                      onChange={(event) =>
                        setAdjustment({
                          ...adjustment,
                          quantityDelta: event.target.value,
                        })
                      }
                      className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="text-xs font-bold uppercase">
                    {t("stockAdjustmentReason")}
                    <input
                      required
                      maxLength={250}
                      value={adjustment.note}
                      onChange={(event) =>
                        setAdjustment({
                          ...adjustment,
                          note: event.target.value,
                        })
                      }
                      className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="text-xs font-bold uppercase sm:col-span-2">
                    {t("stockManagerPin")}
                    <input
                      required
                      inputMode="numeric"
                      pattern="[0-9]{4}"
                      maxLength={4}
                      value={adjustment.managerPin}
                      onChange={(event) =>
                        setAdjustment({
                          ...adjustment,
                          managerPin: event.target.value.replace(/\D/g, ""),
                        })
                      }
                      className="mt-1 h-10 w-full max-w-48 rounded-none border border-border bg-background px-3 font-mono text-sm tracking-[0.3em]"
                    />
                  </label>
                </div>
                <button
                  disabled={busy}
                  className="mt-3 h-10 border border-border bg-background px-4 text-xs font-black uppercase hover:border-primary disabled:opacity-50"
                >
                  {t("stockApplyAdjustment")}
                </button>
              </form>
            )}
            {selectedItem && !selectedItem.trackSerial && (
              <form
                onSubmit={submitTransfer}
                className="border border-border bg-card p-4"
              >
                <h2 className="mb-3 flex items-center gap-2 text-sm font-black uppercase">
                  <ArrowLeftRight className="h-4 w-4 text-primary" />
                  {t("stockTransfer")}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-bold uppercase">
                    {t("stockFromBranch")}
                    <select
                      value={isOwner ? transfer.fromOutletId : activeOutletId}
                      disabled={!isOwner}
                      onChange={(event) =>
                        setTransfer({
                          ...transfer,
                          fromOutletId: event.target.value,
                        })
                      }
                      className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                    >
                      {outlets.map((outlet) => (
                        <option key={outlet.id} value={outlet.id}>
                          {outlet.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-bold uppercase">
                    {t("stockToBranch")}
                    <select
                      required
                      value={transfer.toOutletId}
                      onChange={(event) =>
                        setTransfer({
                          ...transfer,
                          toOutletId: event.target.value,
                        })
                      }
                      className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                    >
                      <option value="">{t("stockChooseBranch")}</option>
                      {outlets
                        .filter(
                          (outlet) =>
                            outlet.id !==
                            (isOwner
                              ? transfer.fromOutletId
                              : activeOutletId),
                        )
                        .map((outlet) => (
                          <option key={outlet.id} value={outlet.id}>
                            {outlet.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="text-xs font-bold uppercase">
                    {t("stockQuantity")}
                    <input
                      required
                      type="number"
                      min="1"
                      step="1"
                      value={transfer.quantity}
                      onChange={(event) =>
                        setTransfer({ ...transfer, quantity: event.target.value })
                      }
                      className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="text-xs font-bold uppercase">
                    {t("stockNoteOptional")}
                    <input
                      maxLength={250}
                      value={transfer.note}
                      onChange={(event) =>
                        setTransfer({ ...transfer, note: event.target.value })
                      }
                      className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                    />
                  </label>
                </div>
                <button
                  disabled={busy}
                  className="mt-3 h-10 border border-primary bg-primary px-4 text-xs font-black text-primary-foreground uppercase disabled:opacity-50"
                >
                  {t("stockTransfer")}
                </button>
              </form>
            )}
            {!selectedItem && (
              <div className="border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
                {t("stockChooseItemHint")}
              </div>
            )}
          </div>
        </section>
      )}

      {tab === "serials" && (
        <section className="grid gap-4 xl:grid-cols-[minmax(240px,0.7fr)_minmax(0,1.3fr)]">
          <div className="border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-black tracking-wider uppercase">
              {t("stockSelectSerializedItem")}
            </h2>
            <select
              value={selectedItemId}
              onChange={(event) => selectItem(event.target.value)}
              className="h-10 w-full rounded-none border border-border bg-background px-3 text-sm"
            >
              <option value="">{t("stockChooseItem")}</option>
              {items
                .filter((item) => item.trackSerial)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
            {selectedItem && (
              <p className="mt-3 text-xs text-muted-foreground">
                {t("stockQuantityAtBranch")}:{" "}
                <strong className="font-mono text-foreground">
                  {currentStock}
                </strong>
              </p>
            )}
          </div>
          <div className="space-y-4">
            {selectedItem?.trackSerial && (
              <form
                onSubmit={submitSerial}
                className="border border-border bg-card p-4"
              >
                <h2 className="mb-3 flex items-center gap-2 text-sm font-black uppercase">
                  <Smartphone className="h-4 w-4 text-primary" />
                  {t("stockRegisterSerial")}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <label className="text-xs font-bold uppercase sm:col-span-2">
                    {t("stockImeiSerial")}
                    <input
                      required
                      minLength={4}
                      maxLength={80}
                      value={serial.imeiOrSerial}
                      onChange={(event) =>
                        setSerial({ ...serial, imeiOrSerial: event.target.value })
                      }
                      className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal normal-case"
                    />
                  </label>
                  <label className="text-xs font-bold uppercase">
                    {t("stockCondition")}
                    <select
                      value={serial.condition}
                      onChange={(event) =>
                        setSerial({
                          ...serial,
                          condition: event.target.value as SerializedUnit["condition"],
                        })
                      }
                      className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                    >
                      <option value="NEW">{t("stockConditionNew")}</option>
                      <option value="USED">{t("stockConditionUsed")}</option>
                      <option value="REFURBISHED">
                        {t("stockConditionRefurbished")}
                      </option>
                    </select>
                  </label>
                  <label className="text-xs font-bold uppercase">
                    {t("stockSellPriceOverride")}
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={serial.sellPrice}
                      onChange={(event) =>
                        setSerial({ ...serial, sellPrice: event.target.value })
                      }
                      className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                    />
                  </label>
                  <label className="text-xs font-bold uppercase">
                    {t("stockUnitCostOptional")}
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={serial.costPrice}
                      onChange={(event) =>
                        setSerial({ ...serial, costPrice: event.target.value })
                      }
                      className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                    />
                  </label>
                </div>
                <button
                  disabled={busy}
                  className="mt-3 h-10 border border-primary bg-primary px-4 text-xs font-black text-primary-foreground uppercase disabled:opacity-50"
                >
                  {t("stockRegisterUnit")}
                </button>
              </form>
            )}
            {selectedItem?.trackSerial && (
              <div className="overflow-x-auto border border-border bg-card">
                <div className="border-b border-border p-3 text-sm font-black uppercase">
                  {t("stockAvailableSerials")} ({units.length})
                </div>
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="bg-muted text-xs uppercase">
                    <tr>
                      <th className="p-3">{t("stockImeiSerial")}</th>
                      <th className="p-3">{t("stockCondition")}</th>
                      <th className="p-3">{t("stockSellPrice")}</th>
                      <th className="p-3">{t("stockAdded")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {units.map((unit) => (
                      <tr key={unit.id}>
                        <td className="p-3 font-mono">{unit.imeiOrSerial}</td>
                        <td className="p-3">
                          {t(CONDITION_LABELS[unit.condition])}
                        </td>
                        <td className="p-3">
                          {formatMoney(unit.sellPrice ?? selectedItem.sellPrice)}
                        </td>
                        <td className="p-3 text-xs text-muted-foreground">
                          {new Date(unit.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                    {units.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="p-6 text-center text-sm text-muted-foreground"
                        >
                          {t("stockNoSerialUnits")}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
            {!selectedItem && (
              <div className="border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
                {t("stockChooseItemHint")}
              </div>
            )}
          </div>
        </section>
      )}

      {tab === "movements" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-60 text-xs font-bold uppercase">
              {t("stockMovementItemFilter")}
              <select
                value={selectedItemId}
                onChange={(event) => selectItem(event.target.value)}
                className="mt-1 h-10 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
              >
                <option value="">{t("stockAllItems")}</option>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => void refreshMovements(selectedItemId || undefined)}
              className="inline-flex h-10 items-center gap-2 border border-border bg-card px-3 text-xs font-bold uppercase hover:border-primary"
            >
              <RefreshCw className="h-4 w-4" />
              {t("stockRefresh")}
            </button>
            <span className="text-xs text-muted-foreground">
              {t("stockShowingActiveOutlet")} {activeOutlet?.name ?? ""}
            </span>
          </div>
          <div className="overflow-x-auto border border-border bg-card">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-muted text-xs font-bold tracking-wider uppercase">
                <tr>
                  <th className="p-3">{t("stockDate")}</th>
                  <th className="p-3">{t("stockItem")}</th>
                  <th className="p-3">{t("stockMovement")}</th>
                  <th className="p-3">{t("stockDelta")}</th>
                  <th className="p-3">{t("stockStaff")}</th>
                  <th className="p-3">{t("stockNote")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {movements.map((movement) => (
                  <tr key={movement.id}>
                    <td className="whitespace-nowrap p-3 text-xs text-muted-foreground">
                      {new Date(movement.createdAt).toLocaleString()}
                    </td>
                    <td className="p-3 font-bold">{movement.itemName}</td>
                    <td className="p-3 text-xs font-bold uppercase">
                      {t(MOVEMENT_LABELS[movement.type])}
                    </td>
                    <td
                      className={`p-3 font-mono font-bold ${
                        movement.quantityDelta < 0
                          ? "text-destructive"
                          : "text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {movement.quantityDelta > 0 ? "+" : ""}
                      {movement.quantityDelta}
                    </td>
                    <td className="p-3">{movement.staffName}</td>
                    <td className="max-w-72 truncate p-3 text-xs text-muted-foreground">
                      {movement.note ?? "—"}
                    </td>
                  </tr>
                ))}
                {movements.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-muted-foreground">
                      {t("stockNoMovements")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
