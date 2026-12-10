"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "../../../lib/admin/store";
import s from "../admin.module.css";

// `roles` mirrors each page's x-roles in the contract; null = every dashboard role.
const LINKS: { href: string; label: string; roles: Role[] | null }[] = [
  { href: "/admin", label: "Ringkasan", roles: null },
  { href: "/admin/analitik", label: "Analitik", roles: ["upt_k3l", "head_security"] },
  { href: "/admin/prediksi", label: "Prediksi", roles: ["upt_k3l"] },
  { href: "/admin/pelanggaran", label: "Pelanggaran", roles: ["upt_k3l", "head_security"] },
  { href: "/admin/acara", label: "Acara", roles: ["upt_k3l"] },
  { href: "/admin/lot", label: "Lot", roles: ["upt_k3l"] },
  { href: "/admin/ambang", label: "Ambang", roles: ["upt_k3l"] },
  { href: "/admin/kalibrasi", label: "Kalibrasi slot", roles: ["upt_k3l"] },
  { href: "/admin/kamera", label: "Kamera", roles: ["upt_k3l", "system_admin"] },
  { href: "/admin/demo", label: "Demo", roles: ["upt_k3l"] },
];

export function NavLinks({ roles }: { roles: Role[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Menu dashboard" className={s.nav}>
      {LINKS.filter((l) => !l.roles || l.roles.some((r) => roles.includes(r))).map(({ href, label }) => {
        const current = href === "/admin" ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} className={s.navLink} aria-current={current ? "page" : undefined}>
            {label}
          </Link>
        );
      })}
      <a href="/" target="_blank" rel="noreferrer" className={s.navLink}>
        Lihat web publik
      </a>
    </nav>
  );
}
