"use client";

import {
  Bell,
  BookOpen,
  Building2,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileSpreadsheet,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Shield,
  ShieldAlert,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { ADMIN_NAV_ITEMS, findNavItemByPath, type AdminNavItem } from "@/lib/navigation";
import { ThemeToggle } from "./ThemeToggle";

function NavIcon({ icon, className }: { icon: AdminNavItem["icon"]; className?: string }) {
  const props = { className: className ?? "h-5 w-5 shrink-0", "aria-hidden": true as const };
  switch (icon) {
    case "dashboard":
      return <LayoutDashboard {...props} />;
    case "academic":
      return <BookOpen {...props} />;
    case "students":
      return <GraduationCap {...props} />;
    case "faculty":
      return <Users {...props} />;
    case "principal":
      return <UserCheck {...props} />;
    case "accountants":
      return <Wallet {...props} />;
    case "attendants":
      return <CalendarCheck2 {...props} />;
    case "fees":
      return <CreditCard {...props} />;
    case "attendance":
      return <CalendarCheck2 {...props} />;
    case "import":
      return <FileSpreadsheet {...props} />;
    case "import-history":
      return <History {...props} />;
    case "administration":
      return <Shield {...props} />;
    case "audit":
      return <ShieldAlert {...props} />;
    case "feedback":
      return <MessageSquareText {...props} />;
  }
}

export function AdminSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const pathname = usePathname();

  const renderLinks = (isMobileDrawer: boolean) => (
    <nav aria-label={isMobileDrawer ? "Mobile admin navigation" : "Admin navigation"} className="flex-1 overflow-y-auto px-3 py-4">
      <ul className="space-y-1">
        {ADMIN_NAV_ITEMS.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                onClick={isMobileDrawer ? onCloseMobile : undefined}
                title={!isMobileDrawer && collapsed ? item.label : undefined}
                className={`group flex min-h-[44px] items-center gap-2.5 rounded-xl px-2.5 text-[13px] font-medium transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  active
                    ? "bg-primary text-on-primary shadow-sm"
                    : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
                } ${!isMobileDrawer && collapsed ? "justify-center px-0" : ""}`}
              >
                <NavIcon icon={item.icon} />
                {isMobileDrawer || !collapsed ? (
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-1.5">
                    <span className="whitespace-nowrap">{item.label}</span>
                    {!item.implemented ? (
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                          active
                            ? "bg-on-primary/20 text-on-primary"
                            : "bg-surface-container text-on-surface-variant"
                        }`}
                      >
                        Soon
                      </span>
                    ) : null}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  return (
    <>
      {/* Desktop Collapsible Sidebar (sticky full-viewport height) */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-outline-variant/80 bg-surface-container-lowest transition-[width] duration-150 lg:sticky lg:top-0 lg:flex lg:h-dvh ${
          collapsed ? "w-[76px]" : "w-[288px]"
        }`}
      >
        <div className={`flex h-16 items-center border-b border-outline-variant/80 px-3 ${collapsed ? "justify-center" : "justify-between gap-2"}`}>
          <Link href="/" className="flex min-h-[44px] flex-1 min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-primary">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            {!collapsed ? (
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="whitespace-nowrap text-sm font-bold text-on-surface">DDR Admin</span>
                <span className="whitespace-nowrap text-[11px] font-medium text-on-surface-variant">
                  Super Admin Console
                </span>
              </span>
            ) : null}
          </Link>
          {!collapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {collapsed ? (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
        {renderLinks(false)}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="presentation">
          <div
            className="fixed inset-0 bg-black/45"
            aria-hidden="true"
            onClick={onCloseMobile}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="relative z-10 flex h-full w-[304px] max-w-[90vw] flex-col border-r border-outline-variant bg-surface-container-lowest shadow-xl"
          >
            <div className="flex h-16 items-center justify-between border-b border-outline-variant px-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-on-primary">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="leading-tight">
                  <p className="text-sm font-bold text-on-surface">DDR Admin</p>
                  <p className="text-[11px] font-medium text-on-surface-variant">
                    Super Admin Console
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-outline-variant text-on-surface hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {renderLinks(true)}
          </aside>
        </div>
      ) : null}
    </>
  );
}

export function AdminHeader({ onOpenMobile }: { onOpenMobile: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAdminAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const currentItem = findNavItemByPath(pathname);

  useEffect(() => {
    setMenuOpen(false);
    setNotifOpen(false);
  }, [pathname]);

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  return (
    <header className="sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-outline-variant/80 bg-surface-container-lowest/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-surface-container-lowest/85 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low lg:hidden focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-on-surface">
            {currentItem?.label ?? "Super Admin Console"}
          </p>
          <p className="hidden truncate text-[11px] font-medium text-on-surface-variant sm:block">
            DDR Group of Institutions · Paramedical, Nursing & Physiotherapy
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {/* Clearly marked notification placeholder (Phase 9) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setMenuOpen(false);
            }}
            aria-expanded={notifOpen}
            aria-label="Notifications (not yet implemented)"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
          </button>
          {notifOpen ? (
            <div
              role="region"
              aria-label="Notification status"
              className="soft-card absolute right-0 mt-2 w-72 rounded-2xl p-4"
            >
              <p className="text-xs font-bold text-on-surface">Notifications</p>
              <p className="mt-1 text-xs leading-5 text-on-surface-variant">
                Not yet implemented. Institutional alerts and delivery tracking are scheduled for
                Phase 9.
              </p>
            </div>
          ) : null}
        </div>

        <ThemeToggle />

        {/* Account Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setMenuOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            aria-expanded={menuOpen}
            aria-label="Account menu"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-2.5 text-left hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary"
          >
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold text-on-primary">
              {(user?.fullName ?? "SA").slice(0, 2).toUpperCase()}
            </span>
            <span className="hidden max-w-[140px] flex-col leading-tight sm:flex">
              <span className="truncate text-xs font-bold text-on-surface">
                {user?.fullName ?? "Super Admin"}
              </span>
              <span className="text-[10px] font-medium text-on-surface-variant">
                Super Admin
              </span>
            </span>
          </button>

          {menuOpen ? (
            <div
              role="menu"
              className="soft-card absolute right-0 mt-2 w-56 rounded-2xl p-2"
            >
              <div className="border-b border-outline-variant/60 px-3 py-2">
                <p className="truncate text-xs font-bold text-on-surface">{user?.fullName}</p>
                <p className="text-[11px] text-on-surface-variant">Role: super_admin</p>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="mt-1 flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-xs font-semibold text-error hover:bg-error-container/50"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-background text-on-background">
      <AdminSidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminHeader onOpenMobile={() => setMobileOpen(true)} />
        <main id="main-content" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
