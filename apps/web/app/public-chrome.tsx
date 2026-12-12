import Link from "next/link";
import type { ReactNode } from "react";
import { IconShield } from "../components/icons";
import { ThemeToggle } from "../components/theme-toggle";
import s from "./public.module.css";

/** Top bar for the driver pages (Cal.com top-nav: wordmark left, actions right). */
export function PublicNav({ current }: { current: "slots" | "demo" }) {
  return (
    <header className={s.nav}>
      <div className={`${s.container} ${s.navInner}`}>
        <Link href="/" className={s.brandRow} aria-label="Markisha, halaman slot parkir">
          <span className={s.logo} aria-hidden="true">
            M
          </span>
          <span className={s.brand}>Markisha</span>
        </Link>
        <nav aria-label="Halaman publik" className={s.navLinks}>
          <Link href="/" className={s.navLink} aria-current={current === "slots" ? "page" : undefined}>
            Slot
          </Link>
          <Link href="/demo" className={s.navLink} aria-current={current === "demo" ? "page" : undefined}>
            Demo
          </Link>
        </nav>
        <ThemeToggle className={s.navToggle} />
      </div>
    </header>
  );
}

/** Dark closing band (Cal.com footer). */
export function PublicFooter({ children }: { children?: ReactNode }) {
  return (
    <footer className={s.footer}>
      <div className={`${s.container} ${s.footerInner}`}>
        <div className={s.footerBrand}>
          <p className={s.footerName}>Markisha</p>
          <p>Parkir mobil fakultas · ITB Ganesha</p>
          <p className={s.footerNote}>
            <IconShield className={s.inlineIcon} />
            {children ?? "Halaman ini tidak menampilkan gambar kamera, dan sistem tidak membaca pelat nomor."}
          </p>
        </div>
        <ul className={s.footerLinks} aria-label="Tautan">
          <li>
            <Link href="/">Slot kosong sekarang</Link>
          </li>
          <li>
            <Link href="/demo">Demo deteksi</Link>
          </li>
          <li>
            <Link href="/admin">Dashboard petugas</Link>
          </li>
        </ul>
      </div>
    </footer>
  );
}
