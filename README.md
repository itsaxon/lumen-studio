# Lumen Studio — Showcase data

This branch only stores the GitHub Pages showcase data for Lumen Studio.

- `gallery/public/` — showcased works and their metadata. Media files are tracked with Git LFS.
- Source code and the local-only gallery live on `main`. Do not merge this branch into `main`.
- **Mandatory prompt-merging rule**: When publishing local works from `gallery/private/` into `gallery/public/`, always run `pnpm showcase:publish` (from `main`) so works with identical normalized prompts are merged into a single canonical `.json` entry with `variants[]` while preserving all variant media and thumbnail files on disk. Studio mode (`gallery/private/`) stays unmerged.
- The deploy workflow on `main` checks out this branch and copies `gallery/public/` into the build before running `pnpm build:pages` (which also enforces prompt deduplication in `buildPublicManifest()`).
- Keep `.github/workflows/deploy-pages.yml` in sync with `main` when the workflow changes.
