# Markisha: konteks untuk Claude Code

Sistem parkir cerdas lot fakultas ITB Ganesha (tugas besar KS5102, kluster Smart Building #7).
Kebutuhan ada di `docs/PRD.md`, keputusan arsitektur di `docs/adr/`. Laporan tugas besar adalah
sumber utama PRD; penanda **[Laporan §x]** di PRD menunjuk bagiannya.

## Struktur dan alur data

```
video/kamera → services/detector (Python, YOLO26m ONNX) → apps/api (Fastify, Postgres)
                                                            ├→ apps/web: / (publik), /display/:id (layar), /admin (dashboard)
                                                            └→ notifikasi Telegram ke satpam (dicatat bila token kosong)
```

- `packages/contracts` adalah sumber kebenaran semua payload (OpenAPI 3.1 + JSON Schema 2020-12).
  Perubahan kontrak: ikuti "How to change the contract" di README, lalu `pnpm contracts:check`.
- API memakai Postgres saat `DATABASE_URL` diset, dan in-memory untuk dev tanpa database. Poligon slot
  tersimpan di database, jadi editan dashboard bertahan setelah restart. `push-slots` hanya untuk seed
  awal, dan `run` tidak menimpa poligon yang sudah disimpan.

## Detector (`services/detector/src/markisha_detector/`)

| File | Isi |
|---|---|
| `yolo26.py` | Model YOLO26m ONNX (head NMS-free) di onnxruntime: letterbox 640 di tengah, RGB 0–1, ambang skor 0,15, kelas car/bus/truck |
| `geometry.py` | Luas poligon, clipping poligon ke kotak, `overlap_ratio` (RB-03), `box_cover`, IoU |
| `worker.py` | Satu thread per kamera: putar klip real time, deteksi tiap `detect_interval_seconds`, debounce slot (RB-04), lacak mobil di luar marka dalam `violation_zones` (RB-06), kirim observasi dan pelanggaran, gambar overlay |
| `calibrate.py` | Poligon demo otomatis dari mobil yang diam di ≥20% frame sampel |
| `stream.py` | Server JPEG/MJPEG di 127.0.0.1:8010, diproksikan web di `/admin/kamera-stream/{camera_id}` |
| `api.py` | Klien HTTP ke API (ingest dan login admin) |
| `demo.py`, `demo/cameras.json` | Klip mana diputar sebagai kamera blok mana, zona pelanggaran, area yang dikecualikan |
| `cli.py` | `fetch-model`, `prepare-samples`, `calibrate`, `run`, `validate-sample` |

Model `models/yolo26m.onnx` (AGPL-3.0) dan klip demo `samples/*.mp4` ikut di-commit, jadi detector langsung bisa dijalankan setelah clone.

## Perintah

```bash
pnpm install
cd services/detector && uv sync && uv run pytest -q
```

Hanya bila model atau klip demo perlu dibuat ulang (nama file klip ada di `demo/cameras.json`):

```bash
cd services/detector
uv run markisha-detector fetch-model    # ekspor YOLO26m ke ONNX lewat `uv tool run` (torch tidak masuk venv)
uv run markisha-detector prepare-samples --src-dir "<folder unduhan klip>"
uv run markisha-detector calibrate        # menulis demo/slots/*.json (di-commit)
```

```bash
pnpm --filter @markisha/api start          # API :3001
cd services/detector && uv run markisha-detector run   # detector + stream :8010
pnpm --filter web dev                      # web :3000, login dashboard k3l / markisha-demo
```

CCTV dengan overlay slot ada di `/admin/kamera`; halaman Kalibrasi memuat frame asli kamera dari detector.
Web memverifikasi JWT sendiri untuk stream ini, jadi `MARKISHA_AUTH_SECRET` web harus sama dengan API.

Tes: `pnpm --filter @markisha/api test`, `pnpm --filter @markisha/web test`, `pnpm --filter web build`,
`uv run pytest` di `services/detector`.

## Aturan yang tidak boleh dilanggar

- Tidak ada pembacaan atau penyimpanan pelat nomor (N-04); `contracts:validate` menolak field bernama plate/nopol/license.
- Web publik dan layar tidak boleh menerima gambar kamera; CCTV hanya di dashboard untuk `upt_k3l` dan `system_admin`.
- Sistem tidak menutup portal dan tidak menolak kendaraan; keputusan tetap di manusia (N-08).
- Nilai ambang (overlap 0,5, debounce 10 dtk, pelanggaran 3 menit, data basi 120 dtk) adalah konfigurasi
  dari API (`GET /ingest/cameras/{id}/config`), bukan konstanta di kode.
- Teks antarmuka dalam bahasa Indonesia; kode, komentar, dan pesan commit dalam bahasa Inggris (gaya repo).

## Keterbatasan detector saat ini (bahan brainstorming)

1. Mobil jauh dan kecil sering tidak terdeteksi (input 640; YOLO26m sekitar 300 ms per frame di CPU laptop 16 core, jadi deteksi tiap 2 detik per kamera). Ide: tiling/SAHI pada bagian atas frame, atau model input lebih besar.
2. Poligon demo dibuat dari kotak deteksi, sehingga slot yang selalu kosong tidak pernah muncul (klip Aula Barat hanya menghasilkan 4 slot). Kotak yang tumpang tindih dengan kotak lebih kuat dibuang agar tidak ada slot hantu. Ide: gambar manual di halaman Kalibrasi, atau turunkan dari garis marka.
3. Pelacak masih IoU sederhana. Ide: ByteTrack/centroid tracking agar ID stabil saat oklusi (G4).
4. Belum ada skrip evaluasi F1 per slot (KPI K3, target ≥ 0,80). Ide: ekspor frame, anotasi, bandingkan dengan status slot.
5. Belum ada penanda confidence rendah per blok (G2: cahaya sore/malam).
6. Fine-tune hanya bila F1 di bawah target; PKLot/CNRPark sebagai pembanding (cek lisensi dulu).
7. Hybrid: deteksi objek untuk pelanggaran, klasifikasi per slot untuk okupansi yang tahan oklusi.

## Proses tim

- Satu PR per tiket Jira (proyek SCRUM); setelah merge tambahkan baris di `docs/delivery-log.md` dan label `artifact`.
- Keputusan arsitektur baru ditulis sebagai ADR berikutnya di `docs/adr/`.
