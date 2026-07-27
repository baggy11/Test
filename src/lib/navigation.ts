import {
  CalendarRange,
  ChefHat,
  LayoutGrid,
  LineChart,
  Refrigerator,
  ShoppingBasket,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Single-key shortcut, pressed after `g`. */
  shortcut: string;
  /** Shown in the mobile tab bar. Five is the most a thumb row can carry. */
  primary?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/today", label: "Today", icon: LayoutGrid, shortcut: "t", primary: true },
  { href: "/recipes", label: "Recipes", icon: ChefHat, shortcut: "r", primary: true },
  { href: "/planner", label: "Planner", icon: CalendarRange, shortcut: "p", primary: true },
  { href: "/groceries", label: "Groceries", icon: ShoppingBasket, shortcut: "g", primary: true },
  { href: "/progress", label: "Progress", icon: LineChart, shortcut: "b", primary: true },
  { href: "/pantry", label: "Pantry", icon: Refrigerator, shortcut: "y" },
  { href: "/coach", label: "Coach", icon: Sparkles, shortcut: "c" },
];

export const PRIMARY_NAV = NAV_ITEMS.filter((item) => item.primary);

/** Matches nested routes (/recipes/souvlaki-bowls highlights Recipes). */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
