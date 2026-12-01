import { z } from "zod";
import {
  categoryScopeEnum,
  taxonomyStatusEnum,
  type Brand,
  type Category,
  type CategoryScope as CategoryScopeRow,
  type Model,
} from "@/db/schema/taxonomy";

export const taxonomyStatusSchema = z.enum(taxonomyStatusEnum.enumValues);
export const categoryScopeSchema = z.enum(categoryScopeEnum.enumValues);

export type TaxonomyStatus = Category["status"];
export type TaxonomyScope = CategoryScopeRow["scope"];
export type CategoryWithScopes = Category & {
  scopes: TaxonomyScope[];
};
export type TaxonomyTreeNode = CategoryWithScopes & {
  brands: (Brand & {
    models: Model[];
  })[];
};

const slugSchema = z
  .string()
  .trim()
  .min(1, "Slug is required")
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase kebab-case");

export const upsertCategorySchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Category name is required").max(80),
  slug: slugSchema,
  icon: z.string().trim().min(1, "Icon identifier is required").max(60),
  sortOrder: z.coerce.number().int().default(0),
  status: taxonomyStatusSchema.default("ACTIVE"),
  scopes: z
    .array(categoryScopeSchema)
    .min(1, "Select at least one scope (REPAIR or POS)"),
});

export const upsertBrandSchema = z.object({
  id: z.uuid().optional(),
  categoryId: z.uuid("Valid category ID is required"),
  name: z.string().trim().min(1, "Brand name is required").max(80),
  slug: slugSchema,
  logoKey: z
    .string()
    .trim()
    .refine(
      (val) => val.startsWith("taxonomy/brands/"),
      "Brand logo key must start with taxonomy/brands/",
    )
    .nullable()
    .optional(),
  status: taxonomyStatusSchema.default("ACTIVE"),
});

export const upsertModelSchema = z.object({
  id: z.uuid().optional(),
  brandId: z.uuid("Valid brand ID is required"),
  name: z.string().trim().min(1, "Model name is required").max(100),
  slug: slugSchema,
  imageKey: z
    .string()
    .trim()
    .refine(
      (val) => val.startsWith("taxonomy/models/"),
      "Model image key must start with taxonomy/models/",
    )
    .nullable()
    .optional(),
  status: taxonomyStatusSchema.default("ACTIVE"),
});

export type UpsertCategoryInput = z.infer<typeof upsertCategorySchema>;
export type UpsertBrandInput = z.infer<typeof upsertBrandSchema>;
export type UpsertModelInput = z.infer<typeof upsertModelSchema>;
