# ZIUI Tech

> 独立数字产品、实验性工具，以及带一点玩心的交互系统。

[![License: MIT](https://img.shields.io/badge/License-MIT-ffd93d.svg)](./LICENSE)
[![GitHub Pages](https://img.shields.io/badge/Deploy-GitHub%20Pages-b3ffd9.svg)](https://pages.github.com/)
[![No runtime dependencies](https://img.shields.io/badge/Runtime%20dependencies-0-b3e0ff.svg)](#技术实现)

ZIUI Tech 是 ZIUI（张子宇）持续构建中的个人数字工作室（山东大学 SDU · 青岛）。本仓库汇集工作室主页、创意工具、互动 Web 作品以及开源工程索引，并通过统一的 Launchpad 提供快速入口。

主页采用原生 Web 技术构建，无前端框架和运行时依赖，可直接部署到 GitHub Pages 或任意静态托管服务。

## 在线体验与开源工程

| 项目 | 类型 | 简介 | 入口 |
| --- | --- | --- | --- |
| **ZIUI Tech Homepage** | 主页 / Launchpad | 工作室主页、作品索引与工具启动台 | [打开主页](https://ziui1008.top/) |
| **dsh-chat-pro** | 开源工程 / AI 插件 | DeepSeek Harness 插件，支持自由切换供应商、模型与思考档位 | [GitHub](https://github.com/ziui1008/dsh-chat-pro) |
| **agent-edge-bridge** | 开源工程 / 浏览器桥 | 零依赖本地浏览器桥（MCP Server + CLI + MV3 Extension） | [GitHub](https://github.com/ziui1008/agent-edge-bridge) |
| **Zusic** | 开源工程 / 桌面应用 | 基于 Rust (egui/eframe) 的轻量级 Windows 多源音乐搜索与下载应用 | [GitHub](https://github.com/ziui1008/Zusic) |
| **Name Dance 7 Plus** | Web 工具 | 面向课堂与活动场景的名单管理、概率控制、随机抽取和数据统计系统 | [启动 Name Dance](https://ziui1008.top/namedance/Name-Dance.html) |
| **BiliBili 视频下载工具** | Web 工具 | 提取 B 站视频直链，支持分P选择，纯前端实现 | [使用工具](https://ziui1008.top/bilibili-downloader/bilibili-downloader.html) |
| **蹭饭大富翁 · 326 班限定版** | 互动游戏 | 沿同学录取地图展开的毕业旅行桌游，包含 17 个同学去向 | [开始旅行](https://ziui1008.top/cf26/index.html) |
| **蹭饭大富翁 · 316 班限定版** | 互动游戏 | 面向 316 班数据制作的毕业旅行版本，包含 60 个同学去向 | [开始旅行](https://ziui1008.top/cf16/index.html) |
| **哈基米 2048** | 益智游戏 | 轻量、触控友好的哈基米主题 2048 游戏 | [开始游戏](https://ziui1008.top/hajimi_2048/index.html) |

GitHub Pages 地址也可以直接访问：

- [Name Dance](https://ziui1008.github.io/namedance/Name-Dance.html)
- [BiliBili 视频下载工具](https://ziui1008.github.io/bilibili-downloader/bilibili-downloader.html)
- [蹭饭大富翁 · 326 班限定版](https://ziui1008.github.io/cf26/index.html)
- [蹭饭大富翁 · 316 班限定版](https://ziui1008.github.io/cf16/index.html)
- [哈基米 2048](https://ziui1008.github.io/hajimi_2048/index.html)

## 项目组成

### ZIUI Tech Homepage

主页不是传统的静态作品集，而是一个可以直接启动应用的数字工作台。

- 使用轻量内联 SVG 绘制 ZIUI Tech 四三角形标志，零画布开销、任意缩放锐利
- 极简大留白单焦点首屏，无阻塞开屏动画、无后台常驻粒子循环，静止态零 CPU / GPU 空转
- 苹果风非对称便当盒网格（Bento Grid）展示开源工程与纯代码极简窗口示意
- 统一 2×2 作品与工具入口（Name Dance、蹭饭大富翁双版本、哈基米 2048、BiliBili 下载）
- 原生 CSS `linear()` 弹簧微交互曲线（附标准缓动回退）
- 项目搜索与快速启动面板（`Ctrl / ⌘ K`）
- 高对比明暗主题切换、系统偏好识别及本地偏好保存
- 桌面、平板和手机响应式布局
- `prefers-reduced-motion`、`prefers-reduced-transparency`、`forced-colors` 与 `backdrop-filter` 回退

### Name Dance 7 Plus

Name Dance 是面向课堂、活动和临时抽取场景设计的名单系统。它不只是随机点名器，还提供名单范围、抽取策略、权重、公平负担和历史统计等能力。

主要功能包括：

- 名单导入与自定义范围
- 单人或多人随机抽取
- 权重与抽取策略控制
- 当前概率预览
- 抽取历史与数据统计
- 多套主题、液态玻璃外观和揭晓特效

### BiliBili 视频下载工具

BiliBili 视频下载工具是一个纯前端实现的 B 站视频直链提取工具。无需后端服务，完全在本地浏览器运行，保护隐私安全。

主要功能包括：

- 自动提取 BV 码和生成播放直链
- 支持分P视频识别
- 简易模式和高级模式双模式切换
- 自定义 API 服务支持
- 一键复制链接或直接下载
- 明暗主题切换和响应式设计

技术原理：使用正则表达式提取 BV 码，组合 API 前缀生成可播放链接。更多技术细节见 [bilibili-downloader/README.md](./bilibili-downloader/README.md)。

### 蹭饭大富翁

蹭饭大富翁是一款围绕毕业去向制作的多人互动桌游。玩家从高中出发，通过掷骰、使用车票、拜访同学和收集城市印章完成一场毕业旅行。

仓库目前包含两个数据版本：

- **326 班限定版**：17 个同学去向
- **316 班限定版**：60 个同学去向

两个版本共享相近的游戏机制和视觉语言，但名单、地图数据及班级文案相互独立。

## 技术实现

项目尽量使用浏览器原生能力，保持静态部署简单、加载链路短且便于长期维护。

| 层级 | 技术 |
| --- | --- |
| 页面结构 | Semantic HTML5 |
| 视觉与布局 | CSS Custom Properties、Grid、Flexbox、Media Queries |
| 动效与交互 | Vanilla JavaScript、CSS `linear()` 弹簧曲线、单次 Intersection Observer |
| 图形 | 内联矢量 SVG |
| 状态保存 | Local Storage |
| 本地预览 | Node.js 原生 HTTP 模块 |
| 部署 | GitHub Pages / 静态文件托管 |

主页没有 npm 运行时依赖，也不需要构建步骤。

## 主页目录

```text
.
├── index.html                # 页面结构、内容与应用入口
├── styles.css                # 视觉系统、响应式布局和动效
├── app.js                    # Canvas Logo、开屏、粒子与交互逻辑
├── serve.mjs                 # 无依赖的本地静态服务器
├── bilibili-downloader/      # BiliBili 视频下载工具
│   ├── bilibili-downloader.html
│   └── README.md
├── namedance/                # Name Dance 名单系统
├── cf26/                     # 蹭饭大富翁 326 班版
├── cf16/                     # 蹭饭大富翁 316 班版
├── hajimi_2048/              # 哈基米 2048 游戏
├── README.md                 # 项目说明
└── LICENSE                   # MIT License
```

其他应用通过各自的站点目录或 GitHub Pages 发布，并由主页中的 Launchpad 统一索引。哈基米 2048 当前入口为 `https://ziui1008.github.io/hajimi_2048/index.html`，BiliBili 视频下载工具位于 `./bilibili-downloader/` 目录。

## 本地运行

### 环境要求

- Node.js 18 或更高版本
- 支持现代 Web API 的浏览器

### 启动主页

```bash
node serve.mjs
```

访问：

```text
http://127.0.0.1:4173/
```

使用其他端口：

```powershell
$env:PORT=8080
node serve.mjs
```

```bash
PORT=8080 node serve.mjs
```

由于入口使用生产环境的绝对地址，从本地主页打开其他应用时会跳转到已部署版本。

## 部署

仓库可以直接作为静态站点部署，无需安装依赖或生成构建产物。

### GitHub Pages

1. 将仓库推送至 GitHub。
2. 打开仓库的 **Settings → Pages**。
3. 在 **Build and deployment** 中选择 **Deploy from a branch**。
4. 选择需要发布的分支和根目录 `/`。
5. 保存并等待 GitHub Pages 完成部署。

如果使用自定义域名，请在 GitHub Pages 设置中配置域名，并根据域名服务商要求添加 DNS 记录。

## 浏览器支持

建议使用较新版本的 Chrome、Edge、Firefox 或 Safari。页面会在不支持背景模糊的浏览器中使用纯色面板，并为启用“减少动态效果”的用户关闭高频动画。

## 贡献

欢迎通过 Issue 或 Pull Request 提交错误修复、体验改进和新工具建议。

提交前请注意：

1. 保持项目可以直接静态部署，不要无必要地引入大型运行时依赖。
2. 新增页面应同时检查桌面端和移动端布局。
3. 动效需要提供 `prefers-reduced-motion` 降级。
4. 不要向公开仓库提交真实姓名、名单、联系方式或其他未经授权的个人数据。
5. 提交代码前确认应用入口、键盘操作和主要交互仍然可用。

## 许可证

本仓库采用 [MIT License](./LICENSE) 开源。

你可以自由使用、复制、修改、合并、发布、分发、再许可和销售本项目的副本，但必须在相关副本中保留原始版权声明和许可证声明。

Copyright © 2026 ZIUI Tech
