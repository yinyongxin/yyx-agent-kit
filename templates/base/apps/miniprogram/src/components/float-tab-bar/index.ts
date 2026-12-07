interface TabItem {
  key: string;
  label: string;
  url: string;
  icon: string;
}

Component({
  options: {
    addGlobalClass: true,
  },
  properties: {
    current: {
      type: String,
      value: "home",
    },
  },
  data: {
    items: [
      { key: "home", label: "首页", url: "/pages/home/index", icon: "home" },
      { key: "gallery", label: "客户效果", url: "", icon: "gallery" },
      { key: "book", label: "预约", url: "/pages/orders/index", icon: "book" },
      { key: "mine", label: "我的", url: "", icon: "mine" },
    ] as TabItem[],
  },
  methods: {
    onTap(e: WechatMiniprogram.BaseEvent) {
      const { key, url } = e.currentTarget.dataset as { key: string; url: string };
      if (key === this.data.current) return;
      if (!url) {
        wx.showToast({ title: "该页待建", icon: "none" });
        return;
      }
      wx.reLaunch({ url });
    },
  },
});
