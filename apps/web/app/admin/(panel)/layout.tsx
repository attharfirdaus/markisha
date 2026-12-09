import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "../../../lib/admin/auth";
import { logout } from "../actions";
import s from "../admin.module.css";
import { ROLE_LABEL } from "../ui";
import { NavLinks } from "./nav-links";

export const metadata: Metadata = { title: { template: "%s · Dashboard Markisha", default: "Dashboard Markisha" }, robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  return (
    <div className={s.shell}>
      <header className={s.topbar}>
        <Link href="/admin" className={s.brand}>
          <span className={s.logo} aria-hidden="true">
            M
          </span>
          Dashboard
        </Link>
        <NavLinks configure={user.roles.includes("upt_k3l")} />
        <div className={s.who}>
          <span>
            <strong>{user.username}</strong> · {user.roles.map((r) => ROLE_LABEL[r]).join(", ")}
          </span>
          <form action={logout}>
            <button type="submit" className={`${s.btnGhost} ${s.btnSmall}`}>
              Keluar
            </button>
          </form>
        </div>
      </header>
      <main className={s.content}>{children}</main>
    </div>
  );
}
