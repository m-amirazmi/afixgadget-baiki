import { z } from "zod";
import {
  attachmentStageEnum,
  repairStatusEnum,
  type RepairAttachment,
  type RepairTicket,
} from "@/db/schema/repair";
import { moneySchema } from "@/modules/inventory/schema";

export const repairStatusSchema = z.enum(repairStatusEnum.enumValues);
export const attachmentStageSchema = z.enum(attachmentStageEnum.enumValues);

export type RepairStatus = RepairTicket["status"];
export type AttachmentStage = RepairAttachment["stage"];

const optionalNullableString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (!v || v === "" ? null : v));

const repairObjectKeySchema = z
  .string()
  .trim()
  .refine(
    (val) => val.startsWith("repairs/"),
    "Attachment key must start with repairs/",
  );

export const upsertCustomerSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required").max(120),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number is required")
    .max(25)
    .transform((v) => v.replace(/[\s-]/g, "")),
  notes: optionalNullableString(500),
});

export const createRepairTicketSchema = z.object({
  customerName: z.string().trim().min(1, "Customer name is required").max(120),
  customerPhone: z
    .string()
    .trim()
    .min(7, "Customer phone is required")
    .max(25)
    .transform((v) => v.replace(/[\s-]/g, "")),
  customerNotes: optionalNullableString(500),
  modelId: z.uuid("Device model is required"),
  deviceImeiOrSerial: optionalNullableString(80),
  devicePasscode: optionalNullableString(60),
  reportedIssue: z
    .string()
    .trim()
    .min(1, "Reported issue is required")
    .max(1000),
  estimatedPrice: moneySchema.default("0.00"),
  assignedTechnicianId: z
    .union([z.string().min(1), z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (!v || v === "" ? null : v)),
  customerSignature: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (!v || v === "" ? null : v)),
  intakeAttachmentKeys: z.array(repairObjectKeySchema).default([]),
});

export const assignRepairTechnicianSchema = z.object({
  ticketId: z.uuid("Invalid repair ticket ID"),
  technicianId: z.string().min(1, "Technician ID is required"),
});

export const updateRepairStatusSchema = z.object({
  ticketId: z.uuid("Invalid repair ticket ID"),
  toStatus: repairStatusSchema,
  note: optionalNullableString(500),
  technicianNotes: optionalNullableString(2000),
});

export const addRepairTicketItemSchema = z.object({
  ticketId: z.uuid("Invalid repair ticket ID"),
  catalogItemId: z.uuid("Catalog item is required"),
  serializedUnitId: z
    .union([z.uuid(), z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (!v || v === "" ? null : v)),
  quantity: z.coerce
    .number()
    .int()
    .positive("Quantity must be at least 1")
    .default(1),
  unitPrice: moneySchema.optional(),
  description: optionalNullableString(200),
});

export const removeRepairTicketItemSchema = z.object({
  ticketId: z.uuid("Invalid repair ticket ID"),
  itemId: z.uuid("Invalid line item ID"),
});

export const addRepairAttachmentSchema = z.object({
  ticketId: z.uuid("Invalid repair ticket ID"),
  stage: attachmentStageSchema,
  objectKey: repairObjectKeySchema,
  caption: optionalNullableString(200),
});

export type UpsertCustomerInput = z.infer<typeof upsertCustomerSchema>;
export type CreateRepairTicketInput = z.infer<typeof createRepairTicketSchema>;
export type UpdateRepairStatusInput = z.infer<typeof updateRepairStatusSchema>;
export type AddRepairTicketItemInput = z.infer<
  typeof addRepairTicketItemSchema
>;
export type AddRepairAttachmentInput = z.infer<
  typeof addRepairAttachmentSchema
>;
