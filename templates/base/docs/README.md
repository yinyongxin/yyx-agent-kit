# 文档地图

`docs/` 存放常设规范与需求交付物。

| 想做什么 | 去哪 |
| --- | --- |
| 看工程约定 | [`AGENTS.md`](../AGENTS.md) |
| 查数据库字段与迁移约定 | [guides/database-conventions.md](guides/database-conventions.md) |
| 查身份与权限模型 | [guides/identity-model.md](guides/identity-model.md) |
| 查日志与链路追踪约定 | [guides/logging-conventions.md](guides/logging-conventions.md)、[guides/logging-and-tracing.md](guides/logging-and-tracing.md) |
| 看后端模块目录与接口规范 | [guides/server-module-architecture.md](guides/server-module-architecture.md) |
| 看需求交付物 | `deliverables/<slug>/`，按阶段编号文件判断进度 |

## 目录约定

```text
docs/
├── README.md              本文：文档地图 + 需求索引
├── guides/                常设规范与说明
└── deliverables/          需求交付物
    └── <slug>/            目录名 YYYYMMDD-kebab-case
        ├── 01-prd.md / 01-wireframe.md / 01-interaction.md / 01-design.md（涉及 UI）
        ├── 02-tech-design.md
        ├── 03-dev-log.md
        ├── 04-code-review.md
        ├── 05-test-plan.md / 05-test-report.md / 05-visual-check.md
        └── 06-record.md
```

## 需求索引

| 需求 | 状态 | 更新日期 | 入口 |
| --- | --- | --- | --- |
