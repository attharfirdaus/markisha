"use client";

import s from "../../admin.module.css";

// Native print dialog doubles as "save as PDF"; print CSS hides the dashboard chrome.
export function PrintButton() {
  return (
    <button type="button" className={s.btn} onClick={() => window.print()}>
      Cetak / simpan PDF
    </button>
  );
}
