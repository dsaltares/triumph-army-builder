# 0045 — Serve the root as a page to anyone without a session, and My Armies to anyone with one

- **Status:** Accepted
- **Date:** 2026-12-14
- **Related:** ADR [0026](0026-the-front-door-is-my-armies.md), ADR
  [0027](0027-a-locale-is-a-user-setting-not-a-url.md), ADR [0013](0013-anonymous-armies-in-sqlite.md)

## Context

A search for *Triumph Army Builder* does not find the app, and `site:triumph.saltares.dev` finds
nothing at all: Google has not indexed it. ADR 0026 accepted that the root has no indexable
content of its own, and that turned out to cost more than it said:

- `/` was a 307 to `/my-armies`, a personal page titled *My Armies*. Its pitch is the empty state,
  which `MyArmies` renders in the browser once it knows there are no lists, so the HTML a crawler
  reads holds the chrome, the footer and nothing that says what the app is.
- There was no sitemap and no `robots.txt` of our own. Cloudflare serves its managed content
  signals at `/robots.txt`, which name no sitemap, so nothing pointed a crawler at the 656 army
  pages, the categories or the reference.
- No page named a canonical URL, and `/armies` answers on every filter in its query.

ADR 0026 rejected a redirect on the session because it could not be a static `next.config.ts`
rule and would make `/` uncacheable. ADR 0027 has since made every page `private, no-cache`, so
the second half no longer costs anything.

## Decision

`/` is a page. A request with a session, anonymous or not, is redirected to `/my-armies` before
anything renders, so a returning player lands where ADR 0026 put them. Anyone else — a crawler
included — gets an `h1` of *Triumph! Army Builder*, the same pitch the My Armies empty state
carries, rendered on the server, and `WebApplication` structured data. Its title is the site name
alone.

Around it:

- `app/sitemap.ts` lists `indexedRoutes` from `lib/seo.ts`, every category and every army, read
  from the current reference data at request time.
- `app/robots.ts` allows everything but `/api/` and names the sitemap. Cloudflare's managed
  `robots.txt` prepends its signals to ours rather than replacing it.
- Every indexed page names its own path as canonical through `canonical()`. Every personal or
  transient page — My Armies, the collection, the builders, account and auth pages — is `noindex`
  through `unlisted`, as the share, saved-view, preview and admin pages already were.

## Alternatives considered

- **Keep the redirect and let `/armies` be found.** Less change, but the page a search for the
  app's name would land on is a 656-row index with no word about what the app is.
- **Server-render the empty state on `/my-armies` instead.** The pitch would be in the HTML, but
  under a page titled *My Armies*, which is not what anyone searches for.
- **A marketing page at `/` for everyone.** ADR 0026's reason still holds: a returning player
  should not click past it.

## Consequences

- The root reads the session on every request, one database read for a cookie-bearing request
  and none without one.
- The wordmark goes to `/`, which still lands a player with a session on My Armies, and a visitor
  without one on the pitch. The manifest's `start_url` stays `/my-armies`.
- `trackedRoutes` gains `/`.
- The pitch lives in `SavedArmiesEmpty` and now serves two pages, so a change to it is a change
  to what the app says to a search engine.
- Spanish is still not separately indexable (ADR 0027); the sitemap lists one URL per page.
- Getting indexed still needs the domain verified in Google Search Console and the sitemap
  submitted there. That is not in the repo.

## Revisit trigger

The root is indexed but a search for the app's name still lands somewhere else, or the pitch on
`/` needs to say something the My Armies empty state should not.
