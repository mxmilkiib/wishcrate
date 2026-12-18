#!/usr/bin/env python3
"""Regenerate the parser test fixtures in tests/fixtures/.

Fetches one real album page and one real fan wishlist page from Bandcamp,
then writes trimmed copies containing only the markup and JSON structure the
parser consumes. Run when Bandcamp markup changes or fixtures go missing:

    python3 scripts/harvest_fixtures.py
"""

import json
from pathlib import Path

import requests
from bs4 import BeautifulSoup

ROOT = Path(__file__).parent.parent
FIXTURES = ROOT / "tests" / "fixtures"
HEADERS = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) wishcrate-fixture-harvest"}
ALBUM = "https://trrstore.bandcamp.com/album/from-daddy-with-love"
FAN = "https://bandcamp.com/andrewjervis/wishlist"
SHELL_HEAD = "<!doctype html><html><head><title>fixture</title></head><body>"
SHELL_TAIL = "</body></html>"


def harvest_album():
    soup = BeautifulSoup(requests.get(ALBUM, headers=HEADERS, timeout=20).content, "html.parser")
    if soup.title and "client challenge" in soup.title.get_text().lower():
        raise SystemExit("Bandcamp answered with a browser challenge; try again later")
    tags = soup.select_one(".tralbum-tags")
    buy = soup.select_one(".buyItem.digital")
    blob_el = next((el for el in soup.select("[data-blob]") if "item_sellers" in el.get("data-blob", "")), None)
    if not (tags and buy and blob_el):
        raise SystemExit("album page structure not recognised; fixture not written")
    blob = json.loads(blob_el["data-blob"])
    sellers = blob.get("item_sellers") or {}
    keep = {k: {kk: v[kk] for kk in ("currency", "category") if kk in v} for k, v in list(sellers.items())[:1]}
    blob_el["data-blob"] = json.dumps({"item_sellers": keep})
    html = "\n".join([SHELL_HEAD, str(tags), str(buy), str(blob_el), SHELL_TAIL])
    (FIXTURES / "album.html").write_text(html)


def harvest_fan():
    soup = BeautifulSoup(requests.get(FAN, headers=HEADERS, timeout=20).content, "html.parser")
    pd = soup.select_one("#pagedata[data-blob]")
    if not pd:
        raise SystemExit("fan page structure not recognised; fixture not written")
    profile = json.loads(pd["data-blob"])
    wish = profile["wishlist_data"]
    cache = profile["item_cache"]["wishlist"]
    keep = wish["sequence"][:2]
    used = {"item_type", "item_id", "item_title", "band_name", "item_art_id",
            "url_hints", "item_url", "is_purchasable", "album_id", "band_id"}
    slim = {
        "wishlist_data": {kk: wish[kk] for kk in ("sequence", "item_count", "last_token", "hidden") if kk in wish},
        "item_cache": {"wishlist": {k: {kk: v[kk] for kk in used if kk in v}
                                    for k, v in cache.items() if k in keep}},
        "fan_data": {kk: profile["fan_data"][kk] for kk in ("fan_id", "photo", "name") if kk in profile["fan_data"]},
    }
    slim["wishlist_data"]["sequence"] = keep
    slim["wishlist_data"]["item_count"] = len(keep)
    pd["data-blob"] = json.dumps(slim)
    html = SHELL_HEAD + "\n" + str(pd) + "\n" + SHELL_TAIL
    (FIXTURES / "fan.html").write_text(html)


if __name__ == "__main__":
    FIXTURES.mkdir(parents=True, exist_ok=True)
    harvest_album()
    harvest_fan()
    for fixture in sorted(FIXTURES.iterdir()):
        print(f"{fixture.name}: {fixture.stat().st_size} bytes")
