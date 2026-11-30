"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardPlus,
  Lock,
  Menu,
  Package,
  Settings,
  ShoppingCart,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  lockCounterAction,
  selectActiveOutletAction,
} from "@/modules/auth/actions";
import type { StaffRole } from "@/modules/auth/guards";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: StaffRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "POS Checkout",
    href: "/pos",
    icon: ShoppingCart,
    roles: ["OWNER", "OUTLET_MANAGER", "FRONTDESK", "TECHNICIAN"],
  },
  {
    label: "Terima Baiki",
    href: "/intake",
    icon: ClipboardPlus,
    roles: ["OWNER", "OUTLET_MANAGER", "FRONTDESK", "TECHNICIAN"],
  },
  {
    label: "Workbench Baiki",
    href: "/repairs",
    icon: Wrench,
    roles: ["OWNER", "OUTLET_MANAGER", "TECHNICIAN", "FRONTDESK"],
  },
  {
    label: "Stok & Katalog",
    href: "/stock",
    icon: Package,
    roles: ["OWNER", "OUTLET_MANAGER", "TECHNICIAN", "FRONTDESK"],
  },
  {
    label: "Staf & PIN",
    href: "/users",
    icon: Users,
    roles: ["OWNER", "OUTLET_MANAGER"],
  },
  {
    label: "Tetapan Kedai",
    href: "/settings",
    icon: Settings,
    roles: ["OWNER"],
  },
];

const ROLE_LABELS: Record<StaffRole, string> = {
  OWNER: "OWNER",
  OUTLET_MANAGER: "MANAGER",
  TECHNICIAN: "TECHNICIAN",
  FRONTDESK: "FRONTDESK",
};

interface CounterShellProps {
  shopName: string;
  staff: {
    id: string;
    name: string;
    role: StaffRole;
  };
  currentOutlet: {
    id: string;
    name: string;
    isHq: boolean;
  };
  outlets: Array<{
    id: string;
    name: string;
    isHq: boolean;
  }>;
  children: React.ReactNode;
}

export function CounterShell({
  shopName,
  staff,
  currentOutlet,
  outlets,
  children,
}: CounterShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [isLocking, setIsLocking] = React.useState(false);
  const [isSwitchingOutlet, setIsSwitchingOutlet] = React.useState(false);

  const visibleNavItems = React.useMemo(
    () => NAV_ITEMS.filter((item) => item.roles.includes(staff.role)),
    [staff.role],
  );

  // Global HID Barcode Scanner Listener (dispatches "baiki:barcode-scan")
  React.useEffect(() => {
    let buffer = "";
    let lastKeyTime = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      const now = Date.now();
      if (now - lastKeyTime > 80) {
        buffer = "";
      }
      lastKeyTime = now;

      if (e.key === "Enter") {
        if (buffer.length >= 4) {
          window.dispatchEvent(
            new CustomEvent("baiki:barcode-scan", {
              detail: { code: buffer },
            }),
          );
        }
        buffer = "";
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        buffer += e.key;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  async function handleLockCounter() {
    setIsLocking(true);
    try {
      await lockCounterAction();
      router.push("/login");
      router.refresh();
    } finally {
      setIsLocking(false);
    }
  }

  async function handleOwnerOutletSwitch(nextOutletId: string) {
    if (!nextOutletId || nextOutletId === currentOutlet.id) return;
    setIsSwitchingOutlet(true);
    try {
      const res = await selectActiveOutletAction(nextOutletId);
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setIsSwitchingOutlet(false);
    }
  }

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 lg:hidden print:hidden"
        />
      )}

      {/* Left Sidebar (Always Dark Obsidian like afixgadget.com) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[#303036] bg-[#111114] text-[#f5f5f5] transition-all duration-200 lg:static print:hidden ${
          collapsed ? "w-[72px]" : "w-64"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        {/* Top Yellow Accent Bar */}
        <div className="h-1.5 w-full bg-[#ffd100]" />

        {/* Brand Header */}
        <div className="flex h-14 items-center justify-between border-b border-[#303036] px-3.5">
          <Link
            href="/pos"
            className="flex items-center gap-2.5 overflow-hidden"
            onClick={() => setMobileOpen(false)}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#ffd100] bg-[#1a1a1d] text-xs font-black tracking-tighter text-[#ffd100]">
              AFX
            </div>
            {!collapsed && (
              <div className="truncate">
                <div className="truncate text-sm font-black tracking-tight uppercase">
                  AFIX <span className="text-[#ffd100]">GADGET</span>
                </div>
                <div className="truncate text-[10px] font-medium tracking-[0.14em] text-[#a1a1aa] uppercase">
                  {shopName}
                </div>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="text-[#a1a1aa] hover:text-[#f5f5f5] lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 p-2.5">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={`group flex items-center gap-3 rounded-[4px] px-3 py-2.5 text-xs font-bold tracking-wider uppercase transition-colors ${
                  isActive
                    ? "border-l-[3px] border-l-[#ffd100] bg-[#242428] text-[#ffd100]"
                    : "text-[#a1a1aa] hover:bg-[#1a1a1d] hover:text-[#f5f5f5]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? "text-[#ffd100]"
                      : "text-[#a1a1aa] group-hover:text-[#ffd100]"
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Collapse Toggle (Desktop) */}
        <div className="hidden border-t border-[#303036] p-2.5 lg:block">
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="flex w-full items-center justify-center gap-2 rounded-[4px] border border-[#303036] bg-[#1a1a1d] py-2 text-[11px] font-bold tracking-wider text-[#a1a1aa] uppercase transition-colors hover:border-[#ffd100] hover:text-[#ffd100]"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" />
                <span>KECILKAN MENU</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Right Main Column: Top Header + Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Counter Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-card px-4 shadow-2xs print:hidden">
          {/* Left: Mobile Trigger + Active Branch Switcher / Badge */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-[4px] border border-border p-2 text-foreground hover:bg-muted lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            {staff.role === "OWNER" && outlets.length > 1 ? (
              <div className="flex items-center gap-2">
                <span className="hidden text-[11px] font-bold tracking-wider text-muted-foreground uppercase sm:inline">
                  CAWANGAN:
                </span>
                <Select
                  value={currentOutlet.id}
                  disabled={isSwitchingOutlet}
                  onValueChange={(val) =>
                    val && void handleOwnerOutletSwitch(val)
                  }
                >
                  <SelectTrigger className="h-9 min-w-[190px] rounded-[4px] border-l-[3px] border-l-[#ffd100] bg-background text-xs font-extrabold uppercase">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-3.5 w-3.5 text-[#b38f00]" />
                      <SelectValue />
                    </div>
                  </SelectTrigger>
                  <SelectContent className="rounded-[4px]">
                    {outlets.map((outlet) => (
                      <SelectItem
                        key={outlet.id}
                        value={outlet.id}
                        className="text-xs font-bold uppercase"
                      >
                        {outlet.name} {outlet.isHq ? "(HQ)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-[4px] border border-border border-l-[3px] border-l-[#ffd100] bg-muted/50 px-3 py-1.5 text-xs font-extrabold uppercase">
                <Building2 className="h-3.5 w-3.5 text-[#b38f00]" />
                <span>{currentOutlet.name}</span>
                {currentOutlet.isHq && (
                  <span className="rounded-[2px] bg-[#ffd100] px-1.5 py-0.5 text-[10px] font-black text-[#111114]">
                    HQ
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right: Active Staff Pill + Quick PIN Lock Button */}
          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-2 rounded-[4px] border border-border bg-muted/40 px-3 py-1.5 sm:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="text-xs font-bold">{staff.name}</span>
              <span className="rounded-[2px] bg-[#111114] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#ffd100]">
                {ROLE_LABELS[staff.role]}
              </span>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLocking}
              onClick={() => void handleLockCounter()}
              className="h-9 rounded-[4px] border-[#303036] bg-[#111114] text-xs font-extrabold tracking-wider text-[#ffd100] uppercase hover:bg-[#ffd100] hover:text-[#111114]"
            >
              <Lock className="mr-1.5 h-3.5 w-3.5" />
              {isLocking ? "KUNCI..." : "TUKAR PIN"}
            </Button>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 print:p-0">{children}</main>
      </div>
    </div>
  );
}
