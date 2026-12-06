const SHEET_CSV_URL = 'https://docs.google.com/spreadsheets/d/12Lr-eXa3X3Zk5BIL1jh_x89l1FTr9SH1FVdNY8Tfp7o/export?format=csv';

const CATEGORIES = [
  { id: 'all', label: 'Semua' },
  { id: 'Nasional Indonesia', label: 'Nasional' },
  { id: 'Internasional dan Geopolitik', label: 'Internasional' },
  { id: 'Ekonomi dan Bisnis', label: 'Ekonomi' },
  { id: 'Teknologi dan AI', label: 'Teknologi & AI' },
  { id: 'Sains dan Pendidikan', label: 'Sains & Pendidikan' },
  { id: 'Keamanan Siber & Peristiwa Penting', label: 'Keamanan Siber' }
];

const STORAGE_KEY = 'kentus_daily_news_articles_v1';
const THEME_KEY = 'kentus_daily_news_theme_v1';

const state = {
  articles: [],
  selectedCategory: 'all',
  searchQuery: '',
  readIds: new Set(),
  updatedAt: null,
  sourceMode: 'live'
};

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2800);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function saveLocalArticles() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.articles));
  } catch (e) {}
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function mapSheetRowsToArticles(rows) {
  if (!Array.isArray(rows) || rows.length <= 1) return [];
  const articles = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.length < 3 || !String(r[2] || '').trim()) continue;
    const sources = [];
    if (r[6] && String(r[6]).trim().startsWith('http')) {
      sources.push({ nama: (r[5] || 'Sumber 1').trim(), url: String(r[6]).trim() });
    }
    if (r[8] && String(r[8]).trim().startsWith('http')) {
      sources.push({ nama: (r[7] || 'Sumber 2').trim(), url: String(r[8]).trim() });
    }
    const imgUrl = r[10] && String(r[10]).trim().startsWith('http') ? String(r[10]).trim() : '';
    articles.push({
      id: `sheet_${i}_${String(r[0] || '').trim()}`,
      tanggal: String(r[0] || '').trim(),
      kategori: String(r[1] || 'Keamanan Siber & Peristiwa Penting').trim(),
      judul: String(r[2] || '').trim(),
      ringkasan: String(r[3] || '').trim(),
      dampak: String(r[4] || '').trim(),
      sumber: sources,
      gambar: imgUrl
    });
  }
  return articles.reverse();
}

async function loadInitialNews() {
  try {
    const res = await fetch(SHEET_CSV_URL, { cache: 'no-store' });
    if (res.ok) {
      const csvText = await res.text();
      const rows = parseCsv(csvText);
      const sheetArticles = mapSheetRowsToArticles(rows);
      if (sheetArticles.length > 0) {
        state.articles = sheetArticles;
        state.updatedAt = sheetArticles[0].tanggal || null;
        state.sourceMode = 'live-sheet';
        saveLocalArticles();
        renderAll();
        return;
      }
    }
  } catch (e) {}

  try {
    const res = await fetch('./data/news.json', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.articles) && data.articles.length > 0) {
        state.articles = data.articles;
        state.updatedAt = data.updated_at || null;
        state.sourceMode = 'local-json';
        renderAll();
        return;
      }
    }
  } catch (e) {}

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) state.articles = parsed;
    }
  } catch (e) {}

  renderAll();
}

function updateWibClock() {
  const now = new Date();
  try {
    const formatted = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(now);
    document.getElementById('wibDateLabel').textContent = `${formatted} WIB`;
  } catch (e) {
    document.getElementById('wibDateLabel').textContent = now.toLocaleString('id-ID');
  }
}

function renderCategories() {
  const nav = document.getElementById('categoryNav');
  nav.innerHTML = CATEGORIES.map(cat => {
    const active = state.selectedCategory === cat.id;
    return `<button type="button" data-cat="${cat.id}" class="cat-btn ${active ? 'active' : ''}">${cat.label}</button>`;
  }).join('');

  nav.querySelectorAll('.cat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.selectedCategory = btn.dataset.cat;
      renderAll();
    });
  });
}

function renderCoverage() {
  const grid = document.getElementById('coverageGrid');
  const targets = CATEGORIES.filter(c => c.id !== 'all');
  grid.innerHTML = targets.map(cat => {
    const count = state.articles.filter(a => a.kategori === cat.id).length;
    return `
      <button type="button" data-cov-cat="${cat.id}" class="cov-card ${count > 0 ? 'has-news' : ''}">
        <div class="cov-top">
          <span class="cov-count">${count}</span>
        </div>
        <div class="cov-label">${cat.label}</div>
      </button>
    `;
  }).join('');

  grid.querySelectorAll('.cov-card').forEach(btn => {
    btn.addEventListener('click', () => {
      state.selectedCategory = btn.dataset.covCat;
      renderAll();
    });
  });
}

function renderFeed() {
  const container = document.getElementById('newsFeedContainer');
  const countLabel = document.getElementById('articleCountLabel');
  const badge = document.getElementById('editionBadge');
  const statusText = document.getElementById('editionStatusText');
  const btnClear = document.getElementById('btnClearEdition');

  countLabel.textContent = `${state.articles.length} berita dimuat${state.updatedAt ? ` (${state.updatedAt})` : ''}`;
  if (state.articles.length >= 6) {
    badge.className = 'badge badge-ready';
    statusText.textContent = 'Sinkron Otomatis Aktif';
  } else if (state.articles.length > 0) {
    badge.className = 'badge badge-waiting';
    statusText.textContent = `Sebagian (${state.articles.length}/6 berita)`;
  } else {
    badge.className = 'badge badge-waiting';
    statusText.textContent = 'Menunggu Jadwal Pertama';
  }

  btnClear.classList.toggle('hidden', state.articles.length === 0);

  const q = state.searchQuery.trim().toLowerCase();
  const filtered = state.articles.filter(a => {
    const matchCat = state.selectedCategory === 'all' || a.kategori === state.selectedCategory;
    const matchQ = !q ||
      (a.judul || '').toLowerCase().includes(q) ||
      (a.ringkasan || '').toLowerCase().includes(q) ||
      (a.dampak || '').toLowerCase().includes(q) ||
      (a.kategori || '').toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  if (state.articles.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <img src="assets/logo.png" alt="Logo KDN" class="empty-logo" />
        <h2>Portal Kentus Daily News Terhubung ke Agent</h2>
        <p>
          Website dan APK ini terhubung otomatis ke database Google Sheets <strong>Kentus Daily News Database</strong>.
          Saat jadwal harian berjalan, berita terverifikasi akan muncul otomatis di sini tanpa campur tangan Anda.
        </p>
        <button type="button" id="btnEmptyRefresh" class="btn btn-primary">Muat Ulang Feed</button>
      </div>
    `;
    document.getElementById('btnEmptyRefresh').addEventListener('click', () => {
      loadInitialNews();
      showToast('Memeriksa pembaruan berita...');
    });
    return;
  }

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state"><p>Tidak ada berita yang cocok dengan filter atau pencarian Anda.</p></div>`;
    return;
  }

  container.innerHTML = `<div class="news-grid">` + filtered.map(item => {
    const isRead = state.readIds.has(item.id);
    const sources = Array.isArray(item.sumber) ? item.sumber : [];
    const hasImg = item.gambar && String(item.gambar).trim().startsWith('http');
    return `
      <article class="news-card ${isRead ? 'is-read' : ''}">
        <div class="news-media">
          ${hasImg
            ? `<img src="${escapeHtml(item.gambar)}" alt="${escapeHtml(item.judul)}" class="news-thumb" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />`
            : ''
          }
          <div class="news-thumb-fallback" style="display:${hasImg ? 'none' : 'flex'}">
            <img src="assets/logo.png" alt="KDN" class="fallback-logo" />
            <span>${escapeHtml(item.kategori)}</span>
          </div>
        </div>
        <div class="news-body">
          <div class="news-meta">
            <span class="news-cat-pill">${escapeHtml(item.kategori)}</span>
            <span class="muted-text">${escapeHtml(item.tanggal || '')}</span>
          </div>
          <h3 class="news-title">${escapeHtml(item.judul)}</h3>
          <p class="news-summary">${escapeHtml(item.ringkasan)}</p>
          <div class="impact-box">
            <div class="impact-title">Mengapa Penting</div>
            <div class="impact-text">${escapeHtml(item.dampak)}</div>
          </div>
          <div class="news-footer">
            <div class="source-links">
              ${sources.map((s, idx) => `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.nama || `Sumber ${idx + 1}`)} &nearr;</a>`).join('')}
            </div>
            <button type="button" data-read-id="${escapeHtml(item.id)}" class="btn btn-outline read-toggle">
              ${isRead ? 'Sudah Dibaca' : 'Tandai Dibaca'}
            </button>
          </div>
        </div>
      </article>
    `;
  }).join('') + `</div>`;

  container.querySelectorAll('.read-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.readId;
      if (state.readIds.has(id)) state.readIds.delete(id);
      else state.readIds.add(id);
      renderFeed();
    });
  });
}

function renderAll() {
  renderCategories();
  renderCoverage();
  renderFeed();
}

function openImportModal() {
  document.getElementById('importModal').classList.remove('hidden');
  document.getElementById('fTanggal').value = new Date().toISOString().slice(0, 10);
}

function closeImportModal() {
  document.getElementById('importModal').classList.add('hidden');
}

function openRulesModal() {
  document.getElementById('rulesModal').classList.remove('hidden');
}

function closeRulesModal() {
  document.getElementById('rulesModal').classList.add('hidden');
}

function syncThemeIcon() {
  const isDark = document.documentElement.classList.contains('dark');
  document.getElementById('themeIcon').textContent = isDark ? '☀️' : '🌙';
}

document.getElementById('btnOpenImport').addEventListener('click', openImportModal);
document.getElementById('btnCloseImport').addEventListener('click', closeImportModal);
document.getElementById('btnOpenRules').addEventListener('click', openRulesModal);
document.getElementById('btnCloseRules').addEventListener('click', closeRulesModal);

document.getElementById('btnReloadTop').addEventListener('click', () => {
  loadInitialNews();
  showToast('Memuat ulang berita terbaru...');
});

document.getElementById('btnToggleTheme').addEventListener('click', () => {
  const isDark = document.documentElement.classList.toggle('dark');
  syncThemeIcon();
  try { localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light'); } catch (e) {}
});

document.getElementById('searchInput').addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  renderFeed();
});

document.getElementById('btnClearEdition').addEventListener('click', () => {
  state.articles = [];
  state.readIds.clear();
  saveLocalArticles();
  renderAll();
  showToast('Daftar berita dibersihkan');
});

document.getElementById('tabPasteJson').addEventListener('click', () => {
  document.getElementById('panelPasteJson').classList.remove('hidden');
  document.getElementById('panelAddSingle').classList.add('hidden');
  document.getElementById('tabPasteJson').classList.add('active');
  document.getElementById('tabAddSingle').classList.remove('active');
});

document.getElementById('tabAddSingle').addEventListener('click', () => {
  document.getElementById('panelAddSingle').classList.remove('hidden');
  document.getElementById('panelPasteJson').classList.add('hidden');
  document.getElementById('tabAddSingle').classList.add('active');
  document.getElementById('tabPasteJson').classList.remove('active');
});

document.getElementById('btnCopyPromptTemplate').addEventListener('click', () => {
  const sample = {
    updated_at: new Date().toISOString().slice(0, 10),
    articles: [
      {
        kategori: 'Nasional Indonesia',
        judul: 'Judul Berita Terverifikasi',
        tanggal: new Date().toISOString().slice(0, 10),
        gambar: 'https://contoh-sumber-1.id/foto.jpg',
        ringkasan: 'Ringkasan 2 sampai 3 kalimat yang akurat berdasarkan dua sumber independen.',
        dampak: 'Penjelasan singkat mengenai dampak atau alasan berita ini penting.',
        sumber: [
          { nama: 'Sumber 1', url: 'https://contoh-sumber-1.id' },
          { nama: 'Sumber 2', url: 'https://contoh-sumber-2.id' }
        ]
      }
    ]
  };
  document.getElementById('jsonInput').value = JSON.stringify(sample, null, 2);
  showToast('Contoh struktur JSON diisikan');
});

document.getElementById('btnSubmitJson').addEventListener('click', () => {
  const errEl = document.getElementById('importError');
  errEl.classList.add('hidden');
  try {
    const parsed = JSON.parse(document.getElementById('jsonInput').value.trim());
    const list = Array.isArray(parsed) ? parsed : parsed.articles;
    if (!Array.isArray(list) || list.length === 0) {
      throw new Error('Data harus berisi daftar berita (array atau objek { "articles": [...] }).');
    }
    const normalized = list.map((item, idx) => ({
      id: item.id || `news_${Date.now()}_${idx}`,
      kategori: item.kategori || 'Keamanan Siber & Peristiwa Penting',
      judul: item.judul || 'Tanpa Judul',
      tanggal: item.tanggal || '',
      gambar: item.gambar || '',
      ringkasan: item.ringkasan || '',
      dampak: item.dampak || '',
      sumber: Array.isArray(item.sumber) ? item.sumber : []
    }));
    state.articles = [...normalized, ...state.articles];
    if (!Array.isArray(parsed) && parsed.updated_at) {
      state.updatedAt = parsed.updated_at;
    }
    saveLocalArticles();
    closeImportModal();
    renderAll();
    showToast(`${normalized.length} berita berhasil dimuat`);
  } catch (err) {
    errEl.textContent = 'Format JSON tidak valid: ' + err.message;
    errEl.classList.remove('hidden');
  }
});

document.getElementById('panelAddSingle').addEventListener('submit', (e) => {
  e.preventDefault();
  const newArticle = {
    id: `news_${Date.now()}`,
    kategori: document.getElementById('fKategori').value,
    tanggal: document.getElementById('fTanggal').value,
    judul: document.getElementById('fJudul').value.trim(),
    gambar: document.getElementById('fGambar').value.trim(),
    ringkasan: document.getElementById('fRingkasan').value.trim(),
    dampak: document.getElementById('fDampak').value.trim(),
    sumber: [
      { nama: 'Sumber 1', url: document.getElementById('fSumber1').value.trim() },
      { nama: 'Sumber 2', url: document.getElementById('fSumber2').value.trim() }
    ]
  };
  state.articles.unshift(newArticle);
  saveLocalArticles();
  e.target.reset();
  closeImportModal();
  renderAll();
  showToast('Berita berhasil ditambahkan');
});

(function init() {
  try {
    if (localStorage.getItem(THEME_KEY) === 'light') {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
  syncThemeIcon();
  updateWibClock();
  setInterval(updateWibClock, 60000);
  loadInitialNews();
})();
