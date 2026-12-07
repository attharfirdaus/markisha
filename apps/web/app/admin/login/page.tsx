import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser, DEMO_ACCOUNTS, DUMMY_AUTH } from "../../../lib/admin/auth";
import s from "../admin.module.css";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk dashboard", robots: { index: false } };

export default async function LoginPage() {
  if (await currentUser()) redirect("/admin");
  return (
    <main className={s.loginPage}>
      <div className={`${s.card} ${s.loginCard}`}>
        <div>
          <p className={s.crumb}>Markisha</p>
          <h1 className={s.h1}>Masuk dashboard</h1>
          <p className={s.hint}>Untuk UPT K3L, kepala satpam, pimpinan, dan admin sistem.</p>
        </div>
        <LoginForm />
        {DUMMY_AUTH && (
          <p className={s.demo}>
            Mode demo (data dummy):{" "}
            {DEMO_ACCOUNTS.map((a, i) => (
              <span key={a.username}>
                {i > 0 && " · "}
                <code>{a.username}</code> ({a.name})
              </span>
            ))}
            . Kata sandi ada di <code>apps/web/lib/admin/auth.ts</code>.
          </p>
        )}
      </div>
    </main>
  );
}
