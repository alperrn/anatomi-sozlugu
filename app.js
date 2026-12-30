(() => {
  'use strict';

  const TOPICS = [
    { id: 'Tümü', label: 'Tümü', icon: '📚' },
    { id: 'Kemikler', label: 'Kemikler', icon: '🦴' },
    { id: 'Eklemler', label: 'Eklemler', icon: '🔗' },
    { id: 'Kaslar', label: 'Kaslar', icon: '💪' },
    { id: 'Damarlar', label: 'Damarlar', icon: '🩸' },
    { id: 'Sinir Sistemi', label: 'Sinir Sistemi', icon: '🧠' }
  ];

  const CAT_LABELS = {
    'Tümü': 'Tüm Türler',
    'Kemik': 'Kemik İsimleri',
    'Eklem/Bağ': 'Eklem, Bağ & Bursa',
    'Kas/Deri': 'Kas, Tendon & Deri',
    'Damar': 'Damar & Dolaşım',
    'Nörovasküler': 'Sinir Sistemi',
    'Yapı': 'Yapı & İşaretler',
    'Hareket': 'Hareket & Düzlem',
    'Yön/Sıfat': 'Yön & Sıfatlar',
    'Osteoloji': 'Osteoloji & Klinik',
    'Antropoloji': 'Antropolojik Nokta'
  };

  const ORIGIN_LABELS = {
    'Tümü': 'Tüm Kaynaklar',
    'both': 'Metin + Görsel',
    'has-image': 'Görsellerde Geçenler',
    'only-image': 'Sadece Görsellerde',
    'has-text': 'Metinlerde Geçenler',
    'only-text': 'Sadece Metinlerde'
  };

  const PAGE_SIZE = 60;
  const FAV_STORAGE_KEY = 'anatomi_favorites_v1';

  const state = {
    topic: 'Tümü',
    region: 'Tümü',
    category: 'Tümü',
    origin: 'Tümü',
    letter: 'Tümü',
    sort: 'auto',
    query: '',
    onlyFavs: false,
    view: 'grid',
    limit: PAGE_SIZE
  };

  let INDEXED = [];
  let TERM_BY_ID = new Map();
  let favorites = loadFavorites();

  // DOM referansları
  const elTopicTabs = document.getElementById('topicTabs');
  const elRegion = document.getElementById('regionSelect');
  const elCategory = document.getElementById('categorySelect');
  const elOrigin = document.getElementById('originSelect');
  const elSort = document.getElementById('sortSelect');
  const elAlpha = document.getElementById('alphaBar');
  const elGrid = document.getElementById('cardsGrid');
  const elCount = document.getElementById('resultCount');
  const elChips = document.getElementById('activeChips');
  const elLoadMore = document.getElementById('loadMoreWrap');
  const elSearch = document.getElementById('searchInput');
  const elClear = document.getElementById('clearBtn');
  const elFavFilterBtn = document.getElementById('favFilterBtn');
  const elFavCountBadge = document.getElementById('favCountBadge');
  const elStatFavs = document.getElementById('statFavs');
  const elStatTotal = document.getElementById('statTotal');
  const elTotalBadge = document.getElementById('totalBadge');
  const elToast = document.getElementById('toast');

  // Detail modal DOM
  const elDetailModal = document.getElementById('detailModal');
  const elDetailTitle = document.getElementById('detailTermTitle');
  const elDetailMeta = document.getElementById('detailMeta');
  const elDetailBody = document.getElementById('detailBody');
  const elDetailClose = document.getElementById('detailCloseBtn');
  const elDetailCopy = document.getElementById('detailCopyBtn');
  const elDetailFav = document.getElementById('detailFavBtn');
  let activeDetailItem = null;

  // Flashcard modal DOM
  const elFlashModal = document.getElementById('flashModal');
  const elFlashClose = document.getElementById('flashCloseBtn');
  const elFlashProgress = document.getElementById('flashProgress');
  const elFlashProgressBar = document.getElementById('flashProgressBar');
  const elFlashcard = document.getElementById('flashcard');
  const elFlashContent = document.getElementById('flashcardContent');
  const elFlashHint = document.getElementById('flashHint');
  const elFlashPrev = document.getElementById('flashPrevBtn');
  const elFlashFlip = document.getElementById('flashFlipBtn');
  const elFlashFav = document.getElementById('flashFavBtn');
  const elFlashNext = document.getElementById('flashNextBtn');
  let flashDeck = [];
  let flashIndex = 0;
  let flashRevealed = false;

  /* ===== YARDIMCI FONKSİYONLAR ===== */
  function loadFavorites() {
    try {
      const raw = localStorage.getItem(FAV_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  }

  function saveFavorites() {
    try {
      localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify([...favorites]));
    } catch {}
    updateFavCounters();
  }

  function updateFavCounters() {
    const count = favorites.size;
    elFavCountBadge.textContent = String(count);
    elStatFavs.textContent = String(count);
  }

  let toastTimer = null;
  function showToast(msg) {
    elToast.textContent = msg;
    elToast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { elToast.hidden = true; }, 2400);
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  // Tek karakteri Türkçe-duyarsız normalize et (1:1 indeks haritalama için)
  function normChar(ch) {
    switch (ch) {
      case 'İ': case 'I': case 'ı': case 'i': return 'i';
      case 'Ğ': case 'ğ': return 'g';
      case 'Ü': case 'ü': return 'u';
      case 'Ş': case 'ş': return 's';
      case 'Ö': case 'ö': return 'o';
      case 'Ç': case 'ç': return 'c';
      default: {
        const base = ch.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return base || ch.toLowerCase();
      }
    }
  }

  function normalize(str) {
    let out = '';
    for (const ch of String(str || '')) {
      out += normChar(ch);
    }
    return out;
  }

  // Türkçe aksan/harf duyarsız güvenli vurgulama (örn: "kikirdak" -> "kıkırdak" vurgulanır)
  function highlight(rawText, rawQuery) {
    const text = String(rawText || '');
    const qNorm = normalize((rawQuery || '').trim());
    if (!qNorm) return escapeHtml(text);

    const words = Array.from(new Set(qNorm.split(/\s+/).filter((w) => w.length >= 2)))
      .sort((a, b) => b.length - a.length);
    if (!words.length) return escapeHtml(text);

    // Orijinal karakter dizisi ile normalize dizi arasında indeks haritası kur
    const chars = Array.from(text);
    let normStr = '';
    const normToOrig = [];
    for (let i = 0; i < chars.length; i++) {
      const nc = normChar(chars[i]);
      for (let k = 0; k < nc.length; k++) {
        normStr += nc[k];
        normToOrig.push(i);
      }
    }

    const ranges = [];
    for (const w of words) {
      let idx = normStr.indexOf(w);
      while (idx !== -1) {
        const startOrig = normToOrig[idx];
        const endOrig = normToOrig[idx + w.length - 1] + 1;
        ranges.push([startOrig, endOrig]);
        idx = normStr.indexOf(w, idx + w.length);
      }
    }

    if (!ranges.length) return escapeHtml(text);

    // Çakışan aralıkları birleştir
    ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const merged = [ranges[0]];
    for (let i = 1; i < ranges.length; i++) {
      const prev = merged[merged.length - 1];
      const cur = ranges[i];
      if (cur[0] <= prev[1]) {
        prev[1] = Math.max(prev[1], cur[1]);
      } else {
        merged.push(cur);
      }
    }

    let html = '';
    let cursor = 0;
    for (const [start, end] of merged) {
      if (start > cursor) html += escapeHtml(chars.slice(cursor, start).join(''));
      html += '<mark>' + escapeHtml(chars.slice(start, end).join('')) + '</mark>';
      cursor = end;
    }
    if (cursor < chars.length) html += escapeHtml(chars.slice(cursor).join(''));
    return html;
  }

  function matchesOrigin(item, originVal) {
    if (originVal === 'Tümü') return true;
    if (originVal === 'both') return item.origin === 'Metin + Görsel';
    if (originVal === 'has-image') return item.origin === 'Görsel' || item.origin === 'Metin + Görsel';
    if (originVal === 'only-image') return item.origin === 'Görsel';
    if (originVal === 'has-text') return item.origin === 'Metin' || item.origin === 'Metin + Görsel';
    if (originVal === 'only-text') return item.origin === 'Metin';
    return true;
  }

  function getFiltered(ignoreLetter = false) {
    const qNorm = normalize(state.query.trim());
    const qWords = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];

    const list = INDEXED.filter((item) => {
      if (state.onlyFavs && !favorites.has(item._id)) return false;
      if (state.topic !== 'Tümü' && !item.topics.includes(state.topic)) return false;
      if (state.region !== 'Tümü' && !item.regions.includes(state.region)) return false;
      if (state.category !== 'Tümü' && item.category !== state.category) return false;
      if (!matchesOrigin(item, state.origin)) return false;
      if (!ignoreLetter && state.letter !== 'Tümü' && item._first !== state.letter) return false;

      if (qWords.length) {
        const allInHay = qWords.every((w) => item._hay.includes(w));
        if (!allInHay) {
          const multiTermHit = qWords.length > 1 && qWords.some((w) => w.length >= 3 && item._termNorm.includes(w));
          if (!multiTermHit) return false;
        }
      }
      return true;
    });

    // Sıralama: kullanıcı açıkça sıralama seçtiyse ona uy; "auto" ise aramada ilgililik, aksi halde A-Z
    if (state.sort === 'za') {
      list.sort((a, b) => b._termNorm.localeCompare(a._termNorm));
    } else if (state.sort === 'freq') {
      list.sort((a, b) => (b.count || 0) - (a.count || 0) || a._termNorm.localeCompare(b._termNorm));
    } else if (state.sort === 'az' || !qNorm) {
      list.sort((a, b) => a._termNorm.localeCompare(b._termNorm));
    } else {
      list.sort((a, b) => {
        const aExact = qWords.some((w) => a._termNorm === w || a._termNorm.startsWith(w + ' ')) ? 0 : 1;
        const bExact = qWords.some((w) => b._termNorm === w || b._termNorm.startsWith(w + ' ')) ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
        const aStarts = qWords.some((w) => a._termNorm.startsWith(w)) ? 0 : 1;
        const bStarts = qWords.some((w) => b._termNorm.startsWith(w)) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a._termNorm.localeCompare(b._termNorm);
      });
    }

    return list;
  }

  /* ===== ARAYÜZ OLUŞTURUCULAR ===== */
  function buildTopicTabs() {
    elTopicTabs.innerHTML = '';
    TOPICS.forEach((t) => {
      const cnt = t.id === 'Tümü' ? INDEXED.length : INDEXED.filter((x) => x.topics.includes(t.id)).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = 'topic-tab' + (state.topic === t.id ? ' active' : '');
      btn.innerHTML = `<span aria-hidden="true">${t.icon}</span><span>${escapeHtml(t.label)}</span><span class="tab-cnt">${cnt}</span>`;
      btn.onclick = () => {
        state.topic = t.id;
        state.region = 'Tümü';
        state.limit = PAGE_SIZE;
        populateRegions();
        updateTopicTabs();
        render();
      };
      elTopicTabs.appendChild(btn);
    });
  }

  function updateTopicTabs() {
    elTopicTabs.querySelectorAll('.topic-tab').forEach((btn, idx) => {
      const isActive = TOPICS[idx].id === state.topic;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
  }

  // Dinamik olarak verideki tüm bölgeleri topla (hardcode eksikliği olmaz)
  function populateRegions() {
    const regionCounts = new Map();
    INDEXED.forEach((item) => {
      if (state.topic !== 'Tümü' && !item.topics.includes(state.topic)) return;
      (item.regions || []).forEach((r) => {
        regionCounts.set(r, (regionCounts.get(r) || 0) + 1);
      });
    });

    const sortedRegions = Array.from(regionCounts.keys()).sort((a, b) => a.localeCompare(b, 'tr'));
    elRegion.innerHTML = `<option value="Tümü">Tüm Slaytlar (${sortedRegions.length})</option>`;
    sortedRegions.forEach((r) => {
      const opt = document.createElement('option');
      opt.value = r;
      opt.textContent = `${r} (${regionCounts.get(r)})`;
      elRegion.appendChild(opt);
    });

    elRegion.value = sortedRegions.includes(state.region) ? state.region : 'Tümü';
    state.region = elRegion.value;
  }

  function populateCategories() {
    elCategory.innerHTML = '';
    Object.keys(CAT_LABELS).forEach((key) => {
      const cnt = key === 'Tümü' ? INDEXED.length : INDEXED.filter((x) => x.category === key).length;
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = key === 'Tümü' ? CAT_LABELS[key] : `${CAT_LABELS[key]} (${cnt})`;
      elCategory.appendChild(opt);
    });
  }

  function renderAlphaBar(availableLetters) {
    elAlpha.innerHTML = '';
    const letters = ['Tümü', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];
    letters.forEach((ch) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'alpha-btn' + (state.letter === ch ? ' active' : '');
      btn.textContent = ch;
      if (ch !== 'Tümü' && !availableLetters.has(ch)) btn.disabled = true;
      btn.onclick = () => {
        state.letter = ch;
        state.limit = PAGE_SIZE;
        render();
      };
      elAlpha.appendChild(btn);
    });
  }

  function renderActiveChips() {
    const chips = [];
    if (state.onlyFavs) chips.push({ label: 'Sadece Favoriler', clear: () => { state.onlyFavs = false; elFavFilterBtn.setAttribute('aria-pressed', 'false'); } });
    if (state.topic !== 'Tümü') chips.push({ label: `Konu: ${state.topic}`, clear: () => { state.topic = 'Tümü'; state.region = 'Tümü'; populateRegions(); updateTopicTabs(); } });
    if (state.region !== 'Tümü') chips.push({ label: `Slayt: ${state.region}`, clear: () => { state.region = 'Tümü'; elRegion.value = 'Tümü'; } });
    if (state.category !== 'Tümü') chips.push({ label: `Tür: ${CAT_LABELS[state.category]}`, clear: () => { state.category = 'Tümü'; elCategory.value = 'Tümü'; } });
    if (state.origin !== 'Tümü') chips.push({ label: `Kaynak: ${ORIGIN_LABELS[state.origin]}`, clear: () => { state.origin = 'Tümü'; elOrigin.value = 'Tümü'; } });
    if (state.letter !== 'Tümü') chips.push({ label: `Harf: ${state.letter}`, clear: () => { state.letter = 'Tümü'; } });
    if (state.query.trim()) chips.push({ label: `Arama: "${state.query.trim()}"`, clear: () => { state.query = ''; elSearch.value = ''; elClear.style.display = 'none'; } });

    elChips.innerHTML = '';
    chips.forEach((c) => {
      const span = document.createElement('span');
      span.className = 'active-chip';
      span.innerHTML = `${escapeHtml(c.label)} <button type="button" aria-label="Filtreyi kaldır">✕</button>`;
      span.querySelector('button').onclick = () => {
        c.clear();
        state.limit = PAGE_SIZE;
        render();
      };
      elChips.appendChild(span);
    });

    if (chips.length >= 2) {
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'reset-btn';
      reset.textContent = 'Tümünü Sıfırla';
      reset.onclick = resetAllFilters;
      elChips.appendChild(reset);
    }
  }

  function resetAllFilters() {
    state.topic = 'Tümü';
    state.region = 'Tümü';
    state.category = 'Tümü';
    state.origin = 'Tümü';
    state.letter = 'Tümü';
    state.sort = 'auto';
    state.query = '';
    state.onlyFavs = false;
    state.limit = PAGE_SIZE;
    elSearch.value = '';
    elClear.style.display = 'none';
    elCategory.value = 'Tümü';
    elOrigin.value = 'Tümü';
    elSort.value = 'auto';
    elFavFilterBtn.setAttribute('aria-pressed', 'false');
    populateRegions();
    updateTopicTabs();
    render();
  }

  function cardHtml(item) {
    const isFav = favorites.has(item._id);
    const topicBadges = item.topics
      .map((t) => `<span class="badge-tag tag-topic">${escapeHtml(t)}</span>`)
      .join('');
    const catBadge = `<span class="badge-tag tag-cat">${escapeHtml(CAT_LABELS[item.category] || item.category)}</span>`;
    const origBadge = `<span class="badge-tag tag-origin">${escapeHtml(item.origin)}</span>`;
    const freqBadge = item.count ? `<span class="badge-tag tag-freq" title="Slaytlarda geçme sayısı">${item.count}×</span>` : '';

    const examplesHtml = (item.examples && item.examples.length)
      ? `<div class="examples">
           <div class="examples-title">Slaytta Geçtiği Yer</div>
           ${item.examples.slice(0, 2).map((ex) => `<div class="ex-line">• ${highlight(ex, state.query)}</div>`).join('')}
         </div>`
      : '';

    const extraSources = Math.max(0, (item.sources || []).length - 3);
    const sourcesHtml = (item.sources && item.sources.length)
      ? `<div class="sources">
           ${item.sources.slice(0, 3).map((s) => `<span class="src-chip">${escapeHtml(s)}</span>`).join('')}
           ${extraSources > 0 ? `<button type="button" class="src-more-btn" data-open="${item._id}">+${extraSources} slayt</button>` : ''}
         </div>`
      : '';

    return `
      <article class="card" data-id="${item._id}">
        <div class="card-head">
          <h2 class="term" data-open="${item._id}">${highlight(item.term, state.query)}</h2>
          <div class="card-actions">
            <button type="button" class="icon-btn" data-copy-id="${item._id}" title="Terimi kopyala" aria-label="Terimi kopyala">📋</button>
            <button type="button" class="icon-btn ${isFav ? 'is-fav' : ''}" data-fav-id="${item._id}" title="${isFav ? 'Favoriden çıkar' : 'Favoriye ekle'}" aria-label="Favori">${isFav ? '★' : '☆'}</button>
          </div>
        </div>
        <div class="meta-row">
          ${topicBadges}
          ${catBadge}
          ${origBadge}
          ${freqBadge}
        </div>
        <div class="meaning">${highlight(item.meaning, state.query)}</div>
        ${examplesHtml}
        ${sourcesHtml}
      </article>
    `;
  }

  function render() {
    const baseMatches = getFiltered(true);
    const availLetters = new Set(baseMatches.map((x) => x._first));
    if (state.letter !== 'Tümü' && !availLetters.has(state.letter)) {
      state.letter = 'Tümü';
    }
    renderAlphaBar(availLetters);

    const filtered = state.letter === 'Tümü' ? baseMatches : getFiltered(false);
    renderActiveChips();

    elCount.textContent = `${filtered.length.toLocaleString('tr-TR')} terim bulundu`;
    elGrid.classList.toggle('list-view', state.view === 'list');

    if (!filtered.length) {
      elGrid.innerHTML = `
        <div class="empty">
          <h3>Eşleşen terim bulunamadı</h3>
          <p>Arama kelimesini değiştirmeyi veya aktif filtreleri sıfırlamayı deneyin.</p>
          <button class="load-btn primary" type="button" id="emptyResetBtn">Filtreleri Sıfırla</button>
        </div>
      `;
      document.getElementById('emptyResetBtn').onclick = resetAllFilters;
      elLoadMore.innerHTML = '';
      return;
    }

    const visible = filtered.slice(0, state.limit);
    elGrid.innerHTML = visible.map(cardHtml).join('');

    if (filtered.length > visible.length) {
      const remaining = filtered.length - visible.length;
      elLoadMore.innerHTML = `
        <button class="load-btn primary" type="button" id="loadMoreBtn">Daha Fazla Göster (+${Math.min(PAGE_SIZE, remaining)})</button>
        <button class="load-btn" type="button" id="showAllBtn">Tümünü Göster (${filtered.length})</button>
      `;
      document.getElementById('loadMoreBtn').onclick = () => {
        state.limit += PAGE_SIZE;
        render();
      };
      document.getElementById('showAllBtn').onclick = () => {
        state.limit = filtered.length;
        render();
      };
    } else {
      elLoadMore.innerHTML = '';
    }
  }

  /* ===== TERİM DETAY MODALI ===== */
  function openDetailModal(item) {
    if (!item) return;
    activeDetailItem = item;
    elDetailTitle.textContent = item.term;

    const topicBadges = item.topics.map((t) => `<span class="badge-tag tag-topic">${escapeHtml(t)}</span>`).join('');
    const catBadge = `<span class="badge-tag tag-cat">${escapeHtml(CAT_LABELS[item.category] || item.category)}</span>`;
    const origBadge = `<span class="badge-tag tag-origin">${escapeHtml(item.origin)}</span>`;
    const freqBadge = item.count ? `<span class="badge-tag tag-freq">${item.count} kez geçiyor</span>` : '';
    elDetailMeta.innerHTML = `${topicBadges}${catBadge}${origBadge}${freqBadge}`;

    const examplesBlock = (item.examples && item.examples.length)
      ? `<div>
           <div class="modal-section-label">Slaytta Geçtiği İfadeler (${item.examples.length})</div>
           <div class="examples">
             ${item.examples.map((ex) => `<div class="ex-line">• ${escapeHtml(ex)}</div>`).join('')}
           </div>
         </div>`
      : '';

    const sourcesBlock = (item.sources && item.sources.length)
      ? `<div>
           <div class="modal-section-label">Tüm Slayt Kaynakları (${item.sources.length})</div>
           <div class="meta-row">
             ${item.sources.map((s) => `<span class="src-chip">${escapeHtml(s)}</span>`).join('')}
           </div>
         </div>`
      : '';

    elDetailBody.innerHTML = `
      <div>
        <div class="modal-section-label">Türkçe Anlamı</div>
        <div class="meaning">${escapeHtml(item.meaning)}</div>
      </div>
      ${examplesBlock}
      ${sourcesBlock}
    `;

    syncDetailFavBtn();
    elDetailModal.hidden = false;
  }

  function syncDetailFavBtn() {
    if (!activeDetailItem) return;
    const isFav = favorites.has(activeDetailItem._id);
    elDetailFav.textContent = isFav ? '★ Favorilerde' : '☆ Favoriye Ekle';
    elDetailFav.classList.toggle('is-fav', isFav);
  }

  function closeDetailModal() {
    elDetailModal.hidden = true;
    activeDetailItem = null;
  }

  /* ===== HIZLI TEKRAR (FLASHCARD) MODALI ===== */
  function openFlashcards() {
    const pool = getFiltered(false);
    if (!pool.length) {
      showToast('Çalışılacak terim bulunamadı. Filtreleri genişletin.');
      return;
    }
    flashDeck = [...pool].sort(() => Math.random() - 0.5).slice(0, 30);
    flashIndex = 0;
    flashRevealed = false;
    renderFlashcard();
    elFlashModal.hidden = false;
  }

  function renderFlashcard() {
    const item = flashDeck[flashIndex];
    if (!item) return;
    elFlashProgress.textContent = `${flashIndex + 1} / ${flashDeck.length} kart`;
    elFlashProgressBar.style.width = `${((flashIndex + 1) / flashDeck.length) * 100}%`;

    const isFav = favorites.has(item._id);
    elFlashFav.textContent = isFav ? '★ Favori' : '☆ Favori';
    elFlashFav.classList.toggle('is-fav', isFav);

    if (!flashRevealed) {
      elFlashContent.innerHTML = `
        <div class="meta-row" style="justify-content:center;">
          ${item.topics.map((t) => `<span class="badge-tag tag-topic">${escapeHtml(t)}</span>`).join('')}
          <span class="badge-tag tag-cat">${escapeHtml(CAT_LABELS[item.category] || item.category)}</span>
        </div>
        <div class="flashcard-term">${escapeHtml(item.term)}</div>
      `;
      elFlashHint.textContent = 'Anlamı görmek için karta tıklayın veya Boşluk tuşuna basın';
    } else {
      const ex = item.examples && item.examples[0]
        ? `<div class="examples" style="width:100%; text-align:left;"><div class="examples-title">Örnek</div><div class="ex-line">• ${escapeHtml(item.examples[0])}</div></div>`
        : '';
      elFlashContent.innerHTML = `
        <div class="flashcard-term" style="font-size:1.2rem;">${escapeHtml(item.term)}</div>
        <div class="flashcard-meaning">${escapeHtml(item.meaning)}</div>
        ${ex}
      `;
      elFlashHint.textContent = 'Sonraki kart için → tuşuna basın';
    }
  }

  function closeFlashcards() {
    elFlashModal.hidden = true;
  }

  function toggleFavorite(id) {
    if (favorites.has(id)) {
      favorites.delete(id);
      showToast('Favorilerden çıkarıldı.');
    } else {
      favorites.add(id);
      showToast('Favorilere eklendi.');
    }
    saveFavorites();
    render();
    if (activeDetailItem && activeDetailItem._id === id) syncDetailFavBtn();
    if (!elFlashModal.hidden && flashDeck[flashIndex]?._id === id) renderFlashcard();
  }

  async function copyTerm(item) {
    const text = `${item.term} — ${item.meaning}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const inp = document.createElement('textarea');
      inp.value = text;
      document.body.appendChild(inp);
      inp.select();
      document.execCommand('copy');
      document.body.removeChild(inp);
    }
    showToast(`"${item.term}" kopyalandı.`);
  }

  /* ===== OLAY DİNLEYİCİLERİ ===== */
  elGrid.addEventListener('click', (e) => {
    const favBtn = e.target.closest('[data-fav-id]');
    if (favBtn) {
      toggleFavorite(favBtn.getAttribute('data-fav-id'));
      return;
    }
    const copyBtn = e.target.closest('[data-copy-id]');
    if (copyBtn) {
      const item = TERM_BY_ID.get(copyBtn.getAttribute('data-copy-id'));
      if (item) copyTerm(item);
      return;
    }
    const openEl = e.target.closest('[data-open]');
    if (openEl) {
      const item = TERM_BY_ID.get(openEl.getAttribute('data-open'));
      if (item) openDetailModal(item);
    }
  });

  let searchTimer = null;
  elSearch.addEventListener('input', (e) => {
    const val = e.target.value;
    elClear.style.display = val ? 'flex' : 'none';
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = val;
      state.limit = PAGE_SIZE;
      if (val.trim() && state.letter !== 'Tümü') state.letter = 'Tümü';
      render();
    }, 100);
  });

  elClear.addEventListener('click', () => {
    state.query = '';
    elSearch.value = '';
    elClear.style.display = 'none';
    state.limit = PAGE_SIZE;
    elSearch.focus();
    render();
  });

  elRegion.addEventListener('change', () => { state.region = elRegion.value; state.limit = PAGE_SIZE; render(); });
  elCategory.addEventListener('change', () => { state.category = elCategory.value; state.limit = PAGE_SIZE; render(); });
  elOrigin.addEventListener('change', () => { state.origin = elOrigin.value; state.limit = PAGE_SIZE; render(); });
  elSort.addEventListener('change', () => { state.sort = elSort.value; render(); });

  elFavFilterBtn.addEventListener('click', () => {
    state.onlyFavs = !state.onlyFavs;
    state.limit = PAGE_SIZE;
    elFavFilterBtn.setAttribute('aria-pressed', String(state.onlyFavs));
    render();
  });

  document.getElementById('randomBtn').addEventListener('click', () => {
    const pool = getFiltered(false);
    const list = pool.length ? pool : INDEXED;
    if (!list.length) return;
    openDetailModal(list[Math.floor(Math.random() * list.length)]);
  });

  document.getElementById('flashcardBtn').addEventListener('click', openFlashcards);

  document.getElementById('viewGridBtn').addEventListener('click', () => {
    state.view = 'grid';
    document.getElementById('viewGridBtn').classList.add('active');
    document.getElementById('viewListBtn').classList.remove('active');
    render();
  });

  document.getElementById('viewListBtn').addEventListener('click', () => {
    state.view = 'list';
    document.getElementById('viewListBtn').classList.add('active');
    document.getElementById('viewGridBtn').classList.remove('active');
    render();
  });

  // Modal olayları
  elDetailClose.addEventListener('click', closeDetailModal);
  elDetailModal.addEventListener('click', (e) => { if (e.target === elDetailModal) closeDetailModal(); });
  elDetailCopy.addEventListener('click', () => { if (activeDetailItem) copyTerm(activeDetailItem); });
  elDetailFav.addEventListener('click', () => { if (activeDetailItem) toggleFavorite(activeDetailItem._id); });

  elFlashClose.addEventListener('click', closeFlashcards);
  elFlashModal.addEventListener('click', (e) => { if (e.target === elFlashModal) closeFlashcards(); });
  elFlashcard.addEventListener('click', () => { flashRevealed = !flashRevealed; renderFlashcard(); });
  elFlashFlip.addEventListener('click', () => { flashRevealed = !flashRevealed; renderFlashcard(); });
  elFlashPrev.addEventListener('click', () => {
    flashIndex = (flashIndex - 1 + flashDeck.length) % flashDeck.length;
    flashRevealed = false;
    renderFlashcard();
  });
  elFlashNext.addEventListener('click', () => {
    flashIndex = (flashIndex + 1) % flashDeck.length;
    flashRevealed = false;
    renderFlashcard();
  });
  elFlashFav.addEventListener('click', () => {
    const cur = flashDeck[flashIndex];
    if (cur) toggleFavorite(cur._id);
  });

  // Klavye kısayolları
  document.addEventListener('keydown', (e) => {
    if (!elDetailModal.hidden && e.key === 'Escape') {
      closeDetailModal();
      return;
    }
    if (!elFlashModal.hidden) {
      if (e.key === 'Escape') closeFlashcards();
      else if (e.key === ' ') { e.preventDefault(); flashRevealed = !flashRevealed; renderFlashcard(); }
      else if (e.key === 'ArrowRight') elFlashNext.click();
      else if (e.key === 'ArrowLeft') elFlashPrev.click();
      return;
    }
    if (e.key === '/' && document.activeElement !== elSearch && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      e.preventDefault();
      elSearch.focus();
    } else if (e.key === 'Escape' && document.activeElement === elSearch) {
      if (elSearch.value) elClear.click();
      else elSearch.blur();
    }
  });

  // Tema yönetimi (sistem tercihini + localStorage'ı destekler)
  const themeBtn = document.getElementById('themeToggle');
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    themeBtn.innerHTML = theme === 'dark'
      ? '☀️ <span class="btn-label">Açık</span>'
      : '🌙 <span class="btn-label">Koyu</span>';
    try { localStorage.setItem('anatomy_theme', theme); } catch {}
  }

  const savedTheme = (() => {
    try { return localStorage.getItem('anatomy_theme'); } catch { return null; }
  })();
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(savedTheme || (prefersDark ? 'dark' : 'light'));

  themeBtn.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme');
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  });

  // Yukarı çık butonu
  const topBtn = document.getElementById('topBtn');
  window.addEventListener('scroll', () => {
    topBtn.style.display = window.scrollY > 420 ? 'flex' : 'none';
  }, { passive: true });
  topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

  /* ===== VERİYİ YÜKLE VE BAŞLAT ===== */
  async function init() {
    updateFavCounters();
    try {
      const res = await fetch('./terms.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const terms = await res.json();

      INDEXED = terms.map((item, idx) => {
        const id = `t_${idx}`;
        const indexedItem = {
          ...item,
          _id: id,
          _first: normalize(item.term).charAt(0).toUpperCase(),
          _termNorm: normalize(item.term),
          _hay: normalize(
            `${item.term} ${item.meaning} ${(item.examples || []).join(' ')} ${(item.regions || []).join(' ')}`
          )
        };
        TERM_BY_ID.set(id, indexedItem);
        return indexedItem;
      });

      const formattedCount = INDEXED.length.toLocaleString('tr-TR');
      elTotalBadge.textContent = `${formattedCount} Terim`;
      elStatTotal.textContent = formattedCount;

      buildTopicTabs();
      populateRegions();
      populateCategories();
      render();
    } catch (err) {
      elCount.textContent = 'Veri yüklenemedi';
      elGrid.innerHTML = `
        <div class="empty">
          <h3>Terim listesi yüklenirken hata oluştu</h3>
          <p>${escapeHtml(err.message)}. Lütfen sayfayı yenileyin veya yerel bir HTTP sunucusu üzerinden açın.</p>
        </div>
      `;
    }
  }

  init();
})();
