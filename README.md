# Wishcrate

Plan purchases from public Bandcamp wishlists. The browser stores imported lists,
release details, skips and queue order locally. No Bandcamp login is needed.

See [Project status](PROJECT_STATUS.md) for architecture, hosting limitations
and Vercel deployment checks.

## Cloudflare Workers

The JavaScript Worker serves the Bandcamp API routes. Cloudflare Static Assets
serves the interface from `public/`. Neither requires Python.

Manjaro packages the Cloudflare CLI as `extra/wrangler`. With Wrangler installed,
run these commands from the project directory:

```sh
 wrangler dev --local
```

Open http://127.0.0.1:8787. Edit `worker.js` or the files under `public/`
and Wrangler reloads them. Alternatively, replace `wrangler` in each command
with `npx --yes wrangler@4.175.0` to use the tested CLI without a system install.

To check the build without publishing:

```sh
 wrangler deploy --dry-run
```

To publish or update the `wishcrate` Worker on a Cloudflare account:

```sh
 wrangler login
 wrangler deploy
```

Wrangler prints the deployed URL. Browser storage is specific to each origin:
the deployed site and the two local ports do not share cached lists or queues.

## Optional Python server

Use Python 3.10 or newer. From the project directory:

```sh
 python3 -m venv .venv
 .venv/bin/python -m pip install -r requirements.txt
 .venv/bin/python server.py
```

Open http://127.0.0.1:8765 and enter the fan name from `bandcamp.com/username`.
The first visit shows an editable demo. The question mark opens help and a way
back to the demo.

To run the layout regression checks against the demo in headless Chromium:

```sh
 node scripts/smoke.mjs
```

The script starts the Python server itself if port 8765 is free.

## Interface notes

The View menu controls density, width, themes and Buy next placement. When
Buy next is floating, drag the vertical-arrow control in its header to move it
up or down the right edge; the position is stored in the browser. The Wider
wishlist table option changes the table width in every placement, and Tighter
section spacing also compacts the search controls.

## Data and hosting

Bandcamp does not allow direct cross-origin browser reads of these pages.
The Worker or local Python server reads public data for the browser.
The Python server binds to loopback for local use only.

Wishlist imports follow Bandcamp's pagination. Digital prices and tags need
one additional request per release, so they load on demand. Load all details
before filtering an entire list by genre or sorting by price. Rate-limited
requests pause and retry automatically; a `!` price means loading failed and
can be retried with the button beside Load all details. The currency
selector defaults to GBP. Prices, sorting and totals use Frankfurter rates
cached for a day. Original mode and currencies without rates retain their
listed amounts, with separate totals per currency. A dash means no price was available. Buy opens the
release page, not an automatic checkout.

Reloading a username uses the browser cache. Refresh beside the username
fetches the wishlist again and reloads details as releases come into view.
Bandcamp may limit requests or change its page structure.

## License

Wishcrate is distributed under the GNU Affero General Public License,
version 3. See [LICENSE](LICENSE).
