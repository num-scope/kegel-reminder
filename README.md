# 提肛了吗 · kegel-reminder

跨平台桌面提醒工具：定时在所有屏幕上弹出全屏置顶覆盖窗口，提醒你做凯格尔运动（提肛），倒计时结束后自动关闭

支持 Windows / macOS / Linux，基于 Tauri 2 + React + TypeScript

## 功能

- 提醒间隔：30 分钟 – 2 小时
- 单次倒计时：30 – 300 秒，超过 2 分钟会提示强度偏高
- 自定义提示文字、文字颜色和背景（纯色或本地图片）
- 多屏全屏覆盖，倒计时结束前阻止常见关闭操作
- 托盘常驻：打开设置、立即触发、暂停/恢复、退出
- 白名单：前台进程命中时跳过本轮提醒
- 开机自启、静默启动、亮色/暗色/跟随系统主题
- 7 天全功能试用，支持离线 License Key 激活

> ⚠️ 高强度训练可能引起不适，请量力而行

## 开发

准备环境：Node.js、pnpm、Rust，以及对应平台的 Tauri 系统依赖

```bash
pnpm install
pnpm tauri:dev
```

常用命令：

```bash
pnpm format               # 格式化前端与后端代码
pnpm check                # 检查格式、Lint、前端构建和后端编译
pnpm admin:web:dev        # 授权后台前端服务
pnpm admin:web:build      # 构建授权后台前端
pnpm admin:server:dev     # 授权后台后端服务
pnpm admin:server:build   # 构建授权后台后端
pnpm tauri:dev            # 启动桌面应用开发模式
pnpm tauri:build          # 当前平台打包
pnpm tauri icon path.png  # 生成桌面端图标
```

## 授权

本地授权管理后台分为前端服务和后端服务，需要开两个终端：

```bash
pnpm admin:server:dev
pnpm admin:web:dev
```

首次打开授权后台会创建管理员账号，之后使用管理员账号登录

前端默认地址为 `http://127.0.0.1:17878`，后端默认地址为 `http://127.0.0.1:17877`

授权后台配置使用根目录 `.env`，可参考 `.env.example`

```bash
cp .env.example .env
```

常用配置：

- `LICENSE_ADMIN_API_BIND`：后端监听地址
- `LICENSE_ADMIN_API_PORT`：后端端口
- `LICENSE_ADMIN_WEB_HOST`：前端开发服务监听地址
- `LICENSE_ADMIN_WEB_PORT`：前端开发服务端口
- `LICENSE_ADMIN_LOG_LEVEL`：后端日志级别，支持 `debug` / `info` / `warn` / `error` / `silent`
- `LICENSE_ADMIN_GORM_LOG_LEVEL`：数据库日志级别，支持 `debug` / `info` / `warn` / `error` / `silent`
- `LICENSE_ADMIN_API_URL`：前端请求 API 的地址，不填时按后端监听地址推导

授权后台可生成 License Key、管理签名密钥、搜索授权记录和查看授权数据分析

## 版本与发布

项目版本号统一由脚本同步到 `package.json`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`

```bash
pnpm version:set 0.2.0
pnpm version:check
pnpm release:check
```

发布 tag 必须与项目版本一致，例如项目版本为 `0.2.0` 时只能发布 `v0.2.0`

发布前需要在 GitHub Actions Secrets 中配置 Cloudflare R2：

- `CLOUDFLARE_R2_ACCOUNT_ID`
- `CLOUDFLARE_R2_ACCESS_KEY_ID`
- `CLOUDFLARE_R2_SECRET_ACCESS_KEY`
- `CLOUDFLARE_R2_BUCKET`
- `CLOUDFLARE_R2_PUBLIC_URL`

发布：

```bash
git tag v0.2.0
git push origin v0.2.0
```

推送 `v*` tag 后会自动执行完整发布链路：

- `Build Release`：构建 Linux / Windows / macOS 安装包，并上传为临时 Artifacts
- `Release`：构建成功后自动上传安装包到 Cloudflare R2，并创建 GitHub Release 记录

如果 R2 上传或 GitHub Release 创建失败，只需要手动重跑 `Release`，填写 `Build Release run id` 和 tag，不需要重新构建安装包
安装包文件名统一为 `kegel-reminder-版本-平台-架构.后缀`

macOS 安装包暂未签名，首次打开如果提示应用已损坏，可先把应用移动到“应用程序”，再执行：

```bash
xattr -cr "/Applications/Kegel Reminder.app"
```

当前版本未集成自动更新，新版本需要重新下载安装包覆盖安装

## 配置文件

- macOS：`~/Library/Application Support/com.wu-clan.kegel-reminder/config.json`
- Linux：`~/.config/com.wu-clan.kegel-reminder/config.json`
- Windows：`%APPDATA%\com.wu-clan.kegel-reminder\config.json`
- 授权信息同目录保存为 `license.json`

## 已知限制

- Linux Wayland 下无法可靠枚举前台进程，白名单跳过可能不可用
- macOS 独立 Space 的全屏应用可能无法被覆盖窗口压住
- 系统级强制退出、任务管理器结束进程等不在拦截范围内
- macOS 安装包暂未签名，首次打开需要按上方命令移除隔离属性
- License Key 支持离线使用，但不包含在线吊销和自动更新授权状态

## 许可

MIT
