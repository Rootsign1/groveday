# GroveDay（森屿）项目工作台入口

本项目位于个人 AI 工作台的 `projects/CasualWork/GroveDay_Program/` 目录，已按工作台 [PROJECT_LAYOUT.md](../../../workflows/PROJECT_LAYOUT.md) 规范整理，接入上级[工作台规则](../../../AGENTS.md)与[项目索引](../../../memory/PROJECTS.md)。

## 新对话接手必读顺序

1. 先读 [HANDOFF.md](HANDOFF.md)：掌握项目现状、Git 远端与最新已验证提交、已定型的产品规则、验证证据与后续待办。
2. 再读 [README.md](README.md)（目录映射与运行方式）与 [work/design/design_plan.md](work/design/design_plan.md)（完整交互与视觉设计规格）。
3. 动手修改源码前检查当前仓库 `git status -sb` 与最近提交。

## 关键架构与维护红线

1. **零构建、零外部依赖纯前端架构**：
   - 项目运行在原生 HTML5 + CSS3 + 模块化 Vanilla JS（挂载在 `window.Grove` 命名空间）+ Canvas 2D + IndexedDB + Web Audio + PWA Manifest / Service Worker 上，**不引入 Node/npm/打包器依赖**，确保在无 Node 环境的 Windows 电脑上仍可直接运行、也可零构建部署至 GitHub Pages。
2. **GitHub Pages 与 PWA 根目录入口不可移动**：
   - `index.html`、`manifest.json`、`sw.js` 必须保留在仓库根目录，保证 `https://rootsign1.github.io/groveday/` 正常访问且 Service Worker 作用域覆盖整站。
   - 任何涉及 `src/` 或 `assets/` 文件的新增、改名或路径调整，**必须同步更新** `index.html`、`manifest.json`（若涉及图标）和 `sw.js` 中的 `ASSETS` 列表，并递增 `sw.js` 的 `CACHE_NAME` 版本号。
3. **数据兼容与隐私安全红线（极重要）**：
   - 本仓库 `https://github.com/Rootsign1/groveday.git` 为 **Public** 仓库（用于免费 GitHub Pages 托管），**严禁提交任何个人 GitHub Token、加密暗号、真实打卡记录、本机敏感路径或与本项目无关的隐私信息**。
   - `src/js/sync-gist.js` 仅直连官方 `https://api.github.com`，不得加入任意外部中转或允许通过 URL 参数重定向 API 地址；同步凭据仅存于用户本机 `localStorage`，严禁随 Gist 载荷上传。
   - 修改 `src/js/storage.js`、`src/js/models.js` 或 `src/js/sync-gist.js` 时，必须保持与既有 `schemaVersion: 1` 本地数据、JSON 备份及 `groveday-e2ee-v1` 加密信封的向后兼容，避免破坏用户线上已同步的真实森林。
4. **产品核心体验约定**：
   - **温和正向机制**：达标长树（树高/茂盛度随时长或评分成长），未满门槛长小嫩芽，绝不出现枯树或惩罚机制；无示例数据预置入口。
   - **中心向外茂密森林 + 辽阔云雾大岛**：第一棵树种在 `(0, 0)` 正中心，后续按时间由内向外紧密生长；初始岛屿辽阔（`BASE_ISLAND_RADIUS = 10.6`），外围用羽化软云雾遮罩并随种树逐圈散开；`fitToExplored` 负责默认近景、`fitToForest` 负责全景且具备最小缩放保护。
5. **改后必验证**：
   - 修改后可通过 `src/scripts/start-local.ps1 -NoBrowser` 启动本地静态服务并在浏览器实测桌面端与移动端无控制台报错、无 404，再按需提交并推送至 `origin/main`（推送后用 `git ls-remote origin refs/heads/main` 核对 SHA 一致）。
