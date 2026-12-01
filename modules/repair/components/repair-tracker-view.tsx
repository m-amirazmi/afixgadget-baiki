"use client";

import {
  Check,
  CircleAlert,
  Clock3,
  MapPin,
  Phone,
  Wrench,
} from "lucide-react";
import type { ReactNode } from "react";
import type {
  AttachmentStage,
  PublicRepairTrackerDTO,
  RepairStatus,
} from "@/modules/repair/schema";
import { useLanguage, type TranslationKey } from "@/modules/shared/language";

const STATUS_LABELS: Record<RepairStatus, TranslationKey> = {
  INTAKE: "trackerStatusIntake",
  DIAGNOSING: "trackerStatusDiagnosing",
  WAITING_PARTS: "trackerStatusWaitingParts",
  IN_PROGRESS: "trackerStatusInProgress",
  READY: "trackerStatusReady",
  COMPLETED: "trackerStatusCompleted",
  CANCELLED: "trackerStatusCancelled",
};

const STAGE_LABELS: Record<AttachmentStage, TranslationKey> = {
  INTAKE: "trackerStageIntake",
  DIAGNOSTIC: "trackerStageDiagnostic",
  AFTER_REPAIR: "trackerStageAfterRepair",
};

function formatDate(value: Date, locale: string) {
  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleString(locale, { timeZone: "Asia/Kuala_Lumpur" });
}

function statusStyle(status: RepairStatus) {
  if (status === "CANCELLED") {
    return "border-destructive/40 bg-destructive/10 text-destructive";
  }
  if (status === "COMPLETED" || status === "READY") {
    return "border-primary/40 bg-primary/10 text-primary";
  }
  return "border-border bg-muted text-foreground";
}

export function RepairTrackerView({
  tracker,
  attachmentUrls,
  attachmentLoadFailed,
}: {
  tracker: PublicRepairTrackerDTO;
  attachmentUrls: Record<string, string>;
  attachmentLoadFailed: boolean;
}) {
  const { t, language } = useLanguage();
  const locale = language === "ms" ? "ms-MY" : "en-MY";

  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 px-4 py-8 sm:px-6">
      <header className="border border-border border-l-[3px] border-l-primary bg-card p-5 sm:p-7">
        <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
          {tracker.outletName}
        </p>
        <h1 className="mt-1 text-2xl font-black tracking-tight uppercase sm:text-3xl">
          {t("trackerTitle")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("trackerDescription")}
        </p>
        <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t("trackerTicket")}
            </p>
            <p className="mt-1 font-mono text-lg font-bold">{tracker.ticketNo}</p>
          </div>
          <div
            className={`flex items-center gap-2 border px-3 py-2 text-sm font-bold ${statusStyle(tracker.status)}`}
          >
            <span className="size-2 border border-current bg-current" />
            {t(STATUS_LABELS[tracker.status])}
          </div>
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        <InfoCard label={t("trackerDevice")} icon={Wrench}>
          <p className="font-bold">
            {tracker.brandName} {tracker.modelName}
          </p>
          {tracker.deviceImeiOrSerial && (
            <p className="mt-1 text-xs text-muted-foreground">
              {t("trackerSerial")}: {tracker.deviceImeiOrSerial}
            </p>
          )}
        </InfoCard>
        <InfoCard label={t("trackerOutlet")} icon={MapPin}>
          <p className="font-bold">{tracker.outletName}</p>
          {tracker.outletPhone && (
            <a
              href={`tel:${tracker.outletPhone}`}
              className="mt-2 inline-flex items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"
            >
              <Phone className="size-4" aria-hidden="true" />
              {t("trackerCallOutlet")}: {tracker.outletPhone}
            </a>
          )}
        </InfoCard>
      </section>

      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(16rem,0.7fr)]">
        <div className="space-y-5">
          <section className="border border-border bg-card p-5">
            <h2 className="text-sm font-bold tracking-wide uppercase">
              {t("trackerIssue")}
            </h2>
            <ul className="mt-3 list-inside list-disc space-y-1 text-sm leading-relaxed">
              {tracker.selectedIssues.map((issue, index) => (
                <li key={`${issue}-${index}`}>{issue}</li>
              ))}
            </ul>
            {tracker.reportedIssue && (
              <div className="mt-4">
                <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                  {t("trackerIssueDetails")}
                </h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                  {tracker.reportedIssue}
                </p>
              </div>
            )}
            {tracker.technicianNotes && (
              <div className="mt-5 border-t border-border pt-4">
                <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                  {t("trackerTechnicianNotes")}
                </h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                  {tracker.technicianNotes}
                </p>
              </div>
            )}
          </section>

          <section className="border border-border bg-card p-5">
            <h2 className="text-sm font-bold tracking-wide uppercase">
              {t("trackerTimeline")}
            </h2>
            {tracker.statusLogs.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">
                {t("trackerNoUpdates")}
              </p>
            ) : (
              <ol className="mt-4 space-y-0">
                {tracker.statusLogs.map((entry, index) => {
                  const isLatest = index === tracker.statusLogs.length - 1;
                  return (
                    <li key={entry.id} className="flex gap-3">
                      <div className="flex w-5 shrink-0 flex-col items-center">
                        <span
                          className={`mt-1 flex size-5 items-center justify-center border ${
                            isLatest
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-muted text-muted-foreground"
                          }`}
                        >
                          {isLatest ? (
                            <Check className="size-3" aria-hidden="true" />
                          ) : (
                            <span className="size-1.5 bg-current" />
                          )}
                        </span>
                        {index < tracker.statusLogs.length - 1 && (
                          <span className="my-1 min-h-7 w-px flex-1 bg-border" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 pb-5">
                        <p className="font-semibold">
                          {t(STATUS_LABELS[entry.toStatus])}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatDate(entry.createdAt, locale)}
                        </p>
                        {entry.note && (
                          <p className="mt-2 text-sm text-muted-foreground">
                            {entry.note}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        <aside className="space-y-5">
          <section className="space-y-3 border border-border bg-card p-5">
            <h2 className="text-sm font-bold tracking-wide uppercase">
              {t("trackerEstimate")}
            </h2>
            <p className="text-2xl font-black">RM {tracker.estimatedPrice}</p>
            {tracker.items.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {t("trackerParts")}: RM {tracker.billedTotal}
              </p>
            )}
          </section>
          <section className="border border-border bg-card p-5">
            <h2 className="text-sm font-bold tracking-wide uppercase">
              {t("trackerParts")}
            </h2>
            {tracker.items.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                {t("trackerNoItems")}
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-border">
                {tracker.items.map((item) => (
                  <li key={item.id} className="space-y-2 py-3 first:pt-0">
                    <p className="font-semibold">{item.description}</p>
                    <div className="flex justify-between gap-3 text-xs text-muted-foreground">
                      <span>
                        {t("trackerQuantity")}: {item.quantity} × RM{" "}
                        {item.unitPrice}
                      </span>
                      <span className="font-semibold text-foreground">
                        RM {item.lineTotal}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </section>

      {tracker.attachments.length > 0 && (
        <section className="border border-border bg-card p-5">
          <h2 className="text-sm font-bold tracking-wide uppercase">
            {t("trackerPhotos")}
          </h2>
          {attachmentLoadFailed ? (
            <p
              role="alert"
              className="mt-3 flex gap-2 text-sm text-muted-foreground"
            >
              <CircleAlert className="size-4 shrink-0" />
              {t("trackerPhotosUnavailable")}
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {tracker.attachments.map((attachment) => {
                const imageUrl = attachmentUrls[attachment.objectKey];
                return (
                  <div
                    key={attachment.id}
                    className="border border-border bg-background p-2"
                  >
                    {imageUrl ? (
                      <div
                        role="img"
                        aria-label={
                          attachment.caption ??
                          t(STAGE_LABELS[attachment.stage])
                        }
                        className="aspect-video w-full bg-muted"
                        style={{
                          backgroundImage: `url("${imageUrl}")`,
                          backgroundPosition: "center",
                          backgroundRepeat: "no-repeat",
                          backgroundSize: "cover",
                        }}
                      />
                    ) : (
                      <div className="flex aspect-video items-center justify-center bg-muted text-muted-foreground">
                        <Clock3 className="size-6" aria-hidden="true" />
                      </div>
                    )}
                    <p className="mt-2 text-xs font-semibold">
                      {t(STAGE_LABELS[attachment.stage])}
                      {attachment.caption ? ` — ${attachment.caption}` : ""}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="border border-border bg-card p-5">
          <h2 className="text-sm font-bold tracking-wide uppercase">
            {t("trackerTerms")}
          </h2>
          <p className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
            {tracker.tncSnapshot}
          </p>
          <p className="mt-3 text-xs text-muted-foreground">
            {tracker.signedAt
              ? `${t("trackerSignedAt")}: ${formatDate(tracker.signedAt, locale)}`
              : t("trackerNotSigned")}
          </p>
        </div>
        <div className="border border-border bg-card p-5">
          <h2 className="text-sm font-bold tracking-wide uppercase">
            {t("trackerSignature")}
          </h2>
          {tracker.customerSignature ? (
            <div
              role="img"
              aria-label={t("trackerSignature")}
              className="mt-3 h-32 w-full max-w-xs border border-border bg-background"
              style={{
                backgroundImage: `url("${tracker.customerSignature}")`,
                backgroundPosition: "center",
                backgroundRepeat: "no-repeat",
                backgroundSize: "contain",
              }}
            />
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              {t("trackerNotSigned")}
            </p>
          )}
        </div>
      </section>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Clock3 className="size-4" aria-hidden="true" />
        {t("trackerTicket")}: {formatDate(tracker.createdAt, locale)}
      </p>
    </main>
  );
}

function InfoCard({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon: typeof Wrench;
  children: ReactNode;
}) {
  return (
    <div className="flex gap-3 border border-border bg-card p-4">
      <div className="flex size-10 shrink-0 items-center justify-center border border-primary/20 bg-primary/10 text-primary">
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
          {label}
        </p>
        <div className="mt-2 text-sm">{children}</div>
      </div>
    </div>
  );
}
