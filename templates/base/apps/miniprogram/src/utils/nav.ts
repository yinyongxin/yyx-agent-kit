export interface NavMetrics {
  /** 状态栏高度，px */
  statusBarHeight: number;
  /** 胶囊所在导航条高度，px */
  navBarHeight: number;
  /** 顶栏右侧需要让出的宽度（胶囊 + 间距），px */
  rightPad: number;
  /** 屏幕宽度，px */
  screenWidth: number;
  /** 胶囊左边界，px */
  menuLeft: number;
}

let cache: NavMetrics | null = null;

/**
 * 顶部栏尺寸。胶囊按钮由微信客户端绘制，页面无法覆盖，
 * 顶栏右侧内容必须让出 menuLeft 以右的区域，否则会被压住。
 */
export function getNavMetrics(): NavMetrics {
  if (cache) return cache;
  const win = wx.getWindowInfo();
  const menu = wx.getMenuButtonBoundingClientRect();
  const statusBarHeight = win.statusBarHeight || 20;
  const navBarHeight = (menu.top - statusBarHeight) * 2 + menu.height;
  cache = {
    statusBarHeight,
    navBarHeight,
    rightPad: win.screenWidth - menu.left + 8,
    screenWidth: win.screenWidth,
    menuLeft: menu.left,
  };
  return cache;
}

/** 页面跳转：两屏之间没有 tabBar 栈，直接 reLaunch 保持单层 */
export function go(page: string): void {
  wx.reLaunch({ url: page });
}
