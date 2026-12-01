import { z } from "zod";
import { userRoleEnum, userStatusEnum, type User } from "@/db/schema/auth";

export const userRoleSchema = z.enum(userRoleEnum.enumValues);
export const userStatusSchema = z.enum(userStatusEnum.enumValues);

export type UserRole = User["role"];
export type UserStatus = User["status"];

export const pinSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "PIN must be exactly 4 digits");

export const createStaffSchema = z.object({
  name: z.string().trim().min(1, "Staff name is required").max(100),
  email: z.email("Valid email address is required").toLowerCase(),
  role: userRoleSchema,
  outletId: z.uuid("Invalid outlet ID").nullable().optional(),
  pin: pinSchema,
  status: userStatusSchema.default("ACTIVE"),
});

export const updateStaffSchema = z.object({
  id: z.string().min(1, "Staff ID is required"),
  name: z.string().trim().min(1, "Staff name is required").max(100),
  role: userRoleSchema,
  outletId: z.uuid("Invalid outlet ID").nullable().optional(),
  status: userStatusSchema,
});

export const resetStaffPinSchema = z.object({
  userId: z.string().min(1, "Staff ID is required"),
  newPin: pinSchema,
});

export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
export type ResetStaffPinInput = z.infer<typeof resetStaffPinSchema>;
