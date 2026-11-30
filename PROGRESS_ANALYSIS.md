# ReHolz HRIS — Analisa Segmen & Progress Perbaikan

Dokumen ini mencatat seluruh hasil analisa teknis per segmen kode, akar masalah yang ditemukan, pengecekan konfigurasi, serta daftar setiap perubahan (sekecil apa pun) untuk menjaga transparansi dan kontinuitas pengerjaan.

---

## Ringkasan Pengecekan Khusus (Report Only)

### 1. Audit Akun / Email Supabase (Req #12 — Laporan Saja, Tanpa Tindakan)
- **Temuan pada codebase**:
  - `index.html` (`RH_FALLBACK_SUPABASE_URL`): `https://qfnlnaaamgbdfpapalvc.supabase.co`
  - `index.html` (`RH_FALLBACK_SUPABASE_KEY`): JWT `anon` public key dengan payload `{"iss":"supabase","ref":"qfnlnaaamgbdfpapalvc","role":"anon",...}`.
  - Tidak ada email pemilik akun Supabase, kredensial login dashboard Supabase, maupun `service_role` key yang tersimpan di file mana pun dalam repositori ini (client maupun `server.js`/`sw.js`). Yang ada di kode hanya project reference `qfnlnaaamgbdfpapalvc` + public `anon` key.

### 2. Ketergantungan AI Studio (Req #13)
- Seluruh file (`/index.html`, `/sw.js`, `/server.js`, `/manifest.webmanifest`) bebas dari ketergantungan runtime ke `ai.studio` / `aistudio` dan tetap kompatibel standalone (termasuk GitHub Pages dengan path relatif `./`).

---

## Analisa Per Segmen & Akar Masalah

### Segmen A — Rekap Absensi: Kartu & Detail "Belum Clock In" (Req #2)
- **Lokasi**: `index.html` — `attMonSummary`, `fetchAttendanceMonitoring`, `showAttendanceMetricDetail('noIn')`.
- **Akar Masalah**:
  1. `showAttendanceMetricDetail('noIn')` menggunakan filter ketat `String(r.date || '') < today` sehingga ketika pengguna memilih tanggal **hari ini** atau rentang tanggal yang berakhir hari ini, seluruh baris hari ini terbuang dan muncul pesan `"Tidak ada data pada rentang tanggal ini."`.
  2. `attMonSummary` menyisakan `noIn = null` (`—`) apabila respons `hr_get_attendance_monitoring` belum membawa angka `no_clock_in`, padahal detail `Belum Clock In` bisa dihitung langsung dari `hr_get_attendance_summary` untuk rentang `[from .. to]` (`<= today`) bagi hari kerja terjadwal (`expected_workday === true || expected_workday === 1`) yang belum memiliki `has_clock_in` dan tidak sedang `time_off_code`.
- **Rencana Perbaikan**:
  - Ubah filter tanggal menjadi inklusif hingga tanggal dipilih & `<= today` (`d >= from && d <= to && d <= today`).
  - Saat `attMonSummary(...).noIn == null`, otomatis muat `hr_get_attendance_summary` untuk `[from, to]`, hitung `noIn` secara akurat, simpan di `attMonitorState.noInDetailRows`, dan perbarui kartu `#rkAttMetric_noIn`.

### Segmen B — Dashboard Utama Approver vs Superadmin (Req #3)
- **Lokasi**: `index.html` — `desktopPageAllowed`, `renderDash`, `paintDash`, `workforceColor`.
- **Akar Masalah**:
  1. Pada `paintDash`, `collectCounts` memanggil label Inggris `['Permanent', 'Contract', 'Outsourcing', 'Intern', 'Not set']`, sedangkan `normEmployment` mengembalikan label Indonesia `['Tetap', 'Kontrak', 'Alih Daya', 'Magang', 'Belum diisi']`, dan `workforceColor` tidak menangani `'tetap'`. Akibatnya komposisi status karyawan pada dashboard selalu bermasalah.
  2. Untuk role `KARYAWAN` + `S.approver` (`isDesktopApprover()`), bila RPC `hr_get_employee_directory_summary` dibatasi di backend/mengembalikan `null`, `dashCache.employeeList` kosong sehingga panel dashboard Approver tidak sama dengan Superadmin.
- **Rencana Perbaikan**:
  - Samakan label & warna status kerja ke `['Tetap', 'Kontrak', 'Alih Daya', 'Magang', 'Belum diisi']` dan tambahkan kondisi `l === 'tetap'` di `workforceColor`.
  - Tambahkan fallback bersih pada `renderDash` (`api('getKaryawanSummary', [S.user.role])` lalu `api('getTeamActivity', [todayISO()])`) bila `hr_get_employee_directory_summary` mengembalikan `null`, sehingga tampilan `#rkp-dash` Approver identik dengan Superadmin (menu sidebar lain tetap mengikuti hak akses role masing-masing).

### Segmen C — Pembersihan Dashboard Placeholder Lama & Akun Hardcoded (Req #4 & #9)
- **Lokasi**: `index.html` — `#desktopSidebar`, `#desktopTopbar`, 3 `.desktop-only-block` di `#s-home`, option statis `#admKaryawan`, nilai default `#homeAva`/`#homeName`/`#akunAva`/`#akunName`/`#akunPos`/`#akunOrg`, CSS `.desktop-*`/`.d-*`/`.rh-placeholder-*`, fungsi `syncDesktopNav` & `showHrPlaceholder`.
- **Akar Masalah**:
  - Elemen legacy tersebut menyimpan nama dummy (`Samsul Hariyadi`, `SH`, `DIANA ANITA SARI`, `NATHANIA DEVI K`), menu placeholder usang, serta teks panduan panjang yang tidak diperlukan. Pada kondisi transisi/fallback CSS atau navigasi tertentu, halaman lama ini sempat muncul sesaat.
- **Rencana Perbaikan**:
  - Hapus seluruh markup `#desktopSidebar`, `#desktopTopbar`, `.desktop-only-block`, option karyawan statis pada `#admKaryawan`, CSS terkait (dengan tetap mempertahankan CSS `.tic` milik `#tabbar` mobile), fungsi `syncDesktopNav` / `showHrPlaceholder`, serta teks panduan berlebih (`UI Clean`).

### Segmen D — Akses Menu Pengajuan Reimbursement untuk Superadmin (Req #6)
- **Lokasi**: `index.html` — `rhIsHybridUser()`, `loadReimbursementPage()`, `submitReimbursementRequest()`, `headerTitles.reimbursementRequest`.
- **Akar Masalah**:
  - `rhIsHybridUser()` hanya mengecek `kode === 'HYBRID'` sehingga `SUPERADMIN` terblokir di mobile maupun desktop saat membuka pengajuan reimbursement.
- **Rencana Perbaikan**:
  - Izinkan `role === 'SUPERADMIN'` selain `HYBRID` (tetap memblokir `ADMIN` read-only), serta perbarui pesan info/error & judul agar mencerminkan akses `Hybrid & Superadmin`.

### Segmen E — Lonceng Notifikasi Desktop Tab "Untuk Anda" (Req #7)
- **Lokasi**: `index.html` — `RH_NOTIF_STATE`, `markAllMyNotificationsReadUi`, `setDeskNotifTab`, `renderDeskNotifications`, `Object.assign(window, ...)`.
- **Akar Masalah**:
  1. `renderDeskNotifications` memanggil `reimbursementRequestIsPending` dan `localNotifs`, tetapi keduanya belum di-export ke `window` dari `<script type="module">`, sehingga memicu `ReferenceError` dan menampilkan `"Notifikasi tidak dapat dimuat. Silakan coba lagi."`.
  2. `RH_NOTIF_STATE.desktopAt` ikut diperbarui oleh aksi mobile (`markAllMyNotificationsReadUi`), dan membuka lonceng desktop pada tab default `approvals` langsung mengisi `desktopUser` tanpa pernah memuat tab `personal`. Saat tab `Untuk Anda` diklik, dianggap `fresh === true` dan menampilkan daftar kosong.
- **Rencana Perbaikan**:
  - Export `reimbursementRequestIsPending` dan `localNotifs` ke `window`.
  - Tambahkan flag `RH_NOTIF_STATE.desktopPersonalLoaded` (reset saat ganti user/logout/invalidasi) agar tab `Untuk Anda` selalu memuat data notifikasi personal dengan benar.

### Segmen F — Semua Pending Approval: Kolom Jenis / Detail (Req #8)
- **Lokasi**: `index.html` — `paintPendingTrackingRows`, filter pencarian pending tracking, pure helpers.
- **Akar Masalah**:
  - Data masih menampilkan teks lama `"Surabaya dan sekitarnya"` / `"Surabaya & sekitarnya"` atau marker internal `[[RH...]]`, serta tidak membedakan secara tegas antara `Dinas Luar`, `Standby`, dan `Piket`.
- **Rencana Perbaikan**:
  - Buat pure helper `rhFormatPendingTrackingDisplay(row)` untuk:
    - Mengubah `Surabaya dan sekitarnya` / `Surabaya & sekitarnya` / kode area lama menjadi `Area Sekitar`.
    - Membersihkan token internal `[[RHAREA=...]]`, `[[RHATT=...]]`, `[[RHMODE=...]]`.
    - Menampilkan pembeda tegas pada kolom Jenis / Detail: `Presensi · Dinas Luar`, `Presensi · Standby`, dan `Presensi · Piket`.
  - Tambahkan unit test di `/tests/pure-logic.test.mjs`.

### Segmen G — Menu Menonaktifkan Karyawan (Mobile & Desktop) (Req #10)
- **Lokasi**: `index.html` — `#ovDeactivateModal`, `.rh-deactivate-*`, `rhNormalizeDeactivateReason`, `bindDeactivateModalEvents`, `karDeactivate`, `api('hrDeactivate')`.
- **Akar Masalah**:
  - Modal penonaktifan hanya memiliki satu textarea alasan, belum memiliki input **Tanggal Nonaktif** dan dropdown **Keterangan** (`Mengundurkan diri`, `Habis Kontrak`, `PHK`, `Lainnya`) + field **Note**.
- **Rencana Perbaikan**:
  - Tambahkan field `#rhDeactivateDate` (`<input type="date">`, default hari ini Jakarta), `#rhDeactivateCategory` (`<select>` dengan 4 opsi tersebut), dan pertahankan `#rhDeactivateReason` sebagai **Note**.
  - Perbarui `rhNormalizeDeactivateReason` (tetap backward-compatible untuk argumen string tunggal maupun objek `{ date, category, note }`) serta kirim payload lengkap + fallback kompatibel ke RPC `hrDeactivate`.

### Segmen H — Optimasi & Pemulihan Data/Gambar Setelah Reboot -> Refresh Data (Req #11 & #14)
- **Lokasi**: `index.html` (`rhWarmPhotoRows`, `prewarmSemiStaticData`, `refreshAppData`, `rebootApplication`, `runReleaseUpgradeGate`, `enterApp`) & `sw.js`.
- **Akar Masalah**:
  1. `rhWarmPhotoRows` hanya memakai 2 worker dan di dalam chunk 8 item menunggu foto satu per satu secara sekuensial (`for ... await rhPhotoStableValue(...)`), membuat pemulihan foto lambat.
  2. `rebootApplication()` menghapus `localStorage` release key sehingga setelah reload `RH_RELEASE_UPGRADE_ACTIVE` bernilai `false` dan `enterApp()` melewatkan prewarm data & foto semi-statis.
  3. `sw.js` saat `activate` melakukan `client.navigate()` paksa meski halaman aktif sudah memakai versi terbaru.
- **Rencana Perbaikan**:
  - Tingkatkan `rhWarmPhotoRows` menjadi 4 worker paralel dengan `Promise.all` per batch dan pastikan error/URL lambat tidak menghambat batch lain.
  - Tandai query `__reh_reboot` di `runReleaseUpgradeGate()` -> bersihkan URL dengan `history.replaceState` -> simpan flag sementara `sessionStorage.rh_just_rebooted = '1'` agar login berikutnya langsung menjalankan `prewarmSemiStaticData({ force: true })`.
  - Sinkronkan versi cache SW ke `v82-hris-fixes` (`v14.9.5-hris-fixes`) dan hindari reload paksa bila URL client sudah bersih & up-to-date.

### Segmen I — Kamera Absensi iPhone & Viewport / Top Blur PWA iOS (Req #15 & #16)
- **Lokasi**: `index.html` — `.cam-wrap`, `#attStep2`, `#s-att`, `.topbar`, `.splash-wrap`, `#s-login`, `@media (display-mode: standalone)`, `body::before`.
- **Akar Masalah**:
  1. Sesuai screenshot iPhone: `<video id="attVideo">` tidak diposisikan `position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;` dengan container tinggi terukur (`clamp(270px, 46dvh, 430px)`), sehingga rasio video native terpotong di bagian atas kotak hitam sementara elips & label berada di bawahnya. Selain itu `#attStep2` kekurangan padding bawah untuk menghindari floating toolbar Safari iOS yang menutupi `#faceRecognitionInfo` dan `#kirimHint`.
  2. Mode PWA `apple-mobile-web-app-status-bar-style="black-translucent"` membuat konten atau blur topbar menembus ke area status bar / notch iPhone saat di-scroll atau saat `display-mode: standalone`, serta penggunaan `vh` murni membuat skala kurang proporsional di beberapa ukuran layar iPhone.
- **Rencana Perbaikan**:
  - Posisikan `.cam-wrap` sebagai relative frame berdimensi adaptif `clamp(270px, 46dvh, 430px)` dan `.cam-wrap video` `position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;` + z-index berlapis (`.ellipse`, `.cam-status`, `.cam-logo-overlay`, `.cam-override`).
  - Tambahkan padding bawah ekstra pada `#attStep2` (`calc(120px + env(safe-area-inset-bottom))`) agar tombol Kirim & hint status selalu bebas dari floating bar Safari/iOS.
  - Tambahkan safe-area backdrop pada status bar iOS (`.topbar` / `body::before` di `display-mode: standalone`), gunakan `env(safe-area-inset-top/bottom/left/right)`, `100dvh`, dan `clamp(...)` untuk penskalaan PWA yang proporsional dan stabil di seluruh viewport iPhone maupun desktop.

---

## Log Perubahan Kode (Sesuai Permintaan: Semua Ubahan Dilaporkan)

### 1. `/index.html`
1. **Release Marker & Meta**:
   - `<meta name="reholz-release">` dan `<meta name="app-release">` diperbarui menjadi `v14.9.5-hris-fixes`; konstanta `RH_HTML_RELEASE = 'v14.9.5-hris-fixes'` dan `RH_DISPLAY_VERSION = 'v14.9.5'`.
   - `<meta name="apple-mobile-web-app-status-bar-style">` diubah dari `black-translucent` menjadi `default` agar konten/topbar tidak menembus area notch/status bar iPhone.
2. **Pembersihan Dashboard Placeholder Lama & Akun Hardcoded**:
   - Menghapus elemen markup `#desktopSidebar`, `#desktopTopbar`, 3 kartu `.desktop-only-block` di `#s-home`, daftar `<option>` karyawan statis di `#admKaryawan`, serta CSS legacy `#desktopSidebar`, `#desktopTopbar`, `.d-*`, `#dNotifDot`, dan `.desktop-only-block` (dengan mempertahankan CSS `.tic` yang dipakai `#tabbar` mobile).
   - Mengganti placeholder identitas lama (`Samsul Hariyadi`, `SH`, `DIANA ANITA SARI`, `NATHANIA DEVI K`) menjadi nilai netral (`—`).
   - Menghapus fungsi legacy `syncDesktopNav`, `showHrPlaceholder`, serta referensi ke `$('dWelcomeSub')`, `$('dInboxBadge')`, dan `$('dNotifDot')`.
3. **Kamera Absensi iPhone & PWA Viewport Dinamis**:
   - `.cam-wrap` ditingkatkan menggunakan `height: clamp(270px, 46dvh, 430px)`, `min-height: 270px`, `max-height: 54dvh`, dan `.cam-wrap video` dipaksa `position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;` agar feed kamera mengisi penuh bingkai secara proporsional tanpa terpotong ke atas atau menyisakan ruang hitam di bawah.
   - `applyUiConfig()` menghapus inline `width`/`height` elips dan `.ellipse` memakai `width: min(62%, 220px); height: min(74%, 285px); z-index: 3` sehingga tetap proporsional di semua layar iPhone.
   - `#attStep2` diberi `padding-bottom: calc(120px + env(safe-area-inset-bottom))` dan `.topbar.red .back` tidak lagi memakai `backdrop-filter: blur(8px)`.
   - Ditambahkan aturan `@media all and (display-mode: standalone)` (`body::before` safe-area hijau `#007850` setinggi `env(safe-area-inset-top)`, `#s-home` memakai `padding-top: env(safe-area-inset-top)`, penonaktifan `backdrop-filter` di `.topbar`, dan padding `env(safe-area-inset-*)` + `100dvh` di `.scr`, `#s-login`, dan `.tabbar`).
4. **Menu Menonaktifkan Karyawan (Desktop & Mobile)**:
   - `#ovDeactivateModal` diperbarui dengan field **Tanggal Nonaktif** (`#rhDeactivateDate`, default hari ini Jakarta), **Keterangan** (`#rhDeactivateCategory`: `Mengundurkan diri`, `Habis Kontrak`, `PHK`, `Lainnya`), serta mempertahankan **Note** (`#rhDeactivateReason`).
   - `rhNormalizeDeactivateReason` kini memvalidasi `{ date, category, note }` (sambil tetap kompatibel dengan input string tunggal), `karDeactivate()` dan `bindDeactivateModalEvents()` menyatukan modal ini untuk mobile maupun desktop, dan `api('hrDeactivate')` mengirim `p_deactivated_at` & `p_reason_category` dengan fallback progresif ke parameter RPC lama jika fungsi SQL di backend belum memiliki parameter baru.
5. **Pengajuan Reimbursement untuk Superadmin (Desktop & Mobile)**:
   - `rhIsHybridUser()`, `loadReimbursementPage()`, `submitReimbursementRequest()`, `TITLES.reimbursementRequest`, dan `headerTitles.reimbursementRequest` kini mengizinkan role `SUPERADMIN` selain karyawan bertipe `HYBRID` (tetap memblokir `ADMIN` read-only).
6. **Lonceng Notifikasi Desktop — Tab "Untuk Anda"**:
   - Mengekspor `reimbursementRequestIsPending`, `localNotifs`, dan `rhFormatPendingTrackingDisplay` ke `window`.
   - Menambahkan `RH_NOTIF_STATE.desktopPersonalLoaded` (direset saat ganti user/logout/`resetRuntimeState`) serta guard pada `markAllMyNotificationsReadUi`, `setDeskNotifTab`, dan `renderDeskNotifications` agar tab **Untuk Anda** selalu dimuat dengan benar dan tidak dianggap `fresh` sebelum data personal benar-benar terambil.
7. **Dashboard Utama Approver == Superadmin**:
   - Menambahkan fallback di `renderDash()` ke `api('getKaryawanSummary', [curRole])` apabila `hr_get_employee_directory_summary` mengembalikan `null` untuk akun Approver (`KARYAWAN` + `S.approver`), sehingga panel & statistik `#rkp-dash` Approver tampil identik dengan Superadmin (sementara menu sidebar lain tetap dibatasi sesuai role).
   - Menyamakan label `statusRows` / `levelRows` di `paintDash` ke `['Tetap', 'Kontrak', 'Alih Daya', 'Magang', 'Belum diisi']` dan menambahkan kondisi `'tetap'` di `workforceColor`.
8. **Rekap Absensi — Kartu & Detail "Belum Clock In"**:
   - `showAttendanceMetricDetail('noIn')` mengubah filter tanggal dari `< today` menjadi `d >= from && d <= to && d <= today` agar tanggal hari ini yang dipilih tetap dihitung dan tidak menampilkan `"Tidak ada data pada rentang tanggal ini."`.
   - `fetchAttendanceMonitoring()` otomatis memanggil `hr_get_attendance_summary` saat `attMonSummary(...).noIn == null` untuk langsung mengisi angka `#rkAttMetric_noIn` dan menyimpannya di `attMonitorState.noInDetailRows`.
9. **Semua Pending Approval — Kolom Jenis / Detail & UI Clean**:
   - Menambahkan helper `rhFormatPendingTrackingDisplay(row)` dan menerapkannya pada `paintPendingTrackingRows()` (baik saat pencarian maupun render tabel) untuk mengubah `"Surabaya dan sekitarnya"` / `"Surabaya & sekitarnya"` menjadi `"Area Sekitar"`, menghapus marker `[[RH...]]`, serta membedakan tegas `Presensi · Dinas Luar`, `Presensi · Standby`, dan `Presensi · Piket`.
   - Menghapus blok panduan berlebih di `paintMyApprovalsPage()` untuk menjaga tampilan tetap bersih (`UI Clean`).
10. **Optimasi & Pemulihan Data/Gambar Setelah Reboot**:
    - `RHMediaCache.flushAll()` ditambahkan; `rhPhotoStableValue()` memakai `AbortController` ber-timeout `9000ms`.
    - `rhWarmPhotoRows()` ditingkatkan menjadi 4 worker paralel dengan `Promise.all` di dalam batch 8 item dan `await flushAll()`, sementara `prewarmSemiStaticData()` menanti penyelesaian `kvSet` & melacak kelengkapan foto (`photoWarmMeta`).
    - `runReleaseUpgradeGate()` mendeteksi query `__reh_reboot`, membersihkan URL, dan menyimpan flag `sessionStorage.rh_just_rebooted = '1'` sehingga login setelah reboot memaksa `prewarmSemiStaticData({ force: true })` di `enterApp()`.

### 2. `/sw.js`
- Diperbarui ke `RH_SW_RELEASE = 'v82-hris-fixes'`, `RH_EXPECTED_HTML_RELEASE = 'v14.9.5-hris-fixes'`, `RH_SHELL_CACHE = 'rehholz-app-shell-v82'` (sinkron dengan `registerAppServiceWorker` -> `'./sw.js?v=82'`).
- Handler `activate` kini mengecek keberadaan cache shell versi lama dan tidak memaksa `client.navigate(...)` ulang saat parameter `__reh_reboot` aktif atau cache sudah terbaru.

### 3. `/tests/pure-logic.test.mjs`
- Menambahkan unit test untuk validasi payload baru `rhNormalizeDeactivateReason({ date, category, note })`, pemformatan `rhFormatPendingTrackingDisplay` (`Area Sekitar`, `Presensi · Dinas Luar`, `Presensi · Standby`, `Presensi · Piket`), akses reimbursement Superadmin, export `window` untuk notifikasi desktop, konfigurasi meta/CSS kamera & PWA iPhone, serta verifikasi hilangnya elemen/fungsi/nama dummy legacy.
- Memperbaiki pola pencocokan pada test terakhir agar bebas backtracking dan mencocokkan sintaks properti `Object.assign(window, ...)` secara akurat.

---

## Hasil Pemeriksaan & Verifikasi Akhir

1. **Unit Test (`node --test tests/pure-logic.test.mjs`)**: **9/9 PASS** (~199 ms) — mencakup parsing seluruh blok `<script>`, sinkronisasi marker rilis `index.html` (`v14.9.5-hris-fixes`) ↔ `sw.js` (`v82-hris-fixes`), validasi `manifest.webmanifest`, bebas ketergantungan AI Studio, pembersihan markup/fungsi/nama dummy legacy, `rhShouldShowRemainingLeave`, `rhNormalizeDeactivateReason` (string & `{ date, category, note }`), `rhApplyWorkRuleRowMutation`, `rhFormatPendingTrackingDisplay`, akses `SUPERADMIN` pada reimbursement, export `window`, serta aturan CSS kamera & PWA iPhone.
2. **Build & Lint (`compile_applet` & `lint_applet`)**: **Berhasil tanpa error**.
3. **Verifikasi Browser Headless Chromium (`playwright-cli` pada `http://localhost:3000`) — 0 error halaman/console**:
   - **Desktop (`1440x900`)**:
     - `#desktopSidebar`, `#desktopTopbar`, `syncDesktopNav`, `showHrPlaceholder`, dan nama dummy (`Samsul Hariyadi`, `DIANA ANITA SARI`, `NATHANIA DEVI K`) terkonfirmasi hilang (`false`).
     - Dashboard `SUPERADMIN` dan `Approver` (`KARYAWAN` + `S.approver`, termasuk saat fallback `hr_get_employee_directory_summary` bernilai `null`) tampil identik (`Total Karyawan`, `Hadir`, label `Tetap` / `Kontrak` / `Alih Daya`).
     - Menu `Pengajuan Reimbursement` muncul dan terbuka untuk `SUPERADMIN`.
     - Lonceng notifikasi desktop tab **"Untuk Anda"** memuat notifikasi personal tanpa error `tidak dapat dimuat`.
     - Tabel **Semua Pending Approval** menampilkan `"Area Sekitar"` (tanpa `"Surabaya dan sekitarnya"` maupun token `[[RH...]]`) serta membedakan `Presensi · Standby`, `Presensi · Piket`, dan `Presensi · Dinas Luar`.
     - **Rekap Absensi -> Belum Clock In** untuk tanggal hari ini terisi (`1`) dan menampilkan daftar karyawan tanpa error `"Tidak ada data pada rentang tanggal ini."`.
     - Modal **Nonaktifkan Akun Karyawan** menampilkan input **Tanggal Nonaktif** (`#rhDeactivateDate`), dropdown **Keterangan** (`Mengundurkan diri`, `Habis Kontrak`, `PHK`, `Lainnya`), dan field **Note** (`#rhDeactivateReason`).
   - **Mobile / iPhone (`390x844`)**:
     - Bingkai `#attStep2 .cam-wrap` (`358x388`) terisi penuh oleh `<video id="attVideo">` (`358x388`, posisi `top` sejajar), elips (`215x275`) berada di tengah, tombol `Kirim` & hint berada pada `bottom: 711px` (jarak aman di bawah layar agar tidak tertutup toolbar Safari iOS), dan `scrollWidth === innerWidth` (`390 === 390`, tanpa overflow horizontal).
4. **Penemuan Audit Tambahan Selama Pemeriksaan**:
   - Ditambahkan `padding-top: env(safe-area-inset-top)` pada `#s-home` di mode `@media all and (display-mode: standalone)` agar sapaan beranda tidak berhimpitan dengan area status bar iPhone.

---

## Analisa & Perubahan Lanjutan (`v14.9.6-hris-opt`)

### Segmen J — Pengajuan Reimbursement untuk Karyawan Selain Hybrid dengan Role Superadmin
- **Lokasi**: `index.html` — `rhReimbursementCanSubmitUser`, `rhCanActReimbursementRow`, `rhIsHybridUser`, `reimbursementCanActApprovalRow`, `applyRoleMenus`, `resetRuntimeState`, `loadReimbursementPage`, `goPage('reimbursement')`, handler klik `notifList`, `paintDeskNotifItems`, `renderIncentiveLimitsPage`.
- **Akar Masalah yang Ditemukan**:
  1. `reimbursementCanActApprovalRow` (diubah menjadi helper murni `rhCanActReimbursementRow`) sebelumnya masih memblokir `job !== 'HYBRID'`, sehingga jika Superadmin non-Hybrid berhasil mengirim pengajuan reimbursement, pengajuan tersebut tidak dapat diproses (disetujui/ditolak) di antrean persetujuan.
  2. Klik notifikasi reimbursement pada lonceng notifikasi desktop memanggil `goPage('reimbursement')`, sedangkan daftar halaman desktop (`TITLES`) hanya mengenali `'reimbursementRequest'`, sehingga pengguna terlempar ke Dashboard.
  3. `applyRoleMenus()` tidak memanggil `syncReimbursementMenuVisibility()` secara langsung, dan pesan error saat saldo gagal dimuat belum menjelaskan apabila fungsi SQL di Supabase (`hr_get_my_reimbursement_balance` & `hr_submit_reimbursement_request`) masih membatasi `job_code = 'HYBRID'` di sisi backend.
- **Perbaikan yang Diterapkan**:
  - Menambahkan helper murni `rhReimbursementCanSubmitUser(user)` (mengizinkan `HYBRID` atau `role === 'SUPERADMIN'`, tetap memblokir `ADMIN` read-only) dan `rhCanActReimbursementRow(row, user)` (menghapus blokir `job !== 'HYBRID'` namun tetap menegakkan aturan anti self-approval, `ATASAN`, dan `HR` `SUPERADMIN`).
  - Memastikan `applyRoleMenus()` memanggil `syncReimbursementMenuVisibility()`, serta menormalisasi `goPage('reimbursement')` -> `'reimbursementRequest'` dan memperbaiki routing klik `notifList` ke `goPage('reimbursementRequest')`.
  - Memuat `hr_get_my_reimbursement_balance` dan `hr_get_my_reimbursement_requests` secara paralel (`Promise.allSettled`) di `loadReimbursementPage(force)` serta menampilkan pesan diagnostik yang jelas apabila backend Supabase masih menolak Superadmin non-Hybrid karena validasi SQL `job_code = 'HYBRID'`.
  - Memperbarui salinan keterangan pada halaman batas insentif agar mencantumkan akses `HYBRID & SUPERADMIN`, dan mereset state `RH_REIMBURSEMENT_STATE` + `__rhReimActInflight` di `resetRuntimeState()`.

### Segmen K — Optimasi Hemat Log Query & Penulisan `log_activity` pada Database
- **Lokasi**: `index.html` — `rhShouldCacheReadRpc`, `rhReadTtlForFnPure`, `rhReadParamsKey`, `rhReadInvalidateByFn`, `RH_RPC_MUTATION`, `rhLoadWorkRules`, `hydrateFaces`, `rhLogActivity`, `rhActivityLogSignature`, `enterApp`, `loadBootstrap`, `backgroundLoads`, `activate`.
- **Akar Masalah / Pemborosan Query yang Ditemukan**:
  1. `rhLoadWorkRules()` memakai `rpcUncached` meski aturan kerja jarang berubah; beberapa read RPC (`get_karyawan_options`, `hr_get_personal_file`, `admin_get_*`) belum masuk bucket TTL berjenjang yang optimal.
  2. Parameter `p_niks` pada `getFacePhotos` menghasilkan cache key berbeda untuk urutan NIK yang sama, dan `hydrateFaces()` tidak mengecek ulang foto yang sudah di-warm paralel oleh `rhWarmPhotoRows`.
  3. `rhLogActivity()` dapat mengirim write `log_activity` berulang dalam hitungan detik bila terjadi double-tap atau retry, serta tetap mencoba RPC saat token kosong.
  4. `enterApp()`, `loadBootstrap()`, `backgroundLoads()`, dan `activate()` melakukan beberapa pemanggilan ganda (`api('pingServer')`, `prewarmSemiStaticData` ganda, `loadTeam`/`loadMyRequests` duplikat saat pasca-reboot, dan `refreshBadge()` ganda saat `dashCache` kosong).
- **Perbaikan yang Diterapkan (Aman Tanpa Mengubah Fungsi / Audit Trail)**:
  - Menambahkan helper `rhShouldCacheReadRpc(fnName)` (mencakup read RPC termasuk `admin_get_*`, namun **mengecualikan `hr_get_reimbursement_approval_status`** agar verifikasi keputusan pasca-error selalu membaca status live server) dan memperluas `rhReadTtlForFnPure` ke TTL berjenjang (`300s` / `90s` / `60s` / `45s` / `20s`).
  - Menormalkan urutan & keunikan `p_niks` di `rhReadParamsKey`, menambah cek ulang `!faceCacheHas(nik, ver)` dalam loop `hydrateFaces()`, dan beralih ke `rpc('hr_get_app_rules')` saat `!force`.
  - Menambahkan `rhReadInvalidateByFn(fnPattern)` agar tombol "Muat ulang" Reimbursement hanya menyegarkan endpoint reimbursement tanpa menyapu cache modul lain, serta menambahkan `change_my_password` & `hr_upsert` ke `RH_RPC_MUTATION`.
  - Menambahkan coalescing/dedupe 15 detik (`RH_LOG_ACTIVITY_DEDUPE`, kapasitas maksimal 64 entri) pada `rhLogActivity()` berbasis `rhActivityLogSignature(...)` dan guard `!getToken()`.
  - Menghilangkan query duplikat di `enterApp()`/`loadBootstrap({ forcePrewarm })`, `backgroundLoads()` (menghapus `pingServer` redundan), dan `activate()` (menghindari `refreshBadge()` ganda saat `renderDash()` akan berjalan).

### Ringkasan File yang Diperbarui pada Tahap Ini (`v14.9.6-hris-opt`)
- `/index.html`: seluruh helper, perbaikan Reimbursement Superadmin non-Hybrid, dan optimasi query/log di atas, plus sinkronisasi marker `v14.9.6-hris-opt` (`./sw.js?v=83`).
- `/sw.js`: disinkronkan ke `RH_SW_RELEASE = 'v83-hris-opt'`, `RH_EXPECTED_HTML_RELEASE = 'v14.9.6-hris-opt'`, `RH_SHELL_CACHE = 'rehholz-app-shell-v83'`.
- `/tests/pure-logic.test.mjs`: penambahan unit test untuk `rhReimbursementCanSubmitUser`, `rhCanActReimbursementRow`, `rhShouldCacheReadRpc`, `rhReadTtlForFnPure`, `rhActivityLogSignature`, dan routing desktop reimbursement.



