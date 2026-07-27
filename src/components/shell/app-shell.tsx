"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Search } from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { isActivePath, NAV_ITEMS, PRIMARY_NAV } from "@/lib/navigation";
import { ThemeToggle } from "@/components/theme-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CommandPalette, type RecipeIndexEntry } from "./command-palette";
import { signOut } from "@/server/actions/auth";

export function AppShell({
  user,
  recipeIndex,
  children,
}: {
  user: { name: string; email: string; avatarUrl: string | null };
  recipeIndex: RecipeIndexEntry[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [paletteOpen, setPaletteOpen] = React.useState(false);

  return (
    <div className="min-h-dvh">
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} recipes={recipeIndex} />

      {/* ---------------- Desktop sidebar ---------------- */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-border bg-surface px-3 py-4 lg:flex">
        <Link href="/today" className="mb-6 px-2.5 font-serif-display text-xl tracking-display">
          Mise
        </Link>

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="mb-4 flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-[13px] text-subtle-foreground transition-colors hover:border-border-strong"
        >
          <Search className="size-4" />
          <span>Search…</span>
          <kbd className="ml-auto rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ⌘K
          </kbd>
        </button>

        <nav className="flex flex-1 flex-col gap-0.5">
          {NAV_ITEMS.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {/* One shared layout element slides between items instead of
                    each item fading its own background — that's what makes the
                    highlight feel like a single physical object. */}
                {active && (
                  <motion.span
                    layoutId="sidebar-active"
                    className="absolute inset-0 -z-10 rounded-xl bg-accent"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
                <item.icon className="size-[17px]" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 border-t border-border pt-3">
          <UserMenu user={user} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{user.name}</p>
            <p className="truncate text-[11.5px] text-subtle-foreground">{user.email}</p>
          </div>
          <ThemeToggle />
        </div>
      </aside>

      {/* ---------------- Mobile top bar ---------------- */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border/70 px-4 glass lg:hidden">
        <Link href="/today" className="font-serif-display text-lg tracking-display">
          Mise
        </Link>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => setPaletteOpen(true)} aria-label="Search">
            <Search />
          </Button>
          <ThemeToggle />
          <UserMenu user={user} />
        </div>
      </header>

      {/* ---------------- Content ---------------- */}
      <div className="lg:pl-60">
        {/* pb-24 clears the mobile tab bar; safe-area inset handles the home indicator. */}
        <main className="mx-auto max-w-6xl px-4 pb-24 pt-5 sm:px-6 lg:pb-10">{children}</main>
      </div>

      {/* ---------------- Mobile tab bar ---------------- */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 glass lg:hidden">
        <div
          className="flex items-stretch justify-around"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          {PRIMARY_NAV.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-1 flex-col items-center gap-1 py-2.5 text-[10.5px] font-medium transition-colors",
                  active ? "text-primary" : "text-subtle-foreground",
                )}
                aria-current={active ? "page" : undefined}
              >
                <item.icon className={cn("size-[19px] transition-transform", active && "scale-110")} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function UserMenu({ user }: { user: { name: string; email: string; avatarUrl: string | null } }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="Account menu">
          <Avatar className="size-8">
            {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" />}
            <AvatarFallback>{initials(user.name)}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>{user.email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">Settings</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/coach">Targets &amp; coach</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={() => void signOut()}>
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
