"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import type { Outlet, ShopSettings } from "@/db/schema";
import { requireCounterSession, requireRole } from "@/modules/auth/guards";
import {
  createOutlet,
  getShopSettings,
  listOutlets,
  updateOutlet,
  updateShopSettings,
} from "./dal";
import {
  createOutletSchema,
  updateOutletSchema,
  updateShopSettingsSchema,
} from "./schema";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export async function getShopSettingsAction(): Promise<
  ActionResult<ShopSettings | null>
> {
  try {
    await requireCounterSession();
    const settings = await getShopSettings();
    return { ok: true, data: settings };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to load shop settings",
    };
  }
}

export async function updateShopSettingsAction(
  raw: unknown,
): Promise<ActionResult<ShopSettings>> {
  try {
    await requireRole(["OWNER"]);
    const parsed = updateShopSettingsSchema.safeParse(raw);
    if (!parsed.success)
      return {
        ok: false,
        error: "Invalid shop settings input",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };

    const updated = await updateShopSettings(parsed.data);
    revalidatePath("/manage/shop");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to update shop settings",
    };
  }
}

export async function listOutletsAction(
  activeOnly = false,
): Promise<ActionResult<Outlet[]>> {
  try {
    await requireRole(["OWNER"]);
    const data = await listOutlets({ activeOnly });
    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to load outlets",
    };
  }
}

export async function createOutletAction(
  raw: unknown,
): Promise<ActionResult<Outlet>> {
  try {
    await requireRole(["OWNER"]);
    const parsed = createOutletSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid outlet details",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const created = await createOutlet(parsed.data);
    revalidatePath("/manage/outlets");
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to create outlet",
    };
  }
}

export async function updateOutletAction(
  raw: unknown,
): Promise<ActionResult<Outlet>> {
  try {
    await requireRole(["OWNER"]);
    const parsed = updateOutletSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid outlet details",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const updated = await updateOutlet(parsed.data);
    revalidatePath("/manage/outlets");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to update outlet",
    };
  }
}
