# google_sheet_gen_2

Git commit logger that sends data to Google Sheets — a TypeScript/Bun migration of the Python `google_sheet_gen` project.

It fetches commits from the current month across multiple repositories and posts them to a Google Sheet via a web app, replacing the sheet contents each run.

## Install

```bash
bun install
```

## Configure

Copy `config.json` and set your Google Sheets web app URL and repository paths:

```json
{
  "google_sheet_url": "https://script.google.com/macros/s/.../exec",
  "repositories": ["/path/to/repo1", "/path/to/repo2"],
  "settings": {
    "max_commits_per_run": null,
    "timeout": 60,
    "retries": 2,
    "timezone": "Asia/Kolkata"
  }
}
```

## Run

```bash
bun run index.ts
```

## Typecheck

```bash
bun run typecheck
```

## Structure

- `index.ts` — main entry point
- `src/config.ts` — `ConfigLoader` (loads/validates `config.json`)
- `src/git.ts` — `GitCommitFetcher` (runs `git log` per repo)
- `src/sheets.ts` — `SheetSender` (posts to Google Sheets with retries)
- `src/utils.ts` — shared utilities (date/message/project-name formatting)
