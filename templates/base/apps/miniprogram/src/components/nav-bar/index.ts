import { getNavMetrics } from "../../utils/nav";

Component({
  options: {
    multipleSlots: true,
    addGlobalClass: true,
  },
  properties: {
    /** 内容行高度，px。首页头像行为 40，标题页（订单）为 38 */
    rowHeight: {
      type: Number,
      value: 40,
    },
    bordered: {
      type: Boolean,
      value: false,
    },
  },
  data: {
    statusBarHeight: 0,
    // 初值给常见机型的让位宽度，避免首帧贴右闪动，attached 后按真机修正
    rightPad: 102,
    rowH: 40,
  },
  lifetimes: {
    attached() {
      const m = getNavMetrics();
      this.setData({
        statusBarHeight: m.statusBarHeight,
        rightPad: m.rightPad,
        // 行高不低于胶囊所在导航条，否则胶囊会偏离行中心
        rowH: Math.max(this.properties.rowHeight, m.navBarHeight),
      });
    },
  },
});
