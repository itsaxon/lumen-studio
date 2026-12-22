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
  - **Extensible Model Registry**: Add or override model IDs and parameter schemas in `lumen.models.json` without editing source code
- **Complete Creation Workflow**: Text-to-image, image-to-image/editing, text-to-video, image-to-video (first/last frame), one-click Remix & "Animate as First Frame", batch count (1–4×), and side-by-side multi-model comparison
- **Zero Key Leakage**: API keys stay exclusively in gitignored `.env.local` and are injected server-side by the Vite proxy — solving CORS cleanly while guaranteeing keys never enter browser bundles or GitHub Pages
- **Local Archive & Recovery**
  - Originals are downloaded server-side to `./gallery/public` (or gitignored `./gallery/private`) alongside `.json` metadata (prompt, params, seed, elapsed time, references, usage, raw request/response) and WebP thumbnails / video cover frames
  - Async video tasks persist in `./gallery/.tasks.json` and automatically resume polling after page reloads or server restarts
  - Disk rescan to rebuild index, selective ZIP export, and ZIP import recovery
- **GitHub Pages Full-Fidelity Showcase**
  - Media files are tracked via **Git LFS** and checked out with `lfs: true` in GitHub Actions
  - Masonry grid loads fast WebP thumbnails, while **Detail Lightbox renders 100% original full-resolution assets** both locally and on GitHub Pages
- **High-Craft Minimalist Motion**
  - Dark-first Linear/Vercel aesthetic with Light/Dark View Transitions, Chinese/English i18n, WebGL fluid noise shader placeholders & hero backdrop, shared-element gallery-to-lightbox transitions, 3D tilt hover cards, hover video autoplay, magnetic CTA buttons, luminous composer border, Lenis smooth scrolling, and full `prefers-reduced-motion` support

---

## Quick Start

```bash
git clone https://github.com/<your-username>/lumen-studio.git
cd lumen-studio
git lfs install
pnpm install
cp .env.example .env.local
# Fill in the API keys you want in .env.local
pnpm dev
```

Open `http://localhost:5173`. Check **Config & Storage** in the top-right bar to verify provider status and disk usage.

## Deploy to GitHub Pages

1. Push the repository (including public creations under `./gallery/public`) to `main`.
2. In GitHub **Settings → Pages**, set Source to **GitHub Actions**.
3. `.github/workflows/deploy-pages.yml` automatically fetches Git LFS assets, runs `pnpm build:pages`, and deploys the read-only showcase.

## Scripts

- `pnpm dev` — Run local studio with Vite proxy & disk middleware
- `pnpm build` — Typecheck & standard production build
- `pnpm build:pages` — Build read-only GitHub Pages showcase (`dist/gallery/manifest.json` + originals)
- `pnpm test` — Run Vitest test suite
- `pnpm lint` — Lint & format check with Biome
