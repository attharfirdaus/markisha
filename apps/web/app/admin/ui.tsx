import type { InputHTMLAttributes, ReactNode } from "react";
import type { Role } from "../../lib/admin/store";
import s from "./admin.module.css";

export const ROLE_LABEL: Record<Role, string> = {
  upt_k3l: "UPT K3L",
  head_security: "Kepala satpam",
  leadership: "Pimpinan",
  system_admin: "Admin sistem",
};

/** Labelled input with hint and inline error wired via aria-describedby. */
export function Field({
  name,
  label,
  hint,
  error,
  unit,
  ...input
}: { name: string; label: string; hint?: ReactNode; error?: string; unit?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const describedBy = [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(" ") || undefined;
  const el = (
    <input
      id={name}
      name={name}
      className={s.input}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      {...input}
    />
  );
  return (
    <div className={s.field}>
      <label htmlFor={name} className={s.label}>
        {label}
      </label>
      {unit ? (
        <div className={s.inputUnit}>
          {el}
          <span className={s.unit}>{unit}</span>
        </div>
      ) : (
        el
      )}
      {hint && (
        <p id={`${name}-hint`} className={s.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${name}-error`} className={s.error}>
          {error}
        </p>
      )}
    </div>
  );
}

export function Forbidden({ roles, only = ["upt_k3l"] }: { roles: Role[]; only?: Role[] }) {
  return (
    <div className={s.alert} role="alert">
      <strong>Akses ditolak.</strong> Halaman ini khusus {only.map((r) => ROLE_LABEL[r]).join(" dan ")}. Akun Anda berperan{" "}
      {roles.map((r) => ROLE_LABEL[r]).join(", ")}.
    </div>
  );
}

/** Page header: section eyebrow, title, one-line lead, actions on the right, optional facts row. */
export function PageHead({
  eyebrow,
  title,
  lead,
  actions,
  facts,
}: {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  facts?: { label: string; value: ReactNode }[];
}) {
  return (
    <header className={s.pageHead}>
      <div className={s.pageHeadText}>
        {eyebrow && <p className={s.crumb}>{eyebrow}</p>}
        <h1 className={s.h1}>{title}</h1>
        {lead && <p className={s.lead}>{lead}</p>}
      </div>
      {actions && <div className={s.actions}>{actions}</div>}
      {facts && facts.length > 0 && (
        <dl className={s.facts}>
          {facts.map((f) => (
            <div key={f.label} className={s.fact}>
              <dt>{f.label}</dt>
              <dd className="num">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  );
}
