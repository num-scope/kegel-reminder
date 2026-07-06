# 肛了么 · kegel-reminder

面向长期电脑工作者的跨平台桌面提醒工具。应用会按配置在所有屏幕上显示全屏倒计时提醒，用明确的桌面中断帮助你结束连续久坐

产品名叫“肛了么”，但提醒内容完全可自定义，也可以用于起身活动、补水、拉伸、眺望远处等办公节奏提醒

支持 Windows / macOS / Linux，桌面端基于 Tauri 2 + React + TypeScript

## 开源与官方发行版

本项目源码按 Apache-2.0 协议开源，任何人都可以查看、修改、构建和自部署

官方发行版仍然保留授权校验、自动更新和官方下载渠道，用于兼容既有测试终身授权用户，并保证官方构建可以持续更新

源码中包含官方授权公钥和官方自动更新配置。这些硬编码配置会继续保留，以保证既有用户的授权码和升级链路不受影响。自行构建或 fork 的版本可以按需替换授权公钥、更新地址、品牌链接和发行渠道

请不要将自行修改的版本冒充为官方发行版。更多说明见：

- `TRADEMARKS.md`：官方品牌、图标、域名和发行渠道边界
- `PRIVACY.md`：本地数据、授权信息和自动更新请求说明
- `SECURITY.md`：安全报告范围和授权绕过边界
- `docs/forking.md`：fork 和自构建需要替换的配置
- `docs/release.md`：官方发布流程和兼容锚点

## 功能

- 提醒间隔：30 分钟 – 2 小时
- 单次倒计时：30 – 300 秒，超过 2 分钟会提示强度偏高
- 自定义提示文字、文字颜色和提醒屏保
- 内置 Windows / macOS / Linux 系统升级风格提醒屏保
- 支持多种倒计时样式：数字、翻页时钟、环形进度、系统更新风格等
- 多屏全屏覆盖，倒计时结束前阻止常见关闭操作
- 倒计时完成后显示轻反馈，并记录提醒完成情况
- 托盘常驻：打开设置、立即触发、暂停/恢复、退出
- 白名单：进程完全匹配时跳过本轮提醒
- 开机自启、静默启动、窗口位置和大小记忆
- 亮色、暗色、跟随系统主题
- 自动检查更新，下载并安装后由用户手动重启生效
- 7 天全功能试用，激活后授权校验和日常提醒均可离线完成

> 高强度训练可能引起不适，请量力而行

## 项目结构

```text
apps/
  desktop/          桌面应用前端
  landing/          Astro 产品落地页
  license-admin/    授权后台前端
packages/
  license-admin-server/  授权后台 Go API 服务
src-tauri/          Tauri 桌面端后端
functions/          Cloudflare Pages Functions
scripts/            构建、检查、版本和发布辅助脚本
docs/               fork、发布和开源检查文档
```

## 开发环境

需要准备：

- Node.js `^20.19.0 || >=22.12.0`
- pnpm 11
- Rust stable
- Go 1.23+
- 对应平台的 Tauri 系统依赖

首次安装：

```bash
pnpm install
cp .env.example .env
```

根目录必须存在 `.env`，本地开发默认从 `.env.example` 复制即可

## 常用命令

```bash
pnpm format             # 格式化前端、Rust 和 Go 代码
pnpm check              # 格式检查、前端构建、Go 测试、Cargo check
pnpm release:check      # 发布前检查，包含版本一致性检查

pnpm tauri:dev          # 启动桌面应用开发模式
pnpm tauri:build        # 当前平台打包桌面应用

pnpm landing:dev        # 启动落地页开发服务，默认 127.0.0.1:17879
pnpm landing:build      # 构建落地页到 dist-landing

pnpm admin:web:dev      # 启动授权后台前端，默认 127.0.0.1:17878
pnpm admin:web:build    # 构建授权后台前端到 dist-license-admin
pnpm admin:server:dev   # 启动授权后台 Go API，默认 127.0.0.1:17877
pnpm admin:server:build # 构建授权后台 Go API 到 dist-license-admin

pnpm version:set 0.2.0  # 同步项目版本号
pnpm version:check      # 检查版本号一致性
```

## 桌面应用

桌面应用由 `apps/desktop` 和 `src-tauri` 组成

本地开发：

```bash
pnpm tauri:dev
```

当前平台打包：

```bash
pnpm tauri:build
```

桌面应用配置和授权信息保存在系统应用数据目录：

- macOS：`~/Library/Application Support/com.wu-clan.kegel-reminder/`
- Linux：`~/.config/com.wu-clan.kegel-reminder/`
- Windows：`%APPDATA%\com.wu-clan.kegel-reminder\`

主要文件：

- `config.json`：应用设置
- `license.json`：本地授权记录
- `stats.json`：本地提醒完成统计

## 授权后台

授权后台是发行管理工具，可用于官方发行版或 fork 维护者签发离线授权。它由前端和 Go API 两部分组成，需要分别启动：

```bash
pnpm admin:server:dev
pnpm admin:web:dev
```

默认地址：

- 前端：`http://127.0.0.1:17878`
- 后端：`http://127.0.0.1:17877`

首次打开授权后台会创建管理员账号，之后使用管理员账号登录

常用配置位于根目录 `.env`：

- `LICENSE_ADMIN_API_BIND`：后端监听地址
- `LICENSE_ADMIN_API_PORT`：后端监听端口
- `LICENSE_ADMIN_WEB_HOST`：前端开发服务监听地址
- `LICENSE_ADMIN_WEB_PORT`：前端开发服务端口
- `LICENSE_ADMIN_API_URL`：前端请求 API 的地址，不填时按后端监听地址推导
- `LICENSE_ADMIN_LOG_LEVEL`：后端应用日志级别
- `LICENSE_ADMIN_GORM_LOG_LEVEL`：数据库日志级别

授权后台能力：

- 创建和管理签名密钥
- 签发绑定机器码的授权码
- 快捷选择 1 年授权期限，也可手动选择到期时间
- 分页搜索授权记录
- 查看授权概览、趋势、结构、密钥状态和到期风险

授权后台数据默认保存在项目根目录 `.license/`，包括数据库和密钥文件。该目录包含敏感数据，不应提交到仓库

## 落地页

落地页位于 `apps/landing`，基于 Astro，参考 `sitepins/powerai-astro` 的页面组织方式，用于产品介绍、下载入口、官方发行版说明和支持入口

```bash
pnpm landing:dev
pnpm landing:build
```

生产环境默认请求同源接口 `/api/latest` 读取最新下载清单。部署到 Cloudflare Pages 时，需要同时部署仓库根目录的 `functions/api/latest.js`

Cloudflare Pages Function 需要配置：

- `RELEASE_MANIFEST_URL`：R2 上 `latest.json` 的访问地址

落地页支持入口使用代码中的 QQ 频道链接；如需更换，修改 `apps/landing/src/main.tsx` 中的 `qqUrl` 常量

## 版本与发布

官方发布流程和兼容注意事项见 `docs/release.md`

项目版本号由脚本同步到：

- `package.json`
- `apps/landing/package.json`
- `src-tauri/tauri.conf.json`
- `src-tauri/Cargo.toml`

```bash
pnpm version:set 0.2.0
pnpm version:check
pnpm release:check
```

发布 tag 必须与项目版本一致，例如项目版本为 `0.2.0` 时发布 `v0.2.0`

发布前需要在 GitHub Actions Secrets 中配置 Cloudflare R2：

- `CLOUDFLARE_R2_ACCOUNT_ID`
- `CLOUDFLARE_R2_ACCESS_KEY_ID`
- `CLOUDFLARE_R2_SECRET_ACCESS_KEY`
- `CLOUDFLARE_R2_BUCKET`
- `CLOUDFLARE_R2_PUBLIC_URL`

自动更新需要在 GitHub Actions Secrets 中配置：

- `TAURI_SIGNING_PRIVATE_KEY`

该私钥用于在发布构建时给自动更新包生成签名。应用内已内置对应公钥，用于校验更新包来源。没有该 Secret 时，发布构建会直接失败，避免生成无法自动更新的安装包

`CLOUDFLARE_R2_PUBLIC_URL` 必须能直接访问 `/latest-update.json` 和 `/releases/*`，否则应用无法检查或下载更新

发布：

```bash
git tag v0.2.0
git push origin v0.2.0
```

推送 `v*` tag 后会自动执行：

1. `Build Release` 构建 Linux / Windows / macOS 安装包，并上传为 1 天有效的临时 Artifacts
2. `Release` 在构建成功后下载临时 Artifacts，上传安装包和清单到 Cloudflare R2，并创建 GitHub Release 记录

如果 R2 上传或 GitHub Release 创建失败，只需要手动重跑 `Release`，填写 `Build Release run id` 和 tag，不需要重新构建安装包

安装包文件名统一为：

```text
kegel-reminder-版本-平台-架构.后缀
```

## macOS 未签名说明

当前 macOS 安装包未做开发者签名和公证。首次打开如果提示应用已损坏，可先把应用移动到“应用程序”，再执行：

```bash
xattr -cr "/Applications/Kegel Reminder.app"
```

## 已知限制

- Linux Wayland 下无法可靠枚举前台进程，白名单跳过可能不可用
- macOS 独立 Space 的全屏应用可能无法被覆盖窗口压住
- 系统级强制退出、任务管理器结束进程等不在拦截范围内
- macOS 安装包暂未签名，首次打开需要按上方命令移除隔离属性
- 授权码支持离线使用，但不包含在线吊销和自动更新授权状态

## 许可

Apache-2.0
