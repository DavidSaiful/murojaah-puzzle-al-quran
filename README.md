# Ruang Latihan Ibadah Digital

Aplikasi latihan hafalan Al-Quran, Sholat, dan Manasik Haji interaktif berbasis Next.js App Router, TypeScript, Tailwind CSS, serta penyimpanan skor/sesi ke Google Drive menggunakan OAuth 2.0.

## Konfigurasi Awal (Lokal)

1. Salin `.env.example` menjadi `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Isi variabel lingkungan berikut dari Google Cloud Console (OAuth 2.0 Client ID tipe *Web application*):
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/callback/google`
   - `GOOGLE_DRIVE_FOLDER_ID` (ID folder Google Drive tujuan penyimpanan JSON)
3. Pastikan Authorized Redirect URI di Google Cloud Console menyertakan `http://localhost:3000/api/auth/callback/google`.
4. Jalankan server lokal:
   ```bash
   npm run dev
   ```

## Otorisasi Google Drive (Mendapatkan Refresh Token)

Aplikasi ini menyimpan token secara lokal di `.tokens.json` (otomatis dibuat saat otorisasi berhasil) dan memprioritaskan `GOOGLE_REFRESH_TOKEN` jika diset di environment variable.

1. Pastikan server lokal berjalan (`npm run dev`).
2. Buka browser dan akses:
   ```
   http://localhost:3000/api/auth/google
   ```
3. Login dengan akun Google Anda dan setujui izin akses Google Drive (`drive.file`).
4. Setelah berhasil, Anda akan diarahkan kembali ke `/` dan file `.tokens.json` berisi `refresh_token` akan tersimpan di root proyek.

> **Catatan keamanan:** Jangan commit `.env.local` maupun `.tokens.json` ke repositori Git.

## Notifikasi Rekaman ke Telegram (Opsional)

Untuk mengirim hasil rekaman bacaan ayat ke Telegram:

1. Buat bot baru melalui `@BotFather` di Telegram dan salin tokennya ke `TELEGRAM_BOT_TOKEN`.
2. Dapatkan ID chat/grup tujuan dan isi ke `TELEGRAM_CHAT_ID` (tambahkan bot ke grup terlebih dahulu jika tujuan berupa grup).
3. Tambahkan kedua variabel tersebut ke `.env.local` (lokal) dan **Vercel Environment Variables** (production). Jangan commit token ke GitHub.

## Konfigurasi Deployment Vercel

Karena filesystem serverless Vercel bersifat *read-only*, penyimpanan token menggunakan `.tokens.json` tidak bertahan antar-invocation di production. Gunakan environment variable `GOOGLE_REFRESH_TOKEN`:

1. Jalankan otorisasi di lokal terlebih dahulu (langkah di atas), lalu salin nilai `refresh_token` dari `.tokens.json`.
2. Tambahkan Redirect URI production ke Google Cloud Console, misalnya:
   ```
   https://<domain-anda>.vercel.app/api/auth/callback/google
   ```
3. Di **Vercel Dashboard → Project Settings → Environment Variables**, tambahkan:
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REDIRECT_URI=https://<domain-anda>.vercel.app/api/auth/callback/google`
   - `GOOGLE_DRIVE_FOLDER_ID`
   - `GOOGLE_REFRESH_TOKEN=<refresh_token_dari_.tokens.json>`
4. Redeploy proyek di Vercel.

## Audio Lagu Islami (Fitur Bonus)

File audio untuk halaman `/bonus` diletakkan di folder `public/audio/lagu/` dengan ketentuan:
- Format file: `.mp3` atau `.mpeg`
- Penamaan file: gunakan format *slug* huruf kecil tanpa spasi (misalnya `ya-habibal-qalbi.mp3`, `deen-assalam.mp3`) sesuai nilai `audioUrl` pada `data/lagu-islami.json`.
