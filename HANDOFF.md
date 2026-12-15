# GroveDay（森屿）项目交接说明

## 目标与分支

- **目标、输入和预期交付物**：
  - 为用户打造一款个人使用的、零成本、高隐私的习惯养成可视化 PWA 小程序 **「森屿」（GroveDay）**，陪伴日常阅读（≥20 分钟）、运动（有氧/无氧/混合，≥20 分钟）、睡眠（≥8 小时）与平和心态（1~5 档），并支持自定义习惯。
  - 核心交互为每日温柔问答打卡 + 可选轻量专注计时 + 历史自由补签 + 枝头祈愿木牌（随手感悟）与时光漫步 + 2.5D 中心向外生长的辽阔云雾森林 + 个人私有 GitHub Gist 多设备同步（含可选 AES-256-GCM 端到端加密）。
- **当前可编辑源、已验收交付物和验证证据的相对路径**：
  - 根目录运行与 PWA 入口：`index.html`、`manifest.json`、`sw.js`
  - 可维护源码与脚本：`src/css/style.css`、`src/js/{models,storage,sync-gist,audio,forest-layout,forest-canvas,timer,stats,app}.js`、`src/scripts/{start-local.ps1,start-local.bat}`
  - 图形图标资源：`assets/icons/{icon.svg,apple-touch-icon.png,icon-512.png}`
  - 设计文档归档：`work/design/design_plan.md`
  - 验证证据汇总：`results/verification_summary.md`
- **仓库、分支、最后验证的提交**：
  - 独立 Git 仓库位于项目根目录（`GroveDay_Program/.git`），远端 `origin` 为用户明确授权并创建的 `https://github.com/Rootsign1/groveday.git`（GitHub Pages 线上地址：`https://rootsign1.github.io/groveday/`）。
  - 主分支：`main`（上一功能版已验证提交为 `c61fb60`；本次目录规范整理与交接文档在本地浏览器回归验收通过后同步推送至 `origin/main`）。
- **同步状态、远端分支和本机独有材料**：
  - `origin/main` 与本地 `main` 保持同步；本机工具路径提示：本机未在系统 PATH 中安装 Node/npm/Python，Git 安装在 `D:\software\Git\cmd\git.exe`，本地静态服务脚本直接调用 Windows 自带 PowerShell + .NET `HttpListener`。
  - 用户的个人 GitHub `gist` 同步密钥和真实打卡数据仅保存在用户本人浏览器本地及个人私有 Gist 中，**不存在于本仓库中**。

## 执行与协作记录

- **Gemini / Antigravity（主导规划、实施与验收）**：
  - 通过两轮 `/grill-me` 需求访谈确认全部产品与视觉方向（第一轮确定零成本 PWA、本地优先存储、4 大预置习惯+自定义、温和正向嫩芽、枝头祈愿木牌+时光漫步、同屏分栏工作台；第二轮确定移除 14 天示例预览、升级辽阔云雾大岛与田园彩蛋、智能近景与最小缩放保护）。
  - 完成全部原生零依赖前端模块开发、GitHub 私有 Gist 同步及 AES-256-GCM 端到端加密实现、180px/512px PNG 图标生成、工作台规范目录重组、Git 推送上线与交接归档。
- **协作记录（浏览器子代理独立视觉与交互核验）**：
  - 由独立 `browser` 子代理在本地真实浏览器环境中对桌面端（`1280×800`）与移动端（`390×844`）开展了多轮实测（覆盖首次打卡种树、嫩芽、祈愿木牌与时光漫步、统计热力图、专注计时、自定义习惯、模拟 GitHub Gist 服务端全流程加密与双向合并/墓碑删除、辽阔云雾大岛昼夜视图，以及目录重组后的零 404 回归验收）。

## 本轮改动

- **产品功能从 0 到 1 交付与上线**：
  - `index.html`、`src/css/style.css`、`manifest.json`、`sw.js`：实现桌面端左林右卡 / 手机端上林下卡响应式分栏工作台、全屏赏林、晨曦/晴昼/暖昏/星夜光影氛围切换与离线 PWA 缓存（网络优先策略，缓存版本 `groveday-cache-v5`）。
  - `src/js/models.js`、`src/js/storage.js`、`src/js/sync-gist.js`：实现 4 大预置习惯 + 自定义习惯模型、IndexedDB + localStorage 兜底本地存储、JSON 备份导入导出、时间戳双向无冲突合并与删除墓碑（`deletedEntries`）、个人私有 GitHub Gist 同步及可选 Web Crypto AES-256-GCM 加密。
  - `src/js/forest-layout.js`、`src/js/forest-canvas.js`、`src/js/audio.js`：实现 8 种手绘质感 2.5D 树种（银杏/苍松/橡树/红枫/樱花/流萤翠竹/雪松/暖橘）+ 小嫩芽 + 枝头祈愿木牌 + 时光漫步 + 高清 PNG 纪念图导出；升级为 `BASE_ISLAND_RADIUS = 10.6` 辽阔大岛、中心 `(0,0)` 向外紧密生长、莲塘/浅溪木桥/林间小鹿/林间小亭/飞鸟彩蛋、预渲染羽化径向渐变软云雾、`fitToExplored` 智能近景与动态最小缩放保护；纯 Web Audio 合成治愈音效。
  - `src/js/timer.js`、`src/js/stats.js`、`src/js/app.js`：实现问答打卡、历史自由补签、可选倒计时/正计时器、连续天数与累计时长 KPI、月历热力图、近 14 天 SVG 趋势图、习惯管理弹窗与同步状态 UI。
  - `assets/icons/{icon.svg,apple-touch-icon.png,icon-512.png}`：生成矢量图标与 iOS 主屏幕高清 PNG 图标。
- **按工作台规范完成目录整理与交接**：
  - 将全部程序从 `CasualWork/` 根目录移入独立子目录 `CasualWork/GroveDay_Program/`，并进一步按工作台 `PROJECT_LAYOUT.md` 规范将源码移入 `src/{css,js,scripts}/`、图标移入 `assets/icons/`，保留根目录工具必需文件与 `AGENTS.md` / `HANDOFF.md` / `README.md`，归档 `work/design/design_plan.md` 与 `results/verification_summary.md`，同步更新了工作台 `memory/PROJECTS.md`。

## 验证证据与未验证事项

- **已验证项（详见 `results/verification_summary.md`）**：
  - 桌面端（`1280×800`）与移动端（`390×844`）完整功能与布局验收（零控制台错误、零未捕获异常）。
  - 通过本地模拟 GitHub Gist REST 接口端到端验证：401 错误密钥拦截、`public: false` 私有 Gist 自动创建、AES-256-GCM 密文上传（每次随机 salt/iv）、错误暗号拒绝解密、正确暗号自动发现恢复、跨设备新增与删除墓碑双向合并。
  - 用户本人已实际部署至 `https://rootsign1.github.io/groveday/` 并成功连接个人私有 Gist 完成线上云同步。
  - 按工作台规则完成 `src/` 与 `assets/` 目录重组后，已启动 `src/scripts/start-local.ps1` 在浏览器实测所有静态资源 HTTP 200、无 404、无控制台报错且画面渲染正常。
- **未验证事项与边界说明**：
  - iPhone 真机 Safari「添加到主屏幕」后的新 `apple-touch-icon.png` 图标刷新与离线冷启动体验，需用户在 GitHub Pages 更新约 1 分钟后在 iPhone 端删旧重加验证。
  - 长期海量树木（如 1,000+ 棵树跨越 1 年以上）下的实际性能虽已做视口裁剪与本地邻域松弛，尚未进行千棵级压力实测。

## 可复用的修正（沉淀经验）

1. **零散分布 → 中心向外紧密叶序排布**：早期按天分簇且中心留空环（`BASE_R = 1.85, STEP_R = 1.62`）导致树林显得零散空心；修正为从 `(0, 0)` 起步的紧密黄金角叶序排布（`SPACING = 0.68`），树林由内向外自然连成茂密冠层。规则已写入 `AGENTS.md` 与 `work/design/design_plan.md`。
2. **实边云雾椭圆 → 预渲染羽化软云贴图 + 同色透明径向渐变**：直接绘制扁平半透明椭圆会产生“泡泡/荷叶”边界感，且 `rgba(255,255,255,0)` 过渡到深夜色会在中间产生白圈伪影；修正为按时段预渲染 `160×160` 径向羽化离屏贴图并用同色透明 `rgba(R,G,B,0)` 过渡，彻底消除生硬边界与白圈。
3. **移动端窄屏顶部与底部操作栏防折行**：`<select>` 和按钮在 Flex 容器内必须显式设置 `white-space: nowrap; flex-shrink: 0;`；窄屏下顶部同步胶囊自动收拢为 `30×30px` 圆点，防止与氛围切换条互相挤压。
4. **Public GitHub Pages 仓库隐私隔离**：因免费 GitHub Pages 要求仓库公开，程序仓库仅放空壳前端代码与脱敏文档，绝不提交任何用户密钥、本机路径或私密习惯数据。

## 下一步

1. **接手者续开发时的第一个动作**：
   - 先读本 `HANDOFF.md` 与 `AGENTS.md`，检查 `git status -sb` 与 `git log -n 5 --oneline`，确认本地与 `origin/main` 同步后再按用户新需求修改 `src/` 下对应模块。
   - 若用户要求新增树种、调整大岛彩蛋/云雾、或增强统计/提醒功能，修改后务必先通过 `src/scripts/start-local.ps1 -NoBrowser` 在浏览器验证桌面与移动端无报错，再更新 `sw.js` 缓存版本号并推送至 `origin/main`（推送后用 `git ls-remote origin refs/heads/main` 核对远端 SHA）。
2. **潜在可拓展方向（仅按用户后续明确要求再做）**：
   - 树林扩张达到更多里程碑（如 100 / 300 棵树）时解锁更多安静自然彩蛋或季节主题切换（春/夏/秋/冬）；
   - 如用户后续希望统计页支持自定义习惯趋势图切换（目前趋势图快捷按钮对应 4 个核心习惯），可改为动态渲染全部活跃数值型习惯。
