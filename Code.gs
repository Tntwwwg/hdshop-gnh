// HD Shop - backend bán hàng Hay Day (Google Apps Script + Google Sheets)
// BẮT BUỘC: đổi ADMIN_KEY thành mã riêng của bạn (ít nhất 12 ký tự, khó đoán). Chỉ mình bạn biết mã này.
const ADMIN_KEY = 'DOI_MA_NAY';

// Thông báo đơn mới qua Telegram (khuyến nghị, có thông báo đẩy lên điện thoại). Xem HUONG-DAN.md
const TELEGRAM_BOT_TOKEN = '';
const TELEGRAM_CHAT_ID = '';
// Hoặc/và qua email (để trống nếu không dùng)
const NOTIFY_EMAIL = '';

const MAX_LINES = 40;            // số món tối đa / đơn
const MAX_QTY = 9999;            // số lượng tối đa / món
const MAX_PENDING_PER_TAG = 3;   // 1 mã tag chỉ được có tối đa 3 đơn chưa xong
const MAX_ORDERS_PER_MIN = 15;   // chống spam toàn shop

const ITEM_H = ['id', 'cat', 'name', 'price', 'unit', 'emoji', 'note', 'active', 'soldout'];
const ORDER_H = ['code', 'time', 'tag', 'buyer', 'contact', 'note', 'items', 'total', 'status', 'seen', 'adminNote'];
const CFG_KEYS = ['shopName', 'intro', 'notice', 'shopTag', 'zalo', 'telegram', 'facebook', 'discord', 'phone', 'extra'];
const STATUSES = ['new', 'doing', 'done', 'cancel'];
const TZ = 'Asia/Bangkok';

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function sh_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
  }
  return sh;
}
function rows_(sh, h) {
  const n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, h.length).getValues().map(r => { const o = {}; h.forEach((k, i) => o[k] = r[i]); return o; });
}
function str_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max); }
function itemSheet_() { return sh_('SanPham', ITEM_H); }
function orderSheet_() { return sh_('DonHang', ORDER_H); }
function cfgSheet_() { return sh_('CauHinh', ['key', 'value']); }

function getItems_() {
  return rows_(itemSheet_(), ITEM_H).filter(r => r.id !== '').map(r => ({
    id: String(r.id), cat: String(r.cat), name: String(r.name), price: Number(r.price) || 0, unit: String(r.unit),
    emoji: String(r.emoji), note: String(r.note), active: Number(r.active) ? 1 : 0, soldout: Number(r.soldout) ? 1 : 0
  }));
}
function getConfig_() {
  const c = {}; CFG_KEYS.forEach(k => c[k] = '');
  rows_(cfgSheet_(), ['key', 'value']).forEach(r => { if (CFG_KEYS.indexOf(r.key) >= 0) c[r.key] = String(r.value); });
  if (!c.shopName) c.shopName = 'HD Food Shop';
  return c;
}

function doGet(e) {
  try {
    const a = ((e && e.parameter) || {}).action;
    if (a === 'catalog') {
      return out_({ ok: true, items: getItems_().filter(i => i.active).map(i => { delete i.active; return i; }), config: getConfig_() });
    }
    return out_({ ok: true, msg: 'HD Shop đang chạy.' });
  } catch (err) { return out_({ ok: false, error: err.message }); }
}

function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.action === 'order') return out_(placeOrder_(b));
    auth_(b.key);
    switch (b.action) {
      case 'data': return out_({ ok: true, items: getItems_(), config: getConfig_(), orders: orders_() });
      case 'orders': return out_({ ok: true, orders: orders_() });
      case 'saveItems': return out_(saveItems_(b.items));
      case 'saveConfig': return out_(saveConfig_(b.config));
      case 'orderUpdate': return out_(orderUpdate_(b));
      case 'seen': return out_(markSeen_(b.codes));
      case 'orderDelete': return out_(orderDelete_(b.code));
    }
    throw new Error('Yêu cầu không hợp lệ.');
  } catch (err) {
    return out_({ ok: false, error: err.message });
  }
}

function auth_(key) {
  if (ADMIN_KEY === 'DOI_MA_NAY' || ADMIN_KEY.length < 12) throw new Error('Chưa đặt ADMIN_KEY (ít nhất 12 ký tự) trong Apps Script.');
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('fail') || 0);
  if (fails >= 10) throw new Error('Nhập sai quá nhiều lần, thử lại sau 10 phút.');
  if (key !== ADMIN_KEY) { cache.put('fail', String(fails + 1), 600); throw new Error('Sai mã quản trị.'); }
}

function orders_() {
  return rows_(orderSheet_(), ORDER_H).reverse().slice(0, 300).map(r => {
    let items = []; try { items = JSON.parse(r.items); } catch (e) {}
    return { code: String(r.code), time: String(r.time), tag: String(r.tag), buyer: String(r.buyer), contact: String(r.contact), note: String(r.note),
      items: items, total: Number(r.total) || 0, status: String(r.status), seen: Number(r.seen) ? 1 : 0, adminNote: String(r.adminNote) };
  });
}

function placeOrder_(b) {
  if (b.hp) throw new Error('Yêu cầu không hợp lệ.');
  let tag = str_(b.tag, 16).toUpperCase().replace(/\s+/g, '');
  if (tag && tag[0] !== '#') tag = '#' + tag;
  tag = tag.replace(/O/g, '0');
  if (!/^#[0289PYLQGRJCUV]{3,12}$/.test(tag)) throw new Error('Mã tag game không hợp lệ (ví dụ #2LQ8YP9). Tag Hay Day chỉ gồm các ký tự 0289PYLQGRJCUV.');
  const lines = Array.isArray(b.lines) ? b.lines : [];
  if (!lines.length) throw new Error('Bạn chưa chọn món nào.');
  if (lines.length > MAX_LINES) throw new Error('Mỗi đơn tối đa ' + MAX_LINES + ' món.');

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let order;
  try {
    const cache = CacheService.getScriptCache();
    const mk = 'ord' + Math.floor(Date.now() / 60000);
    const c = Number(cache.get(mk) || 0);
    if (c >= MAX_ORDERS_PER_MIN) throw new Error('Đang có quá nhiều đơn cùng lúc, hãy thử lại sau 1 phút.');
    cache.put(mk, String(c + 1), 120);

    const cat = {}; getItems_().forEach(i => { if (i.active) cat[i.id] = i; });
    const seen = {}, items = []; let total = 0;
    lines.forEach(l => {
      const it = cat[String(l.id)], q = Math.floor(Number(l.qty));
      if (!it) throw new Error('Có món không còn bán, hãy tải lại trang.');
      if (it.soldout) throw new Error('"' + it.name + '" đã hết hàng.');
      if (!(q >= 1 && q <= MAX_QTY)) throw new Error('Số lượng không hợp lệ.');
      if (seen[it.id]) throw new Error('Món bị trùng trong đơn.');
      seen[it.id] = 1;
      items.push({ id: it.id, name: it.name, unit: it.unit, price: it.price, qty: q });
      total += it.price * q;
    });

    const sh = orderSheet_();
    const open = rows_(sh, ORDER_H).filter(r => r.tag === tag && (r.status === 'new' || r.status === 'doing')).length;
    if (open >= MAX_PENDING_PER_TAG) throw new Error('Tag này đang có ' + open + ' đơn chưa xong. Hãy chờ shop xử lý hoặc liên hệ trực tiếp.');

    const props = PropertiesService.getScriptProperties();
    const seq = Number(props.getProperty('seq') || 0) + 1;
    props.setProperty('seq', String(seq));
    const now = new Date();
    order = {
      code: 'HD' + Utilities.formatDate(now, TZ, 'yyMMdd') + '-' + seq, time: now.toISOString(), tag: tag,
      buyer: str_(b.buyer, 60), contact: str_(b.contact, 100), note: str_(b.note, 300),
      items: items, total: total, status: 'new', seen: 0, adminNote: ''
    };
    const r = sh.getLastRow() + 1;
    const vals = [order.code, order.time, order.tag, order.buyer, order.contact, order.note, JSON.stringify(items), String(total), 'new', '0', ''];
    sh.getRange(r, 1, 1, ORDER_H.length).setNumberFormat('@').setValues([vals]);
  } finally { lock.releaseLock(); }

  try { notify_(order); } catch (err) { console.error(err); }
  return { ok: true, code: order.code, total: order.total };
}

function esc_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function money_(n) { return Utilities.formatString('%s', String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')) + 'đ'; }
function notify_(o) {
  const list = o.items.map(i => '• ' + i.name + ' × ' + i.qty + (i.unit ? ' ' + i.unit : '') + ' = ' + money_(i.price * i.qty)).join('\n');
  const html = '🛒 <b>ĐƠN MỚI ' + esc_(o.code) + '</b>\n🎮 Tag: <code>' + esc_(o.tag) + '</code>\n' +
    (o.buyer ? '👤 ' + esc_(o.buyer) + '\n' : '') + (o.contact ? '📞 ' + esc_(o.contact) + '\n' : '') +
    '\n' + esc_(list) + '\n\n💰 <b>Tổng: ' + money_(o.total) + '</b>' + (o.note ? '\n📝 ' + esc_(o.note) : '');
  if (TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) {
    UrlFetchApp.fetch('https://api.telegram.org/bot' + TELEGRAM_BOT_TOKEN + '/sendMessage', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      payload: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: html, parse_mode: 'HTML' })
    });
  }
  if (NOTIFY_EMAIL) {
    MailApp.sendEmail(NOTIFY_EMAIL, 'Đơn mới ' + o.code + ' - ' + o.tag, html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
  }
}

function saveItems_(items) {
  if (!Array.isArray(items) || items.length > 500) throw new Error('Dữ liệu sản phẩm không hợp lệ.');
  const seen = {};
  const rows = items.map(i => {
    const id = str_(i.id, 30);
    if (!id || seen[id]) throw new Error('Mã sản phẩm bị trống hoặc trùng.');
    seen[id] = 1;
    const price = Math.max(0, Math.round(Number(i.price) || 0));
    return [id, str_(i.cat, 40), str_(i.name, 80), String(price), str_(i.unit, 30), str_(i.emoji, 300), str_(i.note, 200), i.active ? '1' : '0', i.soldout ? '1' : '0'];
  });
  const sh = itemSheet_(), n = sh.getLastRow();
  if (n > 1) sh.getRange(2, 1, n - 1, ITEM_H.length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, ITEM_H.length).setNumberFormat('@').setValues(rows);
  return { ok: true };
}
function saveConfig_(c) {
  c = c || {};
  const sh = cfgSheet_(), n = sh.getLastRow();
  if (n > 1) sh.getRange(2, 1, n - 1, 2).clearContent();
  const rows = CFG_KEYS.map(k => [k, str_(c[k], 500)]);
  sh.getRange(2, 1, rows.length, 2).setNumberFormat('@').setValues(rows);
  return { ok: true };
}
function findOrderRow_(sh, code) {
  const n = sh.getLastRow();
  if (n < 2) return 0;
  const codes = sh.getRange(2, 1, n - 1, 1).getValues();
  for (let i = 0; i < codes.length; i++) if (String(codes[i][0]) === String(code)) return i + 2;
  return 0;
}
function orderUpdate_(b) {
  const sh = orderSheet_(), r = findOrderRow_(sh, b.code);
  if (!r) throw new Error('Không tìm thấy đơn.');
  if (STATUSES.indexOf(b.status) < 0) throw new Error('Trạng thái không hợp lệ.');
  sh.getRange(r, 9).setValue(b.status);
  sh.getRange(r, 10).setValue('1');
  sh.getRange(r, 11).setValue(str_(b.adminNote, 300));
  return { ok: true };
}
function markSeen_(codes) {
  const sh = orderSheet_();
  (Array.isArray(codes) ? codes : []).slice(0, 100).forEach(c => { const r = findOrderRow_(sh, c); if (r) sh.getRange(r, 10).setValue('1'); });
  return { ok: true };
}
function orderDelete_(code) {
  const sh = orderSheet_(), r = findOrderRow_(sh, code);
  if (!r) throw new Error('Không tìm thấy đơn.');
  sh.deleteRow(r);
  return { ok: true };
}

// Chạy thử một lần trong Apps Script để cấp quyền và kiểm tra thông báo
function testThongBao() {
  notify_({ code: 'HD-TEST', tag: '#2LQ8YP9', buyer: 'Khách thử', contact: '', note: 'Đây là tin nhắn thử', total: 50000, items: [{ name: 'Bánh mì', unit: 'cái', price: 5000, qty: 10 }] });
}
