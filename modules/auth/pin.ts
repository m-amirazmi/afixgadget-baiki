import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { users, type User } from "@/db/schema";
import { hashStaffPin, validatePinFormat } from "./pin-hash";

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000;

interface AttemptRecord {
  failures: number;
  lockedUntil: number | null;
}

const globalForRateLimit = globalThis as unknown as {
  pinAttemps: Map<string, AttemptRecord> | undefined;
};

const attemptStore =
  globalForRateLimit.pinAttemps ?? new Map<string, AttemptRecord>();

if (process.env.NODE_ENV !== "production")
  globalForRateLimit.pinAttemps = attemptStore;

export class PinAuthError extends Error {
  constructor(
    message: string,
    public readonly code: "INVALID_FORMAT" | "RATE_LIMITED" | "INVALID_PIN",
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "PinAuthError";
  }
}

function assertNotRateLimited(bucketKey: string): void {
  const record = attemptStore.get(bucketKey);
  if (!record?.lockedUntil) return;

  const remainingMs = record.lockedUntil - Date.now();
  if (remainingMs > 0) {
    throw new PinAuthError(
      `Too many failed PIN attemtps. Try again in ${Math.ceil(remainingMs / 1000)}s`,
      "RATE_LIMITED",
      Math.ceil(remainingMs / 1000),
    );
  }
  attemptStore.delete(bucketKey);
}

function recordFailedAttempt(bucketKey: string): never {
  const existing = attemptStore.get(bucketKey) ?? {
    failures: 0,
    lockedUntil: null,
  };
  const failures = existing.failures + 1;

  if (failures >= MAX_ATTEMPTS) {
    attemptStore.set(bucketKey, {
      failures,
      lockedUntil: Date.now() + LOCKOUT_MS,
    });
    throw new PinAuthError(
      "Too many failed PIN attempts. Terminal locked for 60 seconds.",
      "RATE_LIMITED",
      60,
    );
  }

  attemptStore.set(bucketKey, { failures, lockedUntil: null });
  const remaining = MAX_ATTEMPTS - failures;
  throw new PinAuthError(
    `Invalid PIN (${remaining} attempt${remaining === 1 ? "" : "s"} remaining).`,
    "INVALID_PIN",
  );
}

export type VerifiedStaff = Pick<
  User,
  "id" | "name" | "email" | "role" | "outletId" | "status"
>;

export async function verifyStaffPin(
  pin: string,
  rateLimitKey: string,
): Promise<VerifiedStaff> {
  const bucket = `staff:${rateLimitKey}`;
  assertNotRateLimited(bucket);

  if (!validatePinFormat(pin)) recordFailedAttempt(bucket);

  const staff = await db.query.users.findFirst({
    where: and(
      eq(users.pinHash, hashStaffPin(pin)),
      eq(users.status, "ACTIVE"),
    ),
    columns: {
      id: true,
      name: true,
      email: true,
      role: true,
      outletId: true,
      status: true,
    },
  });

  if (!staff) recordFailedAttempt(bucket);

  attemptStore.delete(bucket);
  return staff;
}

export async function verifyCounterUnlockPin(
  pin: string,
  staffId: string,
  rateLimitKey: string,
): Promise<void> {
  const bucket = `unlock:${rateLimitKey}`;
  assertNotRateLimited(bucket);

  if (!validatePinFormat(pin)) recordFailedAttempt(bucket);

  const staff = await db.query.users.findFirst({
    where: and(
      eq(users.id, staffId),
      eq(users.pinHash, hashStaffPin(pin)),
      eq(users.status, "ACTIVE"),
    ),
    columns: { id: true },
  });

  if (!staff) recordFailedAttempt(bucket);
  attemptStore.delete(bucket);
}

export async function verifyManagerOverridePin(
  pin: string,
  rateLimitKey: string,
): Promise<VerifiedStaff> {
  const bucket = `override:${rateLimitKey}`;
  assertNotRateLimited(bucket);

  if (!validatePinFormat(pin)) recordFailedAttempt(bucket);

  const manager = await db.query.users.findFirst({
    where: and(
      eq(users.pinHash, hashStaffPin(pin)),
      eq(users.status, "ACTIVE"),
      inArray(users.role, ["OWNER", "OUTLET_MANAGER"]),
    ),
    columns: {
      id: true,
      name: true,
      email: true,
      role: true,
      outletId: true,
      status: true,
    },
  });

  if (!manager) recordFailedAttempt(bucket);
  attemptStore.delete(bucket);
  return manager;
}
