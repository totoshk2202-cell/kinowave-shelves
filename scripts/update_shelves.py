import concurrent.futures
import datetime
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request
from PIL import Image

API_KEY = os.environ.get("KP_API_KEY", "").strip()
if not API_KEY:
    print("ERROR: KP_API_KEY env var is missing", file=sys.stderr)
    sys.exit(1)

REPO = "totoshk2202-cell/kinowave-shelves"
CDN_PREFIX = f"https://cdn.jsdelivr.net/gh/{REPO}@main/shelves/"
SHELVES_JSON = "kp-shelves.json"
SHELVES_DIR = "shelves"
os.makedirs(SHELVES_DIR, exist_ok=True)

GENRE_MAP = {
    "триллер": "thriller",
    "драма": "drama",
    "криминал": "crime",
    "мелодрама": "romance",
    "детектив": "mystery",
    "фантастика": "scifi",
    "приключения": "adventure",
    "биография": "biography",
    "фильм-нуар": "crime",
    "вестерн": "western",
    "боевик": "action",
    "фэнтези": "fantasy",
    "комедия": "comedy",
    "военный": "war",
    "история": "history",
    "музыка": "music",
    "ужасы": "horror",
    "мультфильм": "animation",
    "семейный": "family",
    "мюзикл": "music",
    "спорт": "sport",
    "документальный": "documentary",
    "аниме": "animation",
}

def kp_get(path):
    url = f"https://kinopoiskapiunofficial.tech{path}"
    req = urllib.request.Request(url, headers={
        "X-API-KEY": API_KEY,
        "Accept": "application/json",
        "User-Agent": "KinoWave-Updater/1.0",
    })
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < 2:
                time.sleep(2 * (attempt + 1))
                continue
            raise
        except Exception:
            if attempt < 2:
                time.sleep(2)
                continue
            raise

# Load previous cache to avoid re-fetching unchanged film details
prev_by_id = {}
if os.path.exists(SHELVES_JSON):
    try:
        with open(SHELVES_JSON, "r", encoding="utf-8") as f:
            prev_data = json.load(f)
        for key in ("movies", "top250", "series", "animation"):
            for it in prev_data.get(key, []):
                fid = str(it.get("id", "")).strip()
                if fid and it.get("description"):
                    prev_by_id[fid] = it
    except Exception as e:
        print("Warning: could not read previous kp-shelves.json:", e)

def map_genres(raw_genres):
    ru = []
    codes = []
    for g in raw_genres or []:
        name = (g.get("genre") or "").strip().lower()
        if not name:
            continue
        if name not in ru:
            ru.append(name)
        code = GENRE_MAP.get(name)
        if code and code not in codes:
            codes.append(code)
    return codes[:3], ru[:4]

def clean_age(raw):
    if not raw:
        return ""
    s = str(raw).replace("age", "").strip()
    return f"{s}+" if s.isdigit() else ""

def build_item(raw, default_kind):
    fid = str(raw.get("kinopoiskId") or raw.get("filmId") or "").strip()
    if not fid:
        return None
    ftype = (raw.get("type") or "").upper()
    kind = "series" if ("SERIES" in ftype or default_kind == "series") else "film"
    title = (raw.get("nameRu") or raw.get("nameEn") or raw.get("nameOriginal") or "").strip()
    if not title:
        return None
    en = (raw.get("nameOriginal") or raw.get("nameEn") or "").strip()
    year = raw.get("year")
    if isinstance(year, str) and year.isdigit():
        year = int(year)
    if not isinstance(year, int) or year < 1900:
        year = None

    kp_score = raw.get("ratingKinopoisk")
    imdb_score = raw.get("ratingImdb")
    try:
        kp_score = round(float(kp_score), 1) if kp_score is not None else None
    except Exception:
        kp_score = None
    try:
        imdb_score = round(float(imdb_score), 1) if imdb_score is not None else None
    except Exception:
        imdb_score = None

    codes, ru = map_genres(raw.get("genres"))
    countries = [(c.get("country") or "").strip() for c in (raw.get("countries") or []) if c.get("country")]
    orig_poster = (raw.get("posterUrlPreview") or raw.get("posterUrl") or "").strip()

    item = {
        "id": fid,
        "kind": kind,
        "title": title,
        "genres": codes,
        "genresRu": ru,
        "countries": countries[:3],
    }
    if en and en != title:
        item["en"] = en
    if year:
        item["year"] = year
    if kp_score and kp_score > 0:
        item["score"] = kp_score
        item["ratingSource"] = "Кинопоиск"
        item["kpScore"] = kp_score
    if imdb_score and imdb_score > 0:
        item["imdbScore"] = imdb_score
    if orig_poster:
        item["fallbackPosterUrl"] = orig_poster
        item["posterUrl"] = orig_poster

    cached = prev_by_id.get(fid)
    if cached:
        if cached.get("description"):
            item["description"] = cached["description"]
        if cached.get("length"):
            item["length"] = cached["length"]
        if cached.get("age"):
            item["age"] = cached["age"]
    return item

COLLECTIONS = [
    ("movies", "TOP_POPULAR_MOVIES", "film"),
    ("top250", "TOP_250_MOVIES", "film"),
    ("series", "POPULAR_SERIES", "series"),
    ("animation", "KIDS_ANIMATION_THEME", "film"),
]

result = {
    "updatedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d"),
    "ratings": {},
    "movies": [],
    "top250": [],
    "series": [],
    "animation": [],
}

all_items_by_id = {}
for key, col_type, def_kind in COLLECTIONS:
    print(f"Fetching collection {col_type}...", flush=True)
    resp = kp_get(f"/api/v2.2/films/collections?type={col_type}&page=1")
    items = []
    for raw in (resp.get("items") or [])[:20]:
        it = build_item(raw, def_kind)
        if it:
            items.append(it)
            all_items_by_id[it["id"]] = it
    result[key] = items
    print(f"  got {len(items)} items", flush=True)

# Fetch missing details only for items without description
missing_ids = [fid for fid, it in all_items_by_id.items() if not it.get("description")]
print(f"Fetching details for {len(missing_ids)} new items...", flush=True)
for fid in missing_ids:
    try:
        d = kp_get(f"/api/v2.2/films/{fid}")
        desc = (d.get("description") or d.get("shortDescription") or "").strip()
        length = d.get("filmLength")
        age = clean_age(d.get("ratingAgeLimits"))
        kp_s = d.get("ratingKinopoisk")
        imdb_s = d.get("ratingImdb")
        for key in ("movies", "top250", "series", "animation"):
            for it in result[key]:
                if it["id"] == fid:
                    if desc:
                        it["description"] = desc
                    if isinstance(length, int) and length > 0:
                        it["length"] = length
                    if age:
                        it["age"] = age
                    if kp_s and not it.get("kpScore"):
                        it["kpScore"] = round(float(kp_s), 1)
                        it["score"] = it["kpScore"]
                        it["ratingSource"] = "Кинопоиск"
                    if imdb_s and not it.get("imdbScore"):
                        it["imdbScore"] = round(float(imdb_s), 1)
        time.sleep(0.12)
    except Exception as e:
        print(f"  detail warning for {fid}: {e}", flush=True)

# Download & compress WebP posters
poster_jobs = {}
for key in ("movies", "top250", "series", "animation"):
    for it in result[key]:
        fid = it["id"]
        if fid not in poster_jobs and it.get("fallbackPosterUrl"):
            poster_jobs[fid] = it["fallbackPosterUrl"]

def process_poster(pair):
    fid, url = pair
    out_path = os.path.join(SHELVES_DIR, f"{fid}.webp")
    if os.path.exists(out_path) and os.path.getsize(out_path) > 500:
        return fid, True
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw = resp.read()
        img = Image.open(io.BytesIO(raw))
        if img.mode == "RGBA":
            bg = Image.new("RGB", img.size, (18, 20, 24))
            bg.paste(img, mask=img.split()[3])
            img = bg
        elif img.mode != "RGB":
            img = img.convert("RGB")
        img.thumbnail((280, 420), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, format="WEBP", quality=78, method=4)
        with open(out_path, "wb") as f:
            f.write(buf.getvalue())
        return fid, True
    except Exception as e:
        print(f"  poster warning for {fid}: {e}", flush=True)
        return fid, False

ok_ids = set()
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
    for fid, ok in ex.map(process_poster, poster_jobs.items()):
        if ok:
            ok_ids.add(fid)

print(f"WebP posters ready: {len(ok_ids)}/{len(poster_jobs)}", flush=True)

# Remove stale WebP posters no longer in active shelves
active_files = {f"{fid}.webp" for fid in ok_ids}
removed = 0
for fn in os.listdir(SHELVES_DIR):
    if fn.endswith(".webp") and fn not in active_files:
        os.remove(os.path.join(SHELVES_DIR, fn))
        removed += 1
if removed:
    print(f"Cleaned {removed} stale posters", flush=True)

# Finalize URLs and ratings map
for key in ("movies", "top250", "series", "animation"):
    for it in result[key]:
        fid = it["id"]
        if fid in ok_ids:
            it["posterUrl"] = f"{CDN_PREFIX}{fid}.webp"
        if isinstance(it.get("kpScore"), (int, float)) and it["kpScore"] > 0:
            result["ratings"][fid] = it["kpScore"]

with open(SHELVES_JSON, "w", encoding="utf-8") as f:
    json.dump(result, f, ensure_ascii=False, separators=(",", ":"))

print(f"Saved {SHELVES_JSON} with {len(result['ratings'])} KP ratings.", flush=True)

# Auto-check watch mirrors and keep fastest live mirror first in config.json
def refresh_watch_mirrors():
    import time, urllib.request, urllib.parse
    pool = [
        "https://flicksbar.lol",
        "https://kinokino.top",
        "https://flcksbr.xyz",
        "https://kinokino.win",
        "https://fixtyflux.cfd",
        "https://flicksbar.top",
        "https://flicksbar.fun",
        "https://sspoisk.ru",
    ]
    cfg_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "config.json")
    try:
        with open(cfg_path, "r", encoding="utf-8") as f:
            existing = json.load(f).get("watchMirrors") or []
        for m in existing:
            if m not in pool:
                pool.append(m)
    except Exception:
        pass

    live = []
    for base in pool:
        t0 = time.time()
        try:
            req = urllib.request.Request(
                base + "/film/258687/",
                headers={"User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36"}
            )
            with urllib.request.urlopen(req, timeout=8) as r:
                if r.status == 200:
                    final_host = (urllib.parse.urlparse(r.geturl()).hostname or "").lower()
                    base_host = (urllib.parse.urlparse(base).hostname or "").lower()
                    body = r.read(4096)
                    if len(body) >= 1000 and (final_host == base_host or final_host.endswith("." + base_host)):
                        ms = int((time.time() - t0) * 1000)
                        live.append((ms, base))
                        print(f"Mirror LIVE ({ms}ms): {base}", flush=True)
        except Exception:
            pass

    if live:
        live.sort(key=lambda x: x[0])
        ordered = [m for _, m in live]
        for fallback in ("https://flicksbar.lol", "https://kinokino.top", "https://flcksbr.xyz"):
            if fallback not in ordered:
                ordered.append(fallback)
        with open(cfg_path, "w", encoding="utf-8") as f:
            json.dump({"watchMirrors": ordered[:6]}, f, ensure_ascii=False, indent=2)
            f.write("\n")
        print(f"Updated config.json watchMirrors: {ordered[:6]}", flush=True)
    else:
        print("No mirrors responded from Actions runner; keeping existing config.json", flush=True)

refresh_watch_mirrors()
