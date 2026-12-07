# src/pages · 页面

微信小程序页面，一个目录一屏，四件套齐全（`index.json` / `index.wxml` / `index.wxss` / `index.ts`），
新增页面必须在 `src/app.json` 的 `pages` 里注册，否则路由跳不过去（`scripts/verify.js` 会报）。

| 页面 | 路由 | 对应设计稿 |
| --- | --- | --- |
| `home` | `pages/home/index` | 首页 |
| `orders` | `pages/orders/index` | 顾客订单列表 |

约定：

- 页面只做编排与数据装载，视觉复用 `components/`，不要复制样式。
- 页面根节点是 flex 列：顶栏 / `scroll-view`（`flex:1` + `height:0`）/ 悬浮 tabBar。
  Skyline 下页面自身不滚动，滚动只发生在 `scroll-view` 里。
- 页面 `json` 里 `navigationStyle` 由 `app.json` 统一设成 custom，单页不要覆盖。
- 页面私有、不跨页复用的小块可以就地写，但同类形态出现第二次就抽到 `components/`。
