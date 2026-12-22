# Wishcrate

Plan purchases from public Bandcamp wishlists. The browser stores imported lists,
release details, skips and queue order locally. No Bandcamp login is needed.

See [Project status](PROJECT_STATUS.md) for architecture, hosting limitations
and Vercel deployment checks.

## Local Python server

Use Python 3.10 or newer. From the project directory:

```sh
 python3 -m venv .venv
 .venv/bin/python -m pip install -r requirements.txt
 .venv/bin/python server.py
```

Open http://127.0.0.1:8765 and enter the fan name from `bandcamp.com/username`.
The first visit shows an editable demo. The question mark opens help and a way
back to the demo. The same Python code serves the Vercel deployment, so this
is the primary development setup.

## Checks

GitHub Actions runs the parser tests and Chrome regression checks on pushes
and pull requests. The workflow uses the Ubuntu runner's preinstalled Chrome
and needs no secrets or project-specific services. It stamps the page just
like Vercel does. The short build ID appears at the bottom of Help on
deployed pages, so a long-lived tab can be compared with the current
deployment. The line beside it uses the HTML response's Last-Modified time to
say how long ago that build was published; local pages say they are not
published. To compare a local checkout without changing it, run
`node scripts/stamp.mjs`.

`node scripts/stamp.mjs --write` builds `dist/` without changing `public/`.
The deployed page references individually hashed scripts, CSS and crate
artwork so browsers can cache unchanged files for a year. Run
`node scripts/smoke.mjs --built` to check that build on port 8766.

Before deploying to Vercel, run `node scripts/stamp.mjs --stage` to include
the hashed files in the upload. See [deployment checks](PROJECT_STATUS.md#deployment-checks).

With Chromium and Node.js 22.4+ installed, run the browser checks. Activate the
virtual environment first so the script can start the Python server if needed:

```sh
 . .venv/bin/activate
 node scripts/smoke.mjs
```

The script uses port 8765 and a temporary browser profile. Run the offline
parser tests in the same environment:

```sh
 python3 -m unittest discover -s tests
```

To check whether the parser can still read live Bandcamp pages without
rewriting the fixtures, run `python3 scripts/harvest_fixtures.py --check`.

## Interface notes

The View menu controls interface size, width, themes and Buy next placement.
Selecting a wishlist leaves the username out of the address bar. To share
the public wishlist, copy the link beside Refresh. It doesn't include the
local Buy next queue or skipped releases.

New profiles start at Medium (135%) with compact wishlist and Buy next rows,
and show every tag for each release. Saved choices take precedence. Queued rows
use the theme colour and show their position. When Buy next is floating, drag
the vertical-arrow control in its header to move it up or down the right edge;
the position is stored in the browser. On small screens the floating placement
yields to the in-flow order, since the bottom-anchored panel would otherwise
cover the page header. Compact Buy next hides the floating panel's explanatory
text to keep its header short. When folded and pinned,
the strip keeps the same right-edge clearance as the expanded floating panel.
Tighter section spacing also compacts the search controls, slims the page
header and drops the tagline.
**Reset view options** at the bottom of the View menu restores the interface
defaults, including Buy next placement, folding and floating position. Dark
mode returns to the browser setting. Queues and skipped-release choices are
kept, though hidden skipped rows become visible.

Try not to wrap genre tags and Try not to wrap release names both use the
available desktop width. The first biases space toward complete tag rows; the
second biases it toward complete release names. With both enabled, Wishcrate
measures the rows and balances the two columns. Extremely long rows can still
wrap, but the table never scrolls under the sticky prices and actions.
Price before genre tags moves the price column ahead of the tags. In that
order only the actions stay pinned to the right edge; in the default order
the price column is pinned beside them.

Tabbing from the top of the page reveals shortcuts to the wishlist search,
Buy next and the player. In the wishlist, Up and Down move the same kind of
control between adjacent releases; in Buy next they reorder the focused entry.
Queue, skip and reorder actions are announced to assistive technology. The
help and playing indicators stop animating when reduced motion is requested.

## Back up and restore

Open **View > Plan backups > Export JSON** to download the saved plan:
the shared Buy next order, skipped releases, Hide skipped and the browser's
appearance and currency preferences. Buy next is one queue across every
wishlist, so releases queued from one list stay in place while browsing
others; the file carries a small metadata snapshot (title, artist, artwork
and link) for each queued release so they render anywhere, plus release
IDs. It contains no cached wishlists, prices or tags. Keep it private.

On another browser or device, choose **Import JSON** in the same menu.
Review the queued and skipped counts, optionally untick **Restore appearance
and currency**, then choose **Restore**. This replaces the saved plan and
reloads the page; queued releases render in any wishlist view from their
snapshots. Backups made before the queue became shared still import: their
per-username queues merge in file order. Import and export run locally.
Clearing site data still removes the saved plan.

## Data and hosting

Bandcamp does not allow direct cross-origin browser reads of these pages.
The Python server reads public data for the browser, both locally and as
Vercel serverless functions. The Python server binds to loopback for local
use only.

Wishlist imports follow Bandcamp's pagination. Digital prices and tags need
one additional request per release, so they load on demand. Load all details
before filtering an entire list by genre or sorting by price. Rate-limited
detail requests pause and retry automatically. A `!` in the price column means
that release's price and tags could not be loaded; use the retry button above
the table. The currency
selector defaults to GBP. Prices, sorting and totals use Frankfurter rates
cached for a day. Original mode and currencies without rates retain their
listed amounts, with separate totals per currency. A dash means no price was available. Buy opens the
release page, not an automatic checkout.

Plans and settings use localStorage. Replaceable data uses IndexedDB so
large lists and detailed release data do not fill the plan store. Switching
wishlists cancels in-flight requests for the previous list.
Reloading a username uses the browser cache. Release details are refetched
once they are two weeks old. Refresh beside the username fetches the wishlist
again, bypassing Vercel's wishlist cache. It ignores locally saved details for
that load, but Vercel can still return cached prices and tags.
Bandcamp may limit requests or change its page structure.

## License

Wishcrate is distributed under the GNU Affero General Public License,
version 3. See [LICENSE](LICENSE).
