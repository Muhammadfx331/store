/* اختبار دخان: يحمّل صفحة المتجر المطوّرة في jsdom ويراقب أخطاء وقت التشغيل */
import { readFileSync, existsSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";
import sharp from "sharp";

const html = readFileSync("index.html", "utf8");
const sw = readFileSync("sw.js", "utf8");
const manifest = readFileSync("manifest.webmanifest", "utf8");
const iconRaw = await sharp("icon-512.png").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const iconPx = (x, y) => {
  const i = (y * iconRaw.info.width + x) * iconRaw.info.channels;
  return [iconRaw.data[i], iconRaw.data[i + 1], iconRaw.data[i + 2]];
};
const errors = [];
const logs = [];
const vc = new VirtualConsole();
vc.on("jsdomError", (e) => errors.push("jsdomError: " + e.message));
vc.on("error", (...a) => errors.push("console.error: " + a.join(" ")));
vc.on("log", (...a) => logs.push(a.join(" ")));

const dom = new JSDOM(html, {
  url: "https://my-storesy.github.io/store/",
  runScripts: "dangerously",
  pretendToBeVisual: true,
  virtualConsole: vc,
  beforeParse(window) {
    // محاكاة استجابة Google Sheet (مع إيموجي حقيقي في عمود emoji لاختبار icn)
    window.fetch = (url) => {
      url = String(url);
      const json = (o) => Promise.resolve({ ok: true, json: () => Promise.resolve(o) });
      if (url.includes("products=1")) return json({ products: [
        { id: 77, name: "أنبوب PPR تجريبي", desc: "عود 4 متر", price: 2.5, cat: "صحية", emoji: "\u{1F6B0}" },
        { id: 78, name: "منتج بدون إيموجي", price: 5, cat: "أخرى" },
        { id: 79, name: "منتج بإيموجي غير معروف", price: 3, cat: "أخرى", emoji: "\u{1F984}" },
      ]});
      if (url.includes("pros=1")) return json({ pros: [] });
      if (url.includes("vehicles=1")) return json({ vehicles: [] });
      return new Promise(() => {});
    };
    window.matchMedia = window.matchMedia || ((q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } }));
    window.addEventListener("error", (e) => errors.push("window.onerror: " + e.message + " @" + (e.filename || "") + ":" + e.lineno));
  },
});

setTimeout(() => {
  const d = dom.window.document;
  const check = (label, ok) => console.log((ok ? "PASS" : "FAIL") + " — " + label);
  check("storeName set", (d.querySelector("#storeName")?.textContent || "").length > 0);
  check("hero slider injected", d.querySelectorAll(".hslide").length >= 2);
  check("brandmark injected", !!d.querySelector(".brandmark svg"));
  check("old marquee icons removed", !d.querySelector(".herobg") && !d.querySelector("#hr1"));
  check("delivery courier injected", !!d.querySelector(".courier .cr-wheel") && !!d.querySelector(".cr-road"));
  check("logo has compound-motion parts", !!d.querySelector(".bm-bag") && !!d.querySelector(".bm-spark"));
  check("bell icon is SVG", !!d.querySelector("#bell svg.icn"));
  check("tabVeh icon is SVG", !!d.querySelector("#tabVeh svg.icn"));
  check("theme button is SVG", !!d.querySelector("#theme svg.icn"));
  check("search icon SVG", !!d.querySelector(".srch svg.icn"));
  const gridCards = d.querySelectorAll("#grid .card").length;
  check("product grid rendered (" + gridCards + " cards)", gridCards > 0);
  const firstThumb = d.querySelector("#grid .thumb");
  check("thumb icon SVG (no emoji)", firstThumb ? !!firstThumb.querySelector("svg.icn") : false);
  const tiles = d.querySelectorAll("#tgrid .tile").length;
  check("trade tiles rendered (" + tiles + ")", tiles === 10);
  check("tile icon SVG", !!d.querySelector("#tgrid .tile svg.icn"));
  // الإيموجي المعروف يتحول لأيقونة، وغير المعروف يبقى (سلوك آمن)
  const gridHtml = d.querySelector("#grid")?.innerHTML || "";
  check("known emojis converted in grid", !/[\u{1F6B0}\u{1F6CD}]/u.test(gridHtml));
  check("layer CSS present", (d.querySelector("style")?.textContent || "").includes("hero-slides"));
  check("SHEET_URL preserved", html.includes("script.google.com/macros/s/AKfycbza87CVglv96ldM2OZq9M5Mz"));
  check("OneSignal preserved", html.includes("26b0ec9e-2732-44f3-96f7-2b1fdde5652e"));
  check("OneSignal re-subscribe + login listeners", html.includes("autoResubscribe:true") && html.includes("permissionChange") && html.includes("PushSubscription.addEventListener") && html.includes("osLogin(osPhone())"));
  check("visible UI polish present", !!d.querySelector("#scrollProgress") && (d.querySelector("style")?.textContent || "").includes("heroFlow") && (d.querySelector("style")?.textContent || "").includes("btnFlow"));
  check("push status UI present", !!d.querySelector("#ndStatus") && typeof dom.window.osStatusText === "function");
  check("reduced-motion guard present", (d.querySelector("style")?.textContent || "").includes("prefers-reduced-motion:reduce"));
  check("smooth section + card + theme motion present", (d.querySelector("style")?.textContent || "").includes("#orders:not([hidden])") && (d.querySelector("style")?.textContent || "").includes(".card:hover{transform:translateY(-4px)") && (d.querySelector("style")?.textContent || "").includes("html.theming") && (d.querySelector("style")?.textContent || "").includes("scroll-behavior:smooth"));
  check("theme toggle drives color fade", html.includes("root.classList.add('theming')") && html.includes("__themeFade"));
  check("dialog scroll lock present", (d.querySelector("style")?.textContent || "").includes("html:has(dialog[open])"));
  check("courier loop is smooth", (d.querySelector("style")?.textContent || "").includes("@keyframes crRide{0%{transform:translateX(104vw);opacity:0}"));
  check("map request animation present", !!d.querySelector(".map-req") && html.includes("طلبات الزبائن"));
  check("map requests are people with phones", !!d.querySelector("#reqPerson") && d.querySelectorAll(".map-req use[href='#reqPerson']").length === 3 && !html.includes("reqFly"));
  check("map legend and request label removed", !d.querySelector(".maplegend") && !d.querySelector(".mlg") && !d.querySelector(".mkey") && !html.includes('class="mlg"') && !html.includes(">طلبات الزبائن<"));
  check("map convoy language-independent", html.includes("var ORDER=[1,0,7,8,6,5,4,3,2]") && html.includes("data-ci"));
  check("iOS header overlap guard present", html.includes("@supports (-webkit-touch-callout:none)") && html.includes("header{z-index:50;isolation:isolate;-webkit-transform:translateZ(0)"));
  check("iOS profile bar stays above header", html.includes("#ppage{z-index:70}") && html.includes("body::after{z-index:72}") && html.includes("aside{z-index:73}"));
  check("profile bar wraps + has currency control", !!d.querySelector("#ppCur") && !!d.querySelector(".pp-actions") && html.includes("syncPpCur") && html.includes("showProfile(curU);ppage.scrollTop=ppTop") && (d.querySelector("style")?.textContent || "").includes(".pp-actions{display:flex;gap:6px;flex-wrap:wrap"));
  check("iOS lite mode no longer hides map motion", html.includes("navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=2") && html.includes("document.documentElement.classList.contains(\"lite\")||document.body.classList.contains(\"lite\")"));
  check("house-rent ad location field present", !!d.querySelector("#adLocWrap[hidden]") && [].some.call(d.querySelectorAll("#adcat option"), o => o.textContent === "بيت للايجار") && html.includes("loc:$(\"#adcat\").value==='بيت للايجار'"));
  check("profile visit links present", html.includes('href="#u=${encodeURIComponent(x.n)}"'));
  check("profile visit button uses store accent", html.includes('class="btn prod" href="#u=${encodeURIComponent(x.n)}"') && !html.includes('class="btn" href="#u=${encodeURIComponent(x.n)}"'));
  check("official icon adopted from icon1.png", html.includes("icon1.png") && ["icon-192.png", "icon-512.png", "apple-touch-icon.png"].every(f => existsSync(f)));
  const c0 = iconPx(0, 0);
  const cc = iconPx(Math.floor(iconRaw.info.width / 2), Math.floor(iconRaw.info.height / 2));
  check("icon has no white border corners", !(c0[0] > 240 && c0[1] > 240 && c0[2] > 240) && iconRaw.data[3] === 255, c0.join(","));
  check("icon keeps white bag inside", cc[0] > 240 && cc[1] > 240 && cc[2] > 240, cc.join(","));
  check("icon cache-busted in webapp", html.includes("?v=3") && manifest.includes("?v=3") && sw.includes("?v=3") && sw.includes("store-v4") && html.includes("icon-192.png?v=3"));
  check("nav highlight follows profile", html.includes("inProfile") && html.includes("if(window.navSync)window.navSync()"));
  check("app badge sync present", html.includes("function syncAppBadge") && html.includes("navigator.setAppBadge"));
  check("early translation block present", html.includes("ترجمة مبكرة") && html.includes("'سيارة':'Erebe'"));
  const msaKey = "ما في منتجات بهذا التصنيف حالياً.";
  const msaShown = dom.window.eval("t(" + JSON.stringify(msaKey) + ")");
  check("formal Arabic display layer active", msaShown === "لا توجد منتجات في هذا التصنيف حالياً.", msaShown);
  check("Kurdî value unchanged by display layer", dom.window.eval("(function(){var old=lang;lang='ku';var v=t(" + JSON.stringify(msaKey) + ");lang=old;return v})()") === "Niha di vê beşê de hilber tune ne.");
  check("late raw strings now use formal Arabic", html.includes("toast(t('تم ربط هالجوال")
    && html.includes('"تم ربط هذا الهاتف بإشعارات الإدارة. اضغط <svg')
    && html.includes("+x.n+t('» وصار ظاهر بالدليل ✓')")
    && html.includes("L.push('—',t('(رح أرفق صور المركبة بهالمحادثة)'))"));
  check("approval suffix formal in ar", dom.window.eval("t('» وصار ظاهر بالدليل ✓')") === "» وأصبح ظاهراً في الدليل ✓");
  check("vehicle fallback line formal in ar", dom.window.eval("t('(رح أرفق صور المركبة بهالمحادثة)')") === "(سأرفق صور المركبة في هذه المحادثة)");
  check("dynamic grid/list strings use t()", html.includes('data-add="${p.id}">${t(\'أضف للسلة\')}')
    && html.includes("${t('ما في أصحاب مهن مسجلين بهالقسم حالياً.')}")
    && html.includes("${t('إذا بتشتغل بهالمهنة، سجّل رقمك')}"));
  check("Kurdî values still intact after wrapping", dom.window.eval("(function(){var old=lang;lang='ku';var a=t('أضف للسلة'),b=t('اتصال'),c=t('واتساب');lang=old;return a+'|'+b+'|'+c})()") === "Têxe selikê|Telefon|WhatsApp");
  check("mobile bars are horizontally scrollable", (d.querySelector("style")?.textContent || "").includes(".tgrid{display:flex;overflow-x:auto") && html.includes(".seg button{flex:0 0 auto;min-width:max-content"));
  check("tile tap skips reveal animation", html.includes("data-no-reveal") && html.includes("pros(true)"));
  const keptTile = d.querySelector('#tgrid .tile[data-t="sanelec"]');
  const otherTile = d.querySelector('#tgrid .tile[data-t="build"]');
  keptTile?.click();
  check("tile tap keeps nodes (no blink)", !!keptTile && d.querySelector('#tgrid .tile[data-t="sanelec"]') === keptTile && !keptTile.classList.contains("rv"));
  check("tile tap updates selection smoothly", keptTile?.getAttribute("aria-pressed") === "true" && otherTile?.getAttribute("aria-pressed") === "false");
  keptTile?.click();
  check("icn() converts sheet emoji", dom.window.icn && dom.window.icn("\u{1F6D2}\uFE0F").includes("<svg"));
  // تبديل اللغة للكورمانجية
  d.querySelector("#lang")?.click();
  check("Kurdî lang switch works", (d.querySelector("#lang")?.textContent || "").includes("عربي"));
  const kuH1 = d.querySelector(".hero h1")?.textContent || "";
  check("Kurdî hero text", kuH1.includes("Hilberên sûrî"));
  check("Kurdî city options", [].some.call(d.querySelectorAll("#gov option"), o => o.textContent.includes("Derbêsiyê")));
  check("Kurdî vehicle options", d.querySelector("#vat option[value=car]")?.textContent === "Erebe");
  check("Kurdî placeholders", (d.querySelector("#van")?.getAttribute("placeholder") || "").includes("Hyundai"));
  d.querySelector("#lang")?.click();
  // فتح السلة وإضافة منتج من منتجات الجدول المحاكية
  d.querySelector('[data-add="77"]')?.click();
  check("add-to-cart works (cnt=1)", d.querySelector("#cnt")?.textContent === "1");
  const thumbSvg = d.querySelector('#grid .thumb svg.icn');
  check("sheet emoji → SVG icon in card", !!thumbSvg);
  d.querySelector("#openCart")?.click();
  check("cart opens with SVG row icon", d.querySelector("#cart")?.classList.contains("open") && !!d.querySelector("#items svg.icn"));
  const gs = readFileSync("apps-script.fixed.gs", "utf8");
  check("Apps Script UI labels Arabic", gs.includes("منح صلاحيات التخزين السحابي") && gs.includes("'تفعيل إشعارات الجوال', 'menuPush'") && gs.includes("معرّف التطبيق:") && gs.includes("المشغّل التلقائي:") && !gs.includes("OneSignal App ID") && !gs.includes("App ID: "));
  check("Apps Script sheet names and headers Arabic", ["SHEET_NAME = 'الطلبات'", "RATE_SHEET = 'التقييمات'", "PROD_SHEET = 'المنتجات'", "VEH_SHEET = 'المركبات'", "DIR_SHEET = 'الدليل'", "ADS_SHEET = 'الإعلانات'"].every(x => gs.includes(x)) && !/\w+_HEAD\s*=\s*\[[^\]]*[A-Za-z]/.test(gs));
  console.log(errors.length ? "\nRUNTIME ERRORS:\n" + errors.join("\n") : "\nNO RUNTIME ERRORS 🎉");
  process.exit(errors.length ? 1 : 0);
}, 1500);
