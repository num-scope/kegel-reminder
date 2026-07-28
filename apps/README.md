# Apps

这里放桌面前端、产品落地页和授权后台前端

## desktop

Tauri 主应用前端，负责设置页、授权页、提醒覆盖页、屏保预览和自动更新交互

- 开发：`pnpm tauri:dev`
- 构建前端：`pnpm build`
- 打包桌面应用：`pnpm tauri:build`
- Vite 配置：`apps/desktop/vite.config.ts`
- 构建输出：`dist/`

主要能力：

- 提醒间隔、倒计时、工作时段、白名单和通用设置
- 提醒屏保预设、自定义图片、文字颜色和倒计时样式
- 授权激活、试用状态和机器码展示
- 提醒完成统计和手动重置
- 自动检查更新、下载更新、安装完成后手动重启

## landing

产品落地页，负责产品介绍、下载入口、购买说明和授权支持入口

- 开发：`pnpm landing:dev`
- 构建：`pnpm landing:build`
- 默认端口：`127.0.0.1:17879`
- Vite 配置：`apps/landing/vite.config.ts`
- 构建输出：`dist-landing/`

生产环境默认读取同源 `/api/latest`，由 Cloudflare Pages Function 返回最新下载清单。部署时需要同时部署仓库根目录的 `functions/api/latest.js`

购买和支持入口使用 `apps/landing/src/lib/site.ts` 中的常量；购买页路径为 `/purchase/`

## license-admin

授权后台前端，负责管理员登录、签发授权、管理密钥、查看授权记录和概览数据

- 开发：`pnpm admin:web:dev`
- 构建：`pnpm admin:web:build`
- 默认端口：`127.0.0.1:17878`
- Vite 配置：`apps/license-admin/vite.config.ts`
- 构建输出：`dist-license-admin/`

API 地址从根目录 `.env` 读取 `LICENSE_ADMIN_API_URL`，未填写时按 `LICENSE_ADMIN_API_BIND` 和 `LICENSE_ADMIN_API_PORT` 推导

license-admin 使用 Tailwind CSS 与本地 shadcn 风格组件，组件位于 `apps/license-admin/src/components/ui/`
