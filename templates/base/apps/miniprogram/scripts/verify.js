/* 工程静态自检。
   Skyline 下资源缺失、组件漏注册、class 写错都不会报错，只会渲染空白或掉样式，
   所以这些必须在打包前静态兜住。

   判据来源：微信官方《Skyline WXSS 样式支持与差异》与 scroll-view 组件文档。
   注意 position: fixed 自客户端 8.0.43 起已支持（但偏移属性不生效），
   不能像早期文档那样一律报错。 */
const fs = require("fs");
const path = require("path");

/* 小程序源码根是 src/（project.config.json 的 miniprogramRoot），
   脚本与工程配置在同级，不在小程序包内，避免被上传。 */
const ROOT = path.resolve(__dirname, "../src");
const errors = [];
const warnings = [];
let checked = 0;

function exists(p) {
  return fs.existsSync(path.join(ROOT, p));
}
function read(p) {
  return fs.readFileSync(path.join(ROOT, p), "utf8");
}
function walk(dir, out = []) {
  for (const name of fs.readdirSync(path.join(ROOT, dir))) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const rel = path.join(dir, name);
    if (fs.statSync(path.join(ROOT, rel)).isDirectory()) walk(rel, out);
    else out.push(rel.split(path.sep).join("/"));
  }
  return out;
}
function lineOf(src, idx) {
  return src.slice(0, idx).split("\n").length;
}

const files = walk(".");
const jsonFiles = files.filter((f) => f.endsWith(".json"));
const wxmlFiles = files.filter((f) => f.endsWith(".wxml"));
const wxssFiles = files.filter((f) => f.endsWith(".wxss"));
const tsFiles = files.filter((f) => f.endsWith(".ts") && !f.startsWith("scripts/"));
const app = JSON.parse(read("app.json"));

/* ── 1. 页面四件套 + 反向注册 ───────────────────────────── */
for (const page of app.pages) {
  for (const ext of ["json", "wxml", "wxss", "ts"]) {
    checked++;
    if (!exists(`${page}.${ext}`)) errors.push(`页面缺文件: ${page}.${ext}`);
  }
}
const pageDirs = files.filter((f) => /^pages\/.+\/index\.json$/.test(f));
for (const p of pageDirs) {
  checked++;
  const route = p.replace(/\.json$/, "");
  if (!app.pages.includes(route)) errors.push(`页面未在 app.json 注册，无法跳转: ${route}`);
}

/* ── 2. usingComponents 指向的组件三件套 + component:true ── */
for (const f of jsonFiles) {
  let cfg;
  try {
    cfg = JSON.parse(read(f));
  } catch (e) {
    errors.push(`JSON 解析失败: ${f} ${e.message}`);
    continue;
  }
  const using = { ...cfg.usingComponents };
  for (const [alias, target] of Object.entries(using)) {
    const base = target.startsWith("/")
      ? target.slice(1)
      : path.posix.join(path.posix.dirname(f), target);
    for (const ext of ["json", "wxml", "ts"]) {
      checked++;
      if (!exists(`${base}.${ext}`)) errors.push(`${f} 引用组件 ${alias} 缺 ${base}.${ext}`);
    }
    checked++;
    if (exists(`${base}.json`)) {
      const compCfg = JSON.parse(read(`${base}.json`));
      if (compCfg.component !== true) {
        errors.push(`${base}.json 缺 "component": true，页面会把它当页面渲染（空白）`);
      }
    }
  }
}

/* ── 3. 静态资源引用 + 文件有效性 ──────────────────────── */
const assetRe = /\/assets\/[A-Za-z0-9_\-./]+\.(png|jpg|jpeg|svg)/g;
for (const f of [...wxmlFiles, ...tsFiles]) {
  const src = read(f);
  const seen = new Set();
  let m;
  while ((m = assetRe.exec(src))) seen.add(m[0]);
  for (const a of seen) {
    checked++;
    if (!exists(a.replace(/^\//, ""))) errors.push(`${f} 引用资源不存在: ${a}`);
  }
}
/* 下载/导出失败会得到 0 字节或 HTML 错误页，扩展名照样是 .png，渲染时只是空白 */
for (const f of files.filter((x) => /^assets\/.+\.(png|jpg|jpeg)$/.test(x))) {
  checked++;
  const buf = fs.readFileSync(path.join(ROOT, f));
  if (buf.length === 0) {
    errors.push(`图片是 0 字节: ${f}`);
  } else if (f.endsWith(".png")) {
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (!buf.subarray(0, 8).equals(sig)) {
      errors.push(`不是合法 PNG（多半是下载失败拿到的错误页）: ${f}`);
    } else {
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      if (!w || !h) errors.push(`PNG 尺寸为 0: ${f}`);
      /* 头 24 字节完整但数据被截断时，头校验会放过它；PNG 必须以 IEND 块收尾 */
      if (buf.length < 57 || buf.subarray(-8, -4).toString("latin1") !== "IEND") {
        errors.push(`PNG 数据不完整（缺 IEND 结束块，多半是下载中断）: ${f}`);
      }
      if (buf.length > 300 * 1024) warnings.push(`${f} 体积 ${(buf.length / 1024) | 0}KB，建议压缩`);
    }
  }
}

/* ── 4. tabBar 动态图标：模板里拼 -light/-dark ─────────── */
for (const name of ["home", "gallery", "book", "mine"]) {
  for (const tone of ["light", "dark"]) {
    checked++;
    if (!exists(`assets/icons/${name}-${tone}.png`)) {
      errors.push(`tabBar 图标缺失: assets/icons/${name}-${tone}.png`);
    }
  }
}

/* ── 5. Skyline 不支持的 CSS ──────────────────────────── */
const CSS_RULES = [
  { re: /position\s*:\s*sticky/g, level: "error", why: "Skyline 不支持 sticky，改用 sticky-header/sticky-section 组件" },
  { re: /overflow\s*:\s*(scroll|auto)/g, level: "error", why: "Skyline 的 overflow 只支持 hidden/visible，滚动只能用 scroll-view" },
  { re: /display\s*:\s*(inline-block|inline)\b/g, level: "error", why: "Skyline 不支持 inline / inline-block 布局" },
  { re: /^\s*\*\s*\{/gm, level: "error", why: "Skyline 不支持通配选择器 *" },
  { re: /\[[a-zA-Z-]+[^\]]*\]\s*\{/g, level: "error", why: "Skyline 不支持属性选择器" },
  { re: /currentColor/g, level: "error", why: "Skyline 不支持 currentColor，写具体色值" },
  { re: /box-shadow\s*:\s*[^;]*,[^;]*;/g, level: "warning", why: "Skyline 的 box-shadow 不支持多层叠加，只会取第一层" },
];
for (const f of wxssFiles) {
  const raw = read(f);
  const src = raw.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  for (const rule of CSS_RULES) {
    rule.re.lastIndex = 0;
    let m;
    while ((m = rule.re.exec(src))) {
      checked++;
      const where = `${f}:${lineOf(src, m.index)}`;
      (rule.level === "error" ? errors : warnings).push(`${where} ${rule.why}`);
    }
  }
  /* fixed 本身可用（8.0.43+），但只做相对窗口定位，偏移属性按 auto 解析 */
  const fixedRe = /position\s*:\s*fixed/g;
  let fm;
  while ((fm = fixedRe.exec(src))) {
    checked++;
    const block = src.slice(fm.index, src.indexOf("}", fm.index));
    if (/\b(top|left|right|bottom)\s*:/.test(block)) {
      warnings.push(`${f}:${lineOf(src, fm.index)} fixed 元素写了偏移属性，Skyline 下不生效（元素位置取决于原文档流位置）`);
    }
  }
}

/* ── 6. 事件处理函数是否存在 ──────────────────────────── */
const EVT_RE = /(?:bind|catch|capture-bind|capture-catch)[:]?[a-zA-Z]+="([A-Za-z_$][\w$]*)"/g;
for (const f of wxmlFiles) {
  const src = read(f);
  const base = f.replace(/\.wxml$/, "");
  if (!exists(`${base}.ts`)) continue;
  const ts = read(`${base}.ts`).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const seen = new Set();
  let m;
  while ((m = EVT_RE.exec(src))) seen.add(m[1]);
  for (const name of seen) {
    checked++;
    const declared = new RegExp(`\\b${name}\\s*[(=:]`).test(ts);
    if (!declared) errors.push(`${f} 绑定了 ${name}，但 ${base}.ts 里没有这个方法（点击即报错）`);
  }
}

/* ── 7. wxml 里的自定义标签必须已注册 ─────────────────── */
const BUILTIN = new Set([
  "view", "text", "image", "scroll-view", "swiper", "swiper-item", "block", "slot",
  "navigator", "button", "input", "textarea", "form", "label", "picker", "picker-view",
  "picker-view-column", "checkbox", "checkbox-group", "radio", "radio-group", "switch",
  "slider", "icon", "rich-text", "progress", "video", "audio", "camera", "map", "canvas",
  "web-view", "cover-view", "cover-image", "movable-area", "movable-view", "page-meta",
  "navigation-bar", "template", "import", "include", "wxs", "open-data", "official-account",
  "functional-page-navigator", "match-media", "page-container", "share-element", "root-portal",
  "keyboard-accessory", "grid-view", "list-view", "sticky-header", "sticky-section",
  "nested-scroll-header", "nested-scroll-body", "draggable-sheet", "snapshot", "span",
]);
for (const f of wxmlFiles) {
  const cfgPath = f.replace(/\.wxml$/, ".json");
  const registered = new Set();
  if (exists(cfgPath)) {
    const cfg = JSON.parse(read(cfgPath));
    Object.keys(cfg.usingComponents || {}).forEach((k) => registered.add(k));
  }
  Object.keys(app.usingComponents || {}).forEach((k) => registered.add(k));
  const src = read(f);
  const seen = new Set();
  const tagRe = /<([a-zA-Z][\w-]*)/g;
  let m;
  while ((m = tagRe.exec(src))) seen.add(m[1]);
  for (const tag of seen) {
    if (BUILTIN.has(tag) || tag.includes("-") === false) continue;
    checked++;
    if (!registered.has(tag)) {
      errors.push(`${f} 用了 <${tag}>，但 ${cfgPath} 的 usingComponents 没注册（渲染为空白）`);
    }
  }
}

/* ── 8. wxml 用到的 class 是否在样式里定义 ─────────────── */
const appClasses = (() => {
  const s = read("app.wxss").replace(/\/\*[\s\S]*?\*\//g, "");
  return new Set([...s.matchAll(/\.([A-Za-z_][\w-]*)/g)].map((x) => x[1]));
})();
for (const f of wxmlFiles) {
  const base = f.replace(/\.wxml$/, "");
  const own = exists(`${base}.wxss`)
    ? new Set([...read(`${base}.wxss`).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/\.([A-Za-z_][\w-]*)/g)].map((x) => x[1]))
    : new Set();
  const src = read(f).replace(/\{\{[\s\S]*?\}\}/g, " "); // 动态 class 无法静态判定，跳过
  for (const m of src.matchAll(/class="([^"]*)"/g)) {
    for (const cls of m[1].split(/\s+/).filter(Boolean)) {
      checked++;
      if (!own.has(cls) && !appClasses.has(cls)) {
        errors.push(`${f} 用了 .${cls}，但 ${base}.wxss 与 app.wxss 里都没有定义（样式静默丢失）`);
      }
    }
  }
}

/* ── 9. wxss 里的 px 数值（设计稿统一 rpx，混用会在大屏上偏） ── */
for (const f of wxssFiles) {
  const src = read(f).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  for (const m of src.matchAll(/(?<![\d.])([\d.]+)px\b/g)) {
    checked++;
    if (Number(m[1]) === 0) continue;
    warnings.push(`${f}:${lineOf(src, m.index)} 用了 ${m[1]}px，若来自设计稿标注应换算成 rpx`);
  }
}

/* ── 10. @import 路径是否存在 ─────────────────────────── */
for (const f of wxssFiles) {
  for (const m of read(f).matchAll(/@import\s+["']([^"']+)["']/g)) {
    checked++;
    const target = m[1].startsWith("/")
      ? m[1].slice(1)
      : path.posix.join(path.posix.dirname(f), m[1]);
    if (!exists(target)) errors.push(`${f} 的 @import 指向不存在的文件: ${m[1]}`);
  }
}

/* ── 11. 页面滚动容器应为 scroll-view ─────────────────── */
for (const f of wxmlFiles.filter((x) => x.startsWith("pages/"))) {
  const src = read(f);
  checked++;
  if (!src.includes("<scroll-view")) warnings.push(`${f} 没有 scroll-view，Skyline 下页面自身不滚动`);
}

/* ── 12. tag 选择器与样式隔离：app.wxss 用了 tag 选择器，
   但没开 tagNameStyleIsolation: legacy 时，这些规则进不了自定义组件内部 ── */
{
  const appWxss = read("app.wxss").replace(/\/\*[\s\S]*?\*\//g, "");
  const usesTagSelector = /(^|\})\s*(page|[a-z][\w-]*(\s*,\s*[a-z][\w-]*)+)\s*\{/m.test(appWxss);
  const legacy = app.rendererOptions?.skyline?.tagNameStyleIsolation === "legacy";
  checked++;
  if (usesTagSelector && !legacy) {
    warnings.push(
      "app.wxss 用了 tag 选择器，但 app.json 未配 tagNameStyleIsolation: \"legacy\"，这些规则在自定义组件内部不生效"
    );
  }
}

/* ── 13. TS 源码是否真的会被编译成 JS ─────────────────────
   开发者工具只认 .js：没开 TS 编译插件时，.ts 一个都不会产出，
   appservice 启动时报「未找到 pages/home/index.js」，整页降级渲染——
   静态 WXML 还在、数据绑定全空、自定义组件不注册（样式失效），
   看起来像布局崩了，其实 JS 根本没跑。这里必须提前拦住。 */
{
  const cfgPath = path.resolve(__dirname, "../project.config.json");
  let plugins = [];
  if (fs.existsSync(cfgPath)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      const raw = cfg.setting && cfg.setting.useCompilerPlugins;
      plugins = Array.isArray(raw) ? raw : [];
    } catch (e) {
      errors.push(`project.config.json 解析失败: ${e.message}`);
    }
  } else {
    errors.push("缺 project.config.json，开发者工具无法识别工程");
  }
  const tsEnabled = plugins.includes("typescript");
  if (!tsEnabled) {
    /* tsFiles 已包含 app.ts 与各页面/组件的入口，逐个要求存在同名 .js */
    for (const f of tsFiles) {
      checked++;
      if (!exists(f.replace(/\.ts$/, ".js"))) {
        errors.push(
          `${f} 只有 TS 源码，而 project.config.json 未开启 TS 编译插件（setting.useCompilerPlugins 需含 "typescript"），` +
            "appservice 会启动失败（未找到同名 .js）"
        );
      }
    }
  }
  /* 同目录同时存在 .ts 与 .js：.js 会赢，而它多半是开发者工具补的空模板
     （Page({ data: {} })），表现是页面静态结构还在、数据全空。 */
  for (const f of tsFiles) {
    const js = f.replace(/\.ts$/, ".js");
    if (!exists(js)) continue;
    checked++;
    const body = read(js);
    const looksStub = /data:\s*\{\s*\}/.test(body) && /onLoad\s*\(options\)\s*\{\s*\}/.test(body);
    errors.push(
      `${js} 与 ${f} 并存，.js 会覆盖 TS 逻辑${looksStub ? "（且它是开发者工具生成的空模板）" : ""}，删掉 .js 让工具编译 TS`
    );
  }
}

console.log(`检查项 ${checked} 个，文件 ${files.length} 个`);
if (errors.length) {
  console.log(`\n错误 ${errors.length}:`);
  errors.forEach((e) => console.log("  ✗ " + e));
} else {
  console.log("\n✓ 资源、引用、样式、事件全部通过");
}
if (warnings.length) {
  console.log(`\n提示 ${warnings.length}:`);
  warnings.forEach((w) => console.log("  · " + w));
}
process.exit(errors.length ? 1 : 0);
