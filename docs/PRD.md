# PRD — Markisha: Sistem Parkir Cerdas Fakultas ITB Ganesha

| Item | Isi |
|---|---|
| Versi | 0.1 (draft untuk implementasi) |
| Tanggal | 6 Desember 2026 |
| Sumber utama | *Laporan Tugas Besar Paradigma Sistem — Markisha* (30 November 2026) |
| Kluster | Smart Building #7 — Smart Parking & Vehicle Management |
| Status | Draft; bagian bertanda **[Keputusan implementasi]** belum disepakati tim |

**Konvensi penanda dalam dokumen ini**

- **[Laporan §x]** — diambil dari laporan tugas besar (bagian x).
- **[Keputusan implementasi]** — interpretasi/keputusan teknis untuk implementasi, *tidak* ada di laporan. Perlu disepakati tim sebelum dibekukan.
- **[Perlu verifikasi]** — butuh konfirmasi pihak terkait (UPT K3L, kepala satpam, Direktorat TI) atau pengecekan teknis.

---

## 1. Ringkasan

Markisha memakai satu lapisan sensing (kamera per blok + computer vision) untuk tiga loop keputusan **[Laporan §5.2]**:

| Modul | Pengguna | Skala waktu | Fungsi |
|---|---|---|---|
| A. Pemandu | Pengemudi | Detik | Web publik (tanpa login) + layar di dalam area kampus: slot kosong per lot, warna status, prediksi saat tiba |
| B. Penertiban | Satpam / petugas area | Menit | Notifikasi WhatsApp: mobil di luar marka (foto + lokasi) dan lot penuh |
| C. Tata kelola | UPT K3L, kepala satpam | Minggu–bulan | Dashboard utilisasi, rekap kejadian, waktu respons, konfigurasi |
| Mode Acara | Semua | Hari → menit | Pengumuman H-3, lot alternatif, peringatan dini 90%, laporan acara |

Masalah inti: informasi kondisi lot tidak sampai ke pengemudi, satpam, dan UPT K3L **[Laporan §4.2]**. Sistem tidak menambah kapasitas dan tidak menutup portal; keputusan tetap di tangan manusia **[Laporan RB-16, N-08]**.

## 2. Tujuan dan Non-Goals

### 2.1 Tujuan [Laporan §4.2, §4.4]

1. Mengarahkan pengemudi ke lot yang masih tersedia → pemakaian lebih merata (K2).
2. Mempercepat penegakan pelanggaran, mengurangi beban patroli (K1, K5, K8).
3. Menyediakan riwayat okupansi per lot untuk peninjauan UPT K3L (K9).
4. Mengelola hari acara: informasi sampai ke nondosen, petugas diperingatkan sebelum kantong penuh (K10, K11).

### 2.2 Non-Goals [Laporan Ruang Lingkup, RB-10, RB-16]

- Motor, parkir timur/barat, mahasiswa, tamu umum, Sabuga (Sabuga hanya sebagai teks lokasi alternatif).
- Pembayaran (tap e-money) — modul terpisah.
- Pembacaan pelat nomor (ANPR) — dilarang **[Laporan RB-09, N-04]**.
- Booking slot.
- Menutup portal / menolak kendaraan secara otomatis.
- Digital twin penuh, simulasi what-if (Level 4–5) — peta jalan **[Laporan §3.5]**.

## 3. Pengguna, Peran, dan Hak Akses [Laporan §3.11]

| Peran (kode) | Akses | Tidak diberikan | Autentikasi **[Keputusan implementasi]** |
|---|---|---|---|
| Publik / pengemudi (`public`) | Daftar lot, slot kosong, warna, % okupansi, waktu pembaruan, prediksi saat tiba, kalender acara, lot alternatif | Gambar kamera, riwayat per jam, konfigurasi | Tanpa login |
| Satpam / petugas area (`officer`) | Notifikasi WA untuk area tugasnya; tandai *diterima* dan *selesai* | Kamera langsung, dashboard, konfigurasi | Tautan aksi bertanda tangan (signed, sekali pakai, kedaluwarsa) di pesan WA |
| Kepala satpam (`head_security`) | Rekap notifikasi & waktu respons per area; atur penerima per area & sif | Kapasitas, poligon, ambang | Login dashboard |
| UPT K3L (`upt_k3l`) | Dashboard penuh, konfigurasi kapasitas/poligon/slot reserved/ambang, Mode Acara, kalender acara | Foto notifikasi yang sudah ditutup | Login dashboard |
| Pimpinan (`leadership`) | Laporan berkala (read-only) | Konfigurasi, data mentah | Login dashboard |
| Admin sistem (`system_admin`) | Server, kamera, kalibrasi, pembaruan software | Mengubah aturan bisnis tanpa persetujuan UPT K3L | Login dashboard |
| Detector service (`service`) | Ingest observasi & pelanggaran, baca konfigurasi kamera | Semua endpoint admin/publik write | Bearer token per kamera/perangkat |

**[Perlu verifikasi]** Apakah login dashboard bisa memakai SSO ITB (Direktorat TI). Sampai ada kepastian, kontrak memakai `bearerAuth` (JWT) dengan endpoint login sementara.

## 4. Ruang Lingkup Rilis [Laporan §7.1]

| Fase | Isi |
|---|---|
| **MVP (pilot lot sampel)** | Deteksi okupansi per slot, deteksi pelanggaran, web publik + halaman layar dengan penanda data basi, notifikasi WA (foto + lokasi), dashboard utilisasi, Mode Acara dengan kalender diisi manual |
| **Bila data cukup** | Prediksi okupansi saat tiba (minimal baseline historis) |
| **Lanjutan** | Verifikasi ulang & eskalasi notifikasi, layar fisik di dalam kampus (izin UPT K3L), WhatsApp Business Platform resmi, integrasi log portal |

Lot sampel pilot **[Laporan §1.1]**: Labtek 5, Labtek 8 (lot fakultas), kantong Aula Timur, kantong Aula Barat.

## 5. Kebutuhan Fungsional

Kode F-xx dan RB-xx mengikuti laporan **[Laporan §5.6, §5.7]**. Kriteria penerimaan adalah **[Keputusan implementasi]** kecuali disebut lain.

### F-01 Status slot dari kamera (Sensing; RB-03, RB-04)
- Slot terisi bila rasio overlap bounding box mobil dengan poligon slot ≥ `slot_overlap_threshold` (default 0,5).
- Status slot baru berubah bila konsisten selama `slot_debounce_seconds` (default 10 detik).
- **AC:** setiap observasi menyimpan `confidence` dan `observed_at` **[Laporan §6.7]**; F1 ≥ 0,80 siang hari pada data uji ITB (U1).

### F-02 Deteksi mobil di luar marka / parkir paralel (Sensing, B; RB-06)
- Pelanggaran = mobil tidak cocok dengan slot mana pun selama > `violation_minutes` (default 3).
- **AC:** event pelanggaran membawa `started_at` (pertama kali tidak cocok) dan `confirmed_at` (setelah N menit) — `started_at` dipakai untuk K1 **[Laporan §5.8, baseline K1]**. Recall ≥ 0,80 (U2).

### F-03 Tampilan ketersediaan (A; RB-05, RB-08)
- Layar: slot kosong, warna status, arah per lot. Web: + % okupansi, waktu pembaruan, prediksi saat tiba, kalender acara, lot alternatif.
- Warna status (RB-05):

| Kode | Rentang okupansi |
|---|---|
| `dark_green` | 0 – <25% |
| `light_green` | 25 – <50% |
| `yellow` | 50 – <75% |
| `orange` | 75 – <100% |
| `red` | 100% (penuh) |
| `unavailable` | Data basi / tidak ada **[Keputusan implementasi]** |

- Jumlah slot kosong **selalu** tampil di samping warna (N-05).
- **AC:** latensi perubahan di lot → tampil ≤ 5 detik (N-02, U3).

### F-04 Penanganan data basi (A; RB-07)
- Data lebih tua dari `stale_after_seconds` (default 120) → tampil "data tidak tersedia", bukan angka terakhir.
- **AC:** kamera ditutup / jaringan putus → status `unavailable` dalam ≤ 2 menit (U4, G1, G3).

### F-05 Notifikasi pelanggaran ke petugas area (B; RB-06, RB-09)
- WA ke petugas yang sedang bertugas di area lot itu (sesuai jadwal sif), berisi foto area, nama lot & blok, waktu, tautan lokasi.
- Petugas menandai *diterima* lalu *selesai*.
- Saat Mode Acara pun, notifikasi pelanggaran tetap hanya ke satpam patroli, bukan petugas gerbang (RB-14).
- **AC:** pesan berisi foto, lot, waktu, lokasi sampai ke petugas (U5).

### F-06 Notifikasi lot penuh (B; RB-11)
- Pesan teks ke petugas area saat lot berstatus `red`.
- **[Keputusan implementasi]** Tidak dikirim ulang sampai lot turun dari `red` lalu kembali `red` (laporan tidak mengatur pembatasan untuk notifikasi ini).

### F-07 Dashboard riwayat & rekap (C)
- Utilisasi per lot per jam & per hari, jam puncak, frekuensi pelanggaran per lot, waktu respons petugas.
- Periode peninjauan default 4 minggu, dapat diatur UPT K3L **[Laporan §5.2 Modul C]**.

### F-08 Konfigurasi (C)
- Kapasitas, poligon slot per kamera, slot reserved, ambang status & notifikasi.

### F-09 Mode Acara — pendaftaran & publikasi (RB-12, RB-13)
- UPT K3L mendaftarkan acara paling lambat H-3: nama, tanggal/jam, kantong terdampak, lokasi alternatif.
- Lokasi alternatif ditetapkan UPT K3L, bukan dipilih sistem. Lokasi di luar area kajian ditampilkan sebagai teks tanpa status slot.
- Web & layar menampilkan pengumuman sejak H-3; kalender acara publik.
- Hari H (mulai 2 jam sebelum acara sampai selesai): kantong terdampak berlabel "Area acara"; lot alternatif diurutkan dari slot kosong terbanyak **[Laporan §5.3]**.

### F-10 Peringatan dini acara (RB-14, RB-15)
- Saat okupansi kantong acara ≥ `event_warning_pct` (default 90%), WA ke petugas area **dan** petugas pos gerbang, dengan tombol/tautan konfirmasi diterima.
- Maksimal satu pesan per kantong per `event_warning_cooldown_minutes` (default 15).
- **AC:** pesan sampai ≤ 1 menit setelah ambang tercapai; tidak lebih dari satu pesan per 15 menit (U8).

### F-11 Laporan acara & laporan berkala (C)
- Laporan acara: jam tiap kantong mencapai ambang & penuh, okupansi lot alternatif, jumlah peringatan & waktu respons, (bila data portal ada) kendaraan masuk setelah kantong penuh **[Laporan §5.3]**.
- Laporan berkala untuk pimpinan.

### F-12 Prediksi okupansi saat tiba (Analitik, L3)
- Horizon 5–15 menit **[Laporan Tabel 3.13]**.
- Baseline: rata-rata historis pada jam & hari yang sama. Model regresi (mis. gradient boosting) hanya dipakai bila MAE-nya lebih baik dari baseline. Hari acara memakai rata-rata hari acara sebelumnya selama data belum cukup **[Laporan §6.2]**.
- Respons API wajib menyebut `method` (`baseline` | `model`) **[Keputusan implementasi]**.

## 6. Parameter Konfigurasi (dari Aturan Bisnis)

Semua nilai berikut berstatus **usulan** di laporan, jadi harus berupa konfigurasi, bukan konstanta di kode **[Keputusan implementasi]**.

| Kunci | Default | Sumber |
|---|---|---|
| `slot_overlap_threshold` | 0.5 | RB-03 |
| `slot_debounce_seconds` | 10 | RB-04 |
| `violation_minutes` | 3 | RB-06 |
| `stale_after_seconds` | 120 | RB-07 |
| `event_warning_pct` | 90 | RB-14 |
| `event_warning_cooldown_minutes` | 15 | RB-15 |
| `event_announce_days_before` | 3 | RB-12, §5.3 |
| `event_mode_lead_minutes` | 120 | §5.3 |
| `review_period_days` | 28 | §5.2 Modul C |
| `camera_heartbeat_seconds` | 15 | **[Keputusan implementasi]** (harus jauh di bawah `stale_after_seconds`) |

Status color boundaries (RB-05) diperlakukan sebagai konstanta kontrak (enum + rentang), bukan konfigurasi.

## 7. Kebutuhan Nonfungsional [Laporan §5.7 Tabel 5.6]

| Kode | Kebutuhan | Ukuran |
|---|---|---|
| N-01 | Akurasi deteksi per slot | F1 ≥ 0,80 siang hari |
| N-02 | Latensi lot → layar | ≤ 5 detik |
| N-03 | Data basi | "tidak tersedia" ≤ 2 menit setelah data terakhir |
| N-04 | Privasi | Pelat tidak dibaca; foto hanya untuk petugas & dihapus setelah notifikasi ditutup; web tanpa gambar kamera |
| N-05 | Keterbacaan layar | Terbaca 2–3 detik dari dalam mobil; warna selalu disertai angka |
| N-06 | Pembatasan notifikasi | Peringatan dini maks 1×/kantong/15 menit |
| N-07 | Kontrol akses | Konfigurasi & Mode Acara hanya UPT K3L; web publik tanpa login |
| N-08 | Keputusan pada manusia | Tidak menutup portal, tidak menolak kendaraan |

Tambahan **[Keputusan implementasi]**:

- **N-09 Idempotensi ingest:** observasi dan pelanggaran membawa ID unik dari detector; pengiriman ulang setelah jaringan pulih tidak menduplikasi data (G3).
- **N-10 Zona waktu:** semua timestamp di wire format UTC (RFC 3339, akhiran `Z`); tampilan di klien memakai `Asia/Jakarta`.
- **N-11 Ketersediaan:** uptime diukur untuk dimensi teknis keberlanjutan **[Laporan Tabel 6.9]**.

## 8. Arsitektur [Laporan §5.4, Tabel 5.3] + Monorepo [Keputusan implementasi]

### 8.1 Komponen

```
Kamera per blok ──► detector (Python, YOLO pretrained, pencocokan poligon, debounce, tracking)
                         │  HTTP ingest (kontrak OpenAPI)
                         ▼
                    api (REST + SSE + notifier worker) ──► PostgreSQL (+ ekstensi time series nanti)
                     │         │              │
                     │         │              └──► WhatsApp channel (adapter: library pilot / Business Platform)
                     │         ▼
                     │     web: publik (/), layar (/display/:id), dashboard (/admin)
                     ▼
               penyimpanan foto sementara (dihapus saat notifikasi ditutup)
```

Portal gerbang adalah sumber data **opsional** (butuh izin UPT K3L) **[Laporan §5.4]**.

### 8.2 Struktur monorepo [Keputusan implementasi]

```
markisha/
├── apps/
│   ├── api/            # TypeScript, Fastify: REST + SSE + notifier worker
│   └── web/            # Next.js (App Router): publik, layar, dashboard admin
├── services/
│   └── detector/       # Python (uv): YOLO + slot matching + violation tracking
├── packages/
│   └── contracts/      # SUMBER KEBENARAN: OpenAPI 3.1 + JSON Schema 2020-12 + hasil codegen
├── infra/
│   └── docker-compose.yml   # PostgreSQL untuk dev
├── docs/
│   ├── PRD.md
│   └── adr/
└── .github/workflows/
```

Alasan pilihan:

- **Contract-first**: tiga bahasa/runtime (TS API, TS web, Python detector) berbagi satu kontrak; tim bisa paralel setelah CORE-01.
- **OpenAPI 3.1** karena skemanya selaras dengan JSON Schema 2020-12, sehingga skema event non-HTTP (SSE, payload WA) bisa ditulis sekali dan direferensikan dari OpenAPI.
- **pnpm workspaces tanpa Turborepo** dulu; tambah build orchestrator bila build mulai lambat.
- **Fastify** karena berbasis JSON Schema untuk validasi request/response. **[Perlu verifikasi]** Ajv bawaan Fastify memakai draft-07 secara default; dukungan 2020-12 perlu konfigurasi Ajv tersendiri — dicek di tiket API.
- **Python detector** karena ekosistem YOLO ada di Python.

## 9. Model Data [Keputusan implementasi, diturunkan dari Laporan §3.8, §6.1]

| Entitas | Atribut kunci |
|---|---|
| `Lot` | `id` (slug, mis. `labtek-5`), `name`, `kind` (`faculty_lot` \| `event_pocket`), `location` (lat/lng), `capacity_official` (dari daftar UPT K3L), `is_active` |
| `Block` | `id`, `lot_id`, `name`, `camera_id` |
| `Camera` | `id`, `block_id`, `source` (rtsp/http/file), `last_seen_at`, `health` |
| `Slot` | `id`, `block_id`, `code`, `polygon` (array titik piksel), `is_reserved`, `reserved_label` |
| `SlotObservation` | `observation_id` (idempotency), `camera_id`, `slot_id`, `occupied`, `confidence`, `observed_at` |
| `LotSnapshot` (turunan) | `lot_id`, `total_slots`, `occupied`, `free`, `occupancy_pct`, `status`, `updated_at`, `is_stale`, `blocks[]` (status per blok), `prediction?` |
| `Incident` | `id`, `type` (`outside_marking` \| `lot_full` \| `event_early_warning`), `lot_id`, `block_id?`, `started_at`, `confirmed_at`, `status` (`open` \| `acknowledged` \| `resolved` \| `expired`), `photo_ref?`, `event_id?` |
| `Notification` | `id`, `incident_id`, `officer_id`, `channel` (`whatsapp`), `sent_at`, `delivered_at?`, `acknowledged_at?`, `resolved_at?` |
| `Officer` | `id`, `name`, `phone_e164`, `role` (`patrol` \| `gate`) |
| `ShiftAssignment` | `officer_id`, `lot_ids[]` atau `area_id`, `starts_at`, `ends_at` |
| `Event` | `id`, `name`, `starts_at`, `ends_at`, `affected_lot_ids[]`, `alternatives[]` (`{lot_id}` \| `{label, note}`), `announce_from`, `created_by` |
| `Display` | `id`, `name`, `lots[]` (`lot_id`, `direction`) |
| `Thresholds` | lihat §6 |
| `Prediction` | `lot_id`, `eta_minutes`, `predicted_free`, `method`, `generated_at` |

Catatan:

- `occupancy_pct` dihitung dari slot non-reserved yang datanya segar **[Keputusan implementasi; lihat Open Question OQ-2]**.
- Tidak ada kolom pelat nomor di skema mana pun (N-04).
- Foto disimpan sementara; `photo_ref` di-null-kan dan file dihapus saat notifikasi berstatus `resolved`/`expired` (RB-09).

## 10. Kontrak API (ringkas)

Detail lengkap ada di `packages/contracts/openapi/openapi.yaml` (dibuat di CORE-01). Prefix: `/api/v1`. Format JSON `snake_case`. Error: `application/problem+json` (RFC 9457). Paginasi: cursor. **[Keputusan implementasi]**

### 10.1 Publik (tanpa auth)

| Method | Path | Kegunaan | Rujukan |
|---|---|---|---|
| GET | `/health` | Health check | — |
| GET | `/public/lots` | Daftar `LotSnapshot` | F-03, F-04 |
| GET | `/public/lots/{lot_id}` | Detail lot + status per blok | F-03 |
| GET | `/public/lots/{lot_id}/prediction?eta_minutes=` | Prediksi saat tiba (5–15) | F-12 |
| GET | `/public/events?from=&to=` | Kalender acara | F-09 |
| GET | `/public/event-mode` | Acara aktif/terumumkan + lot alternatif terurut slot kosong | F-09 |
| GET | `/public/displays/{display_id}` | Payload layar (lot, arah, status) | F-03, RB-08 |
| GET | `/public/stream` | SSE: `lot.snapshot.updated`, `event_mode.updated` | N-02 |

### 10.2 Ingest (detector; `serviceAuth`)

| Method | Path | Kegunaan |
|---|---|---|
| GET | `/ingest/cameras/{camera_id}/config` | Poligon slot + ambang untuk kamera ini |
| POST | `/ingest/cameras/{camera_id}/observations` | Batch status slot (sudah di-debounce) + daftar track mobil tak cocok; juga berfungsi sebagai heartbeat. Idempotent via `observation_id` |
| POST | `/ingest/cameras/{camera_id}/violations` | `multipart/form-data`: metadata pelanggaran + foto JPEG. Idempotent via `(camera_id, track_id, started_at)` |

### 10.3 Aksi petugas (`officerActionToken`)

| Method | Path | Kegunaan |
|---|---|---|
| GET | `/officer/notifications/{notification_id}` | Detail notifikasi + URL foto bertanda tangan |
| POST | `/officer/notifications/{notification_id}/acknowledge` | Tandai diterima (K1, K10) |
| POST | `/officer/notifications/{notification_id}/resolve` | Tandai selesai (K5) |

### 10.4 Admin (`bearerAuth` + peran)

| Method | Path | Peran |
|---|---|---|
| POST | `/auth/login` (sementara) | semua peran dashboard |
| GET/POST, GET/PATCH/DELETE | `/admin/lots`, `/admin/lots/{lot_id}` | `upt_k3l` |
| GET/POST, PATCH/DELETE | `/admin/lots/{lot_id}/blocks`, `/admin/blocks/{block_id}` | `upt_k3l` |
| GET/POST, PATCH | `/admin/cameras`, `/admin/cameras/{camera_id}` | `system_admin` |
| GET, PUT | `/admin/blocks/{block_id}/slots` (ganti massal poligon) | `upt_k3l` |
| GET, PUT | `/admin/config/thresholds` | `upt_k3l` |
| GET/POST, GET/PATCH/DELETE | `/admin/events`, `/admin/events/{event_id}` | `upt_k3l` |
| GET/POST, PATCH/DELETE | `/admin/officers`, `/admin/shifts` | `head_security` |
| GET | `/admin/incidents` | `upt_k3l`, `head_security` |
| GET | `/admin/analytics/occupancy?lot_id=&from=&to=&granularity=hour\|day` | `upt_k3l` |
| GET | `/admin/analytics/imbalance?from=&to=` (K2) | `upt_k3l` |
| GET | `/admin/analytics/response-times?from=&to=` (K1, K5, K10) | `upt_k3l`, `head_security` |
| GET | `/admin/reports/events/{event_id}` | `upt_k3l` |
| GET | `/admin/reports/periodic?from=&to=` | `upt_k3l`, `leadership` |
| GET/POST, PATCH | `/admin/displays`, `/admin/displays/{display_id}` | `upt_k3l` |

### 10.5 Skema non-HTTP (JSON Schema)

- `events/lot-snapshot-updated` dan `events/event-mode-updated` (payload SSE).
- `messages/whatsapp-outbound` (payload ke adapter WA: jenis pesan, penerima, teks, foto opsional, tautan aksi).
- `ingest/slot-observation-batch`, `ingest/violation-report`.

## 11. Alur Utama [Laporan §5.5, §7.1]

**Hari biasa.** Pengemudi cek web/layar → pilih lot non-merah → bila tiba di lot penuh, buka web dari HP untuk rerouting → detector mendeteksi mobil di luar marka > N menit → petugas area dapat WA (foto + lokasi) → petugas tandai diterima & selesai → kejadian tercatat di dashboard.

**Mode Acara.** UPT K3L daftarkan acara (≥ H-3) → web/layar tampilkan pengumuman + kalender; tautan/QR web disebar bersama undangan → hari H: kantong berlabel "Area acara", lot alternatif terurut → kantong ≥ 90% → WA peringatan dini ke petugas area & pos gerbang (maks 1×/15 menit) → setelah acara, laporan acara di dashboard.

**Gangguan.** Kamera ditutup / jaringan putus → blok `unavailable` ≤ 2 menit → setelah pulih, data menyusul tanpa duplikasi.

## 12. AI/ML [Laporan §6.1–6.3, §6.7]

| Komponen | Metode | Data | Batas kelayakan (usulan laporan) |
|---|---|---|---|
| Deteksi kendaraan | YOLO pretrained (kelas mobil); fine-tune bila F1 < target | Frame lot ITB dianotasi manual (pagi/siang/sore/mendung); pembanding PKLot, CNRPark-EXT **[Perlu verifikasi lisensi]** | F1 ≥ 0,80 siang |
| Pencocokan slot | Overlap bbox–poligon ≥ ambang + debounce 10 dtk | Poligon digambar sekali per kamera | — |
| Pelanggaran | Track mobil tak cocok slot > N menit | Kejadian nyata/rekaman dianotasi | Recall ≥ 0,80 |
| Prediksi L3 | Baseline historis → regresi bila lebih baik | Riwayat okupansi pilot + jam, hari, jadwal kuliah, penanda hari acara | MAE < baseline (hold-out hari terakhir) |

Detector wajib menyimpan `confidence` per observasi; bila confidence di bawah ambang, blok ditandai tidak pasti (G2) **[Laporan Tabel 6.16]**.

## 13. KPI dan Telemetri yang Wajib Dicatat

Agar KPI laporan **[Laporan Tabel 5.7]** bisa dihitung, data berikut harus ada sejak MVP **[Keputusan implementasi]**:

| KPI | Rumus (laporan) | Field yang dibutuhkan |
|---|---|---|
| K1 | Median (`acknowledged_at` − waktu kejadian) | `Incident.started_at`, `Notification.acknowledged_at` |
| K2 | Simpangan baku populasi okupansi antarlot per interval | `LotSnapshot` historis per interval (mis. 5 menit) |
| K3 | F1 vs anotasi | Ekspor observasi + `confidence` |
| K4 | % kedatangan dapat slot di lot yang tampil tersedia | **[Perlu verifikasi]** butuh data kedatangan per lot; belum ada sumbernya di desain |
| K5 | Median (`resolved_at` − `acknowledged_at`) | `Notification` |
| K6 | Latensi | `observed_at` detector vs waktu publish SSE |
| K7 | Likert sebelum/sesudah | Di luar sistem (kuesioner) |
| K8 | Pelanggaran/hari | `Incident` tipe `outside_marking` (divalidasi sampel manual) |
| K9 | Laporan tersedia tiap minggu & acara | Log pembuatan laporan |
| K10 | Ambang 90% tercapai → diterima petugas gerbang | `Incident.started_at` (`event_early_warning`), `Notification.acknowledged_at` |
| K11 | Mobil masuk kantong acara setelah merah | **[Perlu verifikasi]** kamera per blok tidak menghitung kendaraan masuk; laporan menyebut observasi di pintu kantong atau log kamera |

## 14. Pengujian [Laporan Tabel 5.8, 6.16]

U1 akurasi per slot · U2 deteksi pelanggaran · U3 latensi · U4 data basi · U5 notifikasi WA · U6 uji lapangan KPI · U7 simulasi Mode Acara · U8 peringatan dini · G1 kamera ditutup (wajib) · G2 cahaya sore/malam · G3 jaringan putus 5 menit (wajib) · G4 oklusi mobil paralel.

Tambahan **[Keputusan implementasi]**: contract test di CI (lint OpenAPI, validasi semua `examples` terhadap skema, generated code harus sinkron).

## 15. Privasi dan Keamanan

- Tidak ada pembacaan maupun penyimpanan pelat nomor (N-04).
- Web publik tidak pernah menerima gambar kamera.
- Foto pelanggaran: disimpan sementara, diakses lewat URL bertanda tangan berumur pendek, dihapus saat notifikasi ditutup (RB-09).
- **Celah yang perlu diakui:** foto yang sudah terkirim lewat WhatsApp tetap ada di HP petugas; penghapusan di server tidak menghapus salinan itu. Perlu kebijakan dari UPT K3L/Direktorat TI **[Perlu verifikasi]**.
- Nomor HP petugas adalah data pribadi: hanya peran `head_security`/`upt_k3l` yang bisa melihat.
- Token kamera per perangkat, dapat dicabut.

## 16. Rencana Tiket (Epic → tiket awal) [Keputusan implementasi]

| Tiket | Isi | Bergantung pada |
|---|---|---|
| **CORE-01** | Setup monorepo & kontrak API (OpenAPI/JSON Schema), codegen, contract CI | — |
| CORE-02 | Skema DB + migrasi, seed lot sampel | CORE-01 |
| API-01 | Ingest + perhitungan `LotSnapshot` + stale detection + SSE | CORE-02 |
| DET-01 | Detector: YOLO + poligon + debounce + kirim observasi | CORE-01 |
| DET-02 | Tracking mobil tak cocok + laporan pelanggaran + foto | DET-01 |
| WEB-01 | Web publik + halaman layar | CORE-01 (mock dari examples) |
| NOTIF-01 | Adapter WA + aksi petugas + routing per sif | API-01 |
| ADM-01 | Dashboard: konfigurasi lot/slot/poligon/ambang | CORE-02 |
| ADM-02 | Dashboard analitik + laporan berkala | API-01 |
| EVT-01 | Mode Acara end-to-end + laporan acara | ADM-01, NOTIF-01 |
| ML-01 | Prediksi baseline → model | data pilot |
| QA-01 | U1–U8, G1–G4 | semua |

## 17. Asumsi, Risiko, dan Open Questions

### 17.1 Risiko implementasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Library WhatsApp tidak resmi untuk pilot **[Laporan Tabel 5.3]** melanggar ketentuan WhatsApp | Nomor diblokir, notifikasi berhenti | Channel di balik adapter; uji dengan nomor khusus; migrasi ke WhatsApp Business Platform **[Perlu verifikasi biaya & persetujuan]** |
| Izin kamera UPT K3L belum ada | Tidak ada data lapangan | Pemasangan sementara / rekaman pendek berizin; detector bisa membaca file video |
| Lot tanpa marka jelas, mobil miring memakan 2 slot **[Laporan Tabel 3.10]** | Akurasi turun | Poligon dikalibrasi per kamera; laporkan F1 per kondisi |
| Herding ke lot yang tampil kosong **[Laporan §3.9]** | Overshoot | Tampilkan prediksi saat tiba & timestamp |
| Data pilot pendek | L3 lemah | Baseline historis; nyatakan keterbatasan |

### 17.2 Open Questions (default sementara dipakai sampai diputuskan)

| ID | Pertanyaan | Default sementara |
|---|---|---|
| OQ-1 | Satu blok basi, blok lain segar: lot ditampilkan bagaimana? | Lot menampilkan angka dari blok segar dengan `is_partial: true` dan label "sebagian data tidak tersedia"; seluruh blok basi → `unavailable` |
| OQ-2 | Slot reserved (dekan/wakil dekan) dihitung dalam kapasitas publik? | Tidak dihitung |
| OQ-3 | Autentikasi dashboard: SSO ITB atau akun lokal? | Akun lokal + JWT, di balik abstraksi |
| OQ-4 | Konfirmasi petugas lewat tautan atau balasan pesan WA? | Tautan aksi bertanda tangan |
| OQ-5 | Siapa mengisi jadwal sif petugas & seberapa sering berubah? | Kepala satpam lewat dashboard **[Laporan: belum diwawancarai]** |
| OQ-6 | Retensi riwayat okupansi | Simpan seluruh masa pilot; agregat per 5 menit |
| OQ-7 | Pengukuran K4 dan K11 | Belum ada sumber data; dicatat sebagai keterbatasan |
| OQ-8 | Notifikasi lot penuh: aturan pengiriman ulang | Kirim saat transisi ke `red` saja |
