"server-only";

import { and, eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { db } from "@/db";
import { outlets, users, type Outlet, type User } from "@/db/schema";
import { auth } from "@/lib/auth";
import {
  ACTIVE_OUTLET_COOKIE,
  ACTIVE_STAFF_COOKIE,
  getActiveTerminal,
  getCounterCookieIds,
} from "./counter-session";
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

export type AppSession =
  | {
      mode: "TERMINAL";
      user: VerifiedStaff;
      outletId: string;
      outletName: string;
      terminalId: string;
      terminalName: string;
      canSwitchOutlet: false;
    }
  | {
      mode: "REMOTE";
      user: VerifiedStaff;
      outletId: string;
      outletName: string;
      canSwitchOutlet: boolean;
    };

export type CounterContext = AppSession & {
  outlet: Outlet;
  staff: VerifiedStaff;
  terminalSession: AuthSessionResult | null;
  terminalUser: VerifiedStaff | null;
};

export interface OptionalCounterState {
  terminalSession: AuthSessionResult | null;
  terminalUser: VerifiedStaff | null;
  outlet: Outlet | null;
  staff: VerifiedStaff | null;
  appSession: AppSession | null;
}

async function findActiveUser(userId: string): Promise<VerifiedStaff | null> {
  const user = await db.query.users.findFirst({
    where: and(eq(users.id, userId), eq(users.status, "ACTIVE")),
    columns: {
      id: true,
      name: true,
      email: true,
      role: true,
      outletId: true,
      status: true,
    },
  });
  return user ?? null;
}

async function resolveRemoteSession(): Promise<{
  session: AuthSessionResult;
  appSession: AppSession;
  outlet: Outlet;
  user: VerifiedStaff;
} | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const user = await findActiveUser(session.user.id);
  if (!user || (user.role !== "OWNER" && user.role !== "OUTLET_MANAGER")) {
    return null;
  }

  let outlet: Outlet | undefined;
  if (user.role === "OUTLET_MANAGER") {
    if (!user.outletId) {
      throw new AuthGuardError(
        "Outlet manager account has no assigned branch",
        "OUTLET_NOT_SELECTED",
      );
    }
    outlet = await db.query.outlets.findFirst({
      where: and(eq(outlets.id, user.outletId), eq(outlets.status, "ACTIVE")),
    });
  } else {
    const cookieStore = await cookies();
    const activeOutletId = cookieStore.get(ACTIVE_OUTLET_COOKIE)?.value;
    if (activeOutletId) {
      outlet = await db.query.outlets.findFirst({
        where: and(
          eq(outlets.id, activeOutletId),
          eq(outlets.status, "ACTIVE"),
        ),
      });
    }
    if (!outlet) {
      outlet = await db.query.outlets.findFirst({
        where: and(eq(outlets.isHq, true), eq(outlets.status, "ACTIVE")),
      });
    }
    if (!outlet) {
      outlet = await db.query.outlets.findFirst({
        where: eq(outlets.status, "ACTIVE"),
      });
    }
  }

  if (!outlet) {
    throw new AuthGuardError(
      "No active branch is available",
      "OUTLET_NOT_SELECTED",
    );
  }

  return {
    session,
    outlet,
    user,
    appSession: {
      mode: "REMOTE",
      user,
      outletId: outlet.id,
      outletName: outlet.name,
      canSwitchOutlet: user.role === "OWNER",
    },
  };
}

export async function getOptionalCounterContext(): Promise<OptionalCounterState> {
  const terminal = await getActiveTerminal();
  if (terminal) {
    const { staffId } = await getCounterCookieIds();
    if (!staffId) {
      return {
        terminalSession: null,
        terminalUser: null,
        outlet: terminal.outlet,
        staff: null,
        appSession: null,
      };
    }
    const staff = await findActiveUser(staffId);
    if (!staff) {
      return {
        terminalSession: null,
        terminalUser: null,
        outlet: terminal.outlet,
        staff: null,
        appSession: null,
      };
    }
    const appSession: AppSession = {
      mode: "TERMINAL",
      user: staff,
      outletId: terminal.outletId,
      outletName: terminal.outlet.name,
      terminalId: terminal.id,
      terminalName: terminal.name,
      canSwitchOutlet: false,
    };
    return {
      terminalSession: null,
      terminalUser: staff,
      outlet: terminal.outlet,
      staff,
      appSession,
    };
  }

  const remote = await resolveRemoteSession();
  if (!remote) {
    return {
      terminalSession: null,
      terminalUser: null,
      outlet: null,
      staff: null,
      appSession: null,
    };
  }

  return {
    terminalSession: remote.session,
    terminalUser: remote.user,
    outlet: remote.outlet,
    staff: remote.user,
    appSession: remote.appSession,
  };
}

export async function requireCounterSession(): Promise<CounterContext> {
  const state = await getOptionalCounterContext();
  if (!state.appSession || !state.outlet || !state.staff) {
    throw new AuthGuardError(
      "Active terminal PIN or remote management login required",
      "UNAUTHENTICATED_TERMINAL",
    );
  }

  return {
    ...state.appSession,
    outlet: state.outlet,
    staff: state.staff,
    terminalSession: state.terminalSession,
    terminalUser: state.terminalUser,
  };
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
