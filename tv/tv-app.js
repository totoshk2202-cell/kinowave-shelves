'use strict';

(function () {
  var POSTER_OWNER = 'totoshk2202-cell';
  var IS_LOCAL_APP = (location.protocol === 'file:' || location.hostname === '127.0.0.1');
  var REMOTE_BASE = 'https://totoshk2202-cell.github.io/kinowave-shelves/';
  var LOCAL_HELPER = 'http://127.0.0.1:8765';
  var DEFAULT_MIRRORS = [
    'https://kinokino.win',
    'https://www.sspoisk.ru',
    'https://fixtyflux.cfd'
  ];

  var GENRE_LABELS = {
    comedy: 'Комедии', action: 'Боевики', mystery: 'Детективы', drama: 'Драмы',
    scifi: 'Фантастика', adventure: 'Приключения', crime: 'Криминал',
    thriller: 'Триллеры', horror: 'Ужасы', fantasy: 'Фэнтези', family: 'Семейные',
    animation: 'Мультфильмы', musical: 'Мюзиклы', romance: 'Мелодрамы',
    history: 'Исторические', biography: 'Биографии', war: 'Военные',
    documentary: 'Документальные', western: 'Вестерны', sport: 'Спорт'
  };

  var FAST_GENRES = [
    'comedy', 'action', 'mystery', 'drama', 'scifi', 'adventure', 'crime',
    'thriller', 'horror', 'fantasy', 'family', 'musical', 'romance',
    'history', 'biography', 'war', 'documentary', 'western', 'sport'
  ];
  var FAST_GENRE_BIT = {};
  for (var gi = 0; gi < FAST_GENRES.length; gi++) {
    FAST_GENRE_BIT[FAST_GENRES[gi]] = 1 << gi;
  }

  function $(id) { return document.getElementById(id); }

  // State
  var fastCatalog = null;
  var kpShelves = { movies: [], top250: [], series: [], animation: [] };
  var mirrors = DEFAULT_MIRRORS.slice();
  var activeMirrorIdx = 0;
  try {
    var savedMir = localStorage.getItem('kw_tv_mirror');
    if (savedMir) {
      var idxM = mirrors.indexOf(savedMir);
      if (idxM >= 0) activeMirrorIdx = idxM;
    }
  } catch (e) {}

  var favorites = [];
  var historyList = [];
  try {
    var fRaw = JSON.parse(localStorage.getItem('kw_tv_favs') || '[]');
    if (Array.isArray(fRaw)) favorites = fRaw;
    var hRaw = JSON.parse(localStorage.getItem('kw_tv_hist') || '[]');
    if (Array.isArray(hRaw)) historyList = hRaw;
  } catch (e) {}

  function saveFavs() {
    try { localStorage.setItem('kw_tv_favs', JSON.stringify(favorites.slice(0, 200))); } catch (e) {}
  }
  function saveHist() {
    try { localStorage.setItem('kw_tv_hist', JSON.stringify(historyList.slice(0, 60))); } catch (e) {}
  }

  var activeSection = 'home';
  var heroRow = null;
  var activeDetailRow = null;
  var activePlayerRow = null;
  var lastFocusedBeforeModal = null;

  // Catalog filter state
  var catKind = 'film';
  var catGenre = '';
  var catSort = 0;
  var catYear = '';
  var catScore = 0;
  var catPage = 1;
  var catTotalPages = 1;

  // Posters
  function posterUrlsForRow(row) {
    var urls = [];
    var id = String(row.id || '');
    var kind = row.kind === 'series' ? 'series' : 'film';
    var validId = /^[1-9][0-9]{0,11}$/.test(id);
    var kpFast = validId ? ('https://st.kp.yandex.net/images/film_iphone/iphone360_' + id + '.jpg') : '';
    var p = (typeof row.posterUrl === 'string' && row.posterUrl.indexOf('https://') === 0) ? row.posterUrl : '';

    if (p && p.indexOf('cdn.jsdelivr.net') >= 0) urls.push(p);

    var cdnUrls = [];
    if (validId) {
      var num = Number(id);
      var shard = num % 3;
      var bucket = String(num % 100);
      if (bucket.length < 2) bucket = '0' + bucket;
      cdnUrls.push('https://cdn.jsdelivr.net/gh/' + POSTER_OWNER + '/naiti-film-posters-' + shard + '@main/' + kind + '/' + bucket + '/' + id + '.webp');
      cdnUrls.push('https://cdn.jsdelivr.net/gh/' + POSTER_OWNER + '/kinowave-shelves@main/extra/' + kind + '/' + id + '.webp');
    }

    if (row.hasCdn === false) {
      if (kpFast && urls.indexOf(kpFast) < 0) urls.push(kpFast);
      if (p && urls.indexOf(p) < 0) urls.push(p);
      for (var i = 0; i < cdnUrls.length; i++) if (urls.indexOf(cdnUrls[i]) < 0) urls.push(cdnUrls[i]);
    } else {
      for (var j = 0; j < cdnUrls.length; j++) if (urls.indexOf(cdnUrls[j]) < 0) urls.push(cdnUrls[j]);
      if (kpFast && urls.indexOf(kpFast) < 0) urls.push(kpFast);
      if (p && urls.indexOf(p) < 0) urls.push(p);
    }
    return urls;
  }

  function attachPoster(box, row) {
    var fb = document.createElement('div');
    fb.className = 'poster-fb';
    var mark = document.createElement('div');
    mark.className = 'poster-fb-mark';
    mark.textContent = (row.title || '?').trim().charAt(0).toUpperCase();
    var nm = document.createElement('div');
    nm.className = 'poster-fb-name';
    nm.textContent = row.title || '';
    fb.appendChild(mark);
    fb.appendChild(nm);
    box.appendChild(fb);

    var urls = posterUrlsForRow(row);
    if (!urls.length) return;

    var img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    var idx = 0;
    img.onload = function () {
      var cur = urls[idx] || '';
      var isPlaceholder = cur.indexOf('st.kp.yandex.net') >= 0 && img.naturalWidth <= 150;
      if (img.naturalWidth > 0 && !isPlaceholder) {
        img.classList.add('loaded');
        fb.hidden = true;
      } else {
        next();
      }
    };
    function next() {
      idx++;
      if (idx < urls.length) {
        img.src = urls[idx];
      } else {
        if (img.parentNode) img.parentNode.removeChild(img);
        fb.hidden = false;
      }
    }
    img.onerror = next;
    img.src = urls[0];
    box.appendChild(img);
  }

  function makeCard(row, preferredGenre) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card focusable';

    var poster = document.createElement('div');
    poster.className = 'card-poster';
    attachPoster(poster, row);

    if (typeof row.score === 'number' && isFinite(row.score) && row.score > 0) {
      var badge = document.createElement('span');
      badge.className = 'card-score' + (row.score >= 8.2 ? ' gold' : row.score >= 7.0 ? ' high' : '');
      badge.textContent = row.score.toFixed(1);
      poster.appendChild(badge);
    }

    var title = document.createElement('div');
    title.className = 'card-title';
    title.textContent = row.title || '';

    var subParts = [];
    if (row.year) subParts.push(String(row.year));
    var gLabel = '';
    if (preferredGenre && GENRE_LABELS[preferredGenre]) {
      gLabel = GENRE_LABELS[preferredGenre];
    } else if (Array.isArray(row.genres) && row.genres.length) {
      for (var i = 0; i < row.genres.length; i++) {
        if (GENRE_LABELS[row.genres[i]]) { gLabel = GENRE_LABELS[row.genres[i]]; break; }
      }
    } else if (row.kind === 'series') {
      gLabel = 'Сериал';
    }
    if (gLabel) subParts.push(gLabel);

    var sub = document.createElement('div');
    sub.className = 'card-sub';
    sub.textContent = subParts.join(' · ') || '\u00A0';

    btn.appendChild(poster);
    btn.appendChild(title);
    btn.appendChild(sub);
    btn.addEventListener('click', function () { openDetail(row); });
    return btn;
  }

  // Binary 250k catalog loader (works on both modern and legacy LG webOS via pako fallback)
  function loadFastCatalog() {
    var catUrl = (IS_LOCAL_APP ? (REMOTE_BASE + 'tv/') : '') + 'catalog-250k.bin';
    return fetch(catUrl)
      .then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.arrayBuffer();
      })
      .then(function (rawBuf) {
        if (typeof DecompressionStream === 'function') {
          try {
            var stream = new Blob([rawBuf]).stream().pipeThrough(new DecompressionStream('gzip'));
            return new Response(stream).arrayBuffer();
          } catch (e) {}
        }
        if (window.pako && typeof window.pako.ungzip === 'function') {
          var u8 = window.pako.ungzip(new Uint8Array(rawBuf));
          return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
        }
        throw new Error('No gzip decoder');
      })
      .then(function (ab) {
        var dv = new DataView(ab);
        if (dv.getUint8(0) !== 75 || dv.getUint8(1) !== 87 || dv.getUint8(2) !== 50 || dv.getUint8(3) !== 53) {
          throw new Error('Bad catalog magic');
        }
        var count = dv.getUint32(8, true);
        var titlesLen = dv.getUint32(12, true);
        var off = 16;
        var ids = new Uint32Array(ab, off, count); off += 4 * count;
        var gmasks = new Uint32Array(ab, off, count); off += 4 * count;
        var years = new Uint16Array(ab, off, count); off += 2 * count;
        var scores10 = new Uint8Array(ab, off, count); off += count;
        var flags = new Uint8Array(ab, off, count); off += count;
        var titleBytes = new Uint8Array(ab, off, titlesLen);
        var titlesText = typeof TextDecoder === 'function'
          ? new TextDecoder('utf-8').decode(titleBytes)
          : decodeUtf8Fallback(titleBytes);
        var titles = titlesText.split('\n');
        fastCatalog = { count: count, ids: ids, gmasks: gmasks, years: years, scores10: scores10, flags: flags, titles: titles };
        $('catalog-count-foot').textContent = 'База: ' + count.toLocaleString('ru-RU') + ' видео';
        $('catalog-heading').textContent = 'Каталог · ' + count.toLocaleString('ru-RU');
        renderHome();
        if (activeSection === 'catalog') renderCatalog();
      })
      .catch(function (err) {
        $('catalog-count-foot').textContent = 'Ошибка базы: ' + (err && err.message ? err.message : 'net');
      });
  }

  function decodeUtf8Fallback(bytes) {
    var out = '';
    var i = 0;
    while (i < bytes.length) {
      var c = bytes[i++];
      if (c < 128) out += String.fromCharCode(c);
      else if (c > 191 && c < 224) out += String.fromCharCode(((c & 31) << 6) | (bytes[i++] & 63));
      else out += String.fromCharCode(((c & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63));
    }
    return out;
  }

  function rowAt(fc, i) {
    var fl = fc.flags[i];
    var mask = fc.gmasks[i];
    var gs = [];
    if ((fl & 3) === 2) gs.push('animation');
    for (var b = 0; b < FAST_GENRES.length; b++) {
      if (mask & (1 << b)) gs.push(FAST_GENRES[b]);
    }
    var s10 = fc.scores10[i];
    var yr = fc.years[i];
    return {
      id: String(fc.ids[i]),
      kind: (fl & 4) ? 'series' : 'film',
      title: fc.titles[i] || '',
      year: yr || 0,
      genres: gs,
      score: s10 > 0 ? s10 / 10 : 0,
      hasCdn: (fl & 8) !== 0
    };
  }

  function queryFastCatalog(opts) {
    var fc = fastCatalog;
    if (!fc) return { total: 0, totalPages: 1, page: 1, items: [] };
    var N = fc.count;
    var gmasks = fc.gmasks, years = fc.years, scores10 = fc.scores10, flags = fc.flags;
    var kindAnim = opts.kind === 'animation' ? 2 : opts.kind === 'series' ? 1 : 0;
    var gBit = opts.genre ? (FAST_GENRE_BIT[opts.genre] || 0) : 0;
    var yFrom = opts.yearFrom || 0;
    var yTo = opts.yearTo || 9999;
    var minS10 = opts.minScore ? opts.minScore * 10 : 0;
    var pageSize = opts.pageSize || 24;
    var skipCount = !!opts.skipCount;
    var safePage = skipCount ? 1 : Math.max(1, Math.min(500, opts.page || 1));
    var start = (safePage - 1) * pageSize;
    var end = start + pageSize;
    var sortMode = opts.sortMode || 0;

    var total = 0;
    var pageIdx = [];
    var i, fl, y, s10, b, c, acc, bStart, bEnd, skipInFirst, buckets, arr, skipped, k;

    if (sortMode === 0) {
      for (i = 0; i < N; i++) {
        if ((flags[i] & 3) !== kindAnim) continue;
        if (gBit && (gmasks[i] & gBit) === 0) continue;
        if (yFrom) { y = years[i]; if (y < yFrom || y > yTo) continue; }
        if (minS10 && scores10[i] < minS10) continue;
        if (total >= start && total < end) pageIdx.push(i);
        total++;
        if (skipCount && pageIdx.length >= pageSize) break;
      }
    } else if (sortMode === 1) {
      var NUM_B = 808;
      var counts = new Int32Array(NUM_B);
      for (i = 0; i < N; i++) {
        fl = flags[i];
        if ((fl & 3) !== kindAnim) continue;
        if (gBit && (gmasks[i] & gBit) === 0) continue;
        if (yFrom) { y = years[i]; if (y < yFrom || y > yTo) continue; }
        s10 = scores10[i];
        if (minS10 && s10 < minS10) continue;
        b = ((fl & 16) ? 0 : 404) + (((fl >> 5) & 3) * 101) + (100 - s10);
        counts[b]++;
        total++;
      }
      acc = 0; bStart = -1; bEnd = -1; skipInFirst = 0;
      for (b = 0; b < NUM_B; b++) {
        c = counts[b]; if (!c) continue;
        if (bStart === -1 && acc + c > start) { bStart = b; skipInFirst = start - acc; }
        acc += c;
        if (bStart !== -1) { bEnd = b; if (acc >= end) break; }
      }
      if (bStart !== -1) {
        buckets = {};
        for (b = bStart; b <= bEnd; b++) if (counts[b] > 0) buckets[b] = [];
        for (i = 0; i < N; i++) {
          fl = flags[i];
          if ((fl & 3) !== kindAnim) continue;
          if (gBit && (gmasks[i] & gBit) === 0) continue;
          if (yFrom) { y = years[i]; if (y < yFrom || y > yTo) continue; }
          s10 = scores10[i];
          if (minS10 && s10 < minS10) continue;
          b = ((fl & 16) ? 0 : 404) + (((fl >> 5) & 3) * 101) + (100 - s10);
          if (b >= bStart && b <= bEnd && buckets[b] && buckets[b].length < end) buckets[b].push(i);
        }
        skipped = 0;
        for (b = bStart; b <= bEnd && pageIdx.length < pageSize; b++) {
          arr = buckets[b]; if (!arr) continue;
          for (k = 0; k < arr.length && pageIdx.length < pageSize; k++) {
            if (b === bStart && skipped < skipInFirst) { skipped++; continue; }
            pageIdx.push(arr[k]);
          }
        }
      }
    } else {
      var NUM_Y = 420;
      var yCounts = new Int32Array(NUM_Y);
      for (i = 0; i < N; i++) {
        fl = flags[i];
        if ((fl & 3) !== kindAnim) continue;
        if (gBit && (gmasks[i] & gBit) === 0) continue;
        y = years[i];
        if (yFrom && (y < yFrom || y > yTo)) continue;
        if (minS10 && scores10[i] < minS10) continue;
        var validY = y >= 1890 && y <= 2026;
        var yGroup = !validY ? 2 : ((fl & 128) ? 0 : 1);
        var yOff = validY ? (2026 - y) : 139;
        b = yGroup * 140 + (yOff > 139 ? 139 : yOff);
        yCounts[b]++;
        total++;
      }
      acc = 0; bStart = -1; bEnd = -1; skipInFirst = 0;
      for (b = 0; b < NUM_Y; b++) {
        c = yCounts[b]; if (!c) continue;
        if (bStart === -1 && acc + c > start) { bStart = b; skipInFirst = start - acc; }
        acc += c;
        if (bStart !== -1) { bEnd = b; if (acc >= end) break; }
      }
      if (bStart !== -1) {
        buckets = {};
        for (b = bStart; b <= bEnd; b++) if (yCounts[b] > 0) buckets[b] = [];
        for (i = 0; i < N; i++) {
          fl = flags[i];
          if ((fl & 3) !== kindAnim) continue;
          if (gBit && (gmasks[i] & gBit) === 0) continue;
          y = years[i];
          if (yFrom && (y < yFrom || y > yTo)) continue;
          if (minS10 && scores10[i] < minS10) continue;
          var vY = y >= 1890 && y <= 2026;
          var yG = !vY ? 2 : ((fl & 128) ? 0 : 1);
          var yO = vY ? (2026 - y) : 139;
          b = yG * 140 + (yO > 139 ? 139 : yO);
          if (b >= bStart && b <= bEnd && buckets[b] && buckets[b].length < end) buckets[b].push(i);
        }
        skipped = 0;
        for (b = bStart; b <= bEnd && pageIdx.length < pageSize; b++) {
          arr = buckets[b]; if (!arr) continue;
          for (k = 0; k < arr.length && pageIdx.length < pageSize; k++) {
            if (b === bStart && skipped < skipInFirst) { skipped++; continue; }
            pageIdx.push(arr[k]);
          }
        }
      }
    }

    var totalPages = skipCount ? 1 : Math.max(1, Math.min(500, Math.ceil(total / pageSize)));
    var items = [];
    for (i = 0; i < pageIdx.length; i++) items.push(rowAt(fc, pageIdx[i]));
    return { total: total, totalPages: totalPages, page: Math.min(safePage, totalPages), items: items };
  }

  function searchCatalog(rawQuery, limit) {
    var fc = fastCatalog;
    if (!fc) return [];
    var norm = String(rawQuery || '').toLowerCase().replace(/ё/g, 'е').trim();
    if (norm.length < 2) return [];
    var tokens = norm.split(/[^a-zа-я0-9]+/i).filter(Boolean);
    if (!tokens.length) return [];
    var exact = [], starts = [], contains = [];
    var titles = fc.titles;
    for (var i = 0; i < fc.count; i++) {
      var t = titles[i];
      if (!t) continue;
      var nt = t.toLowerCase().replace(/ё/g, 'е');
      var ok = true;
      for (var k = 0; k < tokens.length; k++) {
        if (nt.indexOf(tokens[k]) < 0) { ok = false; break; }
      }
      if (!ok) continue;
      if (nt === norm) exact.push(i);
      else if (nt.indexOf(norm) === 0) starts.push(i);
      else contains.push(i);
      if (exact.length + starts.length + contains.length >= limit * 3 && exact.length >= 6) break;
    }
    var merged = exact.concat(starts, contains).slice(0, limit);
    var out = [];
    for (var m = 0; m < merged.length; m++) out.push(rowAt(fc, merged[m]));
    return out;
  }

  // Home rendering
  function renderHero(row) {
    if (!row) return;
    heroRow = row;
    $('hero-title').textContent = row.title || '';
    var meta = $('hero-meta');
    meta.innerHTML = '';
    if (row.score) {
      var sp = document.createElement('span');
      sp.className = 'hero-score';
      sp.textContent = Number(row.score).toFixed(1);
      meta.appendChild(sp);
    }
    var parts = [];
    if (row.year) parts.push(String(row.year));
    parts.push(row.kind === 'series' ? 'Сериал' : 'Фильм');
    if (Array.isArray(row.genres)) {
      var gl = [];
      for (var i = 0; i < row.genres.length && gl.length < 3; i++) {
        if (GENRE_LABELS[row.genres[i]]) gl.push(GENRE_LABELS[row.genres[i]]);
      }
      if (gl.length) parts.push(gl.join(', '));
    }
    var txt = document.createElement('span');
    txt.textContent = parts.join(' · ');
    meta.appendChild(txt);

    var urls = posterUrlsForRow(row);
    var bg = $('hero-bg');
    if (urls.length) {
      bg.src = urls[0];
      bg.onerror = function () { if (urls[1] && bg.src !== urls[1]) bg.src = urls[1]; };
    }
  }

  function buildShelf(title, rows, gotoOpts, preferredGenre) {
    if (!rows || !rows.length) return null;
    var wrap = document.createElement('div');
    wrap.className = 'shelf-block';
    var head = document.createElement('div');
    head.className = 'shelf-head';
    var h2 = document.createElement('h2');
    h2.className = 'shelf-title';
    h2.textContent = title;
    head.appendChild(h2);
    if (gotoOpts) {
      var more = document.createElement('button');
      more.type = 'button';
      more.className = 'shelf-more focusable';
      more.textContent = 'Все →';
      more.addEventListener('click', function () {
        catKind = gotoOpts.kind || 'film';
        catGenre = gotoOpts.genre || '';
        catSort = gotoOpts.sort || 0;
        catYear = gotoOpts.year || '';
        catScore = 0;
        catPage = 1;
        syncCatalogControls();
        switchSection('catalog');
      });
      head.appendChild(more);
    }
    var rowEl = document.createElement('div');
    rowEl.className = 'shelf-row';
    for (var i = 0; i < rows.length; i++) {
      rowEl.appendChild(makeCard(rows[i], preferredGenre));
    }
    wrap.appendChild(head);
    wrap.appendChild(rowEl);
    return wrap;
  }

  function renderHome() {
    var box = $('home-shelves');
    box.innerHTML = '';

    var firstHero = (kpShelves.movies && kpShelves.movies[0]) || (kpShelves.top250 && kpShelves.top250[0]);
    if (!firstHero && fastCatalog) {
      var q0 = queryFastCatalog({ kind: 'film', sortMode: 0, pageSize: 1, skipCount: true });
      firstHero = q0.items[0];
    }
    if (firstHero) renderHero(firstHero);

    var blocks = [];
    if (historyList.length) blocks.push(buildShelf('Продолжить просмотр', historyList.slice(0, 12)));
    if (kpShelves.movies && kpShelves.movies.length) blocks.push(buildShelf('Популярные фильмы', kpShelves.movies.slice(0, 16), { kind: 'film', sort: 0 }));
    if (kpShelves.top250 && kpShelves.top250.length) blocks.push(buildShelf('Топ-250 Кинопоиска', kpShelves.top250.slice(0, 16), { kind: 'film', sort: 1 }));
    if (kpShelves.series && kpShelves.series.length) blocks.push(buildShelf('Популярные сериалы', kpShelves.series.slice(0, 16), { kind: 'series', sort: 0 }));
    if (kpShelves.animation && kpShelves.animation.length) blocks.push(buildShelf('Мультфильмы', kpShelves.animation.slice(0, 16), { kind: 'animation', sort: 0 }));

    if (fastCatalog) {
      var specs = [
        { t: 'Новинки 2024–2026', kind: 'film', sort: 2, yFrom: 2024, yTo: 2026, gotoYear: 'recent' },
        { t: 'Боевики', kind: 'film', genre: 'action', sort: 0 },
        { t: 'Комедии', kind: 'film', genre: 'comedy', sort: 0 },
        { t: 'Детективы и триллеры', kind: 'film', genre: 'mystery', sort: 0 },
        { t: 'Фантастика', kind: 'film', genre: 'scifi', sort: 0 },
        { t: 'Лучшие сериалы по рейтингу', kind: 'series', sort: 1 }
      ];
      for (var i = 0; i < specs.length; i++) {
        var s = specs[i];
        var r = queryFastCatalog({
          kind: s.kind, genre: s.genre || '', sortMode: s.sort,
          yearFrom: s.yFrom || 0, yearTo: s.yTo || 0, pageSize: 16, skipCount: true
        });
        blocks.push(buildShelf(s.t, r.items, { kind: s.kind, genre: s.genre || '', sort: s.sort, year: s.gotoYear || '' }, s.genre || ''));
      }
    }

    for (var b = 0; b < blocks.length; b++) {
      if (blocks[b]) box.appendChild(blocks[b]);
    }
  }

  // Catalog rendering
  function buildGenreDrawer() {
    var drawer = $('genre-drawer');
    drawer.innerHTML = '';
    var list = [['', 'Все жанры']];
    var keys = Object.keys(GENRE_LABELS).filter(function (k) { return k !== 'animation'; });
    keys.sort(function (a, b) { return GENRE_LABELS[a].localeCompare(GENRE_LABELS[b], 'ru'); });
    for (var i = 0; i < keys.length; i++) list.push([keys[i], GENRE_LABELS[keys[i]]]);

    for (var j = 0; j < list.length; j++) {
      (function (gid, label) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip focusable';
        btn.textContent = label;
        btn.setAttribute('aria-pressed', String(gid === catGenre));
        btn.addEventListener('click', function () {
          catGenre = gid;
          catPage = 1;
          drawer.hidden = true;
          syncCatalogControls();
          renderCatalog();
          setFocus($('cat-genre-toggle'));
        });
        drawer.appendChild(btn);
      })(list[j][0], list[j][1]);
    }
  }

  function syncCatalogControls() {
    var kindBtns = document.querySelectorAll('#cat-kinds [data-kind]');
    for (var i = 0; i < kindBtns.length; i++) {
      kindBtns[i].setAttribute('aria-pressed', String(kindBtns[i].dataset.kind === catKind));
    }
    var sortBtns = document.querySelectorAll('#cat-kinds [data-sort]');
    for (var j = 0; j < sortBtns.length; j++) {
      sortBtns[j].setAttribute('aria-pressed', String(Number(sortBtns[j].dataset.sort) === catSort));
    }
    var yearBtns = document.querySelectorAll('#cat-extra [data-year]');
    for (var y = 0; y < yearBtns.length; y++) {
      yearBtns[y].setAttribute('aria-pressed', String(yearBtns[y].dataset.year === catYear));
    }
    var scoreBtns = document.querySelectorAll('#cat-extra [data-score]');
    for (var s = 0; s < scoreBtns.length; s++) {
      scoreBtns[s].setAttribute('aria-pressed', String(Number(scoreBtns[s].dataset.score) === catScore));
    }
    $('cat-genre-toggle').textContent = 'Жанр · ' + (catGenre ? GENRE_LABELS[catGenre] : 'Все') + ' ▾';
    $('cat-genre-toggle').setAttribute('aria-pressed', String(!!catGenre));
  }

  function renderCatalog() {
    var grid = $('catalog-grid');
    grid.innerHTML = '';
    if (!fastCatalog) {
      $('catalog-empty').textContent = 'Загрузка каталога…';
      $('catalog-empty').hidden = false;
      $('catalog-pager').hidden = true;
      return;
    }
    var yFrom = 0, yTo = 0;
    if (catYear === 'recent') { yFrom = 2024; yTo = 2026; }
    else if (catYear === '2020s') { yFrom = 2020; yTo = 2029; }
    else if (catYear === '2010s') { yFrom = 2010; yTo = 2019; }
    else if (catYear === 'classic') { yFrom = 1950; yTo = 2009; }

    var res = queryFastCatalog({
      kind: catKind, genre: catGenre, sortMode: catSort,
      yearFrom: yFrom, yearTo: yTo, minScore: catScore,
      page: catPage, pageSize: 24, skipCount: false
    });
    catPage = res.page;
    catTotalPages = res.totalPages;
    for (var i = 0; i < res.items.length; i++) {
      grid.appendChild(makeCard(res.items[i], catGenre));
    }
    $('catalog-empty').textContent = 'Ничего не найдено по выбранным фильтрам.';
    $('catalog-empty').hidden = res.items.length > 0;
    $('catalog-pager').hidden = res.items.length === 0;
    $('cat-page-status').textContent = 'Найдено: ' + res.total.toLocaleString('ru-RU') + ' · стр. ' + catPage + ' из ' + catTotalPages;
    $('cat-prev').disabled = catPage <= 1;
    $('cat-next').disabled = catPage >= catTotalPages;
  }

  // On-screen keyboard for Search
  var oskLang = 'ru';
  var OSK_LAYOUTS = {
    ru: [
      ['1','2','3','4','5','6','7','8','9','0'],
      ['Й','Ц','У','К','Е','Н','Г','Ш','Щ','З','Х'],
      ['Ф','Ы','В','А','П','Р','О','Л','Д','Ж','Э'],
      ['Я','Ч','С','М','И','Т','Ь','Б','Ю','Ё','⌫'],
      ['ПРОБЕЛ']
    ],
    en: [
      ['1','2','3','4','5','6','7','8','9','0'],
      ['Q','W','E','R','T','Y','U','I','O','P'],
      ['A','S','D','F','G','H','J','K','L'],
      ['Z','X','C','V','B','N','M','⌫'],
      ['ПРОБЕЛ']
    ]
  };

  function buildOsk() {
    var box = $('osk');
    box.innerHTML = '';
    var rows = OSK_LAYOUTS[oskLang];
    for (var r = 0; r < rows.length; r++) {
      var rowDiv = document.createElement('div');
      rowDiv.className = 'osk-row';
      for (var c = 0; c < rows[r].length; c++) {
        (function (ch) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'osk-key focusable' + (ch === 'ПРОБЕЛ' || ch === '⌫' ? ' wide' : '');
          btn.textContent = ch;
          btn.addEventListener('click', function () {
            var inp = $('search-input');
            if (ch === '⌫') inp.value = inp.value.slice(0, -1);
            else if (ch === 'ПРОБЕЛ') inp.value += ' ';
            else inp.value += ch.toLowerCase();
            runSearch();
          });
          rowDiv.appendChild(btn);
        })(rows[r][c]);
      }
      box.appendChild(rowDiv);
    }
  }

  function runSearch() {
    var q = $('search-input').value.trim();
    var grid = $('search-grid');
    grid.innerHTML = '';
    if (q.length < 2) {
      $('search-status').textContent = 'Введите минимум 2 буквы с пульта или клавиатуры.';
      return;
    }
    var hits = searchCatalog(q, 36);
    $('search-status').textContent = hits.length
      ? ('Найдено: ' + hits.length + (hits.length === 36 ? ' (показаны первые 36)' : ''))
      : 'Ничего не найдено по запросу «' + q + '».';
    for (var i = 0; i < hits.length; i++) {
      grid.appendChild(makeCard(hits[i]));
    }
  }

  // My (Favorites & History)
  function isFav(row) {
    var id = String(row.id);
    for (var i = 0; i < favorites.length; i++) if (String(favorites[i].id) === id) return true;
    return false;
  }

  function toggleFav(row) {
    var id = String(row.id);
    var next = [];
    var removed = false;
    for (var i = 0; i < favorites.length; i++) {
      if (String(favorites[i].id) === id) removed = true;
      else next.push(favorites[i]);
    }
    if (!removed) next.unshift(row);
    favorites = next;
    saveFavs();
    renderMy();
    return !removed;
  }

  function pushHistory(row) {
    var id = String(row.id);
    var next = [row];
    for (var i = 0; i < historyList.length; i++) {
      if (String(historyList[i].id) !== id) next.push(historyList[i]);
    }
    historyList = next.slice(0, 60);
    saveHist();
    renderMy();
    renderHome();
  }

  function renderMy() {
    var fg = $('my-favs-grid');
    fg.innerHTML = '';
    $('my-favs-empty').hidden = favorites.length > 0;
    for (var i = 0; i < favorites.length; i++) fg.appendChild(makeCard(favorites[i]));

    var hg = $('my-hist-grid');
    hg.innerHTML = '';
    $('my-hist-empty').hidden = historyList.length > 0;
    $('clear-history-btn').hidden = historyList.length === 0;
    for (var j = 0; j < historyList.length; j++) hg.appendChild(makeCard(historyList[j]));
  }

  // Settings (Mirrors)
  function renderSettings() {
    var box = $('mirror-list');
    box.innerHTML = '';
    for (var i = 0; i < mirrors.length; i++) {
      (function (idx, url) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip focusable';
        btn.textContent = url.replace('https://', '');
        btn.setAttribute('aria-pressed', String(idx === activeMirrorIdx));
        btn.addEventListener('click', function () {
          activeMirrorIdx = idx;
          try { localStorage.setItem('kw_tv_mirror', url); } catch (e) {}
          renderSettings();
        });
        box.appendChild(btn);
      })(i, mirrors[i]);
    }
  }

  // Detail modal
  function openDetail(row) {
    lastFocusedBeforeModal = currentFocus;
    activeDetailRow = row;
    $('detail-title').textContent = row.title || '';
    var meta = $('detail-meta');
    meta.innerHTML = '';
    if (row.score) {
      var sc = document.createElement('span');
      sc.className = 'hero-score';
      sc.textContent = Number(row.score).toFixed(1);
      meta.appendChild(sc);
    }
    var mtxt = document.createElement('span');
    mtxt.textContent = [row.year || '', row.kind === 'series' ? 'Сериал' : 'Фильм', 'KP ID: ' + row.id].filter(Boolean).join(' · ');
    meta.appendChild(mtxt);

    var gbox = $('detail-genres');
    gbox.innerHTML = '';
    var gs = Array.isArray(row.genres) ? row.genres : [];
    for (var i = 0; i < gs.length; i++) {
      var lbl = GENRE_LABELS[gs[i]];
      if (!lbl) continue;
      var tag = document.createElement('span');
      tag.className = 'detail-genre-tag';
      tag.textContent = lbl;
      gbox.appendChild(tag);
    }

    $('detail-note').textContent = 'Зеркало плеера: ' + mirrors[activeMirrorIdx].replace('https://', '') + ' (можно переключить прямо в плеере, если поток не запустится).';
    var pbox = $('detail-poster');
    pbox.innerHTML = '';
    attachPoster(pbox, row);

    $('detail-fav').textContent = isFav(row) ? '★ В избранном' : '☆ В избранное';
    $('detail-backdrop').hidden = false;
    setFocus($('detail-watch'));
  }

  function closeDetail() {
    $('detail-backdrop').hidden = true;
    activeDetailRow = null;
    if (lastFocusedBeforeModal && document.body.contains(lastFocusedBeforeModal)) {
      setFocus(lastFocusedBeforeModal);
    }
  }

  // Player overlay: Native HLS <video> player (full LG remote control) + iframe fallback
  var BALANCER_APIS = [
    'https://fixtyflux.cfd/kinobox/index.php',
    'https://gimobrimo.lol/kinobox/index.php'
  ];
  var BALANCER_PRIORITY = { COLLAPS: 1, ALLOHA: 2, TURBO: 3, KODIK: 4, HDVB: 5, VIBIX: 6 };
  var activePlayerSources = [];
  var activeSourceIdx = 0;
  var playerReqSeq = 0;

  var playerMode = 'none'; // 'video' | 'iframe' | 'status' | 'none'
  var hlsInst = null;
  var vpEngine = 'hls'; // 'hls' | 'native'
  var vpCurrentUrl = '';
  var vpCurrentTitle = '';
  var vpCurrentSub = '';
  var vpStallTimer = null;
  var vpHlsFailCount = 0;
  var vpOsdVisible = false;
  var vpOsdTimer = null;
  var vpSeekToastTimer = null;
  var vpLastSeekAt = 0;
  var vpSeekBurst = 0;
  var vpSeasons = null;
  var vpCurSeasonIdx = 0;
  var vpCurEpIdx = 0;
  var vpAudioNames = [];
  var vpMenuOpen = false;
  var vpPosTimer = null;
  var vpClockTimer = null;

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) return '0:00';
    sec = Math.floor(sec);
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    var ss = s < 10 ? ('0' + s) : String(s);
    if (h > 0) return h + ':' + (m < 10 ? ('0' + m) : String(m)) + ':' + ss;
    return m + ':' + ss;
  }

  function updateVpClock() {
    var d = new Date();
    var hh = d.getHours(), mm = d.getMinutes();
    $('vp-clock').textContent = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  function posStorageKey(row) {
    return 'kw_tv_pos_' + String(row.id);
  }

  function saveVideoPos() {
    if (!activePlayerRow || playerMode !== 'video') return;
    var v = $('player-video');
    if (!v || !isFinite(v.currentTime) || v.currentTime < 5) return;
    try {
      var obj = {
        t: Math.floor(v.currentTime),
        s: vpCurSeasonIdx,
        e: vpCurEpIdx
      };
      localStorage.setItem(posStorageKey(activePlayerRow), JSON.stringify(obj));
    } catch (e) {}
  }

  function loadVideoPos(row) {
    try {
      var raw = localStorage.getItem(posStorageKey(row));
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function showVpSeekToast(txt) {
    var el = $('vp-seek-toast');
    el.textContent = txt;
    el.hidden = false;
    clearTimeout(vpSeekToastTimer);
    vpSeekToastTimer = setTimeout(function () { el.hidden = true; }, 1100);
  }

  function updateVpUi() {
    var v = $('player-video');
    if (!v) return;
    var cur = isFinite(v.currentTime) ? v.currentTime : 0;
    var dur = isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    $('vp-cur').textContent = fmtTime(cur);
    $('vp-dur').textContent = dur ? fmtTime(dur) : '--:--';
    $('vp-progress').style.width = dur ? (Math.min(100, (cur / dur) * 100).toFixed(2) + '%') : '0%';
    if (dur && v.buffered && v.buffered.length) {
      var bend = v.buffered.end(v.buffered.length - 1);
      $('vp-buffered').style.width = Math.min(100, (bend / dur) * 100).toFixed(2) + '%';
    }
    $('vp-play').textContent = v.paused ? '▶ Продолжить' : '❚❚ Пауза';
  }

  function showVpOsd(focusControls) {
    if (playerMode !== 'video') return;
    vpOsdVisible = true;
    var osd = $('vp-osd');
    osd.hidden = false;
    osd.classList.remove('osd-hidden');
    updateVpClock();
    updateVpUi();
    clearTimeout(vpOsdTimer);
    var v = $('player-video');
    if (v && !v.paused && !vpMenuOpen) {
      vpOsdTimer = setTimeout(function () { hideVpOsd(); }, 4500);
    }
    if (focusControls) {
      setFocus($('vp-play'));
    }
  }

  function hideVpOsd() {
    clearTimeout(vpOsdTimer);
    if (vpMenuOpen) return;
    vpOsdVisible = false;
    $('vp-osd').classList.add('osd-hidden');
  }

  function toggleVpPlay() {
    var v = $('player-video');
    if (!v) return;
    if (v.paused) {
      v.play().catch(function () {});
      showVpSeekToast('▶ Воспроизведение');
    } else {
      v.pause();
      saveVideoPos();
      showVpSeekToast('❚❚ Пауза');
    }
    showVpOsd(false);
  }

  function seekVpBy(delta) {
    var v = $('player-video');
    if (!v || !isFinite(v.duration) || v.duration <= 0) return;
    var now = Date.now();
    if (now - vpLastSeekAt < 650) vpSeekBurst++;
    else vpSeekBurst = 0;
    vpLastSeekAt = now;
    var step = delta;
    if (Math.abs(delta) === 10) {
      if (vpSeekBurst >= 6) step = delta > 0 ? 60 : -60;
      else if (vpSeekBurst >= 2) step = delta > 0 ? 30 : -30;
    }
    var next = Math.max(0, Math.min(v.duration - 1, (v.currentTime || 0) + step));
    v.currentTime = next;
    updateVpUi();
    showVpSeekToast((step > 0 ? '+' : '−') + Math.abs(step) + 'с · ' + fmtTime(next));
    showVpOsd(false);
  }

  function destroyHls() {
    saveVideoPos();
    clearInterval(vpPosTimer); vpPosTimer = null;
    clearInterval(vpClockTimer); vpClockTimer = null;
    clearTimeout(vpOsdTimer); vpOsdTimer = null;
    clearTimeout(vpSeekToastTimer); vpSeekToastTimer = null;
    clearTimeout(vpStallTimer); vpStallTimer = null;
    if (hlsInst) {
      try { hlsInst.destroy(); } catch (e) {}
      hlsInst = null;
    }
    var v = $('player-video');
    if (v) {
      v.onloadedmetadata = null;
      v.onplaying = null;
      v.onerror = null;
      v.ontimeupdate = null;
      v.onplay = null;
      v.onpause = null;
      v.onended = null;
      try { v.pause(); } catch (e) {}
      v.removeAttribute('src');
      try { v.load(); } catch (e) {}
      v.hidden = true;
    }
    $('vp-osd').hidden = true;
    $('vp-seek-toast').hidden = true;
    closeVpMenu();
  }

  function closeVpMenu() {
    vpMenuOpen = false;
    $('vp-menu-bg').hidden = true;
    $('vp-menu-list').innerHTML = '';
    if (playerMode === 'video') showVpOsd(true);
  }

  function openVpMenu(title, items) {
    vpMenuOpen = true;
    clearTimeout(vpOsdTimer);
    $('vp-menu-title').textContent = title;
    var box = $('vp-menu-list');
    box.innerHTML = '';
    var focusEl = null;
    for (var i = 0; i < items.length; i++) {
      (function (it) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'vp-menu-item focusable' + (it.active ? ' active' : '');
        var sp1 = document.createElement('span');
        sp1.textContent = it.label;
        var sp2 = document.createElement('span');
        sp2.textContent = it.active ? '✓' : (it.sub || '');
        b.appendChild(sp1);
        b.appendChild(sp2);
        b.addEventListener('click', function () {
          it.onPick();
          closeVpMenu();
        });
        box.appendChild(b);
        if (it.active && !focusEl) focusEl = b;
      })(items[i]);
    }
    $('vp-menu-bg').hidden = false;
    setFocus(focusEl || box.firstChild);
  }

  function updateVpTrackButtons() {
    var v = $('player-video');
    var aBtn = $('vp-audio');
    var qBtn = $('vp-qual');
    var eBtn = $('vp-ep');
    if (vpEngine === 'hls' && hlsInst && hlsInst.audioTracks && hlsInst.audioTracks.length > 1) {
      var curA = hlsInst.audioTrack >= 0 ? hlsInst.audioTrack : 0;
      var aLabel = vpAudioNames[curA] || (hlsInst.audioTracks[curA] && hlsInst.audioTracks[curA].name) || ('Дорожка ' + (curA + 1));
      aBtn.textContent = '🔊 ' + aLabel.slice(0, 22);
      aBtn.hidden = false;
    } else if (vpEngine === 'native' && v && v.audioTracks && v.audioTracks.length > 1) {
      var curNA = 0;
      for (var ai = 0; ai < v.audioTracks.length; ai++) {
        if (v.audioTracks[ai].enabled) { curNA = ai; break; }
      }
      var naLabel = vpAudioNames[curNA] || (v.audioTracks[curNA] && (v.audioTracks[curNA].label || v.audioTracks[curNA].language)) || ('Дорожка ' + (curNA + 1));
      aBtn.textContent = '🔊 ' + naLabel.slice(0, 22);
      aBtn.hidden = false;
    } else {
      aBtn.hidden = true;
    }
    if (vpEngine === 'hls' && hlsInst && hlsInst.levels && hlsInst.levels.length > 1) {
      var curL = hlsInst.currentLevel;
      var qLabel = curL < 0 ? 'Авто' : ((hlsInst.levels[curL] && hlsInst.levels[curL].height) ? (hlsInst.levels[curL].height + 'p') : ('Q' + (curL + 1)));
      qBtn.textContent = 'HD ' + qLabel;
      qBtn.hidden = false;
    } else {
      qBtn.hidden = true;
    }
    if (vpSeasons && vpSeasons.length) {
      var sObj = vpSeasons[vpCurSeasonIdx] || vpSeasons[0];
      var eObj = sObj && sObj.episodes ? sObj.episodes[vpCurEpIdx] : null;
      eBtn.textContent = '📺 С' + sObj.season + ' · Е' + (eObj ? eObj.episode : (vpCurEpIdx + 1));
      eBtn.hidden = false;
    } else {
      eBtn.hidden = true;
    }
  }

  function sendDiag(evt, extra) {
    if (!IS_LOCAL_APP) return;
    try {
      var v = $('player-video');
      var payload = {
        evt: evt,
        engine: vpEngine,
        mode: playerMode,
        kp: activePlayerRow ? String(activePlayerRow.id) : '',
        ready: v ? v.readyState : -1,
        time: v && isFinite(v.currentTime) ? Number(v.currentTime.toFixed(1)) : 0,
        dur: v && isFinite(v.duration) ? Number(v.duration.toFixed(1)) : 0,
        vw: v ? (v.videoWidth || 0) : 0,
        vh: v ? (v.videoHeight || 0) : 0,
        at: (v && v.audioTracks) ? v.audioTracks.length : -1,
        paused: v ? !!v.paused : true,
        extra: extra || ''
      };
      fetch(LOCAL_HELPER + '/api/mr/kw/diag', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).catch(function () {});
    } catch (e) {}
  }

  function startHlsStream(hlsUrl, titleText, subText, audioNames, resumeSec, forceEngine) {
    destroyHls();
    playerMode = 'video';
    vpCurrentUrl = hlsUrl;
    vpCurrentTitle = titleText || '';
    vpCurrentSub = subText || 'COLLAPS · Прямой поток';
    vpAudioNames = Array.isArray(audioNames) ? audioNames : [];
    vpHlsFailCount = 0;

    var v = $('player-video');
    var canNative = !!(v && v.canPlayType && v.canPlayType('application/vnd.apple.mpegurl'));
    var canHls = !!(window.Hls && window.Hls.isSupported());
    // hls.js XHR sends the exact WebAppManager User-Agent that matches COLLAPS hu= signature
    if (forceEngine === 'native' && canNative) vpEngine = 'native';
    else if (forceEngine === 'hls' && canHls) vpEngine = 'hls';
    else vpEngine = canHls ? 'hls' : (canNative ? 'native' : 'none');

    if (vpEngine === 'none') {
      startIframeFallback();
      return;
    }

    $('player-bar').hidden = true;
    $('player-frame').hidden = true;
    $('player-frame').src = 'about:blank';
    hidePlayerStatus();

    v.hidden = false;
    $('vp-title').textContent = vpCurrentTitle;
    $('vp-sub').textContent = vpCurrentSub + (vpEngine === 'native' ? ' · ТВ-плеер' : ' · HLS.js');
    var engBtn = $('vp-engine');
    if (engBtn) {
      engBtn.textContent = vpEngine === 'native' ? '⚙ Плеер: ТВ' : '⚙ Плеер: HLS';
      engBtn.hidden = !(canNative && canHls);
    }
    updateVpClock();
    vpClockTimer = setInterval(updateVpClock, 15000);
    vpPosTimer = setInterval(saveVideoPos, 5000);

    var seekDone = false;
    var startedPlaying = false;
    function applyResume() {
      if (seekDone) return;
      seekDone = true;
      if (resumeSec && resumeSec > 10 && isFinite(v.duration) && resumeSec < v.duration - 20) {
        v.currentTime = resumeSec;
        showVpSeekToast('Продолжаем с ' + fmtTime(resumeSec));
      }
      var p = v.play();
      if (p && typeof p.catch === 'function') p.catch(function (er) { sendDiag('play_err', String(er && er.message || er)); });
      updateVpTrackButtons();
      showVpOsd(true);
    }

    function switchToNativeFallback(reason) {
      sendDiag('fallback_native', reason);
      if (vpEngine === 'hls' && canNative) {
        showVpSeekToast('Переключение на ТВ-плеер…');
        startHlsStream(vpCurrentUrl, vpCurrentTitle, vpCurrentSub, vpAudioNames, resumeSec || 0, 'native');
        return;
      }
      destroyHls();
      playerMode = 'status';
      showPlayerStatus('Ошибка воспроизведения потока', 'Не удалось запустить видео (' + reason + '). Попробуйте нажать «← Назад» и выбрать другой фильм.');
      setFocus($('player-status-back'));
    }

    if (vpEngine === 'hls') {
      hlsInst = new window.Hls({
        enableWorker: false,
        maxBufferLength: 24,
        maxMaxBufferLength: 48,
        manifestLoadingTimeOut: 12000,
        fragLoadingTimeOut: 15000,
        startLevel: -1
      });
      hlsInst.loadSource(hlsUrl);
      hlsInst.attachMedia(v);
      hlsInst.on(window.Hls.Events.MANIFEST_PARSED, function () {
        updateVpTrackButtons();
        showVpSeekToast('Буферизация видео…');
        var p = v.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
        sendDiag('manifest_parsed', 'levels=' + (hlsInst && hlsInst.levels ? hlsInst.levels.length : 0) + ',audio=' + (hlsInst && hlsInst.audioTracks ? hlsInst.audioTracks.length : 0));
      });
      hlsInst.on(window.Hls.Events.AUDIO_TRACKS_UPDATED, updateVpTrackButtons);
      hlsInst.on(window.Hls.Events.AUDIO_TRACK_SWITCHED, updateVpTrackButtons);
      hlsInst.on(window.Hls.Events.LEVEL_SWITCHED, updateVpTrackButtons);
      hlsInst.on(window.Hls.Events.ERROR, function (ev, data) {
        if (!data) return;
        if (!data.fatal) {
          if (data.details === 'fragLoadError' || data.details === 'levelLoadError' || data.details === 'audioTrackLoadError') {
            sendDiag('hls_warn', data.details + ':' + (data.response ? data.response.code : ''));
          }
          return;
        }
        vpHlsFailCount++;
        sendDiag('hls_fatal', (data.type || '') + ':' + (data.details || '') + '#' + vpHlsFailCount);
        if (vpHlsFailCount <= 1 && data.type === window.Hls.ErrorTypes.NETWORK_ERROR) {
          hlsInst.startLoad();
        } else if (vpHlsFailCount <= 1 && data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
          hlsInst.recoverMediaError();
        } else {
          switchToNativeFallback(String(data.details || data.type || 'hls_error'));
        }
      });
      // Watchdog: if HLS.js fails to start playback within 25s, switch to native webOS player
      vpStallTimer = setTimeout(function () {
        if (playerMode === 'video' && vpEngine === 'hls' && !startedPlaying && v.readyState < 2) {
          switchToNativeFallback('hls_timeout');
        }
      }, 25000);
    } else {
      v.src = hlsUrl;
      v.load();
      var pN = v.play();
      if (pN && typeof pN.catch === 'function') pN.catch(function () {});
      sendDiag('native_start', 'src_set');
      vpStallTimer = setTimeout(function () {
        if (playerMode === 'video' && vpEngine === 'native' && !startedPlaying && v.readyState < 2 && canHls && forceEngine !== 'native') {
          sendDiag('native_timeout', 'switch_hls');
          showVpSeekToast('Переключение на HLS.js…');
          startHlsStream(vpCurrentUrl, vpCurrentTitle, vpCurrentSub, vpAudioNames, resumeSec || 0, 'hls');
        }
      }, 10000);
    }

    v.onloadedmetadata = applyResume;
    v.onplaying = function () {
      startedPlaying = true;
      clearTimeout(vpStallTimer); vpStallTimer = null;
      $('vp-seek-toast').hidden = true;
      updateVpTrackButtons();
      updateVpUi();
      sendDiag('playing', 'ok');
    };
    v.onerror = function () {
      var code = v.error ? v.error.code : 0;
      sendDiag('video_error', 'code=' + code);
      if (vpEngine === 'hls' && canNative) {
        switchToNativeFallback('video_err_' + code);
      } else if (vpEngine === 'native' && canHls && forceEngine !== 'native') {
        startHlsStream(vpCurrentUrl, vpCurrentTitle, vpCurrentSub, vpAudioNames, resumeSec || 0, 'hls');
      } else {
        destroyHls();
        playerMode = 'status';
        showPlayerStatus('Ошибка видеоплеера (код ' + code + ')', 'Телевизор не смог декодировать этот поток.');
        setFocus($('player-status-back'));
      }
    };
    v.ontimeupdate = updateVpUi;
    v.onplay = updateVpUi;
    v.onpause = updateVpUi;
    v.onended = function () {
      if (vpSeasons && vpSeasons.length) {
        var sObj = vpSeasons[vpCurSeasonIdx];
        if (sObj && vpCurEpIdx + 1 < sObj.episodes.length) {
          vpCurEpIdx++;
          playCurrentEpisode(0);
          return;
        }
        if (vpCurSeasonIdx + 1 < vpSeasons.length) {
          vpCurSeasonIdx++;
          vpCurEpIdx = 0;
          playCurrentEpisode(0);
          return;
        }
      }
      showVpOsd(true);
    };
    showVpOsd(true);
  }

  function playCurrentEpisode(resumeSec) {
    if (!vpSeasons || !vpSeasons.length || !activePlayerRow) return;
    var sObj = vpSeasons[vpCurSeasonIdx] || vpSeasons[0];
    var ep = (sObj.episodes && sObj.episodes[vpCurEpIdx]) || (sObj.episodes && sObj.episodes[0]);
    if (!ep || !ep.hls) return;
    var sub = 'Сезон ' + sObj.season + ' · Серия ' + ep.episode + ' · COLLAPS';
    startHlsStream(ep.hls, activePlayerRow.title || ep.title, sub, ep.audioNames || [], resumeSec || 0);
  }

  function watchUrlFor(row, mirrorIdx) {
    var base = mirrors[mirrorIdx % mirrors.length];
    var pathKind = row.kind === 'series' ? 'series' : 'film';
    return base + '/' + pathKind + '/' + row.id + '/';
  }

  function showPlayerStatus(title, sub) {
    $('player-status-title').textContent = title || '';
    $('player-status-sub').textContent = sub || '';
    $('player-status').hidden = false;
  }

  function hidePlayerStatus() {
    $('player-status').hidden = true;
  }

  function fetchBalancerSources(kpId, apiIdx) {
    if (apiIdx >= BALANCER_APIS.length) return Promise.resolve([]);
    var url = BALANCER_APIS[apiIdx] + '?kinopoisk=' + encodeURIComponent(String(kpId));
    return fetch(url, { headers: { 'Accept': 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (json) {
        var raw = (json && Array.isArray(json.data)) ? json.data : [];
        var list = [];
        for (var i = 0; i < raw.length; i++) {
          var it = raw[i];
          if (!it || !it.iframeUrl || typeof it.iframeUrl !== 'string') continue;
          var u = it.iframeUrl.trim();
          if (u.indexOf('//') === 0) u = 'https:' + u;
          if (u.indexOf('http://') !== 0 && u.indexOf('https://') !== 0) continue;
          list.push({
            type: String(it.type || 'PLAYER').toUpperCase(),
            quality: it.quality ? String(it.quality) : '',
            url: u
          });
        }
        list.sort(function (a, b) {
          return (BALANCER_PRIORITY[a.type] || 50) - (BALANCER_PRIORITY[b.type] || 50);
        });
        if (list.length) return list;
        return fetchBalancerSources(kpId, apiIdx + 1);
      })
      .catch(function () {
        return fetchBalancerSources(kpId, apiIdx + 1);
      });
  }

  function startIframeFallback() {
    if (!activePlayerRow) return;
    playerMode = 'iframe';
    $('player-bar').hidden = false;
    $('player-frame').hidden = false;
    var sw = $('player-switch-mirror');
    if (!activePlayerSources.length) {
      playerMode = 'status';
      $('player-bar').hidden = true;
      $('player-frame').hidden = true;
      $('player-frame').src = 'about:blank';
      showPlayerStatus(
        'Видеопоток пока не найден',
        'Для «' + (activePlayerRow.title || '') + '» пока нет доступных плееров у балансеров (возможно, фильм ещё идёт в кино). Нажмите «← Назад» и выберите другой фильм.'
      );
      setFocus($('player-status-back'));
      return;
    }
    var src = activePlayerSources[activeSourceIdx % activePlayerSources.length];
    var parts = [activePlayerRow.title || '', src.type];
    if (src.quality) parts.push(src.quality);
    $('player-title').textContent = parts.join(' · ');
    sw.textContent = activePlayerSources.length > 1
      ? ('Источник: ' + src.type + ' (' + ((activeSourceIdx % activePlayerSources.length) + 1) + '/' + activePlayerSources.length + ')')
      : ('Источник: ' + src.type);
    hidePlayerStatus();
    $('player-frame').src = src.url;
    setFocus($('player-back'));
  }

  function resolveViaLocalHelper(kpId) {
    return new Promise(function (resolve) {
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; resolve(null); } }, 14000);
      fetch(LOCAL_HELPER + '/api/mr/kw/resolve?kp=' + encodeURIComponent(String(kpId)))
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (!done) { done = true; clearTimeout(t); resolve(d); }
        })
        .catch(function () {
          if (!done) { done = true; clearTimeout(t); resolve(null); }
        });
    });
  }

  function openPlayer(row) {
    destroyHls();
    activePlayerRow = row;
    activePlayerSources = [];
    activeSourceIdx = 0;
    vpSeasons = null;
    vpCurSeasonIdx = 0;
    vpCurEpIdx = 0;
    var seq = ++playerReqSeq;
    pushHistory(row);
    playerMode = 'status';
    $('player-bar').hidden = true;
    $('player-frame').hidden = true;
    $('player-frame').src = 'about:blank';
    showPlayerStatus('Поиск видеопотока…', 'Подключаем прямой TV-плеер для «' + (row.title || '') + '»');
    $('player-overlay').hidden = false;
    setFocus($('player-status-back'));

    var savedPos = loadVideoPos(row);
    resolveViaLocalHelper(row.id).then(function (res) {
      if (seq !== playerReqSeq || !activePlayerRow) return;
      if (res && Array.isArray(res.sources)) activePlayerSources = res.sources;
      if (res && res.direct) {
        if (res.isSeries && Array.isArray(res.seasons) && res.seasons.length) {
          vpSeasons = res.seasons;
          if (savedPos && typeof savedPos.s === 'number' && vpSeasons[savedPos.s]) {
            vpCurSeasonIdx = savedPos.s;
            if (typeof savedPos.e === 'number' && vpSeasons[vpCurSeasonIdx].episodes[savedPos.e]) {
              vpCurEpIdx = savedPos.e;
            }
          }
          playCurrentEpisode(savedPos ? savedPos.t : 0);
          return;
        }
        if (res.hls) {
          startHlsStream(res.hls, row.title || '', 'COLLAPS · Прямой поток · Управление с пульта', res.audioNames || [], savedPos ? savedPos.t : 0);
          return;
        }
      }
      // Fallback: if helper returned sources without direct HLS, or helper unavailable (desktop browser)
      if (activePlayerSources.length) {
        startIframeFallback();
      } else if (res && res.ok === false && res.error === 'no_api') {
        startIframeFallback();
      } else {
        fetchBalancerSources(row.id, 0).then(function (list) {
          if (seq !== playerReqSeq || !activePlayerRow) return;
          activePlayerSources = list;
          activeSourceIdx = 0;
          startIframeFallback();
        });
      }
    });
  }

  function closePlayer() {
    playerReqSeq++;
    destroyHls();
    playerMode = 'none';
    $('player-overlay').hidden = true;
    $('player-bar').hidden = true;
    $('player-frame').hidden = true;
    hidePlayerStatus();
    $('player-frame').src = 'about:blank';
    activePlayerRow = null;
    activePlayerSources = [];
    vpSeasons = null;
    try { window.focus(); } catch (e) {}
    if (activeDetailRow && !$('detail-backdrop').hidden) {
      setFocus($('detail-watch'));
    } else if (lastFocusedBeforeModal && document.body.contains(lastFocusedBeforeModal)) {
      setFocus(lastFocusedBeforeModal);
    } else {
      setFocus(document.querySelector('.nav-btn[aria-current="page"]') || document.querySelector('.nav-btn'));
    }
  }

  function exitApp() {
    destroyHls();
    try {
      fetch(LOCAL_HELPER + '/api/mr/kw/exit', { method: 'POST' }).catch(function () {});
    } catch (e) {}
    try {
      var img = new Image();
      img.src = LOCAL_HELPER + '/api/mr/kw/exit?t=' + Date.now();
    } catch (e) {}
    setTimeout(function () {
      if (window.webOSSystem && typeof window.webOSSystem.platformBack === 'function') {
        window.webOSSystem.platformBack();
      } else if (window.PalmSystem && typeof window.PalmSystem.platformBack === 'function') {
        window.PalmSystem.platformBack();
      } else {
        try { window.close(); } catch (e) {}
      }
    }, 180);
  }

  // Section switching
  function switchSection(sec) {
    activeSection = sec;
    var secs = ['home', 'catalog', 'search', 'my', 'settings'];
    for (var i = 0; i < secs.length; i++) {
      var el = $('sec-' + secs[i]);
      if (el) el.hidden = secs[i] !== sec;
    }
    var navs = document.querySelectorAll('.nav-btn');
    for (var j = 0; j < navs.length; j++) {
      if (navs[j].dataset.section === sec) navs[j].setAttribute('aria-current', 'page');
      else navs[j].removeAttribute('aria-current');
    }
    $('tv-main').scrollTop = 0;
    if (sec === 'catalog') { syncCatalogControls(); renderCatalog(); }
    if (sec === 'my') renderMy();
    if (sec === 'settings') renderSettings();
  }

  // Spatial D-Pad navigation (LG webOS / MSX / keyboard)
  var currentFocus = null;

  function getScopeRoot() {
    if (!$('player-overlay').hidden) {
      if (vpMenuOpen) return $('vp-menu-list');
      if (playerMode === 'status') return $('player-status');
      if (playerMode === 'video') return $('vp-controls');
      return $('player-bar');
    }
    if (!$('detail-backdrop').hidden) return $('detail-backdrop');
    return document.body;
  }

  function isVisible(el) {
    if (!el || el.disabled) return false;
    var rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function setFocus(el) {
    if (!el || !isVisible(el)) return;
    if (currentFocus && currentFocus !== el) {
      currentFocus.classList.remove('tv-focus');
    }
    currentFocus = el;
    el.classList.add('tv-focus');
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); } catch (e) {
      try { el.scrollIntoView(false); } catch (e2) {}
    }
  }

  function moveFocus(dir) {
    var root = getScopeRoot();
    var all = root.querySelectorAll('.focusable');
    var candidates = [];
    for (var i = 0; i < all.length; i++) {
      if (isVisible(all[i])) candidates.push(all[i]);
    }
    if (!candidates.length) return;
    if (!currentFocus || candidates.indexOf(currentFocus) < 0) {
      setFocus(candidates[0]);
      return;
    }

    var r0 = currentFocus.getBoundingClientRect();
    var cx = r0.left + r0.width / 2;
    var cy = r0.top + r0.height / 2;
    var best = null;
    var bestScore = Infinity;

    for (var j = 0; j < candidates.length; j++) {
      var el = candidates[j];
      if (el === currentFocus) continue;
      var r = el.getBoundingClientRect();
      var tx = r.left + r.width / 2;
      var ty = r.top + r.height / 2;
      var dx = tx - cx;
      var dy = ty - cy;

      var primary = 0, secondary = 0;
      if (dir === 'right') { if (dx <= 6) continue; primary = dx; secondary = Math.abs(dy); }
      else if (dir === 'left') { if (dx >= -6) continue; primary = -dx; secondary = Math.abs(dy); }
      else if (dir === 'down') { if (dy <= 6) continue; primary = dy; secondary = Math.abs(dx); }
      else if (dir === 'up') { if (dy >= -6) continue; primary = -dy; secondary = Math.abs(dx); }

      var score = primary + secondary * 2.6;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    if (best) setFocus(best);
  }

  function handleBack() {
    if (!$('player-overlay').hidden) {
      if (vpMenuOpen) { closeVpMenu(); return; }
      closePlayer();
      return;
    }
    if (!$('detail-backdrop').hidden) { closeDetail(); return; }
    if (activeSection === 'catalog' && !$('genre-drawer').hidden) {
      $('genre-drawer').hidden = true;
      setFocus($('cat-genre-toggle'));
      return;
    }
    var activeNav = document.querySelector('.nav-btn[aria-current="page"]');
    if (activeNav && currentFocus !== activeNav) {
      setFocus(activeNav);
    } else if (activeSection !== 'home') {
      switchSection('home');
      setFocus(document.querySelector('.nav-btn[data-section="home"]'));
    } else {
      exitApp();
    }
  }

  window.addEventListener('keydown', function (e) {
    var code = e.keyCode || 0;
    var key = e.key || '';
    var inInput = document.activeElement === $('search-input');

    // LG webOS Back = 461, Tizen Return = 10009, Escape = 27, Backspace = 8
    if (code === 461 || code === 10009 || key === 'Escape' || key === 'GoBack' || key === 'BrowserBack' || key === 'Back' || (key === 'Backspace' && !inInput)) {
      e.preventDefault();
      e.stopPropagation();
      handleBack();
      return;
    }

    // Native Video Player remote control (Play/Pause/Seek/OSD/Menu)
    if (!$('player-overlay').hidden && playerMode === 'video') {
      if (code === 415 || code === 19 || code === 179 || key === ' ' || key === 'MediaPlayPause') {
        e.preventDefault(); toggleVpPlay(); return;
      }
      if (code === 413) { // Stop
        e.preventDefault(); closePlayer(); return;
      }
      if (code === 412) { // Rewind
        e.preventDefault(); seekVpBy(-10); return;
      }
      if (code === 417) { // FastForward
        e.preventDefault(); seekVpBy(10); return;
      }
      if (vpMenuOpen) {
        if (key === 'ArrowDown' || code === 40) { e.preventDefault(); moveFocus('down'); return; }
        if (key === 'ArrowUp' || code === 38) { e.preventDefault(); moveFocus('up'); return; }
        if (key === 'Enter' || code === 13) {
          if (currentFocus && currentFocus.tagName === 'BUTTON') { e.preventDefault(); currentFocus.click(); }
          return;
        }
        return;
      }
      if (!vpOsdVisible) {
        if (key === 'ArrowRight' || code === 39) { e.preventDefault(); seekVpBy(10); return; }
        if (key === 'ArrowLeft' || code === 37) { e.preventDefault(); seekVpBy(-10); return; }
        if (key === 'Enter' || code === 13) { e.preventDefault(); toggleVpPlay(); return; }
        if (key === 'ArrowUp' || code === 38 || key === 'ArrowDown' || code === 40) {
          e.preventDefault(); showVpOsd(true); return;
        }
        return;
      } else {
        // OSD is visible: arrows move between buttons, Up hides OSD
        if (key === 'ArrowUp' || code === 38) { e.preventDefault(); hideVpOsd(); return; }
        if (key === 'ArrowRight' || code === 39) { e.preventDefault(); showVpOsd(false); moveFocus('right'); return; }
        if (key === 'ArrowLeft' || code === 37) { e.preventDefault(); showVpOsd(false); moveFocus('left'); return; }
        if (key === 'ArrowDown' || code === 40) { e.preventDefault(); showVpOsd(false); return; }
        if (key === 'Enter' || code === 13) {
          if (currentFocus && currentFocus.tagName === 'BUTTON') { e.preventDefault(); currentFocus.click(); }
          else toggleVpPlay();
          return;
        }
        return;
      }
    }

    if (key === 'ArrowRight' || code === 39) {
      if (inInput && $('search-input').selectionStart < $('search-input').value.length) return;
      e.preventDefault(); moveFocus('right');
    } else if (key === 'ArrowLeft' || code === 37) {
      if (inInput && $('search-input').selectionStart > 0) return;
      e.preventDefault(); moveFocus('left');
    } else if (key === 'ArrowDown' || code === 40) {
      e.preventDefault(); moveFocus('down');
    } else if (key === 'ArrowUp' || code === 38) {
      e.preventDefault(); moveFocus('up');
    } else if (key === 'Enter' || code === 13) {
      if (inInput) { runSearch(); return; }
      if (currentFocus && currentFocus.tagName === 'BUTTON') {
        e.preventDefault();
        currentFocus.click();
      }
    }
  }, true);

  // Sync mouse hover / Magic Remote pointer with TV focus
  document.addEventListener('mouseover', function (e) {
    var target = e.target && e.target.closest ? e.target.closest('.focusable') : null;
    if (target && isVisible(target)) {
      if (currentFocus && currentFocus !== target) currentFocus.classList.remove('tv-focus');
      currentFocus = target;
      target.classList.add('tv-focus');
    }
  });

  // Event bindings
  var navBtns = document.querySelectorAll('.nav-btn[data-section]');
  for (var ni = 0; ni < navBtns.length; ni++) {
    (function (b) {
      b.addEventListener('click', function () {
        switchSection(b.dataset.section);
        setFocus(b);
      });
    })(navBtns[ni]);
  }
  $('nav-exit-btn').addEventListener('click', exitApp);

  $('hero-watch-btn').addEventListener('click', function () { if (heroRow) openPlayer(heroRow); });
  $('hero-info-btn').addEventListener('click', function () { if (heroRow) openDetail(heroRow); });

  $('detail-watch').addEventListener('click', function () { if (activeDetailRow) openPlayer(activeDetailRow); });
  $('detail-fav').addEventListener('click', function () {
    if (!activeDetailRow) return;
    var added = toggleFav(activeDetailRow);
    $('detail-fav').textContent = added ? '★ В избранном' : '☆ В избранное';
  });
  $('detail-close').addEventListener('click', closeDetail);

  $('player-back').addEventListener('click', closePlayer);
  $('player-status-back').addEventListener('click', closePlayer);
  $('vp-back').addEventListener('click', closePlayer);
  $('vp-play').addEventListener('click', toggleVpPlay);
  $('vp-rw').addEventListener('click', function () { seekVpBy(-30); });
  $('vp-ff').addEventListener('click', function () { seekVpBy(30); });
  $('vp-progress-wrap').addEventListener('click', function (e) {
    var v = $('player-video');
    if (!v || !isFinite(v.duration) || v.duration <= 0) return;
    var r = $('vp-progress-wrap').getBoundingClientRect();
    var pct = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    v.currentTime = pct * v.duration;
    updateVpUi();
    showVpOsd(false);
  });
  $('player-video').addEventListener('click', function () {
    if (vpOsdVisible) toggleVpPlay();
    else showVpOsd(true);
  });
  $('vp-audio').addEventListener('click', function () {
    var v = $('player-video');
    var items = [];
    if (vpEngine === 'hls' && hlsInst && hlsInst.audioTracks && hlsInst.audioTracks.length) {
      for (var i = 0; i < hlsInst.audioTracks.length; i++) {
        (function (idx) {
          var tr = hlsInst.audioTracks[idx];
          var lbl = vpAudioNames[idx] || (tr && tr.name) || ('Дорожка ' + (idx + 1));
          items.push({
            label: lbl,
            active: hlsInst.audioTrack === idx,
            onPick: function () {
              hlsInst.audioTrack = idx;
              updateVpTrackButtons();
              showVpSeekToast('🔊 ' + lbl);
            }
          });
        })(i);
      }
    } else if (vpEngine === 'native' && v && v.audioTracks && v.audioTracks.length) {
      for (var j = 0; j < v.audioTracks.length; j++) {
        (function (idx) {
          var tr = v.audioTracks[idx];
          var lbl = vpAudioNames[idx] || (tr && (tr.label || tr.language)) || ('Дорожка ' + (idx + 1));
          items.push({
            label: lbl,
            active: !!tr.enabled,
            onPick: function () {
              for (var k = 0; k < v.audioTracks.length; k++) {
                v.audioTracks[k].enabled = (k === idx);
              }
              updateVpTrackButtons();
              showVpSeekToast('🔊 ' + lbl);
            }
          });
        })(j);
      }
    }
    if (!items.length) return;
    openVpMenu('Выбор озвучки', items);
  });
  $('vp-qual').addEventListener('click', function () {
    if (!hlsInst || !hlsInst.levels || !hlsInst.levels.length) return;
    var items = [{
      label: 'Авто (рекомендуется)',
      active: hlsInst.currentLevel < 0,
      onPick: function () { hlsInst.currentLevel = -1; updateVpTrackButtons(); showVpSeekToast('HD Авто'); }
    }];
    for (var i = hlsInst.levels.length - 1; i >= 0; i--) {
      (function (idx) {
        var lv = hlsInst.levels[idx];
        var lbl = lv.height ? (lv.height + 'p') : ('Качество ' + (idx + 1));
        items.push({
          label: lbl,
          active: hlsInst.currentLevel === idx,
          onPick: function () { hlsInst.currentLevel = idx; updateVpTrackButtons(); showVpSeekToast('HD ' + lbl); }
        });
      })(i);
    }
    openVpMenu('Выбор качества', items);
  });
  $('vp-ep').addEventListener('click', function () {
    if (!vpSeasons || !vpSeasons.length) return;
    var items = [];
    for (var si = 0; si < vpSeasons.length; si++) {
      var sObj = vpSeasons[si];
      for (var ei = 0; ei < sObj.episodes.length; ei++) {
        (function (sIdx, eIdx, sNum, epObj) {
          items.push({
            label: 'Сезон ' + sNum + ' · Серия ' + epObj.episode,
            active: sIdx === vpCurSeasonIdx && eIdx === vpCurEpIdx,
            onPick: function () {
              vpCurSeasonIdx = sIdx;
              vpCurEpIdx = eIdx;
              playCurrentEpisode(0);
            }
          });
        })(si, ei, sObj.season, sObj.episodes[ei]);
      }
    }
    openVpMenu('Выбор серии', items);
  });
  $('vp-engine').addEventListener('click', function () {
    if (!vpCurrentUrl) return;
    var v = $('player-video');
    var curT = (v && isFinite(v.currentTime)) ? Math.floor(v.currentTime) : 0;
    var nextEng = vpEngine === 'hls' ? 'native' : 'hls';
    showVpSeekToast(nextEng === 'native' ? 'Режим: ТВ-плеер' : 'Режим: HLS.js');
    startHlsStream(vpCurrentUrl, vpCurrentTitle, vpCurrentSub, vpAudioNames, curT, nextEng);
  });
  $('player-bar').addEventListener('mouseover', function () {
    try { window.focus(); } catch (e) {}
  });
  $('player-frame').addEventListener('load', function () {
    if (!$('player-overlay').hidden && playerMode === 'iframe') {
      try { window.focus(); } catch (e) {}
      setFocus($('player-back'));
    }
  });
  $('player-switch-mirror').addEventListener('click', function () {
    if (!activePlayerRow) return;
    if (!activePlayerSources.length) {
      openPlayer(activePlayerRow);
      return;
    }
    activeSourceIdx = (activeSourceIdx + 1) % activePlayerSources.length;
    startIframeFallback();
  });
  $('player-ext').addEventListener('click', function () {
    if (!activePlayerRow) return;
    var targetUrl = activePlayerSources.length
      ? activePlayerSources[activeSourceIdx % activePlayerSources.length].url
      : watchUrlFor(activePlayerRow, activeMirrorIdx);
    window.open(targetUrl, '_blank');
  });

  // Catalog filters
  var kBtns = document.querySelectorAll('#cat-kinds [data-kind]');
  for (var ki = 0; ki < kBtns.length; ki++) {
    (function (b) {
      b.addEventListener('click', function () {
        catKind = b.dataset.kind; catGenre = ''; catPage = 1;
        syncCatalogControls(); renderCatalog();
      });
    })(kBtns[ki]);
  }
  var sBtns = document.querySelectorAll('#cat-kinds [data-sort]');
  for (var si = 0; si < sBtns.length; si++) {
    (function (b) {
      b.addEventListener('click', function () {
        catSort = Number(b.dataset.sort) || 0; catPage = 1;
        syncCatalogControls(); renderCatalog();
      });
    })(sBtns[si]);
  }
  var yBtns = document.querySelectorAll('#cat-extra [data-year]');
  for (var yi = 0; yi < yBtns.length; yi++) {
    (function (b) {
      b.addEventListener('click', function () {
        catYear = catYear === b.dataset.year ? '' : b.dataset.year; catPage = 1;
        syncCatalogControls(); renderCatalog();
      });
    })(yBtns[yi]);
  }
  var scBtns = document.querySelectorAll('#cat-extra [data-score]');
  for (var sci = 0; sci < scBtns.length; sci++) {
    (function (b) {
      b.addEventListener('click', function () {
        var v = Number(b.dataset.score) || 0;
        catScore = catScore === v ? 0 : v; catPage = 1;
        syncCatalogControls(); renderCatalog();
      });
    })(scBtns[sci]);
  }
  $('cat-genre-toggle').addEventListener('click', function () {
    var d = $('genre-drawer');
    if (d.hidden) { buildGenreDrawer(); d.hidden = false; }
    else d.hidden = true;
  });
  $('cat-reset').addEventListener('click', function () {
    catKind = 'film'; catGenre = ''; catSort = 0; catYear = ''; catScore = 0; catPage = 1;
    $('genre-drawer').hidden = true;
    syncCatalogControls(); renderCatalog();
  });
  $('cat-prev').addEventListener('click', function () {
    if (catPage > 1) { catPage--; renderCatalog(); $('tv-main').scrollTop = 0; }
  });
  $('cat-next').addEventListener('click', function () {
    if (catPage < catTotalPages) { catPage++; renderCatalog(); $('tv-main').scrollTop = 0; }
  });

  // Search events
  $('search-input').addEventListener('input', runSearch);
  $('search-clear').addEventListener('click', function () {
    $('search-input').value = '';
    runSearch();
  });
  $('osk-lang').addEventListener('click', function () {
    oskLang = oskLang === 'ru' ? 'en' : 'ru';
    buildOsk();
  });
  $('clear-history-btn').addEventListener('click', function () {
    historyList = [];
    saveHist();
    renderMy();
    renderHome();
  });

  // Load remote shelves & mirrors config
  function loadRemoteData() {
    var base = IS_LOCAL_APP ? REMOTE_BASE : '../';
    fetch(base + 'kp-shelves.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && (d.movies || d.top250)) {
          kpShelves = d;
          renderHome();
        }
      })
      .catch(function () {});

    fetch(base + 'config.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (cfg && Array.isArray(cfg.watchMirrors) && cfg.watchMirrors.length) {
          mirrors = cfg.watchMirrors;
          if (activeMirrorIdx >= mirrors.length) activeMirrorIdx = 0;
          renderSettings();
        }
      })
      .catch(function () {});
  }

  // Init
  buildOsk();
  renderSettings();
  renderMy();
  loadRemoteData();
  loadFastCatalog();
  setFocus(document.querySelector('.nav-btn[data-section="home"]'));

  // Optional webOS launchParams autoplay (e.g., for diagnostics)
  try {
    var lpRaw = (window.webOSSystem && window.webOSSystem.launchParams) || (window.PalmSystem && window.PalmSystem.launchParams) || '';
    if (lpRaw) {
      var lp = typeof lpRaw === 'string' ? JSON.parse(lpRaw) : lpRaw;
      if (lp && lp.testKp) {
        setTimeout(function () {
          openPlayer({ id: String(lp.testKp), title: lp.testTitle || ('Фильм #' + lp.testKp), kind: lp.testKind || 'film' });
        }, 600);
      }
    }
  } catch (e) {}
})();
