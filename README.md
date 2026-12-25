<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/logo-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="./public/logo-light.png" />
  <img src="./public/logo-dark.png" alt="Lumen Studio" width="72" height="72" />
</picture>

# Lumen Studio

**极简高质感 · 无云端服务端 · 本地优先的 AI 图片 & 视频创作工具（BYOK）**

自带 API Key，在自己电脑上直连 **OpenAI** · **火山方舟** · **阿里云百炼** · **百炼 TokenPlan** · **ModelGo**  
**无任何云端后端与账号** · 密钥仅存本机 `.env.local` · 零中转订阅与零遥测 · 原画无损落盘与异步任务恢复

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
    <img src="https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-47C86D?style=for-the-badge&logo=readme&logoColor=white" alt="简体中文文档" />
  </a>
  &nbsp;
  <a href="./README.en.md">
    <img src="https://img.shields.io/badge/English-27272A?style=for-the-badge&logo=readme&logoColor=white" alt="English README" />
  </a>
</p>

<p>
  <a href="#界面预览">界面预览</a> ·
  <a href="#隐私与安全无任何云端服务端">隐私与安全</a> ·
  <a href="#核心特性">核心特性</a> ·
  <a href="#为什么选择-lumen-studio">方案对比</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#常见问题">常见问题</a>
</p>

</div>

<p align="center">
  <img src="./docs/screenshots/studio-workspace-dark.png" alt="Lumen Studio 主工作台（深色主题）" width="100%" />
</p>

<p align="center">
  <img src="./docs/screenshots/studio-workspace-light.png" alt="Lumen Studio 主工作台（浅色主题）" width="100%" />
</p>

---

## 界面预览

### 多厂商模型选择 & 交互式点阵画布

首次启动即可看到极简的交互式 `LUMEN` 点阵画布；底部悬浮创作坞自动按已配置密钥的厂商分组展示可用模型，支持文生图、图生图、文生视频与图生视频四模式切换、Schema 动态参数、1–4× 批量生成与多模型并行对比。

<p align="center">
  <img src="./docs/screenshots/studio-composer.png" alt="多厂商模型选择与点阵画布" width="100%" />
</p>

### 自带 Key 可视化配置（即配即用）

点击右上角「设置」即可在弹窗内直接填写、修改或清除各厂商 API 密钥（阿里云百炼同步支持配置业务空间 ID 与地域），保存后以增量方式写入本地 gitignored 的 `.env.local` 并**立即生效，无需重启服务**。

<p align="center">
  <img src="./docs/screenshots/studio-settings.png" alt="工作室配置弹窗：多厂商自带 API Key 可视化管理" width="100%" />
</p>

### 100% 无损原画灯箱 & 一键再创作

画廊瀑布流加载轻快的 WebP 缩略图，点击作品进入暗室原画灯箱始终渲染 **100% 原始无损画质**；支持点击全屏查看、100% / 适应缩放、键盘左右切换，以及一键「再创作」（还原提示词、模型、参数与参考图）、「图生视频」（设为首帧）、收藏、下载原文件与二次确认永久删除。

<p align="center">
  <img src="./docs/screenshots/studio-lightbox.png" alt="100% 无损原画灯箱与右侧悬浮信息面板" width="100%" />
</p>

---

## 隐私与安全（无任何云端服务端）

> [!IMPORTANT]
> **Lumen Studio 没有任何云端后端服务器、没有账号体系、没有数据埋点或遥测统计。**  
> 所有代码均运行在你自己的电脑上，你的 API Key、提示词、参考图和生成作品**绝对不会**经过作者或任何第三方服务器。

### 请求如何流转（全程直连）

```text
你的浏览器 (http://127.0.0.1:5173)
  │  不存放明文密钥，界面仅展示脱敏状态（如 sk-p••••9a2f）
  ▼
本机 Vite 本地转发进程（仅读取你电脑上的 .env.local）
  │  仅在本地进程内注入 Authorization 鉴权头，解决浏览器跨域（CORS）并负责原画落盘
  ▼
直连官方或你自定义的 API 端点（OpenAI / 火山方舟 / 阿里云百炼 / ModelGo）
```

### 五重密钥与本地安全保障

- **零云端服务端与零遥测**：作者不托管任何服务器，不存在后台收集、账号同步或第三方中转；关闭本地终端即彻底停止运行。
- **密钥仅存本机 `.env.local` 且永不暴露给浏览器**：无论通过界面「设置」保存还是手动编辑，API Key 均只写入项目根目录被 `.gitignore` 忽略的 `.env.local`；明文密钥不会存入浏览器 `localStorage` / `Cookie`，前端接口仅返回脱敏字符，从源头杜绝前端泄漏或误提交到 Git。
- **默认仅限本机访问**：本地服务默认只绑定 `127.0.0.1`，局域网内其他设备无法访问（仅在你主动设置 `LUMEN_HOST=true` 时才对局域网开放）。
- **纵深本地边界防护**：`/api/*` 强制校验本地 `Host`（防御 DNS Rebinding）与同源写请求（防御 CSRF）；代理层按厂商实施严格的 HTTP 方法与路径白名单（无法被滥用为开放中继）；服务端下载远端生成结果时实施 SSRF 内网地址拦截与 300 MB 字节上限保护。
- **100% 开源可审计**：全部本地转发与安全校验代码集中在 [`server/envConfig.ts`](./server/envConfig.ts)、[`server/lumenPlugin.ts`](./server/lumenPlugin.ts) 和 [`server/security.ts`](./server/security.ts)，结构清晰、体量精简，随时可逐行审查。

---

## 核心特性

### 1. 多厂商统一工作台（5 大厂商 · 32 款内置模型）

所有请求直接从你本机发往官方或自定义 API 端点，无需第三方中转；模型选择器会自动隐藏未配置密钥的厂商，仅呈现当前可用模型：

| 厂商                       | 图像模型                                                                                                                                                                                                         | 视频模型                                                                                                                   | 备注                                                                                                  |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **OpenAI**                 | `GPT Image 2.6 Sunburst`、`GPT Image 2.6 Flare`                                                                                                                                                                  | —                                                                                                                          | 支持文生图与最多 16 张多图编辑，含画质（`low`–`max`）、复杂度、透明背景、`9:16` 1K/2K/4K 与自定义尺寸 |
| **火山方舟（按量付费）**   | `Seedream 5.5`、`Seedream 5.0 Pro`、`Seedream 5.0 Flash`、`Seedream 4.0 (4K)`                                                                                                                                    | `Seedance 2.6`（最高 4K 10-bit · 30s）、`Seedance 2.6 Flash`、`Seedance 2.5`（支持 480p 样片预览）                         | 图像支持多图参考与透明 RGBA；视频支持文生、首帧/首尾帧、多参考图与同步音频                            |
| **阿里云百炼（按量付费）** | **可灵系列**（异步）：`可灵 4.0`（2K/4K/8K · 单图/关联组图）、`可灵 3.0 Omni`（1K/2K/4K · 分镜组图）、`可灵 3.0`；<br>**通义系列**：`千问图像 3.0 Pro`、`通义万相 2.7 Pro (4K)`、`通义万相 2.7`、`Z-Image Turbo` | `HappyWan`、`HappyWan Prime (4K 10-bit HDR)`、`通义万相 3.0 Video (30fps)`、`HappyHorse 1.1 T2V / I2V`、`通义万相 2.7 I2V` | 调用**可灵图像**与 **HappyWan / HappyWan Prime** 需配置 `DASHSCOPE_WORKSPACE_ID` 业务空间专属域名     |
| **阿里云百炼 TokenPlan**   | `千问图像 3.0 Pro`、`通义万相 2.7 Pro (4K)`、`通义万相 2.7`、`千问图像 2.0 Pro (团队版)`                                                                                                                         | `HappyWan`、`通义万相 3.0 Video`、`HappyHorse 1.1 T2V / I2V / R2V`（1–9 张多参考图）                                       | 使用独立 `sk-sp-` 密钥直连北京固定端点，无需配置 `WorkspaceId`                                        |
| **ModelGo**                | `Seedream 5.0 Pro`（`doubao-seedream-5.0-pro`）                                                                                                                                                                  | —                                                                                                                          | 走 OpenAI 兼容 `/v1/images/generations`，支持文生图与最多 14 张图参考编辑、透明背景与提示词优化       |

### 2. 用自己的 Key，开箱即配

- **界面内可视化配置，即改即生效**：点击右上角「设置」即可录入、修改或清除任意厂商 API Key（阿里云百炼支持同步配置业务空间 ID 与地域），保存后安全增量写回本地 `.env.local` 并**无需重启即刻生效**
- **支持自定义端点覆盖**：每个厂商均支持在 `.env.local` 中配置可选的 `*_BASE_URL` 覆盖默认官方地址，方便接入自建网关或企业专属域名

### 3. 完整本地创作工作流

- **悬浮创作坞（PromptComposer）**：支持文生图、图生图、文生视频、图生视频（首帧 / 首尾帧 / 多参考图），切换模式自动清理残留参考图；支持反向提示词、批量生成（1–4×）、同提示词最多 4 模型并行对比与 `⌘ / Ctrl + Enter` 快捷提交
- **原画落盘与元数据归档**：生成结果由本机进程直接下载原图/原视频保存至本地 `./gallery/private/<YYYY-MM>/`，自动生成同名 `.json` 元数据（提示词、反向提示词、模型、参数、seed、耗时、尺寸、文件大小、参考图路径、usage 等），并由 `sharp` 生成 WebP 缩略图（视频自动截取封面帧）；上传的参考图去重归档至 `./gallery/refs/`
- **可恢复异步任务队列**：异步视频与可灵异步图像任务持久化在 `./gallery/.tasks.json`（串行队列 + 临时文件原子写入，损坏自动备份），内置 2 路并发、瞬态错误指数退避重试与 45 分钟超时兜底；刷新浏览器或重启本地进程自动恢复轮询并幂等跳过已落盘结果；点击画廊中的生成中卡片即可打开「任务队列」抽屉查看耗时、重试或直达原画
- **高效画廊管理**：顶栏支持 **全部 / 图片 / 视频 / 收藏** 切换、实时搜索（桌面内联展开、移动端菜单唤起）与 **S / M / L 三档视图密度**（默认 `M`，按行从左到右时序排布）；支持**长按拖拽排序**（实时重算编号并持久化至 `./gallery/.order.json`）以及**拖至右下角无图标废纸篓快速删除**

### 4. 极简暗色毛玻璃美学与交互动效

- 默认深色（`#080808` 基底、暗色半透明毛玻璃、`#47C86D` 翡翠绿点缀），支持亮 / 暗主题平滑切换（View Transitions API + 首屏防闪烁脚本）；界面语言为简体中文
- 交互式 Canvas 半调点阵字标 `DotMatrixWordmark`（首次空库与筛选空状态，支持打印显现与指针避让）、全屏点阵画布背景、WebGL2 OKLab `Grainient` 绿色呼吸生成中占位卡片与实时耗时计时器、卡片 3D 悬停倾角、桌面视频悬停静默预览、磁吸 CTA 按钮、滚动自适应收窄顶栏
- 桌面端启用 Lenis 平滑滚动（弹窗打开自动锁定），触控设备自动切回原生惯性滚动并基于 `visualViewport` 适配移动端虚拟键盘避让；完整尊重 `prefers-reduced-motion`

---

## 为什么选择 Lumen Studio

| 对比维度       | Lumen Studio（本地 BYOK）                                  | 各厂商官方 Playground      | 商业聚合中转站 SaaS         |
| -------------- | ---------------------------------------------------------- | -------------------------- | --------------------------- |
| **使用成本**   | 开源免费（MIT），仅按官方原价消耗自己的 API Key            | 按厂商计费                 | 额外月费订阅或接口加价      |
| **多模型效率** | 5 大厂商 32 款图文/视频模型统一工作台，支持 4 模型并行对比 | 需在多个平台间来回切换     | 取决于平台收录与延迟        |
| **密钥与隐私** | 无云端服务端，密钥仅存本机 `.env.local` 直连上游，零遥测   | 需逐个平台登录             | 密钥/提示词经过第三方服务器 |
| **作品归档**   | 原图/原视频 + 完整提示词/参数 JSON 自动落盘，永久本地保存  | 链接通常 24 小时过期       | 受云端容量与保留期限制      |
| **工作流体验** | 一键再创作（Remix）、图生视频首帧衔接、长按拖拽排序与删除  | 参数复现与历史管理较为基础 | 样式偏重或广告/会员限制多   |

---

## 快速开始

### 1. 克隆并安装依赖

> 请确保已安装 [Node.js 20+](https://nodejs.org/) 与 [pnpm](https://pnpm.io/)。

```bash
git clone https://github.com/itsaxon/lumen-studio.git
cd lumen-studio
pnpm install
```

### 2. 启动本地工作室

```bash
pnpm dev
```

打开浏览器访问 `http://localhost:5173`（默认仅监听 `127.0.0.1`；如需局域网访问可使用 `LUMEN_HOST=true` 启动）。

### 3. 填入你自己的 API Key（任选其一）

- **方式 A（推荐）：直接在界面中配置**  
  点击右上角 **「设置」** 图标打开「工作室配置」弹窗，填入你拥有的厂商 API 密钥（阿里云百炼如需调用可灵图像或 HappyWan，一并填写业务空间 ID 与地域），点击「保存」后自动写入 `.env.local` 并立即生效。

- **方式 B：手动编辑 `.env.local`**  
  复制模板文件为 `.env.local`（已被 `.gitignore` 忽略，不会提交到 Git）：

```bash
cp .env.example .env.local
```

按需填写你拥有的厂商密钥（每个厂商均支持可选的 `*_BASE_URL` 端点覆盖）：

```dotenv
# 1. OpenAI（gpt-image-2.6-sunburst / gpt-image-2.6-flare）
OPENAI_API_KEY=sk-...
# OPENAI_BASE_URL=https://api.openai.com/v1

# 2. 火山方舟按量付费（Seedream 5.5/5.0/4.0 & Seedance 2.6/2.5）
ARK_API_KEY=...
# ARK_BASE_URL=https://ark.cn-beijing.volces.com/api/v3

# 3. 阿里云百炼按量付费（可灵图像 / 千问图像 / 通义万相 / HappyWan / HappyHorse）
DASHSCOPE_API_KEY=sk-...
# 调用可灵图像与 HappyWan / HappyWan Prime 必须填写百炼业务空间 ID（支持 ws-xxxx 或完整域名）
DASHSCOPE_WORKSPACE_ID=ws-...
DASHSCOPE_REGION=cn-beijing
# DASHSCOPE_BASE_URL=

# 4. 阿里云百炼 TokenPlan（独立 sk-sp- 密钥，北京地域直连，无需 WorkspaceId）
DASHSCOPE_TOKENPLAN_API_KEY=sk-sp-...
# DASHSCOPE_TOKENPLAN_BASE_URL=https://token-plan.cn-beijing.maas.aliyuncs.com

# 5. ModelGo（Seedream 5.0 Pro 生图与多图编辑）
MODELGO_API_KEY=...
# MODELGO_BASE_URL=https://api.modelgo.ai/v1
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
│   ├── galleryStorage.ts       # 原画落盘、sharp WebP 缩略图生成与参考图归档
│   ├── taskStore.ts            # ./gallery/.tasks.json 串行队列原子持久化
│   └── security.ts             # 本地 Host/同源校验、路径边界防护、SSRF 防护与字节上限
├── src/
│   ├── config/                 # 内置 32 款模型注册表（models.ts）与参数 Schema 校验
│   ├── services/               # 前端 API 封装、多厂商请求/轮询适配器与可恢复任务引擎
│   ├── store/                  # Zustand 状态（创作偏好/筛选、轻量任务状态）
│   ├── components/
│   │   ├── layout/             # 响应式滚动收窄顶栏（TopBar）
│   │   ├── composer/           # 底部悬浮创作坞（PromptComposer）
│   │   ├── gallery/            # 自适应瀑布流（GalleryGrid）、3D 悬停卡片（GalleryCard）、无损原画灯箱（DetailModal）
│   │   ├── motion/             # DotMatrixWordmark、Grainient、TiltCard、MagneticButton、SmoothScrollProvider
│   │   ├── settings/           # 工作室密钥配置弹窗（SettingsModal）
│   │   └── tasks/              # 任务队列抽屉（TasksDrawer）
│   └── test/                   # Vitest 单元测试与集成测试（28 个测试文件）
└── gallery/                    # 本地数据目录（作品与任务队列均被 gitignore）
    ├── private/                # 生成的原图、原视频、WebP 缩略图与同名 .json 元数据
    ├── refs/                   # 上传的参考图归档
    ├── .order.json             # 拖拽排序后的持久化画廊顺序
    └── .tasks.json             # 持久化异步任务队列
```

---

## 常用脚本

| 命令                      | 说明                                                                      |
| ------------------------- | ------------------------------------------------------------------------- |
| `pnpm dev` / `pnpm start` | 启动本地创作工作室（含安全代理、本地磁盘归档与任务队列中间件）            |
| `pnpm build`              | TypeScript 检查 + 生产构建                                                |
| `pnpm preview`            | 本地预览生产构建                                                          |
| `pnpm test`               | 运行 Vitest 全部单元测试与集成测试                                        |
| `pnpm test:watch`         | 以监听模式运行 Vitest 测试                                                |
| `pnpm lint`               | 使用 Biome 检查代码规范与格式                                             |
| `pnpm lint:fix`           | 使用 Biome 自动修复可修复的规范与格式问题                                 |
| `pnpm format`             | 使用 Biome 格式化代码                                                     |
| `pnpm typecheck`          | TypeScript 全量严格类型检查（`tsconfig.app.json` + `tsconfig.node.json`） |

---

## 常见问题

**Q：既然没有云端服务端，为什么本地要通过 `pnpm dev` 启动并带一个 `server/` 目录？**  
A：`server/` 不是远程后台服务器，而是运行在**你自己电脑本机**的轻量 Vite 本地中间件。它只做两件事：① 在你本机读取 `.env.local` 并代为附加鉴权头直连官方 API（避免浏览器 CORS 拦截，同时防止明文 Key 暴露在浏览器端）；② 把生成的无损原图、缩略图和任务记录直接写入你电脑的 `./gallery/` 文件夹。整个过程没有任何远程中转服务。

**Q：Lumen Studio 免费吗？需要配置什么？**  
A：软件本身采用 [MIT 开源协议](./LICENSE) 完全免费，你只需要拥有任一支持厂商（OpenAI、火山方舟、阿里云百炼、百炼 TokenPlan 或 ModelGo）的 API Key 即可在本地启动使用，所有费用直接按官方原价向对应厂商结算。

**Q：API Key 会上传到云端、写入浏览器存储或误提交到 Git 吗？**  
A：都不会。密钥仅明文保存在你本机被 `.gitignore` 忽略的 `.env.local` 中，不会写入浏览器 `localStorage` / `Cookie`，前端页面仅显示脱敏字符（如 `sk-p••••9a2f`），也不存在任何作者运营的远端服务器。

**Q：支持自定义接口地址（Base URL）吗？**  
A：支持。所有 5 个厂商均支持在 `.env.local` 中通过对应的 `*_BASE_URL` 环境变量覆盖默认官方地址。

**Q：生成的图片和视频保存在哪里？换设备怎么迁移？**  
A：所有原画、WebP 缩略图与完整参数 `.json` 元数据都保存在项目目录下的 `./gallery/private/<YYYY-MM>/` 中，直接备份或拷贝 `./gallery/` 目录即可完整迁移作品与提示词记录。

---

## 提交规范与开源协议

- 提交信息遵循 [Conventional Commits](https://www.conventionalcommits.org/)（如 `feat:`、`fix:`、`docs:`、`chore:`）。
- 本项目基于 [MIT License](./LICENSE) 开源。
