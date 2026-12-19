# Wishcrate project status

Last updated: 2026-12-19

Source mirror: [github.com/mxmilkiib/wishcrate](https://github.com/mxmilkiib/wishcrate)

## Where it runs

| Environment | Status |
| --- | --- |
| Local Python, port 8765 | Primary implementation using Requests and Beautiful Soup. Shares the same UI and API contract; serves the Vercel deployment as well. |
| [Vercel production](https://bandcamp-wishlist-list.vercel.app/) | Live and verified. Wishlist import, pagination, avatars, tags and prices all work against real Bandcamp data. Python runs as serverless functions; visitors need no local server. |

Vercel is the only host. The Cloudflare Worker implementation was removed:
Bandcamp answers the Cloudflare production network with a browser challenge,
so a deployed Worker could never import wishlists, and the local-standalone
use did not justify maintaining a duplicate parser. Local edits do not
automatically update the host; redeploy with `vercel deploy --prod`.

## Request flow

1. `public/index.html`, `public/style.css` and `public/app.js` implement the browser
   interface. On first visit the editable demo uses sample releases, not a fan
   account. DM Sans is self-hosted as variable woff2 files under `public/fonts/`,
   so the interface makes no third-party render-blocking requests. Both server
   surfaces send a Content Security Policy allowing only same-origin scripts,
   styles and fonts, bcbits images, the bandcamp.com player frame and the
   Frankfurter rates API.
2. Bandcamp does not permit direct cross-origin browser reads. The browser calls
   same-origin `/api/` endpoints, which `server.py` parses from public pages
   for both local Python and Vercel.
3. `GET /api/wishlist?name=andrewjervis` reads the fan page's embedded JSON.
   It returns the first releases, total, numeric fan ID, avatar image ID and next token.
   `GET /api/more?fan=...&token=...` fetches up to 100 more items per request.
   The browser follows tokens, detects repeated pages and deduplicates by release ID.
4. `GET /api/details?url=...` reads genre tags and the digital purchase price
   from a Bandcamp album or track page. Pure name-your-price pages show no
   amount, so the seller's currency is recovered from the page's embedded
   `item_sellers` data instead. The browser requests visible, nearby and queued
   releases first, with up to three requests in flight. Load all details fills
   in the remainder for filtering and price sorting. A missing price is not zero.
   A rate-limit answer pauses all detail loading with exponential backoff
   (5 to 30 seconds) and retries each release up to three times. Releases that
   still fail show `!` in the price column, and a Retry button beside Load all
   details reports and reloads the failures. Other errors fail immediately
   rather than retrying.
5. The browser loads artwork and profile photos from Bandcamp's image CDN.
   A username initial stands in for an unavailable photo. Frankfurter rates
   are cached for 24 hours, and its currency metadata filters the menu to
   genuine fiat: crypto, metals and the XDR basket are excluded. Estimates
   default to GBP, with separate totals for unsupported currencies. A Convert currencies view option toggles
   conversion; with it off, prices and queue totals stay in their original
   currencies. Buy opens Bandcamp; Wishcrate never checks out.
6. Preview uses Bandcamp's official embedded player iframe, built from the
   release type and numeric ID already present in wishlist data, so no
   per-release requests are needed. The player bar opens paused on the first
   release when a list loads, and artwork play buttons switch releases from
   there. Dark mode gives newly loaded embeds a matching dark background.
   Bandcamp may occasionally answer an embed with a browser challenge
   instead of audio.

Release details are the worthwhile shared-cache candidate: they are public,
identical for every visitor and account for up to one Bandcamp page request per
release. The Python/Vercel detail endpoint therefore sends `Cache-Control:
public, max-age=0, s-maxage=86400, stale-while-revalidate=86400,
stale-if-error=86400`. Browsers still revalidate, while Vercel's CDN can reuse
a warm detail response for a day, refresh it in the background for another
day and keep serving it for a day if Bandcamp errors. Wishlist and pagination
responses are cached briefly instead: thirty minutes fresh, then six hours of
background refresh and error tolerance, collapsing repeated imports of the
same list. Explicit refresh bypasses the shared cache entirely by threading
a unique nonce through every list request of the reload, so deliberate
reloads always fetch fresh data. Errors of every kind
remain uncached. Browser localStorage remains the larger
persistent cache; the shared detail cache mainly helps refreshes, other
browsers or devices, cleared storage and overlapping users.

Static assets split by mutability. The fonts, logo, favicon and og image
never change content at their URLs, so `vercel.json` sends `max-age=31536000,
immutable` for them and browsers never revalidate them. `index.html`,
`style.css` and `app.js` keep `must-revalidate`: they mutate at fixed URLs,
so long caching could pair a fresh page with stale code after a deploy.
Their revalidations are cheap conditional requests answered from the edge.

## Browser state

All keys in `localStorage` start with `wishcrate:`. No server database, account
login or synchronisation exists. Each browser origin (scheme, host and port)
has independent storage. Moving hosts does not transfer a queue.

- `last`, `list:<username>` and `avatar:<username>` remember the last real
  username, cached releases and photo ID. Refresh reloads the list. Older caches
  fetch just the profile page once for the avatar.
- `detail:<release ID>` holds tags, original currency, price and minimum-price
  flag, plus a fetch timestamp. Entries older than 14 days are ignored and
  refetched lazily; entries written before timestamps existed count as expired.
  Refreshing a wishlist bypasses the cache entirely.
- `plan:<username>` holds queue order, skipped IDs and the hide-skipped setting.
  Neither skipping nor reordering changes Bandcamp. Other open tabs following
  the same user pick up plan changes live through storage events.
- `appearance` stores theme, interface size, tag count, table width, currency
  conversion, row-action visibility, never-wrap tags and Buy next placement,
  folding and floating vertical position. `currency`, `rates` and `ratesTime`
  control price presentation.

## Interface behaviour

- The header holds the loaded release count beside the user identity and the
  display-currency selector. Hide skipped remains a per-user filter but is
  exposed in the View menu rather than stored as an appearance preference.
- Loading a username writes it to the `user` query parameter, so copying the
  URL or opening it in another browser loads that list. The Wishcrate brand
  links back to the base URL and demo. Back and forward navigation reload the
  user named by each history entry without adding another entry.
- The table uses fixed layout. Natural release widths are measured in one
  batched max-content pass per release and cached until the font, compact
  table setting or interface size changes. The Release column uses the 85th percentile of
  those widths, capped at 500px and 45% of the table, so long compilation
  titles can wrap without narrowing the tags on every row. The genre tags
  column absorbs the remaining width.
- The Never wrap genre tags option only acts at viewports of 1200px or wider.
  It gives Release at least 38% of the natural panel width (up to 400px) to
  reduce multi-line titles, then expands the table so the widest tag row fits
  on one line, capped at 55% of the viewport width. Rows wider than that cap
  keep their tag chips unbreakable, but the chips can wrap onto further lines.
  When the option is off the table keeps its natural width and tags wrap
  freely.
- Details are prefetched 600px beyond the viewport. Arriving details are
  batched, and wheel or touch scrolling defers row mutations until shortly
  after scrolling stops. When applied, row updates and column fitting preserve
  the position of a row about two-thirds down the viewport. Native scroll
  anchoring is disabled in the results panel so the two mechanisms do not
  double-compensate.
- Buy next placement applies while the panel is expanded. Top places it before
  the wishlist, Floating overlays the right edge of the viewport, End places
  it after the wishlist, and Side keeps the original sticky sidebar. The
  floating panel's vertical-arrow slider can be dragged or adjusted with the
  arrow keys. Its distance from the bottom of the viewport is remembered and
  clamped so the panel stays 12px inside the viewport. When the player is
  open and horizontally overlaps the queue, the lower clamp lifts to keep
  the queue clear of it. Folding always turns it into a compact strip above
  the list.
- Wider wishlist table applies to the main content wrap in every placement.
  Non-side placements use the normal width unless the option is enabled, so
  the toggle still changes the table width while Buy next is floating.
- The player uses 4px of vertical inner padding. Tighter section spacing
  reduces the search-row controls to 38px high and reduces the horizontal
  padding inside the search field to 10px. At viewports of 700px or narrower
  the player drops its title link and tightens its gaps so the embedded
  controls keep most of the width.
- While Buy next is floating, the scroll controls sit left of the panel at
  wider viewports. At 520px or narrower the floating panel spans nearly the
  whole viewport, so the controls hide rather than covering it.
- Row actions (skip, buy, queue) are always visible in a 128px right-aligned
  sticky column by default. The price column is sticky beside it, keeping both
  available when the widened table scrolls horizontally within its panel. Show
  row actions on hover only removes the action column's width at viewports of
  701px or wider on hover-capable devices; the buttons appear over the price
  on row hover or focus, hiding it. Devices without hover keep the actions
  visible.
- Queued rows show their Buy next position number in place of the add button.
  Clicking a genre tag filters by it, highlights matching tags across the
  table and clicking again clears the filter. The playing release keeps an
  accent-outlined cover with a pulsing indicator in both lists.
- Dragging a row dims it and gives it a dashed accent outline until the drag
  ends. The floating scroll controls hide only the arrow for the edge the
  page is already at, keeping the opposite direction available.
- Interface size scales the whole interface with CSS zoom in five steps:
  0.85, 1, 1.15, 1.35 and 1.6, defaulting to 1.15. Values stored by earlier
  versions all land on steps of the current scale.
- Dark mode follows the browser's preferred colour scheme until the user
  toggles it explicitly, after which the saved choice wins. The theme picker
  arranges eight accent themes in a four-by-two grid with colour swatches.

## Deployment checks

See [README](README.md) for local commands. Vercel uses
`vercel.json` to publish `public/` and the three Python endpoints in `api/`,
which each reuse the shared handler in `server.py`. `requirements.txt` pins
runtime dependencies. No Python service needs to run on the developer's
machine after deployment.

Before deploying, run `node scripts/smoke.mjs` for the layout regression
checks and `python3 -m unittest discover -s tests` for the parser tests.
The smoke script starts the Python server if needed, drives headless
Chromium against the deterministic demo list and exits non-zero on failure.
The parser tests run offline against trimmed real-world fixtures in
`tests/fixtures/`, regenerated with `python3 scripts/harvest_fixtures.py`; running it with `--check`
compares live Bandcamp markup against the fixtures without overwriting them.
Neither catches Bandcamp markup changes directly: live wishlist behaviour
still needs the manual checks below because the demo does not exercise the
Bandcamp API.

1. Sign in with `vercel login`, verify the account with `vercel whoami`, then
   run `vercel deploy` from the project root for a preview. Use the Other
   framework preset if asked.
2. On the preview, import a public fan with multiple pages. Verify the avatar,
   later releases, tags and digital prices. HTTP 200 alone is insufficient:
   Bandcamp can return a browser challenge instead of release data.
3. Queue and skip releases, reload, and verify persistence. Check the floating
   top and bottom controls midway through the list at desktop and mobile widths.
4. After confirming the preview, publish with `vercel --prod`. Record the URL
   and results here. Verify again on production because network behaviour can differ.

## Deployment log

2026-12-18 - deployed to https://bandcamp-wishlist-list.vercel.app through the
preview at bandcamp-wishlist-list-nyfwor9lt-milkii-brewsters-projects.vercel.app.
Preview deployments sit behind Vercel Authentication, so preview verification
used `vercel curl`: the wishlist endpoint returned the avatar, fan ID and 718
total with correct first-page items, `/api/more` paginated (page two yielded 100
further releases) and `/api/details` returned correct tags, prices and the
minimum-price flag against live Bandcamp.

Production verification afterwards, in headless Chromium against the live
site with the 718-release list: all rows rendered, the avatar image loaded,
tags and prices arrived for the visible rows, queue and skip entries survived
a reload, the floating scroll controls appeared midway through the list, and
the mobile grid stayed intact at 390px. The detail endpoint answered the first
request with `x-vercel-cache: MISS` and the repeat with `x-vercel-cache: HIT`,
confirming the shared edge cache works as designed. Vercel strips the
`s-maxage` and stale directives downstream after consuming them, so browsers
see only `public, max-age=0` - expected behaviour.

2026-12-18 (second deployment) - self-hosted fonts, Content Security Policy,
multi-tab plan sync, player-aware queue clamping and the fiat-only currency
menu. Verified on production in headless Chromium: all 718 rows, DM Sans
active from the same origin, Frankfurter rates loading through the CSP,
161 currency options with no crypto or metals, the player iframe created,
cover art decoding and zero CSP violations or error-level logs. The edge
cache still answers `x-vercel-cache: HIT` with a rising age. One real-world
find: a wishlist release deleted on Bandcamp answers 404, which now reads
"This release is no longer available." instead of the wishlist error.

2026-12-19 (third deployment) - five-step interface size scale, year-long
immutable caching for fonts and images, detail edge caching extended to a
day, edge caching for wishlist and pagination responses (thirty minutes
fresh, six hours of background refresh), and the refresh nonce bypass.
Verified on production: fonts, logo, favicon and og image answer
`max-age=31536000, immutable` while `style.css` and `app.js` keep
`must-revalidate`; the wishlist endpoint answers `x-vercel-cache: MISS`
then `HIT` on repeat organic requests, while a nonced request bypasses
with `MISS` against a warm cache. Errors remain uncached. The nonce's
propagation through the whole pagination chain was verified in a live
browser session locally.

2026-12-19 (fourth deployment) - the price column width now adapts to its
content instead of a fixed 60px, floored at 60px and capped at 110px.
Verified on production in headless Chromium with the live 718-release list:
the column width adapts as converted prices demand (72px for the initial
GBP-priced rows), no price wraps or clips in converted or original currency
modes at desktop or narrow widths, and the compact GBP-only case keeps the
60px floor.

2026-12-19 (fifth deployment) - the interface size scale shifts up a step,
each button applying the size of the next one down (XS 1, S 1.15, M 1.35,
L 1.6) with XL growing to 1.9, and the Buy next panel colours now derive
from the theme accent with oklch colour mixing instead of hardcoded ember
oranges. Verified locally in headless Chromium before deploying: all five
zooms apply and persist, stored legacy values land on matching buttons
(0.85 migrates to the new floor), and the banner tints correctly in ocean,
forest, plum, rose and teal in both light and dark modes while ember keeps
the original look. Verified on production after deploying: the served markup
carries the new radio values and the stylesheet the colour-mix rules.
