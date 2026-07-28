# 肛了么落地页

基于 Vite + React + Tailwind 4 的产品落地页，视觉体系参考 Pix landing（深色氛围、玻璃导航、mist 背景、reveal 动效）。

## 命令

```bash
# 仓库根目录
pnpm landing:dev     # http://127.0.0.1:17879
pnpm landing:build   # 输出到 dist-landing/
```

或在本目录：

```bash
pnpm dev
pnpm build
pnpm preview
```

## 页面

| 路径 | 说明 |
| --- | --- |
| `/` | 首页：介绍、功能、价格、下载、FAQ |
| `/purchase/` | 购买官方发行版授权 |

## 下载清单

生产环境请求同源 `/api/latest`（仓库根目录 `functions/api/latest.js` Cloudflare Pages Function）。本地开发若无该接口，会回退到线上 `https://kegel-reminder.wu-clan.cc/api/latest`。

## 构建产物

`vite.config.ts` 的 `outDir` 指向仓库根目录 `dist-landing/`。
