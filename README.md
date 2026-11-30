# Tenderism

One page for borabora studios to see open UK tender notices. The National Gallery, the BFI motion brief and the Science Museum notices stay at the top. Everything else is the soonest deadline first.

The page is `index.html`. Notice data is `notices.json`, refreshed from Find a Tender and Contracts Finder by GitHub Actions. Notes, pursuing and pass marks stay in the browser and are not committed.

## Publish

GitHub Actions publishes the page on every push to `main`. The address is `https://sjcvisuals.github.io/tenderism/`.

## Refresh locally

```bash
node scripts/refresh.mjs
```

`FTS_DAYS` and `FTS_PAGES` widen the Find a Tender window. `CF_DAYS` and `CF_PAGES` do the same for Contracts Finder.
