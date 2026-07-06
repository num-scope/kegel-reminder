# Fork 和自构建指南

本项目源码按 Apache-2.0 开放。你可以 fork、修改、构建和自部署。官方发行版会继续保留授权校验和官方自动更新配置，以兼容既有授权用户

这份文档说明 fork 维护者通常需要替换哪些配置，避免自己的构建继续使用官方发行渠道

## 推荐修改项

发布自己的 fork 前，建议替换：

- 应用名称和展示文案
- 应用图标和品牌资产
- Tauri `identifier`
- 授权签名公钥
- Tauri updater endpoint 和 updater pubkey
- 官网、支持入口、GitHub 主页、QQ 频道等外链
- Cloudflare Pages Function 的更新清单地址

如果只是本地自用，可以按需修改，不需要完整替换品牌和发布配置

## 授权公钥

官方构建使用内置官方授权公钥，以保证既有授权码继续有效。相关配置位于：

- `src-tauri/src/license.rs`

重点常量：

- `PRODUCT_ID`
- `LICENSE_PREFIX`
- `PUBLIC_KEYS_B64`

fork 如果要签发自己的授权码，应使用授权后台生成自己的密钥对，并把客户端里的公钥替换成自己的公钥。不要提交私钥，私钥应只保存在你的本地或安全的发布环境中

## 授权后台密钥

授权后台默认把数据库和密钥保存在项目根目录 `.license/`：

```text
.license/
  license-admin.sqlite
  keys/
    main.private.pem
    main.public.pem
```

`.license/` 已被 `.gitignore` 忽略。发布 fork 或开源仓库前，请确认它没有出现在 Git 历史、构建产物、压缩包或日志中

## 自动更新

官方自动更新配置位于：

- `src-tauri/tauri.conf.json`

重点字段：

- `plugins.updater.endpoints`
- `plugins.updater.pubkey`
- `bundle.createUpdaterArtifacts`

如果你发布自己的构建，应生成自己的 Tauri updater signing key，并替换 updater 公钥和更新地址。不要让你的 fork 继续请求官方更新清单，否则用户可能收到不匹配的官方更新包

## 品牌和外链

桌面端关于页和外链白名单分散在：

- `apps/desktop/src/pages/Settings.tsx`
- `src-tauri/src/lib.rs`

常见需要替换的内容：

- 官方网站
- 支持入口
- GitHub 主页
- QQ 频道或其他社群链接

`src-tauri/src/lib.rs` 会限制允许打开的外链。新增或替换外链时，需要同步更新白名单

## 落地页和下载清单

落地页位于：

- `apps/landing`

Cloudflare Pages Function 位于：

- `functions/api/latest.js`

部署落地页时，需要配置环境变量：

- `RELEASE_MANIFEST_URL`

该变量应指向你的下载清单，而不是官方下载清单

## 不建议复用的官方配置

发布自己的 fork 时，不建议复用：

- 官方应用名称和图标
- 官方网站、QQ 频道和下载域名
- 官方 updater endpoint
- 官方 updater signing key
- 官方授权后台私钥
- 官方 GitHub Release 作为你的下载渠道

这样可以避免用户误以为修改版是官方发行版，也能避免第三方构建收到不兼容的官方更新
