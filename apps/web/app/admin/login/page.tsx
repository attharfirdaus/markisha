import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "../../../lib/admin/auth";
import s from "../admin.module.css";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk dashboard", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ sesi?: string }> }) {
  // `sesi=habis`: the API rejected the stored token, so ignore it and let the user sign in again.
  const expired = (await searchParams).sesi === "habis";
  if (!expired && (await currentUser())) redirect("/admin");
  return (
    <main className={s.loginPage} data-design="sentry">
      <div className={`${s.card} ${s.loginCard}`}>
        <div>
          <p className={s.crumb}>Markisha</p>
          <h1 className={s.h1}>
            Masuk <span className={s.keyword}>dashboard</span>
          </h1>
          <p className={s.hint}>Untuk UPT K3L, kepala satpam, pimpinan, dan admin sistem.</p>
        </div>
        {expired && (
          <p className={s.alert} role="alert">
            Sesi berakhir. Silakan masuk lagi.
          </p>
        )}
        <LoginForm />
        {process.env.NODE_ENV !== "production" && (
          <p className={s.demo}>
            Mode pengembangan: API menyediakan akun demo <code>k3l</code>, <code>satpam</code>, <code>pimpinan</code>,{" "}
            <code>admin</code> (lihat <code>apps/api/README.md</code>).
          </p>
        )}
      </div>
    </main>
  );
}
