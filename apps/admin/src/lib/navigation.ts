/**
 * Single source of truth for the 13 Super Admin navigation items.
 */
export interface AdminNavItem {
  id: string;
  label: string;
  href: string;
  icon:
    | "dashboard"
    | "academic"
    | "students"
    | "faculty"
    | "principal"
    | "accountants"
    | "attendants"
    | "fees"
    | "attendance"
    | "import"
    | "import-history"
    | "administration"
    | "audit"
    | "feedback";
  implemented: boolean;
  plannedStage?: string;
  description: string;
}

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    href: "/",
    icon: "dashboard",
    implemented: true,
    description: "Real-time institutional overview derived from the centralized database.",
  },
  {
    id: "academic",
    label: "Academic Management",
    href: "/academic",
    icon: "academic",
    implemented: true,
    description: "Colleges, departments, programs, courses, academic years, semesters, subjects, classes, sections, and syllabus metadata.",
  },
  {
    id: "students",
    label: "Students",
    href: "/students",
    icon: "students",
    implemented: true,
    description: "Student registration, directory, academic enrollments, status lifecycle, and mobile-number administration.",
  },
  {
    id: "faculty",
    label: "Faculty Profiles",
    href: "/faculty",
    icon: "faculty",
    implemented: true,
    description: "Non-login academic faculty profiles, public directory visibility, gender, experience, and teaching assignments (no login credentials).",
  },
  {
    id: "principal",
    label: "Principal",
    href: "/principal",
    icon: "principal",
    implemented: true,
    description: "Provision and govern the single active Principal account overseeing all three constituent colleges.",
  },
  {
    id: "accountants",
    label: "Accountants",
    href: "/accountants",
    icon: "accountants",
    implemented: true,
    description: "College-scoped accountant provisioning (1 active per college) and enrolled workstation approval/revocation.",
  },
  {
    id: "attendants",
    label: "Attendants",
    href: "/attendants",
    icon: "attendants",
    implemented: true,
    description: "Provision and govern college-isolated Attendant accounts (strictly 1 active Attendant per college) for daily attendance marking.",
  },
  {
    id: "fees",
    label: "Fee Configuration",
    href: "/fees",
    icon: "fees",
    implemented: true,
    description: "Fee structures, fee components, installment templates, and fine penalty policies using exact INR decimals.",
  },
  {
    id: "attendance",
    label: "Attendance Configuration",
    href: "/attendance",
    icon: "attendance",
    implemented: true,
    description: "College and course-level minimum attendance thresholds, late weightings, excused rules, and edit windows.",
  },
  {
    id: "import",
    label: "Bulk Import",
    href: "/bulk-import",
    icon: "import",
    implemented: true,
    description: "Validated Excel/CSV upload, column mapping, preview, duplicate detection, and bounded chunk commits.",
  },
  {
    id: "import-history",
    label: "Import History",
    href: "/bulk-import/history",
    icon: "import-history",
    implemented: true,
    description: "Past import jobs, status tracking, retries, and sanitized rejected-row error CSV downloads.",
  },
  {
    id: "administration",
    label: "Administration",
    href: "/administration",
    icon: "administration",
    implemented: true,
    description: "Account governance, active sessions, device approvals, mobile-change requests, college settings, and runtime posture.",
  },
  {
    id: "audit",
    label: "Audit History",
    href: "/audit-history",
    icon: "audit",
    implemented: true,
    description: "Append-only centralized security audit logs, administrative actions, and account status history.",
  },
  {
    id: "feedback",
    label: "Feedback & Support",
    href: "/feedback",
    icon: "feedback",
    implemented: true,
    description: "Student and attendant support tickets (historical faculty tickets preserved), private attachments, responses, and first fee payment feedback summary.",
  },
];

export function isSuperAdminRole(roles: readonly string[] | undefined | null): boolean {
  return Array.isArray(roles) && roles.includes("super_admin");
}

export function findNavItemByPath(pathname: string): AdminNavItem | undefined {
  if (pathname === "/") return ADMIN_NAV_ITEMS[0];
  return ADMIN_NAV_ITEMS.find((item) => item.href !== "/" && pathname.startsWith(item.href));
}
