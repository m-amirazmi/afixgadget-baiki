"use client";

import { useCallback, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { UserRole, UserStatus } from "@/modules/users/schema";
import {
  createStaffAction,
  resetStaffPinAction,
  updateStaffAction,
} from "@/modules/users/actions";
import { ManagementPageHeader } from "@/modules/shared/components/management-page-header";
import { ManagementNavigationLink } from "@/modules/shared/components/management-navigation-link";

type StaffView = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  outletId: string | null;
  outletName: string | null;
  status: UserStatus;
  hasPin: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type OutletOption = { id: string; name: string };

const roles: UserRole[] = [
  "OWNER",
  "OUTLET_MANAGER",
  "TECHNICIAN",
  "FRONTDESK",
];

export function StaffManagement({
  staff,
  outlets,
  isOwner,
  initialError = null,
}: {
  staff?: StaffView;
  outlets: OutletOption[];
  isOwner: boolean;
  initialError?: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState(initialError);
  const [message, setMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [createdStaff, setCreatedStaff] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [createdPin, setCreatedPin] = useState<string | null>(null);

  const saveStaff = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError(null);
    setMessage(null);
    setIsSaving(true);
    const name = data.get("name");
    const role = data.get("role");
    const outletId = String(data.get("outletId") ?? "") || null;
    const status = data.get("status");

    try {
      const result = staff
        ? await updateStaffAction({
            id: staff.id,
            name,
            role,
            outletId,
            status,
          })
        : await createStaffAction({
            name,
            email: data.get("email"),
            role,
            outletId,
            pin: data.get("pin"),
            status,
          });
      if (!result.ok) {
        setError(result.error);
        return;
      }

      if (!staff) {
        setCreatedStaff({ id: result.data.id, name: String(name) });
        setCreatedPin(String(data.get("pin")));
      } else {
        setMessage("Staff account updated.");
        router.refresh();
      }
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to save staff account.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const outletOptions = (
    <select
      name="outletId"
      defaultValue={staff?.outletId ?? ""}
      disabled={!isOwner}
      className="h-10 w-full border border-input bg-background px-3 text-sm disabled:opacity-70"
    >
      <option value="">No outlet</option>
      {outlets.map((outlet) => (
        <option key={outlet.id} value={outlet.id}>
          {outlet.name}
        </option>
      ))}
    </select>
  );

  return (
    <div className="space-y-6">
      <ManagementPageHeader
        title={staff?.name ?? "Add staff"}
        description={
          staff
            ? "View account details and manage role, outlet, status, and PIN."
            : "Create a staff account and assign a counter PIN."
        }
        backHref="/manage/staffs"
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

      {createdStaff && createdPin && (
        <section
          role="status"
          className="space-y-3 border border-primary/30 bg-primary/5 p-5"
        >
          <h2 className="text-lg font-bold">Staff account created</h2>
          <p className="text-sm">
            Share this counter PIN with {createdStaff.name}. It will not be
            available to view again after leaving this page.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-mono text-2xl font-bold tracking-[0.3em]">
              {createdPin}
            </p>
            <CopyPinButton pin={createdPin} />
          </div>
          <ManagementNavigationLink
            href={`/manage/staffs/${createdStaff.id}`}
            className="inline-flex h-10 items-center border border-border bg-background px-4 text-sm font-bold hover:bg-muted"
          >
            View staff details
          </ManagementNavigationLink>
        </section>
      )}

      {isOwner && !createdStaff ? (
        <form
          onSubmit={saveStaff}
          className="grid gap-5 border border-border bg-card p-5 sm:grid-cols-2"
        >
          <label className="space-y-2 text-sm font-semibold">
            Name
            <Input
              name="name"
              required
              maxLength={100}
              defaultValue={staff?.name ?? ""}
              className="h-10 rounded-none"
            />
          </label>
          <label className="space-y-2 text-sm font-semibold">
            Email
            <Input
              name="email"
              type="email"
              required={!staff}
              readOnly={Boolean(staff)}
              defaultValue={staff?.email ?? ""}
              className="h-10 rounded-none"
            />
          </label>
          <label className="space-y-2 text-sm font-semibold">
            Role
            <select
              name="role"
              defaultValue={staff?.role ?? "FRONTDESK"}
              className="h-10 w-full border border-input bg-background px-3 text-sm"
            >
              {roles.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2 text-sm font-semibold">
            Outlet
            {outletOptions}
          </label>
          <label className="space-y-2 text-sm font-semibold">
            Status
            <select
              name="status"
              defaultValue={staff?.status ?? "ACTIVE"}
              className="h-10 w-full border border-input bg-background px-3 text-sm"
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </label>
          {!staff && (
            <RandomPinField name="pin" label="Four-digit PIN" />
          )}
          <Button
            type="submit"
            disabled={isSaving}
            className="w-fit rounded-none sm:col-span-2"
          >
            {isSaving ? "Saving..." : staff ? "Save staff" : "Create staff"}
          </Button>
        </form>
      ) : (
        <section className="grid gap-4 border border-border bg-card p-5 sm:grid-cols-2">
          <DetailValue label="Email" value={staff?.email} />
          <DetailValue label="Role" value={staff?.role} />
          <DetailValue label="Outlet" value={staff?.outletName ?? "No outlet"} />
          <DetailValue label="Status" value={staff?.status} />
          <DetailValue
            label="Counter PIN"
            value={staff?.hasPin ? "Configured" : "Not configured"}
          />
        </section>
      )}

      {isOwner && staff && (
        <StaffPinManager staffId={staff.id} staffName={staff.name} />
      )}
    </div>
  );
}

function RandomPinField({ name, label }: { name: string; label: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const setInputRef = useCallback((input: HTMLInputElement | null) => {
    inputRef.current = input;
    if (input && !input.value) input.value = generateFourDigitPin();
  }, []);

  return (
    <div className="space-y-2 text-sm font-semibold">
      <label htmlFor={name}>{label}</label>
      <div className="flex flex-wrap gap-2">
        <Input
          ref={setInputRef}
          id={name}
          name={name}
          defaultValue=""
          readOnly
          type="text"
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9]{4}"
          minLength={4}
          maxLength={4}
          required
          className="h-10 min-w-32 rounded-none sm:max-w-40"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            if (inputRef.current) {
              inputRef.current.value = generateFourDigitPin();
            }
          }}
          className="rounded-none"
        >
          Generate new PIN
        </Button>
      </div>
    </div>
  );
}

function StaffPinManager({
  staffId,
  staffName,
}: {
  staffId: string;
  staffName: string;
}) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const generateAndSetPin = async () => {
    setError(null);
    setMessage(null);
    setIsGenerating(true);
    const newPin = generateFourDigitPin();

    try {
      const result = await resetStaffPinAction({ userId: staffId, newPin });
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setPin(newPin);
      setMessage(`New PIN set for ${staffName}. Share it with the staff member.`);
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to generate a new staff PIN.",
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <section className="grid gap-5 border border-border bg-card p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="space-y-1">
        <h2 className="text-base font-bold">Counter PIN</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Generating a new PIN replaces the current one immediately.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block space-y-2 text-sm font-semibold sm:w-40">
          <span className="block">New four-digit PIN</span>
          <Input
            value={pin}
            readOnly
            placeholder="Not generated"
            type="text"
            inputMode="numeric"
            className="h-10 rounded-none sm:max-w-40"
          />
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isGenerating}
          onClick={generateAndSetPin}
          className="min-w-36 rounded-none"
        >
          {isGenerating ? "Generating..." : "Generate new PIN"}
        </Button>
        {pin && <CopyPinButton pin={pin} />}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-primary sm:col-span-2">
          {message}
        </p>
      )}
    </section>
  );
}

function CopyPinButton({ pin }: { pin: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const copyPin = async () => {
    setCopied(false);
    setError(null);
    if (!navigator.clipboard?.writeText) {
      setError("Clipboard access is unavailable. Select and copy the PIN manually.");
      return;
    }

    try {
      await navigator.clipboard.writeText(pin);
      setCopied(true);
    } catch {
      setError("Could not copy the PIN. Select and copy it manually.");
    }
  };

  return (
    <div className="space-y-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={copyPin}
        className="rounded-none"
      >
        {copied ? (
          <Check aria-hidden="true" />
        ) : (
          <Copy aria-hidden="true" />
        )}
        {copied ? "Copied" : "Copy PIN"}
      </Button>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function generateFourDigitPin() {
  const values = new Uint16Array(1);
  let value: number;
  do {
    globalThis.crypto.getRandomValues(values);
    value = values[0];
  } while (value >= 60000);

  return String(value % 10000).padStart(4, "0");
}

function DetailValue({ label, value }: { label: string; value?: string }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
        {label}
      </p>
      <p className="font-medium">{value ?? "—"}</p>
    </div>
  );
}
