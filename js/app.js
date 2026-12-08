import { PLATFORMS, TIMEZONES, generatePlan, buildIcs } from '../lib/schedule.js';

const $ = id => document.getElementById(id);
let lastResult = null;

function init() {
  const checks = $('platformChecks');
  PLATFORMS.forEach((p, i) => {
    const label = document.createElement('label');
    label.className = 'check';
    const box = document.createElement('input');
    box.type = 'checkbox'; box.value = p.id; box.checked = i < 3;
    const span = document.createElement('span');
    span.textContent = `${p.name} · ${p.limit}`;
    label.append(box, span); checks.append(label);
  });
  TIMEZONES.forEach(t => {
    const opt = document.createElement('option');
    opt.value = t.id; opt.textContent = t.label;
    if (t.id === 'Asia/Shanghai') opt.selected = true;
    $('timezone').append(opt);
  });
  $('runBtn').addEventListener('click', run);
  $('jsonBtn').addEventListener('click', downloadJson);
  $('icsBtn').addEventListener('click', downloadIcs);
  $('copyBtn').addEventListener('click', copySummary);
  $('themeBtn').addEventListener('click', () => {
    const d = document.documentElement;
    const next = d.dataset.theme === 'dark' ? 'light' : 'dark';
    d.dataset.theme = next;
    try { localStorage.setItem('pm-theme', next); } catch (e) { /* storage disabled */ }
  });
}

function collect() {
  const drafts = $('drafts').value.split('\n').map(s => s.trim()).filter(Boolean);
  const platforms = [...$('platformChecks').querySelectorAll('input:checked')].map(x => x.value);
  const slots = $('slots').value.split(',').map(s => s.trim()).filter(Boolean);
  return {
    drafts, platforms, slots,
    startDate: $('startDate').value,
    timezone: $('timezone').value,
    days: Number($('days').value)
  };
}

async function run() {
  const input = collect();
  $('errorBox').hidden = true;
  let result;
  try {
    const res = await fetch('/api/plan', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input)
    });
    result = await res.json();
    if (!res.ok && result.success !== false) throw new Error('HTTP ' + res.status);
    $('modeNote').hidden = true;
  } catch (e) {
    result = generatePlan(input);
    $('modeNote').textContent = 'Offline mode: API unavailable; the same local engine generated this plan.';
    $('modeNote').hidden = false;
  }
  if (!result.success) {
    const box = $('errorBox');
    box.hidden = false;
    box.className = 'note';
    box.style.borderLeftColor = 'var(--err)';
    box.textContent = `Cannot generate plan: ${result.error?.message || 'unknown error'}`;
    lastResult = null;
    ['jsonBtn', 'icsBtn', 'copyBtn'].forEach(id => { $(id).disabled = true; });
    $('resultWrap').hidden = true; $('stats').hidden = true;
    return;
  }
  lastResult = result;
  render(result);
  ['jsonBtn', 'icsBtn', 'copyBtn'].forEach(id => { $(id).disabled = false; });
}

function render(result) {
  const { summary, items } = result.plan;
  $('stats').hidden = false;
  $('sTotal').textContent = summary.total;
  $('sPlatforms').textContent = Object.keys(summary.perPlatform).length;
  $('sIssues').textContent = summary.bySeverity.warning + summary.bySeverity.error;
  $('sWindow').textContent = summary.windowStart ? summary.windowStart.slice(11, 16) + '–' + summary.windowEnd.slice(11, 16) + 'Z' : '—';
  const body = $('resultBody');
  body.replaceChildren();
  items.forEach(item => {
    const tr = document.createElement('tr');
    const cells = [item.id, item.localTime, item.utcTime.replace('T', ' ').replace('.000Z', 'Z'), item.name];
    cells.forEach(v => { const td = document.createElement('td'); td.textContent = v; tr.append(td); });
    const textTd = document.createElement('td');
    textTd.textContent = item.text.slice(0, 110) + (item.text.length > 110 ? '…' : '');
    if (item.firstComment) {
      const small = document.createElement('div');
      small.className = 'hint';
      small.textContent = 'First comment: ' + item.firstComment;
      textTd.append(small);
    }
    tr.append(textTd);
    const checkTd = document.createElement('td');
    const pill = document.createElement('span');
    pill.className = 'pill ' + item.status;
    pill.textContent = item.status.toUpperCase();
    checkTd.append(pill, document.createElement('br'));
    const len = document.createElement('span');
    len.className = 'hint';
    len.textContent = `${item.length}/${item.limit} (${item.countMode})`;
    checkTd.append(len);
    if (item.issues.length) {
      const ul = document.createElement('ul');
      ul.className = 'issues';
      item.issues.forEach(i => { const li = document.createElement('li'); li.textContent = i.message; ul.append(li); });
      checkTd.append(ul);
    }
    tr.append(checkTd);
    body.append(tr);
  });
  $('resultWrap').hidden = false;
}

function saveBlob(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadJson() {
  if (!lastResult) return;
  saveBlob(JSON.stringify(lastResult, null, 2), 'postiz-mini-plan.json', 'application/json');
}
function downloadIcs() {
  if (!lastResult) return;
  saveBlob(buildIcs(lastResult), 'postiz-mini-plan.ics', 'text/calendar');
}
async function copySummary() {
  if (!lastResult) return;
  const text = lastResult.plan.items.map(i => `${i.localTime} | ${i.name} | ${i.status.toUpperCase()} | ${i.text}`).join('\n');
  try { await navigator.clipboard.writeText(text); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select();
    try { document.execCommand('copy'); } catch (err) { /* ignore */ }
    ta.remove();
  }
}

init();
