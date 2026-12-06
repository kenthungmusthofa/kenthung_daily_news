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
  sourceMode: '',
  loadFailed: false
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
  document.getElementById('btnReloadTop').disabled = true;
  feed.setAttribute('aria-busy', 'true');
  try {
    await readEdition(revision);
  } finally {
    if (revision === editionRevision) finishLoading();
  }
}

function finishLoading() {
  document.getElementById('btnReloadTop').disabled = false;
  feed.setAttribute('aria-busy', 'false');
}

async function readEdition(revision) {
  state.loadFailed = false;
  let sheetUnavailable = false;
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
    else sheetUnavailable = true;
  } catch { sheetUnavailable = true; }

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

  state.loadFailed = !state.articles.length && sheetUnavailable;
  renderAll();
}

function updateWibClock() {
  const now = new Date();
  const date = { timeZone: 'Asia/Jakarta' };
  const parts = options => now.toLocaleString('id-ID', { ...date, ...options });
  document.getElementById('wibDateLabel').textContent = parts({ weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  document.getElementById('wibClock').textContent = parts({ hour: '2-digit', minute: '2-digit' }) + ' WIB';
  document.getElementById('mastDay').textContent = parts({ day: '2-digit' });
  document.getElementById('mastMonth').textContent = parts({ month: 'long', year: 'numeric' });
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
  document.getElementById('mobileCategory').value = id;
  positionIndicator();
}

function renderCategories() {
  const nav = document.getElementById('categoryNav');
  nav.innerHTML = CATEGORIES.map(cat =>
    `<button type="button" data-cat="${escapeHtml(cat.id)}" aria-pressed="${state.selectedCategory === cat.id}">${escapeHtml(cat.label)}</button>`
  ).join('') + '<i class="nav-indicator" aria-hidden="true"></i>';
  document.getElementById('mobileCategory').innerHTML = CATEGORIES.map(cat =>
    `<option value="${escapeHtml(cat.id)}" ${state.selectedCategory === cat.id ? 'selected' : ''}>${escapeHtml(cat.label)}</option>`
  ).join('');
  positionIndicator();
}

function positionIndicator() {
  const nav = document.getElementById('categoryNav');
  const active = nav.querySelector('[aria-pressed="true"]');
  if (!active) return;
  nav.style.setProperty('--active-x', active.offsetLeft + 'px');
  nav.style.setProperty('--active-width', active.offsetWidth + 'px');
}

function renderCoverage() {
  const grid = document.getElementById('coverageGrid');
  const focused = grid.contains(document.activeElement) ? document.activeElement.dataset.rubric : null;
  grid.innerHTML = CATEGORIES.slice(1).map((cat, index) => {
    const count = state.articles.filter(a => a.kategori === cat.id).length;
    return `<button type="button" data-rubric="${escapeHtml(cat.id)}" aria-pressed="${state.selectedCategory === cat.id}" class="rubric ${count ? 'has-news' : ''}">
      <small aria-hidden="true">${String(index + 1).padStart(2, '0')}</small><span>${escapeHtml(cat.label)}</span><span class="rubric-count" aria-label="${count} berita">${count}</span>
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

function rubricPlate(item) {
  const index = CATEGORIES.findIndex(cat => cat.id === item.kategori);
  return `<div class="plate" aria-hidden="true">
    <div class="plate-frame"></div><div class="atlas"></div>
    <div class="plate-folio"><span>Rubrik</span><b>${index > 0 ? String(index).padStart(2, '0') : '—'}</b></div>
    <div class="plate-caption">${escapeHtml(CATEGORIES[index]?.label || item.kategori)}</div>
    <span class="plate-signature">KDN</span>
  </div>`;
}

function splitIntro(text) {
  const summary = String(text || '').trim();
  if (!summary || !globalThis.Intl?.Segmenter) return { intro: '', rest: summary };
  const sentences = new Intl.Segmenter('id', { granularity: 'sentence' }).segment(summary);
  const first = sentences[Symbol.iterator]().next().value?.segment || '';
  const rest = summary.slice(first.length).trim();
  return first.length <= 400 && rest ? { intro: first.trim(), rest } : { intro: '', rest: summary };
}

function headline(text, lead) {
  if (!lead) return `<h2>${escapeHtml(text)}</h2>`;
  const words = String(text || '').trim().split(/\s+/);
  return `<h2>${words.map((word, i) => `<span class="headline-word" style="--order:${Math.min(i, 8)}">${escapeHtml(word)}</span>`).join(' ')}</h2>`;
}

function articleMarkup(item, index, list) {
  const id = String(item.id ?? state.articles.indexOf(item));
  const isRead = state.readIds.has(id);
  const img = webUrl(item.gambar);
  const sources = Array.isArray(item.sumber) ? item.sumber.filter(s => webUrl(s?.url)) : [];
  const meta = `<div class="story-meta"><span class="section-label">${escapeHtml(item.kategori)}</span>
    ${item.tanggal ? `<span class="story-date">${escapeHtml(formatDate(item.tanggal))}</span>` : ''}</div>`;
  const title = headline(item.judul, index === 0);
  const copy = index === 0 ? splitIntro(item.ringkasan) : { intro: '', rest: String(item.ringkasan || '') };
  const read = `<button type="button" class="read-toggle" data-read-id="${escapeHtml(id)}" aria-pressed="${isRead}">${icon('mark')}<span>${isRead ? 'Sudah dibaca' : 'Tandai dibaca'}</span></button>`;
  const figure = img ? `<figure class="photo"><img class="story-photo" src="${escapeHtml(img)}" alt="${escapeHtml(item.judul)}" ${index ? 'loading="lazy"' : ''}><figcaption>Foto dari ${escapeHtml(new URL(img).hostname)}</figcaption></figure>` : '';
  const paragraphs = copy.rest.trim().split(/\n\s*\n/).map(p => `<p class="summary">${escapeHtml(p)}</p>`).join('');
  const body = `<div id="laporan-${index}" class="reading-spread" tabindex="-1">
    <section class="prose" aria-label="Ringkasan berita"><h3 class="rule-heading">Ringkasan berita</h3>${paragraphs}</section>
    ${item.dampak ? `<section class="impact">${icon('sunburst')}<h3>Mengapa ini <em>penting?</em></h3><p>${escapeHtml(item.dampak)}</p></section>` : ''}
    ${sources.length ? `<div class="sources"><h3 class="rule-heading">Sumber berita</h3><div class="source-links">
      ${sources.map((s, i) => `<a href="${escapeHtml(webUrl(s.url))}" target="_blank" rel="noopener noreferrer"><span class="source-no">${String(i+1).padStart(2,'0')}</span><span><strong>${escapeHtml(s.nama || `Sumber ${i+1}`)}</strong><small>${escapeHtml(new URL(s.url).hostname.replace(/^www\./,''))}</small></span>${icon('external')}</a>`).join('')}
    </div></div>` : ''}
  </div>`;
  if (index === 0) {
    return `<article class="story lead ${list.length === 1 ? 'solo' : ''}">
      <div class="section-rule"><span>${icon('sunburst')} Berita utama</span><i></i><small>01 / ${String(list.length).padStart(2,'0')}</small></div>
      <div class="cover"><div class="cover-text">${meta}${title}
        ${copy.intro ? `<p class="standfirst">${escapeHtml(copy.intro)}</p>` : ''}
        <div class="cover-actions"><a class="read-link" href="#laporan-0">Baca berita ${icon('down')}</a>${read}</div>
      </div><div class="cover-art">${figure}${rubricPlate(item)}</div></div>${body}</article>`;
  }
  const number = String(index + 1).padStart(2, '0');
  if (index === 1) return `<article class="story secondary"><div class="section-rule"><span>Berita berikutnya</span><i></i><small>${number}</small></div>${meta}${title}${figure}${read}${body}</article>`;
  return `<article class="story compact"><details><summary><span class="compact-index">${number}</span><span class="compact-title"><span class="section-label">${escapeHtml(item.kategori)}</span><b>${escapeHtml(item.judul)}</b></span>${icon('plus')}</summary><div class="compact-body">${meta}${figure}${read}${body}</div></details></article>`;
}

function renderFeed() {
  const container = document.getElementById('newsFeedContainer');
  const count = state.articles.length;
  document.querySelectorAll('.meter i').forEach((bar, i) => bar.classList.toggle('filled', i < count));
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
    observeStories();
    return;
  }
  container.innerHTML = `<div class="empty-state"><span class="empty-glyph">${icon(count ? 'search' : 'book')}</span>
    <h2>${count ? 'Berita tidak ditemukan' : state.loadFailed ? 'Edisi belum dapat dimuat' : 'Belum ada berita dalam edisi ini'}</h2>
    <p>${count ? 'Coba kata kunci lain atau tampilkan semua rubrik.' : state.loadFailed ? 'Umpan berita belum dapat dijangkau. Periksa koneksi lalu coba lagi.' : 'Periksa pembaruan harian atau impor edisi untuk mulai membaca.'}</p>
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
  if (button) {
    selectCategory(button.dataset.cat);
    showResultsInView();
  }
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

document.getElementById('mobileCategory').addEventListener('change', event => {
  selectCategory(event.target.value);
  document.querySelector('#categoryNav [aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
});

const feed = document.getElementById('newsFeedContainer');
feed.addEventListener('error', event => {
  if (event.target.matches('img.story-photo')) event.target.closest('figure').remove();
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
      searchButton.classList.remove('has-query');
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
  dismissDialog(document.getElementById('importModal'));
}

function openRulesModal() {
  document.getElementById('rulesModal').showModal();
}

function closeRulesModal() {
  dismissDialog(document.getElementById('rulesModal'));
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
  showResultsInView();
});

document.getElementById('btnClearEdition').addEventListener('click', () => {
  editionRevision++;
  finishLoading();
  state.articles = [];
  state.updatedAt = null;
  state.loadFailed = false;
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
    finishLoading();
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
  finishLoading();
  state.sourceMode = 'import';
  saveLocalArticles();
  e.target.reset();
  closeImportModal();
  renderAll();
  showToast('Berita berhasil ditambahkan');
});

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const navShell = document.querySelector('.nav-shell');
const panel = document.getElementById('searchPanel');
const searchButton = document.getElementById('btnSearch');

function showResultsInView() {
  if (navShell.classList.contains('condensed') && feed.getBoundingClientRect().top < navShell.offsetHeight) {
    window.scrollTo({ top: scrollY + feed.getBoundingClientRect().top - navShell.offsetHeight, behavior: 'instant' });
  }
}

function setSearch(open) {
  panel.hidden = !open;
  searchButton.setAttribute('aria-expanded', String(open));
  if (open) document.getElementById('searchInput').focus();
  else searchButton.focus({ preventScroll: true });
}
searchButton.addEventListener('click', () => setSearch(panel.hidden));
document.getElementById('closeSearch').addEventListener('click', () => setSearch(false));
panel.addEventListener('keydown', event => {
  if (event.key === 'Escape') setSearch(false);
});
document.getElementById('searchInput').addEventListener('input', event => {
  searchButton.classList.toggle('has-query', !!event.target.value.trim());
});

function dismissDialog(dialog) {
  if (!dialog.open || dialog.classList.contains('closing')) return;
  if (reducedMotion.matches || !dialog.animate) { dialog.close(); return; }
  dialog.classList.add('closing');
  dialog.inert = true;
  const motion = dialog.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(8px)' }], { duration: 130, easing: 'ease-in' });
  motion.finished.catch(() => {}).then(() => {
    dialog.classList.remove('closing');
    dialog.inert = false;
    dialog.close();
  });
}
document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('cancel', event => {
  event.preventDefault();
  dismissDialog(dialog);
}));

const revealObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('in-view');
    revealObserver.unobserve(entry.target);
  }
}, { threshold: 0.06 }) : null;
function observeStories() {
  revealObserver?.disconnect();
  feed.querySelectorAll('.reading-spread, .secondary, .compact').forEach(section => revealObserver?.observe(section));
  queueScroll();
}

let scrollFrame = 0;
function queueScroll() {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    const y = window.scrollY;
    const max = document.documentElement.scrollHeight - innerHeight;
    const fraction = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
    navShell.style.setProperty('--progress', fraction);
    navShell.querySelector('.read-progress').setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
    navShell.classList.toggle('condensed', navShell.getBoundingClientRect().top <= 1);
    if (!reducedMotion.matches) feed.style.setProperty('--depth', Math.min(14, y / 28) + 'px');
  });
}
window.addEventListener('scroll', queueScroll, { passive: true });
window.addEventListener('resize', () => { positionIndicator(); queueScroll(); });
document.fonts?.ready.then(positionIndicator);

(function init() {
  renderCategories();
  syncThemeIcon();
  updateWibClock();
  setInterval(updateWibClock, 60000);
  loadInitialNews();
})();
