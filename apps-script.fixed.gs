/*
  كود تطبيقات جوجل لتسجيل الطلبات + تتبّع الطلب
  - بيسجّل الطلبات بتبويب جديد اسمو "الطلبات" بنفس الجدول (التبويب القديم ما بينلمس).
  - عمود "الحالة" فيه قائمة منسدلة: غيّر الحالة منها والزبون بيشوفها بتبويب "طلباتي".
  - لازم يكون السكربت مفتوح من جدول جوجل نفسه: الإضافات ثم تطبيقات جوجل.
*/
const SHEET_NAME = 'الطلبات';
const HEAD = ['الوقت','رقم الطلب','الاسم','الهاتف','المدينة','العنوان','الدفع','المنتجات','المجموع','التوصيل','الإجمالي','الحالة'];
const STATUSES = ['قيد المراجعة','تم التأكيد','قيد التجهيز','خرج للتوصيل','تم التسليم','ملغي'];
const RATE_SHEET = 'التقييمات';
const RATE_HEAD = ['المنتج','اسم المنتج','النجوم','الاسم','الرأي','الحالة','الوقت','الجهاز'];
const OS_APP_ID_EXPECTED = '26b0ec9e-2732-44f3-96f7-2b1fdde5652e'; // نفس معرّف التطبيق المكتوب في index.html

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) { sh = ss.insertSheet(SHEET_NAME); sh.appendRow(HEAD); sh.setFrozenRows(1); }
  return sh;
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'invalid' }); }
  const pro = ['apply', 'update', 'addwork', 'delwork', 'cancel', 'addprod', 'delprod', 'delreq', 'rate', 'addveh', 'sendad'].indexOf(d.action) !== -1;
  try { return doPost_(d); }
  catch (err) { // بدل صفحة خطأ، بنرجّع JSON حتى يعرف المتجر إنو المشكلة بالسيرفر مو بالإنترنت
    console.error(err);
    if (pro) return json_({ ok: false, error: 'server', msg: String(err && err.message || err).slice(0, 200) });
    throw err;
  }
}
function doPost_(d) {
  if (d.action === 'apply') return applyPro_(d);   // تسجيل محل أو معلم جديد
  if (d.action === 'update') return updatePro_(d); // تعديل بروفايل بالرمز
  if (d.action === 'addwork') return addWork_(d); // إضافة صورة من الأعمال
  if (d.action === 'delwork') return delWork_(d); // حذف صورة من الأعمال
  if (d.action === 'rate') return rate_(d); // تقييم زبون لمنتج (بيظهر بعد موافقتك)
  if (d.action === 'sendad') return sendAd_(d); // أي مستخدم بيرسل إعلان (بينتظر موافقتك)
  if (d.action === 'addveh') return addVeh_(d); // تاجر سيارات/دراجات بينشر مركبة (لحد 10 صور)
  if (d.action === 'addprod') return addProd_(d); // صاحب محل بيضيف منتج (بينتظر موافقتك)
  if (d.action === 'delprod') return delProd_(d); // صاحب المحل بيحذف منتجو
  if (d.action === 'delreq') return delReq_(d);   // طلب حذف بروفايل مع السبب
  if (d.action === 'cancel') return cancelOrder_(d); // الزبون بيلغي طلبو
  const sh = sheet_();
  const order = String(d.order || '').trim().toUpperCase();
  // منع التكرار: إذا نفس رقم الطلب موجود ما بنضيفو مرة تانية
  if (order) {
    const col = sh.getRange(2, 2, Math.max(sh.getLastRow() - 1, 1), 1).getValues().flat();
    if (col.map(x => String(x).trim().toUpperCase()).indexOf(order) !== -1) return ContentService.createTextOutput('dup');
  }
  sh.appendRow([new Date(), order, s_(d.name), "'" + String(d.phone || '').slice(0, 20), s_(d.city), s_(d.address), s_(d.pay), s_(d.items), Number(d.subtotal) || 0, Number(d.ship) || 0, Number(d.total) || 0, STATUSES[0]]);
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).build();
  sh.getRange(sh.getLastRow(), HEAD.length).setDataValidation(rule);
  fixOrdersHead_(sh);
  sh.getRange(sh.getLastRow(), NOTIFY_COL).setFormula(notifyFormula_(sh.getLastRow())); // رابط واتساب جاهز لإبلاغ الزبون بالحالة
  notifyAdmin_('🛒 طلب جديد ' + order + ' من ' + s_(d.name) + ' — ' + (Number(d.total) || 0) + '$');
  return ContentService.createTextOutput('ok');
}

const PROD_SHEET = 'المنتجات';
const PROD_HEAD = ['الاسم','الوصف','السعر','السعر قبل الخصم','التصنيف','إيموجي','روابط الصور','متوفر','الرقم','التاجر'];
const VEH_SHEET = 'المركبات';
const VEH_HEAD = ['النوع','الحالة','الاسم','السنة','السعر ($)','الكيلومترات','المدينة','الهاتف','واتساب','الوصف','روابط الصور','التاجر','ظاهر','الرقم'];
const DIR_SHEET = 'الدليل';
const DIR_HEAD = ['النوع','الاسم','المدينة','الهاتف','واتساب','الخريطة','الوصف','ظاهر','الصورة','رمز التعديل (مشفّر)','تاريخ التقديم','آخر تعديل'];
const s_ = v => { v = String(v == null ? '' : v).slice(0, 500); return /^[=+\-@]/.test(v) ? "'" + v : v; };

function doGet(e) {
  const q = (e && e.parameter) || {};
  if (q.pros) {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let ds = ss.getSheetByName(DIR_SHEET);
    if (!ds) {
      ds = ss.insertSheet(DIR_SHEET); ds.appendRow(DIR_HEAD); ds.setFrozenRows(1);
      ds.appendRow(['محلات', 'مثال: محل الأمل', 'قامشلو', '0933000000', '', '', 'أدوات منزلية', 'لا', '', '', '', '']); // مخفي لأن "ظاهر" = لا
    }
    fixDirHead_(ds);
    const dv = ds.getDataRange().getValues(), dout = [], wm = worksMap_();
    for (let i = 1; i < dv.length; i++) {
      const r = dv[i];
      if (!r[1] || !r[3] || String(r[7]).trim() === 'لا') continue;
      dout.push({ type: r[0], name: r[1], city: r[2], phone: r[3], wa: r[4], map: r[5], desc: r[6], img: r[8], works: (wm[String(r[1]).trim()] || []).slice(0, WORK_MAX) });
    }
    return ContentService.createTextOutput(JSON.stringify({ pros: dout })).setMimeType(ContentService.MimeType.JSON);
  }
  if (q.vehicles) { // إعلانات السيارات والدراجات النارية (تبويب "المركبات")
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let vs = ss.getSheetByName(VEH_SHEET);
    if (!vs) {
      vs = ss.insertSheet(VEH_SHEET); vs.appendRow(VEH_HEAD); vs.setFrozenRows(1);
      vs.appendRow(['سيارة', 'مستعملة', 'مثال: كيا ريو', 2015, 6500, 120000, 'قامشلو', '0933000000', '', 'وصف قصير', '', '', 'لا']); // مخفي لأن "ظاهر" = لا
      vs.getRange(2, 1, 500, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['سيارة', 'دراجة نارية'], true).build());
      vs.getRange(2, 2, 500, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['جديدة', 'مستعملة'], true).build());
      vs.getRange(2, 13, 500, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['نعم', 'لا'], true).build());
    }
    const vv = vs.getDataRange().getValues(), vout = [];
    for (let i = 1; i < vv.length; i++) {
      const r = vv[i];
      if (!r[2] || ['لا', 'قيد المراجعة', 'محذوف'].indexOf(String(r[12]).trim()) !== -1) continue; // المعلّقة والمحذوفة ما بتظهر
      vout.push({ id: r[13] || i + 1, type: r[0], cond: r[1], name: r[2], year: r[3], price: r[4], km: r[5], city: r[6], phone: r[7], wa: r[8], desc: r[9], images: r[10], dealer: r[11] });
    }
    return json_({ vehicles: vout });
  }
  if (q.ratings) return json_({ ratings: ratingsMap_() });
  if (q.ads) return json_({ ads: adsList_() });
  if (q.products) {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let ps = ss.getSheetByName(PROD_SHEET);
    if (!ps) {
      ps = ss.insertSheet(PROD_SHEET); ps.appendRow(PROD_HEAD); ps.setFrozenRows(1);
      ps.appendRow(['مثال: صابون غار', 'قطعة 200 غ', 3, '', 'مواد غذائية', '🧼', '', 'لا', '']); // مخفي لأن "متوفر" = لا
    }
    if (ps.getRange(1, 10).getValue() !== 'التاجر') ps.getRange(1, 10).setValue('التاجر');
    const v = ps.getDataRange().getValues(), out = [];
    for (let i = 1; i < v.length; i++) {
      const r = v[i];
      if (!r[0] || ['لا', 'قيد المراجعة', 'محذوف'].indexOf(String(r[7]).trim()) !== -1) continue; // المنتجات المعلّقة والمحذوفة ما بتظهر
      out.push({ id: r[8] || i + 1, name: r[0], desc: r[1], price: r[2], old: r[3], cat: r[4], emoji: r[5], images: r[6], shop: r[9] });
    }
    return ContentService.createTextOutput(JSON.stringify({ products: out })).setMimeType(ContentService.MimeType.JSON);
  }
  if (q.tracks) { // حالات عدة طلبات بطلب واحد (للإشعارات داخل المتجر)
    const ids = String(q.tracks).split(',').map(function (x) { return x.trim().toUpperCase(); }).filter(Boolean).slice(0, 20);
    const tv = sheet_().getDataRange().getValues(), st = {};
    for (let i = 1; i < tv.length; i++) { const k = String(tv[i][1]).trim().toUpperCase(); if (ids.indexOf(k) !== -1) st[k] = String(tv[i][HEAD.length - 1]); }
    return json_({ statuses: st });
  }
  const id = String((e && e.parameter && e.parameter.track) || '').trim().toUpperCase();
  let out = { found: false };
  if (id) {
    const v = sheet_().getDataRange().getValues();
    for (let i = 1; i < v.length; i++) {
      if (String(v[i][1]).trim().toUpperCase() === id) { out = { found: true, status: String(v[i][HEAD.length - 1]) }; break; }
    }
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ================= تسجيل وتعديل المحلات والمعلمين من المتجر ================= */
const PHOTO_FOLDER = 'متجري - صور الدليل';
const TYPES = { sanelec: 'صحية وكهرباء', gypsum: 'جبسين بورد ودهان', build: 'بناء', plaster: 'زريقة وتنعيم', ceramic: 'سيراميك', super: 'سوبر ماركت', mini: 'ميني ماركت', clothes: 'محلات البسة', cars: 'تاجر سيارات', bikes: 'تاجر دراجات نارية',
  plumb: 'صحية وكهرباء', elec: 'صحية وكهرباء', paint: 'جبسين بورد ودهان', shops: 'ميني ماركت' }; // الأخيرة قديمة للتوافق

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function digits_(v) { return String(v == null ? '' : v).replace(/\D/g, '').replace(/^00/, ''); }
function last9_(v) { return digits_(v).slice(-9); }
function validPhone_(v) { return /^(963|0)?9\d{8}$/.test(digits_(v)); }
function hash_(code) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'dir|' + code)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
function rateLeft_(key, max) { return Number(CacheService.getScriptCache().get(key) || 0) < max; }
function rateHit_(key, secs) { const c = CacheService.getScriptCache(); c.put(key, String(Number(c.get(key) || 0) + 1), secs); }
function fixDirHead_(ds) {
  for (let i = 0; i < DIR_HEAD.length; i++) if (ds.getRange(1, i + 1).getValue() !== DIR_HEAD[i]) ds.getRange(1, i + 1).setValue(DIR_HEAD[i]);
}
function dirSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let ds = ss.getSheetByName(DIR_SHEET);
  if (!ds) { ds = ss.insertSheet(DIR_SHEET); ds.setFrozenRows(1); }
  fixDirHead_(ds);
  return ds;
}
function folder_() {
  const it = DriveApp.getFoldersByName(PHOTO_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);
}
// يستقبل صورة مضغوطة من المتجر (رابط بيانات)، يتأكد منها، ويحفظها بمجلد على التخزين السحابي
function savePhoto_(dataUrl, label, big) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/.exec(String(dataUrl || ''));
  if (!m || m[1].length > (big ? 220000 : 160000)) return { err: 'photo' };
  const bytes = Utilities.base64Decode(m[1]);
  if (bytes.length < 200 || bytes.length > (big ? 160000 : 120000) || (bytes[0] & 255) !== 0xFF || (bytes[1] & 255) !== 0xD8) return { err: 'photo' };
  const nm = String(label || 'img').replace(/[^\w\u0600-\u06FF]/g, '').slice(0, 20) || 'img';
  const f = folder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', nm + '_' + Date.now() + '.jpg'));
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
  catch (err) { console.error(err); f.setTrashed(true); return { err: 'share' }; } // مثلاً حساب جوجل للعمل بيمنع المشاركة العامة
  return { url: 'https://drive.google.com/file/d/' + f.getId() + '/view' };
}
function httpsOnly_(u) { u = String(u || '').trim().slice(0, 300); return /^https:\/\//i.test(u) ? u : ''; }

function applyPro_(d) {
  if (d.website) return json_({ ok: true }); // خانة مخفية: إذا انملت يعني روبوت
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const type = TYPES[String(d.type || '')], name = String(d.name || '').trim().slice(0, 60), ph = digits_(d.phone), code = String(d.code || '');
    if (!type || !name || !validPhone_(ph) || !/^[A-HJ-NP-Z2-9]{8}$/.test(code)) return json_({ ok: false, error: 'invalid' });
    // حد للحماية من الطلبات الوهمية: 40 تسجيل ناجح بالساعة، و10 محاولات بالساعة لكل رقم
    if (!rateLeft_('apply_ok', 40) || !rateLeft_('apply_' + last9_(ph), 10)) return json_({ ok: false, error: 'rate' });
    rateHit_('apply_' + last9_(ph), 3600);
    const ds = dirSheet_(), v = ds.getDataRange().getValues();
    for (let i = 1; i < v.length; i++) {
      if (last9_(v[i][3]) === last9_(ph)) return json_({ ok: false, error: 'exists' });
      if (String(v[i][1]).trim() === name) return json_({ ok: false, error: 'name' });
    }
    let img = '';
    if (d.photo) { const r = savePhoto_(d.photo, name); if (r.err) return json_({ ok: false, error: r.err }); img = r.url; }
    const wa = digits_(d.wa);
    ds.appendRow([type, s_(name), s_(String(d.city || '').slice(0, 40)), "'" + ph.slice(0, 15), wa && validPhone_(wa) ? "'" + wa : '', httpsOnly_(d.map), s_(String(d.desc || '').slice(0, 160)), 'لا', img, hash_(code), new Date(), '']);
    const row = ds.getLastRow();
    ds.getRange(row, 8).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['نعم', 'لا'], true).build());
    ds.getRange(row, 1, 1, DIR_HEAD.length).setBackground('#fff3cd'); // أصفر = بانتظار موافقتك: غيّر "ظاهر" إلى نعم وامسح اللون
    rateHit_('apply_ok', 3600);
    return json_({ ok: true });
  } finally { lock.releaseLock(); }
}

function authOwner_(d) { // يتأكد من رقم الهاتف + رمز التعديل ويرجّع صف المحل
  const ph = digits_(d.phone), code = String(d.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!validPhone_(ph) || code.length !== 8) return { err: 'invalid' };
  const cache = CacheService.getScriptCache(), fk = 'fail_' + last9_(ph);
  if (Number(cache.get(fk) || 0) >= 5) return { err: 'rate' };
  const ds = dirSheet_(), v = ds.getDataRange().getValues(), h = hash_(code);
  for (let i = 1; i < v.length; i++) {
    if (last9_(v[i][3]) === last9_(ph) && String(v[i][9]) === h) { cache.remove(fk); return { ds: ds, row: i + 1, name: String(v[i][1]).trim() }; }
  }
  cache.put(fk, String(Number(cache.get(fk) || 0) + 1), 3600);
  return { err: 'auth' };
}

function updatePro_(d) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const a = authOwner_(d);
    if (a.err) return json_({ ok: false, error: a.err });
    const ds = a.ds, row = a.row;
    let img;
    if (d.photo) { const r = savePhoto_(d.photo, a.name); if (r.err) return json_({ ok: false, error: r.err }); ds.getRange(row, 9).setValue(r.url); img = r.url; }
    if (d.city) ds.getRange(row, 3).setValue(s_(String(d.city).slice(0, 40)));
    if (d.wa) { const w = digits_(d.wa); if (validPhone_(w)) ds.getRange(row, 5).setValue("'" + w); }
    if (d.map) { const m = httpsOnly_(d.map); if (m) ds.getRange(row, 6).setValue(m); }
    if (d.desc) ds.getRange(row, 7).setValue(s_(String(d.desc).slice(0, 160)));
    ds.getRange(row, 12).setValue(new Date());
    return json_({ ok: true, img: img });
  } finally { lock.releaseLock(); }
}

/* ===== معرض الأعمال: صور من شغل المعلم أو منتجات المحل ===== */
const WORK_SHEET = 'أعمال';
const WORK_HEAD = ['المعرّف', 'الاسم', 'الصورة', 'الوصف', 'ظاهر', 'التاريخ'];
const WORK_MAX = 12;
function workSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let ws = ss.getSheetByName(WORK_SHEET);
  if (!ws) { ws = ss.insertSheet(WORK_SHEET); ws.appendRow(WORK_HEAD); ws.setFrozenRows(1); }
  return ws;
}
function worksMap_() {
  const ws = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(WORK_SHEET), m = {};
  if (!ws) return m;
  const v = ws.getDataRange().getValues();
  for (let i = v.length - 1; i >= 1; i--) { // الأحدث أولاً
    const r = v[i], k = String(r[1]).trim();
    if (!k || !r[2] || String(r[4]).trim() === 'لا') continue;
    (m[k] = m[k] || []).push({ id: String(r[0]), u: r[2], c: r[3] });
  }
  return m;
}
function trashFile_(url) {
  const m = /(?:\/d\/|[?&]id=)([\w-]{10,})/.exec(String(url || ''));
  if (m) { try { DriveApp.getFileById(m[1]).setTrashed(true); } catch (e) {} }
}
function addWork_(d) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const a = authOwner_(d);
    if (a.err) return json_({ ok: false, error: a.err });
    if (!d.photo) return json_({ ok: false, error: 'photo' });
    const rk = 'work_' + last9_(d.phone);
    if (!rateLeft_(rk, 20)) return json_({ ok: false, error: 'rate' });
    const ws = workSheet_(), v = ws.getDataRange().getValues();
    let n = 0;
    for (let i = 1; i < v.length; i++) if (String(v[i][1]).trim() === a.name && String(v[i][4]).trim() !== 'لا') n++;
    if (n >= WORK_MAX) return json_({ ok: false, error: 'full' });
    const r = savePhoto_(d.photo, a.name, true);
    if (r.err) return json_({ ok: false, error: r.err });
    const id = 'w' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    ws.appendRow([id, a.name, r.url, s_(String(d.caption || '').slice(0, 80)), 'نعم', new Date()]);
    rateHit_(rk, 3600);
    return json_({ ok: true, id: id, url: r.url });
  } finally { lock.releaseLock(); }
}
function delWork_(d) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const a = authOwner_(d);
    if (a.err) return json_({ ok: false, error: a.err });
    const id = String(d.id || '').slice(0, 40), ws = workSheet_(), v = ws.getDataRange().getValues();
    for (let i = 1; i < v.length; i++) {
      if (String(v[i][0]) === id && String(v[i][1]).trim() === a.name) { ws.getRange(i + 1, 5).setValue('لا'); trashFile_(v[i][2]); return json_({ ok: true }); }
    }
    return json_({ ok: false, error: 'notfound' });
  } finally { lock.releaseLock(); }
}

/* ===== رابط واتساب جاهز لإبلاغ الزبون بحالة طلبو (عمود M بتبويب الطلبات) ===== */
const STORE_NAME = 'متجري';
const ADMIN_EMAIL_ON = true; // true: بيوصلك إيميل لكل طلب جديد وإلغاء. خليها false لإيقاف الإيميل بس (إشعارات الجوال بتضل شغالة)
const STORE_URL = 'https://my-storesy.github.io/store/';
const NOTIFY_COL = 13;
function notifyFormula_(r) {
  return '=HYPERLINK("https://wa.me/963"&RIGHT(D' + r + ',9)&"?text="&ENCODEURL("مرحباً "&C' + r + '&"، حالة طلبك رقم "&B' + r + '&" من ' + STORE_NAME + ': "&L' + r + '&"."),"أرسل للزبون")';
}
function fixOrdersHead_(sh) { if (sh.getRange(1, NOTIFY_COL).getValue() !== 'إشعار واتساب') sh.getRange(1, NOTIFY_COL).setValue('إشعار واتساب'); }

/* ===== قائمة "متجري" داخل الجدول ===== */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('متجري')
    .addItem('إنشاء رمز تعديل للصف المحدد (تبويب الدليل)', 'menuOwnerCode')
    .addItem('منح صلاحيات التخزين السحابي (مرة واحدة)', 'menuAuthorize')
    .addItem('فحص وإصلاح صور الدليل والأعمال', 'menuFixImages')
    .addItem('إضافة روابط واتساب لكل الطلبات', 'menuOrderLinks')
    .addItem('تفعيل إشعارات الجوال', 'menuPush')
    .addItem('إصلاح/تثبيت إشعارات الجوال', 'menuPushFix')
    .addItem('تجربة إشعار على رقم', 'menuPushTest')
    .addItem('إصلاح عناوين الأعمدة (الصف الأول)', 'menuFixHeaders')
    .addItem('ربط جوالي لإشعارات الإدارة', 'menuAdminLink')
    .addItem('فحص الإشعارات', 'menuPushCheck')
    .addToUi();
}
// مفيد للمحلات اللي كتبتها أنت بإيدك: بيعطيك رمز تسلّمو لصاحب المحل ليعدّل بروفايلو
function menuOwnerCode() {
  const ui = SpreadsheetApp.getUi(), sh = SpreadsheetApp.getActiveSheet();
  if (sh.getName() !== DIR_SHEET) { ui.alert('افتح تبويب "الدليل" واختر أي خلية بصف المحل.'); return; }
  const row = sh.getActiveCell().getRow();
  if (row < 2) { ui.alert('اختر صف محل أو معلم.'); return; }
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) code += A[Math.floor(Math.random() * A.length)];
  fixDirHead_(sh);
  sh.getRange(row, 10).setValue(hash_(code));
  ui.alert('رمز التعديل لـ "' + sh.getRange(row, 2).getValue() + '":\n\n' + code.slice(0, 4) + '-' + code.slice(4) + '\n\nسلّمو لصاحب المحل. هاد الرمز ما بينعرض مرة تانية (بينحفظ مشفّر).');
}
function menuAuthorize() {
  folder_(); CacheService.getScriptCache(); LockService.getScriptLock(); MailApp.getRemainingDailyQuota();
  SpreadsheetApp.getUi().alert('تمام، الصلاحيات انمنحت. هلأ اعمل نشر جديد: نشر ثم إدارة عمليات النشر ثم القلم ثم إصدار جديد.');
}
// يتأكد إنو كل صورة بتبويب الدليل والأعمال ملفها على التخزين السحابي مشارك "أي شخص معو الرابط"، وبيصلّح اللي مو مشارك
function menuFixImages() {
  const ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActiveSpreadsheet();
  let ok = 0, fixed = 0;
  const bad = [];
  [[DIR_SHEET, 9], [WORK_SHEET, 3]].forEach(function (t) {
    const sh = ss.getSheetByName(t[0]);
    if (!sh) return;
    const v = sh.getDataRange().getValues();
    for (let i = 1; i < v.length; i++) {
      const u = String(v[i][t[1] - 1] || '').trim();
      if (!u) continue;
      const m = /(?:\/d\/|[?&]id=)([\w-]{10,})/.exec(u);
      if (!m) { bad.push(t[0] + ' صف ' + (i + 1) + ': الرابط مو من التخزين السحابي'); continue; }
      try {
        const f = DriveApp.getFileById(m[1]), acc = f.getSharingAccess();
        if (acc === DriveApp.Access.ANYONE_WITH_LINK || acc === DriveApp.Access.ANYONE) ok++;
        else { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); fixed++; }
      } catch (e) { bad.push(t[0] + ' صف ' + (i + 1) + ': ما قدرت أوصل للملف (محذوف أو من حساب تاني)'); }
    }
  });
  ui.alert('سليمة: ' + ok + '\nانصلّحت (صارت مشاركة): ' + fixed + '\nفيها مشكلة: ' + bad.length + (bad.length ? '\n\n' + bad.slice(0, 15).join('\n') : ''));
}
function menuOrderLinks() {
  const sh = sheet_(), n = sh.getLastRow();
  fixOrdersHead_(sh);
  for (let r = 2; r <= n; r++) sh.getRange(r, NOTIFY_COL).setFormula(notifyFormula_(r));
  SpreadsheetApp.getUi().alert('تمام. انضاف رابط واتساب لـ ' + Math.max(n - 1, 0) + ' طلب (عمود "إشعار واتساب"). غيّر الحالة، وبعدين اضغط الرابط لتبعتها للزبون.');
}

/* ===== إشعارات الجوال =====
   المفتاح السري بينحفظ بخصائص السكربت فقط، مو بالكود ولا على جيت هاب. */
function pushOS_(ext, msg) {
  const p = PropertiesService.getScriptProperties(), id = String(p.getProperty('OS_APP_ID') || '').trim(), key = String(p.getProperty('OS_KEY') || '').trim();
  ext = String(ext || '').trim();
  if (!id || !key || !ext) return { ok: false, info: 'الإعدادات ناقصة أو رقم الزبون فاضي' };
  if (id !== OS_APP_ID_EXPECTED) return { ok: false, info: 'معرّف التطبيق المحفوظ مو نفس المتجر. أعد تفعيل الإشعارات من القائمة.' };
  const payload = JSON.stringify({ app_id: id, target_channel: 'push', include_aliases: { external_id: [ext] }, headings: { en: STORE_NAME, ar: STORE_NAME }, contents: { en: msg, ar: msg }, url: STORE_URL });
  let r, body = '', code = 0;
  ['Key ', 'Bearer '].some(function (pre) { // البادئة الأولى معتمدة رسمياً، والثانية احتياطية لأي مفتاح جديد
    try {
      r = UrlFetchApp.fetch('https://api.onesignal.com/notifications', { method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { Authorization: pre + key }, payload: payload });
      code = r.getResponseCode(); body = String(r.getContentText() || '').slice(0, 400);
      return code !== 401 && code !== 403;
    } catch (err) { body = String(err && err.message || err).slice(0, 300); return false; }
  });
  let n = 0; try { const j = JSON.parse(body); n = Number(j.recipient_count || 0); } catch (e) {}
  const ok = code >= 200 && code < 300 && n > 0 && !/invalid_aliases|"errors"/.test(body);
  console.log('إرسال إشعار: رمز ' + code + ' | المستلمون ' + n + ' | ' + body);
  try { p.setProperty('LAST_PUSH', code + ' | ' + n + ' | ' + new Date().toISOString()); } catch (e) {}
  return { ok: ok, n: n, info: body };
}
// إشعار لصاحب المتجر: جواله (إذا ربطتو من القائمة) + إيميل الحساب
function notifyAdmin_(msg) {
  try {
    const alias = PropertiesService.getScriptProperties().getProperty('ADMIN_ALIAS');
    if (alias) pushOS_(alias, msg);
  } catch (err) { console.error(err); }
  if (!ADMIN_EMAIL_ON) return;
  try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), STORE_NAME + ': ' + msg.slice(0, 60), msg + '\n\n' + SpreadsheetApp.getActiveSpreadsheet().getUrl()); } catch (err) { console.error(err); }
}
/* ===== تقييمات المنتجات: بتنحفظ "قيد المراجعة" وبتظهر بالمتجر لما تغيّر الحالة إلى نعم ===== */
function rateSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(RATE_SHEET);
  if (!sh) { sh = ss.insertSheet(RATE_SHEET); sh.appendRow(RATE_HEAD); sh.setFrozenRows(1); }
  if (sh.getRange(1, 1).getValue() !== RATE_HEAD[0]) sh.getRange(1, 1, 1, RATE_HEAD.length).setValues([RATE_HEAD]);
  return sh;
}
function rate_(d) {
  const pid = String(d.pid || '').trim().slice(0, 40);
  const stars = Math.max(1, Math.min(5, Number(d.stars) || 0));
  if (!pid || !stars) return json_({ ok: false, error: 'invalid' });
  const dev = String(d.dev || 'x').slice(0, 24);
  if (!rateLeft_('rate_' + dev, 5)) return json_({ ok: false, error: 'rate' });
  const sh = rateSheet_(), v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][7]).trim() === dev && String(v[i][0]).trim() === pid && String(v[i][5]).trim() !== 'مرفوض') return json_({ ok: false, error: 'dup' });
  }
  sh.appendRow([pid, s_(String(d.pname || '').slice(0, 80)), stars, s_(String(d.name || '').slice(0, 30)), s_(String(d.comment || '').slice(0, 200)), 'قيد المراجعة', new Date(), dev]);
  const r = sh.getLastRow();
  sh.getRange(r, 6).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['نعم', 'قيد المراجعة', 'مرفوض'], true).build());
  rateHit_('rate_' + dev, 86400);
  notifyAdmin_('⭐ تقييم جديد بانتظار المراجعة: ' + String(d.pname || pid).slice(0, 60) + ' (' + stars + '/5) — غيّر "الحالة" إلى نعم بتبويب التقييمات');
  return json_({ ok: true });
}
function ratingsMap_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(RATE_SHEET);
  const m = {};
  if (!sh) return m;
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    const r = v[i], id = String(r[0]).trim();
    if (!id || String(r[5]).trim() !== 'نعم') continue;
    const stars = Math.max(1, Math.min(5, Number(r[2]) || 0));
    if (!stars) continue;
    const d = new Date(r[6]);
    const date = isNaN(d.getTime()) ? '' : Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
    const x = (m[id] = m[id] || { a: 0, n: 0, r: [] });
    x.n++; x.a += stars;
    x.r.push({ s: stars, n: String(r[3] || ''), c: String(r[4] || ''), d: date });
  }
  Object.keys(m).forEach(function (k) { m[k].a = Math.round((m[k].a / m[k].n) * 10) / 10; m[k].r = m[k].r.slice(0, 20); });
  return m;
}
function cancelOrder_(d) {
  const no = String(d.order || '').trim().toUpperCase(), ph = last9_(d.phone);
  if (!no || ph.length !== 9) return json_({ ok: false, error: 'invalid' });
  const rk = 'cx_' + ph;
  if (!rateLeft_(rk, 10)) return json_({ ok: false, error: 'rate' });
  rateHit_(rk, 3600);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(), v = sh.getDataRange().getValues();
    for (let i = 1; i < v.length; i++) {
      if (String(v[i][1]).trim().toUpperCase() !== no) continue;
      if (last9_(v[i][3]) !== ph) return json_({ ok: false, error: 'mismatch' });
      const st = String(v[i][HEAD.length - 1]).trim();
      if (st === 'ملغي') return json_({ ok: true });
      if (st !== STATUSES[0] && st !== STATUSES[1]) return json_({ ok: false, error: 'status' });
      sh.getRange(i + 1, HEAD.length).setValue('ملغي');
      notifyAdmin_('❌ الزبون ' + v[i][2] + ' ألغى الطلب ' + no + ' (' + v[i][10] + '$) — هاتفو ' + String(v[i][3]).replace("'", ''));
      return json_({ ok: true });
    }
    return json_({ ok: false, error: 'notfound' });
  } finally { lock.releaseLock(); }
}
function menuAdminLink() { // بيعطيك رابط تفتحو على جوالك مرة وحدة ليوصلك إشعار الطلبات والإلغاء
  const p = PropertiesService.getScriptProperties();
  let a = p.getProperty('ADMIN_ALIAS');
  if (!a) { a = 'adm'; for (let i = 0; i < 16; i++) a += '0123456789abcdef'[Math.floor(Math.random() * 16)]; p.setProperty('ADMIN_ALIAS', a); }
  SpreadsheetApp.getUi().alert('افتح هالرابط على جوالك (المتجر مثبّت على الشاشة الرئيسية)، بعدين اضغط 🔔 وفعّل الإشعارات:\n\n' + STORE_URL + '#admin=' + a + '\n\nلا تعطي الرابط لحدا. بيوصلك إشعار لكل طلب جديد ولكل إلغاء.');
}
// بيشتغل لما تغيّر عمود "الحالة" بتبويب الطلبات (المشغّل التلقائي مثبّت من القائمة)
function onOrderEdit_(e) {
  try {
    if (!e || !e.range) return;
    const sh = e.range.getSheet();
    if (sh.getName() === DIR_SHEET) { // موافقة على بروفايل: "ظاهر" صارت نعم
      const rw = e.range.getRow();
      if (e.range.getColumn() !== 8 || rw < 2 || e.range.getNumRows() > 1) return;
      const nv = String(e.value || '').trim();
      if (nv !== 'نعم' || nv === String(e.oldValue || '').trim()) return;
      const pr = sh.getRange(rw, 1, 1, 8).getValues()[0];
      sh.getRange(rw, 1, 1, DIR_HEAD.length).setBackground(null);
      const res = pushOS_(last9_(pr[3]), 'تمت الموافقة على ملفك "' + pr[1] + '" وصار ظاهر بدليل ' + STORE_NAME + ' ✓');
      console.log('موافقة الإشعار: ' + JSON.stringify(res));
      return;
    }
    if (sh.getName() === PROD_SHEET) { // موافقة على منتج تاجر: "متوفر" صارت نعم
      const rw = e.range.getRow();
      if (e.range.getColumn() !== 8 || rw < 2 || e.range.getNumRows() > 1) return;
      const nv = String(e.value || '').trim();
      if (nv !== 'نعم' || String(e.oldValue || '').trim() !== 'قيد المراجعة') return;
      const pr = sh.getRange(rw, 1, 1, 10).getValues()[0], shop = String(pr[9] || '').trim();
      if (!shop) return;
      const dv = dirSheet_().getDataRange().getValues();
      for (let i = 1; i < dv.length; i++) {
        if (String(dv[i][1]).trim() === shop) { pushOS_(last9_(dv[i][3]), 'تمت الموافقة على منتجك "' + pr[0] + '" وصار ظاهر بالمتجر ✓'); break; }
      }
      return;
    }
    if (sh.getName() === VEH_SHEET) { // موافقة على مركبة: "ظاهر" صارت نعم
      const rw = e.range.getRow();
      if (e.range.getColumn() !== 13 || rw < 2 || e.range.getNumRows() > 1) return;
      if (String(e.value || '').trim() !== 'نعم' || String(e.oldValue || '').trim() !== 'قيد المراجعة') return;
      const vr = sh.getRange(rw, 1, 1, 13).getValues()[0], dealer = String(vr[11] || '').trim();
      const dv2 = dirSheet_().getDataRange().getValues();
      for (let i = 1; i < dv2.length; i++) {
        if (String(dv2[i][1]).trim() === dealer) { pushOS_(last9_(dv2[i][3]), 'تمت الموافقة على إعلان "' + vr[2] + '" وصار ظاهر بقسم المركبات ✓'); break; }
      }
      return;
    }
    if (sh.getName() === ADS_SHEET) { // موافقة على إعلان: "الحالة" صارت نعم
      const rw = e.range.getRow();
      if (e.range.getColumn() !== 11 || rw < 2 || e.range.getNumRows() > 1) return;
      if (String(e.value || '').trim() !== 'نعم' || String(e.oldValue || '').trim() !== 'قيد المراجعة') return;
      const ar = sh.getRange(rw, 1, 1, 8).getValues()[0];
      pushOS_(last9_(ar[6]), 'تمت الموافقة على إعلانك "' + ar[1] + '" وصار ظاهر بقسم الإعلانات ✓');
      return;
    }
    if (sh.getName() === DEL_SHEET) { // تأكيد طلب حذف بروفايل: غيّر "الحالة" إلى تم الحذف أو مرفوض وبيوصل المستخدم إشعار
      const rw = e.range.getRow();
      if (e.range.getColumn() !== 5 || rw < 2 || e.range.getNumRows() > 1) return;
      const nv = String(e.value || '').trim();
      if (nv === String(e.oldValue || '').trim() || ['تم الحذف', 'مرفوض'].indexOf(nv) === -1) return;
      const dr = sh.getRange(rw, 1, 1, 5).getValues()[0], ph = last9_(dr[2]);
      if (nv === 'تم الحذف') {
        if (DEL_AUTO_HIDE) softDeleteProfile_(ph, String(dr[1]).trim());
        pushOS_(ph, 'تم تأكيد حذف ملفك من ' + STORE_NAME + ' بناءً على طلبك. شكراً لك.');
      } else {
        clearDirHighlight_(ph);
        pushOS_(ph, 'ما قدرنا ننفّذ طلب حذف ملفك حالياً. تواصل معنا على واتساب للتفاصيل.');
      }
      return;
    }
    if (sh.getName() !== SHEET_NAME || e.range.getColumn() !== HEAD.length || e.range.getRow() < 2 || e.range.getNumRows() > 1) return;
    const st = String(e.value || '').trim();
    if (!st || st === String(e.oldValue || '').trim()) return;
    const row = sh.getRange(e.range.getRow(), 1, 1, HEAD.length).getValues()[0];
    const ph = last9_(row[3]);
    if (!ph) return;
    const res = pushOS_(ph, 'طلبك رقم ' + row[1] + ': ' + st);
    console.log('طلب ' + row[1] + ' ← ' + st + ' | ' + (res.ok ? 'أُرسل' : 'لم يُرسل') + ' | المستلمون ' + (res.n || 0));
  } catch (err) { console.error(err); }
}
function menuPush() {
  const ui = SpreadsheetApp.getUi(), p = PropertiesService.getScriptProperties();
  const a = ui.prompt('معرّف تطبيق الإشعارات', 'الصق المعرّف (غير سري):', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  const k = ui.prompt('مفتاح إرسال الإشعارات', 'الصق مفتاح الإرسال (سري، يُحفظ داخل السكربت فقط):', ui.ButtonSet.OK_CANCEL);
  if (k.getSelectedButton() !== ui.Button.OK) return;
  const id = a.getResponseText().trim(), key = k.getResponseText().trim();
  if (!/^[0-9a-f-]{36}$/i.test(id) || key.length < 20) { ui.alert('المعرّف أو المفتاح غير صحيح، تأكد من النسخ.'); return; }
  if (id !== OS_APP_ID_EXPECTED) { ui.alert('هاد المعرّف مو تطبيق المتجر. لازم يكون: ' + OS_APP_ID_EXPECTED); return; }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(key)) { ui.alert('اللي لصقتو بخانة المفتاح هو المعرّف مو المفتاح. المفتاح أطول وبيبدأ غالباً بالبادئة os_v2_app_'); return; }
  if (/^os_v2_org_/i.test(key)) { ui.alert('هاد مفتاح المنظمة وليس مفتاح التطبيق. لازم مفتاح التطبيق من إعدادات التطبيق نفسه.'); return; }
  p.setProperties({ OS_APP_ID: id, OS_KEY: key, LAST_PUSH: '' });
  installTrigger_();
  ui.alert('تم. بيوصل إشعار لجوال الزبون لما تتغيّر "الحالة" بالطلبات، ولصاحب المحل لما تغيّر "ظاهر" إلى نعم بالدليل.\nجرّب من "تجربة إشعار على رقم".');
}
function installTrigger_() { // بيحذف القديم وبيعمل جديد (ضروري بعد أي تحديث صلاحيات)
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'onOrderEdit_') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onOrderEdit_').forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
}
function menuPushCheck() { // فحص سريع: ليش الإشعارات ما عم توصل؟
  const p = PropertiesService.getScriptProperties();
  const id = String(p.getProperty('OS_APP_ID') || '').trim(), key = String(p.getProperty('OS_KEY') || '').trim();
  const tr = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'onOrderEdit_'; }).length;
  SpreadsheetApp.getUi().alert('معرّف التطبيق: ' + (id ? (id === OS_APP_ID_EXPECTED ? 'صحيح ✓' : 'مختلف عن المتجر ✗ — شغّل "تفعيل إشعارات الجوال"') : 'مفقود — شغّل "تفعيل إشعارات الجوال"') +
    '\nمفتاح إرسال الإشعارات: ' + (key ? 'محفوظ ✓ (طول ' + key.length + ')' : 'مفقود ✗') +
    '\nالمشغّل التلقائي: ' + (tr === 1 ? 'مثبّت ✓' : (tr ? 'مكرر (' + tr + ') — شغّل "إصلاح/تثبيت" ' : 'مفقود ✗ — شغّل "إصلاح/تثبيت"')) +
    '\nآخر إرسال: ' + (p.getProperty('LAST_PUSH') || 'ما في إرسال بعد') +
    '\n\nإذا كلشي تمام ولسا ما وصل إشعار: الزبون لازم يفتح المتجر على https واسمح بالإشعارات ويضع رقمو نفسه اللي بالطلب. جرّب "تجربة إشعار على رقم".');
}
function menuPushFix() { // إصلاح سريع بعد تحديث الكود أو تغيير الصلاحيات
  const p = PropertiesService.getScriptProperties();
  const id = String(p.getProperty('OS_APP_ID') || '').trim(), key = String(p.getProperty('OS_KEY') || '').trim();
  if (id !== OS_APP_ID_EXPECTED || !key) { SpreadsheetApp.getUi().alert('الإعدادات ناقصة أو معرّف التطبيق مختلف. شغّل "تفعيل إشعارات الجوال" أول.'); return; }
  installTrigger_();
  SpreadsheetApp.getUi().alert('تم تثبيت المشغّل التلقائي من جديد ✓\n\nمهم: إذا غيّرت كود السكربت، اعمل نشر جديد (نشر ← إدارة عمليات النشر ← قلم ← إصدار جديد) حتى يوصل تحديث doGet/doPost للمتجر.');
}
function menuPushTest() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('تجربة إشعار', 'اكتب رقم الزبون اللي فعّل الإشعارات (مثل 0933123456):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const res = pushOS_(last9_(r.getResponseText()), 'هاد إشعار تجريبي من ' + STORE_NAME);
  ui.alert(res.ok ? 'انبعت الإشعار.' : 'ما انبعت: ' + res.info + '\n(غالباً الرقم ما فعّل الإشعارات بعد.)');
}

/* ===== منتجات المحال (بتنضاف بحالة "قيد المراجعة" وبتظهر لما تغيّر "متوفر" إلى نعم) ===== */
const PROD_MAX = 40;
const SHOP_WORDS = ['سوبر', 'ميني', 'البسة', 'سيراميك', 'سيارات', 'دراجات', 'محلات'];
function prodSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let ps = ss.getSheetByName(PROD_SHEET);
  if (!ps) { ps = ss.insertSheet(PROD_SHEET); ps.appendRow(PROD_HEAD); ps.setFrozenRows(1); }
  if (ps.getRange(1, 10).getValue() !== 'التاجر') ps.getRange(1, 10).setValue('التاجر');
  return ps;
}
function addProd_(d) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const a = authOwner_(d);
    if (a.err) return json_({ ok: false, error: a.err });
    const type = String(a.ds.getRange(a.row, 1).getValue());
    if (!SHOP_WORDS.some(function (w) { return type.indexOf(w) !== -1; })) return json_({ ok: false, error: 'type' });
    const name = String(d.name || '').trim().slice(0, 80), price = Number(d.price), old = Number(d.old) || 0;
    const photos = Array.isArray(d.photos) ? d.photos.slice(0, 6) : [];
    const cat = String(d.cat || '').replace(/[&<>"']/g, '').trim().slice(0, 40) || type;
    if (name.length < 2 || !(price > 0) || price > 1000000 || !photos.length) return json_({ ok: false, error: 'invalid' });
    const rk = 'prod_' + last9_(d.phone);
    if (!rateLeft_(rk, 10)) return json_({ ok: false, error: 'rate' });
    const ps = prodSheet_(), v = ps.getDataRange().getValues();
    let n = 0;
    for (let i = 1; i < v.length; i++) if (String(v[i][9]).trim() === a.name && String(v[i][7]).trim() !== 'محذوف') n++;
    if (n >= PROD_MAX) return json_({ ok: false, error: 'full' });
    const urls = [];
    for (let k = 0; k < photos.length; k++) {
      const r = savePhoto_(photos[k], a.name, true);
      if (r.err) { urls.forEach(trashFile_); return json_({ ok: false, error: r.err }); }
      urls.push(r.url);
    }
    const id = Math.floor(Date.now() / 1000);
    ps.appendRow([s_(name), s_(String(d.desc || '').slice(0, 160)), price, old > price ? old : '', s_(cat), '', urls.join(', '), 'قيد المراجعة', id, a.name]);
    ps.getRange(ps.getLastRow(), 8).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['نعم', 'لا', 'قيد المراجعة', 'محذوف'], true).build());
    rateHit_(rk, 3600);
    notifyAdmin_('🛍️ منتج جديد من "' + a.name + '": ' + name + ' (' + price + '$) — راجعو بتبويب المنتجات (قيد المراجعة)');
    return json_({ ok: true, id: id });
  } finally { lock.releaseLock(); }
}
function delProd_(d) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const a = authOwner_(d);
    if (a.err) return json_({ ok: false, error: a.err });
    const id = String(d.id || '').trim().slice(0, 20), ps = prodSheet_(), v = ps.getDataRange().getValues();
    for (let i = 1; i < v.length; i++) {
      if (String(v[i][8]).trim() === id && String(v[i][9]).trim() === a.name) {
        ps.getRange(i + 1, 8).setValue('محذوف');
        String(v[i][6]).split(/[\s,]+/).forEach(trashFile_);
        return json_({ ok: true });
      }
    }
    return json_({ ok: false, error: 'notfound' });
  } finally { lock.releaseLock(); }
}

/* ===== طلب حذف بروفايل: بينسجّل بتبويب "طلبات الحذف" وبيوصلك إشعار، وأنت بتراجع وبتحذف الصف من الدليل بنفسك ===== */
const DEL_SHEET = 'طلبات الحذف';
const DEL_HEAD = ['الوقت', 'الاسم', 'الهاتف', 'السبب', 'الحالة', 'واتساب'];
const DEL_STATUS = ['قيد المراجعة', 'تم الحذف', 'مرفوض'];
const DEL_AUTO_HIDE = true; // true: لما تأكّد الحذف بيختفي البروفايل ومنتجاته ومركباته وأعمالو من المتجر (بدون ما نمسح الملفات، تقدر ترجّعو)
function waFormula_(phone, msg) {
  return '=HYPERLINK("https://wa.me/963' + last9_(phone) + '?text=' + encodeURIComponent(msg) + '","فتح واتساب")';
}
function delReq_(d) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const a = authOwner_(d);
    if (a.err) return json_({ ok: false, error: a.err });
    const reason = String(d.reason || '').trim().slice(0, 300);
    if (reason.length < 5) return json_({ ok: false, error: 'invalid' });
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let ds = ss.getSheetByName(DEL_SHEET);
    if (!ds) { ds = ss.insertSheet(DEL_SHEET); ds.appendRow(DEL_HEAD); ds.setFrozenRows(1); }
    const v = ds.getDataRange().getValues(), ph = last9_(d.phone);
    for (let i = 1; i < v.length; i++) if (last9_(v[i][2]) === ph && String(v[i][4]).trim() === 'قيد المراجعة') return json_({ ok: false, error: 'pending' });
    ds.appendRow([new Date(), a.name, "'" + digits_(d.phone), s_(reason), 'قيد المراجعة']);
    const r = ds.getLastRow();
    ds.getRange(r, 5).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(DEL_STATUS, true).build());
    ds.getRange(r, 6).setFormula(waFormula_(d.phone, 'تم تأكيد حذف ملفك من ' + STORE_NAME + ' بناءً على طلبك.')); // احتياط لو الإشعارات مو مفعّلة عندو
    a.ds.getRange(a.row, 1, 1, DIR_HEAD.length).setBackground('#ffe0b2'); // علامة برتقالية على صف الدليل
    notifyAdmin_('🗑️ طلب حذف ملف "' + a.name + '" — السبب: ' + reason.slice(0, 120) + ' — أكّدو من تبويب طلبات الحذف');
    return json_({ ok: true });
  } finally { lock.releaseLock(); }
}
function clearDirHighlight_(ph) {
  const ds = dirSheet_(), v = ds.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (last9_(v[i][3]) === ph) ds.getRange(i + 1, 1, 1, DIR_HEAD.length).setBackground(null);
}
// إخفاء كل شي بيخص البروفايل (بدون حذف الملفات والصفوف)
function softDeleteProfile_(ph, name) {
  const ds = dirSheet_(), dv = ds.getDataRange().getValues();
  for (let i = 1; i < dv.length; i++) {
    if (last9_(dv[i][3]) === ph) { ds.getRange(i + 1, 8).setValue('لا'); ds.getRange(i + 1, 1, 1, DIR_HEAD.length).setBackground(null); name = name || String(dv[i][1]).trim(); }
  }
  if (!name) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ps = ss.getSheetByName(PROD_SHEET);
  if (ps) { const v = ps.getDataRange().getValues(); for (let i = 1; i < v.length; i++) if (String(v[i][9]).trim() === name) ps.getRange(i + 1, 8).setValue('محذوف'); }
  const vs = ss.getSheetByName(VEH_SHEET);
  if (vs) { const v = vs.getDataRange().getValues(); for (let i = 1; i < v.length; i++) if (String(v[i][11]).trim() === name) vs.getRange(i + 1, 13).setValue('محذوف'); }
  const ws = ss.getSheetByName(WORK_SHEET);
  if (ws) { const v = ws.getDataRange().getValues(); for (let i = 1; i < v.length; i++) if (String(v[i][1]).trim() === name) ws.getRange(i + 1, 5).setValue('لا'); }
}

/* ===== نشر مركبة (سيارة/دراجة نارية) من تاجر سيارات أو دراجات: لحد 10 صور، وبتنتظر موافقتك ===== */
const VEH_MAX = 30, VEH_PHOTOS = 10;
function vehSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let vs = ss.getSheetByName(VEH_SHEET);
  if (!vs) { vs = ss.insertSheet(VEH_SHEET); vs.appendRow(VEH_HEAD); vs.setFrozenRows(1); }
  if (vs.getRange(1, 14).getValue() !== 'الرقم') vs.getRange(1, 14).setValue('الرقم');
  return vs;
}
function addVeh_(d) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const a = authOwner_(d);
    if (a.err) return json_({ ok: false, error: a.err });
    const dtype = String(a.ds.getRange(a.row, 1).getValue());
    if (dtype.indexOf('سيارات') === -1 && dtype.indexOf('دراجات') === -1) return json_({ ok: false, error: 'type' });
    const isBike = /bike|دراج/i.test(String(d.type || '')), used = !/new|جديد/i.test(String(d.cond || ''));
    const name = String(d.name || '').trim().slice(0, 80);
    const year = String(d.year || '').replace(/[^\d]/g, '').slice(0, 4);
    const price = Number(d.price) || 0, km = Number(String(d.km || '').replace(/[^\d]/g, '')) || 0;
    const photos = Array.isArray(d.photos) ? d.photos.slice(0, VEH_PHOTOS) : [];
    if (name.length < 2 || !photos.length || price < 0 || price > 100000000 || (year && (Number(year) < 1950 || Number(year) > new Date().getFullYear() + 1))) return json_({ ok: false, error: 'invalid' });
    const rk = 'veh_' + last9_(d.phone);
    if (!rateLeft_(rk, 6)) return json_({ ok: false, error: 'rate' });
    const vs = vehSheet_(), v = vs.getDataRange().getValues();
    let n = 0;
    for (let i = 1; i < v.length; i++) if (String(v[i][11]).trim() === a.name && String(v[i][12]).trim() !== 'محذوف') n++;
    if (n >= VEH_MAX) return json_({ ok: false, error: 'full' });
    const urls = [];
    for (let k = 0; k < photos.length; k++) {
      const r = savePhoto_(photos[k], a.name, true);
      if (r.err) { urls.forEach(trashFile_); return json_({ ok: false, error: r.err }); }
      urls.push(r.url);
    }
    const dr = a.ds.getRange(a.row, 1, 1, 5).getValues()[0]; // النوع، الاسم، المدينة، الهاتف، واتساب
    const id = Math.floor(Date.now() / 1000);
    vs.appendRow([isBike ? 'دراجة نارية' : 'سيارة', used ? 'مستعملة' : 'جديدة', s_(name), year ? Number(year) : '', price || '', used ? km : '', s_(String(d.city || dr[2] || '').slice(0, 40)), "'" + digits_(dr[3]), dr[4] ? "'" + digits_(dr[4]) : '', s_(String(d.desc || '').slice(0, 300)), urls.join(', '), a.name, 'قيد المراجعة', id]);
    vs.getRange(vs.getLastRow(), 13).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['نعم', 'لا', 'قيد المراجعة', 'محذوف'], true).build());
    rateHit_(rk, 3600);
    notifyAdmin_('🚗 إعلان جديد من "' + a.name + '": ' + name + (price ? ' (' + price + '$)' : '') + ' — ' + urls.length + ' صور — راجعو بتبويب المركبات');
    return json_({ ok: true, id: id });
  } finally { lock.releaseLock(); }
}

/* ===== لو العناوين انخربطت (مثلاً لما جرّبت سكربت تاني): بيرجّع أسماء الأعمدة (الصف الأول بس، البيانات ما بتنلمس) ===== */
function menuFixHeaders() {
  const ui = SpreadsheetApp.getUi();
  if (ui.alert('إصلاح العناوين', 'رح أرجّع أسماء الأعمدة بالصف الأول للتبويبات الموجودة لأسماء هاد السكربت. البيانات ما بتتغيّر. أكمل؟', ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet(), done = [];
  [[SHEET_NAME, HEAD], [PROD_SHEET, PROD_HEAD], [VEH_SHEET, VEH_HEAD], [DIR_SHEET, DIR_HEAD], [RATE_SHEET, RATE_HEAD], [WORK_SHEET, WORK_HEAD], [DEL_SHEET, DEL_HEAD], [ADS_SHEET, ADS_HEAD]].forEach(function (t) {
    const sh = ss.getSheetByName(t[0]);
    if (sh) { sh.getRange(1, 1, 1, t[1].length).setValues([t[1]]); sh.setFrozenRows(1); done.push(t[0]); }
  });
  ui.alert('تم: ' + done.join('، '));
}

/* ===== الإعلانات: أي مستخدم بيرسل إعلان (حتى 3 صور) وبيظهر بقسم الإعلانات بعد ما تغيّر "الحالة" إلى نعم.
   عمود "مميز" = نعم بيخلي الإعلان يطلع أول وبشكل مميّز. الإعلان بيختفي لحاله بعد 30 يوم (المميز 60). ===== */
const ADS_SHEET = 'الإعلانات';
const ADS_HEAD = ['الوقت', 'العنوان', 'القسم', 'الوصف', 'السعر', 'المدينة', 'الهاتف', 'واتساب', 'روابط الصور', 'الاسم', 'الحالة', 'الرقم', 'مميز', 'الجهاز', 'الموقع'];
const ADS_CATS = ['بيع', 'شراء', 'إيجار', 'بيت للايجار', 'خدمات', 'وظائف', 'أخرى'];
const ADS_DAYS = 30, ADS_FEATURED_DAYS = 60;
function adsSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(ADS_SHEET);
  if (!sh) { sh = ss.insertSheet(ADS_SHEET); sh.appendRow(ADS_HEAD); sh.setFrozenRows(1); }
  if (sh.getRange(1, 15).getValue() !== 'الموقع') sh.getRange(1, 15).setValue('الموقع');
  return sh;
}
function sendAd_(d) {
  const title = String(d.title || '').trim().slice(0, 80), desc = String(d.desc || '').trim().slice(0, 400);
  const ph = last9_(d.phone), price = Number(d.price) || 0;
  const photos = Array.isArray(d.photos) ? d.photos.slice(0, 3) : [];
  if (title.length < 3 || desc.length < 10 || !/^9\d{8}$/.test(ph) || price < 0 || price > 100000000) return json_({ ok: false, error: 'invalid' });
  const dev = String(d.dev || 'x').slice(0, 24);
  if (!rateLeft_('ad_' + dev, 3) || !rateLeft_('adp_' + ph, 3)) return json_({ ok: false, error: 'rate' });
  const cat = ADS_CATS.indexOf(String(d.cat || '').trim()) !== -1 ? String(d.cat).trim() : 'أخرى';
  const loc = cat === 'بيت للايجار' ? s_(String(d.loc || '').slice(0, 80)) : '';
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const urls = [];
    for (let k = 0; k < photos.length; k++) {
      const r = savePhoto_(photos[k], title, true);
      if (r.err) { urls.forEach(trashFile_); return json_({ ok: false, error: r.err }); }
      urls.push(r.url);
    }
    const sh = adsSheet_(), id = Math.floor(Date.now() / 1000);
    sh.appendRow([new Date(), s_(title), cat, s_(desc), price || '', s_(String(d.city || '').slice(0, 40)), "'" + digits_(d.phone), "'" + digits_(d.phone), urls.join(', '), s_(String(d.name || '').slice(0, 40)), 'قيد المراجعة', id, '', dev, loc]);
    const r = sh.getLastRow();
    sh.getRange(r, 11).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['نعم', 'لا', 'قيد المراجعة', 'محذوف'], true).build());
    sh.getRange(r, 13).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['نعم', 'لا'], true).build());
    rateHit_('ad_' + dev, 21600);
    rateHit_('adp_' + ph, 21600);
    notifyAdmin_('📢 إعلان جديد (' + cat + '): ' + title.slice(0, 50) + ' — راجعو بتبويب الإعلانات');
    return json_({ ok: true, id: id });
  } finally { lock.releaseLock(); }
}
function adsList_() {
  const v = adsSheet_().getDataRange().getValues(), tz = Session.getScriptTimeZone(), now = Date.now(), out = [];
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    if (String(r[10]).trim() !== 'نعم' || !r[1]) continue;
    let t = new Date(r[0]).getTime();
    if (isNaN(t)) t = now;
    const feat = String(r[12]).trim() === 'نعم';
    if ((now - t) / 864e5 > (feat ? ADS_FEATURED_DAYS : ADS_DAYS)) continue;
    out.push({ id: r[11] || i + 1, title: r[1], cat: r[2], desc: r[3], price: r[4], city: r[5], phone: String(r[6]), wa: String(r[7] || ''), images: r[8], name: r[9], date: Utilities.formatDate(new Date(t), tz, 'yyyy-MM-dd'), featured: feat, loc: String(r[14] || '').slice(0, 80) });
  }
  out.sort(function (a, b) { return (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0); });
  return out.slice(0, 100);
}
