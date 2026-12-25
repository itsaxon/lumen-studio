# Lumen Studio — Repository & Agent Operating Rules

These rules apply to **every** AI coding agent and human contributor working on this repository.

## 1. Branch Topology (`main` vs `showcase`)

- `main`: Application source code, tests, docs, and `.github/workflows/deploy-pages.yml`. Never commit `gallery/public/` media assets to `main` (keep `gallery/public/` empty except `.gitkeep`), and never merge `showcase` into `main`.
- `showcase`: Online GitHub Pages showcase data (`gallery/public/`), `.gitattributes` (Git LFS rules for all gallery media/thumbnails), and mirrored `.github/workflows/deploy-pages.yml`.
- Pushing to either `main` or `showcase` triggers GitHub Actions (`deploy-pages.yml`), which checks out `main` + `showcase` (with Git LFS), builds `pnpm build:pages`, and deploys to GitHub Pages.

## 2. Mandatory Rule: Merging Identical-Prompt Works for Online Showcase

- **Studio Mode (`gallery/private/`) — DO NOT MERGE**:
  - Local generations inside Studio must **never** be merged, even when multiple outputs share the exact same prompt. Each generation stays its own card and file under `gallery/private/`.
- **Online Showcase (`gallery/public/` on `showcase` branch) — ALWAYS MERGE IDENTICAL PROMPTS**:
  - Whenever you publish, promote, or push local images from `gallery/private/` into the online showcase (`gallery/public/` on the `showcase` branch), you **MUST** check for identical prompts (normalized via `\r\n` -> `\n` + `.trim()`), both **among the newly published images** and **against existing works already in `gallery/public/`**.
  - Works with the exact same normalized prompt must be **merged into a single gallery card** under one canonical `.json` file with a `variants: GalleryMediaVariant[]` array containing all outputs (keeping every variant's original media and `.thumb.webp` files on disk so `DetailModal` can switch between them via the side thumbnail rail). Remove only the redundant duplicate `.json` metadata files.
  - **Always use the canonical script** when promoting works to the `showcase` branch worktree:

    ```bash
    pnpm showcase:publish --private-dir <main-repo>/gallery/private --public-dir <showcase-worktree>/gallery/public
    ```

    (Pass `--ids id1,id2` to promote specific items, or `--dedupe-only` to merge existing duplicates in `gallery/public/`.)
  - As a build-time safeguard, `buildPublicManifest()` in `server/galleryStorage.ts` also runs `mergeShowcaseItemsByPrompt()` automatically during `pnpm build:pages`. Never remove this safeguard.
- **Git LFS on `showcase` branch**:
  - Ensure `git-lfs` is installed and enabled before committing media files to `showcase` so `.jpg`/`.png`/`.webp`/`.mp4` assets are stored as LFS pointers rather than raw Git blobs.

## 3. Verification Before Pushing

Before pushing changes on `main`, always verify:

```bash
pnpm lint && pnpm typecheck && pnpm test
```
