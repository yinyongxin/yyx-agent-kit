export interface NavMetrics {
  /** 状态栏高度，px */
  statusBarHeight: number;
  /** 胶囊所在导航条高度，px */
  navBarHeight: number;
  /** 顶栏右侧需要让出的宽度（胶囊 + 间距），px */
  rightPad: number;
  /** 可视区域宽度，px */
  screenWidth: number;
  /** 胶囊左边界，px */
  menuLeft: number;
}

/** 拿不到真机尺寸时的保守值：iPhone 灵动岛机型状态栏 54，一般机型 44，取 44 不会把内容压到状态栏里 */
const FALLBACK_STATUS_BAR = 44;
const FALLBACK_NAV_BAR = 44;
/** 胶囊右侧间距，与设计稿左侧 38rpx 的视觉留白对称 */
const MENU_GAP = 8;

let cache: NavMetrics | null = null;

/**
 * 顶部栏尺寸。胶囊按钮由微信客户端绘制，页面无法覆盖，
 * 顶栏右侧内容必须让出 menuLeft 以右的区域，否则会被压住。
 *
 * 这几个 API 在 Skyline / 低版本客户端上都可能缺失或返回残缺字段，
 * 任何一处抛错都会让调用方（组件 attached）中断，顶栏就变成贴着状态栏的原始文档流，
 * 所以整段兜底，宁可退回保守值也不要让布局塌掉。
 */
export function getNavMetrics(): NavMetrics {
  if (cache) return cache;

  const win = safeWindowInfo();
  const screenWidth = win.screenWidth || win.windowWidth || 375;
  const statusBarHeight = win.statusBarHeight || FALLBACK_STATUS_BAR;
  const menu = safeMenuRect();

  // 胶囊底边 - 状态栏底边 即导航条上下留白，乘 2 加上胶囊高度还原整条高度
  const navBarHeight =
    menu && menu.top >= statusBarHeight
      ? (menu.top - statusBarHeight) * 2 + menu.height
      : FALLBACK_NAV_BAR;

  // 胶囊左边界缺失时，按「右上角两颗图标 + 胶囊宽度」估一个让位宽度
  const rightPad = menu ? screenWidth - menu.left + MENU_GAP : 110;

  cache = {
    statusBarHeight,
    navBarHeight,
    rightPad,
    screenWidth,
    menuLeft: menu ? menu.left : screenWidth - rightPad,
  };
  return cache;
}

function safeWindowInfo(): Partial<WechatMiniprogram.WindowInfo> {
  try {
    const info = wx.getWindowInfo?.();
    if (info && (info.statusBarHeight || info.windowWidth)) return info;
  } catch {
    // 走下面的兜底
  }
  try {
    // 老基础库没有 getWindowInfo，退到已废弃但仍可用的接口
    return wx.getSystemInfoSync();
  } catch {
    return {};
  }
}

function safeMenuRect(): ReturnType<typeof wx.getMenuButtonBoundingClientRect> | null {
  try {
    const rect = wx.getMenuButtonBoundingClientRect?.();
    if (rect && rect.height > 0 && rect.left > 0) return rect;
  } catch {
    // 走 null
  }
  return null;
}

/** 页面跳转：两屏之间没有 tabBar 栈，直接 reLaunch 保持单层 */
export function go(page: string): void {
  wx.reLaunch({ url: page });
}
