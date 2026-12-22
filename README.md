<div align="center">

# Lumen Studio

**极简高质感 · 本地优先的 AI 图片 & 视频创作工作室**

支持 **OpenAI** · **火山方舟（Seedream / Seedance）** · **阿里云百炼按量** · **阿里云百炼 TokenPlan**  
本地运行零跨域、原画落盘可恢复、一键推送发布为 **GitHub Pages 只读原画展厅**

[English README](./README.en.md)

</div>

---

## 核心特性

- **多厂商统一创作工作台**
  - **OpenAI**：`gpt-image-2.6-sunburst`、`gpt-image-2.6-flare`（文生图、多图参考编辑）
  - **火山方舟按量付费**：`Seedream 5.5 / 5.0 Pro / 5.0 Flash / 4.0` 生图，`Seedance 2.6 / 2.6 Flash / 2.5` 文生视频 & 首帧/首尾帧/参考图生视频
  - **阿里云百炼按量付费**：`千问图像 3.0 Pro`、`通义万相 2.7 / 2.7 Pro`、`Z-Image Turbo`，以及 `HappyWan` / `HappyWan Prime (4K HDR)` / `通义万相 3.0` / `HappyHorse 1.1` / `万相 2.7 I2V`
  - **阿里云百炼 TokenPlan**：独立 `sk-sp-` 密钥与固定北京端点（无需 WorkspaceId），完整支持 TokenPlan 图像与视频模型
  - **可扩展模型注册表**：通过根目录 `lumen.models.json` 新增或覆盖任意模型 ID 与参数 Schema，参数控件自动渲染
- **全能创作能力**：文生图、图生图 / 多图编辑、文生视频、图生视频（首帧 / 首尾帧）、从画廊作品一键「再创作」或「设为视频首帧」、批量生成（1–4 张）与跨厂商多模型并行对比
- **安全零泄漏架构**：API Key 仅保存在 gitignored 的 `.env.local`，由本地 Vite 中间件代理转发时在服务端注入鉴权头，彻底规避 CORS 跨域问题，且 Key 永远不会进入浏览器或 GitHub Pages 打包产物
- **本地磁盘存储与恢复**
  - 每次生成后，由服务端直接下载原图/原视频落盘至 `./gallery/public`（或 gitignored 的 `./gallery/private`），自动生成同名 `.json` 元数据（提示词、参数、seed、耗时、参考图、usage、原始请求/响应）及 WebP 缩略图 / 视频封面帧
  - 异步视频任务队列持久化在 `./gallery/.tasks.json`，刷新浏览器或重启开发服务器自动恢复轮询
  - 支持扫描磁盘重建索引、导出选中作品为 ZIP、从 ZIP 导入恢复
- **GitHub Pages 原画展厅**
  - 媒体文件默认通过 **Git LFS** 追踪，push 到 `main` 后由 GitHub Actions（`lfs: true`）自动构建并发布同一套 UI 的只读展示版
  - 画廊瀑布流加载轻快 WebP 缩略图，**本地及线上 Pages 点击详情均展示 100% 原始无损画质**
- **极简美学与高阶动效**
  - 暗色为主（Linear / Vercel 风格），支持亮 / 暗主题切换（View Transitions API 平滑过渡）；界面文案目前为简体中文
  - WebGL 流体噪点 Shader（生成中占位卡片与 Pages 首屏动态背景）、共享元素画廊 ↔ 详情过渡、卡片 3D 悬停倾角与光泽、视频悬停自动播放、磁吸按钮、聚焦光晕输入栏、Lenis 平滑滚动，并完整尊重 `prefers-reduced-motion`

---

## 技术栈

`React 19` · `Vite 7` · `TypeScript (strict)` · `Tailwind CSS v4` · `Radix / shadcn/ui` · `Motion` · `TanStack Query` · `Zustand` · `Lenis` · `sharp` · `JSZip` · `Biome` · `Vitest` · `pnpm` · `Git LFS`

---

## 快速开始

### 1. 克隆并安装依赖

> 请确保已安装 [Node.js 20+](https://nodejs.org/)、[pnpm](https://pnpm.io/) 与 [Git LFS](https://git-lfs.com/)。

```bash
git clone https://github.com/<your-username>/lumen-studio.git
cd lumen-studio
git lfs install
pnpm install
```

### 2. 配置本地 API Key

复制模板文件为 `.env.local`（已被 `.gitignore` 忽略，不会提交到 Git）：

```bash
cp .env.example .env.local
```

按需填写你拥有的厂商密钥：

```dotenv
# OpenAI
OPENAI_API_KEY=sk-...

# 火山方舟（按量付费）
ARK_API_KEY=...

# 阿里云百炼（按量付费）
DASHSCOPE_API_KEY=sk-...
# 调用 HappyWan / HappyWan Prime 必须填写你的百炼业务空间 ID
DASHSCOPE_WORKSPACE_ID=ws-...
DASHSCOPE_REGION=cn-beijing

# 阿里云百炼 TokenPlan（独立 sk-sp- 密钥，北京地域无需 WorkspaceId）
DASHSCOPE_TOKENPLAN_API_KEY=sk-sp-...
```

### 3. 启动本地创作工作室

```bash
pnpm dev
```

打开浏览器访问 `http://localhost:5173` 即可开始创作。你可以在右上角「配置与存储」面板随时查看各厂商密钥状态与本地磁盘占用。

---

## 发布到 GitHub Pages（原画展厅）

1. 在 GitHub 创建仓库（推荐命名为 `lumen-studio`），在仓库 **Settings → Pages → Build and deployment** 中将 Source 设为 **GitHub Actions**。
2. 将代码与 `./gallery/public` 下的公开作品推送到 `main` 分支（`./gallery/private` 与 `.env.local` 均已自动忽略）：

```bash
git add .
git commit -m "feat: add new creations to gallery"
git push origin main
```

3. `.github/workflows/deploy-pages.yml` 会自动拉取 Git LFS 原文件，执行 `pnpm build:pages` 生成静态展厅及 `gallery/manifest.json`，部署至 GitHub Pages。

> **关于 Git LFS 空间提示**：GitHub 免费账号的 LFS 额度约为 1 GB 存储与每月 1 GB 流量，Pages 站点总上限也是 1 GB。在本地设置面板中可实时监控公开画廊占用；不想公开或体积过大的视频可以点击「设为不公开」移至 `./gallery/private`。

---

## 自定义模型注册表

当厂商发布新模型时，无需修改源码，直接编辑项目根目录的 `lumen.models.json`（或在界面「配置与存储」弹窗中在线编辑）即可新增或覆盖模型 ID 与参数配置。

---

## 常用脚本

| 命令                 | 说明                                         |
| -------------------- | -------------------------------------------- |
| `pnpm dev`           | 启动本地创作工作室（含代理与磁盘存储中间件） |
| `pnpm build`         | TypeScript 检查 + 生产构建                   |
| `pnpm build:pages`   | 构建 GitHub Pages 只读原画展厅               |
| `pnpm preview:pages` | 本地预览 GitHub Pages 展厅效果               |
| `pnpm test`          | 运行 Vitest 单元测试与存储集成测试           |
| `pnpm lint`          | 使用 Biome 检查代码规范与格式                |
| `pnpm typecheck`     | TypeScript 全量类型检查（app + server）      |

---

## 提交规范

本项目遵循 [Conventional Commits](https://www.conventionalcommits.org/)（如 `feat:`、`fix:`、`docs:`、`chore:`）。
