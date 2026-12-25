<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/logo-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="./public/logo-light.png" />
  <img src="./public/logo-dark.png" alt="Lumen Studio" width="72" height="72" />
</picture>

# Lumen Studio

**免费开放的多模型 AI 图像提示词库，以及配套的本地图片与视频创作工作室（BYOK）**

在线免费浏览 **Seedream 5.0 Pro** · **GPT Image 2.6** · **Kling v3 / v4** · **Qwen Image 2.1** 等模型的实测成片与完整提示词，支持复制提示词与下载原图；需要自行生图时，也可在本地直连 **OpenAI** · **火山方舟** · **阿里云百炼** · **百炼 TokenPlan** · **ModelGo**

<p>
  <a href="https://itsaxon.github.io/lumen-studio/">
    <img src="https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E6%8F%90%E7%A4%BA%E8%AF%8D%E5%BA%93-%E5%85%8D%E8%B4%B9%E8%AE%BF%E9%97%AE-47C86D?style=for-the-badge&logo=googlechrome&logoColor=white&labelColor=18181B" alt="在线提示词库（免费访问）" />
  </a>
  &nbsp;
  <a href="./README.md">
    <img src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-47C86D?style=for-the-badge&logo=readme&logoColor=white" alt="简体中文文档" />
  </a>
  &nbsp;
  <a href="./README.en.md">
    <img src="https://img.shields.io/badge/English-27272A?style=for-the-badge&logo=readme&logoColor=white" alt="English README" />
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
  <a href="#免费在线提示词库">在线提示词库</a> ·
  <a href="#本地工作室">本地工作室</a> ·
  <a href="#支持厂商与模型">支持模型</a> ·
  <a href="#隐私与本地架构">隐私与安全</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#技术栈与项目结构">技术栈</a> ·
  <a href="#常见问题">常见问题</a>
</p>

</div>

---

## 免费在线提示词库

> **直接访问地址：[https://itsaxon.github.io/lumen-studio/](https://itsaxon.github.io/lumen-studio/)**

Lumen Studio 的核心是一个持续维护的**免费 AI 图像提示词库**，收录了使用不同生图模型实测生成的原图与对应完整提示词，全部公开免费，无需注册或登录即可直接使用。

- **多模型真实成片与完整提示词**：涵盖 `Seedream 5.0 Pro`、`GPT Image 2.6`（含 `Sunburst`）、`Kling v3 / v4`、`Qwen Image 2.1` 等模型生成结果，顶部支持按模型直接筛选。
- **原图预览与下载**：画廊列表采用轻量 WebP 缩略图加载，点开详情灯箱查看原始分辨率原图，支持 100% 缩放、全屏查看、键盘左右切换、复制完整提示词与下载原文件。
- **同提示词多图整合**：同一套提示词保留多张成片时，会自动归并到同一编号作品下，在详情页右侧通过缩略图条自由切换对比，并同步展示每张图的分辨率、比例与体积。

如果仅需查阅提示词和不同模型的实际出图效果，直接访问上方在线站点即可，无需克隆仓库或配置本地环境。

<p align="center">
  <img src="./docs/screenshots/showcase-hero.png" alt="Lumen Studio 在线提示词库首页与模型筛选" width="100%" />
</p>

<p align="center">
  <img src="./docs/screenshots/showcase-gallery.png" alt="Lumen Studio 在线提示词库作品画廊" width="100%" />
</p>

---

## 本地工作室

除了在线提示词库，本仓库同时提供一套运行在本地的创作工作室，方便使用自己的 API Key 直接调试提示词、批量生图和生成视频。

<p align="center">
  <img src="./docs/screenshots/studio-workspace-dark.png" alt="Lumen Studio 本地工作室（深色主题）" width="100%" />
</p>

<p align="center">
  <img src="./docs/screenshots/studio-workspace-light.png" alt="Lumen Studio 本地工作室（浅色主题）" width="100%" />
</p>

### 主要功能

- **多厂商统一工作台**：在底部创作坞中切换文生图、图生图、文生视频、图生视频（支持首尾帧与多参考图），支持 Schema 动态参数、反向提示词、1–4× 批量生成、最多 4 模型并行对比与 `⌘ / Ctrl + Enter` 快捷提交；模型选择器自动仅展示已配置密钥的厂商。
- **界面内可视化密钥配置**：点击右上角设置按钮即可录入、更新或清除各厂商 API Key（阿里云百炼支持同步配置业务空间 ID，输入框默认隐藏且留空保持不变），保存后自动写入本地 `.env.local` 并即时生效，不刷新页面、无需重启服务。
- **原画本地归档与可恢复队列**：生成的原图、原视频、WebP 缩略图与完整参数 `.json` 自动落盘至 `./gallery/private/<YYYY-MM>/`，参考图归档至 `./gallery/refs/`；异步视频与可灵异步图像任务持久化至 `./gallery/.tasks.json`，刷新页面或重启后可继续轮询并自动恢复。
- **画廊浏览与整理**：支持全部 / 图片 / 视频 / 收藏视图、实时搜索、S / M / L 三档网格密度、长按拖拽排序（持久化至 `./gallery/.order.json`）、拖拽至右下角废纸篓删除以及深色 / 浅色主题切换。

<p align="center">
  <img src="./docs/screenshots/studio-composer.png" alt="多厂商模型选择与点阵画布" width="100%" />
</p>

---

## 支持厂商与模型

本地工作室内置 **5 大厂商 · 32 款图像与视频模型**，所有请求均从本机直连官方 API 端点：

| 厂商                     | 图像模型                                                                                                                                                                  | 视频模型                                                                                                                   | 说明                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **OpenAI**               | `GPT Image 2.6 Sunburst`、`GPT Image 2.6 Flare`                                                                                                                           | —                                                                                                                          | 支持文生图与最多 16 张多图编辑，默认 `9:16 2K`（`1440×2560`），支持画质、复杂度、自定义尺寸与格式 |
| **火山方舟**             | `Seedream 5.5`、`Seedream 5.0 Pro`、`Seedream 5.0 Flash`、`Seedream 4.0 (4K)`                                                                                             | `Seedance 2.6`（最高 4K 10-bit · 30s）、`Seedance 2.6 Flash`、`Seedance 2.5`（480p 预览）                                  | 图像支持多参考图与透明 RGBA；视频支持文生、首帧/首尾帧、多参考图与同步音频                        |
| **阿里云百炼**           | **可灵系列**（异步）：`可灵 4.0`（2K/4K/8K）、`可灵 3.0 Omni`、`可灵 3.0`；<br>**通义系列**：`千问图像 3.0 Pro`、`通义万相 2.7 Pro (4K)`、`通义万相 2.7`、`Z-Image Turbo` | `HappyWan`、`HappyWan Prime (4K 10-bit HDR)`、`通义万相 3.0 Video (30fps)`、`HappyHorse 1.1 T2V / I2V`、`通义万相 2.7 I2V` | 调用可灵图像与 `HappyWan / HappyWan Prime` 需填写业务空间 ID（`DASHSCOPE_WORKSPACE_ID`）          |
| **阿里云百炼 TokenPlan** | `千问图像 3.0 Pro`、`通义万相 2.7 Pro (4K)`、`通义万相 2.7`、`千问图像 2.0 Pro (团队版)`                                                                                  | `HappyWan`、`通义万相 3.0 Video`、`HappyHorse 1.1 T2V / I2V / R2V`（1–9 张参考图）                                         | 使用独立 `sk-sp-` 密钥直连北京端点，无需配置业务空间 ID                                           |
| **ModelGo**              | `Seedream 5.0 Pro`（`doubao-seedream-5.0-pro`）                                                                                                                           | —                                                                                                                          | 走 OpenAI 兼容 `/v1/images/generations`，支持文生图、最多 14 张图参考编辑与透明背景               |

---

## 隐私与本地架构

Lumen Studio 没有云端后端服务器，也没有账号系统或遥测统计。所有代码与数据均运行和保存在你自己的电脑上：

```text
浏览器 (http://127.0.0.1:5173)
  │  不存放明文密钥，仅展示脱敏状态（如 sk-p••••9a2f）
  ▼
本机 Vite 中间件（仅读取本机 .env.local）
  │  在本地进程内附加 Authorization 请求头解决 CORS，并将生成原图写入 ./gallery/
  ▼
官方 API 端点（OpenAI / 火山方舟 / 阿里云百炼 / ModelGo）
```

- **密钥不出本机**：API Key 仅保存在已被 `.gitignore` 忽略的 `.env.local` 中，不写入浏览器 `localStorage` / `Cookie`，前端接口只返回脱敏结果。
- **默认仅监听回环地址**：服务默认绑定 `127.0.0.1`（仅在显式设置 `LUMEN_HOST=true` 时允许局域网访问）。
- **本地边界校验**：`/api/*` 校验本地 `Host` 与同源写请求；上游代理按厂商限制允许的 HTTP 方法与路径白名单；媒体下载校验 SSRF 与 300 MB 大小上限。相关实现集中在 [`server/envConfig.ts`](./server/envConfig.ts)、[`server/lumenPlugin.ts`](./server/lumenPlugin.ts) 和 [`server/security.ts`](./server/security.ts)。

---

## 快速开始

### 1. 克隆并安装依赖

需要 [Node.js 20+](https://nodejs.org/) 与 [pnpm](https://pnpm.io/)：

```bash
git clone https://github.com/itsaxon/lumen-studio.git
cd lumen-studio
pnpm install
```

### 2. 启动本地工作室

```bash
pnpm dev
```

浏览器打开 `http://localhost:5173`（如需局域网访问可使用 `LUMEN_HOST=true pnpm dev`）。

### 3. 配置你自己的 API Key

- **方式一（推荐）：在页面设置中配置**  
  点击右上角设置图标打开「工作室配置」弹窗，填入对应厂商的 API 密钥（阿里云百炼使用可灵 / HappyWan 时一并填入业务空间 ID），保存后自动写入 `.env.local` 并立即生效。

- **方式二：手动编辑 `.env.local`**  
  复制模板文件后按需填写对应厂商的密钥：

```bash
cp .env.example .env.local
```

```dotenv
# 1. OpenAI（gpt-image-2.6-sunburst / gpt-image-2.6-flare）
OPENAI_API_KEY=sk-...

# 2. 火山方舟（Seedream 5.5/5.0/4.0 & Seedance 2.6/2.5）
ARK_API_KEY=...

# 3. 阿里云百炼（可灵图像 / 千问图像 / 通义万相 / HappyWan / HappyHorse）
DASHSCOPE_API_KEY=sk-...
# 调用可灵图像与 HappyWan / HappyWan Prime 需填写业务空间 ID（默认地域 cn-beijing）
DASHSCOPE_WORKSPACE_ID=ws-...

# 4. 阿里云百炼 TokenPlan（独立 sk-sp- 密钥，无需业务空间 ID）
DASHSCOPE_TOKENPLAN_API_KEY=sk-sp-...

# 5. ModelGo（Seedream 5.0 Pro）
MODELGO_API_KEY=...
```

---

## 技术栈与项目结构

| 分类               | 技术栈                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **前端与界面**     | ![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white&labelColor=18181B) ![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white&labelColor=18181B) ![Vite 7](https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white&labelColor=18181B) ![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white&labelColor=18181B) ![Radix UI](https://img.shields.io/badge/Radix_UI-Primitives-27272A?style=flat-square&logo=radixui&logoColor=white&labelColor=18181B) ![Lucide](https://img.shields.io/badge/Lucide-Icons-F56565?style=flat-square&logo=lucide&logoColor=white&labelColor=18181B) |
| **状态与动效**     | ![TanStack Query](https://img.shields.io/badge/TanStack_Query-v5-FF4154?style=flat-square&logo=reactquery&logoColor=white&labelColor=18181B) ![Zustand](https://img.shields.io/badge/Zustand-v5-453F39?style=flat-square&labelColor=18181B) ![Motion](https://img.shields.io/badge/Motion-v12-FFF312?style=flat-square&logo=framer&logoColor=white&labelColor=18181B) ![Lenis](https://img.shields.io/badge/Lenis-Smooth_Scroll-27272A?style=flat-square&labelColor=18181B) ![Sonner](https://img.shields.io/badge/Sonner-Toasts-27272A?style=flat-square&labelColor=18181B)                                                                                                                                                                                                                         |
| **本地服务与媒体** | ![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white&labelColor=18181B) ![sharp](https://img.shields.io/badge/sharp-WebP_Thumbnails-99CC00?style=flat-square&logo=sharp&logoColor=white&labelColor=18181B)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **工程化与质量**   | ![pnpm](https://img.shields.io/badge/pnpm-Package_Manager-F69220?style=flat-square&logo=pnpm&logoColor=white&labelColor=18181B) ![Biome](https://img.shields.io/badge/Biome-Lint_%26_Format-60A5FA?style=flat-square&logo=biome&logoColor=white&labelColor=18181B) ![Vitest](https://img.shields.io/badge/Vitest-v4-6E9F18?style=flat-square&logo=vitest&logoColor=white&labelColor=18181B)                                                                                                                                                                                                                                                                                                                                                                                                          |

```text
lumen-studio/
├── server/                     # 本地 Vite 服务端中间件
│   ├── lumenPlugin.ts          # 厂商代理白名单、本地媒体流、画廊/任务/密钥配置 API
│   ├── envConfig.ts            # .env.local 读取、脱敏状态解析与安全增量写回
│   ├── galleryStorage.ts       # 原画落盘、sharp WebP 缩略图生成、参考图归档与展馆 manifest 构建
│   ├── showcaseMerge.ts        # 线上展馆同提示词作品自动合并逻辑
│   ├── taskStore.ts            # ./gallery/.tasks.json 串行队列原子持久化
│   └── security.ts             # 本地 Host/同源校验、路径边界防护、SSRF 防护与字节上限
├── scripts/
│   └── publish-showcase.mjs    # 将本地作品发布至 showcase 分支并自动合并同提示词作品
├── src/
│   ├── config/                 # 内置 32 款模型注册表（models.ts）与参数 Schema 校验
│   ├── services/               # 前端 API 封装、多厂商请求/轮询适配器与可恢复任务引擎
│   ├── store/                  # Zustand 状态（主题/筛选偏好与任务状态）
│   ├── components/
│   │   ├── layout/             # 响应式顶栏（TopBar）
│   │   ├── composer/           # 底部悬浮创作坞（PromptComposer）
│   │   ├── gallery/            # 自适应瀑布流（GalleryGrid）、作品卡片（GalleryCard）、无损原画灯箱（DetailModal）
│   │   ├── showcase/           # 线上提示词展馆 Hero 与展示组件（ShowcaseHero）
│   │   ├── motion/             # DotMatrixWordmark、Grainient、TiltCard、SmoothScrollProvider
│   │   ├── settings/           # 工作室密钥配置弹窗（SettingsModal）
│   │   └── tasks/              # 任务队列抽屉（TasksDrawer）
│   └── test/                   # Vitest 单元测试与集成测试（33 个测试文件）
└── gallery/                    # 本地数据目录（作品与任务队列均被 gitignore）
    ├── private/                # 生成的原图、原视频、WebP 缩略图与同名 .json 元数据
    ├── refs/                   # 上传的参考图归档
    ├── .order.json             # 拖拽排序后的持久化画廊顺序
    └── .tasks.json             # 持久化异步任务队列
```

---

## 常用脚本

| 命令                      | 说明                                                                  |
| ------------------------- | --------------------------------------------------------------------- |
| `pnpm dev` / `pnpm start` | 启动本地工作室（含本地代理、磁盘归档与任务队列中间件）                |
| `pnpm build`              | TypeScript 检查 + 生产构建                                            |
| `pnpm build:pages`        | 构建在线提示词库静态站点（GitHub Pages）                              |
| `pnpm preview`            | 本地预览生产构建                                                      |
| `pnpm test`               | 运行 Vitest 全部单元测试与集成测试                                    |
| `pnpm lint`               | 使用 Biome 检查代码规范与格式                                         |
| `pnpm typecheck`          | TypeScript 严格类型检查（`tsconfig.app.json` + `tsconfig.node.json`） |

---

## 常见问题

**Q：在线提示词库里的图片和提示词收费吗？**  
A：全部免费，打开 [https://itsaxon.github.io/lumen-studio/](https://itsaxon.github.io/lumen-studio/) 即可直接查看原图、按模型筛选、复制完整提示词或下载原文件，无需注册账号。

**Q：本地工作室生成的图片保存在哪里？换浏览器后还在吗？**  
A：生成的原图、原视频、缩略图、提示词 `.json`、排序和任务队列全部保存在项目目录的 `./gallery/` 下，不依赖浏览器缓存；换一个浏览器访问同一个本地地址，数据依然完整保留。直接备份 `./gallery/` 即可迁移全部本地作品。

**Q：没有云端后端，为什么本地仓库里有一个 `server/` 目录？**  
A：`server/` 是运行在你自己电脑上的轻量 Vite 本地中间件，仅用于在本地读取 `.env.local` 转发官方 API（避免浏览器 CORS 限制及明文 Key 暴露在浏览器端），以及把生成结果直接写入本地 `./gallery/` 目录，不连接任何远程中转服务器。

---

## License

本项目基于 [MIT License](./LICENSE) 开源。
