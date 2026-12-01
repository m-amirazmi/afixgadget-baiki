"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import type { Brand, Model } from "@/db/schema";
import { deleteObject } from "@/lib/storage";
import { requireCounterSession, requireRole } from "@/modules/auth/guards";
import {
  getTaxonomyTree,
  listBrandsByCategory,
  listCategories,
  listModelsByBrand,
  upsertBrand,
  upsertCategory,
  upsertModel,
} from "./dal";
import {
  upsertBrandSchema,
  upsertCategorySchema,
  upsertModelSchema,
  type CategoryWithScopes,
  type TaxonomyTreeNode,
  type TaxonomyScope,
} from "./schema";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export async function getTaxonomyTreeAction(
  scope?: TaxonomyScope,
): Promise<ActionResult<TaxonomyTreeNode[]>> {
  try {
    await requireCounterSession();
    const tree = await getTaxonomyTree(scope);
    return { ok: true, data: tree };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to load taxonomy tree",
    };
  }
}

export async function listCategoriesAction(options?: {
  scope?: TaxonomyScope;
  includeInactive?: boolean;
}): Promise<ActionResult<CategoryWithScopes[]>> {
  try {
    await requireCounterSession();
    const rows = await listCategories(options);
    return { ok: true, data: rows };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to load categories",
    };
  }
}

export async function listBrandsAction(
  categoryId: string,
  includeInactive = false,
): Promise<ActionResult<Brand[]>> {
  try {
    await requireCounterSession();
    const rows = await listBrandsByCategory(categoryId, { includeInactive });
    return { ok: true, data: rows };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to load brands",
    };
  }
}

export async function listModelsAction(
  brandId: string,
  includeInactive = false,
): Promise<ActionResult<Model[]>> {
  try {
    await requireCounterSession();
    const rows = await listModelsByBrand(brandId, { includeInactive });
    return { ok: true, data: rows };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to load models",
    };
  }
}

export async function saveCategoryAction(
  raw: unknown,
): Promise<ActionResult<CategoryWithScopes>> {
  try {
    await requireRole(["OWNER", "OUTLET_MANAGER"]);
    const parsed = upsertCategorySchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid category data",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const saved = await upsertCategory(parsed.data);
    revalidatePath("/intake");
    revalidatePath("/pos");
    revalidatePath("/stock");
    return { ok: true, data: saved };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to save category",
    };
  }
}

export async function saveBrandAction(
  raw: unknown,
): Promise<ActionResult<Brand>> {
  try {
    await requireRole(["OWNER", "OUTLET_MANAGER"]);
    const parsed = upsertBrandSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid brand data",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const { brand, replacedLogoKey } = await upsertBrand(parsed.data);
    if (replacedLogoKey) await deleteObject(replacedLogoKey).catch(() => null);

    revalidatePath("/intake");
    revalidatePath("/pos");
    revalidatePath("/stock");
    return { ok: true, data: brand };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to save brand",
    };
  }
}

export async function saveModelAction(
  raw: unknown,
): Promise<ActionResult<Model>> {
  try {
    await requireRole(["OWNER", "OUTLET_MANAGER"]);
    const parsed = upsertModelSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid model data",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const { model, replacedImageKey } = await upsertModel(parsed.data);
    if (replacedImageKey)
      await deleteObject(replacedImageKey).catch(() => null);

    revalidatePath("/intake");
    revalidatePath("/pos");
    revalidatePath("/stock");
    return { ok: true, data: model };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to save model",
    };
  }
}
