import json
import unittest
from pathlib import Path
from unittest import mock

from bs4 import BeautifulSoup

import server

FIXTURES = Path(__file__).parent / "fixtures"


def fixture_soup(name):
    html = (FIXTURES / name).read_text()
    return BeautifulSoup(html, "html.parser")


def blob(soup):
    return json.loads(soup.select_one("#pagedata")["data-blob"])


class ReleaseTests(unittest.TestCase):
    def test_fields_mapped_from_wishlist_item(self):
        item = {
            "item_type": "album", "item_id": 2281809291, "item_title": "From Daddy With Love",
            "band_name": "Mitch Frohman Latin Jazz Quartet", "item_art_id": 1234,
            "is_purchasable": True,
            "url_hints": {"subdomain": "trrstore", "slug": "from-daddy-with-love"},
        }
        result = server.release(item)
        self.assertEqual(result["id"], "a2281809291")
        self.assertEqual(result["url"], "https://trrstore.bandcamp.com/album/from-daddy-with-love")
        self.assertEqual(result["art"], 1234)
        self.assertTrue(result["buy"])

    def test_track_ids_use_track_prefix(self):
        item = {"item_type": "track", "item_id": 42, "item_title": "t", "band_name": "b",
                "url_hints": {"subdomain": "x", "slug": "y"}}
        self.assertEqual(server.release(item)["id"], "t42")
        self.assertIn("/track/", server.release(item)["url"])

    def test_non_bandcamp_urls_are_dropped(self):
        item = {"item_type": "album", "item_id": 1, "item_title": "t", "band_name": "b",
                "item_url": "https://music.example.com/album/x"}
        self.assertEqual(server.release(item)["url"], "")


class WishlistTests(unittest.TestCase):
    def parse(self, soup):
        with mock.patch.object(server, "page", return_value=soup):
            return server.wishlist("andrewjervis")

    def test_parses_fixture(self):
        result = self.parse(fixture_soup("fan.html"))
        self.assertEqual(result["fan"], 3463)
        self.assertEqual(result["avatar"], 859091)
        self.assertEqual(result["total"], 2)
        self.assertEqual(len(result["items"]), 2)
        first = result["items"][0]
        self.assertEqual(first["id"], "a2281809291")
        self.assertEqual(first["url"], "https://trrstore.bandcamp.com/album/from-daddy-with-love")

    def test_no_next_token_when_complete(self):
        self.assertIsNone(self.parse(fixture_soup("fan.html"))["next"])

    def test_next_token_when_more_pages_remain(self):
        soup = fixture_soup("fan.html")
        pd = soup.select_one("#pagedata")
        profile = blob(soup)
        profile["wishlist_data"]["item_count"] = 100
        pd["data-blob"] = json.dumps(profile)
        result = self.parse(soup)
        self.assertEqual(result["next"], "1745014357:2351786991:t::")

    def test_private_wishlist_rejected(self):
        soup = fixture_soup("fan.html")
        pd = soup.select_one("#pagedata")
        profile = blob(soup)
        profile["wishlist_data"]["hidden"] = True
        pd["data-blob"] = json.dumps(profile)
        with self.assertRaisesRegex(ValueError, "private"):
            self.parse(soup)

    def test_missing_pagedata_rejected(self):
        soup = BeautifulSoup("<html><body>no data</body></html>", "html.parser")
        with self.assertRaisesRegex(ValueError, "No public fan profile"):
            self.parse(soup)

    def test_username_validation(self):
        for bad in ("", "../x", "a b", "x" * 81):
            with self.assertRaises(ValueError, msg=bad):
                server.wishlist(bad)


class MoreTests(unittest.TestCase):
    def post(self, payload):
        response = mock.Mock()
        response.json.return_value = payload
        response.raise_for_status.return_value = None
        return mock.patch.object(server.requests, "post", return_value=response)

    def payload(self):
        return {"items": [{
            "item_type": "album", "item_id": 5, "item_title": "t", "band_name": "b",
            "url_hints": {"subdomain": "x", "slug": "y"}}],
            "more_available": True, "last_token": "tok"}

    def test_validation(self):
        for fan, token in (("abc", "x"), ("", "x"), ("12", ""), ("12", "x" * 300)):
            with self.assertRaisesRegex(ValueError, "Invalid wishlist page"):
                server.more(fan, token)

    def test_token_and_fan_passed_to_bandcamp(self):
        with self.post(self.payload()) as post:
            result = server.more("3463", "older")
        body = post.call_args.kwargs["json"]
        self.assertEqual(body, {"fan_id": 3463, "older_than_token": "older", "count": 100})
        self.assertEqual(result["next"], "tok")
        self.assertEqual(result["items"][0]["id"], "a5")

    def test_no_next_when_exhausted(self):
        payload = self.payload()
        payload["more_available"] = False
        with self.post(payload):
            self.assertIsNone(server.more("3463", "older")["next"])


class DetailsTests(unittest.TestCase):
    def parse(self, soup):
        with mock.patch.object(server, "page", return_value=soup):
            return server.details("https://trrstore.bandcamp.com/album/from-daddy-with-love")

    def test_parses_fixture(self):
        result = self.parse(fixture_soup("album.html"))
        self.assertEqual(result["tags"][:3], ["jazz", "latin jazz", "mambo"])
        self.assertEqual(result["price"], 13.0)
        self.assertEqual(result["currency"], "USD")
        self.assertTrue(result["plus"])

    def test_seller_currency_fallback(self):
        soup = fixture_soup("album.html")
        buy = soup.select_one(".buyItem.digital")
        buy.extract()
        result = self.parse(soup)
        self.assertIsNone(result["price"])
        self.assertEqual(result["currency"], "USD")

    def test_free_download(self):
        soup = fixture_soup("album.html")
        button = soup.select_one(".buyItem.digital .main-button")
        button.clear()
        button.append("Free Download")
        result = self.parse(soup)
        self.assertEqual(result["price"], 0)
        self.assertFalse(result["plus"])

    def test_price_with_seller_currency_and_unrelated_blobs(self):
        soup = fixture_soup("album.html")
        soup.select_one(".buyItemExtra:not(.buyItemNyp)").extract()
        soup.select_one(".base-text-color").string = "$1,234.50"
        soup.body.insert(0, soup.new_tag("div", attrs={"data-blob": "[]"}))
        result = self.parse(soup)
        self.assertEqual((result["price"], result["currency"]), (1234.5, "USD"))
        self.assertTrue(result["plus"])

    def test_ambiguous_amount_is_not_a_price(self):
        soup = fixture_soup("album.html")
        soup.select_one(".base-text-color").string = "12,50"
        self.assertIsNone(self.parse(soup)["price"])

    def test_name_your_price(self):
        soup = fixture_soup("album.html")
        soup.select_one(".buyItem.digital .main-button").string = "Name Your Price"
        result = self.parse(soup)
        self.assertEqual((result["price"], result["currency"], result["plus"]), (0, "USD", True))

    def test_invalid_release_url_rejected(self):
        for bad in ("", "https://example.com/album/x", "https://bandcamp.com/evil"):
            with self.assertRaisesRegex(ValueError, "Invalid Bandcamp release"):
                server.details(bad)


if __name__ == "__main__":
    unittest.main()
