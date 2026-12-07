interface OrderItem {
  id: string;
  key: string;
  status: string;
  price: string;
  title: string;
  time: string;
  note: string;
}

const ORDERS: OrderItem[] = [
  {
    id: "ZD2026120301",
    key: "confirm",
    status: "待确认",
    price: "¥480",
    title: "日常妆 · 通勤妆 2h",
    time: "12月2日 周三 · 14:00–16:00",
    note: "服务已完成 · 待确认尾款 ¥336",
  },
  {
    id: "ZD2026120302",
    key: "cancel",
    status: "已取消",
    price: "¥1,130",
    title: "新娘妆 · 全天跟妆 8h",
    time: "12月3日 周四 · 07:00–15:00",
    note: "已服务 2 小时 15 分 · 退款中 ¥114",
  },
  {
    id: "ZD2026121301",
    key: "accept",
    status: "待接单",
    price: "¥1,130",
    title: "新娘妆 · 全天跟妆 8h",
    time: "12月13日 周日 · 07:00–15:00",
    note: "已付定金 ¥339 · 尾款妆造当天付",
  },
  {
    id: "ZD2026121801",
    key: "serve",
    status: "待服务",
    price: "¥880",
    title: "写真妆 · 定制妆造",
    time: "12月18日 周五 · 10:00–12:00",
    note: "已付定金 ¥264 · 尾款妆造当天付",
  },
  {
    id: "ZD2026122201",
    key: "serve",
    status: "待服务",
    price: "¥480",
    title: "日常妆 · 通勤妆 2h",
    time: "12月22日 周二 · 14:00–16:00",
    note: "改期申请待确认 · 已付定金 ¥144",
  },
];

Page({
  data: {
    // 计数取设计稿的全量口径（共 9 单），列表是其中 5 条可展示样本
    filters: [
      { key: "all", label: "全部", count: 9 },
      { key: "accept", label: "待接单", count: 1 },
      { key: "serve", label: "待服务", count: 3 },
      { key: "serving", label: "服务中", count: 0 },
      { key: "confirm", label: "待确认", count: 1 },
      { key: "done", label: "已完成", count: 1 },
      { key: "cancel", label: "已取消", count: 3 },
    ],
    activeFilter: "all",
    visibleOrders: ORDERS,
  },
  onFilter(e: WechatMiniprogram.BaseEvent) {
    const key = e.currentTarget.dataset.key as string;
    this.setData({
      activeFilter: key,
      visibleOrders: key === "all" ? ORDERS : ORDERS.filter((o) => o.key === key),
    });
  },
});
