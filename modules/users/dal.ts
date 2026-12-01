import "server-only";

import { and, asc, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { outlets, users } from "@/db/schema";
import type { UserRole, UserStatus } from "./schema";

export type DbExecutor =
  typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export type StaffMemberDTO = {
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

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "23505"
  );
}

export async function listStaff(
  options?: {
    outletId?: string;
    role?: UserRole;
    activeOnly?: boolean;
  },
  executor: DbExecutor = db,
): Promise<StaffMemberDTO[]> {
  const filters = [];
  if (options?.outletId) filters.push(eq(users.outletId, options.outletId));
  if (options?.role) filters.push(eq(users.role, options.role));
  if (options?.activeOnly) filters.push(eq(users.status, "ACTIVE"));

  const rows = await executor
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      outletId: users.outletId,
      outletName: outlets.name,
      status: users.status,
      pinHash: users.pinHash,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .leftJoin(outlets, eq(users.outletId, outlets.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(asc(users.name));

  return rows.map(({ pinHash, ...rest }) => ({
    ...rest,
    hasPin: Boolean(pinHash),
  }));
}

export async function listTechniciansByOutlet(
  outletId: string,
  executor: DbExecutor = db,
): Promise<Pick<StaffMemberDTO, "id" | "name" | "role" | "outletId">[]> {
  return executor
    .select({
      id: users.id,
      name: users.name,
      role: users.role,
      outletId: users.outletId,
    })
    .from(users)
    .where(
      and(
        eq(users.outletId, outletId),
        eq(users.role, "TECHNICIAN"),
        eq(users.status, "ACTIVE"),
      ),
    )
    .orderBy(asc(users.name));
}

export async function createStaffWithPin(
  input: {
    name: string;
    email: string;
    role: UserRole;
    outletId: string | null;
    pinHash: string;
    status: UserStatus;
  },
  executor: DbExecutor = db,
): Promise<StaffMemberDTO> {
  try {
    const [created] = await executor
      .insert(users)
      .values({
        id: crypto.randomUUID(),
        name: input.name,
        email: input.email,
        emailVerified: true,
        role: input.role,
        outletId: input.outletId,
        pinHash: input.pinHash,
        status: input.status,
      })
      .returning();

    let outletName: string | null = null;
    if (created.outletId) {
      const [outlet] = await executor
        .select({ name: outlets.name })
        .from(outlets)
        .where(eq(outlets.id, created.outletId))
        .limit(1);
      outletName = outlet?.name ?? null;
    }

    return {
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role,
      outletId: created.outletId,
      outletName,
      status: created.status,
      hasPin: Boolean(created.pinHash),
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    };
  } catch (err) {
    if (isUniqueViolation(err))
      throw new Error(
        "Email or 4-digit PIN is already assigned to another staff member",
      );
    throw err;
  }
}

export async function updateStaff(input: {
  id: string;
  name: string;
  role: UserRole;
  outletId: string | null;
  status: UserStatus;
}): Promise<StaffMemberDTO> {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(users)
      .where(eq(users.id, input.id))
      .limit(1);

    if (!existing) throw new Error("Staff account not found");

    const wasActiveOwner =
      existing.role === "OWNER" && existing.status === "ACTIVE";
    const remainsActiveOwner =
      input.role === "OWNER" && input.status === "ACTIVE";

    if (wasActiveOwner && !remainsActiveOwner) {
      const [{ activeOwners }] = await tx
        .select({ activeOwners: count() })
        .from(users)
        .where(and(eq(users.role, "OWNER"), eq(users.status, "ACTIVE")));

      if (activeOwners <= 1) {
        throw new Error("Cannot deactivate or demote the last active OWNER");
      }
    }

    const [updated] = await tx
      .update(users)
      .set({
        name: input.name,
        role: input.role,
        outletId: input.outletId,
        status: input.status,
      })
      .where(eq(users.id, input.id))
      .returning();

    let outletName: string | null = null;
    if (updated.outletId) {
      const [outlet] = await tx
        .select({ name: outlets.name })
        .from(outlets)
        .where(eq(outlets.id, updated.outletId))
        .limit(1);
      outletName = outlet?.name ?? null;
    }

    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      outletId: updated.outletId,
      outletName,
      status: updated.status,
      hasPin: Boolean(updated.pinHash),
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  });
}

export async function updateStaffPinHash(
  userId: string,
  pinHash: string,
  executor: DbExecutor = db,
): Promise<void> {
  try {
    const [updated] = await executor
      .update(users)
      .set({ pinHash })
      .where(eq(users.id, userId))
      .returning({ id: users.id });

    if (!updated) throw new Error("Staff account not found");
  } catch (err) {
    if (isUniqueViolation(err))
      throw new Error(
        "That 4-digit PIN is already used by another staff member",
      );
    throw err;
  }
}
