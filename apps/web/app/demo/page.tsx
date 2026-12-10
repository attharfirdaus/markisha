import type { Metadata } from "next";
import Link from "next/link";
import pub from "../public.module.css";
import s from "./demo.module.css";
import { PublicDemoPlayer } from "./public-demo-player";

export const metadata: Metadata = {
  title: "Demo deteksi",
  description: "Rekaman demo deteksi slot parkir dengan model YOLO26m ONNX.",
};

export default function DemoPage() {
  return (
    <div className={pub.page}>
      <header className={pub.header}>
        <div className={pub.brandRow}>
          <span className={pub.logo} aria-hidden="true">
            M
          </span>
          <div>
            <p className={pub.brand}>Markisha</p>
            <p className={pub.tagline}>Demo deteksi parkir · ITB Ganesha</p>
          </div>
        </div>
        <Link href="/" className={s.back}>
          Kembali ke slot
        </Link>
      </header>

      <main className={pub.main}>
        <section className={s.hero}>
          <h1 className={pub.h1}>Cara kerja deteksi parkir</h1>
          <p className={s.lead}>
            Rekaman ini diproses model YOLO26m ONNX. Kotak hijau berarti slot kosong, merah berarti terisi. Ini
            demo simulasi, bukan kamera lokasi nyata.
          </p>
        </section>

        <div className={s.notice} role="note">
          <strong>Demo simulasi.</strong> Halaman publik tidak menerima gambar kamera langsung. Kamera CCTV hanya
          tersedia untuk petugas di dashboard.
        </div>

        <PublicDemoPlayer />

        <section className={s.legendBox} aria-labelledby="legend-title">
          <h2 id="legend-title" className={s.h2}>
            Apa yang Anda lihat
          </h2>
          <ul className={s.legendList}>
            <li>
              <span className={s.swatch} data-tone="free" aria-hidden="true" />
              Kotak hijau menandai slot yang terdeteksi kosong.
            </li>
            <li>
              <span className={s.swatch} data-tone="occupied" aria-hidden="true" />
              Kotak merah menandai slot yang terisi mobil.
            </li>
            <li>
              <span className={s.swatch} data-tone="uncertain" aria-hidden="true" />
              Kotak kuning berarti model belum yakin, biasanya karena mobil tertutup atau di tepi gambar.
            </li>
            <li>
              <span className={s.swatch} data-tone="count" aria-hidden="true" />
              Angka di bagian bawah video memisahkan slot kosong yang yakin dan slot yang belum yakin.
            </li>
          </ul>
        </section>

        <div className={s.ctaRow}>
          <Link href="/?demo=live" className={s.cta}>
            Buka live per area
          </Link>
          <Link href="/" className={s.cta}>
            Lihat ketersediaan slot
          </Link>
        </div>
      </main>

      <footer className={pub.footer}>
        <p>Demo memakai rekaman dan model ONNX. Tidak ada kamera lokasi nyata di halaman ini.</p>
      </footer>
    </div>
  );
}
