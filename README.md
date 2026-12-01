# Tenderism

One page for borabora studios to see open UK tender notices. The National Gallery, the BFI motion brief and the Science Museum notices stay at the top. Everything else is the soonest deadline first.

The page is `index.html`. Notice data is `notices.json`, refreshed from Find a Tender and Contracts Finder by GitHub Actions. Notes, pursuing and pass marks stay in the browser and are not committed.

## Publish

In the repository, open Settings, then Pages. Set the source to Deploy from a branch, branch `main`, folder `/ (root)`. The address is `https://sjcvisuals.github.io/tenderism/`.

This session can push the page, and it cannot switch Pages on. That switch is in the repository settings.

## Refresh locally

```bash
node scripts/refresh.mjs
```

`FTS_DAYS` and `FTS_PAGES` widen the Find a Tender window. `CF_DAYS` and `CF_PAGES` do the same for Contracts Finder.

## National Gallery questionnaire

`ng.html` is the working draft for the Event Services questionnaire, due Friday 4 December 2026 at noon UK. The Gallery’s full proposal is a later stage, issued on 11 January 2027 only if the questionnaire is passed. The page does not submit anything to Delta.

On GitHub Pages the draft stays in the browser. Pages cannot store a shared copy or an insurance certificate, and the repository is public, so finished answers must not be committed.

Railway is the right host for the shared room. From this directory, `node server.mjs` serves the desk and the questionnaire. On Railway, set `TENDER_PASSWORD` and mount a volume at `data/` so answers and attachments survive a redeploy. `railway.toml` is the start command. Do not commit the `data/` directory.
