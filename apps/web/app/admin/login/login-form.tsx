"use client";

import { useActionState } from "react";
import { login, type FormState } from "../actions";
import s from "../admin.module.css";
import { Field } from "../ui";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, { n: 0 } as FormState);
  return (
    <form key={state.n} action={action} className={s.form} noValidate>
      {state.error && (
        <p className={s.alert} role="alert">
          {state.error}
        </p>
      )}
      <Field
        name="username"
        label="Nama pengguna"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        autoFocus={!state.values?.username}
        defaultValue={state.values?.username}
        error={state.fields?.username}
      />
      <Field
        name="password"
        label="Kata sandi"
        type="password"
        autoComplete="current-password"
        required
        autoFocus={!!state.values?.username}
        error={state.fields?.password}
      />
      <button type="submit" className={s.btn} disabled={pending}>
        {pending ? "Memeriksa…" : "Masuk"}
      </button>
    </form>
  );
}
