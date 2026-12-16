import "server-only";

import type { NextRequest } from "next/server";

import { decideAccess, type PoolUser, type Viewer } from "@/lib/access";

// The access checks themselves, kept apart from Clerk and the database so they
// can be tested with a stubbed viewer. Routes import them from viewer.ts.

export class AccessError extends Error {
  status: 401 | 403;
  code: string;

  constructor(status: 401 | 403, code: string, message: string) {
    super(message);
    this.name = "AccessError";
    this.status = status;
    this.code = code;
  }
}

export type Handler<C, V> = (request: NextRequest, context: C, viewer: V) => Promise<Response>;
export type RouteHandler<C> = (request: NextRequest, context: C) => Promise<Response>;

const unavailable = () =>
  Response.json({ error: "Couldn't check your sign-in. Try again.", code: "auth_unavailable" }, { status: 503 });

function gate(viewer: Viewer, needs: "player" | "admin" | "admin_view"): PoolUser {
  const decision = decideAccess(viewer, needs);
  if (!decision.ok) throw new AccessError(decision.status, decision.code, decision.error);
  return decision.user;
}

function sessionOf(viewer: Viewer): { clerkUserId: string } {
  if (viewer.state === "unlinked") return { clerkUserId: viewer.clerkUserId };
  if (viewer.state === "player" && viewer.user.clerkUserId) return { clerkUserId: viewer.user.clerkUserId };
  throw new AccessError(401, "signed_out", "Sign in to continue");
}

export function createGuards(loadViewer: () => Promise<Viewer>) {
  const requireUser = async () => gate(await loadViewer(), "player");
  const requireAdmin = async () => gate(await loadViewer(), "admin");
  const requireAdminView = async () => gate(await loadViewer(), "admin_view");
  const requireSession = async () => sessionOf(await loadViewer());

  // The check runs in its own try so only its failures become 401/403/503;
  // the handler runs outside it, before any input is parsed by the handler.
  function guarded<V>(check: () => Promise<V>) {
    return <C>(handler: Handler<C, V>): RouteHandler<C> =>
      async (request, context) => {
        let viewer: V;
        try {
          viewer = await check();
        } catch (error) {
          if (error instanceof AccessError) {
            return Response.json({ error: error.message, code: error.code }, { status: error.status });
          }
          console.error("Access check failed:", error);
          return unavailable();
        }
        return handler(request, context, viewer);
      };
  }

  return {
    requireUser,
    requireAdmin,
    requireAdminView,
    // No check: marks a handler as public on purpose, so the route table test sees it.
    withPublic: <C>(handler: RouteHandler<C>): RouteHandler<C> => handler,
    withSession: guarded(requireSession),
    withUser: guarded(requireUser),
    withAdmin: guarded(requireAdmin),
    // Read-only admin pages: the admin, or someone in VIEWER_EMAILS ("Uncle Paul mode"). Never for writes.
    withAdminView: guarded(requireAdminView)
  };
}
