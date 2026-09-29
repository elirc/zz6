/**
 * What this file does: Reads and updates the active demo session profile cookie.
 * What calls it: `SessionSwitcher` in the app shell and any manual API callers.
 * What it calls: Session resolution, Zod validation, and Next.js cookies.
 * Junior pitfall: Switching profiles without validating that the requested profile can actually resolve to a valid tenant-aware session.
 */

import { cookies } from "next/headers";

import { DEFAULT_PROFILE_ID, DEMO_SESSION_COOKIE, resolveSessionContext } from "@/lib/auth/session";
import { handleRouteError, jsonOk, parseJson } from "@/lib/http/api";
import { switchSessionSchema } from "@/lib/validation/session-schemas";
import { getSessionPayload } from "@/services/session-service";

export async function GET() {
  try {
    return jsonOk(await getSessionPayload());
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const input = switchSessionSchema.parse(await parseJson(request));
    resolveSessionContext(input.profileId);

    const cookieStore = await cookies();
    cookieStore.set(DEMO_SESSION_COOKIE, input.profileId, {
      httpOnly: false,
      sameSite: "lax",
      path: "/",
    });

    return jsonOk(await getSessionPayload());
  } catch (error) {
    const cookieStore = await cookies();
    cookieStore.set(DEMO_SESSION_COOKIE, DEFAULT_PROFILE_ID, {
      httpOnly: false,
      sameSite: "lax",
      path: "/",
    });
    return handleRouteError(error);
  }
}
