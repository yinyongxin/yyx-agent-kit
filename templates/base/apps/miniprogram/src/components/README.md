# src/components · 自研组件

不用第三方 UI 库，组件按「原子 → 组合 → 业务」三层增量补，**不要一次写完再拼页面**。

| 组件 | 层 | 职责 |
| --- | --- | --- |
| `nav-bar` | 组合 | 自定义顶栏，负责状态栏高度与胶囊让位（`wx.getMenuButtonBoundingClientRect`） |
| `float-tab-bar` | 组合 | 悬浮胶囊式 tabBar，图标双色（选中/未选中各一套 PNG） |
| `order-card` | 业务 | 订单卡片：状态胶囊、服务信息、金额、操作区 |

约定：

- 每个组件目录必须有 `index.json`（`"component": true`）、`index.ts`、`index.wxml`、`index.wxss` 四件套；
  漏 `"component": true` 会被当页面渲染成空白，`verify.js` 会拦。
- 组件样式相互隔离：`app.wxss` 里的 **tag 选择器**进不来（`tagNameStyleIsolation: "legacy"` 才放开），
  组件内需要的字体、盒模型要自己写或在组件 wxss 里显式声明。
- 交互不用 `z-index` 堆叠：Skyline 下 `z-index` 只对兄弟节点生效，层级靠 DOM 顺序更稳。
- 图标是 `assets/icons/*.png`（设计稿导出后按 alpha 染色），不用 SVG 内联。
