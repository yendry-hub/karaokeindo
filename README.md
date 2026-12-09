# YenKaraoke (PlayerKaraoke2027)

Aplikasi Karaoke Player dengan dukungan **Dual Monitor**, pemutaran lagu lokal, sinkronisasi Google Drive, serta pemutar **YouTube Hybrid** yang dikontrol langsung oleh aplikasi (tanpa bergantung pada browser Chrome eksternal).

---

## Fitur Utama

- **Pemutar Lagu Lokal & Dual Monitor**
  - Layar kontrol di Monitor 1 dan layar video karaoke fullscreen di Monitor 2 (monitor kanan).
  - Kontrol Play, Pause, Stop, Next, Replay, Pitch/Tempo/DSP (`bass.dll`, `bass_fx.dll`, `bass_aac.dll`), dan kanal vokal (Stereo / Mono L / Mono R).
- **Pemutar YouTube Hybrid (Otomatis sesuai OS)**
  - **Windows 10 / 11:** Menggunakan `YTPlayerHost.exe` (`.NET Framework 4.8 + WebView2`) yang ringan, borderless fullscreen langsung di monitor target, dan selalu siap di background.
  - **Windows 7 (atau fallback tanpa WebView2):** Otomatis menggunakan **Supermium Portable** (`Supermium\chrome.exe`) + extension lokal `yt_bridge_ext` yang terisolasi dari browser pribadi pengguna.
  - **Auto-Skip Ads:** Otomatis me-mute iklan, menekan tombol Skip Ads, atau melewati iklan video.
  - **Autoplay YouTube OFF:** Otomatis mematikan fitur Autoplay rekomendasi YouTube agar tidak memutar video acak setelah lagu selesai.
  - **Auto-Next & Kontrol Langsung:** Deteksi lagu selesai langsung memicu `Berikutnya`, serta kontrol Volume (`VSlider1`), Pause, Resume, Stop, dan Close langsung dari aplikasi.
- **Database & Sinkronisasi**
  - Mendukung database server (`\\server01\d\database\datalagudb.mdb`) maupun fallback database lokal (`local_lagu.mdb`) dan sinkronisasi Google Drive (`gdrive.ini`).

---

## Persyaratan Sistem

- **OS:** Windows 7 (32-bit/64-bit), Windows 10, atau Windows 11.
- **Windows 10 / 11:** WebView2 Runtime & .NET Framework 4.8 (umumnya sudah terpasang bawaan Windows).
- **Windows 7:** Tidak perlu instalasi tambahan karena menggunakan folder **Supermium Portable** + `yt_bridge_ext` bawaan.
- **Display:** Disarankan Dual Monitor (Extend Display).

---

## Cara Instalasi di PC Baru (Zero-Install / Portable)

1. Ekstrak file `.zip` distribusi ke folder tujuan (misalnya `D:\PlayerKaraoke2027\`).
2. *(Opsional)* Jika tampilan font kurang sesuai, klik kanan `BRADHITC.TTF` → **Install** (atau **Install for all users**).
3. Pastikan **Display Settings** Windows berada pada mode **Extend these displays** jika menggunakan 2 monitor.
5. Jalankan YenPlayerKaraoke2027.exe.
6. *(Opsional)* Saat pertama kali memutar YouTube, Anda dapat login akun YouTube Premium di profil `yt_profile` agar bebas iklan secara permanen (login tersimpan otomatis).

---

## Daftar File & Folder untuk Bundle `.zip` (Siap Jalan di PC Baru)

### 1. Aplikasi Utama
- YenPlayerKaraoke2027.exe (EXE utama)*

### 2. Engine YouTube Hybrid (Win 10/11 & Win 7)
- `YTPlayerHost.exe`
- `Microsoft.Web.WebView2.Core.dll`
- `Microsoft.Web.WebView2.WinForms.dll`
- `WebView2Loader.dll`
- `Supermium\` *(seluruh isi folder — wajib untuk Windows 7 / fallback)*
- `yt_bridge_ext\` *(seluruh isi folder: `manifest.json`, `content.js`)*

### 3. Audio, Video & Engine Pendukung
- `bass.dll`
- `bass_aac.dll`
- `bass_fx.dll`
- `libvlc.dll`
- `libvlccore.dll`

Visit KARAOKEINDO.COM




