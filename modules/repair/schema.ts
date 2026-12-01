import { z } from "zod";
import {
  attachmentStageEnum,
  repairStatusEnum,
  type RepairIssueOption,
  type RepairAttachment,
  type RepairTicket,
  type RepairStatusLog,
  type RepairTicketItem,
} from "@/db/schema/repair";
import { taxonomyStatusEnum } from "@/db/schema/taxonomy";
import { moneySchema } from "@/modules/inventory/schema";

export const repairStatusSchema = z.enum(repairStatusEnum.enumValues);
export const attachmentStageSchema = z.enum(attachmentStageEnum.enumValues);
export const repairIssueOptionStatusSchema = z.enum(
  taxonomyStatusEnum.enumValues,
);

export type RepairStatus = RepairTicket["status"];
export type AttachmentStage = RepairAttachment["stage"];
export type RepairIssueOptionStatus = RepairIssueOption["status"];

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export type RepairTicketSummaryDTO = RepairTicket & {
  customerName: string;
  customerPhone: string;
  brandName: string;
  modelName: string;
  outletName: string;
  assignedTechnicianName: string | null;
  billedTotal: string;
};

export type RepairWorkbenchTicketDTO = {
  id: string;
  ticketNo: string;
  status: RepairStatus;
  createdAt: Date;
  estimatedPrice: string;
  assignedTechnicianId: string | null;
  customerName: string;
  customerPhone: string;
  brandName: string;
  modelName: string;
  assignedTechnicianName: string | null;
  billedTotal: string;
};

export type RepairTicketDetailDTO = RepairTicketSummaryDTO & {
  categoryName: string;
  createdByName: string;
  selectedIssues: { id: string; label: string }[];
  items: (RepairTicketItem & {
    itemType: "RETAIL" | "PART" | "SERVICE";
    addedByName: string;
    serializedUnitImeiOrSerial: string | null;
  })[];
  attachments: RepairAttachment[];
  statusLogs: (RepairStatusLog & {
    changedByName: string;
  })[];
};

export type RepairTicketWorkbenchDetailDTO = {
  id: string;
  ticketNo: string;
  status: RepairStatus;
  createdAt: Date;
  assignedTechnicianId: string | null;
  assignedTechnicianName: string | null;
  customerName: string;
  customerPhone: string;
  categoryName: string;
  brandName: string;
  modelName: string;
  deviceImeiOrSerial: string | null;
  devicePasscode: string | null;
  reportedIssue: string | null;
  technicianNotes: string | null;
  estimatedPrice: string;
  billedTotal: string;
  selectedIssues: { id: string; label: string }[];
  items: {
    id: string;
    description: string;
    quantity: number;
    unitPrice: string;
    itemType: "RETAIL" | "PART" | "SERVICE";
    serializedUnitImeiOrSerial: string | null;
  }[];
  attachments: {
    id: string;
    stage: AttachmentStage;
    objectKey: string;
    caption: string | null;
    createdAt: Date;
  }[];
  attachmentUrls: Record<string, string>;
  statusLogs: {
    id: string;
    fromStatus: RepairStatus | null;
    toStatus: RepairStatus;
    note: string | null;
    createdAt: Date;
    changedByName: string;
  }[];
};

export type RepairWorkbenchCatalogItemDTO = {
  id: string;
  name: string;
  type: "PART" | "SERVICE";
  sellPrice: string;
  trackStock: boolean;
  trackSerial: boolean;
  quantity: number;
};

export type RepairWorkbenchSerializedUnitDTO = {
  id: string;
  imeiOrSerial: string;
  sellPrice: string | null;
};

export type PublicRepairTrackerDTO = {
  ticketNo: string;
  trackingToken: string;
  status: RepairStatus;
  outletName: string;
  outletPhone: string | null;
  customerName: string;
  brandName: string;
  modelName: string;
  deviceImeiOrSerial: string | null;
  reportedIssue: string | null;
  selectedIssues: string[];
  technicianNotes: string | null;
  estimatedPrice: string;
  billedTotal: string;
  tncSnapshot: string;
  customerSignature: string | null;
  signedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  items: {
    id: string;
    description: string;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
  }[];
  attachments: {
    id: string;
    stage: AttachmentStage;
    objectKey: string;
    caption: string | null;
    createdAt: Date;
  }[];
  statusLogs: {
    id: string;
    fromStatus: RepairStatus | null;
    toStatus: RepairStatus;
    note: string | null;
    createdAt: Date;
  }[];
};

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
    (val) =>
      val.startsWith("repairs/") &&
      !val.startsWith("/") &&
      !val.includes("..") &&
      !val.startsWith("http://") &&
      !val.startsWith("https://"),
    "Attachment key must be a safe relative path under repairs/",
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
  reportedIssue: optionalNullableString(1000),
  selectedIssueOptionIds: z
    .array(z.uuid())
    .min(1, "Select at least one issue")
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "Duplicate issue selections are not allowed",
    }),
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

export const saveRepairIssueOptionSchema = z.object({
  id: z.uuid().optional(),
  label: z.string().trim().min(1, "Issue label is required").max(100),
  sortOrder: z.coerce.number().int().min(0).default(0),
  status: repairIssueOptionStatusSchema.default("ACTIVE"),
});

export const updateRepairIssueOptionStatusSchema = z.object({
  id: z.uuid("Valid issue option is required"),
  status: repairIssueOptionStatusSchema,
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
export type SaveRepairIssueOptionInput = z.infer<
  typeof saveRepairIssueOptionSchema
>;
export type UpdateRepairIssueOptionStatusInput = z.infer<
  typeof updateRepairIssueOptionStatusSchema
>;
