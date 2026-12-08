// Zero-dependency validation for the shared engine and file contract.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generatePlan, buildIcs, PLATFORMS, PLATFORM_IDS, TIMEZONES } from '../lib/schedule.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

const base = {
  drafts: ['Launch day is here. Details: https://example.com/launch', 'What we learned from 30 days of building in public', 'Hot take: handoff beats posting.'],
  platforms: ['x', 'linkedin', 'bluesky'],
  startDate: '2026-12-09',
  timezone: 'Asia/Shanghai',
  slots: ['09:00', '20:00'],
  days: 3
};

const r = generatePlan(base);
check('basic plan succeeds', r.success === true, JSON.stringify(r.error || {}));
check('three drafts produce three items', r.success && r.plan.items.length === 3);
check('stable engine version', r.meta.engine === 'postiz-mini/1.0');
check('per platform counts', r.success && r.plan.summary.perPlatform.x === 1 && r.plan.summary.perPlatform.bluesky === 1);
check('utc conversion Shanghai 09:00', r.plan.items.find(i => i.slot === '09:00' && i.platform === 'x').utcTime === '2026-12-09T01:00:00.000Z');
const twoSlot = generatePlan({ ...base, drafts: [...base.drafts, 'Fourth draft for the evening slot'] });
check('utc conversion Shanghai 20:00', twoSlot.plan.items.find(i => i.slot === '20:00').utcTime === '2026-12-09T12:00:00.000Z');
check('x link moved to first comment', r.plan.items.find(i => i.platform === 'x').firstComment === 'https://example.com/launch');
const li = generatePlan({ ...base, drafts: [base.drafts[0]], platforms: ['linkedin'], days: 1 });
check('linkedin link stays inline', li.plan.items[0].text.includes('https://'));
check('all items have local label', r.plan.items.every(i => i.localTime.includes('Asia/Shanghai')));

const winter = generatePlan({ ...base, drafts: ['Winter test'], platforms: ['telegram'], startDate: '2026-12-09', timezone: 'America/New_York', slots: ['09:00'], days: 1 });
const summer = generatePlan({ ...base, drafts: ['Summer test'], platforms: ['telegram'], startDate: '2026-07-09', timezone: 'America/New_York', slots: ['09:00'], days: 1 });
check('New York winter EST = UTC-5', winter.plan.items[0].utcTime === '2026-12-09T14:00:00.000Z', winter.plan.items[0].utcTime);
check('New York summer EDT = UTC-4', summer.plan.items[0].utcTime === '2026-07-09T13:00:00.000Z', summer.plan.items[0].utcTime);
const london = generatePlan({ ...base, drafts: ['London test'], platforms: ['telegram'], startDate: '2026-07-09', timezone: 'Europe/London', slots: ['09:00'], days: 1 });
check('London summer BST = UTC+1', london.plan.items[0].utcTime === '2026-07-09T08:00:00.000Z', london.plan.items[0].utcTime);

const long = generatePlan({ ...base, drafts: ['a'.repeat(400)], platforms: ['x'], days: 1 });
check('over-limit flagged as error', long.plan.items[0].status === 'error');
check('over-limit issue code', long.plan.items[0].issues.some(i => i.code === 'OVER_LIMIT'));

const dup = generatePlan({ ...base, drafts: ['Same text', 'Same text'], platforms: ['x'], days: 2 });
check('duplicate text flagged', dup.plan.items.every(i => i.issues.some(x => x.code === 'DUPLICATE_TEXT')));

const tags = generatePlan({ ...base, drafts: [Array.from({ length: 8 }, (_, i) => '#t' + i).join(' ')], platforms: ['x'], days: 1 });
check('hashtag cap flagged on x', tags.plan.items[0].issues.some(i => i.code === 'TOO_MANY_HASHTAGS'));

const dense = generatePlan({ ...base, drafts: ['First', 'Second'], platforms: ['telegram'], slots: ['09:00', '12:00'], days: 1 });
check('too dense flagged', dense.plan.items[1].issues.some(i => i.code === 'TOO_DENSE'));

const weekend = generatePlan({ ...base, drafts: ['Weekend'], platforms: ['telegram'], startDate: '2026-12-12', days: 1 });
check('weekend flagged', weekend.plan.items[0].issues.some(i => i.code === 'WEEKEND'));

check('empty drafts rejected', generatePlan({ ...base, drafts: [] }).error?.code === 'INVALID_DRAFTS');
check('blank line rejected', generatePlan({ ...base, drafts: ['ok', '   '] }).error?.code === 'INVALID_DRAFTS');
check('unknown platform rejected', generatePlan({ ...base, platforms: ['myspace'] }).error?.code === 'INVALID_PLATFORMS');
check('bad timezone rejected', generatePlan({ ...base, timezone: 'Mars/Olympus' }).error?.code === 'INVALID_TIMEZONE');
check('bad slot rejected', generatePlan({ ...base, slots: ['25:00'] }).error?.code === 'INVALID_SLOTS');
check('bad day count rejected', generatePlan({ ...base, days: 99 }).error?.code === 'INVALID_DAYS');
check('bad date rejected', generatePlan({ ...base, startDate: '12/09/2026' }).error?.code === 'INVALID_START_DATE');

const ics = buildIcs(r);
check('ics header', ics.startsWith('BEGIN:VCALENDAR'));
check('ics event count', (ics.match(/BEGIN:VEVENT/g) || []).length === 3);
check('ics uses UTC', ics.includes('DTSTART:20261209T010000Z'));
check('ics footer', ics.trim().endsWith('END:VCALENDAR'));

check('five platforms defined', PLATFORMS.length === 5 && PLATFORM_IDS.length === 5);
check('five timezones defined', TIMEZONES.length === 5);
check('deterministic output', JSON.stringify(generatePlan(base).plan.items) === JSON.stringify(generatePlan(base).plan.items));

const required = [
  'index.html', 'app.html', 'docs.html', 'privacy.html', 'terms.html',
  'css/main.css', 'js/app.js', 'lib/schedule.js', 'functions/api/health.js',
  'functions/api/platforms.js', 'functions/api/plan.js', 'functions/api/mcp/tools.js',
  'wrangler.toml', 'sitemap.xml', 'robots.txt', '_headers', '_redirects'
];
const missing = required.filter(f => !fs.existsSync(path.join(ROOT, f)));
check('required files present', missing.length === 0, missing.join(', '));

const allJs = [
  'js/app.js', 'lib/schedule.js', 'functions/api/health.js',
  'functions/api/platforms.js', 'functions/api/plan.js', 'functions/api/mcp/tools.js'
];
for (const f of allJs) {
  try { new Function(fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '')); check('syntax ' + f, true); }
  catch (e) { check('syntax ' + f, false, e.message); }
}

const html = ['index.html', 'app.html', 'docs.html', 'privacy.html', 'terms.html'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
check('canonical uses live domain', html.includes('https://postiz-mini.pages.dev/'));
check('no published claim', !/already published|published successfully/i.test(html));
check('no secrets in site', !/(sk_live|ghp_|CF_API_TOKEN\s*=)/.test(fs.readFileSync(path.join(ROOT, 'wrangler.toml'), 'utf8')));

console.log(`\nTOTAL ${pass} passed, ${fail} failed; platforms=${PLATFORMS.length}`);
process.exit(fail ? 1 : 0);
