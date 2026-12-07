# apps/miniprogram · 顾客侧微信小程序

> 微信原生 + Skyline(`glass-easel`) + **自研组件**（不引 TDesign 等 UI 库）。
> 设计输入：`docs/deliverables/makeup-booking/`（PRD / 功能设计 / 九屏设计稿）。

## 职责

- 承载双端：主包 = 顾客端（浏览服务 → 选档期 → 填信息 → 付定金 → 查订单 → 取消/退款）；
  分包 = 主理人端（工作台、接单确认、档期、收入提现、作品集），悬浮 tabBar（`components/float-tab-bar`）按登录返回的 `role` 渲染不同项。
- 主理人重操作仍在 `apps/admin`：服务维护、档期规则、客户明细、退款审核。
  （2026-12-07 决定，见 `docs/deliverables/makeup-booking/README.md`「已定决策」）

> 分包的坑：每个 tab 页 `onShow` 里要手动 `getTabBar().setData({ selected })`，否则切换后选中态会错。
> 分包页面不能作为 tab 页直接入口，tabBar 只能指向主包页面。

## 目录

```text
apps/miniprogram/
├── project.config.json    开发者工具工程配置，miniprogramRoot 指向 src/
├── tsconfig.json          继承 ../../tsconfig.base.json，types 用 miniprogram-api-typings
├── typings/index.d.ts     全局类型（IAppOption 等）
├── scripts/verify.js      静态自检，见下文
└── src/                   ← 小程序包根目录
    ├── app.json / app.ts / app.wxss / sitemap.json
    ├── pages/             页面（四件套：json/wxml/wxss/ts）
    ├── components/        自研组件（三件套 + "component": true）
    ├── utils/             无 UI 的工具（导航栏尺寸、跳转）
    └── assets/            图片与图标，**当前是占位图**（灰底带中文标签），上线前换真图
```

## TS 与编译（2026-12-07 踩过）

小程序运行时不认 `.ts`，靠 `project.config.json` 的 `setting.useCompilerPlugins: ["typescript"]`
让开发者工具调 tsc 转译。关掉它的后果不是报错，而是**整页降级渲染**：

- `appservice` 启动失败（`未找到 pages/home/index.js`），`Page()/Component()` 从未注册；
- 静态 WXML 照样画出来，`data` 全空（`wx:for` 0 项）、组件样式全部失效（顶栏竖排、tabBar 消失）、
  组件 `attached` 不跑（状态栏高度拿不到，内容压到时间下面）。看起来像布局崩了，其实是 JS 没跑。

两条硬约束：

1. 不要手写、也不要让工具在 `src/` 下生成同名 `.js`——`.js` 会盖住 `.ts`，
   表现和上面一模一样（本次就是 `pages/*/index.js` 被工具补成了空的 `Page({ data: {} })`）。
2. `tsconfig.json` 的 `module` 必须是 `Node16`（产物 CommonJS）；沿用基座的 `ESNext` 会产出
   `import/export`，appservice 直接语法报错。

两条都由 `scripts/verify.js` 第 13 项兜底。

## 与 packages 的关系（重要）

`packages/shared`、`packages/api` 是 TS 源码直供，**小程序运行时不能直接 require**。
接入第一个接口屏时按这条路走，不要另起一套请求层：

1. `src/libs/entry.ts` 只做 re-export：`@starter/shared`（常量/枚举）与 `@starter/api`（`createApiClient`）。
2. `scripts/build-libs.mjs` 用 esbuild 打成 `src/libs/starter.cjs`（CommonJS），小程序 `require` 它。
3. 请求器由小程序侧注入：`wx.request` 包装成 `FetchLike` 传给 `createApiClient({ fetcher })`，**不改 `packages/api` 的传输层实现**（规范：多端边界）。
4. 打包产物与 `dist/` 同性质：生成物，不改、不手写逻辑。

现在两屏是纯 UI + 内置假数据，所以依赖为空；这一步等第一个真实接口落地时再做，不提前造。

## 验证

```bash
pnpm --filter @starter/miniprogram verify     # 静态自检：资源/引用/组件注册/事件方法/Skyline CSS
pnpm --filter @starter/miniprogram typecheck  # tsc --noEmit
```

`verify.js` 挡的是「Skyline 下静默失败」的几类问题：组件漏 `"component": true`（渲染空白）、
`usingComponents` 路径错（空白）、class 未定义（掉样式）、`bindtap` 方法不存在（点击报错）、
`position: sticky` / `overflow: scroll` / `inline-block`（Skyline 不支持，静默失效）、
图片下载中断（扩展名正确但数据截断，渲染空白）。

## 打开方式

开发者工具 → 导入项目 → 选 `apps/miniprogram`（不是 `src`）→ AppID 用测试号 → 调试基础库 **3.6.0+**。
`skylineRenderEnable` 已开；基础库低于 3.6.0 时 `tagNameStyleIsolation` 会被忽略，看到的样式与真机不一致。

## 设计稿口径

- 尺寸一律按 390×844 设计稿标 px 换算 rpx（系数 1.923），不混写 px。
- 顶栏 `navigationStyle: custom`，右侧内容按 `wx.getMenuButtonBoundingClientRect()` 让位，否则被胶囊压住。
- 悬浮 tabBar 用 `position: absolute`（Skyline 对 fixed 只做相对窗口定位），定位挂在组件 `:host` 上。
- 设计稿画板下方的「↑ 本屏为 09:15 取消前快照」注释是评审用，不进小程序。
