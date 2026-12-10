import type { Metadata } from "next";
import { requireUser } from "../../../lib/admin/auth";
import { ROLE_LABEL } from "../ui";
import { AdminShell } from "./admin-shell";

export const metadata: Metadata = { title: { template: "%s · Dashboard Markisha", default: "Dashboard Markisha" }, robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  return (
    <AdminShell
      user={{
        username: user.username,
        roles: user.roles,
        roleLabel: user.roles.map((role) => ROLE_LABEL[role]).join(", "),
      }}
    >
      {children}
    </AdminShell>
  );
}
