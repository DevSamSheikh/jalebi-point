import {
  ClipboardList,
  Package,
  Settings,
  Ticket,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

export type NavigationItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export const navigationItems: NavigationItem[] = [
  { href: "/generate-token", label: "Generate Token", icon: Ticket },
  { href: "/orders", label: "Orders", icon: ClipboardList },
  { href: "/products", label: "Products", icon: Package },
  { href: "/revenue", label: "Revenue", icon: TrendingUp },
  { href: "/settings", label: "Settings", icon: Settings },
];
