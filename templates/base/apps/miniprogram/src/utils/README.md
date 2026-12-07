# src/utils · 工具

无 UI、无全局状态，可被页面与组件共同引用。

| 文件 | 职责 |
| --- | --- |
| `nav.ts` | `getNavMetrics()`：状态栏 / 导航条高度、胶囊让位宽度（含缓存，窗口尺寸变化需重建）；`go(page)`：`reLaunch` 单层跳转 |

约定：

- 不在这里拼接口 URL、不写 `wx.request`：请求统一走 `packages/api`（见 `../../README.md`「与 packages 的关系」）。
- 依赖 `wx` 全局的取值要容错（低版本客户端字段可能缺失），并给出保守默认值。
