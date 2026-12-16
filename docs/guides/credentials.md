# 本地开发默认凭据

模板 (`templates/base`) 项目自包含 Docker 环境的**本地开发默认值**。生产部署前**全部必须修改**，修改点见文末。

## 服务访问

| 服务 | 地址 | 账号 | 密码 |
| --- | --- | --- | --- |
| PostgreSQL（bootstrap superuser，仅建库/迁移用） | `localhost:54732` | `app` | `app_dev_pwd` |
| PostgreSQL（应用连接，非 superuser） | `localhost:54732` | `app_rw` | `app_rw_pwd_2026` |
| Redis（限流共享存储） | `localhost:46379` | - | `app_redis_pwd` |
| Penpot（独立 `tools/penpot`） | `http://localhost:9001` | `dev@penpot.local` | `penpot_dev_pwd_2026` |
| Grafana（可观测性） | `http://localhost:47111` | `admin` | `starter_grafana_2026` |
| 应用登录（部署管理员） | `POST http://localhost:47100/starter/api/auth/sign-in` | `admin@example.com` | `seed_pwd_2026` |

> 单租户部署：部署管理员由 `db:seed` 创建（内置 `admin` 角色）；邮箱/显示名/密码可用 `SEED_USER_EMAIL` / `SEED_USER_DISPLAY_NAME` / `SEED_USER_PASSWORD` 覆盖。不再创建默认租户或演示账号。

> 以上账号密码会在开发导航页 `http://localhost:47100/starter/api/dev#services` 的「本地凭据」卡片统一展示（点击值可复制）；该页仅开发环境注册，生产返回 404。

> Penpot 账号由官方 CLI 创建：`docker exec yyx-penpot-backend python3 manage.py create-profile -n "Dev User" -e dev@penpot.local -p penpot_dev_pwd_2026 --skip-tutorial --skip-walkthrough`。本地 compose 带 `disable-email-verification`，不需要验证邮件。

> 认证/授权由 NestJS 官方包 `@nestjs/authentication` + `@nestjs/authorization` 实现，**没有独立 IdP 容器**。浏览器使用 httpOnly Cookie SSO，CLI / 移动端 / 测试使用 Bearer + refresh token。

## 初始化步骤

1. `cp .env.example .env`（模板仓库里 `.env` 不提交）；`DATABASE_URL` 用 `app_rw`，`MIGRATE_DATABASE_URL` 用 bootstrap 账号（迁移/`migrate dev` 影子库需要）。
2. `docker compose up -d`（PostgreSQL + pgvector + Redis）；Penpot 单独启动：`pwsh -NoProfile -File tools/penpot/start.ps1`。
3. `pnpm --filter @starter/server prisma:generate`、`db:deploy`（按迁移文件建表）、`db:seed`（内置角色 / 权限点 / 管理员）。
4. `pnpm dev:server` / `pnpm dev:admin` 启动。

> **改了 `.env`（尤其 JWT_SECRET）必须重启服务**——env 在进程启动时读取，nest watch 只监听 TS 文件变化，不会因 .env 改动重启。

## 生产必改清单

| 项 | 说明 |
| --- | --- |
| `JWT_SECRET` | 至少 32 字节（`openssl rand -base64 32`）；官方包 HS256 强校验，短了启动失败 |
| `POSTGRES_PASSWORD` / `REDIS_PASSWORD` | 各服务密码 |
| `app_rw` 密码（`docker/init-db.sql` 与 `DATABASE_URL`） | 非 superuser、最小权限；改密码时两处同步 |
| Penpot 密钥 / 账号 | 在 `tools/penpot/.env` 修改 `PENPOT_SECRET_KEY` / `PENPOT_DB_PASSWORD`；默认账号 `dev@penpot.local`，公网部署必须全部修改 |
| `accessToken.issuer` / `audience` | 按实际域名/应用设置（在 `auth.module.ts`） |
| 注册 6 个 store | 生产 `NODE_ENV=production` 下，官方包要求 sessions/refreshTokens/mfa/magicLinks/oidcStates/emailTokens 的 store，否则启动失败；见官网 `The store contract` |
| Google OAuth | `.env` 填 `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`，配置 `oidc.providers` |
| SMTP | `SMTP_URL` 用真实邮件服务（开发 LogMailTransport 只打日志） |
| HTTPS + CSRF | session cookie 是 Secure；`app.enableCsrfProtection()`；配置 `session.trustedOrigins` |
| 微信扫码 | 非标准 OIDC，需自定义 provider（框架留口子） |
| 管理端生产 URL | `AUTH_COOKIE_DOMAIN` 与 `returnTo` 白名单按实际域名配置 |

> 不要在文档 / 提交里写生产密钥。本文件只有本地 dev 默认值。
