import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { outlets, users, type Outlet, type User } from "@/db/schema";
import { auth } from "@/lib/auth";
import { getCounterCookieIds } from "./counter-session";
import type { VerifiedStaff } from "./pin";

export type StaffRole = User["role"];

export type AuthSessionResult = NonNullable<
  Awaited<ReturnType<typeof auth.api.getSession>>
>;

export class AuthGuardError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "UNAUTHENTICATED_TERMINAL"
      | "OUTLET_NOT_SELECTED"
      | "STAFF_LOCKED"
      | "FORBIDDEN",
  ) {
    super(message);
    this.name = "AuthGuardError";
  }
}

export interface TerminalContext {
  session: AuthSessionResult;
  user: VerifiedStaff;
}

export async function requireTerminalSession(): Promise<TerminalContext> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    throw new AuthGuardError(
      "Terminal login required",
      "UNAUTHENTICATED_TERMINAL",
    );
  }

  const user = await db.query.users.findFirst({
    where: and(eq(users.id, session.user.id), eq(users.status, "ACTIVE")),
    columns: {
      id: true,
      name: true,
      email: true,
      role: true,
      outletId: true,
      status: true,
    },
  });

  if (!user) {
    throw new AuthGuardError(
      "Terminal user account is inactive or missing",
      "UNAUTHENTICATED_TERMINAL",
    );
  }

  return { session, user };
}

export interface CounterContext {
  terminalSession: AuthSessionResult;
  terminalUser: VerifiedStaff;
  outlet: Outlet;
  staff: VerifiedStaff;
}

export interface OptionalCounterState {
  terminalSession: AuthSessionResult | null;
  terminalUser: VerifiedStaff | null;
  outlet: Outlet | null;
  staff: VerifiedStaff | null;
}

export async function getOptionalCounterContext(): Promise<OptionalCounterState> {
  const terminalSession = await auth.api.getSession({
    headers: await headers(),
  });

  if (!terminalSession) {
    return {
      terminalSession: null,
      terminalUser: null,
      outlet: null,
      staff: null,
    };
  }

  const { outletId, staffId } = await getCounterCookieIds();

  const [terminalUser, outlet, staff] = await Promise.all([
    db.query.users.findFirst({
      where: and(
        eq(users.id, terminalSession.user.id),
        eq(users.status, "ACTIVE"),
      ),
      columns: {
        id: true,
        name: true,
        email: true,
        role: true,
        outletId: true,
        status: true,
      },
    }),
    outletId
      ? db.query.outlets.findFirst({
          where: and(eq(outlets.id, outletId), eq(outlets.status, "ACTIVE")),
        })
      : Promise.resolve(undefined),
    staffId
      ? db.query.users.findFirst({
          where: and(eq(users.id, staffId), eq(users.status, "ACTIVE")),
          columns: {
            id: true,
            name: true,
            email: true,
            role: true,
            outletId: true,
            status: true,
          },
        })
      : Promise.resolve(undefined),
  ]);

  if (!terminalUser) {
    return {
      terminalSession: null,
      terminalUser: null,
      outlet: null,
      staff: null,
    };
  }

  return {
    terminalSession,
    terminalUser,
    outlet: outlet ?? null,
    staff: staff ?? null,
  };
}

export async function requireCounterSession(): Promise<CounterContext> {
  const { session: terminalSession, user: terminalUser } =
    await requireTerminalSession();
  const { outletId, staffId } = await getCounterCookieIds();

  if (!outletId) {
    throw new AuthGuardError(
      "No active branch selected for this terminal",
      "OUTLET_NOT_SELECTED",
    );
  }

  if (!staffId) {
    throw new AuthGuardError(
      "Counter is locked. Enter your 4-digit PIN.",
      "STAFF_LOCKED",
    );
  }

  const [outlet, staff] = await Promise.all([
    db.query.outlets.findFirst({
      where: and(eq(outlets.id, outletId), eq(outlets.status, "ACTIVE")),
    }),
    db.query.users.findFirst({
      where: and(eq(users.id, staffId), eq(users.status, "ACTIVE")),
      columns: {
        id: true,
        name: true,
        email: true,
        role: true,
        outletId: true,
        status: true,
      },
    }),
  ]);

  if (!outlet) {
    throw new AuthGuardError(
      "Active branch is invalid or inactive",
      "OUTLET_NOT_SELECTED",
    );
  }

  if (!staff) {
    throw new AuthGuardError(
      "Active staff session is invalid or inactive",
      "STAFF_LOCKED",
    );
  }

  return { terminalSession, terminalUser, outlet, staff };
}

export async function requireRole(
  allowedRoles: readonly StaffRole[],
): Promise<CounterContext> {
  const ctx = await requireCounterSession();

  if (!allowedRoles.includes(ctx.staff.role)) {
    throw new AuthGuardError(
      `Role "${ctx.staff.role}" is not permitted to perform this action`,
      "FORBIDDEN",
    );
  }

  return ctx;
}
