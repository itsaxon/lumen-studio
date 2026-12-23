# Lumen Studio — Showcase data

This branch only stores the GitHub Pages showcase data for Lumen Studio.

- `gallery/public/` — showcased works and their metadata. Media files are tracked with Git LFS.
- Source code and the local-only gallery live on `main`. Do not merge this branch into `main`.
- The deploy workflow on `main` checks out this branch and copies `gallery/public/` into the build before running `pnpm build:pages`.
- Keep `.github/workflows/deploy-pages.yml` in sync with `main` when the workflow changes.
