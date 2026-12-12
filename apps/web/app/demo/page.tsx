import type { Metadata } from "next";
import Link from "next/link";
import { PublicFooter, PublicNav } from "../public-chrome";
import pub from "../public.module.css";
import s from "./demo.module.css";
import { PublicDemoPlayer } from "./public-demo-player";

export const metadata: Metadata = {
  title: "Demo deteksi",
  description: "Rekaman demo deteksi slot parkir dengan model YOLO26m ONNX.",
};

export default function DemoPage() {
  return (
    <div className={pub.page} data-design="cal">
      <PublicNav current="demo" />

      <main className={`${pub.container} ${pub.main}`}>
        <section className={pub.hero}>
          <div className={pub.heroText}>
            <h1 className={pub.h1}>Cara kerja deteksi parkir</h1>
            <p className={pub.lead}>
              Rekaman ini diproses model YOLO26m ONNX. Kotak hijau berarti slot kosong, merah berarti terisi. Ini
              demo simulasi, bukan kamera lokasi nyata.
            </p>
            <div className={s.notice} role="note">
              <strong>Demo simulasi.</strong> Halaman publik tidak menerima gambar kamera langsung. Kamera CCTV hanya
              tersedia untuk petugas di dashboard.
            </div>
          </div>
          <PublicDemoPlayer />
        </section>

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
          <Link href="/" className={s.cta}>
            Buka halaman parkir
          </Link>
        </div>
        <p className={s.hint}>Kamera demo live ada di kartu Aula Barat. Area lain belum terkalibrasi.</p>
      </main>

      <PublicFooter>Demo memakai rekaman dan model ONNX. Tidak ada kamera lokasi nyata di halaman ini.</PublicFooter>
    </div>
  );
}
