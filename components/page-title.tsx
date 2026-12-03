"use client";

import { usePathname } from "next/navigation";

import { navItems, isActiveRoute } from "@/components/navigation";

// The name of the page you are on, for the phone header (the breadcrumbs need room).
export default function PageTitle() {
  const pathname = usePathname();
  const item = navItems.find((i) => isActiveRoute(pathname, i.href));
  const first = pathname.split("/")[1] ?? "";
  const label = item?.label ?? (first ? first.charAt(0).toUpperCase() + first.slice(1) : "Home");
  return <span className="min-w-0 truncate font-display text-xl md:hidden">{label}</span>;
}
