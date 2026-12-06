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
  sourceMode: ''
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

let editionRevision = 0;

async function loadInitialNews() {
  const revision = ++editionRevision;
  try {
    const res = await fetch(SHEET_CSV_URL, { cache: 'no-store', signal: globalThis.AbortSignal?.timeout?.(12000) });
    if (res.ok) {
      const csvText = await res.text();
      const rows = parseCsv(csvText);
      if (revision !== editionRevision) return;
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

  if (revision !== editionRevision) return;
  try {
    const res = await fetch('./data/news.json', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (revision !== editionRevision) return;
      if (Array.isArray(data.articles) && data.articles.length > 0) {
        state.articles = data.articles;
        state.updatedAt = data.updated_at || null;
        state.sourceMode = 'local-json';
        renderAll();
        return;
      }
    }
  } catch (e) {}

  if (revision !== editionRevision) return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        state.articles = parsed;
        state.sourceMode = 'cache';
      }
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

function formatDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value || '';
  const date = new Date(value + 'T12:00:00Z');
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
}

function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function selectCategory(id) {
  state.selectedCategory = id;
  renderCoverage();
  renderFeed();
  document.querySelectorAll('[data-cat]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.cat === id));
  });
}

function renderCategories() {
  const nav = document.getElementById('categoryNav');
  nav.innerHTML = CATEGORIES.map(cat =>
    `<button type="button" data-cat="${escapeHtml(cat.id)}" aria-pressed="${state.selectedCategory === cat.id}">${escapeHtml(cat.label)}</button>`
  ).join('');
}

function renderCoverage() {
  const grid = document.getElementById('coverageGrid');
  const focused = grid.contains(document.activeElement) ? document.activeElement.dataset.rubric : null;
  grid.innerHTML = CATEGORIES.slice(1).map(cat => {
    const count = state.articles.filter(a => a.kategori === cat.id).length;
    return `<button type="button" data-rubric="${escapeHtml(cat.id)}" aria-pressed="${state.selectedCategory === cat.id}" class="rubric ${count ? 'has-news' : ''}">
      <span>${escapeHtml(cat.label)}</span><span class="rubric-count" aria-label="${count} berita">${count}</span>
    </button>`;
  }).join('');
  if (focused) Array.from(grid.children).find(btn => btn.dataset.rubric === focused)?.focus({ preventScroll: true });
}

function webUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

function articleMarkup(item, index) {
  const id = String(item.id ?? state.articles.indexOf(item));
  const isRead = state.readIds.has(id);
  const img = webUrl(item.gambar);
  const sources = Array.isArray(item.sumber) ? item.sumber.filter(s => webUrl(s?.url)) : [];
  return `<article class="story ${index === 0 ? 'lead' : ''}">
    <div class="story-meta">
      ${index === 0 ? '<span class="lead-label">Berita utama</span>' : ''}
      <span class="section-label">${escapeHtml(item.kategori)}</span>
      ${item.tanggal ? `<span class="story-date">${escapeHtml(formatDate(item.tanggal))}</span>` : ''}
    </div>
    <h2>${escapeHtml(item.judul)}</h2>
    <div class="story-copy">
      ${img ? `<img src="${escapeHtml(img)}" class="story-photo" alt="${escapeHtml(item.judul)}" ${index ? 'loading="lazy"' : ''}>` : ''}
      <p class="summary">${escapeHtml(item.ringkasan)}</p>
    </div>
    ${item.dampak ? `<section class="impact"><h3>Mengapa ini penting?</h3><p>${escapeHtml(item.dampak)}</p></section>` : ''}
    <div class="story-footer">
      ${sources.length ? `<div class="sources"><h3 class="section-label">Sumber berita</h3><div class="source-links">
        ${sources.map((s, i) => `<a href="${escapeHtml(webUrl(s.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.nama || `Sumber ${i+1}`)} ${icon('external')}</a>`).join('')}
      </div></div>` : ''}
      <button type="button" class="read-toggle" data-read-id="${escapeHtml(id)}" aria-pressed="${isRead}">${icon('mark')} <span>${isRead ? 'Sudah dibaca' : 'Tandai dibaca'}</span></button>
    </div>
  </article>`;
}

function renderFeed() {
  const container = document.getElementById('newsFeedContainer');
  const count = state.articles.length;
  const withReferences = state.articles.filter(article => {
    const links = (Array.isArray(article.sumber) ? article.sumber : []).map(source => webUrl(source?.url)).filter(Boolean);
    return new Set(links).size >= 2;
  }).length;
  document.getElementById('articleCountLabel').textContent = count ? `${withReferences} berita dengan dua rujukan atau lebih` : '';
  document.getElementById('editionBadge').classList.toggle('ready', count >= 6);
  document.getElementById('editionStatusText').textContent = count >= 6 ? `Jumlah berita terpenuhi · ${count}/6` : count ? `Edisi sebagian · ${count}/6 berita` : 'Menunggu edisi';
  document.getElementById('btnClearEdition').classList.toggle('hidden', !count);
  const sourceNames = { 'live-sheet': 'Google Sheets', 'local-json': 'Arsip JSON', cache: 'Simpanan perangkat', import: 'Edisi pada perangkat' };
  document.getElementById('editionSource').textContent = [count && sourceNames[state.sourceMode], state.updatedAt && count && 'Pembaruan ' + formatDate(state.updatedAt)].filter(Boolean).join(' · ');

  const query = state.searchQuery.trim().toLowerCase();
  const filtered = state.articles.filter(a => {
    if (state.selectedCategory !== 'all' && a.kategori !== state.selectedCategory) return false;
    const fields = [a.judul, a.ringkasan, a.dampak, a.kategori];
    if (Array.isArray(a.sumber)) a.sumber.forEach(s => fields.push(s?.nama, s?.url));
    return !query || fields.some(field => String(field || '').toLowerCase().includes(query));
  });
  document.getElementById('resultStatus').textContent = `${filtered.length} berita ditampilkan.`;
  if (filtered.length) {
    container.innerHTML = filtered.map(articleMarkup).join('');
    return;
  }
  container.innerHTML = `<div class="empty-state">
    <h2>${count ? 'Berita tidak ditemukan' : 'Belum ada berita dalam edisi ini'}</h2>
    <p>${count ? 'Coba kata kunci lain atau tampilkan semua rubrik.' : 'Periksa pembaruan harian atau impor edisi untuk mulai membaca.'}</p>
    <button type="button" class="btn" id="emptyAction">${count ? 'Tampilkan semua berita' : 'Muat ulang berita'}</button>
  </div>`;
}

function renderAll() {
  renderCategories();
  renderCoverage();
  renderFeed();
}

document.getElementById('categoryNav').addEventListener('click', event => {
  const button = event.target.closest('[data-cat]');
  if (button) selectCategory(button.dataset.cat);
});

document.getElementById('coverageGrid').addEventListener('click', event => {
  const button = event.target.closest('[data-rubric]');
  if (!button) return;
  selectCategory(button.dataset.rubric);
  if (window.matchMedia('(max-width: 44rem)').matches) {
    feed.focus({ preventScroll: true });
    feed.scrollIntoView({ block: 'start' });
  }
});

const feed = document.getElementById('newsFeedContainer');
feed.addEventListener('error', event => {
  if (event.target.matches('img.story-photo')) event.target.remove();
}, true);
feed.addEventListener('click', event => {
  const read = event.target.closest('[data-read-id]');
  if (read) {
    const id = read.dataset.readId;
    if (state.readIds.has(id)) state.readIds.delete(id);
    else state.readIds.add(id);
    const isRead = state.readIds.has(id);
    read.setAttribute('aria-pressed', String(isRead));
    read.querySelector('span').textContent = isRead ? 'Sudah dibaca' : 'Tandai dibaca';
  }
  if (event.target.id === 'emptyAction') {
    if (state.articles.length) {
      state.searchQuery = '';
      document.getElementById('searchInput').value = '';
      selectCategory('all');
      feed.focus();
    } else {
      document.getElementById('btnReloadTop').click();
    }
  }
});

function openImportModal() {
  document.getElementById('importModal').showModal();
  document.getElementById('fTanggal').value = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
}

function closeImportModal() {
  document.getElementById('importModal').close();
}

function openRulesModal() {
  document.getElementById('rulesModal').showModal();
}

function closeRulesModal() {
  document.getElementById('rulesModal').close();
}

document.getElementById('importModal').addEventListener('close', () => {
  document.getElementById('btnOpenImport').focus({ preventScroll: true });
});
document.getElementById('rulesModal').addEventListener('close', () => {
  document.getElementById('btnOpenRules').focus({ preventScroll: true });
});

function syncThemeIcon() {
  document.getElementById('btnToggleTheme').setAttribute('aria-pressed', String(document.documentElement.classList.contains('dark')));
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
  editionRevision++;
  state.articles = [];
  state.updatedAt = null;
  state.readIds.clear();
  saveLocalArticles();
  renderAll();
  showToast('Daftar berita dibersihkan');
});

const importPanels = { tabPasteJson: 'panelPasteJson', tabAddSingle: 'panelAddSingle' };
for (const [tabId, panelId] of Object.entries(importPanels)) {
  const button = document.getElementById(tabId);
  button.setAttribute('aria-controls', panelId);
  button.setAttribute('aria-pressed', String(tabId === 'tabPasteJson'));
  button.addEventListener('click', () => {
    for (const [id, panel] of Object.entries(importPanels)) {
      document.getElementById(id).setAttribute('aria-pressed', String(id === tabId));
      document.getElementById(panel).classList.toggle('hidden', id !== tabId);
    }
  });
}

document.getElementById('btnCopyPromptTemplate').addEventListener('click', () => {
  const sample = {
    updated_at: new Date().toISOString().slice(0, 10),
    articles: [
      {
        kategori: 'Nasional Indonesia',
        judul: 'Judul Berita Terverifikasi',
        tanggal: new Date().toISOString().slice(0, 10),
        gambar: '',
        ringkasan: 'Ringkasan 2 sampai 3 kalimat yang akurat berdasarkan dua sumber independen.',
        dampak: 'Penjelasan singkat mengenai dampak atau alasan berita ini penting.',
        sumber: [
          { nama: 'Nama sumber pertama', url: '' },
          { nama: 'Nama sumber kedua', url: '' }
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
    editionRevision++;
    state.sourceMode = 'import';
    if (!Array.isArray(parsed) && parsed.updated_at) {
      state.updatedAt = parsed.updated_at;
    }
    saveLocalArticles();
    closeImportModal();
    renderAll();
    showToast(`${normalized.length} berita berhasil dimuat`);
  } catch (err) {
    errEl.textContent = 'Periksa format JSON. Masukkan daftar berita atau objek dengan daftar “articles” yang berisi setidaknya satu berita.';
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
  editionRevision++;
  state.sourceMode = 'import';
  saveLocalArticles();
  e.target.reset();
  closeImportModal();
  renderAll();
  showToast('Berita berhasil ditambahkan');
});

(function init() {
  renderCategories();
  syncThemeIcon();
  updateWibClock();
  setInterval(updateWibClock, 60000);
  loadInitialNews();
})();
