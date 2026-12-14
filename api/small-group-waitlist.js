const { randomUUID } = require('node:crypto');

const MAX_BODY_BYTES = 8 * 1024;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_TRACKED_IPS = 1024;
const MAX_WAITLIST_RECORDS = 500;
const CITIES = ['Hanford', 'Visalia', 'Lemoore'];
const AGE_BANDS = ['U8', 'U10', 'U12'];
const LEVELS = ['Rec', 'Comp-Club'];
const DAYS = ['Wed', 'Fri', 'Sat'];

const requestsByIp = new Map();
const waitlist = new Map();

function allowRequest(req) {
  const forwarded = req.headers?.['x-vercel-forwarded-for'] || req.headers?.['x-forwarded-for'];
  const ip = (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) ||
    req.socket?.remoteAddress || 'unknown';
  const cutoff = Date.now() - RATE_WINDOW_MS;

  if (!requestsByIp.has(ip) && requestsByIp.size >= MAX_TRACKED_IPS) {
    for (const [address, times] of requestsByIp) {
      if (times[times.length - 1] <= cutoff) requestsByIp.delete(address);
    }
    if (requestsByIp.size >= MAX_TRACKED_IPS) return false;
  }

  const recent = (requestsByIp.get(ip) || []).filter(time => time > cutoff);
  if (recent.length >= 5) return false;
  recent.push(cutoff + RATE_WINDOW_MS);
  requestsByIp.set(ip, recent);
  return true;
}

async function readBody(req) {
  const tooLarge = () => ({ reason: 'Must be 8 KB or less.' });
  if (Number(req.headers?.['content-length']) > MAX_BODY_BYTES) return tooLarge();

  let raw = req.body;
  if (raw === undefined && req[Symbol.asyncIterator]) {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of req) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buffer.length;
      if (bytes <= MAX_BODY_BYTES) chunks.push(buffer);
    }
    if (bytes > MAX_BODY_BYTES) return tooLarge();
    raw = Buffer.concat(chunks);
  }

  if (Buffer.isBuffer(raw)) {
    if (raw.length > MAX_BODY_BYTES) return tooLarge();
    raw = raw.toString('utf8');
  }
  if (raw === undefined || raw === null || raw === '') return { body: {} };

  if (typeof raw === 'string') {
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return tooLarge();
    const contentType = req.headers?.['content-type'] || '';
    if (contentType.toLowerCase().startsWith('application/x-www-form-urlencoded')) {
      const params = new URLSearchParams(raw);
      raw = Object.fromEntries(params);
      if (params.has('days')) raw.days = params.getAll('days').join(',');
    } else {
      raw = JSON.parse(raw);
    }
  } else if (Buffer.byteLength(JSON.stringify(raw)) > MAX_BODY_BYTES) {
    return tooLarge();
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { reason: 'Send a JSON object or URL-encoded form.' };
  }
  return { body: raw };
}

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

async function postJson(url, payload, headers = {}, timeoutMs = 3000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function leadMessage(record, playerName) {
  const { received, bucket, metadata } = record;
  const campaign = metadata.utm && metadata.utm.utm_campaign;
  return [
    'New Small Group waitlist',
    'Player: ' + (playerName || 'not given'),
    'City: ' + received.city,
    'Age band: ' + received.ageBand,
    'Level: ' + received.level,
    'Days: ' + received.days.join(', '),
    'Parent: ' + received.parentName,
    'Contact: ' + received.contact,
    'Bucket: ' + bucket,
    campaign ? 'Campaign: ' + campaign : null
  ].filter(Boolean).join('\n');
}

// Best effort internal alert to Coach Jesus. Never parent-facing, never able to
// fail the request, and completely silent when the Vercel env vars are unset.
async function notify(record, playerName) {
  const text = leadMessage(record, playerName);
  const token = process.env.VRS_TELEGRAM_BOT_TOKEN;
  const chatId = process.env.VRS_TELEGRAM_CHAT_ID;
  const resendKey = process.env.RESEND_API_KEY;

  const telegram = (token && chatId)
    ? postJson('https://api.telegram.org/bot' + token + '/sendMessage',
        { chat_id: chatId, text, disable_web_page_preview: true }, {}, 3000)
        .catch(() => false)
    : Promise.resolve(false);

  const email = resendKey
    ? postJson('https://api.resend.com/emails', {
        from: process.env.VRS_RESEND_FROM || 'Valley Roots Soccer <onboarding@resend.dev>',
        to: ['valleyrootssoccer@gmail.com'],
        subject: 'Small Group waitlist: ' + record.bucket,
        text
      }, { Authorization: 'Bearer ' + resendKey }, 3000).catch(() => false)
    : Promise.resolve(false);

  // concurrent, so the two 3 s budgets overlap instead of stacking to 6 s
  const [telegramOk, emailOk] = await Promise.all([telegram, email]);
  return { telegram: Boolean(telegramOk), email: Boolean(emailOk) };
}

function validationError(res, fields) {
  return res.status(400).json({ ok: false, error: 'validation_failed', fields });
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader?.('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  }

  if (!allowRequest(req)) {
    return res.status(429).json({ ok: false, error: 'rate_limited' });
  }

  let parsed;
  try {
    parsed = await readBody(req);
  } catch {
    return validationError(res, { body: 'Send a valid JSON object or URL-encoded form.' });
  }
  if (parsed.reason) return validationError(res, { body: parsed.reason });

  const input = parsed.body;
  const city = clean(input.city);
  const ageBand = clean(input.ageBand);
  const level = clean(input.level);
  const cleanLine = (v, max = 120) => clean(v).replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ').trim().slice(0, max);
  const parentName = cleanLine(input.parentName, 80);
  const contact = cleanLine(input.contact, 120);
  const requestedDays = typeof input.days === 'string' ? input.days.split(',').map(clean) : input.days;

  const fields = {};
  if (!CITIES.includes(city)) fields.city = 'Choose Hanford, Visalia or Lemoore.';
  if (!AGE_BANDS.includes(ageBand)) fields.ageBand = 'Choose U8, U10 or U12.';
  if (!LEVELS.includes(level)) fields.level = 'Choose Rec or Comp-Club.';
  if (!Array.isArray(requestedDays) || !requestedDays.length ||
      Array.from(requestedDays).some(day => !DAYS.includes(day))) {
    fields.days = 'Choose at least one of Wed, Fri or Sat.';
  }
  if (parentName.length < 2 || parentName.length > 80) {
    fields.parentName = 'Enter a parent name between 2 and 80 characters.';
  }
  const hasPhone = contact.replace(/\D/g, '').length >= 10;
  const hasEmail = /^[^\s@]+@[a-z0-9]+(?:[.-][a-z0-9]+)*\.[a-z]{2,}$/i.test(contact);
  if (!hasPhone && !hasEmail) fields.contact = 'Enter a phone number or a valid email address.';
  if (Object.keys(fields).length) return validationError(res, fields);

  const days = DAYS.filter(day => requestedDays.includes(day));
  const id = randomUUID();
  const bucket = [city, ageBand, days.join('+')].join('|');
  const received = { city, ageBand, level, days, parentName, contact };
  const utm = input.utm && typeof input.utm === 'object' && !Array.isArray(input.utm)
    ? Object.fromEntries(
        Object.entries(input.utm)
          .filter(([key, val]) => /^utm_[a-z0-9_]{1,32}$/i.test(key) && typeof val === 'string')
          .map(([key, val]) => [key, cleanLine(val, 80)])
      )
    : {};
  const metadata = {
    utm,
    fbclid: typeof input.fbclid === 'string' ? cleanLine(input.fbclid, 120) : '',
    pixelId: typeof input.pixelId === 'string' ? cleanLine(input.pixelId, 32) : '',
    page: typeof input.page === 'string' ? cleanLine(input.page, 120) : '',
    userAgent: typeof input.userAgent === 'string' ? cleanLine(input.userAgent, 180) : ''
  };

  let matchedExisting = 0;
  for (const entry of waitlist.values()) {
    if (entry.bucket === bucket) matchedExisting++;
  }
  if (waitlist.size >= MAX_WAITLIST_RECORDS) waitlist.delete(waitlist.keys().next().value);
  const record = { bucket, received, metadata };
  waitlist.set(id, record);

  try {
    await notify(record, cleanLine(input.playerName, 60));
  } catch {
  }

  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    ok: true,
    id,
    bucket
  });
};
