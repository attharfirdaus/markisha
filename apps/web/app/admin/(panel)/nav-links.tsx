"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import s from "../admin.module.css";

const LINKS = [
  { href: "/admin", label: "Ringkasan" },
  { href: "/admin/lot", label: "Lot" },
  { href: "/admin/ambang", label: "Ambang" },
  { href: "/admin/kalibrasi", label: "Kalibrasi slot" },
];

export function NavLinks({ configure }: { configure: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Menu dashboard" className={s.nav}>
      {LINKS.slice(0, configure ? LINKS.length : 1).map(({ href, label }) => {
        const current = href === "/admin" ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} className={s.navLink} aria-current={current ? "page" : undefined}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
