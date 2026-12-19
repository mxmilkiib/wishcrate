import json
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import requests
from bs4 import BeautifulSoup


ROOT = Path(__file__).parent / "public"
FILES = {"/": "text/html", "/app.js": "text/javascript", "/storage.js": "text/javascript",
         "/style.css": "text/css",
         "/crate.svg": "image/svg+xml", "/favicon.svg": "image/svg+xml",
         "/og-image.png": "image/png",
         "/fonts/dm-sans-latin.woff2": "font/woff2", "/fonts/dm-sans-latin-ext.woff2": "font/woff2"}
BASE = "https://bandcamp.com"
RELEASE = re.compile(r"https://[a-z0-9-]+\.bandcamp\.com/(album|track)/[\w-]+")
CSP = ("default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; "
       "img-src 'self' https://*.bcbits.com; frame-src https://bandcamp.com; "
       "connect-src 'self' https://api.frankfurter.dev; object-src 'none'; "
       "base-uri 'none'; form-action 'self'; frame-ancestors 'self'")


def page(url):
    response = requests.get(url, timeout=15)
    response.raise_for_status()
    soup = BeautifulSoup(response.content, "html.parser")
    if soup.title and "client challenge" in soup.title.get_text().lower():
        raise requests.RequestException("Bandcamp requires browser verification.")
    return soup


def release(item):
    hints = item.get("url_hints") or {}
    url = item.get("item_url") or ""
    if hints.get("subdomain") and hints.get("slug"):
        url = f"https://{hints['subdomain']}.bandcamp.com/{item['item_type']}/{hints['slug']}"
    return dict(id=f"{item['item_type'][0]}{item['item_id']}", title=item["item_title"],
                artist=item["band_name"], art=item.get("item_art_id"),
                url=url if RELEASE.fullmatch(url) else "", buy=item.get("is_purchasable", True))


def wishlist(name):
    if not re.fullmatch(r"[a-z0-9_-]{1,80}", name):
        raise ValueError("Enter a Bandcamp username, not a URL.")
    data = page(f"{BASE}/{name}/wishlist").select_one("#pagedata[data-blob]")
    if not data:
        raise ValueError("No public fan profile found. Check the username.")
    profile = json.loads(data["data-blob"])
    wish = profile["wishlist_data"]
    if wish.get("hidden"):
        raise ValueError("This wishlist is private.")
    cache = profile["item_cache"]["wishlist"]
    items = [release(cache[key]) for key in wish["sequence"]]
    fan = profile["fan_data"]
    return dict(items=items, fan=fan["fan_id"], avatar=(fan.get("photo") or {}).get("image_id"),
                total=wish["item_count"],
                next=wish["last_token"] if len(items) < wish["item_count"] else None)


def more(fan, token):
    if not re.fullmatch(r"\d+", fan) or not token or len(token) > 256:
        raise ValueError("Invalid wishlist page.")
    response = requests.post(f"{BASE}/api/fancollection/1/wishlist_items", timeout=20,
                             json=dict(fan_id=int(fan), older_than_token=token, count=100))
    response.raise_for_status()
    data = response.json()
    return dict(items=[release(item) for item in data["items"]],
                next=data["last_token"] if data["more_available"] else None)


def details(url):
    if not RELEASE.fullmatch(url):
        raise ValueError("Invalid Bandcamp release.")
    soup = page(url)
    tags = list(dict.fromkeys(a.get_text(strip=True) for a in soup.select(".tralbum-tags .tag")))
    button = soup.select_one(".buyItem.digital .main-button")
    result = dict(tags=tags, price=None, currency="", plus=False)
    currency = button and button.select_one(".buyItemExtra:not(.buyItemNyp)")
    if currency:
        result["currency"] = currency.get_text(strip=True)
    if not result["currency"]:
        for el in soup.select("[data-blob]"):
            try:
                blob = json.loads(el["data-blob"])
            except (ValueError, TypeError):
                continue
            sellers = blob.get("item_sellers") if isinstance(blob, dict) else None
            if not isinstance(sellers, dict):
                continue
            currencies = [s["currency"] for s in sellers.values() if isinstance(s, dict) and s.get("currency")]
            if currencies:
                result["currency"] = currencies[0]
                break
    if button:
        amount = button.select_one(".base-text-color")
        label = " ".join(button.stripped_strings).lower()
        if "name your price" in label:
            result.update(price=0, plus=True)
        elif "free download" in label:
            result.update(price=0)
        elif amount and result["currency"]:
            # Bandcamp uses comma group separators and a decimal point.
            value = re.sub(r"[^\d.,]", "", amount.text)
            if re.fullmatch(r"\d+(?:,\d{3})*(?:\.\d+)?", value):
                result.update(price=float(value.replace(",", "")),
                              plus=bool(button.select_one(".buyItemNyp")))
    return result


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        req = urlsplit(self.path)
        if req.path in FILES:
            file = ROOT / ("index.html" if req.path == "/" else req.path[1:])
            self.reply(200, file.read_bytes(), FILES[req.path])
            return
        args = dict((key, values[0]) for key, values in parse_qs(req.query).items())
        try:
            if req.path == "/api/wishlist":
                data = wishlist(args.get("name", ""))
            elif req.path == "/api/more":
                data = more(args.get("fan", ""), args.get("token", ""))
            elif req.path == "/api/details":
                data = details(args.get("url", ""))
            else:
                self.send_error(404)
                return
            status = 200
        except requests.HTTPError as err:
            status = err.response.status_code
            missing = "This release is no longer available." if req.path == "/api/details" \
                else "No public wishlist found. Check the username."
            data = {"error": {404: missing,
                              429: "Bandcamp rate limit reached. Try again later."}.get(
                                  status, "Bandcamp couldn't serve this request. Try again later.")}
        except (requests.RequestException, KeyError, TypeError, json.JSONDecodeError):
            status, data = 502, {"error": "Couldn't read Bandcamp's response. Try again later."}
        except ValueError as err:
            status, data = 400, {"error": str(err)}
        if status != 200:
            cache = "no-store"
        elif req.path == "/api/details":
            cache = "public, max-age=0, s-maxage=86400, stale-while-revalidate=86400, stale-if-error=86400"
        else:
            cache = "public, max-age=0, s-maxage=1800, stale-while-revalidate=21600, stale-if-error=21600"
        self.reply(status, json.dumps(data).encode(), "application/json", cache)

    def reply(self, status, body, mime, cache="no-store"):
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Cache-Control", cache)
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    port = 8765
    if "--built" in sys.argv:
        ROOT = ROOT.with_name("dist")
        port = 8766
        for path in ("/app.js", "/storage.js", "/style.css", "/crate.svg"):
            mime = FILES.pop(path)
            name, extension = path[1:].split(".")
            for asset in (ROOT / "assets").glob(f"{name}.*.{extension}"):
                FILES["/assets/" + asset.name] = mime
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Wishcrate: http://127.0.0.1:{port}", flush=True)
    server.serve_forever()
