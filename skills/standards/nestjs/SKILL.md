---
name: NestJS 后端规范
description: 开发 NestJS / TypeScript 后端时加载。技术栈、OIDC 认证与 RBAC 授权、Prisma、模块分层、DTO 校验、异常处理
---

# NestJS 后端规范

## 技术栈

- **框架**: NestJS 12 + TypeScript 6（2026-11-24 官网基线；TS 7 无 compiler API 不兼容 Nest CLI，见踩坑记录 #14）
- **ORM**: Prisma 7（官网方案：`prisma-client` generator + `output = "../src/generated/prisma"` + `moduleFormat = "cjs"`，兼容 CommonJS；driver adapter `@prisma/adapter-pg`；连接串与迁移配置在 `prisma7.config.ts`；生成物不入库）
- **数据库**: PostgreSQL + pgvector（单库兼顾关系数据与向量检索；向量访问封装成 `VectorStore` 接口，将来可换 Qdrant）
- **API**: RESTful（`@nestjs/swagger` 文档）
- **认证**: NestJS 官方 **`@nestjs/authentication`**（0.1.x，官网基线）——密码/email/2FA/magic link/session/access+refresh token/API key/Google OIDC，状态存自己的 PostgreSQL，**不用外部 IdP**
- **授权**: NestJS 官方 **`@nestjs/authorization`**——`@Policy()` 策略类 + `@Can()` 接口守卫

## 认证与授权分层（2026-11-24 ego 深挖官网后定案）

**前提修正**：早前用 Authentik 的判断已被推翻——官方包已覆盖全部认证能力，状态存自己的库、用户模型自己定义、多平台共用一个 server 天然共享登录态，不需要外部 IdP。

- **认证（你是谁）**：`@nestjs/authentication`。`AuthenticationModule.forRoot({ accessToken, ... })` + 自定义 `JwtBearerProvider`（`validate(claims)` 从我们 UsersRepository 按 sub 查用户）。`@Public()` 豁免、`@Authenticate()` 改要求、`@CurrentUser()` 读用户、`AuthenticationContext` 在 handler 任意层读当前用户
- **授权（你能干什么）**：`@nestjs/authorization`。`@Policy()` 类里每条 ability 是 `(user, ...args) => boolean`，`before()` hook 放行 admin；路由用 `@Can(Policy, 'ability')` 声明，服务内用 `AuthorizationService.can()/authorize()`。**没有 `@Can()` / `@Can.Anyone()` / `@Public()` 的路由会被 AuthorizationGuard 拒绝**（默认拒绝）
- **单一 server 服务**：各业务域都是同一 NestJS server 的 module（`auth / users / roles / permissions / files / audit / logs` 等），不拆多服务；共享同一 PostgreSQL 实例

### 官方认证包要点（官网一手）

- **store 契约 6 类**：sessions / refreshTokens / mfa / magicLinks / oidcStates / emailTokens。`NODE_ENV=production` 且配置了对应功能却没有 store → 启动失败；`allowInMemoryStorage: true` 仅开发用
- **原子性**：`touchSession`/`deleteSession`/`markRefreshTokenUsed` 等必须是单条条件 UPDATE/DELETE（不能读后写），官方 contract tests 用 `concurrent: true` 在 PostgreSQL 上验证
- **Google OIDC**：`oidc.providers: { google: google({ clientId, clientSecret }) }`；回调 URI 注册到 Google Cloud；生产配 `APP_URL`
- **OIDC 配置**：第三方 OIDC 的 issuer/clientId/clientSecret 从 `ConfigService` / 环境变量读取；单租户部署不按租户动态读取
- **微信**：非标准 OIDC，需自定义 provider（框架留口子）
- **生产清单**：HTTPS（session cookie Secure）、真实 SMTP、`app.enableCsrfProtection()`、`session.trustedOrigins`、密钥进 secret manager、scrypt 内存规划（默认 128MiB/次）、throttler 用 Redis 共享存储
- **多平台共享用户库**：每个应用的 mfa / accessToken 配置必须一致，否则一个平台开了 2FA、另一个能纯密码登录

### 部署级 RBAC（单租户）

- **模型**：`User ─< UserRole >─ Role ─< RolePermission >─ Permission`；角色与权限点都是部署级，没有 `tenantId` / 租户上下文；多客户隔离采用一个客户一套部署。
- **权限校验**：接口用 `@RequirePermission(PERMISSIONS.xxx)` 声明所需权限点（可传多个，全部满足）；`PermissionsGuard` 读取当前用户所有角色的权限并集；内置 `admin` 角色视为拥有全部权限（`["*"]`）。
- **默认拒绝**：没有 `@Can()` / `@Can.Anyone()` / `@Public()` 声明的路由会被 AuthorizationGuard 拒绝；`@Public()` 跳过认证，`@Can.Anyone()` 表示已登录即可访问。
- **即时生效**：权限变更在下次请求读取数据库时生效，不依赖 token claim；权限点目录由 seed/迁移维护，接口只读。
- 小程序是补充入口：`wx.login → openid → 官方认证包签 JWT`，身份统一但登录态独立（平台限制），主干复用同一套授权

## 开发规范

- **数据库迁移**：改 schema 后用 `db:migrate -- --name <语义名>` 生成 SQL 迁移文件，review 后入库；部署用 `db:deploy`（幂等）；生产禁止 `db push`。结构变更走 migrate、初始数据走 seed，边界见项目 `docs/guides/database-conventions.md`。
- **表字段约定**：业务表 `id`（uuid）+ `createdAt` + `updatedAt`（`@db.Timestamptz(3)`），关联表联合主键不加 `id`，`deletedAt` 按需；`pnpm schema:check` 校验，详见 `docs/guides/database-conventions.md`。
- **日志/traceId**：统一走 `apps/server/src/logging/`（pino + nestjs-pino）；所有响应头带 `X-Trace-Id` / `traceparent`，错误体带 `traceId`；请求/响应体日志需脱敏与截断（`LOG_HTTP_BODY` 控制），规范见 `docs/guides/logging-and-tracing.md`。查询走 `apps/server/src/logs/`（Loki），管理端日志页 `/observability/logs`。
- **审计日志**：关键写操作加 `@Audit({ action, resource })`（`apps/server/src/audit/`）；`audit_logs` 为 append-only，禁止 UPDATE/DELETE；登录成功/失败在 `CredentialsService` 手动记录；查询 `/api/audit-logs`（需要 `audit:read`）。
- **链路追踪**：`apps/server/src/tracing.ts`（OTel → Tempo，OTLP 47114）；Nest NodeAdapter 下**不要依赖 HTTP 入站插桩**，server span 由 `TraceMiddleware` 创建；`instrumentation-nestjs-core` 必须关闭（不支持 Nest 12）。

- **中间件通配路由**：Nest 12 禁用裸 `*`；`forRoutes("*")` 叠加全局前缀会变成 `/api/*`，触发 `LegacyRouteConverter` 警告。用命名通配 `forRoutes("{*splat}")` 覆盖全部路径（官方 Middleware → Route wildcards，见踩坑记录 #25）。
- 模块按领域拆分：`<feature>/<feature>.module.ts | .controller.ts | .service.ts | dto/ | repositories/`；源码目录不写 README，完整目录模板与构件放置见 `docs/guides/server-module-architecture.md`
- **构件放置**：Controller/Service/Repository 放模块内；Middleware/Filter/Pipe/Guard/Interceptor/自定义装饰器能局部就放模块内，跨模块复用的才放 `src/common/`；DTO 放 `<feature>/dto/`，跨模块复用放 `src/dto/`
- 使用 Prisma Schema 定义数据模型，通过 `prisma generate` 同步类型（生成物在 `src/generated/prisma`，随应用编译）
- **schema 多文件组织**：主文件 `prisma/schema.prisma` 只放 generator/datasource/enum；模型按领域拆到 `prisma/models/*.prisma`（user/rbac/file/audit）。**`prisma.config.ts` 的 `schema` 必须指向目录 `"prisma"`（不是文件）**，否则 models/ 下的模型被静默忽略（Prisma 7 官方坑，见踩坑记录 #21）。跨文件关系无需 import，Prisma 自动合并；换组织方式后跑 `prisma migrate status` 确认无新迁移
- 服务内从 `../generated/prisma/client` 导入 `PrismaClient`，构造时传 driver adapter；不要再写 `@prisma/client` 导入或 schema 里的 `url = env(...)`
- Controller 只做参数校验和路由转发，业务逻辑放在 Service 层；Controller 返回 response DTO，不直接返回 Prisma 实体
- 使用 `class-validator` + `class-transformer` 做 DTO 校验；入参 DTO 与出参 DTO 分开，字段加 `@ApiProperty`
- **Swagger 契约**：每个方法 `@ApiOperation` + 成功响应 `@ApiOkResponse`/`@ApiCreatedResponse`（必须带 `type`），错误响应用共享 `ErrorResponseDto`；改完接口运行 `pnpm api:generate`
- **权限守卫**：受保护 controller 加 `@UseGuards(PermissionsGuard)`，方法/类加 `@RequirePermission(PERMISSIONS.xxx)`；单租户部署没有 `/t/:tenantId` 路由，也不使用租户成员/事务拦截器。
- 全局异常过滤器统一处理错误响应格式（引入后放 `src/common/filters/`）

## 错误处理

- **禁止在控制器中使用 `res.status().json()` 手动返回错误**，必须抛出 `HttpException` 子类（如 `NotFoundException` / `BadRequestException`）或自定义子类
- 异常响应由全局异常过滤器统一格式化；不要把堆栈/内部细节透出给客户端
- API 层使用 Nest `HttpException`，配合正确的 `HttpStatus`
- 控制器中避免抛出原始 Error，应该包装后返回有意义信息
