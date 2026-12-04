import {
  BookCheck,
  ClipboardList,
  Package,
  Settings,
  Ticket,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

import type { TranslationKey } from "@/lib/i18n";

export type NavigationItem = {
  href: string;
  label: string;
  labelKey: TranslationKey;
  icon: LucideIcon;
};

export const navigationItems: NavigationItem[] = [
  {
    href: "/generate-token",
    label: "Generate Token",
    labelKey: "nav.generateToken",
    icon: Ticket,
  },
  { href: "/orders", label: "Orders", labelKey: "nav.orders", icon: ClipboardList },
  {
    href: "/products",
    label: "Products",
    labelKey: "nav.products",
    icon: Package,
  },
  {
    href: "/revenue",
    label: "Revenue",
    labelKey: "nav.revenue",
    icon: TrendingUp,
  },
  {
    href: "/closing",
    label: "Closing",
    labelKey: "nav.closing",
    icon: BookCheck,
  },
  {
    href: "/settings",
    label: "Settings",
    labelKey: "nav.settings",
    icon: Settings,
  },
];
