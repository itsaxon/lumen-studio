<div align="center">

# Lumen Studio

**Minimalist, Local-First AI Image & Video Creation Studio**

Powered by **OpenAI** · **Volcengine Ark (Seedream / Seedance)** · **Alibaba Bailian** · **Bailian TokenPlan**  
Zero-CORS local Vite proxy · Lossless disk archive & recovery · One-push **GitHub Pages Original-Quality Showcase**

[简体中文 README](./README.md)

</div>

---

## Highlights

- **Multi-Provider Studio**
  - **OpenAI**: `gpt-image-2.6-sunburst`, `gpt-image-2.6-flare` (text-to-image & multi-image JSON editing)
  - **Volcengine Ark (Pay-as-you-go)**: `Seedream 5.5 / 5.0 Pro / 5.0 Flash / 4.0` images, `Seedance 2.6 / 2.6 Flash / 2.5` T2V & first/last-frame/reference I2V
  - **Alibaba Bailian (Pay-as-you-go)**: `Qwen-Image 3.0 Pro`, `Wan 2.7 / 2.7 Pro`, `Z-Image Turbo`, plus `HappyWan` / `HappyWan Prime (4K HDR)` / `Wan 3.0 Video` / `HappyHorse 1.1` / `Wan 2.7 I2V`
  - **Alibaba Bailian TokenPlan**: Dedicated `sk-sp-` key with fixed Beijing endpoint (no WorkspaceId needed) for TokenPlan image & video models
- **Complete Creation Workflow**: Text-to-image, image-to-image/editing, text-to-video, image-to-video (first/last frame), one-click Remix & "Animate as First Frame", batch count (1–4×), and side-by-side multi-model comparison
- **Zero Key Leakage**: API keys stay exclusively in gitignored `.env.local` and are injected server-side by the Vite proxy — solving CORS cleanly while guaranteeing keys never enter browser bundles or GitHub Pages
- **Local Archive & Recovery**
  - **The local tool is separate from the online showcase**: new originals are downloaded server-side to gitignored `./gallery/private` alongside `.json` metadata (prompt, params, seed, elapsed time, references, usage, raw request/response) and WebP thumbnails / video cover frames. The Studio only reads the local library and never loads or shows the GitHub Pages showcase in `./gallery/public`; a fresh clone starts as an empty tool and generated works stay on this machine
  - On `main`, `./gallery/public` stays empty (only `.gitkeep`). Showcase data lives on the separate `showcase` branch at `gallery/public/` (tracked with Git LFS), so a normal clone of `main` never downloads it and no local Git LFS install is needed
  - To publish local works, ask the AI to "sync the showcase": it syncs and pushes them to the `showcase` branch, and Pages updates automatically
  - Async video tasks persist in `./gallery/.tasks.json` and automatically resume polling after page reloads or server restarts
  - Selective ZIP export
- **GitHub Pages Full-Fidelity Showcase**
  - Media files are tracked with **Git LFS** on the `showcase` branch; pushing either `main` or `showcase` triggers GitHub Actions to build `main` code with the `showcase` gallery, run `pnpm build:pages`, and deploy Pages
  - Masonry grid loads fast WebP thumbnails, while **Detail Lightbox renders 100% original full-resolution assets** both locally and on GitHub Pages
- **High-Craft Minimalist Motion**
  - Dark-first Linear/Vercel aesthetic with Light/Dark View Transitions, Chinese/English i18n, WebGL fluid noise shader placeholders & hero backdrop, shared-element gallery-to-lightbox transitions, 3D tilt hover cards, hover video autoplay, magnetic CTA buttons, Lenis smooth scrolling, and full `prefers-reduced-motion` support

---

## Quick Start

```bash
git clone https://github.com/<your-username>/lumen-studio.git
cd lumen-studio
pnpm install
cp .env.example .env.local
# Fill in the API keys you want in .env.local
pnpm dev
```

Open `http://localhost:5173`. Use **Settings** in the top-right bar to check provider status.

## Deploy to GitHub Pages

The repository uses two branches:

- `main`: tool source code; `gallery/public` is empty (only `.gitkeep`).
- `showcase`: only the exhibition's `gallery/public` (tracked with Git LFS) and the deploy workflow.

1. In GitHub **Settings → Pages**, set Source to **GitHub Actions**.
2. To update the showcase, ask the AI to "sync the showcase". It syncs local works into `gallery/public` on the `showcase` branch and pushes; the deployment is triggered automatically.
3. Pushing code to `main` also triggers the same deployment: GitHub Actions uses the latest `main` code + the latest `showcase` gallery, runs `pnpm build:pages`, and deploys the static showcase and `gallery/manifest.json` to GitHub Pages.
4. `.github/workflows/deploy-pages.yml` exists on both branches (push events use the workflow file from the pushed branch), so keep both copies in sync.

## Scripts

- `pnpm dev` — Run local studio with Vite proxy & disk middleware
- `pnpm build` — Typecheck & standard production build
- `pnpm build:pages` — Build read-only GitHub Pages showcase (`dist/gallery/manifest.json` + originals)
- `pnpm test` — Run Vitest test suite
- `pnpm lint` — Lint & format check with Biome
