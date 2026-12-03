import "server-only";

import { cookies } from "next/headers";

import { EASY_COOKIE, resolveEasyMode } from "@/lib/easy-mode";
import { getViewer } from "@/lib/server/viewer";

// For the root layout. The viewer read is cached per request, so the dashboard
// layout reading it too costs nothing. If it fails, the cookie alone decides.
export async function getEasyMode(): Promise<{ easy: boolean; canSave: boolean }> {
  const cookie = (await cookies()).get(EASY_COOKIE)?.value;
  try {
    const viewer = await getViewer();
    return { easy: resolveEasyMode(viewer, cookie), canSave: viewer.state === "player" };
  } catch (error) {
    console.error("Reading the viewer for easy mode failed:", error);
    return { easy: resolveEasyMode({ state: "signed_out" }, cookie), canSave: false };
  }
}
