"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { IconChevron } from "../../../components/icons";
import { ThemeToggle } from "../../../components/theme-toggle";
import type { Role } from "../../../lib/admin/store";
import { logout } from "../actions";
import s from "../admin.module.css";

type Item = { href: string; label: string; roles: Role[] | null };
type Group = { label: string; items: Item[] };

const GROUPS: Group[] = [
  {
    label: "Parkir",
    items: [
      { href: "/admin/lot", label: "Lot & blok", roles: ["upt_k3l"] },
      { href: "/admin/kamera", label: "Kamera", roles: ["upt_k3l", "system_admin"] },
      { href: "/admin/kalibrasi", label: "Kalibrasi slot", roles: ["upt_k3l"] },
      { href: "/admin/ambang", label: "Ambang", roles: ["upt_k3l"] },
    ],
  },
  {
    label: "Operasional",
    items: [
      { href: "/admin/acara", label: "Acara", roles: ["upt_k3l"] },
      { href: "/admin/pelanggaran", label: "Pelanggaran", roles: ["upt_k3l", "head_security"] },
    ],
  },
  {
    label: "Analitik",
    items: [
      { href: "/admin/analitik", label: "Analitik", roles: ["upt_k3l", "head_security"] },
      { href: "/admin/prediksi", label: "Prediksi", roles: ["upt_k3l"] },
    ],
  },
  {
    label: "Lainnya",
    items: [{ href: "/admin/demo", label: "Demo", roles: ["upt_k3l"] }],
  },
];

export function AdminShell({
  user,
  children,
}: {
  user: { username: string; roles: Role[]; roleLabel: string };
  children: React.ReactNode;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const active = (href: string) => (href === "/admin" ? path === href : path.startsWith(href));
  const groups = GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.roles || item.roles.some((role) => user.roles.includes(role))),
  })).filter((group) => group.items.length > 0);

  // Breadcrumb for the top bar: group and page of the active nav item.
  const here = groups.flatMap((g) => g.items.map((item) => ({ group: g.label, ...item }))).find((i) => active(i.href));

  return (
    <div className={s.shell} data-design="sentry">
      <aside className={s.sidebar} data-open={open || undefined}>
        <div className={s.sidebarHead}>
          <Link href="/admin" className={s.brand} onClick={close}>
            <span className={s.logo} aria-hidden="true">
              M
            </span>
            <span>Markisha</span>
          </Link>
          <button type="button" className={s.sidebarClose} onClick={close} aria-label="Tutup menu">
            ×
          </button>
        </div>

        <nav aria-label="Menu dashboard" className={s.sidebarNav}>
          <Link
            href="/admin"
            className={s.navLink}
            aria-current={path === "/admin" ? "page" : undefined}
            onClick={close}
          >
            Ringkasan
          </Link>
          {groups.map((group) => (
            <details key={group.label} className={s.navGroup} open={group.items.some((item) => active(item.href))}>
              <summary className={s.navLabel}>
                {group.label}
                <IconChevron className={s.navChevron} />
              </summary>
              {group.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={s.navLink}
                  aria-current={active(item.href) ? "page" : undefined}
                  onClick={close}
                >
                  {item.label}
                </Link>
              ))}
            </details>
          ))}
        </nav>

        <a href="/" target="_blank" rel="noreferrer" className={s.navLink}>
          Lihat web publik
        </a>
      </aside>

      {open && <button type="button" className={s.backdrop} aria-label="Tutup menu" onClick={close} />}

      <div className={s.main}>
        <header className={s.topbar}>
          <button type="button" className={s.menuButton} onClick={() => setOpen(true)} aria-expanded={open}>
            Menu
          </button>
          <p className={s.trail}>
            <Link href="/admin">Markisha</Link>
            {here && (
              <>
                {here.group !== here.label && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span>{here.group}</span>
                  </>
                )}
                <span aria-hidden="true">/</span>
                <span className={s.trailHere}>{here.label}</span>
              </>
            )}
          </p>
          <div className={s.topbarSide}>
            <ThemeToggle className={s.themeToggle} />
            <div className={s.userBox}>
              <strong>{user.username}</strong>
              <span>{user.roleLabel}</span>
            </div>
            <form action={logout}>
              <button type="submit" className={`${s.btnGhost} ${s.btnSmall}`}>
                Keluar
              </button>
            </form>
          </div>
        </header>
        <main className={s.content}>{children}</main>
      </div>
    </div>
  );
}
