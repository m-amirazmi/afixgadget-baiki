import { createHmac } from "node:crypto";

export function validatePinFormat(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function hashStaffPin(pin: string): string {
  if (!validatePinFormat(pin)) throw new Error("PIN must be exactly 4 digits");

  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is missing from env vars");

  return createHmac("sha256", secret).update(`pin:${pin}`).digest("hex");
}
