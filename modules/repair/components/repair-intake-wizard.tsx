"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  ClipboardCheck,
  Gamepad2,
  Laptop,
  LoaderCircle,
  Monitor,
  Printer,
  Search,
  Smartphone,
  Tablet,
  Watch,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  Brand,
  Category,
  Model,
  RepairIssueOption,
  RepairTicket,
} from "@/db/schema";
import {
  createRepairTicketAction,
  findCustomerByPhoneAction,
} from "@/modules/repair/actions";
import { SignaturePad } from "@/modules/repair/components/signature-pad";
import { useLanguage } from "@/modules/shared/language";

type RepairCategory = Category & {
  scopes: ("REPAIR" | "POS")[];
  brands: (Brand & { models: Model[] })[];
};

type IntakeForm = {
  categoryId: string;
  brandId: string;
  modelId: string;
  reportedIssue: string;
  estimatedPrice: string;
  deviceImeiOrSerial: string;
  devicePasscode: string;
  selectedIssueOptionIds: string[];
  customerName: string;
  customerPhone: string;
  customerNotes: string;
  assignedTechnicianId: string;
  customerSignature: string | null;
};

type LookupState = "idle" | "loading" | "found" | "not-found" | "error";
const CATEGORY_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  Smartphone,
  Tablet,
  Laptop,
  Watch,
  Monitor,
  Gamepad2,
  Wrench,
};

function emptyForm(): IntakeForm {
  return {
    categoryId: "",
    brandId: "",
    modelId: "",
    reportedIssue: "",
    estimatedPrice: "0.00",
    deviceImeiOrSerial: "",
    devicePasscode: "",
    selectedIssueOptionIds: [],
    customerName: "",
    customerPhone: "",
    customerNotes: "",
    assignedTechnicianId: "",
    customerSignature: null,
  };
}

function normalizePhone(phone: string) {
  return phone.replace(/[\s-]/g, "");
}

function ImageTile({
  src,
  label,
  fallback,
}: {
  src?: string;
  label: string;
  fallback: ReactNode;
}) {
  return (
    <div
      role={src ? "img" : undefined}
      aria-label={src ? label : undefined}
      className="flex aspect-square h-16 w-16 shrink-0 items-center justify-center border border-border bg-muted text-primary sm:h-20 sm:w-20"
      style={
        src
          ? {
              backgroundImage: `url("${src}")`,
              backgroundPosition: "center",
              backgroundRepeat: "no-repeat",
              backgroundSize: "cover",
            }
          : undefined
      }
    >
      {!src && fallback}
    </div>
  );
}

function ChoiceCard({
  selected,
  onClick,
  children,
  className = "",
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex min-h-24 w-full items-center gap-4 border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
        selected
          ? "border-primary bg-primary/5"
          : "border-border bg-card hover:border-primary/60 hover:bg-muted/50"
      } ${className}`}
    >
      {children}
    </button>
  );
}

function StepStatus({
  steps,
  currentStep,
}: {
  steps: string[];
  currentStep: number;
}) {
  return (
    <ol
      aria-label="Repair intake progress"
      className="grid grid-cols-3 gap-2 sm:grid-cols-6"
    >
      {steps.map((step, index) => {
        const complete = index < currentStep;
        const current = index === currentStep;
        return (
          <li
            key={step}
            aria-current={current ? "step" : undefined}
            className={`flex min-h-12 items-center gap-2 border px-3 py-2 text-xs font-semibold tracking-wide ${
              current
                ? "border-primary bg-primary/10 text-primary"
                : complete
                  ? "border-primary/40 bg-primary/5 text-foreground"
                  : "border-border bg-card text-muted-foreground"
            }`}
          >
            <span className="flex size-5 shrink-0 items-center justify-center border border-current">
              {complete ? <Check className="size-3.5" /> : index + 1}
            </span>
            <span className="leading-tight">{step}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function RepairIntakeWizard({
  taxonomy,
  imageUrls,
  issueOptions,
  settings,
  currentStaff,
  technicians,
  initialErrors,
  technicianLoadError,
  imageLoadFailed,
}: {
  taxonomy: RepairCategory[];
  imageUrls: Record<string, string>;
  issueOptions: (RepairIssueOption & { categoryName: string })[];
  settings: {
    shopName: string;
    receiptHeader: string | null;
    receiptFooter: string | null;
    phone: string | null;
    outletName: string;
    tncContent: string;
  } | null;
  currentStaff: { id: string; name: string; role: string };
  technicians: { id: string; name: string }[];
  initialErrors: string[];
  technicianLoadError: string | null;
  imageLoadFailed: boolean;
}) {
  const { t, language } = useLanguage();
  const repairCategories = useMemo(
    () =>
      taxonomy.filter(
        (category) =>
          category.scopes.includes("REPAIR") &&
          category.brands.some((brand) => brand.models.length > 0),
      ),
    [taxonomy],
  );
  const hasSingleCategory = repairCategories.length === 1;
  const modelStep = hasSingleCategory ? 0 : 1;
  const issueStep = modelStep + 1;
  const customerStep = issueStep + 1;
  const termsStep = customerStep + 1;
  const reviewStep = termsStep + 1;
  const steps = hasSingleCategory
    ? [
        t("intakeStepModel"),
        t("intakeStepIssue"),
        t("intakeStepCustomer"),
        t("intakeStepTerms"),
        t("intakeStepReview"),
      ]
    : [
        t("intakeStepDevice"),
        t("intakeStepModel"),
        t("intakeStepIssue"),
        t("intakeStepCustomer"),
        t("intakeStepTerms"),
        t("intakeStepReview"),
      ];
  const [form, setForm] = useState<IntakeForm>(() => ({
    ...emptyForm(),
    categoryId: hasSingleCategory ? (repairCategories[0]?.id ?? "") : "",
  }));
  const [step, setStep] = useState(0);
  const [validationMessage, setValidationMessage] = useState<string | null>(
    null,
  );
  const [lookupState, setLookupState] = useState<LookupState>("idle");
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [hasRecentDevice, setHasRecentDevice] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [technicianSearch, setTechnicianSearch] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsConsentChecked, setTermsConsentChecked] = useState(false);
  const [termsReadToEnd, setTermsReadToEnd] = useState(false);
  const [termsDialogOpen, setTermsDialogOpen] = useState(false);
  const [termsLightTheme, setTermsLightTheme] = useState(false);
  const [createdTicket, setCreatedTicket] = useState<RepairTicket | null>(null);
  const [trackerUrl, setTrackerUrl] = useState("");
  const lookupVersion = useRef(0);
  const isSubmittingRef = useRef(false);
  const termsDialogRef = useRef<HTMLDialogElement>(null);
  const termsContentRef = useRef<HTMLDivElement>(null);

  const selectedCategory = repairCategories.find(
    (category) => category.id === form.categoryId,
  );
  const selectableBrands =
    selectedCategory?.brands.filter((brand) => brand.models.length > 0) ?? [];
  const selectedBrand = selectableBrands.find(
    (brand) => brand.id === form.brandId,
  );
  const selectedModel = selectedBrand?.models.find(
    (model) => model.id === form.modelId,
  );
  const categoryIssueOptions = issueOptions.filter(
    (option) =>
      option.categoryId === form.categoryId && option.status === "ACTIVE",
  );
  const selectedIssueOptions = categoryIssueOptions.filter((option) =>
    form.selectedIssueOptionIds.includes(option.id),
  );
  const issueSummary = [
    ...selectedIssueOptions.map((option) => option.label),
    ...(form.reportedIssue ? [form.reportedIssue] : []),
  ].join(" · ");
  const selectedTechnician = technicians.find(
    (technician) => technician.id === form.assignedTechnicianId,
  );
  const technicianOptions = [
    { id: "", name: t("intakeUnassigned"), isSelf: false },
    ...(currentStaff.role === "TECHNICIAN"
      ? [{ id: currentStaff.id, name: currentStaff.name, isSelf: true }]
      : []),
    ...technicians
      .filter((technician) => technician.id !== currentStaff.id)
      .map((technician) => ({ ...technician, isSelf: false })),
  ];
  const filteredTechnicianOptions = technicianOptions.filter((technician) =>
    technician.name
      .toLocaleLowerCase()
      .includes(technicianSearch.trim().toLocaleLowerCase()),
  );
  const hasBlockingError = initialErrors.length > 0;
  const shouldShowTermsDialog =
    termsDialogOpen || (step === termsStep && !termsAccepted);

  useEffect(() => {
    const dialog = termsDialogRef.current;
    if (!dialog) return;

    if (shouldShowTermsDialog && !dialog.open) {
      dialog.showModal();
      const frame = window.requestAnimationFrame(() => {
        const content = termsContentRef.current;
        if (!content) return;
        setTermsReadToEnd(content.scrollHeight <= content.clientHeight + 1);
        content.focus();
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (!shouldShowTermsDialog && dialog.open) {
      dialog.close();
    }
  }, [shouldShowTermsDialog]);

  const updateForm = useCallback(
    <Key extends keyof IntakeForm>(key: Key, value: IntakeForm[Key]) => {
      setForm((current) => ({ ...current, [key]: value }));
      if (key === "customerPhone") {
        lookupVersion.current += 1;
        setLookupState("idle");
        setLookupError(null);
        setHasRecentDevice(false);
        if (lookupState === "found") {
          setForm((current) => ({
            ...current,
            customerName: "",
            customerNotes: "",
            categoryId: hasSingleCategory
              ? (repairCategories[0]?.id ?? "")
              : "",
            brandId: "",
            modelId: "",
            selectedIssueOptionIds: [],
          }));
        }
      } else if (key === "modelId") {
        setHasRecentDevice(false);
      }
      setValidationMessage(null);
      setSubmitError(null);
      setFieldErrors([]);
    },
    [hasSingleCategory, lookupState, repairCategories],
  );

  useEffect(() => {
    const phone = normalizePhone(form.customerPhone);
    if (phone.length < 7) {
      return;
    }

    const version = ++lookupVersion.current;
    const timeout = window.setTimeout(async () => {
      setLookupState("loading");
      setLookupError(null);
      try {
        const result = await findCustomerByPhoneAction(phone);
        if (version !== lookupVersion.current) return;
        if (!result.ok) {
          setLookupState("error");
          setLookupError(result.error);
          return;
        }

        const customerDetails = result.data;
        if (customerDetails) {
          const recentDevice = customerDetails.recentDevice;
          const recentCategory = recentDevice
            ? repairCategories.find(
                (category) => category.id === recentDevice.categoryId,
              )
            : undefined;
          const recentBrand = recentCategory?.brands.find(
            (brand) => brand.id === recentDevice?.brandId,
          );
          const recentModel = recentBrand?.models.find(
            (model) => model.id === recentDevice?.modelId,
          );
          const hasUsableRecentDevice = Boolean(
            recentDevice && recentCategory && recentBrand && recentModel,
          );
          setHasRecentDevice(hasUsableRecentDevice);
          setForm((current) => ({
            ...current,
            customerName: customerDetails.customer.name,
            customerNotes: customerDetails.customer.notes ?? "",
            ...(recentDevice && recentCategory && recentBrand && recentModel
              ? {
                  categoryId: recentCategory.id,
                  brandId: recentBrand.id,
                  modelId: recentModel.id,
                }
              : {}),
          }));
          setLookupState("found");
        } else {
          setLookupState("not-found");
        }
      } catch (error) {
        if (version !== lookupVersion.current) return;
        setLookupState("error");
        setLookupError(
          error instanceof Error
            ? error.message
            : t("intakeCustomerLookupError"),
        );
      }
    }, 450);

    return () => {
      window.clearTimeout(timeout);
      lookupVersion.current += 1;
    };
  }, [form.customerPhone, repairCategories, t]);

  const validateCurrentStep = () => {
    let message: string | null = null;
    if (step === 0) {
      const phone = normalizePhone(form.customerPhone);
      if (phone.length < 7 || phone.length > 25) {
        message = t("intakePhoneRequired");
      }
    }

    if (!message && step === 0 && !hasSingleCategory && !form.categoryId) {
      message = t("intakeCategoryRequired");
    } else if (!message && step === modelStep && !form.modelId) {
      message = t("intakeModelRequired");
    } else if (
      !message &&
      step === issueStep &&
      form.selectedIssueOptionIds.length === 0
    ) {
      message = t("intakeIssueRequired");
    } else if (!message && step === customerStep) {
      if (!form.customerName.trim()) {
        message = t("intakeNameRequired");
      } else {
        const phone = normalizePhone(form.customerPhone);
        if (phone.length < 7 || phone.length > 25) {
          message = t("intakePhoneRequired");
        }
      }
    } else if (step === termsStep && !termsAccepted) {
      message = t("intakeTermsAcceptanceRequired");
    }

    setValidationMessage(message);
    return message === null;
  };

  const continueStep = () => {
    if (!validateCurrentStep() || hasBlockingError) return;
    setStep((current) => Math.min(current + 1, reviewStep));
  };

  const createTicket = async () => {
    if (isSubmittingRef.current || hasBlockingError) return;

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    setFieldErrors([]);
    try {
      const result = await createRepairTicketAction({
        customerName: form.customerName,
        customerPhone: form.customerPhone,
        customerNotes: form.customerNotes || null,
        modelId: form.modelId,
        deviceImeiOrSerial: form.deviceImeiOrSerial || null,
        devicePasscode: form.devicePasscode || null,
        selectedIssueOptionIds: form.selectedIssueOptionIds,
        reportedIssue: form.reportedIssue || null,
        estimatedPrice: form.estimatedPrice || "0.00",
        assignedTechnicianId: form.assignedTechnicianId || null,
        customerSignature: form.customerSignature,
        intakeAttachmentKeys: [],
      });

      if (!result.ok) {
        setSubmitError(result.error);
        setFieldErrors(
          Object.entries(result.fieldErrors ?? {}).flatMap(
            ([field, messages]) =>
              messages.map((message) => `${field}: ${message}`),
          ),
        );
        return;
      }

      setCreatedTicket(result.data);
      setTrackerUrl(
        new URL(`/r/${result.data.trackingToken}`, window.location.origin).href,
      );
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : t("intakeSubmitError"),
      );
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const startAnotherIntake = () => {
    lookupVersion.current += 1;
    setForm({
      ...emptyForm(),
      categoryId: hasSingleCategory ? (repairCategories[0]?.id ?? "") : "",
    });
    setStep(0);
    setValidationMessage(null);
    setLookupState("idle");
    setLookupError(null);
    setHasRecentDevice(false);
    setSubmitError(null);
    setFieldErrors([]);
    setCreatedTicket(null);
  };

  if (createdTicket) {
    return (
      <IntakeReceipt
        ticket={createdTicket}
        trackerUrl={trackerUrl}
        settings={settings}
        customerName={form.customerName}
        customerPhone={form.customerPhone}
        modelName={selectedModel?.name ?? ""}
        brandName={selectedBrand?.name ?? ""}
        reportedIssue={form.reportedIssue}
        selectedIssues={selectedIssueOptions.map((option) => option.label)}
        customerSignature={form.customerSignature}
        language={language}
        onStartAnother={startAnotherIntake}
      />
    );
  }

  return (
    <div className="space-y-5 pb-48 sm:pb-24">
      <header className="flex flex-col gap-4 border border-border border-l-[3px] border-l-primary bg-card p-5 text-card-foreground sm:flex-row sm:items-end sm:justify-between sm:p-6 xl:mr-[21.25rem]">
        <div>
          <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
            {t("counterSystem")}
          </p>
          <h1 className="mt-1 text-xl font-black tracking-tight uppercase sm:text-2xl">
            {t("intakeTitle")}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("intakeSubtitle")}
          </p>
        </div>
        <p className="shrink-0 text-xs font-semibold tracking-widest text-muted-foreground uppercase">
          {t("intakeStepCount")
            .replace("{current}", String(step + 1))
            .replace("{total}", String(steps.length))}
        </p>
      </header>

      <div className="xl:mr-[21.25rem]">
        <StepStatus steps={steps} currentStep={step} />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="min-w-0 border border-border bg-card p-5 sm:p-6">
          {initialErrors.map((error) => (
            <div
              key={error}
              role="alert"
              className="mb-4 flex gap-3 border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              <span>
                {t("intakeInitialDataError")} {error}
              </span>
            </div>
          ))}
          {technicianLoadError && (
            <div
              role="alert"
              className="mb-4 flex gap-3 border border-amber-500/40 bg-amber-500/5 p-3 text-sm"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <span>{technicianLoadError}</span>
            </div>
          )}
          {imageLoadFailed && (
            <p className="mb-4 flex gap-2 border border-border bg-muted p-3 text-sm text-muted-foreground">
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              {t("intakeImageLoadError")}
            </p>
          )}

          {step === 0 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold">
                  {t("intakeLookupCustomer")}
                </h2>
                <p className="mt-1 text-base text-muted-foreground">
                  {t("intakePhoneLookupHint")}
                </p>
              </div>
              <Field label={t("intakeCustomerPhone")} htmlFor="customer-phone">
                <div className="relative">
                  <input
                    id="customer-phone"
                    type="tel"
                    autoComplete="tel"
                    value={form.customerPhone}
                    onChange={(event) =>
                      updateForm("customerPhone", event.target.value)
                    }
                    maxLength={25}
                    className="h-11 w-full border border-input bg-background px-3 pr-10 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                    required
                  />
                  {lookupState === "loading" && (
                    <LoaderCircle className="absolute top-3 right-3 size-5 animate-spin text-muted-foreground" />
                  )}
                </div>
              </Field>
              {lookupState === "found" && (
                <div
                  role="status"
                  className="flex flex-col gap-3 border border-primary/30 bg-primary/5 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <Check className="mt-0.5 size-5 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="text-base font-bold">{form.customerName}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {t("intakeCustomerFound")}
                      </p>
                    </div>
                  </div>
                  {hasRecentDevice && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setValidationMessage(null);
                        setStep(issueStep);
                      }}
                      className="shrink-0"
                    >
                      {t("intakeUseSameDevice")}
                      <ArrowRight aria-hidden="true" />
                    </Button>
                  )}
                </div>
              )}
              {lookupState === "not-found" && (
                <p
                  role="status"
                  className="border border-border bg-muted p-3 text-base"
                >
                  {t("intakeCustomerNotFound")}
                </p>
              )}
              {lookupState === "loading" && (
                <p role="status" className="text-base text-muted-foreground">
                  {t("intakeSearchingCustomer")}
                </p>
              )}
              {lookupState === "error" && (
                <p
                  role="alert"
                  className="border border-destructive/40 bg-destructive/5 p-3 text-base text-destructive"
                >
                  {t("intakeCustomerLookupError")} {lookupError}
                </p>
              )}
              {!hasSingleCategory &&
                (repairCategories.length === 0 ? (
                  <p className="border border-border bg-muted p-4 text-base">
                    {t("intakeNoCategories")}
                  </p>
                ) : (
                  <>
                    <div>
                      <h2 className="text-lg font-bold">
                        {t("intakeSelectCategory")}
                      </h2>
                      <p className="mt-1 text-base text-muted-foreground">
                        {t("intakeSelectCategoryDescription")}
                      </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {repairCategories.map((category) => {
                        const Icon =
                          CATEGORY_ICONS[category.icon] ?? Smartphone;
                        const modelCount = category.brands.reduce(
                          (total, brand) => total + brand.models.length,
                          0,
                        );
                        return (
                          <ChoiceCard
                            key={category.id}
                            selected={form.categoryId === category.id}
                            onClick={() => {
                              setForm((current) => ({
                                ...current,
                                categoryId: category.id,
                                brandId: "",
                                modelId: "",
                                selectedIssueOptionIds: [],
                              }));
                              setHasRecentDevice(false);
                              setValidationMessage(null);
                            }}
                          >
                            <div className="flex size-14 shrink-0 items-center justify-center border border-primary/20 bg-primary/10 text-primary">
                              <Icon className="size-7" aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-bold">{category.name}</p>
                              <p className="mt-1 text-sm text-muted-foreground">
                                {t("intakeModelCount").replace(
                                  "{count}",
                                  String(modelCount),
                                )}
                              </p>
                            </div>
                            {form.categoryId === category.id && (
                              <Check className="size-5 shrink-0 text-primary" />
                            )}
                          </ChoiceCard>
                        );
                      })}
                    </div>
                  </>
                ))}
            </div>
          )}

          {step === modelStep && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold">{t("intakeSelectBrand")}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {selectedCategory?.name}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {selectableBrands.map((brand) => (
                  <ChoiceCard
                    key={brand.id}
                    selected={form.brandId === brand.id}
                    onClick={() => {
                      setHasRecentDevice(false);
                      setForm((current) => ({
                        ...current,
                        brandId: brand.id,
                        modelId: "",
                      }));
                    }}
                    className="min-h-24"
                  >
                    <ImageTile
                      src={brand.logoKey ? imageUrls[brand.logoKey] : undefined}
                      label={brand.name}
                      fallback={
                        <span className="text-lg font-black">
                          {brand.name.slice(0, 1)}
                        </span>
                      }
                    />
                    <span className="min-w-0 flex-1 font-bold">
                      {brand.name}
                    </span>
                    {form.brandId === brand.id && (
                      <Check className="size-5 shrink-0 text-primary" />
                    )}
                  </ChoiceCard>
                ))}
              </div>

              {form.brandId && (
                <div className="space-y-3 border-t border-border pt-5">
                  <div>
                    <h3 className="font-bold">{t("intakeSelectModel")}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {t("intakeSelectModelDescription")}
                    </p>
                  </div>
                  {selectedBrand?.models.length ? (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {selectedBrand.models.map((model) => (
                        <ChoiceCard
                          key={model.id}
                          selected={form.modelId === model.id}
                          onClick={() => updateForm("modelId", model.id)}
                          className="min-h-24"
                        >
                          <ImageTile
                            src={
                              model.imageKey
                                ? imageUrls[model.imageKey]
                                : undefined
                            }
                            label={model.name}
                            fallback={
                              <Smartphone
                                className="size-7"
                                aria-hidden="true"
                              />
                            }
                          />
                          <span className="min-w-0 flex-1 font-bold">
                            {model.name}
                          </span>
                          {form.modelId === model.id && (
                            <Check className="size-5 shrink-0 text-primary" />
                          )}
                        </ChoiceCard>
                      ))}
                    </div>
                  ) : (
                    <p className="border border-border bg-muted p-4 text-sm">
                      {t("intakeNoModels")}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {step === issueStep && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold">
                  {t("intakeReportedIssue")}
                </h2>
                <p className="mt-1 text-base text-muted-foreground">
                  {t("intakeReportedIssueDescription")}
                </p>
              </div>
              <div className="border border-border bg-muted/50 p-3 text-sm">
                <span className="font-semibold">{t("intakeDevice")}: </span>
                {selectedBrand?.name} {selectedModel?.name}
              </div>
              <div className="space-y-2">
                <h3
                  id="issue-options-label"
                  className="text-base font-semibold"
                >
                  {t("intakeIssueOptionsLabel")}
                </h3>
                {categoryIssueOptions.length === 0 ? (
                  <p
                    role="alert"
                    className="border border-amber-500/40 bg-amber-500/5 p-3 text-base"
                  >
                    {t("intakeIssueNoOptions")}
                  </p>
                ) : (
                  <div
                    role="group"
                    aria-labelledby="issue-options-label"
                    className="grid gap-3 sm:grid-cols-2"
                  >
                    {categoryIssueOptions.map((option) => {
                      const selected = form.selectedIssueOptionIds.includes(
                        option.id,
                      );
                      return (
                        <ChoiceCard
                          key={option.id}
                          selected={selected}
                          onClick={() =>
                            updateForm(
                              "selectedIssueOptionIds",
                              selected
                                ? form.selectedIssueOptionIds.filter(
                                    (id) => id !== option.id,
                                  )
                                : [...form.selectedIssueOptionIds, option.id],
                            )
                          }
                          className="min-h-16"
                        >
                          <span className="flex size-6 shrink-0 items-center justify-center border border-current">
                            {selected && (
                              <Check className="size-4" aria-hidden="true" />
                            )}
                          </span>
                          <span className="font-semibold">{option.label}</span>
                        </ChoiceCard>
                      );
                    })}
                  </div>
                )}
              </div>
              <Field label={t("intakeIssueDetails")} htmlFor="reported-issue">
                <textarea
                  id="reported-issue"
                  value={form.reportedIssue}
                  onChange={(event) =>
                    updateForm("reportedIssue", event.target.value)
                  }
                  maxLength={1000}
                  rows={4}
                  placeholder={t("intakeIssueDetailsPlaceholder")}
                  className="min-h-32 w-full resize-y border border-input bg-background px-3 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label={t("intakeEstimatedPrice")}
                  htmlFor="estimated-price"
                >
                  <input
                    id="estimated-price"
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={form.estimatedPrice}
                    onChange={(event) =>
                      updateForm("estimatedPrice", event.target.value)
                    }
                    className="h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                  />
                </Field>
                <Field
                  label={`${t("intakeDeviceSerial")} (${t("intakeOptional")})`}
                  htmlFor="device-serial"
                >
                  <input
                    id="device-serial"
                    value={form.deviceImeiOrSerial}
                    onChange={(event) =>
                      updateForm("deviceImeiOrSerial", event.target.value)
                    }
                    maxLength={80}
                    className="h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                  />
                </Field>
                <Field
                  label={`${t("intakeDevicePasscode")} (${t("intakeOptional")})`}
                  htmlFor="device-passcode"
                >
                  <input
                    id="device-passcode"
                    value={form.devicePasscode}
                    onChange={(event) =>
                      updateForm("devicePasscode", event.target.value)
                    }
                    maxLength={60}
                    autoComplete="off"
                    className="h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                  />
                </Field>
              </div>
            </div>
          )}

          {step === customerStep && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold">
                  {t("intakeCustomerDetails")}
                </h2>
                <p className="mt-1 text-base text-muted-foreground">
                  {form.customerPhone}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("intakeCustomerName")} htmlFor="customer-name">
                  <input
                    id="customer-name"
                    autoComplete="name"
                    value={form.customerName}
                    onChange={(event) =>
                      updateForm("customerName", event.target.value)
                    }
                    maxLength={120}
                    className="h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                    required
                  />
                </Field>
                <Field
                  label={`${t("intakeCustomerNotes")} (${t("intakeOptional")})`}
                  htmlFor="customer-notes"
                >
                  <input
                    id="customer-notes"
                    value={form.customerNotes}
                    onChange={(event) =>
                      updateForm("customerNotes", event.target.value)
                    }
                    maxLength={500}
                    className="h-11 w-full border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                  />
                </Field>
              </div>
            </div>
          )}

          {step === termsStep && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold">{t("intakeStepTerms")}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("intakeTermsDescription")}
                </p>
              </div>
              <Field label={t("intakeTechnician")} htmlFor="technician">
                <div className="relative">
                  <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="search"
                    value={technicianSearch}
                    onChange={(event) =>
                      setTechnicianSearch(event.target.value)
                    }
                    placeholder={t("intakeTechnicianSearch")}
                    aria-label={t("intakeTechnicianSearch")}
                    className="h-11 w-full border border-input bg-background pr-3 pl-10 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                  />
                </div>
                <div
                  id="technician"
                  role="radiogroup"
                  aria-label={t("intakeTechnician")}
                  className="mt-3 max-h-80 overflow-y-auto border border-border p-2"
                >
                  {filteredTechnicianOptions.length > 0 ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {filteredTechnicianOptions.map((technician) => {
                        const selected =
                          form.assignedTechnicianId === technician.id;
                        return (
                          <button
                            key={technician.id || "unassigned"}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() =>
                              updateForm("assignedTechnicianId", technician.id)
                            }
                            className={`flex min-h-16 items-center justify-between border px-4 py-3 text-left text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                              selected
                                ? "border-primary bg-primary/10 font-semibold"
                                : "border-border bg-background hover:border-primary/60 hover:bg-muted/50"
                            }`}
                          >
                            <span>
                              {technician.isSelf
                                ? `${t("intakeAssignToMyself")} (${technician.name})`
                                : technician.name}
                            </span>
                            {selected && (
                              <Check className="size-5 shrink-0 text-primary" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="p-4 text-sm text-muted-foreground">
                      {t("intakeTechnicianNoResults")}
                    </p>
                  )}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {t("intakeTechnicianQueue")}
                </p>
              </Field>
              <div className="space-y-2 border border-border p-4">
                <p className="font-semibold">
                  {termsAccepted
                    ? t("intakeTermsAccepted")
                    : t("intakeTermsNotAccepted")}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("intakeSignature")}:{" "}
                  {form.customerSignature
                    ? t("intakeSignatureCaptured")
                    : t("intakeSignatureNotCaptured")}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTermsDialogOpen(true)}
                >
                  {termsAccepted
                    ? t("intakeTermsReview")
                    : t("intakeTermsReadAndAccept")}
                </Button>
              </div>
            </div>
          )}

          {step === reviewStep && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold">{t("intakeReview")}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("intakeReviewDescription")}
                </p>
              </div>
              <div className="divide-y divide-border border border-border">
                <ReviewRow label={t("intakeDevice")}>
                  {selectedCategory?.name} / {selectedBrand?.name} /{" "}
                  {selectedModel?.name}
                  {form.deviceImeiOrSerial && (
                    <span className="block text-xs text-muted-foreground">
                      {t("intakeDeviceSerial")}: {form.deviceImeiOrSerial}
                    </span>
                  )}
                </ReviewRow>
                <ReviewRow label={t("intakeIssue")}>
                  <ul className="list-inside list-disc">
                    {selectedIssueOptions.map((option) => (
                      <li key={option.id}>{option.label}</li>
                    ))}
                  </ul>
                  {form.reportedIssue && (
                    <p className="mt-2 whitespace-pre-wrap">
                      <span className="font-semibold">
                        {t("intakeIssueDetails")}:{" "}
                      </span>
                      {form.reportedIssue}
                    </p>
                  )}
                </ReviewRow>
                <ReviewRow label={t("intakeCustomer")}>
                  {form.customerName}
                  <span className="block text-xs text-muted-foreground">
                    {form.customerPhone}
                  </span>
                </ReviewRow>
                <ReviewRow label={t("intakeTechnicianLabel")}>
                  {selectedTechnician?.name ?? t("intakeSummaryNoTechnician")}
                </ReviewRow>
                <ReviewRow label={t("intakeEstimate")}>
                  RM {form.estimatedPrice || "0.00"}
                </ReviewRow>
                <ReviewRow label={t("intakeSignature")}>
                  {form.customerSignature ? (
                    <span className="text-primary">
                      {t("intakeSignatureCaptured")}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      {t("intakeOptional")}
                    </span>
                  )}
                </ReviewRow>
              </div>
              {submitError && (
                <div
                  role="alert"
                  className="border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
                >
                  <p>
                    {t("intakeSubmitError")} {submitError}
                  </p>
                  {fieldErrors.length > 0 && (
                    <ul className="mt-2 list-inside list-disc">
                      {fieldErrors.map((error) => (
                        <li key={error}>{error}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {validationMessage && (
            <p
              role="alert"
              className="mt-5 border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {validationMessage}
            </p>
          )}
        </section>

        <aside className="space-y-3 border border-border bg-card p-5 xl:fixed xl:top-20 xl:right-6 xl:z-20 xl:w-80 xl:max-h-[calc(100vh-168px)] xl:overflow-y-auto xl:overscroll-contain">
          <h2 className="font-bold tracking-wide uppercase">
            {t("intakeReview")}
          </h2>
          <SummaryLine
            label={t("intakeDevice")}
            value={
              selectedModel
                ? `${selectedBrand?.name} ${selectedModel.name}`
                : (selectedCategory?.name ?? "—")
            }
          />
          <SummaryLine
            label={t("intakeIssue")}
            value={
              `${issueSummary.slice(0, 70)}${issueSummary.length > 70 ? "…" : ""}` ||
              "—"
            }
          />
          <SummaryLine
            label={t("intakeTechnicianLabel")}
            value={selectedTechnician?.name ?? t("intakeSummaryNoTechnician")}
          />
          <SummaryLine
            label={t("intakeCustomer")}
            value={form.customerName || "—"}
          />
          <div className="flex items-center justify-between border-t border-border pt-3 font-bold">
            <span>{t("intakeEstimate")}</span>
            <span>RM {form.estimatedPrice || "0.00"}</span>
          </div>
        </aside>
      </div>

      <dialog
        ref={termsDialogRef}
        aria-labelledby="intake-terms-dialog-title"
        aria-modal="true"
        onCancel={(event) => event.preventDefault()}
        className="intake-terms-dialog fixed inset-0 m-auto max-h-[95dvh] w-[min(56rem,calc(100vw-2rem))] max-w-none overflow-y-auto border border-border bg-background p-0 text-foreground shadow-2xl"
      >
        <div className="space-y-5 p-5 sm:p-7">
          <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 id="intake-terms-dialog-title" className="text-xl font-bold">
                {t("intakeTermsTitle")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("intakeTermsDescription")}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-pressed={termsLightTheme}
              onClick={() => setTermsLightTheme((current) => !current)}
            >
              {termsLightTheme
                ? t("intakeTermsUseAppTheme")
                : t("intakeTermsUseLightTheme")}
            </Button>
          </header>

          <div
            ref={termsContentRef}
            tabIndex={0}
            onScroll={(event) => {
              const content = event.currentTarget;
              if (
                content.scrollTop + content.clientHeight >=
                content.scrollHeight - 1
              ) {
                setTermsReadToEnd(true);
              }
            }}
            className={`max-h-[42dvh] overflow-y-auto whitespace-pre-wrap border p-5 text-base leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring/40 sm:text-lg ${
              termsLightTheme
                ? "border-zinc-300 bg-white text-zinc-950"
                : "border-border bg-muted/40 text-foreground"
            }`}
          >
            {settings?.tncContent || t("intakeTermsNotConfigured")}
          </div>
          {!termsReadToEnd && (
            <p className="text-sm text-muted-foreground">
              {t("intakeTermsScrollHint")}
            </p>
          )}

          <section className="space-y-2">
            <div>
              <h3 className="font-bold">{t("intakeSignature")}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("intakeSignatureHint")}
              </p>
            </div>
            <SignaturePad
              value={form.customerSignature}
              onChange={(signature) =>
                updateForm("customerSignature", signature)
              }
              clearLabel={t("intakeClearSignature")}
              ariaLabel={t("intakeSignature")}
            />
          </section>

          <label className="flex items-start gap-3 border border-border p-3 text-sm">
            <input
              type="checkbox"
              checked={termsConsentChecked}
              onChange={(event) => setTermsConsentChecked(event.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-primary"
            />
            <span>{t("intakeTermsAgree")}</span>
          </label>

          <footer className="flex justify-end">
            {termsAccepted ? (
              <Button type="button" onClick={() => setTermsDialogOpen(false)}>
                {t("intakeTermsDone")}
              </Button>
            ) : (
              <Button
                type="button"
                disabled={!termsReadToEnd || !termsConsentChecked}
                onClick={() => {
                  setTermsAccepted(true);
                  setTermsDialogOpen(false);
                  setValidationMessage(null);
                }}
              >
                {t("intakeTermsAcceptButton")}
              </Button>
            )}
          </footer>
        </div>
      </dialog>

      <footer className="fixed inset-x-0 bottom-0 z-30 flex flex-col-reverse gap-3 border-t border-border bg-background px-4 py-3 shadow-lg sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:left-[var(--counter-sidebar-width)] xl:pr-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => setStep((current) => Math.max(current - 1, 0))}
            disabled={step === 0 || isSubmitting}
          >
            <ArrowLeft aria-hidden="true" />
            {t("intakeBack")}
          </Button>
          <Link
            href="/repairs"
            className="inline-flex min-h-10 items-center justify-center gap-2 px-3 text-sm font-semibold text-destructive hover:bg-destructive/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t("intakeCancel")}
          </Link>
        </div>
        {step < reviewStep ? (
          <Button
            type="button"
            onClick={continueStep}
            disabled={hasBlockingError || isSubmitting}
          >
            {t("intakeContinue")}
            <ArrowRight aria-hidden="true" />
          </Button>
        ) : (
          <Button
            type="button"
            onClick={createTicket}
            disabled={hasBlockingError || isSubmitting}
          >
            {isSubmitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <ClipboardCheck aria-hidden="true" />
            )}
            {isSubmitting ? t("intakeSubmitting") : t("intakeCreateTicket")}
          </Button>
        )}
      </footer>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="text-base font-semibold">
        {label}
      </label>
      {children}
    </div>
  );
}

function ReviewRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1 p-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
      <div className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
        {label}
      </div>
      <div className="text-sm">{children}</div>
    </div>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1 border-b border-border pb-3">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p className="text-sm">{value}</p>
    </div>
  );
}

function IntakeReceipt({
  ticket,
  trackerUrl,
  settings,
  customerName,
  customerPhone,
  modelName,
  brandName,
  reportedIssue,
  selectedIssues,
  customerSignature,
  language,
  onStartAnother,
}: {
  ticket: RepairTicket;
  trackerUrl: string;
  settings: {
    shopName: string;
    receiptHeader: string | null;
    receiptFooter: string | null;
    phone: string | null;
    outletName: string;
    tncContent: string;
  } | null;
  customerName: string;
  customerPhone: string;
  modelName: string;
  brandName: string;
  reportedIssue: string;
  selectedIssues: string[];
  customerSignature: string | null;
  language: "en" | "ms";
  onStartAnother: () => void;
}) {
  const { t } = useLanguage();
  const createdAt =
    ticket.createdAt instanceof Date
      ? ticket.createdAt
      : new Date(ticket.createdAt);

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 border border-border border-l-[3px] border-l-primary bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center border border-primary/30 bg-primary/10 text-primary">
            <Check className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-black tracking-tight uppercase">
              {t("intakeTicketCreated")}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("intakeTicketNumber")}:{" "}
              <strong className="text-foreground">{ticket.ticketNo}</strong>
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            {t("intakePrintReceipt")}
          </Button>
          <Button type="button" variant="outline" onClick={onStartAnother}>
            {t("intakeStartAnother")}
          </Button>
        </div>
      </header>
      <p className="border border-border bg-muted p-4 text-sm">
        {t("intakeTrackerHint")}
      </p>
      <div className="mx-auto w-full max-w-sm border border-neutral-300 bg-white p-5 text-black">
        <ReceiptContents
          ticket={ticket}
          trackerUrl={trackerUrl}
          settings={settings}
          customerName={customerName}
          customerPhone={customerPhone}
          modelName={modelName}
          brandName={brandName}
          reportedIssue={reportedIssue}
          selectedIssues={selectedIssues}
          customerSignature={customerSignature}
          createdAt={createdAt}
          language={language}
          t={t}
        />
      </div>
    </div>
  );
}

function ReceiptContents({
  ticket,
  trackerUrl,
  settings,
  customerName,
  customerPhone,
  modelName,
  brandName,
  reportedIssue,
  selectedIssues,
  customerSignature,
  createdAt,
  language,
  t,
}: {
  ticket: RepairTicket;
  trackerUrl: string;
  settings: {
    shopName: string;
    receiptHeader: string | null;
    receiptFooter: string | null;
    phone: string | null;
    outletName: string;
    tncContent: string;
  } | null;
  customerName: string;
  customerPhone: string;
  modelName: string;
  brandName: string;
  reportedIssue: string;
  selectedIssues: string[];
  customerSignature: string | null;
  createdAt: Date;
  language: "en" | "ms";
  t: ReturnType<typeof useLanguage>["t"];
}) {
  return (
    <article
      id="intake-thermal-receipt"
      className="mx-auto w-full font-mono text-xs text-black"
    >
      <header className="space-y-1 text-center">
        <p className="font-bold">
          {settings?.receiptHeader || settings?.shopName || "BAIKI POS"}
        </p>
        {settings?.outletName && (
          <p>
            {t("intakeBranch")}: {settings.outletName}
          </p>
        )}
        {settings?.phone && <p>{settings.phone}</p>}
        <p className="border-y border-dashed border-black py-2 font-bold">
          {t("intakeTitle")}
        </p>
      </header>
      <div className="space-y-2 py-3">
        <ReceiptLine label={t("intakeTicketNumber")} value={ticket.ticketNo} />
        <ReceiptLine
          label={t("intakeCustomer")}
          value={`${customerName} / ${customerPhone}`}
        />
        <ReceiptLine
          label={t("intakeDevice")}
          value={`${brandName} ${modelName}`}
        />
        <ReceiptLine
          label={t("intakeIssue")}
          value={selectedIssues.join(", ")}
        />
        {reportedIssue && (
          <ReceiptLine label={t("trackerIssueDetails")} value={reportedIssue} />
        )}
        <ReceiptLine
          label={t("intakeEstimate")}
          value={`RM ${ticket.estimatedPrice}`}
        />
        {settings?.tncContent && (
          <ReceiptLine
            label={t("intakeTermsTitle")}
            value={`${settings.tncContent.slice(0, 180)}${settings.tncContent.length > 180 ? "…" : ""}`}
          />
        )}
        <ReceiptLine
          label={t("intakeSignature")}
          value={
            customerSignature
              ? t("intakeSignatureCaptured")
              : t("intakeSignatureNotCaptured")
          }
        />
        <ReceiptLine
          label={language === "ms" ? "Tarikh" : "Date"}
          value={createdAt.toLocaleString(
            language === "ms" ? "ms-MY" : "en-MY",
            {
              timeZone: "Asia/Kuala_Lumpur",
            },
          )}
        />
      </div>
      <div className="border-t border-dashed border-black pt-3 text-center">
        {trackerUrl ? (
          <QRCodeSVG
            value={trackerUrl}
            size={132}
            level="M"
            marginSize={1}
            className="mx-auto"
          />
        ) : (
          <div className="mx-auto h-[132px] w-[132px] border border-black" />
        )}
        <p className="mt-2 break-all text-[10px]">{trackerUrl}</p>
      </div>
      {settings?.receiptFooter && (
        <footer className="mt-3 border-t border-dashed border-black pt-3 text-center">
          {settings.receiptFooter}
        </footer>
      )}
    </article>
  );
}

function ReceiptLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <p className="font-bold uppercase">{label}</p>
      <p className="break-words whitespace-pre-wrap">{value}</p>
    </div>
  );
}
