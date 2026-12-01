import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  brands,
  categories,
  categoryScopes,
  models,
  type Brand,
  type Category,
  type Model,
} from "@/db/schema";
import type {
  TaxonomyScope,
  UpsertBrandInput,
  UpsertCategoryInput,
  UpsertModelInput,
} from "./schema";

export type DbExecutor =
  typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export type CategoryWithScopes = Category & {
  scopes: TaxonomyScope[];
};

export type TaxonomyTreeNode = CategoryWithScopes & {
  brands: (Brand & {
    models: Model[];
  })[];
};

export async function listCategories(
  options?: {
    scope?: TaxonomyScope;
    includeInactive?: boolean;
  },
  executor: DbExecutor = db,
): Promise<CategoryWithScopes[]> {
  const categoryWhere = options?.includeInactive
    ? undefined
    : eq(categories.status, "ACTIVE");

  const categoryRows = await executor
    .select()
    .from(categories)
    .where(categoryWhere)
    .orderBy(asc(categories.sortOrder), asc(categories.name));

  if (categoryRows.length === 0) return [];

  const categoryIds = categoryRows.map((c) => c.id);
  const scopeRows = await executor
    .select()
    .from(categoryScopes)
    .where(inArray(categoryScopes.categoryId, categoryIds));

  const scopeMap = new Map<string, TaxonomyScope[]>();
  for (const row of scopeRows) {
    const existing = scopeMap.get(row.categoryId) ?? [];
    existing.push(row.scope);
    scopeMap.set(row.categoryId, existing);
  }

  const enriched: CategoryWithScopes[] = categoryRows.map((cat) => ({
    ...cat,
    scopes: scopeMap.get(cat.id) ?? [],
  }));

  if (options?.scope)
    return enriched.filter((cat) => cat.scopes.includes(options.scope!));

  return enriched;
}

export async function listBrandsByCategory(
  categoryId: string,
  options?: { includeInactive?: boolean },
  executor: DbExecutor = db,
): Promise<Brand[]> {
  const filters = [eq(brands.categoryId, categoryId)];
  if (!options?.includeInactive) filters.push(eq(brands.status, "ACTIVE"));

  return executor
    .select()
    .from(brands)
    .where(and(...filters))
    .orderBy(asc(brands.name));
}

export async function listModelsByBrand(
  brandId: string,
  options?: { includeInactive?: boolean },
  executor: DbExecutor = db,
): Promise<Model[]> {
  const filters = [eq(models.brandId, brandId)];
  if (!options?.includeInactive) filters.push(eq(models.status, "ACTIVE"));

  return executor
    .select()
    .from(models)
    .where(and(...filters))
    .orderBy(asc(models.name));
}

export async function getTaxonomyTree(
  scope?: TaxonomyScope,
  executor: DbExecutor = db,
): Promise<TaxonomyTreeNode[]> {
  const scopedCategories = await listCategories(
    { scope, includeInactive: false },
    executor,
  );
  if (scopedCategories.length === 0) return [];

  const categoryIds = scopedCategories.map((c) => c.id);
  const activeBrands = await executor
    .select()
    .from(brands)
    .where(
      and(inArray(brands.categoryId, categoryIds), eq(brands.status, "ACTIVE")),
    )
    .orderBy(asc(brands.name));

  const brandIds = activeBrands.map((b) => b.id);
  const activeModels =
    brandIds.length === 0
      ? []
      : await executor
          .select()
          .from(models)
          .where(
            and(inArray(models.brandId, brandIds), eq(models.status, "ACTIVE")),
          )
          .orderBy(asc(models.name));

  const modelsByBrand = new Map<string, Model[]>();
  for (const m of activeModels) {
    const list = modelsByBrand.get(m.brandId) ?? [];
    list.push(m);
    modelsByBrand.set(m.brandId, list);
  }

  const brandsByCategory = new Map<string, (Brand & { models: Model[] })[]>();
  for (const b of activeBrands) {
    const list = brandsByCategory.get(b.categoryId) ?? [];
    list.push({ ...b, models: modelsByBrand.get(b.id) ?? [] });
    brandsByCategory.set(b.categoryId, list);
  }

  return scopedCategories.map((cat) => ({
    ...cat,
    brands: brandsByCategory.get(cat.id) ?? [],
  }));
}

export async function upsertCategory(
  input: UpsertCategoryInput,
): Promise<CategoryWithScopes> {
  return db.transaction(async (tx) => {
    const uniqueScopes = Array.from(new Set(input.scopes));
    let category: Category;

    if (input.id) {
      const [updated] = await tx
        .update(categories)
        .set({
          name: input.name,
          slug: input.slug,
          icon: input.icon,
          sortOrder: input.sortOrder,
          status: input.status,
        })
        .where(eq(categories.id, input.id))
        .returning();

      if (!updated) throw new Error("Category not found");
      category = updated;

      await tx
        .delete(categoryScopes)
        .where(eq(categoryScopes.categoryId, category.id));
    } else {
      const [created] = await tx
        .insert(categories)
        .values({
          name: input.name,
          slug: input.slug,
          icon: input.icon,
          sortOrder: input.sortOrder,
          status: input.status,
        })
        .returning();
      category = created;
    }

    await tx.insert(categoryScopes).values(
      uniqueScopes.map((scope) => ({
        categoryId: category.id,
        scope,
      })),
    );

    return {
      ...category,
      scopes: uniqueScopes,
    };
  });
}

export async function upsertBrand(
  input: UpsertBrandInput,
  executor: DbExecutor = db,
): Promise<{ brand: Brand; replacedLogoKey: string | null }> {
  if (input.id) {
    const [existing] = await executor
      .select()
      .from(brands)
      .where(eq(brands.id, input.id))
      .limit(1);

    if (!existing) throw new Error("Brand not found");

    const nextLogoKey = input.logoKey ?? null;
    const replacedLogoKey =
      existing.logoKey && existing.logoKey !== nextLogoKey
        ? existing.logoKey
        : null;

    const [updated] = await executor
      .update(brands)
      .set({
        categoryId: input.categoryId,
        name: input.name,
        slug: input.slug,
        logoKey: nextLogoKey,
        status: input.status,
      })
      .where(eq(brands.id, input.id))
      .returning();

    return { brand: updated, replacedLogoKey };
  }

  const [created] = await executor
    .insert(brands)
    .values({
      categoryId: input.categoryId,
      name: input.name,
      slug: input.slug,
      logoKey: input.logoKey ?? null,
      status: input.status,
    })
    .returning();

  return { brand: created, replacedLogoKey: null };
}

export async function upsertModel(
  input: UpsertModelInput,
  executor: DbExecutor = db,
): Promise<{ model: Model; replacedImageKey: string | null }> {
  if (input.id) {
    const [existing] = await executor
      .select()
      .from(models)
      .where(eq(models.id, input.id))
      .limit(1);

    if (!existing) throw new Error("Model not found");

    const nextImageKey = input.imageKey ?? null;
    const replacedImageKey =
      existing.imageKey && existing.imageKey !== nextImageKey
        ? existing.imageKey
        : null;

    const [updated] = await executor
      .update(models)
      .set({
        brandId: input.brandId,
        name: input.name,
        slug: input.slug,
        imageKey: nextImageKey,
        status: input.status,
      })
      .where(eq(models.id, input.id))
      .returning();

    return { model: updated, replacedImageKey };
  }

  const [created] = await executor
    .insert(models)
    .values({
      brandId: input.brandId,
      name: input.name,
      slug: input.slug,
      imageKey: input.imageKey ?? null,
      status: input.status,
    })
    .returning();

  return { model: created, replacedImageKey: null };
}
