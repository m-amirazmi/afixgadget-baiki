"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { db } from "@/db";
import { outlets, terminals, users, type Outlet } from "@/db/schema";
import { auth } from "@/lib/auth";
import {
  clearActiveStaffCookie,
  clearAllCounterCookies,
  clearTerminalCookie,
  createTerminalToken,
  getActiveTerminal,
  setActiveStaffCookie,
  setActiveOutletCookie,
  setTerminalCookie,
} from "./counter-session";
import {
  AuthGuardError,
  getOptionalCounterContext,
  requireCounterSession,
  requireRole,
  type StaffRole,
} from "./guards";
import {
  PinAuthError,
  verifyCounterUnlockPin,
  verifyManagerOverridePin,
  verifyStaffPin,
  type VerifiedStaff,
} from "./pin";

export type AuthActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string; retryAfterSeconds?: number };

function rethrowNextRedirect(error: unknown): void {
  if (
    error instanceof Error &&
    "digest" in error &&
    String(error.digest).startsWith("NEXT_REDIRECT")
  ) {
    throw error;
  }
}

export async function switchStaffPinAction(
  pin: string,
): Promise<AuthActionResult<{ staff: VerifiedStaff; outlet: Outlet }>> {
  try {
    const terminal = await getActiveTerminal();
    if (!terminal) {
      return {
        ok: false,
        error: "This device is not activated as a store terminal",
        code: "UNAUTHENTICATED_TERMINAL",
      };
    }
    const staff = await verifyStaffPin(pin, terminal.id);
    await setActiveStaffCookie(staff.id);
    const result = { staff, outlet: terminal.outlet };

    revalidatePath("/", "layout");
    return { ok: true, data: result };
  } catch (error) {
    if (error instanceof PinAuthError) {
      return {
        ok: false,
        error: error.message,
        code: error.code,
        retryAfterSeconds: error.retryAfterSeconds,
      };
    }
    if (error instanceof AuthGuardError) {
      return { ok: false, error: error.message, code: error.code };
    }
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Failed to switch staff PIN",
    };
  }
}

export async function selectActiveOutletAction(
  outletId: string,
): Promise<AuthActionResult<Outlet>> {
  try {
    const state = await getOptionalCounterContext();
    if (!state.appSession) {
      return {
        ok: false,
        error: "Terminal login required",
        code: "UNAUTHENTICATED_TERMINAL",
      };
    }

    if (state.appSession.mode === "TERMINAL") {
      return {
        ok: false,
        error: "Bound terminal branches cannot be switched",
        code: "FORBIDDEN",
      };
    }

    const actingRole: StaffRole = state.appSession.user.role;
    if (actingRole !== "OWNER") {
      return {
        ok: false,
        error: "Only owners can switch remote branch context",
        code: "FORBIDDEN",
      };
    }

    const outlet = await setActiveOutletCookie(outletId);
    revalidatePath("/", "layout");
    return { ok: true, data: outlet };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to select outlet",
    };
  }
}

export async function verifyCounterUnlockPinAction(
  pin: string,
): Promise<AuthActionResult> {
  try {
    const ctx = await requireCounterSession();
    const rateLimitKey = `${ctx.outlet.id}:${ctx.staff.id}`;
    await verifyCounterUnlockPin(pin, ctx.staff.id, rateLimitKey);
    return { ok: true, data: undefined };
  } catch (error) {
    if (error instanceof PinAuthError) {
      return {
        ok: false,
        error: error.message,
        code: error.code,
        retryAfterSeconds: error.retryAfterSeconds,
      };
    }
    if (error instanceof AuthGuardError) {
      return { ok: false, error: error.message, code: error.code };
    }
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to verify counter unlock PIN",
    };
  }
}

export async function clearCounterCookiesAction(): Promise<AuthActionResult> {
  try {
    await clearAllCounterCookies();
    revalidatePath("/", "layout");
    return { ok: true, data: undefined };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to clear counter session",
    };
  }
}

export async function endTerminalSessionAction(): Promise<AuthActionResult> {
  try {
    const ctx = await requireRole(["OWNER", "OUTLET_MANAGER"]);
    if (ctx.mode !== "TERMINAL") {
      return {
        ok: false,
        error: "This action is only available on an activated store terminal",
        code: "FORBIDDEN",
      };
    }

    await clearTerminalCookie();
    await clearAllCounterCookies();
    revalidatePath("/", "layout");
    return { ok: true, data: undefined };
  } catch (error) {
    if (error instanceof AuthGuardError) {
      return { ok: false, error: error.message, code: error.code };
    }
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Failed to end terminal session",
    };
  }
}

export async function switchCounterUserAction(): Promise<AuthActionResult> {
  try {
    await requireCounterSession();
    await clearActiveStaffCookie();
    revalidatePath("/", "layout");
    return { ok: true, data: undefined };
  } catch (error) {
    if (error instanceof AuthGuardError) {
      return { ok: false, error: error.message, code: error.code };
    }
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Failed to switch counter user",
    };
  }
}

export async function verifyManagerPinAction(
  pin: string,
): Promise<AuthActionResult<VerifiedStaff>> {
  try {
    const ctx = await requireCounterSession();
    const rateLimitKey = `${ctx.outlet.id}:${ctx.staff.id}`;
    const manager = await verifyManagerOverridePin(pin, rateLimitKey);

    return { ok: true, data: manager };
  } catch (error) {
    if (error instanceof PinAuthError) {
      return {
        ok: false,
        error: error.message,
        code: error.code,
        retryAfterSeconds: error.retryAfterSeconds,
      };
    }
    if (error instanceof AuthGuardError) {
      return { ok: false, error: error.message, code: error.code };
    }
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Manager PIN verification failed",
    };
  }
}

export async function initEmailLoginTerminalAction(
  preferredOutletId?: string,
): Promise<AuthActionResult<{ role: StaffRole; outletId: string }>> {
  try {
    const state = await getOptionalCounterContext();
    if (!state.terminalSession || !state.terminalUser) {
      return {
        ok: false,
        error: "Terminal authentication failed.",
        code: "UNAUTHENTICATED_TERMINAL",
      };
    }

    const role = state.terminalUser.role;
    if (role !== "OWNER" && role !== "OUTLET_MANAGER") {
      return {
        ok: false,
        error: "Only Owner or Outlet Manager can sign in with email.",
        code: "FORBIDDEN",
      };
    }

    const targetOutletId =
      role === "OUTLET_MANAGER"
        ? state.terminalUser.outletId
        : (preferredOutletId ??
          state.outlet?.id ??
          state.terminalUser.outletId);

    if (!targetOutletId) {
      return {
        ok: false,
        error: "Please select a branch outlet for this session.",
        code: "OUTLET_REQUIRED",
      };
    }

    const outlet = await setActiveOutletCookie(targetOutletId);
    revalidatePath("/", "layout");
    return { ok: true, data: { role, outletId: outlet.id } };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to initialize branch session",
    };
  }
}

export async function loginWithPinAction(
  pin: string,
): Promise<AuthActionResult<{ staff: VerifiedStaff; outlet: Outlet }>> {
  return switchStaffPinAction(pin);
}

export async function loginRemoteManagementAction(input: {
  email: string;
  password: string;
  bindTerminal: boolean;
  terminalName?: string;
  outletId?: string;
}): Promise<AuthActionResult> {
  try {
    const signedIn = await auth.api.signInEmail({
      body: {
        email: input.email.trim(),
        password: input.password,
      },
    });

    const signedInUserId =
      "user" in signedIn && signedIn.user ? signedIn.user.id : null;
    const user = signedInUserId
      ? await db.query.users.findFirst({
          where: and(
            eq(users.id, signedInUserId),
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
        })
      : await db.query.users.findFirst({
          where: and(
            eq(users.email, input.email.trim().toLowerCase()),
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
        });

    if (!user || (user.role !== "OWNER" && user.role !== "OUTLET_MANAGER")) {
      try {
        await auth.api.signOut({ headers: await headers() });
      } catch {}
      return {
        ok: false,
        error:
          "Staff accounts must sign in using a 4-digit PIN on an activated store terminal.",
        code: "FORBIDDEN",
      };
    }

    if (input.bindTerminal) {
      const targetOutletId =
        user.role === "OUTLET_MANAGER" ? user.outletId : input.outletId;
      if (!targetOutletId) {
        return {
          ok: false,
          error: "A valid branch is required to bind this terminal.",
          code: "OUTLET_REQUIRED",
        };
      }

      const outlet = await db.query.outlets.findFirst({
        where: and(
          eq(outlets.id, targetOutletId),
          eq(outlets.status, "ACTIVE"),
        ),
      });
      if (!outlet) {
        return {
          ok: false,
          error: "Selected branch is invalid or inactive.",
          code: "OUTLET_NOT_SELECTED",
        };
      }

      const { token, tokenHash } = createTerminalToken();
      await db.insert(terminals).values({
        outletId: outlet.id,
        name: input.terminalName?.trim() || "Counter Terminal",
        tokenHash,
        status: "ACTIVE",
        activatedById: user.id,
        lastSeenAt: new Date(),
      });
      await setTerminalCookie(token);
      await setActiveStaffCookie(user.id);
      revalidatePath("/", "layout");
      redirect("/pos");
    }

    if (user.role === "OUTLET_MANAGER") {
      if (!user.outletId) {
        return {
          ok: false,
          error: "Outlet manager account has no assigned branch.",
          code: "OUTLET_NOT_SELECTED",
        };
      }
      const outlet = await db.query.outlets.findFirst({
        where: and(
          eq(outlets.id, user.outletId),
          eq(outlets.status, "ACTIVE"),
        ),
      });
      if (!outlet) {
        return {
          ok: false,
          error: "Assigned branch is invalid or inactive.",
          code: "OUTLET_NOT_SELECTED",
        };
      }
      await setActiveOutletCookie(outlet.id);
    } else {
      let outlet: Outlet | undefined;
      if (input.outletId) {
        outlet = await db.query.outlets.findFirst({
          where: and(
            eq(outlets.id, input.outletId),
            eq(outlets.status, "ACTIVE"),
          ),
        });
      }
      outlet ??= await db.query.outlets.findFirst({
        where: and(eq(outlets.isHq, true), eq(outlets.status, "ACTIVE")),
      });
      outlet ??= await db.query.outlets.findFirst({
        where: eq(outlets.status, "ACTIVE"),
      });
      if (!outlet) {
        return {
          ok: false,
          error: "No active branch is available.",
          code: "OUTLET_NOT_SELECTED",
        };
      }
      await setActiveOutletCookie(outlet.id);
    }

    revalidatePath("/", "layout");
    redirect("/pos");
  } catch (error) {
    rethrowNextRedirect(error);
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Email sign-in failed.",
      code: "UNAUTHENTICATED_TERMINAL",
    };
  }
}

export async function lockCounterAction(): Promise<AuthActionResult> {
  try {
    await clearActiveStaffCookie();
    revalidatePath("/", "layout");
    redirect("/login");
  } catch (error) {
    rethrowNextRedirect(error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to lock counter",
    };
  }
}

export async function logoutRemoteAction(): Promise<AuthActionResult> {
  try {
    await auth.api.signOut({ headers: await headers() });
  } catch {}
  await clearActiveStaffCookie();
  const cookieStore = await cookies();
  cookieStore.delete("active_outlet_id");
  revalidatePath("/", "layout");
  redirect("/login");
}

export async function revokeTerminalAction(
  terminalId: string,
): Promise<AuthActionResult> {
  try {
    await requireRole(["OWNER"]);
    await db
      .update(terminals)
      .set({ status: "REVOKED" })
      .where(eq(terminals.id, terminalId));
    revalidatePath("/manage/terminals");
    revalidatePath("/", "layout");
    return { ok: true, data: undefined };
  } catch (error) {
    if (error instanceof AuthGuardError) {
      return { ok: false, error: error.message, code: error.code };
    }
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Failed to revoke terminal",
    };
  }
}

export async function bindCurrentBrowserTerminalAction(input: {
  terminalName: string;
  outletId: string;
}): Promise<AuthActionResult<{ terminalId: string }>> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) {
      return { ok: false, error: "Remote login required", code: "UNAUTHENTICATED_TERMINAL" };
    }
    const user = await db.query.users.findFirst({
      where: and(
        eq(users.id, session.user.id),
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
    });
    if (!user || user.role !== "OWNER") {
      return { ok: false, error: "Only owners can bind counter terminals", code: "FORBIDDEN" };
    }
    const outlet = await db.query.outlets.findFirst({
      where: and(
        eq(outlets.id, input.outletId),
        eq(outlets.status, "ACTIVE"),
      ),
    });
    if (!outlet) {
      return { ok: false, error: "Selected branch is invalid or inactive", code: "OUTLET_NOT_SELECTED" };
    }
    const { token, tokenHash } = createTerminalToken();
    const [terminal] = await db
      .insert(terminals)
      .values({
        outletId: outlet.id,
        name: input.terminalName.trim() || "Counter Terminal",
        tokenHash,
        status: "ACTIVE",
        activatedById: user.id,
        lastSeenAt: new Date(),
      })
      .returning({ id: terminals.id });
    await setTerminalCookie(token);
    await setActiveStaffCookie(user.id);
    revalidatePath("/", "layout");
    return { ok: true, data: { terminalId: terminal.id } };
  } catch (error) {
    rethrowNextRedirect(error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to bind terminal",
    };
  }
}

export async function listTerminalsAction() {
  try {
    await requireRole(["OWNER"]);
    const rows = await db.query.terminals.findMany({
      with: { outlet: true, activatedBy: true },
      orderBy: (terminal, { desc }) => [desc(terminal.createdAt)],
    });
    return { ok: true as const, data: rows };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error ? error.message : "Failed to list terminals",
    };
  }
}
