"use client";

import { ReactNode } from "react";
import AdminNavigation, { AdminSection } from "@/components/admin/AdminNavigation";

export default function AdminShell({ activeSection, onSectionChange, children }: { activeSection: AdminSection; onSectionChange: (section: AdminSection) => void; children: ReactNode }) {
  return (
    <div className="min-h-screen md:pl-64">
      <AdminNavigation activeSection={activeSection} onChange={onSectionChange} />
      <div className="pb-24 md:pb-0">{children}</div>
    </div>
  );
}
