# 官方发布说明

这份文档面向官方维护者。官方发布需要保持现有授权、公钥、应用标识和自动更新链路稳定，以保证既有授权用户可以持续升级

## 不能随意修改的兼容锚点

除非已经设计迁移方案，否则不要修改：

- `src-tauri/src/license.rs` 中的 `PRODUCT_ID`
- `src-tauri/src/license.rs` 中的 `LICENSE_PREFIX`
- `src-tauri/src/license.rs` 中的 `PUBLIC_KEYS_B64`
- `src-tauri/tauri.conf.json` 中的 `identifier`
- `src-tauri/tauri.conf.json` 中的 updater `pubkey`
- `src-tauri/tauri.conf.json` 中的 updater endpoint
- 官方下载域名下的 `latest-update.json` 路径和 release 文件布局

这些配置关系到旧版本校验新版本、旧授权码继续可用、系统应用数据目录复用和自动更新兼容性

## 版本号

项目版本号由脚本同步到：

- `package.json`
- `apps/landing/package.json`
- `src-tauri/tauri.conf.json`
- `src-tauri/Cargo.toml`

常用命令：

```bash
pnpm version:set 0.2.0
pnpm version:check
pnpm release:check
```

发布 tag 必须与项目版本一致。例如项目版本为 `0.2.0` 时，发布 tag 应为 `v0.2.0`

## GitHub Actions Secrets

官方 release 依赖以下 secrets：

- `TAURI_SIGNING_PRIVATE_KEY`
- `CLOUDFLARE_R2_ACCOUNT_ID`
- `CLOUDFLARE_R2_ACCESS_KEY_ID`
- `CLOUDFLARE_R2_SECRET_ACCESS_KEY`
- `CLOUDFLARE_R2_BUCKET`
- `CLOUDFLARE_R2_PUBLIC_URL`

`TAURI_SIGNING_PRIVATE_KEY` 用于给自动更新包签名。客户端内置的 updater 公钥会校验这些签名。缺少该 secret 时，发布构建应失败，避免生成无法被自动更新接受的安装包

## 发布流程

发布前先运行：

```bash
pnpm release:check
```

确认无误后创建并推送 tag：

```bash
git tag v0.2.0
git push origin v0.2.0
```

推送 `v*` tag 后，工作流会执行：

1. `Dispatch Build Release` 接收 tag 并触发 repository dispatch
2. `Build Release` 在 Linux、Windows、macOS 上构建安装包和 updater artifacts
3. `Upload to R2` 下载临时 artifacts，生成 release metadata，并上传到 Cloudflare R2
4. `Create GitHub Release` 创建 GitHub Release 记录

如果 R2 上传或 GitHub Release 创建失败，可以重跑后续 release 任务，不需要重新构建安装包

## R2 和更新清单

`CLOUDFLARE_R2_PUBLIC_URL` 必须能直接访问：

- `/latest-update.json`
- `/releases/*`

落地页的 `/api/latest` 由 `functions/api/latest.js` 代理读取 `RELEASE_MANIFEST_URL`。官方部署时，`RELEASE_MANIFEST_URL` 应指向官方 R2 上的最新下载清单

## macOS 签名状态

当前 macOS 安装包未做 Apple Developer ID 签名和公证。发布说明和 README 应继续提示用户首次打开时可能需要移除隔离属性：

```bash
xattr -cr "/Applications/Kegel Reminder.app"
```

如果未来加入正式签名和公证，需要同步更新 README、release notes 和发布检查清单

## 发布后检查

发布完成后检查：

- GitHub Release 是否指向正确 tag
- R2 是否存在安装包、签名文件和更新清单
- `latest-update.json` 是否可公开访问
- 旧版本应用是否能检测到新版本
- 新安装包是否能启动并读取既有配置和授权
- macOS 未签名提示是否仍与文档一致
