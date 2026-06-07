# Apps

可独立运行或构建的前端应用放在这里

## desktop

Tauri 主应用前端，负责设置页、授权页、提醒覆盖页和外观预览

0.1.0 起桌面端增加提醒统计、提醒完成反馈、提醒模板和主题预设

- 开发：`pnpm tauri:dev`
- 构建前端：`pnpm build`
- 打包桌面应用：`pnpm tauri:build`
- Vite 配置：`apps/desktop/vite.config.ts`
- 构建输出：`dist/`

## landing

产品落地页，负责产品介绍、下载入口和授权支持入口

- 开发：`pnpm landing:dev`
- 构建：`pnpm landing:build`
- 默认端口：`127.0.0.1:17879`
- Vite 配置：`apps/landing/vite.config.ts`
- 构建输出：`dist-landing/`
- 下载清单：生产环境默认读取同源 `/api/latest`，由 Cloudflare Pages Function 转发 R2 最新清单

## license-admin

本地授权管理后台前端，负责管理员登录、签发授权、管理密钥、查看授权记录和概览数据

- 开发：`pnpm admin:web:dev`
- 构建：`pnpm admin:web:build`
- 默认端口：`127.0.0.1:17878`
- Vite 配置：`apps/license-admin/vite.config.ts`
- 构建输出：`dist-license-admin/`
- API 地址：从根目录 `.env` 读取 `LICENSE_ADMIN_API_URL`，未填写时按 `LICENSE_ADMIN_API_BIND` 和 `LICENSE_ADMIN_API_PORT` 推导

license-admin 使用 Tailwind CSS 与本地 shadcn 风格组件，组件位于 `apps/license-admin/src/components/ui/`
