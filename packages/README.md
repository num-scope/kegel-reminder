# Packages

这里放授权后台服务和后续可复用模块

## license-admin-server

授权后台 Go API 服务，负责管理员登录、密钥管理、License 签发、授权记录分页查询和授权数据概览

技术栈：

- Go 1.23+
- Gin
- GORM
- SQLite
- Viper
- Zap

常用命令：

```bash
pnpm admin:server:dev     # 启动服务
pnpm admin:server:build   # 构建到 dist-license-admin/license-admin-server
```

服务从根目录 `.env` 读取配置：

- `LICENSE_ADMIN_API_BIND`
- `LICENSE_ADMIN_API_PORT`
- `LICENSE_ADMIN_LOG_LEVEL`
- `LICENSE_ADMIN_GORM_LOG_LEVEL`

默认数据目录为项目根目录 `.license/`，包含：

```text
.license/
  license-admin.sqlite
  keys/
```

`.license/` 包含授权记录和签名密钥，属于敏感本地数据，不应提交到仓库

主要目录：

```text
packages/license-admin-server/
  api/                 路由注册和 HTTP handler
  cmd/server/          服务入口
  config/              配置和路径解析
  database/            数据库连接、迁移和 GORM 日志
  internal/dao/        数据访问
  internal/dto/        请求和响应结构
  internal/middleware/ 中间件
  internal/model/      GORM 模型
  internal/service/    业务逻辑
  internal/utils/      签名、时间、ID、公钥同步等工具
  pkg/logger/          日志封装
  pkg/response/        统一响应封装
```
