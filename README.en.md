<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/logo-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="./public/logo-light.png" />
  <img src="./public/logo-dark.png" alt="Lumen Studio" width="72" height="72" />
</picture>

# Lumen Studio

**Minimalist, Zero-Backend, Local-First AI Image & Video Studio (BYOK)**

Bring Your Own API Keys directly from your machine to **OpenAI** · **Volcengine Ark** · **Alibaba Bailian** · **Bailian TokenPlan** · **ModelGo**  
**No cloud backend or accounts** · Keys stay in your local `.env.local` · Zero subscriptions & zero telemetry · Lossless local disk archive

<p>
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-47C86D?style=flat-square&labelColor=18181B" alt="MIT License" />
  </a>
  <a href="https://github.com/itsaxon/lumen-studio/stargazers">
    <img src="https://img.shields.io/github/stars/itsaxon/lumen-studio?style=flat-square&logo=github&color=47C86D&labelColor=18181B" alt="GitHub Stars" />
  </a>
  <a href="https://github.com/itsaxon/lumen-studio/network/members">
    <img src="https://img.shields.io/github/forks/itsaxon/lumen-studio?style=flat-square&logo=git&color=38BDF8&labelColor=18181B" alt="GitHub Forks" />
  </a>
  <a href="https://github.com/itsaxon/lumen-studio/issues">
    <img src="https://img.shields.io/github/issues/itsaxon/lumen-studio?style=flat-square&logo=github&color=F59E0B&labelColor=18181B" alt="GitHub Issues" />
  </a>
  <a href="https://github.com/itsaxon/lumen-studio/commits/main">
    <img src="https://img.shields.io/github/last-commit/itsaxon/lumen-studio?style=flat-square&logo=github&color=A78BFA&labelColor=18181B" alt="Last Commit" />
  </a>
  <a href="https://github.com/itsaxon/lumen-studio/pulls">
    <img src="https://img.shields.io/badge/PRs-welcome-47C86D?style=flat-square&labelColor=18181B" alt="PRs Welcome" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white&labelColor=18181B" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white&labelColor=18181B" alt="TypeScript Strict" />
  <img src="https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white&labelColor=18181B" alt="Vite 7" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white&labelColor=18181B" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white&labelColor=18181B" alt="Node.js 20+" />
  <img src="https://img.shields.io/badge/Local--First-BYOK-47C86D?style=flat-square&labelColor=18181B" alt="Local-First BYOK" />
  <img src="https://img.shields.io/badge/Models-32_Built--in-DADADB?style=flat-square&labelColor=18181B" alt="32 Built-in Models" />
</p>

<p>
  <a href="./README.md">
    <img src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-27272A?style=for-the-badge&logo=readme&logoColor=white" alt="简体中文" />
  </a>
  &nbsp;
  <a href="./README.en.md">
    <img src="https://img.shields.io/badge/English-47C86D?style=for-the-badge&logo=readme&logoColor=white" alt="English README" />
  </a>
</p>

<p>
  <a href="#interface-preview">Preview</a> ·
  <a href="#security--privacy-zero-cloud-backend">Security &amp; Privacy</a> ·
  <a href="#highlights">Highlights</a> ·
  <a href="#why-lumen-studio">Comparison</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#faq">FAQ</a>
</p>

</div>

<p align="center">
  <img src="./docs/screenshots/studio-workspace-dark.png" alt="Lumen Studio Main Workspace (Dark Theme)" width="100%" />
</p>

<p align="center">
  <img src="./docs/screenshots/studio-workspace-light.png" alt="Lumen Studio Main Workspace (Light Theme)" width="100%" />
</p>

---

## Interface Preview

### Multi-Provider Model Picker & Interactive Dot-Matrix Canvas

A fresh local workspace greets you with the interactive `LUMEN` halftone dot-matrix canvas. The floating composer groups available models automatically by configured provider and supports Text-to-Image, Image-to-Image, Text-to-Video, and Image-to-Video with schema-driven parameters, 1–4× batch generation, and multi-model side-by-side comparison.

<p align="center">
  <img src="./docs/screenshots/studio-composer.png" alt="Multi-Provider Model Picker and Halftone Dot-Matrix Canvas" width="100%" />
</p>

### In-App BYOK API Key Configuration

Open **Settings** in the top-right bar to enter, update, or clear provider API keys directly in the UI (including Alibaba Bailian `WorkspaceId` and `Region`). Changes write incrementally to your gitignored local `.env.local` file and take effect **immediately with no restart**.

<p align="center">
  <img src="./docs/screenshots/studio-settings.png" alt="Studio Settings Modal for Managing Provider API Keys" width="100%" />
</p>

### 100% Original-Quality Darkroom Lightbox & One-Click Remix

The masonry gallery loads lightweight WebP thumbnails, while clicking any work opens the **Detail Lightbox** rendering the **100% lossless original file** — complete with fullscreen view, 100% / fit zoom toggle, keyboard arrow navigation, one-click **Remix** (restores prompt, model, params & references), **Animate as First Frame**, favorite, download, and confirmed permanent deletion.

<p align="center">
  <img src="./docs/screenshots/studio-lightbox.png" alt="100% Original-Quality Detail Lightbox and Inspector Panel" width="100%" />
</p>

---

## Security & Privacy (Zero Cloud Backend)

> [!IMPORTANT]
> **Lumen Studio has no cloud backend server, no user accounts, and no analytics or telemetry.**  
> Everything runs strictly on your own machine — your API keys, prompts, reference images, and generated works **never** pass through any server operated by the author or any third party.

### Direct Request Flow

```text
Your Browser (http://127.0.0.1:5173)
  │  Never stores plaintext keys; UI receives masked status only (e.g. sk-p••••9a2f)
  ▼
Local Vite Process on Your Machine (reads your local .env.local)
  │  Injects Authorization headers locally to avoid browser CORS and writes originals to ./gallery/
  ▼
Direct to Official or Custom Provider APIs (OpenAI / Volcengine Ark / Alibaba Bailian / ModelGo)
```

### Five Layers of Key & Local Security

- **Zero Cloud Backend & Zero Telemetry**: There is no remote server, sign-up wall, cloud sync, or tracking. Stop the local terminal and nothing runs anywhere.
- **Keys Stay in Local `.env.local` — Never Exposed to Browser**: Whether edited via **Settings** or manually, keys live exclusively in your gitignored `.env.local` file. Plaintext keys are never written to `localStorage`, cookies, browser bundles, or client logs.
- **Loopback-Only by Default**: Binds exclusively to `127.0.0.1` so other devices on your network cannot reach it (opt-in LAN binding requires explicitly setting `LUMEN_HOST=true`).
- **Defense-in-Depth Local Guards**: `/api/*` enforces local `Host` checks (blocking DNS rebinding), same-origin checks on writes/proxy calls (blocking CSRF), strict per-provider method & path allowlists (preventing open-relay abuse), and SSRF + 300 MB size-cap validation on downloaded outputs.
- **100% Open-Source & Auditable**: All proxy, credential, and guard code lives in [`server/envConfig.ts`](./server/envConfig.ts), [`server/lumenPlugin.ts`](./server/lumenPlugin.ts), and [`server/security.ts`](./server/security.ts) — small, readable, and easy to audit line by line.

---

## Highlights

### 1. Unified Multi-Provider Studio (5 Providers · 32 Built-in Models)

Requests go straight from your machine to official (or custom) provider endpoints with no SaaS middleman. The model picker automatically hides unconfigured providers so you only see ready-to-use models:

| Provider                            | Image Models                                                                                                                                                                                                    | Video Models                                                                                                     | Notes                                                                                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **OpenAI**                          | `GPT Image 2.6 Sunburst`, `GPT Image 2.6 Flare`                                                                                                                                                                 | —                                                                                                                | Text-to-image & multi-image editing (up to 16 references) with quality (`low`–`max`), complexity, `9:16` 1K/2K/4K, custom `W×H` & formats |
| **Volcengine Ark (Pay-as-you-go)**  | `Seedream 5.5`, `Seedream 5.0 Pro`, `Seedream 5.0 Flash`, `Seedream 4.0 (4K)`                                                                                                                                   | `Seedance 2.6` (up to 4K 10-bit · 30s), `Seedance 2.6 Flash`, `Seedance 2.5` (480p draft preview)                | Multi-ref & native RGBA for images; T2V, first/last-frame, multi-ref & synced audio for video                                             |
| **Alibaba Bailian (Pay-as-you-go)** | **Kling (async)**: `Kling v4` (2K/4K/8K · single & series), `Kling v3 Omni` (1K/2K/4K · storyboard series), `Kling v3`;<br>**Qwen / Wan**: `Qwen-Image 3.0 Pro`, `Wan 2.7 Pro (4K)`, `Wan 2.7`, `Z-Image Turbo` | `HappyWan`, `HappyWan Prime (4K 10-bit HDR)`, `Wan 3.0 Video (30fps)`, `HappyHorse 1.1 T2V / I2V`, `Wan 2.7 I2V` | **Kling** image models and **HappyWan / HappyWan Prime** require `DASHSCOPE_WORKSPACE_ID` for a dedicated workspace endpoint              |
| **Alibaba Bailian TokenPlan**       | `Qwen-Image 3.0 Pro`, `Wan 2.7 Pro (4K)`, `Wan 2.7`, `Qwen-Image 2.0 Pro (Team)`                                                                                                                                | `HappyWan`, `Wan 3.0 Video`, `HappyHorse 1.1 T2V / I2V / R2V` (1–9 reference images)                             | Dedicated `sk-sp-` key on the fixed Beijing endpoint — no `WorkspaceId` required                                                          |
| **ModelGo**                         | `Seedream 5.0 Pro` (`doubao-seedream-5.0-pro`)                                                                                                                                                                  | —                                                                                                                | OpenAI-compatible `/v1/images/generations` for T2I & multi-ref editing (up to 14 images), transparent RGBA & prompt optimization          |

### 2. Effortless BYOK Configuration

- **In-App Key Manager, Live Reload**: Enter, update, or clear credentials for any provider directly in top-right **Settings** (including Alibaba Bailian `WorkspaceId` and `Region`). Changes write safely and incrementally to `.env.local` and take effect **immediately with no restart**
- **Custom Base URL Overrides**: Every provider supports an optional `*_BASE_URL` override in `.env.local` for private gateways or enterprise endpoints

### 3. Complete Local Creation Workflow

- **Floating Prompt Composer**: Four generation modes (Text-to-Image, Image-to-Image, Text-to-Video, Image-to-Video with first/last frame & reference images; switching modes clears leftover references automatically), negative prompts, batch count (1–4×), up to 4-model parallel comparison, and `⌘ / Ctrl + Enter` quick submit
- **Lossless Local Disk Archive**: Originals are downloaded directly by your local process into `./gallery/private/<YYYY-MM>/` alongside `.json` metadata (prompt, negative prompt, model, params, seed, elapsed time, dimensions, file size, reference paths, usage) and `sharp`-generated WebP thumbnails / browser-captured video poster frames; uploaded references are deduplicated in `./gallery/refs/`
- **Recoverable Async Task Queue**: Async videos and async Kling images persist atomically in `./gallery/.tasks.json` (serialized queue + temp-file rename + corrupt backup), with 2-way concurrency, exponential backoff on transient poll errors, and a 45-minute hard poll deadline; reloading or restarting resumes polling and idempotently skips already-saved outputs via `resultIds`; click any generating card to open the **Tasks Drawer**
- **Fast Gallery Browsing**: Top bar provides **All / Images / Videos / Favorites** views, instant search (inline on desktop, menu-triggered on mobile), and **S / M / L grid density switching** (defaults to `M`, left-to-right row-ordered chronology), plus **long-press drag-and-drop reordering** (live renumbering persisted in `./gallery/.order.json`) and an **icon-free bottom-right drag-to-delete wastebasket**

### 4. Minimalist Dark-Glass Aesthetic & Fluid Motion

- Dark-first design (`#080808` canvas, translucent dark glass, `#47C86D` emerald accent) with Light/Dark theme switching (View Transitions API crossfade + pre-paint anti-flash script). The UI is currently Simplified Chinese (`zh-CN`).
- Interactive Canvas halftone `DotMatrixWordmark` (first-run empty canvas & empty filter states with print-in animation and pointer repulsion), full-screen dot-grid gallery backdrop, WebGL2 OKLab `Grainient` emerald breathing generating cards with live elapsed timer, 3D tilt hover cards, muted hover video preview on fine pointers, magnetic CTA button, and scroll-condensing floating top bar
- Desktop smooth scrolling via Lenis (auto-paused when modals open), native momentum scrolling + `visualViewport` virtual-keyboard awareness on touch devices, and full `prefers-reduced-motion` support

---

## Why Lumen Studio

| Dimension       | Lumen Studio (Local BYOK)                                                  | Official Provider Playgrounds   | Commercial AI Aggregator SaaS        |
| --------------- | -------------------------------------------------------------------------- | ------------------------------- | ------------------------------------ |
| **Pricing**     | Free & open-source (MIT); pay providers directly at native rates           | Pay per provider                | Monthly subscription + API markup    |
| **Multi-Model** | 32 models across 5 providers in one UI + 4-model side-by-side comparison   | Single vendor per tab           | Limited to aggregator catalog        |
| **Key Privacy** | Zero cloud backend; keys stay in local `.env.local` direct to providers    | Separate web logins             | Keys & prompts pass third-party SaaS |
| **Archiving**   | Lossless originals + full prompt/param `.json` saved permanently on disk   | Signed URLs often expire in 24h | Cloud storage quotas & retention     |
| **Workflow UX** | One-click Remix, image-to-video first frame, drag reorder & drag-to-delete | Basic prompt history            | Cluttered UI or paywalled features   |

---

## Quick Start

### 1. Clone & Install

> Requires [Node.js 20+](https://nodejs.org/) and [pnpm](https://pnpm.io/).

```bash
git clone https://github.com/itsaxon/lumen-studio.git
cd lumen-studio
pnpm install
```

### 2. Start the Local Studio

```bash
pnpm dev
```

Open `http://localhost:5173` in your browser (bound to `127.0.0.1` by default; set `LUMEN_HOST=true` to expose on your LAN).

### 3. Add Your Own API Keys (Choose Either Option)

- **Option A (Recommended): Configure in Studio Settings**  
  Click the **Settings** icon in the top-right bar to enter your API keys (plus `WorkspaceId` and `Region` for Alibaba Bailian Kling / HappyWan). Clicking **Save** writes directly to `.env.local` and takes effect immediately.

- **Option B: Edit `.env.local` Manually**  
  Copy the template to `.env.local` (gitignored):

```bash
cp .env.example .env.local
```

Fill in the providers you have (each provider also supports an optional `*_BASE_URL` override):

```dotenv
# 1. OpenAI (gpt-image-2.6-sunburst / gpt-image-2.6-flare)
OPENAI_API_KEY=sk-...
# OPENAI_BASE_URL=https://api.openai.com/v1

# 2. Volcengine Ark (Seedream 5.5/5.0/4.0 & Seedance 2.6/2.5)
ARK_API_KEY=...
# ARK_BASE_URL=https://ark.cn-beijing.volces.com/api/v3

# 3. Alibaba Bailian Pay-as-you-go (Kling / Qwen / Wan / HappyWan / HappyHorse)
DASHSCOPE_API_KEY=sk-...
# Required for Kling image models and HappyWan / HappyWan Prime (accepts ws-xxxx or full host)
DASHSCOPE_WORKSPACE_ID=ws-...
DASHSCOPE_REGION=cn-beijing
# DASHSCOPE_BASE_URL=

# 4. Alibaba Bailian TokenPlan (Dedicated sk-sp- key, Beijing endpoint, no WorkspaceId needed)
DASHSCOPE_TOKENPLAN_API_KEY=sk-sp-...
# DASHSCOPE_TOKENPLAN_BASE_URL=https://token-plan.cn-beijing.maas.aliyuncs.com

# 5. ModelGo (Seedream 5.0 Pro image generation & multi-ref editing)
MODELGO_API_KEY=...
# MODELGO_BASE_URL=https://api.modelgo.ai/v1
```

---

## Tech Stack & Project Structure

| Layer                    | Stack                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend & UI**        | ![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white&labelColor=18181B) ![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white&labelColor=18181B) ![Vite 7](https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white&labelColor=18181B) ![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white&labelColor=18181B) ![Radix UI](https://img.shields.io/badge/Radix_UI-Primitives-27272A?style=flat-square&logo=radixui&logoColor=white&labelColor=18181B) ![Lucide](https://img.shields.io/badge/Lucide-Icons-F56565?style=flat-square&logo=lucide&logoColor=white&labelColor=18181B) |
| **State & Motion**       | ![TanStack Query](https://img.shields.io/badge/TanStack_Query-v5-FF4154?style=flat-square&logo=reactquery&logoColor=white&labelColor=18181B) ![Zustand](https://img.shields.io/badge/Zustand-v5-453F39?style=flat-square&labelColor=18181B) ![Motion](https://img.shields.io/badge/Motion-v12-FFF312?style=flat-square&logo=framer&logoColor=white&labelColor=18181B) ![Lenis](https://img.shields.io/badge/Lenis-Smooth_Scroll-27272A?style=flat-square&labelColor=18181B) ![Sonner](https://img.shields.io/badge/Sonner-Toasts-27272A?style=flat-square&labelColor=18181B)                                                                                                                                                                                                                         |
| **Local Server & Media** | ![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white&labelColor=18181B) ![sharp](https://img.shields.io/badge/sharp-WebP_Thumbnails-99CC00?style=flat-square&logo=sharp&logoColor=white&labelColor=18181B)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Tooling & Quality**    | ![pnpm](https://img.shields.io/badge/pnpm-Package_Manager-F69220?style=flat-square&logo=pnpm&logoColor=white&labelColor=18181B) ![Biome](https://img.shields.io/badge/Biome-Lint_%26_Format-60A5FA?style=flat-square&logo=biome&logoColor=white&labelColor=18181B) ![Vitest](https://img.shields.io/badge/Vitest-v4-6E9F18?style=flat-square&logo=vitest&logoColor=white&labelColor=18181B)                                                                                                                                                                                                                                                                                                                                                                                                          |

```text
lumen-studio/
├── server/                     # Local Vite server middleware
│   ├── lumenPlugin.ts          # Allowlisted provider proxy, local media streaming, gallery/task/config APIs
│   ├── envConfig.ts            # .env.local loading, masked provider status & incremental writes
│   ├── galleryStorage.ts       # Disk persistence, sharp WebP thumbnails & reference image storage
│   ├── taskStore.ts            # Serialized atomic persistence for ./gallery/.tasks.json
│   └── security.ts             # Local host/same-origin checks, path containment, SSRF & capped downloads
├── src/
│   ├── config/                 # 32 built-in model definitions (models.ts) & schema validator
│   ├── services/               # Client APIs, multi-provider request/poll adapter & recoverable task runner
│   ├── store/                  # Zustand stores (studio preferences/filters & lightweight task state)
│   ├── components/
│   │   ├── layout/             # Scroll-condensing responsive TopBar
│   │   ├── composer/           # Floating PromptComposer dock
│   │   ├── gallery/            # Masonry GalleryGrid, 3D Tilt GalleryCard & lossless DetailModal
│   │   ├── motion/             # DotMatrixWordmark, Grainient, TiltCard, MagneticButton, SmoothScrollProvider
│   │   ├── settings/           # In-app API key configuration SettingsModal
│   │   └── tasks/              # Recoverable queue TasksDrawer
│   └── test/                   # Vitest unit & integration test suite (28 test files)
└── gallery/                    # Local data directory (gitignored)
    ├── private/                # Generated originals, WebP thumbnails & companion .json metadata
    ├── refs/                   # Uploaded reference image archive
    ├── .order.json             # Persisted drag-and-drop gallery order
    └── .tasks.json             # Persistent async task queue
```

---

## Scripts

| Command                   | Description                                                                |
| ------------------------- | -------------------------------------------------------------------------- |
| `pnpm dev` / `pnpm start` | Start local Studio with secure proxy, disk storage & task queue middleware |
| `pnpm build`              | TypeScript check + production build                                        |
| `pnpm preview`            | Preview the production build locally                                       |
| `pnpm test`               | Run the full Vitest unit & integration test suite                          |
| `pnpm test:watch`         | Run Vitest in watch mode                                                   |
| `pnpm lint`               | Check lint & formatting with Biome                                         |
| `pnpm lint:fix`           | Auto-fix lint & formatting issues with Biome                               |
| `pnpm format`             | Format files with Biome                                                    |
| `pnpm typecheck`          | Full strict TypeScript check (`tsconfig.app.json` + `tsconfig.node.json`)  |

---

## FAQ

**Q: If there is no cloud backend, why is there a `server/` folder and `pnpm dev`?**  
A: `server/` is **not** a remote backend — it is a tiny local Vite middleware running strictly on your own computer (`127.0.0.1`). It does only two things locally: (1) reads `.env.local` and attaches your `Authorization` header when forwarding directly to official provider APIs (solving browser CORS while keeping plaintext keys out of browser DevTools/storage), and (2) writes lossless originals, thumbnails, and task records to your local `./gallery/` folder. Zero remote servers are involved.

**Q: Is Lumen Studio free? What do I need to run it?**  
A: Lumen Studio is 100% free and open-source under the [MIT License](./LICENSE). You only need Node.js 20+, pnpm, and your own API key from any supported provider (OpenAI, Volcengine Ark, Alibaba Bailian, Bailian TokenPlan, or ModelGo).

**Q: Can my API keys ever leak to the browser, a third party, or Git?**  
A: No. Keys are stored only in your local gitignored `.env.local` file — never in browser `localStorage`, cookies, or frontend bundles. The browser receives masked labels only (e.g. `sk-p••••9a2f`), and there is no remote backend operated by the author.

**Q: Can I use custom API endpoints (`*_BASE_URL`)?**  
A: Yes. Every provider supports an optional `*_BASE_URL` override in `.env.local`.

**Q: Where are generated images and videos stored?**  
A: Every lossless original, WebP thumbnail, and companion metadata `.json` file is written to `./gallery/private/<YYYY-MM>/`. Back up or copy `./gallery/` to move your full library and prompt history between machines.

---

## Commit Convention & License

- This project follows [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`).
- Licensed under the [MIT License](./LICENSE).
