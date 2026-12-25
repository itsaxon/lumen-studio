<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/logo-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="./public/logo-light.png" />
  <img src="./public/logo-dark.png" alt="Lumen Studio" width="72" height="72" />
</picture>

# Lumen Studio

**A Free Multi-Model AI Image Prompt Library & Local-First Image/Video Creation Studio (BYOK)**

Browse curated outputs and full prompts for **Seedream 5.0 Pro** · **GPT Image 2.6** · **Kling v3 / v4** · **Qwen Image 2.1** free online — or run the local studio on your own machine with your API keys for **OpenAI** · **Volcengine Ark** · **Alibaba Bailian** · **Bailian TokenPlan** · **ModelGo**

<p>
  <a href="https://itsaxon.github.io/lumen-studio/">
    <img src="https://img.shields.io/badge/Prompt_Library-Browse_Free-47C86D?style=for-the-badge&logo=googlechrome&logoColor=white&labelColor=18181B" alt="Free Online Prompt Library" />
  </a>
  &nbsp;
  <a href="./README.md">
    <img src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-27272A?style=for-the-badge&logo=readme&logoColor=white" alt="简体中文" />
  </a>
  &nbsp;
  <a href="./README.en.md">
    <img src="https://img.shields.io/badge/English-47C86D?style=for-the-badge&logo=readme&logoColor=white" alt="English README" />
  </a>
</p>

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
  <a href="#free-online-prompt-library">Prompt Library</a> ·
  <a href="#local-studio">Local Studio</a> ·
  <a href="#supported-providers--models">Supported Models</a> ·
  <a href="#privacy--local-architecture">Privacy &amp; Architecture</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#tech-stack--project-structure">Tech Stack</a> ·
  <a href="#faq">FAQ</a>
</p>

</div>

---

## Free Online Prompt Library

> **Live Gallery: [https://itsaxon.github.io/lumen-studio/](https://itsaxon.github.io/lumen-studio/)**

At the center of Lumen Studio is an open, continuously updated **free AI image prompt library**, pairing full-resolution generated images with their exact prompts across multiple models — no account or login required.

- **Multi-Model Outputs & Complete Prompts**: Covers tested outputs from `Seedream 5.0 Pro`, `GPT Image 2.6` (including `Sunburst`), `Kling v3 / v4`, `Qwen Image 2.1`, and more, with model filters at the top of the gallery.
- **Original-Quality Preview & Download**: Browse fast WebP thumbnails in the grid and click any work to view the full-resolution original with 100% zoom, fullscreen mode, keyboard navigation, prompt copying, and direct file download.
- **Same-Prompt Variant Grouping**: When multiple outputs share the same prompt, they are grouped under a single work card with a side thumbnail rail inside the detail view to switch between variants and inspect each image's dimensions and file size.

If you only want to browse prompts and compare real model outputs, visit the online gallery directly — no installation is needed.

<p align="center">
  <img src="./docs/screenshots/showcase-hero.png" alt="Lumen Studio Online Prompt Library Hero & Model Filters" width="100%" />
</p>

<p align="center">
  <img src="./docs/screenshots/showcase-gallery.png" alt="Lumen Studio Online Prompt Library Gallery" width="100%" />
</p>

---

## Local Studio

Alongside the online prompt library, this repository includes a local creation studio for testing prompts and generating images or videos directly on your own machine with your API keys.

<p align="center">
  <img src="./docs/screenshots/studio-workspace-dark.png" alt="Lumen Studio Local Workspace (Dark Theme)" width="100%" />
</p>

<p align="center">
  <img src="./docs/screenshots/studio-workspace-light.png" alt="Lumen Studio Local Workspace (Light Theme)" width="100%" />
</p>

### Key Capabilities

- **Unified Multi-Provider Composer**: Switch between Text-to-Image, Image-to-Image, Text-to-Video, and Image-to-Video (first/last frames and multiple references), with schema-driven parameters, negative prompts, 1–4× batch generation, up to 4-model parallel comparison, and `⌘ / Ctrl + Enter` submission. Only configured providers appear in the model selector.
- **In-App Key Management**: Open Settings in the top-right bar to enter, update, or clear provider API keys (including Bailian Workspace ID, masked by default with blank-to-keep behavior). Saves write incrementally to `.env.local` and take effect immediately without page reloads or server restarts.
- **Lossless Local Archiving & Recoverable Queue**: Generated originals, WebP thumbnails, and full parameter `.json` metadata are written to `./gallery/private/<YYYY-MM>/`, with reference uploads stored in `./gallery/refs/`. Async video and Kling image jobs persist to `./gallery/.tasks.json` and automatically resume polling after refreshes or restarts.
- **Gallery Organization**: Filter by All / Images / Videos / Favorites, search instantly, switch between S / M / L grid densities, long-press to drag-and-drop reorder (saved to `./gallery/.order.json`), drag to the bottom-right wastebasket to delete, and toggle Dark / Light themes.

<p align="center">
  <img src="./docs/screenshots/studio-composer.png" alt="Multi-Provider Model Picker and Dot-Matrix Canvas" width="100%" />
</p>

---

## Supported Providers & Models

The local studio ships with **5 providers and 32 built-in image & video models**. Requests go straight from your machine to the official provider endpoints:

| Provider              | Image Models                                                                                                                                                      | Video Models                                                                                                     | Notes                                                                                             |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **OpenAI**            | `GPT Image 2.6 Sunburst`, `GPT Image 2.6 Flare`                                                                                                                   | —                                                                                                                | Text-to-image & up to 16-image edits; defaults to `9:16 2K` (`1440×2560`), custom sizes & formats |
| **Volcengine Ark**    | `Seedream 5.5`, `Seedream 5.0 Pro`, `Seedream 5.0 Flash`, `Seedream 4.0 (4K)`                                                                                     | `Seedance 2.6` (up to 4K 10-bit · 30s), `Seedance 2.6 Flash`, `Seedance 2.5` (480p preview)                      | Multi-reference & RGBA for images; T2V, first/last frames, multi-ref & synced audio for video     |
| **Alibaba Bailian**   | **Kling** (async): `Kling 4.0` (2K/4K/8K), `Kling 3.0 Omni`, `Kling 3.0`;<br>**Qwen / Wan**: `Qwen-Image 3.0 Pro`, `Wan 2.7 Pro (4K)`, `Wan 2.7`, `Z-Image Turbo` | `HappyWan`, `HappyWan Prime (4K 10-bit HDR)`, `Wan 3.0 Video (30fps)`, `HappyHorse 1.1 T2V / I2V`, `Wan 2.7 I2V` | Kling image & `HappyWan / HappyWan Prime` require `DASHSCOPE_WORKSPACE_ID`                        |
| **Bailian TokenPlan** | `Qwen-Image 3.0 Pro`, `Wan 2.7 Pro (4K)`, `Wan 2.7`, `Qwen-Image 2.0 Pro (Team)`                                                                                  | `HappyWan`, `Wan 3.0 Video`, `HappyHorse 1.1 T2V / I2V / R2V` (1–9 reference images)                             | Dedicated `sk-sp-` key on the Beijing endpoint — no Workspace ID needed                           |
| **ModelGo**           | `Seedream 5.0 Pro` (`doubao-seedream-5.0-pro`)                                                                                                                    | —                                                                                                                | OpenAI-compatible `/v1/images/generations`, up to 14 reference images & transparent RGBA          |

---

## Privacy & Local Architecture

Lumen Studio has no cloud backend, no user accounts, and no telemetry. Everything runs locally on your own machine:

```text
Browser (http://127.0.0.1:5173)
  │  No plaintext keys stored; UI only receives masked status (e.g. sk-p••••9a2f)
  ▼
Local Vite Middleware (reads your local .env.local)
  │  Attaches Authorization headers locally to handle CORS and writes originals to ./gallery/
  ▼
Official Provider APIs (OpenAI / Volcengine Ark / Alibaba Bailian / ModelGo)
```

- **Keys Stay Local**: API keys are stored exclusively in gitignored `.env.local` — never in `localStorage`, cookies, or browser bundles.
- **Loopback by Default**: Binds to `127.0.0.1` by default (LAN access requires explicitly setting `LUMEN_HOST=true`).
- **Local Safeguards**: `/api/*` enforces local `Host` and same-origin write checks; upstream proxying uses strict per-provider method & path allowlists; downloaded outputs are guarded against SSRF and capped at 300 MB. Implementation lives in [`server/envConfig.ts`](./server/envConfig.ts), [`server/lumenPlugin.ts`](./server/lumenPlugin.ts), and [`server/security.ts`](./server/security.ts).

---

## Quick Start

### 1. Clone & Install

Requires [Node.js 20+](https://nodejs.org/) and [pnpm](https://pnpm.io/):

```bash
git clone https://github.com/itsaxon/lumen-studio.git
cd lumen-studio
pnpm install
```

### 2. Start the Local Studio

```bash
pnpm dev
```

Open `http://localhost:5173` (or run `LUMEN_HOST=true pnpm dev` for LAN access).

### 3. Add Your API Keys

- **Option A (Recommended): Configure in Settings**  
  Click the settings icon in the top-right bar to enter your provider API keys (and Bailian Workspace ID for Kling / HappyWan). Saving writes directly to `.env.local` and takes effect immediately.

- **Option B: Edit `.env.local` Manually**  
  Copy the template and fill in the keys for the providers you use:

```bash
cp .env.example .env.local
```

```dotenv
# 1. OpenAI (gpt-image-2.6-sunburst / gpt-image-2.6-flare)
OPENAI_API_KEY=sk-...

# 2. Volcengine Ark (Seedream 5.5/5.0/4.0 & Seedance 2.6/2.5)
ARK_API_KEY=...

# 3. Alibaba Bailian (Kling / Qwen / Wan / HappyWan / HappyHorse)
DASHSCOPE_API_KEY=sk-...
# Required for Kling image & HappyWan / HappyWan Prime (region defaults to cn-beijing)
DASHSCOPE_WORKSPACE_ID=ws-...

# 4. Alibaba Bailian TokenPlan (Dedicated sk-sp- key, no Workspace ID needed)
DASHSCOPE_TOKENPLAN_API_KEY=sk-sp-...

# 5. ModelGo (Seedream 5.0 Pro)
MODELGO_API_KEY=...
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
│   ├── galleryStorage.ts       # Disk persistence, sharp WebP thumbnails, reference storage & showcase manifest
│   ├── showcaseMerge.ts        # Same-prompt variant merging for the online showcase
│   ├── taskStore.ts            # Serialized atomic persistence for ./gallery/.tasks.json
│   └── security.ts             # Local host/same-origin checks, path containment, SSRF & size caps
├── scripts/
│   └── publish-showcase.mjs    # Promotes local works to the showcase branch and merges identical prompts
├── src/
│   ├── config/                 # 32 built-in model definitions (models.ts) & schema validator
│   ├── services/               # Client APIs, multi-provider request/poll adapter & recoverable task runner
│   ├── store/                  # Zustand stores (theme/filter preferences & task state)
│   ├── components/
│   │   ├── layout/             # Responsive TopBar
│   │   ├── composer/           # Floating PromptComposer dock
│   │   ├── gallery/            # Masonry GalleryGrid, GalleryCard & lossless DetailModal
│   │   ├── showcase/           # Online prompt gallery hero & showcase views (ShowcaseHero)
│   │   ├── motion/             # DotMatrixWordmark, Grainient, TiltCard, SmoothScrollProvider
│   │   ├── settings/           # In-app API key configuration (SettingsModal)
│   │   └── tasks/              # Recoverable queue drawer (TasksDrawer)
│   └── test/                   # Vitest unit & integration test suite (33 test files)
└── gallery/                    # Local data directory (gitignored)
    ├── private/                # Generated originals, WebP thumbnails & companion .json metadata
    ├── refs/                   # Uploaded reference image archive
    ├── .order.json             # Persisted drag-and-drop gallery order
    └── .tasks.json             # Persistent async task queue
```

---

## Scripts

| Command                   | Description                                                          |
| ------------------------- | -------------------------------------------------------------------- |
| `pnpm dev` / `pnpm start` | Start local Studio with proxy, disk storage & task queue middleware  |
| `pnpm build`              | TypeScript check + production build                                  |
| `pnpm build:pages`        | Build the static online prompt gallery (GitHub Pages)                |
| `pnpm preview`            | Preview the production build locally                                 |
| `pnpm test`               | Run all Vitest unit & integration tests                              |
| `pnpm lint`               | Check lint & formatting with Biome                                   |
| `pnpm typecheck`          | Strict TypeScript check (`tsconfig.app.json` + `tsconfig.node.json`) |

---

## FAQ

**Q: Are the images and prompts in the online library free to use?**  
A: Yes. Everything at [https://itsaxon.github.io/lumen-studio/](https://itsaxon.github.io/lumen-studio/) is free to browse, copy, and download with no sign-up required.

**Q: Where are locally generated images stored, and do they persist across browsers?**  
A: All originals, thumbnails, prompt `.json` metadata, gallery ordering, and tasks are stored on disk under `./gallery/` rather than browser storage, so opening the same local studio in another browser shows the exact same library. Back up `./gallery/` to migrate between machines.

**Q: If there is no cloud backend, why is there a `server/` folder?**  
A: `server/` is a lightweight Vite middleware running strictly on your own machine (`127.0.0.1`). It reads `.env.local` to forward requests directly to provider APIs (avoiding browser CORS and keeping plaintext keys out of browser storage) and saves generated files directly to `./gallery/`.

---

## License

Licensed under the [MIT License](./LICENSE).
