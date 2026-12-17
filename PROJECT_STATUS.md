# Wishcrate project status

Last updated: 2026-12-17

## Where it runs

| Environment | Status |
| --- | --- |
| Local Wrangler, port 8787 | JavaScript Worker and static UI. Live public wishlist, pagination and release requests work locally. |
| Local Python, port 8765 | Alternative implementation using Requests and Beautiful Soup. Shares the same UI and API contract. |
| [Cloudflare production](https://wishcrate.github-76c.workers.dev/) | UI and pagination deployed. Bandcamp returns a Client Challenge for profile and release requests from the Cloudflare network. New imports do not work there. |
| [Vercel production](https://bandcamp-wishlist-list.vercel.app/) | Live and verified. Wishlist import, pagination, avatars, tags and prices all work against real Bandcamp data. Python runs as serverless functions; visitors need no local server. |

Vercel is the primary host. The Cloudflare deployment predates the profile photo,
floating scroll controls, preview player and challenge error handling. Local edits
do not automatically update any host; redeploy with `vercel deploy --prod`.

## Request flow

1. `public/index.html`, `public/style.css` and `public/app.js` implement the browser
   interface. On first visit the editable demo uses sample releases, not a fan account.
2. Bandcamp does not permit direct cross-origin browser reads. The browser calls
   same-origin `/api/` endpoints. `worker.js` uses Cloudflare HTMLRewriter;
   `server.py` parses the same public data for local Python and Vercel.
3. `GET /api/wishlist?name=andrewjervis` reads the fan page's embedded JSON.
   It returns the first releases, total, numeric fan ID, avatar image ID and next token.
   `GET /api/more?fan=...&token=...` fetches up to 100 more items per request.
   The browser follows tokens, detects repeated pages and deduplicates by release ID.
4. `GET /api/details?url=...` reads genre tags and the digital purchase price
   from a Bandcamp album or track page. The browser requests visible and queued
   releases first, with up to three requests in flight. Load all details fills
   in the remainder for filtering and price sorting. A missing price is not zero.
5. The browser loads artwork and profile photos from Bandcamp's image CDN.
   A username initial stands in for an unavailable photo. Frankfurter rates
   are cached for 24 hours. Estimates default to GBP, with separate totals
   for unsupported currencies. Buy opens Bandcamp; Wishcrate never checks out.
6. Preview uses Bandcamp's official embedded player iframe, built from the
   release type and numeric ID already present in wishlist data. It loads in a
   floating bar on demand, so no per-release requests are needed. Bandcamp may
   occasionally answer an embed with a browser challenge instead of audio.

## Browser state

All keys in `localStorage` start with `wishcrate:`. No server database, account
login or synchronisation exists. Each browser origin (scheme, host and port)
has independent storage. Moving hosts does not transfer a queue.

- `last`, `list:<username>` and `avatar:<username>` remember the last real
  username, cached releases and photo ID. Refresh reloads the list. Older caches
  fetch just the profile page once for the avatar.
- `detail:<release ID>` holds tags, original currency, price and minimum-price flag.
- `plan:<username>` holds queue order, skipped IDs and the hide-skipped setting.
  Neither skipping nor reordering changes Bandcamp.
- `appearance` stores theme, density, tag count, table width and Buy next placement
  and folding. `currency`, `rates` and `ratesTime` control price presentation.

## Deployment checks

See [README](README.md) for local and Cloudflare commands. Vercel uses
`vercel.json` to publish `public/` and the three Python endpoints in `api/`,
which each reuse the shared handler in `server.py`. `requirements.txt` lists
runtime dependencies. No Python service needs to run on the developer's
machine after deployment.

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
