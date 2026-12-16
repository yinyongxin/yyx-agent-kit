# server — NestJS 后端

## 职责

REST API + 单租户部署级 RBAC + 认证授权（浏览器 Cookie SSO / CLI・移动端 Bearer + refresh token）。端口 `47100`，路由前缀 `/${APP_NAME}/api`（模板默认 `/starter/api`）。

## 目录

| 路径 | 作用 |
| --- | --- |
| `src/main.ts` | 启动：加载 env、全局前缀/管道、Swagger、listen（配置从 `ConfigService` 取） |
| `src/app.module.ts` | 根模块：装配 Config / Prisma / Redis / Auth / Users / Roles / Permissions / Files / Audit / Logs / Logging，注册全局限流守卫 |
| `src/config/` | `@nestjs/config`：命名空间配置、启动时 env 校验 |
| `src/dev/` | 本地开发导航页 `/starter/api/dev`（仅非生产环境注册） |
| `src/common/` | 跨模块共享构件（filters / guards / interceptors / pipes / decorators / middleware） |
| `src/dto/` | 跨模块共享 DTO（错误响应、分页等） |
| `src/swagger.ts` | OpenAPI 文档构建（main 与导出脚本共用） |
| `src/prisma/` | Prisma Client 封装与数据访问基础设施 |
| `src/logging/` | pino 请求日志、traceId/响应头、请求响应体脱敏、全局异常过滤器 |
| `src/auth/` | 登录、Cookie SSO 页面、JWT / refresh token、会话与守卫、登录失败锁定 |
| `src/redis/` | Redis 连接封装（登录限流 / 共享缓存，fail-open） |
| `src/users/` | 部署成员管理（`/users`）、当前用户 `/me`、会话、头像/背景资产 |
| `src/roles/` | 部署级角色 CRUD 与权限分配（`/roles`） |
| `src/permissions/` | 权限点只读查询（`/permissions`） |
| `src/files/` | 文件上传 / 下载 / 删除（`/files`），元数据 + `FileStorage` |
| `src/audit/` | `@Audit` 审计、`audit_logs`（append-only）、查询接口 |
| `src/logs/` | 只读 Loki 日志查询接口（`/logs`、`/logs/stats`） |
| `prisma/` | schema、models、migrations、seed |
| `scripts/` | 一次性脚本（`export-openapi.ts`） |
| `test/` | 接口与数据库验收脚本 |

**新增业务模块的目录与分层规范见 [docs/guides/server-module-architecture.md](../../docs/guides/server-module-architecture.md)。**

## 常用命令

```bash
pnpm --filter @starter/server dev              # 开发
pnpm --filter @starter/server build            # 编译
pnpm --filter @starter/server start            # 运行 dist
pnpm --filter @starter/server typecheck
pnpm --filter @starter/server schema:check     # 模型字段约定（id / 时间戳 / timestamptz）
pnpm --filter @starter/server prisma:generate
pnpm --filter @starter/server db:migrate -- --name <语义名>
pnpm --filter @starter/server db:deploy        # 应用迁移（MIGRATE_DATABASE_URL）
pnpm --filter @starter/server db:seed          # 初始化角色、权限点、管理员
pnpm --filter @starter/server db:reset         # 本地清库并重放迁移（危险）
pnpm --filter @starter/server swagger:export   # 导出 OpenAPI 给 packages/api
```

测试脚本按模块提供：`test:users`、`test:roles`、`test:permissions`、`test:authz`、`test:profile`、`test:refresh`、`test:cookie`、`test:throttle`、`test:rate-limit`、`test:sessions`、`test:files`、`test:assets`、`test:logs`、`test:traces`、`test:generated`（均通过 `pnpm --filter @starter/server <script>` 运行）。

## 关联

- 模块目录、构件放置、接口与 DTO 规范：[`docs/guides/server-module-architecture.md`](../../docs/guides/server-module-architecture.md)
- 身份、权限模型与 Cookie SSO：[`docs/guides/identity-model.md`](../../docs/guides/identity-model.md)
- 数据库字段与迁移约定：[`docs/guides/database-conventions.md`](../../docs/guides/database-conventions.md)

## 维护要求

- 接口变更后运行 `pnpm api:generate`，同步 `packages/api/openapi.json`。
- 改 `prisma/models/*.prisma` 后运行 `pnpm --filter @starter/server schema:check`；结构变更走 `db:migrate` + review SQL，禁止用 `db push` 用于正式开发。
