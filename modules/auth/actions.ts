"use server";

import { revalidatePath } from "next/cache";
import type { Outlet } from "@/db/schema";
import {
  clearActiveStaffCookie,
  clearAllCounterCookies,
  setActiveOutletCookie,
  switchStaffByPin,
} from "./counter-session";
import {
  AuthGuardError,
  getOptionalCounterContext,
  requireCounterSession,
  requireTerminalSession,
  type StaffRole,
} from "./guards";
import {
  PinAuthError,
  verifyCounterUnlockPin,
  verifyManagerOverridePin,
  type VerifiedStaff,
} from "./pin";

export type AuthActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string; retryAfterSeconds?: number };

export async function switchStaffPinAction(
  pin: string,
): Promise<AuthActionResult<{ staff: VerifiedStaff; outlet: Outlet }>> {
  try {
    const { session } = await requireTerminalSession();
    const result = await switchStaffByPin(pin, session.session.id);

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
    if (!state.terminalSession || !state.terminalUser) {
      return {
        ok: false,
        error: "Terminal login required",
        code: "UNAUTHENTICATED_TERMINAL",
      };
    }

    const actingRole: StaffRole = state.staff?.role ?? state.terminalUser.role;
    if (actingRole !== "OWNER" && actingRole !== "OUTLET_MANAGER") {
      return {
        ok: false,
        error: "Only owners or outlet managers can switch terminal branches",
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
    const rateLimitKey = `${ctx.outlet.id}:${ctx.terminalSession.session.id}:${ctx.staff.id}`;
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
    const rateLimitKey = `${ctx.outlet.id}:${ctx.terminalSession.session.id}`;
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
