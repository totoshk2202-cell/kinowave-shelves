'use strict';

(function () {
  var POSTER_OWNER = 'totoshk2202-cell';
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
    return fetch('catalog-250k.bin')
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

  // Player overlay (direct balancer loader compatible with LG webOS 6 / Chrome 79)
  var BALANCER_APIS = [
    'https://fixtyflux.cfd/kinobox/index.php',
    'https://gimobrimo.lol/kinobox/index.php'
  ];
  var BALANCER_PRIORITY = { COLLAPS: 1, ALLOHA: 2, TURBO: 3, KODIK: 4, HDVB: 5, VIBIX: 6 };
  var activePlayerSources = [];
  var activeSourceIdx = 0;
  var playerReqSeq = 0;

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
            translation: (it.translation && it.translation !== 'Не указано') ? String(it.translation) : '',
            url: u
          });
        }
        list.sort(function (a, b) {
          var pa = BALANCER_PRIORITY[a.type] || 50;
          var pb = BALANCER_PRIORITY[b.type] || 50;
          return pa - pb;
        });
        if (list.length) return list;
        return fetchBalancerSources(kpId, apiIdx + 1);
      })
      .catch(function () {
        return fetchBalancerSources(kpId, apiIdx + 1);
      });
  }

  function applyActivePlayerSource() {
    if (!activePlayerRow) return;
    var sw = $('player-switch-mirror');
    if (!activePlayerSources.length) {
      $('player-frame').src = 'about:blank';
      $('player-title').textContent = (activePlayerRow.title || '') + ' · нет источников';
      sw.textContent = 'Повторить поиск';
      showPlayerStatus(
        'Видеопоток пока не найден',
        'Для «' + (activePlayerRow.title || '') + '» пока нет доступных плееров у балансеров (возможно, фильм ещё идёт в кино). Нажмите «← Назад» и выберите другой фильм.'
      );
      setFocus($('player-back'));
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

  function openPlayer(row) {
    activePlayerRow = row;
    activePlayerSources = [];
    activeSourceIdx = 0;
    var seq = ++playerReqSeq;
    pushHistory(row);
    $('player-frame').src = 'about:blank';
    $('player-title').textContent = (row.title || '') + ' · поиск плеера…';
    $('player-switch-mirror').textContent = 'Сменить источник';
    showPlayerStatus('Поиск видеопотоков…', 'Загружаем доступные плееры для «' + (row.title || '') + '»');
    $('player-overlay').hidden = false;
    setFocus($('player-back'));

    fetchBalancerSources(row.id, 0).then(function (list) {
      if (seq !== playerReqSeq || !activePlayerRow) return;
      activePlayerSources = list;
      activeSourceIdx = 0;
      applyActivePlayerSource();
    });
  }

  function closePlayer() {
    playerReqSeq++;
    $('player-overlay').hidden = true;
    hidePlayerStatus();
    $('player-frame').src = 'about:blank';
    activePlayerRow = null;
    activePlayerSources = [];
    try { window.focus(); } catch (e) {}
    if (activeDetailRow && !$('detail-backdrop').hidden) {
      setFocus($('detail-watch'));
    } else if (lastFocusedBeforeModal && document.body.contains(lastFocusedBeforeModal)) {
      setFocus(lastFocusedBeforeModal);
    } else {
      setFocus(document.querySelector('.nav-btn[aria-current="page"]') || document.querySelector('.nav-btn'));
    }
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
    if (!$('player-overlay').hidden) return $('player-bar');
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
    if (!$('player-overlay').hidden) { closePlayer(); return; }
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
      if (window.webOSSystem && typeof window.webOSSystem.platformBack === 'function') {
        window.webOSSystem.platformBack();
      } else if (window.PalmSystem && typeof window.PalmSystem.platformBack === 'function') {
        window.PalmSystem.platformBack();
      }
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
  var navBtns = document.querySelectorAll('.nav-btn');
  for (var ni = 0; ni < navBtns.length; ni++) {
    (function (b) {
      b.addEventListener('click', function () {
        switchSection(b.dataset.section);
        setFocus(b);
      });
    })(navBtns[ni]);
  }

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
  $('player-bar').addEventListener('mouseover', function () {
    try { window.focus(); } catch (e) {}
  });
  $('player-frame').addEventListener('load', function () {
    if (!$('player-overlay').hidden) {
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
    applyActivePlayerSource();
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
    fetch('../kp-shelves.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && (d.movies || d.top250)) {
          kpShelves = d;
          renderHome();
        }
      })
      .catch(function () {});

    fetch('../config.json')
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
})();
