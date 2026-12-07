Page({
  data: {
    chips: ["全部妆造", "新娘妆", "日常妆", "写真妆", "宴会妆"],
    activeChip: 0,
    hot: [
      {
        id: "h1",
        name: "新娘妆 · 全天跟妆",
        price: "¥1,130",
        cover: "/assets/img/hot-1.png",
      },
      {
        id: "h2",
        name: "写真妆 · 定制妆造",
        price: "¥880",
        cover: "/assets/img/hot-2.png",
      },
    ],
  },
  onChip(e: WechatMiniprogram.BaseEvent) {
    this.setData({ activeChip: Number(e.currentTarget.dataset.index) });
  },
});
