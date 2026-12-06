# Kentus Daily News

Portal berita pribadi berdesain modern yang terhubung otomatis ke database **Kentus Daily News Database** (Google Sheets) sehingga website dan APK (seperti Xpogo WebView) terisi otomatis tanpa campur tangan manual.

## Struktur File

- `index.html` — Halaman utama portal berita
- `style.css` — Tata letak surat kabar responsif dengan tema terang dan gelap, tipografi serif, serta aksen merah anggur
- `app.js` — Logika pembacaan otomatis feed CSV dari Google Sheets, filter 6 kategori, pencarian, dan impor manual
- `data/news.json` — Cadangan data lokal
- `assets/logo.png` — Logo resmi Kentus Daily News
- `assets/atlas.svg` dan `assets/engraving.svg` — Ilustrasi rubrik dan ornamen edisi. Garis pantai atlas menggunakan data domain publik [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/).
- `assets/fonts/` — Instrument Serif reguler dan miring, disajikan secara lokal dengan lisensi SIL Open Font License dalam `OFL.txt`.

## Cara Kerja Otomatis (Zero-Touch)

1. Jadwal harian di Gemini secara otomatis mencari, memverifikasi, dan menambahkan berita baru ke Google Sheets **Kentus Daily News Database**.
2. Setiap kali website atau APK dibuka, `app.js` langsung menarik data terbaru dari Google Sheets tersebut secara otomatis.

## Cara Deploy

Unggah seluruh isi folder `kentus-daily-news/` ke hosting statis seperti **Vercel**, **Netlify**, **Cloudflare Pages**, atau **GitHub Pages**, lalu arahkan URL tersebut ke pembuat APK (Xpogo).
