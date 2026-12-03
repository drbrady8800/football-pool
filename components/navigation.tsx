"use client";
import { useState } from 'react';
import { usePathname } from 'next/navigation';

import {
  Home,
  LineChart,
  Trophy,
  TrendingUpDown,
  Users,
  PieChart,
  Menu,
  Shield,
  ListOrdered,
  Network,
  ListChecks
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from '@/components/ui/sheet';
import SeasonLink from '@/components/season-link';
import { EasyModeToggle } from '@/components/easy-mode/easy-mode-toggle';
import { useViewer } from '@/components/auth/viewer-context';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

type NavItemInfo = {
  icon: React.ReactNode;
  label: string;
  href: string;
}

export const navItems: Array<NavItemInfo> = [
  {
    icon: <Home className="h-5 w-5" />,
    label: 'Home',
    href: '/'
  },
  {
    icon: <ListOrdered className="h-5 w-5" />,
    label: 'Leaderboard',
    href: '/leaderboard'
  },
  {
    icon: <Trophy className="h-5 w-5" />,
    label: 'Games',
    href: '/games'
  },
  {
    icon: <Network className="h-5 w-5" />,
    label: 'Bracket',
    href: '/bracket'
  },
  {
    icon: <ListChecks className="h-5 w-5" />,
    label: 'My picks',
    href: '/picks'
  },
  {
    icon: <LineChart className="h-5 w-5" />,
    label: 'Trends',
    href: '/trends'
  },
  {
    icon: <TrendingUpDown className="h-5 w-5" />,
    label: 'What if',
    href: '/predictions'
  },
  {
    icon: <Users className="h-5 w-5" />,
    label: 'Compare',
    href: '/compare'
  },
  {
    icon: <PieChart className="h-5 w-5" />,
    label: 'Picks analysis',
    href: '/analysis'
  }
];

const adminItem: NavItemInfo = {
  icon: <Shield className="h-5 w-5" />,
  label: 'Admin',
  href: '/admin'
};

// "/" matches only "/"; any other href matches itself and the pages under it.
export function isActiveRoute(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(href + '/');
}

function useNavItems(): Array<NavItemInfo> {
  const viewer = useViewer();
  return viewer?.isAdmin ? [...navItems, adminItem] : navItems;
}

interface NavItemProps {
  href: string;
  label: string;
  children: React.ReactNode;
}

export function NavItem({ href, label, children }: NavItemProps) {
  const pathname = usePathname();
  const active = isActiveRoute(pathname, href);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <SeasonLink
          href={href}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'flex size-11 items-center justify-center rounded-control text-muted-foreground transition-colors hover:text-foreground',
            {
              'border-l-4 border-goldenrod bg-ink text-primary-foreground hover:text-primary-foreground': active
            }
          )}
        >
          {children}
          <span className="sr-only">{label}</span>
        </SeasonLink>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

export function DesktopNav() {
  const items = useNavItems();
  return (
    <aside className="fixed inset-y-0 left-0 z-50 hidden w-14 flex-col border-r bg-background sm:flex">
      <nav aria-label="Main" className="flex flex-col items-center gap-2 px-1.5 sm:py-5">
        {items.map((item) => (
          <NavItem key={item.href} href={item.href} label={item.label}>
            {item.icon}
          </NavItem>
        ))}
      </nav>
    </aside>
  );
}

// Open state is tied to the page it was opened on, so any change of page (a link, the
// browser Back button) closes it without an effect. Tapping the current page closes it
// through SheetClose.
export function MobileNav({ signedOut = false }: { signedOut?: boolean }) {
  const pathname = usePathname();
  const items = useNavItems();
  const [openAt, setOpenAt] = useState<string | null>(null);
  // Forget a stale open state while rendering, so Back then Forward cannot reopen the menu
  if (openAt !== null && openAt !== pathname) setOpenAt(null);

  return (
    <Sheet open={openAt === pathname} onOpenChange={(o) => setOpenAt(o ? pathname : null)}>
      <SheetTrigger asChild>
        <Button size="compact" variant="outline" className="shrink-0 gap-2 sm:hidden">
          <Menu aria-hidden className="size-5" />
          Menu
        </Button>
      </SheetTrigger>
      <SheetContent side="left" aria-describedby={undefined} className="sm:max-w-xs">
        <SheetHeader>
          <SheetTitle>Big George&apos;s Football Pool</SheetTitle>
        </SheetHeader>
        <nav aria-label="Main" className="mt-4 grid gap-1">
          {items.map((item) => {
            const active = isActiveRoute(pathname, item.href);
            return (
              <SheetClose asChild key={item.href}>
                <SeasonLink
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex h-12 items-center gap-4 rounded-control px-3 font-display text-xl text-foreground',
                    active ? 'border-l-4 border-goldenrod bg-ink text-primary-foreground' : 'hover:bg-accent'
                  )}
                >
                  {item.icon}
                  {item.label}
                </SeasonLink>
              </SheetClose>
            );
          })}
        </nav>
        {signedOut && <EasyModeToggle label="Bigger text and buttons" className="mt-4 w-full" />}
      </SheetContent>
    </Sheet>
  );
}
