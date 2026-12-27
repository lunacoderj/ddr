import type { ReactNode } from "react";
import { AdminShell } from "@/components/AdminLayout";
import { SuperAdminGuard } from "@/components/SuperAdminGuard";

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return (
    <SuperAdminGuard>
      <AdminShell>{children}</AdminShell>
    </SuperAdminGuard>
  );
}
