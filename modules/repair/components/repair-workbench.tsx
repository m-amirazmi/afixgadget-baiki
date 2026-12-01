"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Camera,
  Check,
  ClipboardList,
  LoaderCircle,
  PackagePlus,
  RefreshCw,
  Search,
  Trash2,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  RepairWorkbenchCatalogItemDTO,
  RepairWorkbenchSerializedUnitDTO,
  RepairWorkbenchTicketDTO,
} from "@/modules/repair/schema";
import {
  addRepairAttachmentAction,
  addRepairTicketItemAction,
  assignRepairTechnicianAction,
  claimRepairTicketAction,
  createRepairAttachmentUploadUrlAction,
  deleteRepairAttachmentAction,
  getRepairTicketDetailAction,
  listRepairWorkbenchCatalogAction,
  listRepairWorkbenchSerializedUnitsAction,
  listRepairTicketsAction,
  removeRepairTicketItemAction,
  updateRepairStatusAction,
} from "@/modules/repair/actions";
import {
  repairStatusSchema,
  type ActionResult,
  type AttachmentStage,
  type RepairStatus,
} from "@/modules/repair/schema";
import { useLanguage, type TranslationKey } from "@/modules/shared/language";

type RepairTicketWorkbenchDetail = NonNullable<
  Extract<
    Awaited<ReturnType<typeof getRepairTicketDetailAction>>,
    { ok: true }
  >["data"]
>;

const STATUS_LABELS: Record<RepairStatus, TranslationKey> = {
  INTAKE: "trackerStatusIntake",
  DIAGNOSING: "trackerStatusDiagnosing",
  WAITING_PARTS: "trackerStatusWaitingParts",
  IN_PROGRESS: "trackerStatusInProgress",
  READY: "trackerStatusReady",
  COMPLETED: "trackerStatusCompleted",
  CANCELLED: "trackerStatusCancelled",
};

const REPAIR_STATUSES: RepairStatus[] = [
  "INTAKE",
  "DIAGNOSING",
  "WAITING_PARTS",
  "IN_PROGRESS",
  "READY",
  "COMPLETED",
  "CANCELLED",
];

const PHOTO_STAGES: {
  stage: AttachmentStage;
  label: TranslationKey;
}[] = [
  { stage: "INTAKE", label: "trackerStageIntake" },
  { stage: "DIAGNOSTIC", label: "trackerStageDiagnostic" },
  { stage: "AFTER_REPAIR", label: "trackerStageAfterRepair" },
];

function nextStatuses(status: RepairStatus): RepairStatus[] {
  switch (status) {
    case "INTAKE":
      return ["DIAGNOSING", "CANCELLED"];
    case "DIAGNOSING":
      return ["WAITING_PARTS", "IN_PROGRESS", "CANCELLED"];
    case "WAITING_PARTS":
      return ["IN_PROGRESS", "CANCELLED"];
    case "IN_PROGRESS":
      return ["WAITING_PARTS", "READY", "CANCELLED"];
    case "READY":
      return ["IN_PROGRESS", "CANCELLED"];
    case "COMPLETED":
    case "CANCELLED":
      return [];
  }
}

function statusStyle(status: RepairStatus): string {
  if (status === "READY" || status === "COMPLETED") {
    return "border-primary/50 bg-primary/10 text-primary";
  }
  if (status === "CANCELLED") {
    return "border-destructive/40 bg-destructive/5 text-destructive";
  }
  return "border-border bg-muted text-foreground";
}

function formatMoney(value: string) {
  const amount = Number(value);
  return `RM ${Number.isFinite(amount) ? amount.toFixed(2) : "0.00"}`;
}

function formatDate(value: Date | string) {
  return new Date(value).toLocaleString();
}

async function fileToWebp(file: File): Promise<Blob> {
  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = sourceUrl;
    await image.decode();

    const maxDimension = 1800;
    const scale = Math.min(
      1,
      maxDimension / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Unable to process this photo");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("This browser could not convert the photo"));
        },
        "image/webp",
        0.82,
      );
    });
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

export function RepairWorkbench({
  tickets: initialTickets,
  technicians,
  catalogItems,
  currentStaff,
  initialErrors,
}: {
  tickets: RepairWorkbenchTicketDTO[];
  technicians: { id: string; name: string }[];
  catalogItems: RepairWorkbenchCatalogItemDTO[];
  currentStaff: { id: string; name: string; role: string };
  initialErrors: string[];
}) {
  const { t } = useLanguage();
  const [tickets, setTickets] = useState(initialTickets);
  const [availableCatalogItems, setAvailableCatalogItems] =
    useState(catalogItems);
  const [selectedTicketId, setSelectedTicketId] = useState(
    initialTickets[0]?.id ?? "",
  );
  const [loadedDetail, setLoadedDetail] =
    useState<RepairTicketWorkbenchDetail | null>(null);
  const [statusFilter, setStatusFilter] = useState<RepairStatus | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<RepairStatus | "">("");
  const [statusNote, setStatusNote] = useState("");
  const [technicianNotes, setTechnicianNotes] = useState("");
  const [catalogItemId, setCatalogItemId] = useState("");
  const [serializedUnitId, setSerializedUnitId] = useState("");
  const [serializedUnits, setSerializedUnits] = useState<
    RepairWorkbenchSerializedUnitDTO[]
  >([]);
  const [loadedSerialCatalogId, setLoadedSerialCatalogId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [captions, setCaptions] = useState<Record<AttachmentStage, string>>({
    INTAKE: "",
    DIAGNOSTIC: "",
    AFTER_REPAIR: "",
  });
  const isManager =
    currentStaff.role === "OWNER" || currentStaff.role === "OUTLET_MANAGER";
  const isTechnician = currentStaff.role === "TECHNICIAN";
  const selectedCatalogItem = availableCatalogItems.find(
    (item) => item.id === catalogItemId,
  );
  const currentSerializedUnits =
    selectedCatalogItem?.trackSerial &&
    loadedSerialCatalogId === selectedCatalogItem.id
      ? serializedUnits
      : [];
  const serializedUnitsLoading = Boolean(
    selectedCatalogItem?.trackSerial &&
      loadedSerialCatalogId !== selectedCatalogItem.id,
  );
  const detail =
    loadedDetail?.id === selectedTicketId ? loadedDetail : null;
  const detailLoading = Boolean(selectedTicketId && !detail && !error);
  const closed = detail?.status === "COMPLETED" || detail?.status === "CANCELLED";

  const visibleTickets = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return tickets.filter((ticket) => {
      if (statusFilter !== "ALL" && ticket.status !== statusFilter) return false;
      if (!query) return true;
      return [
        ticket.ticketNo,
        ticket.customerName,
        ticket.customerPhone,
        ticket.brandName,
        ticket.modelName,
      ].some((value) => value.toLocaleLowerCase().includes(query));
    });
  }, [search, statusFilter, tickets]);

  const loadDetail = useCallback(async (ticketId: string) => {
    const result = await getRepairTicketDetailAction(ticketId);
    if (!result.ok) throw new Error(result.error);
    setLoadedDetail(result.data);
    setTechnicianNotes(result.data?.technicianNotes ?? "");
    setSelectedStatus("");
    setStatusNote("");
    if (!result.data) throw new Error("This ticket is unavailable.");
  }, []);

  useEffect(() => {
    let active = true;
    if (!selectedTicketId) return;
    getRepairTicketDetailAction(selectedTicketId)
      .then((result) => {
        if (!active) return;
        if (!result.ok) throw new Error(result.error);
        if (!result.data) throw new Error(t("repairTicketUnavailable"));
        setLoadedDetail(result.data);
        setTechnicianNotes(result.data.technicianNotes ?? "");
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(
          cause instanceof Error ? cause.message : t("repairLoadError"),
        );
      });

    return () => {
      active = false;
    };
  }, [selectedTicketId, t]);

  useEffect(() => {
    let active = true;
    if (!selectedCatalogItem?.trackSerial) return;
    listRepairWorkbenchSerializedUnitsAction(selectedCatalogItem.id)
      .then((result) => {
        if (!active) return;
        if (!result.ok) throw new Error(result.error);
        setSerializedUnits(result.data);
        setLoadedSerialCatalogId(selectedCatalogItem.id);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setSerializedUnits([]);
        setLoadedSerialCatalogId(selectedCatalogItem.id);
        setError(
          cause instanceof Error ? cause.message : t("repairLoadError"),
        );
      });

    return () => {
      active = false;
    };
  }, [selectedCatalogItem?.id, selectedCatalogItem?.trackSerial, t]);

  const reloadWorkbench = useCallback(
    async (ticketId = selectedTicketId) => {
      const ticketResult = await listRepairTicketsAction();
      if (!ticketResult.ok) throw new Error(ticketResult.error);
      setTickets(ticketResult.data);
      const catalogResult = await listRepairWorkbenchCatalogAction();
      if (!catalogResult.ok) throw new Error(catalogResult.error);
      setAvailableCatalogItems(catalogResult.data);
      if (ticketId) await loadDetail(ticketId);
    },
    [loadDetail, selectedTicketId],
  );

  const refreshQueue = async () => {
    setBusy("refresh");
    setError(null);
    try {
      const result = await listRepairTicketsAction();
      if (!result.ok) throw new Error(result.error);
      setTickets(result.data);
      const catalogResult = await listRepairWorkbenchCatalogAction();
      if (!catalogResult.ok) throw new Error(catalogResult.error);
      setAvailableCatalogItems(catalogResult.data);
      if (selectedTicketId) await loadDetail(selectedTicketId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("repairLoadError"));
    } finally {
      setBusy(null);
    }
  };

  const runAction = useCallback(
    async <T,>(
      actionName: string,
      action: () => Promise<ActionResult<T>>,
    ) => {
      setBusy(actionName);
      setError(null);
      try {
        const result = await action();
        if (!result.ok) throw new Error(result.error);
        try {
          await reloadWorkbench();
        } catch (cause) {
          setError(
            cause instanceof Error ? cause.message : t("repairLoadError"),
          );
        }
        return true;
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t("repairLoadError"));
        return false;
      } finally {
        setBusy(null);
      }
    },
    [reloadWorkbench, t],
  );

  const updateStatus = async (toStatus: RepairStatus) => {
    if (!detail) return;
    const updated = await runAction("status", () =>
      updateRepairStatusAction({
        ticketId: detail.id,
        toStatus,
        note: statusNote,
        technicianNotes,
      }),
    );
    if (updated) setStatusNote("");
  };

  const saveNotes = async () => {
    if (!detail) return;
    await runAction("notes", () =>
      updateRepairStatusAction({
        ticketId: detail.id,
        toStatus: detail.status,
        technicianNotes,
      }),
    );
  };

  const addItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail || !catalogItemId || !selectedCatalogItem) return;
    const added = await runAction("item", () =>
      addRepairTicketItemAction({
        ticketId: detail.id,
        catalogItemId,
        quantity: Number(quantity),
        serializedUnitId: selectedCatalogItem?.trackSerial
          ? serializedUnitId
          : null,
      }),
    );
    if (added) {
      setCatalogItemId("");
      setQuantity("1");
    }
  };

  const uploadPhoto = async (
    stage: AttachmentStage,
    file: File | undefined,
  ) => {
    if (!detail || !file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError(t("repairChooseImage"));
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError(t("repairPhotoTooLarge"));
      return;
    }

    setBusy(`photo-${stage}`);
    setError(null);
    try {
      const webp = await fileToWebp(file);
      const uploadResult = await createRepairAttachmentUploadUrlAction({
        ticketId: detail.id,
        stage,
      });
      if (!uploadResult.ok) throw new Error(uploadResult.error);

      const response = await fetch(uploadResult.data.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "image/webp" },
        body: webp,
      });
      if (!response.ok) {
        throw new Error(`${t("repairPhotoUploadFailed")} (${response.status})`);
      }

      const saved = await addRepairAttachmentAction({
        ticketId: detail.id,
        stage,
        objectKey: uploadResult.data.objectKey,
        caption: captions[stage],
      });
      if (!saved.ok) throw new Error(saved.error);

      setCaptions((current) => ({ ...current, [stage]: "" }));
      try {
        await reloadWorkbench();
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : t("repairLoadError"),
        );
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("repairLoadError"));
    } finally {
      setBusy(null);
    }
  };

  const removeItem = async (itemId: string) => {
    if (!detail) return;
    await runAction("remove-item", () =>
      removeRepairTicketItemAction({ ticketId: detail.id, itemId }),
    );
  };

  const removePhoto = async (attachmentId: string) => {
    if (!window.confirm(t("repairConfirmRemovePhoto"))) return;
    await runAction("remove-photo", () =>
      deleteRepairAttachmentAction(attachmentId),
    );
  };

  const assignTechnician = async (technicianId: string) => {
    if (!detail || !technicianId) return;
    await runAction("assignment", () =>
      assignRepairTechnicianAction({
        ticketId: detail.id,
        technicianId,
      }),
    );
  };

  const claimTicket = async () => {
    if (!detail) return;
    await runAction("claim", () => claimRepairTicketAction(detail.id));
  };

  const availableStatuses = detail ? nextStatuses(detail.status) : [];
  const canWorkOnTicket =
    !isTechnician || detail?.assignedTechnicianId === currentStaff.id;

  return (
    <div className="space-y-5 pb-10">
      <header className="flex flex-col gap-4 border border-border border-l-[3px] border-l-primary bg-card p-5 text-card-foreground sm:flex-row sm:items-end sm:justify-between sm:p-6">
        <div>
          <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
            {t("counterSystem")}
          </p>
          <h1 className="mt-1 text-xl font-black tracking-tight uppercase sm:text-2xl">
            {t("repairWorkbench")}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("repairWorkbenchSubtitle")}
          </p>
        </div>
        <p className="shrink-0 text-xs font-semibold tracking-widest text-muted-foreground uppercase">
          {currentStaff.name}
        </p>
      </header>

      {initialErrors.map((message) => (
        <div
          key={message}
          role="alert"
          className="flex items-start gap-2 border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{message}</span>
        </div>
      ))}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(19rem,0.8fr)_minmax(0,1.7fr)]">
        <section className="min-w-0 border border-border bg-card">
          <div className="space-y-4 border-b border-border p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                {visibleTickets.length} / {tickets.length}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy !== null}
                onClick={() => void refreshQueue()}
              >
                {busy === "refresh" ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <RefreshCw />
                )}
                {t("repairRefresh")}
              </Button>
            </div>
            <label className="relative block">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
                placeholder={t("repairSearchTickets")}
                aria-label={t("repairSearchTickets")}
                className="h-10 rounded-none pl-9"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={statusFilter === "ALL" ? "default" : "outline"}
                onClick={() => setStatusFilter("ALL")}
              >
                {t("repairAllStatuses")}
              </Button>
              {REPAIR_STATUSES.map((status) => (
                <Button
                  key={status}
                  type="button"
                  size="sm"
                  variant={statusFilter === status ? "default" : "outline"}
                  onClick={() => setStatusFilter(status)}
                >
                  {t(STATUS_LABELS[status])}
                </Button>
              ))}
            </div>
          </div>
          <ul className="max-h-[70vh] divide-y divide-border overflow-y-auto">
            {visibleTickets.map((ticket) => (
              <li key={ticket.id}>
                <button
                  type="button"
                  aria-pressed={selectedTicketId === ticket.id}
                  onClick={() => {
                    setError(null);
                    setSelectedTicketId(ticket.id);
                  }}
                  className={`w-full border-l-[3px] p-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring ${
                    selectedTicketId === ticket.id
                      ? "border-l-primary bg-primary/5"
                      : "border-l-transparent"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-bold">{ticket.ticketNo}</span>
                    <span
                      className={`border px-2 py-1 text-[0.65rem] font-bold tracking-wide uppercase ${statusStyle(ticket.status)}`}
                    >
                      {t(STATUS_LABELS[ticket.status])}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-medium">
                    {ticket.customerName}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {ticket.brandName} {ticket.modelName} ·{" "}
                    {ticket.assignedTechnicianName ?? t("repairTechnician")}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {formatDate(ticket.createdAt)}
                  </p>
                </button>
              </li>
            ))}
            {visibleTickets.length === 0 && (
              <li className="p-8 text-center text-sm text-muted-foreground">
                {t("repairNoTickets")}
              </li>
            )}
          </ul>
        </section>

        <section className="min-w-0 space-y-5">
          {detailLoading && (
            <div className="flex items-center gap-2 border border-border bg-card p-6 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              {t("repairLoading")}
            </div>
          )}
          {!detailLoading && !detail && (
            <div className="flex min-h-48 flex-col items-center justify-center gap-3 border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">
              <ClipboardList className="size-7" />
              {t("repairSelectTicket")}
            </div>
          )}
          {detail && !detailLoading && (
            <>
              <section className="border border-border bg-card p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
                      {detail.ticketNo}
                    </p>
                    <h2 className="mt-1 text-xl font-black">
                      {detail.brandName} {detail.modelName}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {detail.categoryName} · {formatDate(detail.createdAt)}
                    </p>
                  </div>
                  <span
                    className={`border px-3 py-1.5 text-xs font-bold tracking-wide uppercase ${statusStyle(detail.status)}`}
                  >
                    {t(STATUS_LABELS[detail.status])}
                  </span>
                </div>

                <div className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                      {t("repairCustomer")}
                    </p>
                    <p className="mt-1 font-semibold">{detail.customerName}</p>
                    <a
                      href={`tel:${detail.customerPhone}`}
                      className="mt-1 inline-block text-sm text-primary underline underline-offset-2"
                    >
                      {detail.customerPhone}
                    </a>
                  </div>
                  <div>
                    <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                      {t("repairDevice")}
                    </p>
                    {detail.deviceImeiOrSerial && (
                      <p className="mt-1 text-sm">
                        {t("repairDeviceSerial")}: {detail.deviceImeiOrSerial}
                      </p>
                    )}
                    {detail.devicePasscode && (
                      <p className="mt-1 text-sm">
                        {t("repairPasscode")}: {detail.devicePasscode}
                      </p>
                    )}
                    {!detail.deviceImeiOrSerial && !detail.devicePasscode && (
                      <p className="mt-1 text-sm text-muted-foreground">—</p>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                      {t("repairReportedIssue")}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm">
                      {detail.reportedIssue || "—"}
                    </p>
                    {detail.selectedIssues.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {detail.selectedIssues.map((issue) => (
                          <span
                            key={issue.id}
                            className="border border-border px-2 py-1 text-xs"
                          >
                            {issue.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="border border-border p-3">
                      <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                        {t("repairEstimate")}
                      </p>
                      <p className="mt-1 font-bold">
                        {formatMoney(detail.estimatedPrice)}
                      </p>
                    </div>
                    <div className="border border-border p-3">
                      <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                        {t("repairBilledTotal")}
                      </p>
                      <p className="mt-1 font-bold">
                        {formatMoney(detail.billedTotal)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-border pt-5">
                  <div className="min-w-56 flex-1">
                    <label className="mb-1 block text-xs font-bold tracking-wide text-muted-foreground uppercase">
                      {t("repairTechnician")}
                    </label>
                    {isManager ? (
                      <select
                        value={detail.assignedTechnicianId ?? ""}
                        onChange={(event) =>
                          void assignTechnician(event.currentTarget.value)
                        }
                        disabled={busy !== null || closed}
                        className="h-10 w-full rounded-none border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
                      >
                        <option value="">
                          {detail.assignedTechnicianName ?? t("repairAssignTechnician")}
                        </option>
                        {technicians.map((technician) => (
                          <option key={technician.id} value={technician.id}>
                            {technician.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="flex min-h-10 items-center gap-2 border border-border px-3 text-sm">
                        <UserRound className="size-4 text-muted-foreground" />
                        {detail.assignedTechnicianName ?? "—"}
                      </p>
                    )}
                  </div>
                  {isTechnician &&
                    detail.status === "INTAKE" &&
                    !detail.assignedTechnicianId && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy !== null}
                        onClick={() => void claimTicket()}
                      >
                        <Check />
                        {t("repairClaimTicket")}
                      </Button>
                    )}
                </div>
              </section>

              {canWorkOnTicket && (
                <section className="border border-border bg-card p-5 sm:p-6">
                  <h3 className="text-base font-black uppercase">
                    {t("repairStatusHistory")}
                  </h3>
                  <div className="mt-4 grid gap-4 lg:grid-cols-2">
                    <div className="space-y-3">
                      <label className="block text-xs font-bold tracking-wide text-muted-foreground uppercase">
                        {t("repairTechnicianNotes")}
                        <textarea
                          value={technicianNotes}
                          onChange={(event) =>
                            setTechnicianNotes(event.currentTarget.value)
                          }
                          maxLength={2000}
                          rows={3}
                          disabled={busy !== null || closed}
                          className="mt-1 min-h-24 w-full rounded-none border border-input bg-background p-3 text-sm font-normal text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
                        />
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={
                          busy !== null ||
                          closed ||
                          technicianNotes === (detail.technicianNotes ?? "")
                        }
                        onClick={() => void saveNotes()}
                      >
                        {busy === "notes" && (
                          <LoaderCircle className="animate-spin" />
                        )}
                        {t("repairSaveNotes")}
                      </Button>
                    </div>
                    <div className="space-y-3">
                      <label className="block text-xs font-bold tracking-wide text-muted-foreground uppercase">
                        {t("repairStatus")}
                        <select
                          value={selectedStatus}
                          onChange={(event) =>
                            setSelectedStatus(
                              event.currentTarget.value === ""
                                ? ""
                                : repairStatusSchema.safeParse(
                                      event.currentTarget.value,
                                    ).data ?? "",
                            )
                          }
                          disabled={busy !== null || closed}
                          className="mt-1 h-10 w-full rounded-none border border-input bg-background px-3 text-sm font-normal text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
                        >
                          <option value="">{t("repairStatus")}</option>
                          {availableStatuses.map((status) => (
                            <option key={status} value={status}>
                              {t(STATUS_LABELS[status])}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-xs font-bold tracking-wide text-muted-foreground uppercase">
                        {t("repairStatusNote")}
                        <Input
                          value={statusNote}
                          onChange={(event) =>
                            setStatusNote(event.currentTarget.value)
                          }
                          maxLength={500}
                          disabled={busy !== null || closed}
                          className="mt-1 h-10 rounded-none"
                        />
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy !== null || closed || !selectedStatus}
                        onClick={() =>
                          selectedStatus && void updateStatus(selectedStatus)
                        }
                      >
                        {busy === "status" && (
                          <LoaderCircle className="animate-spin" />
                        )}
                        {t("repairUpdateStatus")}
                      </Button>
                    </div>
                  </div>
                  <div className="mt-5 border-t border-border pt-4">
                    <h4 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                      {t("repairStatusHistory")}
                    </h4>
                    {detail.statusLogs.length === 0 ? (
                      <p className="mt-3 text-sm text-muted-foreground">
                        {t("repairNoHistory")}
                      </p>
                    ) : (
                      <ol className="mt-3 space-y-3">
                        {detail.statusLogs.map((log) => (
                          <li
                            key={log.id}
                            className="border-l-2 border-primary/40 pl-3"
                          >
                            <p className="text-sm font-semibold">
                              {log.fromStatus
                                ? `${t(STATUS_LABELS[log.fromStatus])} → `
                                : ""}
                              {t(STATUS_LABELS[log.toStatus])}
                            </p>
                            {log.note && (
                              <p className="mt-1 text-sm">{log.note}</p>
                            )}
                            <p className="mt-1 text-xs text-muted-foreground">
                              {log.changedByName} · {formatDate(log.createdAt)}
                            </p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </section>
              )}

              {canWorkOnTicket && (
                <section className="border border-border bg-card p-5 sm:p-6">
                  <div className="flex items-center gap-2">
                    <PackagePlus className="size-5 text-primary" />
                    <h3 className="text-base font-black uppercase">
                      {t("repairPartsAndServices")}
                    </h3>
                  </div>
                  {detail.items.length === 0 ? (
                    <p className="mt-4 text-sm text-muted-foreground">
                      {t("repairNoRepairItems")}
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-border border-y border-border">
                      {detail.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                          <div>
                            <p className="font-semibold">{item.description}</p>
                            <p className="text-xs text-muted-foreground">
                              {item.itemType} · {item.quantity} ×{" "}
                              {formatMoney(item.unitPrice)}
                            </p>
                            {item.serializedUnitImeiOrSerial && (
                              <p className="text-xs text-muted-foreground">
                                {t("repairDeviceSerial")}:{" "}
                                {item.serializedUnitImeiOrSerial}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-bold">
                              {formatMoney(
                                (Number(item.unitPrice) * item.quantity).toFixed(
                                  2,
                                ),
                              )}
                            </span>
                            {!closed && (
                              <Button
                                type="button"
                                size="icon-xs"
                                variant="ghost"
                                aria-label={`${t("repairRemoveItem")}: ${item.description}`}
                                disabled={busy !== null}
                                onClick={() => void removeItem(item.id)}
                              >
                                <Trash2 />
                              </Button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  {!closed && (
                    availableCatalogItems.length > 0 ? (
                      <form
                        onSubmit={(event) => void addItem(event)}
                        className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_auto]"
                      >
                        <label className="sr-only" htmlFor="repair-item">
                          {t("repairSelectItem")}
                        </label>
                        <select
                          id="repair-item"
                          value={catalogItemId}
                          onChange={(event) => {
                            const nextId = event.currentTarget.value;
                            const nextItem = availableCatalogItems.find(
                              (item) => item.id === nextId,
                            );
                            setError(null);
                            setCatalogItemId(nextId);
                            setSerializedUnitId("");
                            setLoadedSerialCatalogId("");
                            if (nextItem?.trackSerial) setQuantity("1");
                          }}
                          required
                          disabled={busy !== null}
                          className={`h-10 min-w-0 rounded-none border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50 ${
                            selectedCatalogItem?.trackSerial
                              ? "sm:col-span-3"
                              : ""
                          }`}
                        >
                          <option value="">{t("repairSelectItem")}</option>
                          {availableCatalogItems.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name} ({item.type}
                              {item.trackStock ? ` · ${item.quantity} in stock` : ""}
                              ) · {formatMoney(item.sellPrice)}
                            </option>
                          ))}
                        </select>
                        {selectedCatalogItem?.trackSerial && (
                          <label className="sm:col-span-3">
                            <span className="sr-only">
                              {t("repairSelectSerialUnit")}
                            </span>
                            <select
                              value={serializedUnitId}
                              onChange={(event) =>
                                setSerializedUnitId(event.currentTarget.value)
                              }
                              required
                              disabled={
                                busy !== null ||
                                serializedUnitsLoading ||
                                currentSerializedUnits.length === 0
                              }
                              className="h-10 w-full rounded-none border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
                            >
                              <option value="">
                                {serializedUnitsLoading
                                  ? t("repairLoadingSerialUnits")
                                  : currentSerializedUnits.length > 0
                                    ? t("repairSelectSerialUnit")
                                    : t("repairNoSerialUnits")}
                              </option>
                              {currentSerializedUnits.map((unit) => (
                                <option key={unit.id} value={unit.id}>
                                  {unit.imeiOrSerial}
                                  {unit.sellPrice
                                    ? ` · ${formatMoney(unit.sellPrice)}`
                                    : ""}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <label className="sr-only" htmlFor="repair-quantity">
                          {t("repairQuantity")}
                        </label>
                        <Input
                          id="repair-quantity"
                          type="number"
                          min={1}
                          step={1}
                          value={quantity}
                          onChange={(event) =>
                            setQuantity(event.currentTarget.value)
                          }
                          aria-label={t("repairQuantity")}
                          disabled={
                            busy !== null || selectedCatalogItem?.trackSerial
                          }
                          className="h-10 rounded-none"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={
                            busy !== null ||
                            !selectedCatalogItem ||
                            !Number.isInteger(Number(quantity)) ||
                            Number(quantity) < 1 ||
                            (Boolean(selectedCatalogItem?.trackSerial) &&
                              (!serializedUnitId ||
                                serializedUnitsLoading ||
                                currentSerializedUnits.length === 0)) ||
                            (Boolean(selectedCatalogItem?.trackStock) &&
                              Number(quantity) > (selectedCatalogItem?.quantity ?? 0))
                          }
                        >
                          {busy === "item" ? (
                            <LoaderCircle className="animate-spin" />
                          ) : (
                            <PackagePlus />
                          )}
                          {t("repairAddItem")}
                        </Button>
                      </form>
                    ) : (
                      <p className="mt-4 text-sm text-muted-foreground">
                        {t("repairNoCatalogItems")}
                      </p>
                    )
                  )}
                </section>
              )}

              {canWorkOnTicket && (
                <section className="border border-border bg-card p-5 sm:p-6">
                  <div className="flex items-center gap-2">
                    <Camera className="size-5 text-primary" />
                    <h3 className="text-base font-black uppercase">
                      {t("repairPhotos")}
                    </h3>
                  </div>
                  <div className="mt-4 space-y-5">
                    {PHOTO_STAGES.map(({ stage, label }) => {
                      const stageAttachments = detail.attachments.filter(
                        (attachment) => attachment.stage === stage,
                      );
                      return (
                        <div
                          key={stage}
                          className="border-t border-border pt-4 first:border-t-0 first:pt-0"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="font-bold">{t(label)}</h4>
                            {!closed && (
                              <div className="flex flex-wrap items-center gap-2">
                                <Input
                                  value={captions[stage]}
                                  onChange={(event) =>
                                    setCaptions((current) => ({
                                      ...current,
                                      [stage]: event.currentTarget.value,
                                    }))
                                  }
                                  maxLength={200}
                                  placeholder={t("repairPhotoCaption")}
                                  aria-label={`${t(label)}: ${t("repairPhotoCaption")}`}
                                  disabled={busy !== null}
                                  className="h-9 w-48 rounded-none"
                                />
                                <label className="inline-flex cursor-pointer">
                                  <span
                                    className={`inline-flex h-9 items-center gap-2 border border-border px-3 text-sm font-semibold hover:bg-muted ${
                                      busy !== null
                                        ? "pointer-events-none opacity-50"
                                        : ""
                                    }`}
                                  >
                                    {busy === `photo-${stage}` ? (
                                      <LoaderCircle className="size-4 animate-spin" />
                                    ) : (
                                      <Camera className="size-4" />
                                    )}
                                    {busy === `photo-${stage}`
                                      ? t("repairUploading")
                                      : t("repairUploadPhoto")}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    disabled={busy !== null}
                                    className="sr-only"
                                    onChange={(event) => {
                                      const file =
                                        event.currentTarget.files?.[0];
                                      void uploadPhoto(stage, file);
                                      event.currentTarget.value = "";
                                    }}
                                  />
                                </label>
                              </div>
                            )}
                          </div>
                          {stageAttachments.length === 0 ? (
                            <p className="mt-3 text-sm text-muted-foreground">
                              {t("repairNoPhotos")}
                            </p>
                          ) : (
                            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                              {stageAttachments.map((attachment) => {
                                const imageUrl =
                                  detail.attachmentUrls[attachment.objectKey];
                                return (
                                  <li
                                    key={attachment.id}
                                    className="overflow-hidden border border-border"
                                  >
                                    {imageUrl ? (
                                      <a
                                        href={imageUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="group relative block aspect-square bg-muted"
                                        aria-label={`${t(label)} ${formatDate(attachment.createdAt)}`}
                                      >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={imageUrl}
                                          alt={attachment.caption || t(label)}
                                          className="size-full object-cover"
                                        />
                                        <ArrowUpRight className="absolute right-2 bottom-2 size-5 bg-background p-0.5 opacity-0 group-hover:opacity-100" />
                                      </a>
                                    ) : (
                                      <div className="flex aspect-square items-center justify-center bg-muted text-xs text-muted-foreground">
                                        {t("repairLoadError")}
                                      </div>
                                    )}
                                    <div className="flex items-start justify-between gap-2 p-2">
                                      <div className="min-w-0">
                                        <p className="break-words text-xs font-medium">
                                          {attachment.caption || t(label)}
                                        </p>
                                        <p className="mt-1 text-[0.65rem] text-muted-foreground">
                                          {formatDate(attachment.createdAt)}
                                        </p>
                                      </div>
                                      {!closed && (
                                        <Button
                                          type="button"
                                          size="icon-xs"
                                          variant="ghost"
                                          aria-label={`${t("repairRemovePhoto")}: ${t(label)}`}
                                          disabled={busy !== null}
                                          onClick={() =>
                                            void removePhoto(attachment.id)
                                          }
                                        >
                                          <Trash2 />
                                        </Button>
                                      )}
                                    </div>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
