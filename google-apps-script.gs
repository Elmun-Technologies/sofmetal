/**
 * SOF METAL — arizalarni qabul qilish (Google Apps Script Web App)
 *
 *   Saytdagi ariza  ->  Telegram guruh (menejerlar)  +  Google Sheets (zaxira jadval, ixtiyoriy)
 *
 * Sozlash tartibi — README.md, "Arizalarni Telegram guruhga ulash" bo‘limi.
 *
 * Script Properties (Loyiha sozlamalari → Script properties):
 *   TG_TOKEN    — @BotFather bergan bot token (majburiy)
 *   TG_CHAT_ID  — guruh ID si, masalan -1001234567890 (findChatId() o‘zi yozib qo‘yadi)
 *   TG_THREAD_ID — guruhdagi mavzu (Topics) ID si, ixtiyoriy (findTopic() yoki createTopic() o‘zi yozib qo‘yadi)
 *
 *   META_CAPI_TOKEN — Meta Conversions API tokeni, ixtiyoriy (Events Manager → pixel → Settings → Generate access token).
 *                    Qo‘yilsa — har bir ariza Meta'ga serverdan ham "Lead" bo‘lib boradi (blokerlar/iOS to‘sa ham).
 *   META_TEST_CODE  — ixtiyoriy, Events Manager → Test events kodi (sinov paytida; keyin o‘chiring).
 *
 *   DESK_TOKEN      — SOF METAL CRM (desk) kaliti, ixtiyoriy: kodda DESK_TOKEN_DEFAULT allaqachon bor.
 *                    Bu yerga yozilsa — koddagi kalit o‘rniga shu ishlatiladi (kalit almashtirilganda qulay).
 *                    Kalit faqat ariza yaratishga ruxsat beradi: CRM'ni ko‘rish yoki o‘zgartirish mumkin emas.
 *
 * Bitta bot va bitta guruhni bir nechta loyiha ishlatishi mumkin: har bir loyiha o‘z mavzusiga (Topic) yozadi.
 *
 * Skriptni Google Sheets ichidan oching (Kengaytmalar → Apps Script) — shunda har bir ariza
 * "Leads" varag‘iga ham yoziladi. Jadvalsiz ham ishlaydi: unda arizalar faqat Telegram'ga boradi.
 */

const TOPIC_NAME = 'Sofmetal Lead'; // guruhdagi mavzu (Topic) nomi — arizalar shu mavzuga tushadi
const SHEET_NAME = 'Leads';
const META_PIXEL_ID = '1070793921183767'; // saytdagi CONFIG.META_PIXEL_ID bilan bir xil
const GRAPH_VERSION = 'v23.0';
const DUP_MINUTES = 30; // shu raqamdan 30 daqiqa ichida qayta kelgan ariza Telegram'ga yuborilmaydi
const DESK_URL = 'https://desk.sofmetal.uz/api/v1/leads'; // SOF METAL CRM — arizani qabul qiluvchi manzil
// SOF METAL CRM kaliti — faqat ariza yaratadi (o‘qish yo‘q). Script properties'dagi DESK_TOKEN bo‘lsa, o‘sha ustun.
const DESK_TOKEN_DEFAULT = 'sm_lead_EFp1xq3qMWXInkt4URu9yAI0gYZHMODxfmavtWfv';

const COLUMNS = [
  ['id', 'Заявка'], ['created_tashkent', 'Время (Ташкент)'], ['name', 'Имя'], ['phone', 'Телефон'],
  ['contact_method', 'Связь'], ['products', 'Что нужно'], ['volume', 'Объём'], ['timing', 'Когда'],
  ['delivery', 'Получение'], ['client_type', 'Клиент'], ['company', 'Компания'], ['comment', 'Комментарий'], ['calc', 'Калькулятор'],
  ['quick_form', 'Быстрая форма'], ['lang', 'Язык'], ['source', 'Кнопка'], ['work_time', 'В рабочее время'],
  ['utm_source', 'utm_source'], ['utm_medium', 'utm_medium'], ['utm_campaign', 'utm_campaign'],
  ['utm_content', 'utm_content'], ['utm_term', 'utm_term'], ['fbclid', 'fbclid'], ['fbp', 'fbp'], ['fbc', 'fbc'],
  ['fill_seconds', 'Заполнял (сек)'], ['page', 'Страница'], ['referrer', 'Referrer'], ['user_agent', 'User-Agent'],
  ['status', 'Статус'], ['telegram', 'Telegram']
];

/* ============================ WEB APP ============================ */

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // server-side validation (sayt ham tekshiradi, bu — ikkinchi himoya)
    const phone = String(data.phone || '');
    if (!/^\+998\d{9}$/.test(phone) || !String(data.name || '').trim()) {
      return json({ ok: false, error: 'invalid' });
    }

    const isDup = isDuplicate(phone);
    data.status = isDup ? 'Дубль' : 'Новая';

    let tg = 'skip (дубль)';
    if (!isDup) tg = notifyTelegram(data);
    data.telegram = tg;

    const saved = saveToSheet(data);

    // raqam faqat ariza haqiqatan yetib borgandan keyin "eslab qolinadi"
    if (!isDup && (tg === 'ok' || saved)) {
      markSent(phone);
      sendCapiLead(data); // xato bo‘lsa ham saytga ta'sir qilmaydi
    }

    // CRM'ga nusxa — Telegram'dan keyin; CRM javob bermasa ham sayt va Telegram ishlayveradi
    if (!isDup) notifyDesk(data);

    // Telegram ham, jadval ham ishlamasa — saytga xato qaytaramiz (mijoz telefon raqamini ko‘radi)
    if (!isDup && tg !== 'ok' && !saved) return json({ ok: false, error: 'delivery_failed' });
    return json({ ok: true, id: data.id });
  } catch (err) {
    console.error(err);
    return json({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/** Brauzerda /exec havolani ochsangiz — sozlama holati ko'rinadi (token o'zi ko'rsatilmaydi). */
function doGet() {
  const p = PropertiesService.getScriptProperties();
  return json({
    ok: true, service: 'sofmetal-leads', version: 4,
    tg_token: p.getProperty('TG_TOKEN') ? 'bor' : 'YO‘Q',
    tg_chat_id: p.getProperty('TG_CHAT_ID') ? 'bor' : 'YO‘Q',
    tg_topic: p.getProperty('TG_THREAD_ID') ? 'bor' : 'yo‘q (umumiy chat)',
    meta_capi: p.getProperty('META_CAPI_TOKEN') ? 'bor' : 'yo‘q',
    desk: (p.getProperty('DESK_TOKEN') || DESK_TOKEN_DEFAULT) ? 'bor' : 'yo‘q'
  });
}

/* ============================ TELEGRAM ============================ */

/** Arizani guruhga yuboradi. 'ok' yoki xato matnini qaytaradi. */
function notifyTelegram(d) {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('TG_TOKEN');
  const chat = props.getProperty('TG_CHAT_ID');
  if (!token || !chat) return 'not configured';

  const pretty = String(d.phone).replace(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/, '+998 $1 $2 $3 $4');
  const utm = [d.utm_source, d.utm_campaign, d.utm_content].filter(Boolean).join(' / ');
  const big = /20–100|Более 100/.test(d.volume || '');
  const lines = [
    `${big ? '🔥' : '🟢'} <b>Новая заявка ${esc(d.id)}</b>${d.work_time === 'нет' ? '  🌙 нерабочее время' : ''}`,
    big ? '<b>КРУПНЫЙ ОБЪЁМ — позвонить в первую очередь</b>' : null,
    '',
    `👤 <b>${esc(d.name)}</b>${d.company ? ' · ' + esc(d.company) : ''}`,
    `📞 ${esc(pretty)} · ${esc(d.contact_method)}`,   // Telegram raqamni o‘zi bosiladigan qiladi
    '',
    `🧱 <b>Что нужно:</b> ${esc(d.products)}`,
    `⚖️ <b>Объём:</b> ${esc(d.volume)}`,
    `⏱ <b>Когда:</b> ${esc(d.timing)}`,
    `🚚 <b>Получение:</b> ${esc(d.delivery)}`,
    `🏢 <b>Клиент:</b> ${esc(d.client_type)}`,
    d.comment ? `💬 <b>Комментарий:</b> ${esc(d.comment)}` : null,
    d.calc ? `🧮 ${esc(d.calc)}` : null,
    '',
    `🌐 ${esc(d.lang)} · кнопка: ${esc(d.source)}${d.quick_form === 'да' ? ' · быстрая форма' : ''}`,
    utm ? `📣 ${esc(utm)}` : null,
    `🕒 ${esc(d.created_tashkent)} · заполнял ${esc(d.fill_seconds)} сек`
  ].filter(l => l !== null);

  const body = {
    chat_id: chat,
    text: lines.join('\n'),
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    // "Написать в Telegram" — mijozning Telegram'ini raqam orqali ochadi
    reply_markup: { inline_keyboard: [[{ text: '✈️ Написать в Telegram', url: 'https://t.me/' + d.phone }]] }
  };

  let res = tgSend(token, body);
  if (!res.ok) {
    // zaxira: formatlashsiz va tugmasiz oddiy matn
    console.warn('Telegram HTML send failed: ' + res.description);
    res = tgSend(token, { chat_id: body.chat_id, text: lines.join('\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') });
  }
  return res.ok ? 'ok' : ('error: ' + res.description);
}

/**
 * Guruhga yuboradi: mavzu (Topic) bo‘lsa — o‘sha mavzuga.
 * Topics yoqilganda Telegram guruhni "supergroup"ga aylantiradi va ID o‘zgaradi — yangi ID avtomatik saqlanadi.
 * Mavzu o‘chirib yuborilgan bo‘lsa — ariza yo‘qolmasligi uchun umumiy chatga yuboriladi.
 */
function tgSend(token, body) {
  const props = PropertiesService.getScriptProperties();
  const thread = props.getProperty('TG_THREAD_ID');
  if (thread) body.message_thread_id = Number(thread);
  let res = tgCall(token, 'sendMessage', body);
  const mig = res && res.parameters && res.parameters.migrate_to_chat_id;
  if (!res.ok && mig) {
    props.setProperty('TG_CHAT_ID', String(mig));
    body.chat_id = mig;
    res = tgCall(token, 'sendMessage', body);
  }
  if (!res.ok && body.message_thread_id && /thread|topic/i.test(res.description || '')) {
    console.warn('Mavzu topilmadi, umumiy chatga yuborildi: ' + res.description);
    delete body.message_thread_id;
    res = tgCall(token, 'sendMessage', body);
  }
  return res;
}

function tgCall(token, method, body) {
  try {
    const r = UrlFetchApp.fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true
    });
    return JSON.parse(r.getContentText());
  } catch (err) {
    return { ok: false, description: String(err) };
  }
}

/* ============================ SOF METAL CRM (ixtiyoriy) ============================ */

/**
 * Arizani SOF METAL CRM'ga (desk) yuboradi. Kalit bo‘lmasa — hech narsa qilmaydi.
 * Xato bo‘lsa faqat log'ga yoziladi: sayt va Telegram'ga ta'sir qilmaydi.
 * Bir xil ariza (bir xil `id`) qayta yuborilsa, CRM ikkinchi marta yaratmaydi.
 */
function notifyDesk(d) {
  const token = PropertiesService.getScriptProperties().getProperty('DESK_TOKEN') || DESK_TOKEN_DEFAULT;
  if (!token) return 'skip';
  try {
    const body = {};
    ['id', 'created_tashkent', 'name', 'phone', 'contact_method', 'products', 'volume', 'timing', 'delivery',
     'client_type', 'company', 'comment', 'calc', 'quick_form', 'lang', 'source', 'work_time',
     'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid',
     'fill_seconds', 'page', 'referrer'].forEach(k => { if (d[k] !== undefined && d[k] !== null && d[k] !== '') body[k] = d[k]; });
    const r = UrlFetchApp.fetch(DESK_URL, {
      method: 'post', contentType: 'application/json', payload: JSON.stringify(body),
      headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true
    });
    const code = r.getResponseCode();
    if (code === 200 || code === 201) return 'ok';
    console.warn('CRM: ' + code + ' ' + r.getContentText().slice(0, 300));
    return 'error ' + code;
  } catch (err) {
    console.warn('CRM: ' + err);
    return 'error';
  }
}

/** Sinov: CRM'ga test ariza yuboradi. CRM'da «Сделки» → «Новые» da paydo bo‘ladi — keyin uni o‘chiring. */
function testDesk() {
  console.log('CRM: ' + notifyDesk({
    id: 'SM-DESKTEST-' + Date.now(), name: 'Test', phone: '+998901112233', products: 'Арматура', volume: '5–20 тонн',
    contact_method: 'Звонок', comment: 'Тестовая заявка — удалить', lang: 'RU', source: 'test',
    created_tashkent: Utilities.formatDate(new Date(), 'Asia/Tashkent', 'dd.MM.yyyy HH:mm')
  }));
}

/* ============================ META CONVERSIONS API (ixtiyoriy) ============================ */

/** Arizani Meta'ga serverdan "Lead" sifatida yuboradi. event_id = ariza raqami — pixel bilan dublikat bo‘lmaydi. */
function sendCapiLead(d) {
  const p = PropertiesService.getScriptProperties();
  const token = p.getProperty('META_CAPI_TOKEN');
  if (!token || !META_PIXEL_ID) return 'skip';
  try {
    const user = {
      ph: [sha256(String(d.phone || '').replace(/\D/g, ''))],
      country: [sha256('uz')]
    };
    const fn = String(d.name || '').trim().toLowerCase().split(/\s+/)[0];
    if (fn) user.fn = [sha256(fn)];
    if (d.fbp) user.fbp = String(d.fbp);
    if (d.fbc) user.fbc = String(d.fbc);
    if (d.user_agent) user.client_user_agent = String(d.user_agent);
    const body = {
      data: [{
        event_name: 'Lead',
        event_time: Math.floor(Date.now() / 1000),
        event_id: String(d.id || ''),
        action_source: 'website',
        event_source_url: String(d.page || ''),
        user_data: user,
        custom_data: { content_name: String(d.products || ''), content_category: String(d.volume || '') }
      }]
    };
    const test = p.getProperty('META_TEST_CODE');
    if (test) body.test_event_code = test;
    const r = UrlFetchApp.fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${META_PIXEL_ID}/events?access_token=${encodeURIComponent(token)}`, {
      method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true
    });
    const res = JSON.parse(r.getContentText() || '{}');
    if (res.events_received) return 'ok';
    console.warn('CAPI: ' + r.getContentText());
    return 'error';
  } catch (err) {
    console.warn('CAPI: ' + err);
    return 'error';
  }
}

function sha256(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

/** Sinov: Meta'ga test "Lead" yuboradi. Avval META_TEST_CODE qo‘ying — Events Manager → Test events'da ko‘rinadi. */
function testCapi() {
  console.log('CAPI: ' + sendCapiLead({
    id: 'SM-CAPITEST', name: 'Test', phone: '+998901112233', products: 'Арматура', volume: '5–20 тонн',
    page: 'https://elmun-technologies.github.io/sofmetal/', user_agent: 'Mozilla/5.0 (test)'
  }));
}

/* ============================ SHEET (ixtiyoriy) ============================ */

function getSheet() {
  let ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (_) {}
  if (!ss) return null;
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(COLUMNS.map(c => c[1]));
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, COLUMNS.length).setFontWeight('bold');
  }
  return sh;
}

function saveToSheet(d) {
  try {
    const sh = getSheet();
    if (!sh) return false;
    sh.appendRow(COLUMNS.map(c => clean(d[c[0]])));
    return true;
  } catch (err) {
    console.error('Sheet write failed: ' + err);
    return false;
  }
}

/** Takroriy ariza: shu raqam oxirgi DUP_MINUTES daqiqada kelganmi (CacheService — tez, jadvalsiz ishlaydi) */
function isDuplicate(phone) {
  return !!CacheService.getScriptCache().get('lead_' + phone);
}
function markSent(phone) {
  CacheService.getScriptCache().put('lead_' + phone, '1', DUP_MINUTES * 60);
}

/* ============================ SOZLASH YORDAMCHILARI ============================ */

/**
 * 1) Botni guruhga qo‘shing va guruhga /start yozing.
 * 2) Shu funksiyani ishga tushiring (▶ Run). Guruh ID si topilsa — TG_CHAT_ID ga o‘zi yoziladi.
 *    Natija pastdagi "Execution log" oynasida ko‘rinadi.
 */
function findChatId() {
  const token = PropertiesService.getScriptProperties().getProperty('TG_TOKEN');
  if (!token) throw new Error('Avval Script properties ga TG_TOKEN qo‘shing');
  const res = tgCall(token, 'getUpdates', {});
  if (!res.ok) throw new Error('Telegram: ' + res.description);
  const chats = {};
  (res.result || []).forEach(u => {
    const m = u.message || u.my_chat_member || u.channel_post || u.edited_message;
    if (m && m.chat) chats[m.chat.id] = { id: m.chat.id, title: m.chat.title || m.chat.username || m.chat.first_name, type: m.chat.type };
  });
  const list = Object.values(chats);
  list.forEach(c => console.log(`${c.type}: "${c.title}" → ${c.id}`));
  const groups = list.filter(c => c.type === 'group' || c.type === 'supergroup');
  if (groups.length === 1) {
    PropertiesService.getScriptProperties().setProperty('TG_CHAT_ID', String(groups[0].id));
    console.log(`✅ TG_CHAT_ID saqlandi: ${groups[0].id} ("${groups[0].title}"). Endi testTelegram() ni ishga tushiring.`);
  } else if (!groups.length) {
    console.log('Guruh topilmadi. Botni guruhga qo‘shib, guruhga /start yozing va qayta ishga tushiring.');
  } else {
    console.log('Bir nechta guruh topildi — kerakli ID ni TG_CHAT_ID ga qo‘lda yozing.');
  }
}

/**
 * Mavzu guruhda QO‘LDA ochilgan bo‘lsa — shuni ishga tushiring (▶ Run).
 * TOPIC_NAME nomli mavzuni topadi va TG_THREAD_ID hamda guruhning yangi TG_CHAT_ID sini saqlaydi.
 * Topilmasa: mavzu ichiga istalgan xabar yozing va qayta ishga tushiring.
 */
function findTopic() {
  const p = PropertiesService.getScriptProperties();
  const token = p.getProperty('TG_TOKEN');
  if (!token) throw new Error('Avval Script properties ga TG_TOKEN qo‘shing');
  const res = tgCall(token, 'getUpdates', {});
  if (!res.ok) throw new Error('Telegram: ' + res.description);
  const topics = {};
  (res.result || []).forEach(u => {
    const m = u.message || u.edited_message;
    if (!m || !m.chat || !m.message_thread_id) return;
    const created = m.forum_topic_created || (m.reply_to_message && m.reply_to_message.forum_topic_created);
    const key = m.chat.id + '#' + m.message_thread_id;
    if (!topics[key]) topics[key] = { chat: m.chat.id, thread: m.message_thread_id, name: '' };
    if (created) topics[key].name = created.name;
  });
  const list = Object.values(topics);
  list.forEach(t => console.log(`mavzu "${t.name || '?'}" → thread ${t.thread}, guruh ${t.chat}`));
  const hit = list.find(t => t.name.trim().toLowerCase() === TOPIC_NAME.trim().toLowerCase());
  if (!hit) {
    console.log(`"${TOPIC_NAME}" mavzusi topilmadi. Shu mavzu ichiga istalgan xabar yozing va findTopic ni qayta ishga tushiring.`);
    return;
  }
  p.setProperty('TG_CHAT_ID', String(hit.chat));
  p.setProperty('TG_THREAD_ID', String(hit.thread));
  console.log(`✅ "${TOPIC_NAME}" ulandi: TG_THREAD_ID = ${hit.thread}, TG_CHAT_ID = ${hit.chat}. Endi testTelegram() ni ishga tushiring.`);
}

/** Mavzu hali yo‘q bo‘lsa: bot TOPIC_NAME nomli mavzuni o‘zi ochadi (botda "Manage topics" huquqi kerak). */
function createTopic() {
  const p = PropertiesService.getScriptProperties();
  const token = p.getProperty('TG_TOKEN');
  let chat = p.getProperty('TG_CHAT_ID');
  if (!token || !chat) throw new Error('Avval TG_TOKEN va TG_CHAT_ID kerak (findChatId)');
  let res = tgCall(token, 'createForumTopic', { chat_id: chat, name: TOPIC_NAME });
  const mig = res && res.parameters && res.parameters.migrate_to_chat_id;
  if (!res.ok && mig) {
    chat = String(mig);
    p.setProperty('TG_CHAT_ID', chat);
    res = tgCall(token, 'createForumTopic', { chat_id: chat, name: TOPIC_NAME });
  }
  if (!res.ok) throw new Error('Telegram: ' + res.description + ' — guruhda Topics yoqilganmi va botda "Manage topics" huquqi bormi?');
  p.setProperty('TG_THREAD_ID', String(res.result.message_thread_id));
  console.log(`✅ "${TOPIC_NAME}" mavzusi ochildi (TG_THREAD_ID = ${res.result.message_thread_id}). Endi testTelegram() ni ishga tushiring.`);
}

/** Sinov arizasi: guruhga test xabar keladi (va jadval bo‘lsa — qator qo‘shiladi). */
function testTelegram() {
  const d = {
    id: 'SM-TEST', name: 'Test', phone: '+998901112233', contact_method: 'Звонок',
    products: 'Арматура, Профнастил', volume: '20–100 тонн', timing: 'На этой неделе',
    delivery: 'Доставка на объект', client_type: 'Юрлицо', company: 'Test MChJ', comment: 'Тестовая заявка',
    lang: 'UZ', source: 'test', created_tashkent: Utilities.formatDate(new Date(), 'Asia/Tashkent', 'dd.MM.yyyy HH:mm'),
    fill_seconds: 42, work_time: 'да', status: 'Тест'
  };
  d.telegram = notifyTelegram(d);
  console.log('Telegram: ' + d.telegram + ' · Sheet: ' + (saveToSheet(d) ? 'ok' : 'yo‘q (skript jadvalga bog‘lanmagan)'));
}

/* ============================ UTIL ============================ */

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
