# 森屿（GroveDay）· 个人习惯养成 2.5D 无尽森林

一款**零成本、零依赖、支持个人私有 GitHub Gist 多设备同步**的 2.5D 无尽成长森林习惯养成 PWA 小程序。

* **在线访问地址（GitHub Pages）**：https://rootsign1.github.io/groveday/
* **交接与接手文档**：[HANDOFF.md](HANDOFF.md) · [AGENTS.md](AGENTS.md) · [完整设计蓝图](work/design/design_plan.md)

---

## 目录结构与工作台规则映射

本项目遵循工作台 `PROJECT_LAYOUT.md` 归置规范，同时满足 GitHub Pages 与 PWA 的根目录入口要求：

| 相对路径 | 对应规范用途 | 说明 |
|---|---|---|
| `index.html`、`manifest.json`、`sw.js` | 工具要求的根目录入口配置 | GitHub Pages 默认主页、PWA 应用清单与全站作用域 Service Worker |
| `AGENTS.md`、`HANDOFF.md`、`README.md` | 项目根目录规范文档 | 工作台接手规则、阶段交接说明与项目总览 |
| `src/css/style.css` | `src/` 可维护源码 | 森系昼夜主题变量、桌面左右分栏与手机上下分栏样式 |
| `src/js/` | `src/` 可维护源码 | 全部模块化前端逻辑（`models.js`、`storage.js`、`sync-gist.js`、`audio.js`、`forest-layout.js`、`forest-canvas.js`、`timer.js`、`stats.js`、`app.js`） |
| `src/scripts/` | `src/` 工具与启动脚本 | Windows 零依赖本地静态服务启动器（`start-local.ps1`、`start-local.bat`） |
| `assets/icons/` | `assets/` 自制复用图形资源 | PWA 矢量图标 `icon.svg`、iOS 主屏图标 `apple-touch-icon.png`（180×180）、高清图标 `icon-512.png` |
| `work/design/` | `work/` 设计归档文档 | `design_plan.md`（产品决策、数据模型与森林视觉规格） |
| `results/` | `results/` 验证报告与证据 | `verification_summary.md`（桌面端、手机端与多设备同步实测记录） |

---

## 使用方式

1. **直接在线使用（推荐，电脑 & 手机互通）**：
   - 打开 https://rootsign1.github.io/groveday/ 即可使用。
   - **iOS 添加到主屏幕**：用 Safari 打开上述网址 → 点底部中间「分享」→「添加到主屏幕」→「添加」，即可以独立全屏图标打开。
2. **本地离线运行**：
   - 双击根目录 `index.html` 可直接在浏览器打开；
   - 或双击 `src/scripts/start-local.bat`（调用 Windows 自带 .NET 启动本地 HTTP 服务，零额外依赖）访问 `http://localhost:8765/`。
3. **多设备私有云同步（GitHub 私有 Gist）**：
   - 进入右侧/底部 **「习惯与备份」→「多设备私有云同步」**，按内置 1 分钟向导生成**仅勾选 `gist` 权限**的个人密钥粘贴连接（可选填写本机 AES-256-GCM 端到端加密暗号）。
   - 在手机和电脑填写同一密钥（与同一暗号）后，系统自动发现同一份私有 Gist 并双向合并，断网也能先本地打卡。

---

## 隐私与数据安全

* 本公开仓库仅存放空白程序前端代码，**不包含任何个人打卡数据、密钥或暗号**。
* 个人密钥与加密暗号仅保存在用户本机浏览器，每次同步直连 GitHub 官方接口 `https://api.github.com`，数据存放在用户个人账号下的私有（Secret）Gist 中。
* 随时支持本地 JSON 导出 / 合并导入 / 覆盖导入备份，也可一键断开同步退回纯本地模式。
