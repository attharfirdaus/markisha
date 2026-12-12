"use client";

import { useEffect, useState } from "react";
import s from "./theme-toggle.module.css";

const KEY = "markisha-theme";

/** Light/dark switch. The theme lives on <html data-theme>; app/layout.tsx sets it before first paint. */
export function ThemeToggle({ className }: { className?: string }) {
  // null until mounted: the server cannot know the stored theme.
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);

  function toggle() {
    const next = !dark;
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try {
      localStorage.setItem(KEY, next ? "dark" : "light");
    } catch {
      // Private mode: the switch still works for this page view.
    }
    setDark(next);
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark ?? false}
      onClick={toggle}
      className={`${s.toggle} ${className ?? ""}`}
      disabled={dark === null}
    >
      <span className={s.track} aria-hidden="true">
        <span className={s.thumb} />
      </span>
      <span className={s.label}>Mode gelap</span>
    </button>
  );
}
