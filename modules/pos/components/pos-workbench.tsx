"use client";

/* eslint-disable @next/next/no-img-element */
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  Barcode,
  Check,
  Clock3,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import type { User } from "@/db/schema";
import {
  createSaleAction,
  findPosItemByCodeAction,
  getSaleReceiptAction,
  listPosCatalogItemsAction,
  listPosSerializedUnitsAction,
  listReadyRepairsForPosAction,
  listSalesAction,
  voidSaleAction,
} from "@/modules/pos/actions";
import type {
  PaymentMethod,
  PosCatalogItemDTO,
  PosReadyRepairDTO,
  PosSerializedUnitDTO,
  SaleReceiptDTO,
  SaleStatus,
  SaleSummaryDTO,
} from "@/modules/pos/schema";
import type { TaxonomyTreeNode } from "@/modules/taxonomy/schema";
import { useLanguage, type TranslationKey } from "@/modules/shared/language";

type CartLine =
  | {
      key: string;
      kind: "product";
      item: PosCatalogItemDTO;
      quantity: number;
      unit: PosSerializedUnitDTO | null;
    }
  | {
      key: string;
      kind: "repair";
      ticket: PosReadyRepairDTO;
      quantity: 1;
    };

type CheckoutPanel = "checkout" | "history";

const PAYMENT_LABELS: Record<PaymentMethod, TranslationKey> = {
  CASH: "posCash",
  DUITNOW_QR: "posDuitNow",
  CARD: "posCard",
  TRANSFER: "posTransfer",
};

const SALE_STATUS_LABELS: Record<SaleStatus, TranslationKey> = {
  COMPLETED: "posCompleted",
  VOIDED: "posVoided",
};

const PAYMENT_METHODS: PaymentMethod[] = [
  "CASH",
  "DUITNOW_QR",
  "CARD",
  "TRANSFER",
];

function toCents(value: string | number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
}

function moneyFromCents(value: number) {
  return `RM ${(value / 100).toFixed(2)}`;
}

function printDate(value: Date | string) {
  return new Date(value).toLocaleString("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function PosWorkbench({
  initialItems,
  initialRepairs,
  initialSales,
  taxonomy,
  imageUrls,
  outletName,
  staffName,
  staffRole,
  initialError,
}: {
  initialItems: PosCatalogItemDTO[];
  initialRepairs: PosReadyRepairDTO[];
  initialSales: SaleSummaryDTO[];
  taxonomy: TaxonomyTreeNode[];
  imageUrls: Record<string, string>;
  outletName: string;
  staffName: string;
  staffRole: User["role"];
  initialError: string | null;
}) {
  const { t } = useLanguage();
  const [items, setItems] = useState(initialItems);
  const [readyRepairs, setReadyRepairs] = useState(initialRepairs);
  const [sales, setSales] = useState(initialSales);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [panel, setPanel] = useState<CheckoutPanel>("checkout");
  const [search, setSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedBrandId, setSelectedBrandId] = useState("");
  const [selectedModelId, setSelectedModelId] = useState("");
  const [discountAmount, setDiscountAmount] = useState("0.00");
  const [managerPin, setManagerPin] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [selectedSerialItem, setSelectedSerialItem] =
    useState<PosCatalogItemDTO | null>(null);
  const [serialUnits, setSerialUnits] = useState<PosSerializedUnitDTO[]>([]);
  const [serialLoading, setSerialLoading] = useState(false);
  const [selectedSaleId, setSelectedSaleId] = useState("");
  const [receipt, setReceipt] = useState<SaleReceiptDTO | null>(null);
  const [voidingSaleId, setVoidingSaleId] = useState("");
  const [voidManagerPin, setVoidManagerPin] = useState("");
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const categories = taxonomy;
  const selectedCategory = categories.find(
    (category) => category.id === selectedCategoryId,
  );
  const brands = selectedCategory?.brands ?? [];
  const selectedBrand = brands.find((brand) => brand.id === selectedBrandId);
  const models = selectedBrand?.models ?? [];
  const filteredItems = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return items.filter((item) => {
      if (selectedCategoryId && item.categoryId !== selectedCategoryId)
        return false;
      if (selectedBrandId && item.brandId !== selectedBrandId) return false;
      if (selectedModelId && item.modelId !== selectedModelId) return false;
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
  }, [items, search, selectedBrandId, selectedCategoryId, selectedModelId]);

  const cartSubtotalCents = useMemo(
    () =>
      cart.reduce((sum, line) => {
        const unitPrice =
          line.kind === "repair"
            ? toCents(
                Number(line.ticket.billedTotal) > 0
                  ? line.ticket.billedTotal
                  : line.ticket.estimatedPrice,
              )
            : toCents(line.unit?.sellPrice ?? line.item.sellPrice);
        return sum + unitPrice * line.quantity;
      }, 0),
    [cart],
  );
  const discountCents = toCents(discountAmount);
  const totalCents = Math.max(cartSubtotalCents - discountCents, 0);
  const discountInputInvalid =
    discountAmount.trim() !== "" && !Number.isFinite(Number(discountAmount));
  const discountInvalid =
    discountInputInvalid ||
    discountCents < 0 ||
    discountCents > cartSubtotalCents ||
    (discountCents > 0 && managerPin.trim().length !== 4);

  const refreshItems = useCallback(async () => {
    const result = await listPosCatalogItemsAction();
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setItems(result.data);
  }, []);

  const refreshRepairs = useCallback(async () => {
    const result = await listReadyRepairsForPosAction();
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setReadyRepairs(result.data);
  }, []);

  const refreshSales = useCallback(async () => {
    const result = await listSalesAction({ limit: 30 });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSales(result.data);
  }, []);

  const addCatalogItem = useCallback(
    (item: PosCatalogItemDTO) => {
      setError(null);
      setNotice("");
      if (item.trackSerial) {
        setSelectedSerialItem(item);
        setSerialUnits([]);
        setSerialLoading(true);
        void listPosSerializedUnitsAction(item.id)
          .then((result) => {
            if (!result.ok) {
              setError(result.error);
              return;
            }
            setSerialUnits(result.data);
            if (result.data.length === 0) setError(t("posNoSerialUnits"));
          })
          .catch((caught: unknown) => {
            setError(
              caught instanceof Error
                ? caught.message
                : t("posUnexpectedError"),
            );
          })
          .finally(() => setSerialLoading(false));
        return;
      }

      const currentQuantity = cart.reduce(
        (sum, line) =>
          line.kind === "product" && line.item.id === item.id
            ? sum + line.quantity
            : sum,
        0,
      );
      if (item.trackStock && currentQuantity >= item.quantity) {
        setError(t("posOutOfStock"));
        return;
      }

      setCart((current) => {
        const existing = current.find(
          (line) =>
            line.kind === "product" &&
            line.item.id === item.id &&
            line.unit === null,
        );
        if (existing?.kind === "product") {
          return current.map((line) => {
            if (line.key !== existing.key || line.kind !== "product")
              return line;
            return { ...line, quantity: line.quantity + 1 };
          });
        }
        return [
          ...current,
          {
            key: `product:${item.id}`,
            kind: "product",
            item,
            quantity: 1,
            unit: null,
          },
        ];
      });
    },
    [cart, t],
  );

  const handleBarcodeCode = useCallback(
    async (code: string) => {
      setError(null);
      const result = await findPosItemByCodeAction(code);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (!result.data) {
        setError(t("posBarcodeNotFound"));
        return;
      }
      addCatalogItem(result.data);
    },
    [addCatalogItem, t],
  );

  useEffect(() => {
    const onBarcodeScan = (event: Event) => {
      const detail = (event as CustomEvent<{ code?: string }>).detail;
      if (detail?.code) void handleBarcodeCode(detail.code);
    };
    window.addEventListener("baiki:barcode-scan", onBarcodeScan);
    return () => window.removeEventListener("baiki:barcode-scan", onBarcodeScan);
  }, [handleBarcodeCode]);

  function addSerialUnit(unit: PosSerializedUnitDTO) {
    if (!selectedSerialItem) return;
    if (
      cart.some(
        (line) => line.kind === "product" && line.unit?.id === unit.id,
      )
    ) {
      setError(t("posSerialAlreadyAdded"));
      return;
    }
    setCart((current) => [
      ...current,
      {
        key: `serial:${unit.id}`,
        kind: "product",
        item: selectedSerialItem,
        quantity: 1,
        unit,
      },
    ]);
    setSelectedSerialItem(null);
    setSerialUnits([]);
    setError(null);
  }

  function addRepair(ticket: PosReadyRepairDTO) {
    setError(null);
    setNotice("");
    if (cart.some((line) => line.kind === "repair" && line.ticket.id === ticket.id)) {
      setError(t("posRepairAlreadyAdded"));
      return;
    }
    setCart((current) => [
      ...current,
      { key: `repair:${ticket.id}`, kind: "repair", ticket, quantity: 1 },
    ]);
  }

  function updateProductQuantity(key: string, delta: number) {
    const line = cart.find(
      (entry) => entry.key === key && entry.kind === "product",
    );
    if (!line || line.kind !== "product" || line.unit) return;
    const otherQuantity = cart.reduce(
      (sum, other) =>
        other.kind === "product" &&
        other.item.id === line.item.id &&
        other.key !== line.key
          ? sum + other.quantity
          : sum,
      0,
    );
    const nextQuantity = line.quantity + delta;
    if (
      delta > 0 &&
      line.item.trackStock &&
      nextQuantity + otherQuantity > line.item.quantity
    ) {
      setError(t("posOutOfStock"));
      return;
    }
    setCart((current) =>
      current.flatMap((entry) =>
        entry.key === key && entry.kind === "product" && !entry.unit
          ? nextQuantity > 0
            ? [{ ...entry, quantity: nextQuantity }]
            : []
          : [entry],
      ),
    );
  }

  async function loadReceipt(saleId: string) {
    const result = await getSaleReceiptAction(saleId);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (!result.data) {
      setError(t("posReceiptUnavailable"));
      return;
    }
    setReceipt(result.data);
    setSelectedSaleId(saleId);
  }

  async function submitCheckout() {
    if (cart.length === 0) {
      setError(t("posCartEmpty"));
      return;
    }
    if (discountInvalid) {
      setError(
        discountCents > cartSubtotalCents
          ? t("posDiscountTooHigh")
          : t("posDiscountApprovalRequired"),
      );
      return;
    }
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      const result = await createSaleAction({
        items: cart.map((line) =>
          line.kind === "repair"
            ? { repairTicketId: line.ticket.id, quantity: 1 }
            : {
                catalogItemId: line.item.id,
                serializedUnitId: line.unit?.id ?? null,
                quantity: line.quantity,
              },
        ),
        discountAmount: discountAmount || "0.00",
        managerPin: discountCents > 0 ? managerPin : null,
        paymentMethod,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotice(`${t("posSaleCompleted")} ${result.data.receiptNo}`);
      setCart([]);
      setDiscountAmount("0.00");
      setManagerPin("");
      setPanel("checkout");
      await Promise.all([
        loadReceipt(result.data.id),
        refreshItems(),
        refreshRepairs(),
        refreshSales(),
      ]);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : t("posCheckoutFailed"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitVoid(saleId: string) {
    if (voidManagerPin.trim().length !== 4) {
      setError(t("posVoidPinRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await voidSaleAction({
        saleId,
        managerPin: voidManagerPin,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotice(`${t("posSaleVoided")} ${result.data.receiptNo}`);
      setVoidingSaleId("");
      setVoidManagerPin("");
      await Promise.all([refreshSales(), refreshRepairs(), refreshItems()]);
      if (selectedSaleId === saleId) await loadReceipt(saleId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("posVoidFailed"));
    } finally {
      setBusy(false);
    }
  }

  const cartLine = (
    line: CartLine,
    priceCents: number,
  ): ReactNode => (
    <article
      key={line.key}
      className="border-b border-border p-3 last:border-b-0"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-bold">
            {line.kind === "repair"
              ? `${t("posRepair")} ${line.ticket.ticketNo}`
              : line.unit
                ? `${line.item.name} · ${line.unit.imeiOrSerial}`
                : line.item.name}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {line.kind === "repair"
              ? `${line.ticket.customerName} · ${line.ticket.brandName} ${line.ticket.modelName}`
              : moneyFromCents(
                  toCents(line.unit?.sellPrice ?? line.item.sellPrice),
                )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-sm font-bold">
            {moneyFromCents(priceCents)}
          </div>
          <button
            type="button"
            onClick={() =>
              setCart((current) => current.filter((entry) => entry.key !== line.key))
            }
            aria-label={t("posRemoveItem")}
            className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-destructive uppercase"
          >
            <Trash2 className="h-3 w-3" />
            {t("posRemove")}
          </button>
        </div>
      </div>
      {line.kind === "product" && !line.unit && (
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => updateProductQuantity(line.key, -1)}
            aria-label={t("posDecreaseQuantity")}
            className="flex h-7 w-7 items-center justify-center border border-border hover:border-primary"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="min-w-7 text-center font-mono text-xs">
            {line.quantity}
          </span>
          <button
            type="button"
            onClick={() => updateProductQuantity(line.key, 1)}
            aria-label={t("posIncreaseQuantity")}
            className="flex h-7 w-7 items-center justify-center border border-border hover:border-primary"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      )}
    </article>
  );

  function renderReceipt() {
    if (!receipt) return null;
    const { sale } = receipt;
    return (
      <section className="border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-3 print:hidden">
          <div>
            <h2 className="text-sm font-black uppercase">{t("posReceipt")}</h2>
            <p className="text-xs text-muted-foreground">{sale.receiptNo}</p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-2 border border-primary bg-primary px-3 text-xs font-black text-primary-foreground uppercase"
          >
            <Printer className="h-4 w-4" />
            {t("posPrintReceipt")}
          </button>
        </div>
        <div
          id="pos-thermal-receipt"
          className="mx-auto w-full max-w-[320px] bg-white p-4 text-black"
        >
          <div className="text-center text-[11px] leading-snug">
            <h3 className="text-base font-black uppercase">
              {receipt.shop.receiptHeader || receipt.shop.shopName}
            </h3>
            {receipt.shop.registrationNo && (
              <p>{receipt.shop.registrationNo}</p>
            )}
            {receipt.outlet.receiptHeader && (
              <p className="mt-1 whitespace-pre-line">
                {receipt.outlet.receiptHeader}
              </p>
            )}
            <p className="mt-1 font-bold uppercase">{receipt.outlet.name}</p>
            {receipt.outlet.address && <p>{receipt.outlet.address}</p>}
            {receipt.outlet.phone && <p>{receipt.outlet.phone}</p>}
          </div>
          <div className="my-3 border-y border-dashed border-black py-2 text-[10px] leading-relaxed">
            <div className="flex justify-between gap-2">
              <span>{t("posReceiptNo")}</span>
              <strong>{sale.receiptNo}</strong>
            </div>
            <div className="flex justify-between gap-2">
              <span>{t("posDate")}</span>
              <span>{printDate(sale.createdAt)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>{t("posCashier")}</span>
              <span>{receipt.staffName}</span>
            </div>
            {receipt.customer && (
              <div className="flex justify-between gap-2">
                <span>{t("posCustomer")}</span>
                <span>{receipt.customer.name}</span>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span>{t("posPayment")}</span>
              <span>{t(PAYMENT_LABELS[sale.paymentMethod])}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>{t("posStatus")}</span>
              <strong>{t(SALE_STATUS_LABELS[sale.status])}</strong>
            </div>
          </div>
          <div className="space-y-2 text-[10px]">
            {receipt.items.map((item) => (
              <div key={item.id}>
                <div className="font-bold">{item.description}</div>
                <div className="flex justify-between gap-2">
                  <span>
                    {item.quantity} × {moneyFromCents(toCents(item.unitPrice))}
                  </span>
                  <span>{moneyFromCents(toCents(item.lineTotal))}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="my-3 space-y-1 border-t border-dashed border-black pt-2 text-[10px]">
            <div className="flex justify-between">
              <span>{t("posSubtotal")}</span>
              <span>{moneyFromCents(toCents(sale.subtotal))}</span>
            </div>
            {toCents(sale.discountAmount) > 0 && (
              <div className="flex justify-between">
                <span>{t("posDiscount")}</span>
                <span>-{moneyFromCents(toCents(sale.discountAmount))}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-black pt-1 text-sm font-black">
              <span>{t("posTotal")}</span>
              <span>{moneyFromCents(toCents(sale.total))}</span>
            </div>
          </div>
          {(receipt.outlet.receiptFooter || receipt.shop.receiptFooter) && (
            <p className="mt-3 whitespace-pre-line text-center text-[10px]">
              {receipt.outlet.receiptFooter || receipt.shop.receiptFooter}
            </p>
          )}
          <p className="mt-2 text-center text-[9px]">{t("posThankYou")}</p>
        </div>
      </section>
    );
  }

  const categoryCards = categories.map((category) => (
    <button
      key={category.id}
      type="button"
      aria-pressed={selectedCategoryId === category.id}
      onClick={() => {
        setSelectedCategoryId(
          selectedCategoryId === category.id ? "" : category.id,
        );
        setSelectedBrandId("");
        setSelectedModelId("");
      }}
      className={`min-h-[72px] border p-3 text-left transition-colors ${
        selectedCategoryId === category.id
          ? "border-primary bg-primary/10"
          : "border-border bg-card hover:border-primary"
      }`}
    >
      <span className="block text-xs font-black uppercase">{category.name}</span>
      <span className="mt-1 block text-[10px] text-muted-foreground">
        {category.brands.length} {t("posBrands")}
      </span>
    </button>
  ));

  return (
    <div className="space-y-5">
      <header className="border border-border border-l-[3px] border-l-primary bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
              {t("counterShellReady")}
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight uppercase">
              {t("posCheckoutFor")} — {outletName}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("signedInAs")} <strong className="text-foreground">{staffName}</strong>{" "}
              ({staffRole})
            </p>
          </div>
          <div className="flex border border-border bg-background p-1">
            <button
              type="button"
              onClick={() => setPanel("checkout")}
              aria-pressed={panel === "checkout"}
              className={`inline-flex h-9 items-center gap-2 px-3 text-xs font-bold uppercase ${
                panel === "checkout"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground"
              }`}
            >
              <ShoppingBag className="h-4 w-4" />
              {t("posCheckout")}
            </button>
            <button
              type="button"
              onClick={() => {
                setPanel("history");
                void refreshSales();
              }}
              aria-pressed={panel === "history"}
              className={`inline-flex h-9 items-center gap-2 px-3 text-xs font-bold uppercase ${
                panel === "history"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground"
              }`}
            >
              <Clock3 className="h-4 w-4" />
              {t("posSalesHistory")}
            </button>
          </div>
        </div>
      </header>

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label={t("posDismissError")}
            className="ml-auto"
          >
            <X className="h-4 w-4" />
          </button>
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="flex items-center gap-2 border border-emerald-700/40 bg-emerald-700/5 p-3 text-sm text-emerald-800 dark:text-emerald-300"
        >
          <Check className="h-4 w-4" />
          {notice}
        </p>
      )}

      {panel === "checkout" && (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(340px,0.8fr)]">
          <section className="space-y-4">
            <div className="border border-border bg-card p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-black uppercase">
                  <TagsIcon />
                  {t("posBrowseCatalog")}
                </h2>
                <button
                  type="button"
                  onClick={() => void refreshItems()}
                  className="inline-flex h-8 items-center gap-1 border border-border px-2 text-[10px] font-bold uppercase hover:border-primary"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t("posRefresh")}
                </button>
              </div>
              <label className="relative block">
                <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t("posSearchItems")}
                  className="h-10 w-full rounded-none border border-border bg-background pl-9 pr-3 text-sm outline-none focus:border-primary"
                />
              </label>

              <div className="mt-4">
                <div className="mb-2 text-[10px] font-black tracking-wider text-muted-foreground uppercase">
                  {t("posCategories")}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {categoryCards}
                </div>
              </div>

              {selectedCategory && (
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="text-[10px] font-black tracking-wider text-muted-foreground uppercase">
                      {t("posBrands")}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategoryId("");
                        setSelectedBrandId("");
                        setSelectedModelId("");
                      }}
                      className="text-[10px] font-bold uppercase text-primary"
                    >
                      {t("posClearTaxonomy")}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {brands.map((brand) => (
                      <button
                        key={brand.id}
                        type="button"
                        aria-pressed={selectedBrandId === brand.id}
                        onClick={() => {
                          setSelectedBrandId(
                            selectedBrandId === brand.id ? "" : brand.id,
                          );
                          setSelectedModelId("");
                        }}
                        className={`flex min-h-[76px] items-center gap-2 border p-2 text-left ${
                          selectedBrandId === brand.id
                            ? "border-primary bg-primary/10"
                            : "border-border bg-card hover:border-primary"
                        }`}
                      >
                        {brand.logoKey && imageUrls[brand.logoKey] ? (
                          <img
                            src={imageUrls[brand.logoKey]}
                            alt=""
                            className="h-10 w-10 object-contain"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-muted text-xs font-black">
                            {brand.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <span className="text-xs font-bold">{brand.name}</span>
                      </button>
                    ))}
                    {brands.length === 0 && (
                      <p className="col-span-full py-3 text-xs text-muted-foreground">
                        {t("posNoBrands")}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {selectedBrand && (
                <div className="mt-4">
                  <div className="mb-2 text-[10px] font-black tracking-wider text-muted-foreground uppercase">
                    {t("posModels")}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {models.map((model) => (
                      <button
                        key={model.id}
                        type="button"
                        aria-pressed={selectedModelId === model.id}
                        onClick={() =>
                          setSelectedModelId(
                            selectedModelId === model.id ? "" : model.id,
                          )
                        }
                        className={`flex min-h-[92px] flex-col items-center justify-center gap-1 border p-2 text-center ${
                          selectedModelId === model.id
                            ? "border-primary bg-primary/10"
                            : "border-border bg-card hover:border-primary"
                        }`}
                      >
                        {model.imageKey && imageUrls[model.imageKey] ? (
                          <img
                            src={imageUrls[model.imageKey]}
                            alt=""
                            className="h-12 w-12 object-contain"
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center bg-muted">
                            <SmartphoneIcon />
                          </div>
                        )}
                        <span className="text-xs font-bold">{model.name}</span>
                      </button>
                    ))}
                    {models.length === 0 && (
                      <p className="col-span-full py-3 text-xs text-muted-foreground">
                        {t("posNoModels")}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-5 border-t border-border pt-4">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h3 className="text-[10px] font-black tracking-wider text-muted-foreground uppercase">
                    {t("posProducts")}
                  </h3>
                  <span className="text-[10px] text-muted-foreground">
                    {t("posItemsAvailable")} {filteredItems.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredItems.map((item) => {
                    const cartQuantity = cart.reduce(
                      (sum, line) =>
                        line.kind === "product" && line.item.id === item.id
                          ? sum + line.quantity
                          : sum,
                      0,
                    );
                    const available =
                      !item.trackStock ||
                      (item.trackSerial
                        ? item.quantity > 0
                        : item.quantity > cartQuantity);
                    return (
                      <article
                        key={item.id}
                        className={`border p-3 ${
                          available
                            ? "border-border bg-background"
                            : "border-border bg-muted/40 opacity-60"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="line-clamp-2 text-sm font-bold">
                              {item.name}
                            </h4>
                            <p className="mt-1 truncate text-[10px] text-muted-foreground">
                              {[item.brandName, item.modelName]
                                .filter(Boolean)
                                .join(" · ") || item.sku || item.barcode || ""}
                            </p>
                          </div>
                          {item.trackSerial && (
                            <span className="shrink-0 border border-primary/40 px-1.5 py-0.5 text-[9px] font-bold text-primary uppercase">
                              IMEI
                            </span>
                          )}
                        </div>
                        <div className="mt-3 flex items-end justify-between gap-2">
                          <div>
                            <div className="font-mono text-sm font-black">
                              {moneyFromCents(toCents(item.sellPrice))}
                            </div>
                            {item.trackStock && (
                              <div className="text-[10px] text-muted-foreground">
                                {t("posInStock")} {item.quantity - cartQuantity}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={!available}
                            onClick={() => addCatalogItem(item)}
                            className="h-8 border border-primary bg-primary px-3 text-[10px] font-black text-primary-foreground uppercase disabled:border-border disabled:bg-muted disabled:text-muted-foreground"
                          >
                            {item.trackSerial
                              ? t("posSelectUnit")
                              : t("posAdd")}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                  {filteredItems.length === 0 && (
                    <p className="col-span-full border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                      {t("posNoProducts")}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="border border-border bg-card p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-black uppercase">
                  <Wrench className="h-4 w-4 text-primary" />
                  {t("posReadyRepairs")}
                </h2>
                <button
                  type="button"
                  onClick={() => void refreshRepairs()}
                  className="inline-flex h-8 items-center gap-1 border border-border px-2 text-[10px] font-bold uppercase hover:border-primary"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t("posRefresh")}
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {readyRepairs.map((ticket) => {
                  const amount =
                    Number(ticket.billedTotal) > 0
                      ? ticket.billedTotal
                      : ticket.estimatedPrice;
                  return (
                    <article
                      key={ticket.id}
                      className="flex items-center justify-between gap-3 border border-border bg-background p-3"
                    >
                      <div className="min-w-0">
                        <div className="font-bold">{ticket.ticketNo}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          {ticket.customerName} · {ticket.brandName}{" "}
                          {ticket.modelName}
                        </div>
                        <div className="mt-1 font-mono text-xs font-bold">
                          {moneyFromCents(toCents(amount))}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => addRepair(ticket)}
                        disabled={cart.some(
                          (line) =>
                            line.kind === "repair" &&
                            line.ticket.id === ticket.id,
                        )}
                        className="h-9 shrink-0 border border-primary px-3 text-[10px] font-black text-primary uppercase hover:bg-primary hover:text-primary-foreground disabled:opacity-40"
                      >
                        {t("posAdd")}
                      </button>
                    </article>
                  );
                })}
                {readyRepairs.length === 0 && (
                  <p className="col-span-full border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
                    {t("posNoReadyRepairs")}
                  </p>
                )}
              </div>
            </div>
          </section>

          <aside className="space-y-4 xl:sticky xl:top-20">
            <section className="border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border p-4">
                <h2 className="text-sm font-black uppercase">
                  {t("posCart")} ({cart.length})
                </h2>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-[10px] font-bold text-destructive uppercase"
                  >
                    {t("posClearCart")}
                  </button>
                )}
              </div>
              <div className="max-h-[42vh] overflow-y-auto">
                {cart.map((line) => {
                  const unitPrice =
                    line.kind === "repair"
                      ? toCents(
                          Number(line.ticket.billedTotal) > 0
                            ? line.ticket.billedTotal
                            : line.ticket.estimatedPrice,
                        )
                      : toCents(line.unit?.sellPrice ?? line.item.sellPrice);
                  return cartLine(line, unitPrice * line.quantity);
                })}
                {cart.length === 0 && (
                  <div className="p-8 text-center">
                    <ShoppingBag className="mx-auto h-7 w-7 text-muted-foreground/50" />
                    <p className="mt-2 text-sm text-muted-foreground">
                      {t("posCartEmpty")}
                    </p>
                  </div>
                )}
              </div>
              <div className="space-y-3 border-t border-border p-4">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{t("posSubtotal")}</span>
                  <span className="font-mono font-bold">
                    {moneyFromCents(cartSubtotalCents)}
                  </span>
                </div>
                <label className="block text-xs font-bold uppercase">
                  {t("posDiscount")}
                  <input
                    type="number"
                    min="0"
                    max={(cartSubtotalCents / 100).toFixed(2)}
                    step="0.01"
                    value={discountAmount}
                    onChange={(event) => setDiscountAmount(event.target.value)}
                    className="mt-1 h-9 w-full rounded-none border border-border bg-background px-3 font-mono text-sm font-normal"
                  />
                </label>
                {Number(discountAmount) > 0 && (
                  <label className="block text-xs font-bold uppercase">
                    {t("posManagerPin")}
                    <input
                      required
                      inputMode="numeric"
                      pattern="[0-9]{4}"
                      maxLength={4}
                      value={managerPin}
                      onChange={(event) =>
                        setManagerPin(event.target.value.replace(/\D/g, ""))
                      }
                      className="mt-1 h-9 w-full rounded-none border border-border bg-background px-3 font-mono text-sm font-normal tracking-[0.3em]"
                    />
                    <span className="mt-1 block text-[10px] font-normal normal-case text-muted-foreground">
                      {t("posDiscountApproval")}
                    </span>
                  </label>
                )}
                <label className="block text-xs font-bold uppercase">
                  {t("posPayment")}
                  <select
                    value={paymentMethod}
                    onChange={(event) =>
                      setPaymentMethod(event.target.value as PaymentMethod)
                    }
                    className="mt-1 h-9 w-full rounded-none border border-border bg-background px-3 text-sm font-normal"
                  >
                    {PAYMENT_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {t(PAYMENT_LABELS[method])}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex justify-between border-t border-border pt-3 text-base font-black uppercase">
                  <span>{t("posTotal")}</span>
                  <span className="font-mono">{moneyFromCents(totalCents)}</span>
                </div>
                <button
                  type="button"
                  disabled={
                    busy ||
                    cart.length === 0 ||
                    discountInvalid
                  }
                  onClick={() => void submitCheckout()}
                  className="h-12 w-full border border-primary bg-primary text-sm font-black text-primary-foreground uppercase hover:bg-primary/90 disabled:opacity-50"
                >
                  {busy ? t("posProcessing") : t("posCompleteSale")}
                </button>
                <p className="text-center text-[10px] text-muted-foreground">
                  <Barcode className="mr-1 inline h-3.5 w-3.5" />
                  {t("posScannerHint")}
                </p>
              </div>
            </section>
            {renderReceipt()}
          </aside>
        </div>
      )}

      {panel === "history" && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-black uppercase">{t("posRecentSales")}</h2>
            <button
              type="button"
              onClick={() => void refreshSales()}
              className="inline-flex h-9 items-center gap-2 border border-border bg-card px-3 text-xs font-bold uppercase hover:border-primary"
            >
              <RefreshCw className="h-4 w-4" />
              {t("posRefresh")}
            </button>
          </div>
          <div className="overflow-x-auto border border-border bg-card">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-muted text-xs font-bold tracking-wider uppercase">
                <tr>
                  <th className="p-3">{t("posReceiptNo")}</th>
                  <th className="p-3">{t("posDate")}</th>
                  <th className="p-3">{t("posCustomer")}</th>
                  <th className="p-3">{t("posItemCount")}</th>
                  <th className="p-3">{t("posPayment")}</th>
                  <th className="p-3">{t("posTotal")}</th>
                  <th className="p-3">{t("posStatus")}</th>
                  <th className="p-3">{t("posActions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sales.map((sale) => (
                  <tr key={sale.id}>
                    <td className="p-3 font-mono font-bold">{sale.receiptNo}</td>
                    <td className="whitespace-nowrap p-3 text-xs">
                      {printDate(sale.createdAt)}
                    </td>
                    <td className="p-3">{sale.customerName ?? "—"}</td>
                    <td className="p-3">{sale.itemCount}</td>
                    <td className="p-3 text-xs font-bold uppercase">
                      {t(PAYMENT_LABELS[sale.paymentMethod])}
                    </td>
                    <td className="p-3 font-mono font-bold">
                      {moneyFromCents(toCents(sale.total))}
                    </td>
                    <td className="p-3 text-xs font-bold uppercase">
                      {t(SALE_STATUS_LABELS[sale.status])}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void loadReceipt(sale.id)}
                          className="border border-border px-2 py-1.5 text-[10px] font-bold uppercase hover:border-primary"
                        >
                          {t("posViewReceipt")}
                        </button>
                        {sale.status === "COMPLETED" &&
                          (voidingSaleId === sale.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                aria-label={t("posManagerPin")}
                                inputMode="numeric"
                                pattern="[0-9]{4}"
                                maxLength={4}
                                value={voidManagerPin}
                                onChange={(event) =>
                                  setVoidManagerPin(
                                    event.target.value.replace(/\D/g, ""),
                                  )
                                }
                                placeholder="PIN"
                                className="h-8 w-16 rounded-none border border-border bg-background px-2 font-mono text-xs tracking-widest"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void submitVoid(sale.id)}
                                className="h-8 border border-destructive bg-destructive px-2 text-[10px] font-bold text-destructive-foreground uppercase"
                              >
                                {t("posConfirmVoid")}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setVoidingSaleId("");
                                  setVoidManagerPin("");
                                }}
                                aria-label={t("posCancelVoid")}
                                className="h-8 border border-border px-2"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidingSaleId(sale.id);
                                setVoidManagerPin("");
                              }}
                              className="border border-destructive/50 px-2 py-1.5 text-[10px] font-bold text-destructive uppercase hover:bg-destructive/5"
                            >
                              {t("posVoid")}
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                ))}
                {sales.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="p-8 text-center text-sm text-muted-foreground"
                    >
                      {t("posNoSales")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {receipt && renderReceipt()}
        </section>
      )}

      {selectedSerialItem && (
        <div
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedSerialItem(null);
              setSerialUnits([]);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="pos-serial-title"
            className="w-full max-w-lg border border-border bg-background p-5 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="pos-serial-title"
                  className="text-lg font-black uppercase"
                >
                  {t("posSelectSerial")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {selectedSerialItem.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedSerialItem(null);
                  setSerialUnits([]);
                }}
                aria-label={t("posClose")}
                className="border border-border p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
              {serialLoading && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {t("posLoadingSerialUnits")}
                </p>
              )}
              {serialUnits
                .filter(
                  (unit) =>
                    !cart.some(
                      (line) =>
                        line.kind === "product" && line.unit?.id === unit.id,
                    ),
                )
                .map((unit) => (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => addSerialUnit(unit)}
                    className="flex w-full items-center justify-between gap-3 border border-border p-3 text-left hover:border-primary hover:bg-primary/5"
                  >
                    <span>
                      <span className="block font-mono font-bold">
                        {unit.imeiOrSerial}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {unit.condition}
                      </span>
                    </span>
                    <span className="font-mono font-black">
                      {moneyFromCents(
                        toCents(unit.sellPrice ?? selectedSerialItem.sellPrice),
                      )}
                    </span>
                  </button>
                ))}
              {!serialLoading &&
                serialUnits.every((unit) =>
                  cart.some(
                    (line) =>
                      line.kind === "product" && line.unit?.id === unit.id,
                  ),
                ) && (
                  <p className="border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                    {t("posNoSerialUnits")}
                  </p>
                )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function TagsIcon() {
  return <ShoppingBag className="h-4 w-4 text-primary" />;
}

function SmartphoneIcon() {
  return <div className="h-5 w-3 border border-current" aria-hidden="true" />;
}
