import { auth } from "@clerk/nextjs/server";

import { AdminOnly } from "@/components/auth/admin-only";
import { decideAccess } from "@/lib/access";
import { getViewer } from "@/lib/server/viewer";

// Renders the admin page for admins only, whatever the dashboard layout did.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  if (viewer.state === "signed_out") return (await auth()).redirectToSignIn();
  if (decideAccess(viewer, "admin_view").ok) return children;
  return <AdminOnly name={viewer.state === "player" ? viewer.user.name.trim() : null} />;
}
