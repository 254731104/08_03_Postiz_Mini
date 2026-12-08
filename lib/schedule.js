// Postiz Mini — shared scheduling and preflight engine (browser + Worker).
// Single source of truth: all rules, time conversion and exports live here.

export const PLATFORMS = [
  { id: 'x', name: 'X', limit: 280, countMode: 'weighted', linkPolicy: 'first-comment', hashtagMax: 2, note: 'URL counts as 23; emoji / CJK count as 2.' },
  { id: 'linkedin', name: 'LinkedIn', limit: 3000, countMode: 'characters', linkPolicy: 'inline', hashtagMax: 5, note: 'Links stay inline; professional tone works best.' },
  { id: 'bluesky', name: 'Bluesky', limit: 300, countMode: 'graphemes', linkPolicy: 'inline', hashtagMax: 5, note: 'Grapheme count; links count at full length.' },
  { id: 'mastodon', name: 'Mastodon', limit: 500, countMode: 'url-23', linkPolicy: 'inline', hashtagMax: 4, note: 'URL counts as 23 characters.' },
  { id: 'telegram', name: 'Telegram', limit: 4096, countMode: 'characters', linkPolicy: 'inline', hashtagMax: 10, note: 'Long-form channel posts allowed.' }
];

export const PLATFORM_IDS = PLATFORMS.map(p => p.id);

export const TIMEZONES = [
  { id: 'UTC', label: 'UTC' },
  { id: 'Asia/Shanghai', label: 'Asia/Shanghai (UTC+8)' },
  { id: 'Asia/Tokyo', label: 'Asia/Tokyo (UTC+9)' },
  { id: 'Europe/London', label: 'Europe/London (DST aware)' },
  { id: 'America/New_York', label: 'America/New_York (DST aware)' }
];

const TIMEZONE_IDS = TIMEZONES.map(t => t.id);
const URL_RE = /https?:\/\/[^\s<>"']+/gi;
const TAG_RE = /#[\p{L}\p{N}_]+/gu;
const graphemeSegmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
const WIDE_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Extended_Pictographic}]/u;

function countText(text, mode) {
  if (mode === 'weighted') {
    const masked = text.replace(URL_RE, 'U'.repeat(23));
    let n = 0;
    for (const g of graphemeSegmenter.segment(masked)) n += WIDE_RE.test(g.segment) ? 2 : 1;
    return n;
  }
  if (mode === 'url-23') return Array.from(text.replace(URL_RE, 'U'.repeat(23))).length;
  if (mode === 'graphemes') return Array.from(graphemeSegmenter.segment(text)).length;
  return Array.from(text).length;
}

function offsetMinutes(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' }).formatToParts(date);
  const name = parts.find(p => p.type === 'timeZoneName')?.value || 'GMT';
  const m = name.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  if (!m) return 0;
  const total = Number(m[2]) * 60 + Number(m[3] || 0);
  return m[1] === '+' ? total : -total;
}

function localToUtc(localIso, timeZone) {
  const base = new Date(localIso + 'Z').getTime();
  let guess = base;
  for (let i = 0; i < 3; i++) {
    const next = base - offsetMinutes(new Date(guess), timeZone) * 60000;
    if (next === guess) break;
    guess = next;
  }
  return new Date(guess);
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function formatLocal(date, timeZone) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false
  }).format(date).replace('T', ' ');
}

function validatePost(text, platform) {
  const issues = [];
  const length = countText(text, platform.countMode);
  if (!text.trim()) issues.push({ code: 'EMPTY', message: '草稿为空，不能排程。', severity: 'error' });
  if (length > platform.limit) {
    issues.push({ code: 'OVER_LIMIT', message: `${platform.name} 上限 ${platform.limit}，当前 ${length}。请先精简文案。`, severity: 'error' });
  }
  const tags = text.match(TAG_RE) || [];
  if (tags.length > platform.hashtagMax) {
    issues.push({ code: 'TOO_MANY_HASHTAGS', message: `${platform.name} 建议最多 ${platform.hashtagMax} 个标签，当前 ${tags.length} 个。`, severity: 'warning' });
  }
  let finalText = text;
  let firstComment = null;
  const urls = text.match(URL_RE);
  if (platform.linkPolicy === 'first-comment' && urls) {
    finalText = text.replace(URL_RE, '').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    firstComment = urls.join(' ');
    issues.push({ code: 'LINK_MOVED', message: `链接已移到首评：${firstComment}`, severity: 'info' });
    if (!finalText) issues.push({ code: 'EMPTY_AFTER_LINK_REMOVAL', message: '剥离链接后正文为空。', severity: 'error' });
  }
  const status = issues.some(i => i.severity === 'error') ? 'error'
    : issues.some(i => i.severity === 'warning') ? 'warning' : 'ok';
  return { text: finalText, firstComment, length, limit: platform.limit, status, issues };
}

function fail(code, message) {
  return { success: false, error: { code, message } };
}

export function generatePlan(input = {}) {
  const { drafts, platforms, startDate, timezone, slots, days } = input;
  if (!Array.isArray(drafts) || drafts.length < 1 || drafts.length > 20) return fail('INVALID_DRAFTS', 'drafts 需为 1–20 条字符串。');
  if (drafts.some(d => typeof d !== 'string' || d.length > 5000)) return fail('INVALID_DRAFTS', '每条草稿必须是字符串且不超过 5000 字符。');
  if (drafts.some(d => !d.trim())) return fail('INVALID_DRAFTS', '草稿不能为空行。');
  if (!Array.isArray(platforms) || platforms.length < 1 || platforms.length > 5 || platforms.some(id => !PLATFORM_IDS.includes(id))) {
    return fail('INVALID_PLATFORMS', 'platforms 需为 1–5 个合法平台 id。');
  }
  if (typeof startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || Number.isNaN(Date.parse(startDate + 'T00:00:00Z'))) {
    return fail('INVALID_START_DATE', 'startDate 格式为 YYYY-MM-DD。');
  }
  if (!TIMEZONE_IDS.includes(timezone)) return fail('INVALID_TIMEZONE', 'timezone 不在支持列表中。');
  if (!Array.isArray(slots) || slots.length < 1 || slots.length > 4 || slots.some(s => typeof s !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(s))) {
    return fail('INVALID_SLOTS', 'slots 需为 1–4 个 HH:MM 时间。');
  }
  const cleanSlots = [...new Set(slots)].sort();
  if (!cleanSlots.length) return fail('INVALID_SLOTS', 'slots 不能为空。');
  const dayCount = Number(days);
  if (!Number.isInteger(dayCount) || dayCount < 1 || dayCount > 14) return fail('INVALID_DAYS', 'days 需为 1–14 的整数。');

  const counts = new Map();
  drafts.forEach(d => counts.set(d.trim(), (counts.get(d.trim()) || 0) + 1));

  const items = [];
  const lastByPlatform = new Map();
  let draftIndex = 0;
  for (let day = 0; day < dayCount && draftIndex < drafts.length; day++) {
    const localDate = addDays(startDate, day);
    const weekday = new Date(localDate + 'T00:00:00Z').getUTCDay();
    for (const slot of cleanSlots) {
      if (draftIndex >= drafts.length) break;
      for (const id of platforms) {
        if (draftIndex >= drafts.length) break;
        const platform = PLATFORMS.find(p => p.id === id);
        const utcDate = localToUtc(`${localDate}T${slot}:00`, timezone);
        const draft = drafts[draftIndex++].trim();
        const checked = validatePost(draft, platform);
        const issues = [...checked.issues];
        if (weekday === 0 || weekday === 6) issues.push({ code: 'WEEKEND', message: '周末发布，建议先确认目标受众是否活跃。', severity: 'warning' });
        if (counts.get(draft) > 1) issues.push({ code: 'DUPLICATE_TEXT', message: '同一文案重复出现，可能被平台判为 spam。', severity: 'warning' });
        const prev = lastByPlatform.get(id);
        if (prev && utcDate.getTime() - prev < 4 * 3600000) {
          issues.push({ code: 'TOO_DENSE', message: `${platform.name} 两条间隔不足 4 小时。`, severity: 'warning' });
        }
        lastByPlatform.set(id, utcDate.getTime());
        const status = issues.some(i => i.severity === 'error') ? 'error'
          : issues.some(i => i.severity === 'warning') ? 'warning' : 'ok';
        items.push({
          id: 'P' + String(items.length + 1).padStart(3, '0'),
          platform: id, name: platform.name, localDate, slot, weekday,
          localTime: `${formatLocal(utcDate, timezone)} (${timezone})`,
          utcTime: utcDate.toISOString(),
          countMode: platform.countMode, linkPolicy: platform.linkPolicy,
          text: checked.text, firstComment: checked.firstComment,
          length: checked.length, limit: checked.limit, status, issues
        });
      }
    }
  }

  items.sort((a, b) => a.utcTime.localeCompare(b.utcTime));
  const perPlatform = Object.fromEntries(PLATFORM_IDS.filter(id => platforms.includes(id)).map(id => [id, 0]));
  const bySeverity = { info: 0, warning: 0, error: 0 };
  items.forEach(item => {
    perPlatform[item.platform]++;
    item.issues.forEach(i => { bySeverity[i.severity]++; });
  });
  return {
    success: true,
    plan: {
      summary: {
        total: items.length, perPlatform, bySeverity,
        windowStart: items[0]?.utcTime || null,
        windowEnd: items[items.length - 1]?.utcTime || null,
        unusedDrafts: drafts.length - items.length
      },
      items
    },
    meta: {
      engine: 'postiz-mini/1.0',
      generatedAt: new Date().toISOString(),
      timezone, slotCount: cleanSlots.length, days: dayCount,
      timeSource: 'Intl.DateTimeFormat shortOffset (DST aware)'
    }
  };
}

export function buildIcs(result) {
  const plan = result?.plan || result;
  const stamp = (result?.meta?.generatedAt || new Date().toISOString()).replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Postiz Mini//Schedule//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const item of plan.items || []) {
    const start = item.utcTime.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const end = new Date(new Date(item.utcTime).getTime() + 15 * 60000).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    lines.push('BEGIN:VEVENT', `UID:${item.id}-${start}@postiz-mini`, `DTSTAMP:${stamp}`, `DTSTART:${start}`, `DTEND:${end}`,
      `SUMMARY:${esc('[' + item.name + '] ' + item.text.slice(0, 60))}`,
      `DESCRIPTION:${esc(item.text + (item.firstComment ? '\n\nFirst comment: ' + item.firstComment : ''))}`,
      'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
