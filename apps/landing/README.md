# 肛了么落地页

这里是肛了么的产品落地页，基于 Astro 构建，用于展示产品介绍、下载入口、官方发行版说明和支持入口

落地页代码参考并改造自 Sitepins 的 PowerAI Astro 模板。模板原始许可见 `apps/landing/LICENSE`

## 开发

在仓库根目录运行：

```bash
pnpm landing:dev
```

默认开发服务地址由根目录脚本和环境配置控制

## 构建

在仓库根目录运行：

```bash
pnpm landing:build
```

构建产物输出到仓库根目录 `dist-landing/`

## 下载清单

生产环境默认请求同源接口 `/api/latest` 获取最新下载清单。部署到 Cloudflare Pages 时，需要同时部署仓库根目录的 Cloudflare Pages Function：

```text
functions/api/latest.js
```

部署环境需要配置：

```text
RELEASE_MANIFEST_URL
```

该变量应指向官方或自建发布源上的下载清单。fork 或自部署版本不应复用官方发布源，除非明确希望跟随官方发行版

## 支持入口

页面中的支持入口使用代码中的 QQ 频道链接。如果 fork 或自部署，请替换为自己的支持渠道

相关配置主要位于：

```text
apps/landing/src/main.tsx
```

## 许可说明

仓库根目录代码按 Apache-2.0 开源。落地页模板来源文件保留其原始 MIT 许可声明，见 `apps/landing/LICENSE`
