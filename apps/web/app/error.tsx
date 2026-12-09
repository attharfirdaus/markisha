"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";
import s from "./error.module.css";

const RETRY_MS = 15_000;

/** FE-PUB-03: first load failed and there is no last-good payload. Never show stale numbers; keep retrying. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  useEffect(() => {
    const retry = () => startTransition(() => (router.refresh(), reset()));
    const t = setInterval(retry, RETRY_MS);
    return () => clearInterval(t);
  }, [router, reset]);

  return (
    <main className={s.page}>
      <div className={s.box} role="status">
        <h1 className={s.title}>Data tidak tersedia</h1>
        <p>Server data parkir belum bisa dihubungi. Halaman mencoba lagi otomatis tiap 15 detik.</p>
        <button type="button" className={s.btn} onClick={() => startTransition(() => (router.refresh(), reset()))}>
          Muat ulang
        </button>
      </div>
    </main>
  );
}
