import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { outlets, terminals, users, type Outlet } from "@/db/schema";
import { verifyStaffPin, type VerifiedStaff } from "./pin";

export const ACTIVE_OUTLET_COOKIE = "active_outlet_id";
export const ACTIVE_STAFF_COOKIE = "active_staff_id";
export const TERMINAL_COOKIE = "baiki_terminal";

const OUTLET_COOKIE_MAX_AGE = 60 * 60 * 24 * 90; // 90 days
const STAFF_COOKIE_MAX_AGE = 60 * 60 * 8; // 8-hour shift
const TERMINAL_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const baseCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

export async function getCounterCookieIds(): Promise<{
  outletId: string | undefined;
  staffId: string | undefined;
}> {
  const cookieStore = await cookies();
  return {
    outletId: cookieStore.get(ACTIVE_OUTLET_COOKIE)?.value,
    staffId: cookieStore.get(ACTIVE_STAFF_COOKIE)?.value,
  };
}

export async function setActiveOutletCookie(outletId: string): Promise<Outlet> {
  const outlet = await db.query.outlets.findFirst({
    where: and(eq(outlets.id, outletId), eq(outlets.status, "ACTIVE")),
  });

  if (!outlet) throw new Error("Selected outlet does not exist or is inactive");

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_OUTLET_COOKIE, outlet.id, {
    ...baseCookieOptions,
    maxAge: OUTLET_COOKIE_MAX_AGE,
  });

  return outlet;
}

export async function setActiveStaffCookie(
  staffId: string,
): Promise<VerifiedStaff> {
  const staff = await db.query.users.findFirst({
    where: and(eq(users.id, staffId), eq(users.status, "ACTIVE")),
    columns: {
      id: true,
      name: true,
      email: true,
      role: true,
      outletId: true,
      status: true,
    },
  });

  if (!staff) throw new Error("Selected staff does not exist or is inactive");

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_STAFF_COOKIE, staff.id, {
    ...baseCookieOptions,
    maxAge: STAFF_COOKIE_MAX_AGE,
  });

  return staff;
}

export async function switchStaffByPin(
  pin: string,
  terminalSessionId: string,
): Promise<{ staff: VerifiedStaff; outlet: Outlet }> {
  const staff = await verifyStaffPin(pin, terminalSessionId);
  const { outletId: existingOutletId } = await getCounterCookieIds();

  let targetOutletId = existingOutletId;

  if (!targetOutletId) {
    if (staff.outletId) targetOutletId = staff.outletId;
    else {
      const hq = await db.query.outlets.findFirst({
        where: and(eq(outlets.isHq, true), eq(outlets.status, "ACTIVE")),
      });
      if (!hq) throw new Error("No active outlet configured");
      targetOutletId = hq.id;
    }
  }

  const outlet = await setActiveOutletCookie(targetOutletId);
  await setActiveStaffCookie(staff.id);

  return { staff, outlet };
}

export async function clearActiveStaffCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_STAFF_COOKIE);
}

export async function clearAllCounterCookies(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_STAFF_COOKIE);
  cookieStore.delete(ACTIVE_OUTLET_COOKIE);
}

export function hashTerminalToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createTerminalToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashTerminalToken(token) };
}

export async function setTerminalCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(TERMINAL_COOKIE, token, {
    ...baseCookieOptions,
    maxAge: TERMINAL_COOKIE_MAX_AGE,
  });
}

export async function clearTerminalCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(TERMINAL_COOKIE);
}

export async function getActiveTerminal() {
  const cookieStore = await cookies();
  const token = cookieStore.get(TERMINAL_COOKIE)?.value;
  if (!token) return null;

  const terminal = await db.query.terminals.findFirst({
    where: and(
      eq(terminals.tokenHash, hashTerminalToken(token)),
      eq(terminals.status, "ACTIVE"),
    ),
    with: { outlet: true },
  });

  if (!terminal || terminal.outlet.status !== "ACTIVE") {
    cookieStore.delete(TERMINAL_COOKIE);
    return null;
  }

  const lastSeen = terminal.lastSeenAt?.getTime() ?? 0;
  if (Date.now() - lastSeen >= 5 * 60 * 1000) {
    await db
      .update(terminals)
      .set({ lastSeenAt: new Date() })
      .where(eq(terminals.id, terminal.id));
  }

  return terminal;
}
