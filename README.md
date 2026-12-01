# Tenderism

One page for borabora studios to see open UK tender notices. The National Gallery, the BFI motion brief and the Science Museum notices stay at the top. Everything else is the soonest deadline first.

The page is `index.html`. Notice data is `notices.json`, refreshed from Find a Tender and Contracts Finder by GitHub Actions. Notes, pursuing and pass marks stay in the browser and are not committed.

## Publish

GitHub Pages can serve the notice list. It cannot keep the questionnaire private. A password in the page would be visible to anyone, because the repository is public and Pages has no server. Leave Pages off if the draft should not be readable.

Railway hosts the whole site. `node server.mjs` serves the desk and the questionnaire. Set `TENDER_PASSWORD` in the Railway variables and mount a volume at `data/` so answers and attachments survive a redeploy. With the password set, every page redirects to `/login` until it is entered. `railway.toml` is the start command. Do not commit the `data/` directory, and do not put the password in the repository.

The GitHub repository itself stays readable for as long as it is public. Making it private is a setting on GitHub. The password on Railway does not hide the files in the repository.

## Refresh locally

```bash
node scripts/refresh.mjs
```

`FTS_DAYS` and `FTS_PAGES` widen the Find a Tender window. `CF_DAYS` and `CF_PAGES` do the same for Contracts Finder.

## National Gallery questionnaire

`ng.html` is the working draft for the Event Services questionnaire, due Friday 4 December 2026 at noon UK. The Gallery’s full proposal is a later stage, issued on 11 January 2027 only if the questionnaire is passed. The page does not submit anything to Delta.

Finished answers stay in `data/` on the server. They are not committed.
