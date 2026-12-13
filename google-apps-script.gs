/**
 * SOFMETAL — arizalarni qabul qilish (Google Apps Script Web App)
 * Ariza  ->  Google Sheets (jadval)  +  Telegram (menejerlar guruhi)
 *
 * Bot token kod ichida emas, Script Properties'da saqlanadi (xavfsiz):
 *   TG_TOKEN    — @BotFather bergan token
 *   TG_CHAT_ID  — menejerlar guruhi ID si (masalan: -1001234567890)
 */

const SHEET_NAME = 'Leads';
const DUP_MINUTES = 30; // shu raqamdan 30 daqiqa ichida takroriy ariza — Telegram'ga qayta yuborilmaydi

const COLUMNS = [
  ['id', 'Заявка'], ['created_tashkent', 'Время (Ташкент)'], ['name', 'Имя'], ['phone', 'Телефон'],
  ['contact_method', 'Связь'], ['products', 'Что нужно'], ['volume', 'Объём'], ['timing', 'Когда'],
  ['delivery', 'Получение'], ['client_type', 'Клиент'], ['company', 'Компания'], ['comment', 'Комментарий'], ['calc', 'Калькулятор'],
  ['quick_form', 'Быстрая форма'], ['lang', 'Язык'], ['source', 'Кнопка'], ['work_time', 'В рабочее время'],
  ['utm_source', 'utm_source'], ['utm_medium', 'utm_medium'], ['utm_campaign', 'utm_campaign'],
  ['utm_content', 'utm_content'], ['utm_term', 'utm_term'], ['fbclid', 'fbclid'], ['fbp', 'fbp'], ['fbc', 'fbc'],
  ['fill_seconds', 'Заполнял (сек)'], ['page', 'Страница'], ['referrer', 'Referrer'], ['user_agent', 'User-Agent'],
  ['status', 'Статус']
];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // minimal server-side validation
    const phone = String(data.phone || '');
    if (!/^\+998\d{9}$/.test(phone) || !String(data.name || '').trim()) {
      return json({ ok: false, error: 'invalid' });
    }

    const sh = getSheet();
    const isDup = isDuplicate(sh, phone);
    data.status = isDup ? 'Дубль' : 'Новая';

    sh.appendRow(COLUMNS.map(c => clean(data[c[0]])));
    if (!isDup) notifyTelegram(data);

    return json({ ok: true, id: data.id });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return json({ ok: true, service: 'sofmetal-leads' });
}

function getSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(COLUMNS.map(c => c[1]));
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, COLUMNS.length).setFontWeight('bold');
  }
  return sh;
}

function isDuplicate(sh, phone) {
  const last = sh.getLastRow();
  if (last < 2) return false;
  const from = Math.max(2, last - 200);
  const phoneCol = COLUMNS.findIndex(c => c[0] === 'phone') + 1;
  const rows = sh.getRange(from, 1, last - from + 1, phoneCol).getValues();
  const now = Date.now();
  return rows.some(r => {
    if (String(r[phoneCol - 1]) !== phone) return false;
    const m = String(r[1]).match(/^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/);
    if (!m) return false;
    const t = new Date(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:00+05:00`).getTime();
    return now - t < DUP_MINUTES * 60000;
  });
}

function notifyTelegram(d) {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('TG_TOKEN');
  const chat = props.getProperty('TG_CHAT_ID');
  if (!token || !chat) return;

  const pretty = d.phone.replace(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/, '+998 $1 $2-$3-$4');
  const utm = [d.utm_source, d.utm_campaign, d.utm_content].filter(Boolean).join(' / ');
  const lines = [
    `🟢 <b>Новая заявка ${esc(d.id)}</b>${d.work_time === 'нет' ? '  🌙 нерабочее время' : ''}`,
    /20–100|Более 100/.test(d.volume || '') ? '🔥 <b>КРУПНЫЙ ОБЪЁМ — позвонить в первую очередь</b>' : null,
    '',
    `👤 <b>${esc(d.name)}</b>`,
    `📞 <a href="tel:${esc(d.phone)}">${esc(pretty)}</a> · ${esc(d.contact_method)}`,
    '',
    `🧱 <b>Что нужно:</b> ${esc(d.products)}`,
    `⚖️ <b>Объём:</b> ${esc(d.volume)}`,
    `⏱ <b>Когда:</b> ${esc(d.timing)}`,
    `🚚 <b>Получение:</b> ${esc(d.delivery)}`,
    `🏢 <b>Клиент:</b> ${esc(d.client_type)}${d.company ? ' · ' + esc(d.company) : ''}`,
    d.comment ? `💬 <b>Комментарий:</b> ${esc(d.comment)}` : null,
    d.calc ? `🧮 ${esc(d.calc)}` : null,
    '',
    `🌐 Язык: ${esc(d.lang)} · кнопка: ${esc(d.source)}${d.quick_form === 'да' ? ' · быстрая форма' : ''}`,
    utm ? `📣 ${esc(utm)}` : null,
    `🕒 ${esc(d.created_tashkent)} · заполнял ${esc(d.fill_seconds)} сек`
  ].filter(l => l !== null);

  UrlFetchApp.fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ chat_id: chat, text: lines.join('\n'), parse_mode: 'HTML', disable_web_page_preview: true }),
    muteHttpExceptions: true
  });
}

/** Sozlamani tekshirish: Apps Script muharririda shu funksiyani ishga tushiring */
function testTelegram() {
  notifyTelegram({
    id: 'SM-TEST', name: 'Test', phone: '+998901112233', contact_method: 'Звонок',
    products: 'Арматура, Профнастил', volume: '1–5 тонн', timing: 'На этой неделе',
    delivery: 'Доставка на объект', client_type: 'Юрлицо', company: 'Test MChJ', comment: 'Тестовая заявка',
    lang: 'UZ', source: 'test', created_tashkent: 'now', fill_seconds: 42, work_time: 'да'
  });
}

function clean(v) {
  if (v === undefined || v === null) return '';
  const s = String(v).slice(0, 1000);
  return s ? "'" + s : ''; // har doim matn sifatida (formula injection va avto-format oldini oladi)
}
function esc(s) {
  return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
