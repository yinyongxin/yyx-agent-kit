# 化妆师预约 · 需求交付物

> 产品：妆点新娘妆工作室预约（单租户，一套系统服务一个工作室）。
> 代码落点：`apps/miniprogram`（微信原生 + Skyline + 自研组件）、`apps/admin`（桌面后台）、`apps/server`。

## 职责

本目录是这条需求**唯一的事实源**：产品范围、页面行为、订单状态与金额口径、字段与库表。
代码与文档冲突时以文档为准，反向改代码；文档之间冲突时，按下面「口径优先级」判断。

## 文件索引

| 文件 | 内容 | 状态 |
| --- | --- | --- |
| [`PRD.md`](PRD.md) | MVP 范围、角色、核心流程、默认业务规则、数据模型、支付 | 有效（§2 角色表已于 2026-12-07 同步） |
| [`FUNCTIONAL-DESIGN.md`](FUNCTIONAL-DESIGN.md) | 信息架构、逐页行为、边界态、权限点、埋点、验收补充 | 有效（§4 标注为 5 态 MVP 子集，全量以状态机为准） |
| [`ORDER-STATE-MACHINE.md`](ORDER-STATE-MACHINE.md) | **开发合同**：9 主状态 + 退款 7 态、迁移条件、金额公式、超时任务、行业惯例定值 | 有效，状态口径以此为准 |
| [`FIELD-DICTIONARY.md`](FIELD-DICTIONARY.md) | 字段字典：snake_case / camelCase 对照、类型、可空、脱敏、TS 类型骨架 | 有效 |
| [`DESIGN.md`](DESIGN.md) | Penpot v1 六屏设计说明与 token（早期基线，已被 Ardot 稿覆盖） | 历史参考 |
| `design/` | Penpot 六屏导出图（`0*.png`） | 历史参考 |
| `moodboard/`、`references/` | 视觉参考板与采集记录（Dribbble / Behance / Mobbin） | 参考，不约束实现 |

## 口径优先级（冲突时按序）

1. `ORDER-STATE-MACHINE.md`：状态值、迁移、金额公式、超时与兜底。**唯一**。
2. `FIELD-DICTIONARY.md`：字段名与类型；与状态机冲突时状态机优先。
3. `PRD.md` / `FUNCTIONAL-DESIGN.md`：范围与页面行为。
4. `DESIGN.md` 与 `design/`：视觉基线，已被 Ardot 稿（390×844，91 屏）取代。

## 已定决策（2026-12-07）

- **主理人端进小程序分包**，不依赖桌面后台：主包 = 顾客端，分包 = 主理人端，悬浮 tabBar（`apps/miniprogram/src/components/float-tab-bar`）按 `role` 渲染不同项。
  理由：主理人接单、确认档期、看收入都在手机上发生，回到电脑处理急单不现实。
  `apps/admin` 保留为桌面后台（服务维护、档期规则、客户明细、退款审核等重操作）。
- **状态机为 9 主状态 + 退款独立 7 态**，退款状态不是订单状态，列表只能筛「已取消」。
- 退款两条路径刻意分开：提前取消走审核（可驳回），服务中取消自动结算无审核。

## 待同步（文档滞后于决策，改代码前先改这里）

| # | 位置 | 现状 | 应改为 |
| --- | --- | --- | --- |
| 1 | `PRD.md` §3 范围 | 管理端功能清单写在 admin 名下 | 标注每项落在分包还是 admin |
| 2 | `PRD.md` §6 数据模型 | 无 `reschedule*` / `trial*` / `refundStatus` / `orderNo` | 按字段字典补 |
| 3 | `PRD.md` §5 业务规则 | 改期「MVP 不支持」 | 已支持自助改期（1 次、提前 3 天、主理人审核） |

> 2026-12-07 已同步：`PRD.md` §2 角色表（主理人 → 分包 / admin 仅重操作）、`FUNCTIONAL-DESIGN.md` §4
> 状态机标注「MVP 5 态子集，全量见 `ORDER-STATE-MACHINE.md`」。

## 与代码的同步要求

- 新增/修改状态、金额公式：先改 `ORDER-STATE-MACHINE.md`，再改 `packages/shared` 里的枚举与 `apps/server` 的状态迁移。
- 新增字段：先改 `FIELD-DICTIONARY.md`，再改 Prisma model 与 `packages/shared` 类型，最后改 `packages/api` 生成物。
- 新增接口：路由常量先进 `packages/shared` 的 `API_ROUTES`，controller 与 api 层都引用它。
- 页面级行为（空态、边界态、文案口径）以 `FUNCTIONAL-DESIGN.md` 为准；视觉以 Ardot 稿为准，落码前核对节点数据而不是截图目测。
