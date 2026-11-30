import "server-only";

import { asc, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  outlets,
  shopSettings,
  type Outlet,
  type ShopSettings,
} from "@/db/schema";
import type {
  CreateOutletInput,
  UpdateOutletInput,
  UpdateShopSettingsInput,
} from "./schema";

export type DbExecutor =
  typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function getShopSettings(
  executor: DbExecutor = db,
): Promise<ShopSettings | null> {
  const [row] = await executor.select().from(shopSettings).limit(1);
  return row ?? null;
}

export async function updateShopSettings(
  input: UpdateShopSettingsInput,
  executor: DbExecutor = db,
): Promise<ShopSettings> {
  const existing = await getShopSettings(executor);

  const values = {
    shopName: input.shopName,
    registrationNo: input.registrationNo ?? null,
    phone: input.phone ?? null,
    email: input.email ?? null,
    receiptHeader: input.receiptHeader ?? null,
    receiptFooter: input.receiptFooter ?? null,
    tncContent: input.tncContent,
  };

  if (!existing) {
    const [created] = await executor
      .insert(shopSettings)
      .values(values)
      .returning();
    return created;
  }

  const [updated] = await executor
    .update(shopSettings)
    .set(values)
    .where(eq(shopSettings.id, existing.id))
    .returning();

  return updated;
}

export async function listOutlets(
  options?: { activeOnly?: boolean },
  executor: DbExecutor = db,
): Promise<Outlet[]> {
  if (options?.activeOnly)
    return executor
      .select()
      .from(outlets)
      .where(eq(outlets.status, "ACTIVE"))
      .orderBy(desc(outlets.isHq), asc(outlets.name));

  return executor
    .select()
    .from(outlets)
    .orderBy(desc(outlets.isHq), asc(outlets.name));
}

export async function getOutletById(
  id: string,
  executor: DbExecutor = db,
): Promise<Outlet | null> {
  const [row] = await executor
    .select()
    .from(outlets)
    .where(eq(outlets.id, id))
    .limit(1);
  return row ?? null;
}

export async function createOutlet(input: CreateOutletInput): Promise<Outlet> {
  return db.transaction(async (tx) => {
    if (input.isHq) await tx.update(outlets).set({ isHq: false });

    const [created] = await tx
      .insert(outlets)
      .values({
        name: input.name,
        address: input.address ?? null,
        phone: input.phone ?? null,
        receiptHeader: input.receiptHeader ?? null,
        receiptFooter: input.receiptFooter ?? null,
        isHq: input.isHq,
        status: input.isHq ? "ACTIVE" : input.status,
      })
      .returning();

    return created;
  });
}

export async function updateOutlet(input: UpdateOutletInput): Promise<Outlet> {
  return db.transaction(async (tx) => {
    const existing = await getOutletById(input.id, tx);

    if (!existing) throw new Error("Outlet not found");
    if (existing.isHq && !input.isHq)
      throw new Error("Assign another branch as HQ before removing HQ status");
    if (input.isHq && input.status === "INACTIVE")
      throw new Error("HQ outlet cannot be set to INACTIVE");

    if (input.isHq && !existing.isHq)
      await tx
        .update(outlets)
        .set({ isHq: false })
        .where(ne(outlets.id, input.id));

    const [updated] = await tx
      .update(outlets)
      .set({
        name: input.name,
        address: input.address ?? null,
        phone: input.phone ?? null,
        receiptHeader: input.receiptHeader ?? null,
        receiptFooter: input.receiptFooter ?? null,
        isHq: input.isHq,
        status: input.status,
      })
      .where(eq(outlets.id, input.id))
      .returning();

    return updated;
  });
}
