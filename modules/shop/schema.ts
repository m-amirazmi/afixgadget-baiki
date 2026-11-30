import { z } from "zod";
import { outletStatusEnum, type Outlet } from "@/db/schema/shop";

export const outletStatusSchema = z.enum(outletStatusEnum.enumValues);
export type OutletStatus = Outlet["status"];

export const updateShopSettingsSchema = z.object({
  shopName: z.string().trim().min(1, "Shop name is required").max(120),
  registrationNo: z.string().trim().max(60).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  email: z
    .union([z.email("Invalid email address"), z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : (v ?? null))),
  receiptHeader: z.string().trim().max(500).nullable().optional(),
  receiptFooter: z.string().trim().max(500).nullable().optional(),
  tncContent: z.string().trim().min(1, "Terms & Conditions cannot be empty"),
});

export const createOutletSchema = z.object({
  name: z.string().trim().min(1, "Outlet name is required").max(100),
  address: z.string().trim().max(300).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  receiptHeader: z.string().trim().max(500).nullable().optional(),
  receiptFooter: z.string().trim().max(500).nullable().optional(),
  isHq: z.boolean().default(false),
  status: outletStatusSchema.default("ACTIVE"),
});

export const updateOutletSchema = createOutletSchema.extend({
  id: z.uuid("Invalid outlet ID"),
});

export type UpdateShopSettingsInput = z.infer<typeof updateShopSettingsSchema>;
export type CreateOutletInput = z.infer<typeof createOutletSchema>;
export type UpdateOutletInput = z.infer<typeof updateOutletSchema>;
