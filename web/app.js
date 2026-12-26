const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pct = (x, d = 0) => (x * 100).toFixed(d) + '%';
let samples, results, risk, current = 0, own = false, view = { q: '', show: 'open', desk: '' }, notice = '';
/* Case records live in this browser only: { added: [complaints], work: { id: {status, desk, owner, ack, outcome, log} } } */
const KEY = 'triage-cases'; let memory = null;
const blank = () => ({ added: [], work: {} });
const saved = () => { if (memory) return memory; try { memory = JSON.parse(localStorage.getItem(KEY)); } catch {} if (!memory || !Array.isArray(memory.added) || !memory.work) memory = blank(); return memory; };
const store = d => { memory = d; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { notice = 'This browser could not save your changes. They will be lost when you close the page, so export them first.'; } };
const SPECIAL = ['Fraud', 'Collections & Hardship', 'Complaints Office'], CHANNELS = ['Web form', 'Email', 'Phone', 'Branch', 'Letter'];
const OUTCOMES = ['Fixed for the customer', 'Explained, no change needed', 'Offer made to the customer', 'Duplicate or not a complaint'];
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysSince = s => { const [y, m, d] = s.split('-').map(Number); return Math.round((new Date().setHours(12, 0, 0, 0) - new Date(y, m - 1, d, 12)) / 864e5); };
const validDate = s => { if (!/^\d{4}-\d\d-\d\d$/.test(s)) return false; const [y, m, d] = s.split('-').map(Number), x = new Date(y, m - 1, d, 12); return x.getMonth() === m - 1 && x.getDate() === d && daysSince(s) >= 0 && y > 1999; };
const cases = () => [...saved().added.map(c => ({ ...c, days: daysSince(c.received) })), ...samples].map(c => { const w = saved().work[c.id] || {}; return { c, w, t: Engine.triage(c.text), d: Engine.dates(c.days), status: w.status || 'New' }; });
const nextId = () => 'HM-' + (Math.max(2000, ...saved().added.map(c => +c.id.slice(3))) + 1);
function addCase({ text, title, channel, received }) {
  const s = saved(), id = nextId(); text = text.slice(0, 20000);
  s.added.push({ id, text, title: (title || text.split(/\s+/).slice(0, 6).join(' ')).slice(0, 60), channel: CHANNELS.includes(channel) ? channel : 'Web form', received: validDate(received || '') ? received : iso(new Date()) });
  return id;
}
function update(id, change, message) { const s = saved(), w = s.work[id] || { log: [] }; s.work[id] = { ...w, ...change, log: [...w.log, `${new Date().toLocaleString('en-CA')}: ${message}`] }; store(s); }
const PRI = { 1: 'P1 Urgent', 2: 'P2 High', 3: 'P3 Normal', 4: 'P4 Low' };
const bar = (label, p, dim) => `<div class="b ${dim ? 'dim' : ''}" title="${esc(label)}: ${pct(p, 1)}"><span>${esc(label)}</span><i><span style="width:${p * 100}%"></span></i><em>${p > .99 && p < 1 ? '>99%' : pct(p)}</em></div>`;

function marked(text, t) {
  const m = [...t.flags, ...(t.trick ? [t.trick] : [])].sort((a, b) => a.start - b.start); let out = '', at = 0;
  for (const f of m) { if (f.start < at) continue; out += esc(text.slice(at, f.start)) + `<mark title="${esc(f.name || 'Instruction to the system')}">${esc(text.slice(f.start, f.end))}</mark>`; at = f.end; }
  return out + esc(text.slice(at));
}

function slip(c) {
  const t = Engine.triage(c.text), d = Engine.dates(c.days), r = Engine.reply(t, d, c.id), urgent = t.priority === 1, safety = t.flags.some(f => f.id === 'safety');
  const verdict = t.person ? (urgent ? 'A person needs to see this now' : 'Send to a person') : `Route to ${t.lead.name}`;
  return `<div class="card slip" aria-live="polite">
  <div class="verdict ${urgent ? 'urgent' : t.person ? 'person' : 'auto'}"><b>${esc(verdict)}</b>${t.person ? `<ul>${t.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : `<p class="meta" style="margin-top:4px">Certain enough to route without review</p>`}</div>
  <div class="part"><dl class="facts"><div><dt>Priority</dt><dd><span class="tag p${t.priority}">${PRI[t.priority]}</span></dd></div><div><dt>Also notify</dt><dd>${esc(t.specialists.join(', ') || 'No one else')}</dd></div><div><dt>Written response due</dt><dd>${Engine.fmt(d.due)}</dd></div></dl></div>
  <div class="part"><h3>${t.person ? 'Suggested desk' : 'Desk'}</h3>${t.french ? `<p style="margin-top:8px"><b>${esc(t.lead.name)}</b></p><p class="words">Suggested from French key words. The model only learned English, so there is no certainty score.</p>` : `<div class="bars">${t.probs.map((p, i) => bar(p.name, p.p, i)).join('')}</div>`}${!t.french && t.reasons.length ? `<p class="words">Words that pointed there: ${t.reasons.map(x => esc(x.word)).join(', ')}</p>` : ''}</div>
  <div class="part"><h3>Risk flags</h3>${t.flags.length ? `<ul class="flags">${t.flags.map(f => `<li><span class="tag p${f.priority}">${esc(f.name)}</span><q>${esc(f.quote)}</q></li>`).join('')}</ul>` : '<p class="meta">None found. The rules look for set phrases and can miss a risk that is worded differently.</p>'}</div>
  <div class="part"><div class="row"><h3>Draft reply</h3>${r ? '<button class="btn" data-copy>Copy</button>' : ''}</div>${safety ? '<p class="alert" style="margin-top:10px">No automatic reply. Follow the bank’s safety procedure and contact the customer now. In Canada, anyone can call or text 9-8-8 for suicide crisis support, or 9-1-1 in an emergency.</p>' : `<div class="reply" tabindex="0">${esc(r)}</div><p class="note">Fixed wording for a person to check. It is never sent automatically.</p>`}</div></div>`;
}

function drawTriage() {
  const c = samples[current], el = $('#p-triage');
  el.innerHTML = `<h1>Every complaint, to the right desk</h1><p class="lead">Pick an example or paste your own. The system chooses a desk, flags risk, and hands over to a person when it shouldn’t decide alone.</p>
  <div class="picks" role="group" aria-label="Example complaints">${samples.map((s, i) => `<button class="chip" data-i="${i}" aria-pressed="${!own && i === current}">${esc(s.title)}</button>`).join('')}<button class="chip" data-own aria-pressed="${own}">Write your own</button></div>
  <div class="desk"><div class="card">${own ? `<h2><label for="mine">Your complaint</label></h2><textarea id="mine" placeholder="Describe a problem with a bank, in English or French."></textarea><div class="fields"><label>Received through<select id="channel">${CHANNELS.map(x => `<option>${x}</option>`).join('')}</select></label><label>Date received<input type="date" id="received" value="${iso(new Date())}" max="${iso(new Date())}"></label></div><p class="meta" style="margin-top:14px">Stays in this browser. Please don’t enter real account details.</p><div class="actions"><button class="btn main" id="go">Triage it</button><button class="btn" id="add">Add to queue</button></div><p class="alert" id="formerr" role="alert" hidden></p>` : `<div class="row"><h2>${esc(c.id)}</h2><span class="meta">${esc(c.channel)}, received ${Engine.fmt(Engine.dates(c.days).received)}</span></div><div class="letter">${marked(c.text, Engine.triage(c.text))}</div>`}</div><div id="slip">${own ? '<div class="card"><h2>Waiting for a complaint</h2><p class="note">The routing decision will appear here.</p></div>' : slip(c)}</div></div>`;
}

const clock = ({ d, status }) => status === 'Resolved' ? '<span class="meta">Closed</span>' : `<div class="clock ${d.left <= 14 ? 'hot' : ''}"><span>${d.left < 0 ? `${-d.left} days overdue` : `${d.left} of 56 days`}</span><i><span style="width:${Math.min(100, (56 - d.left) / 56 * 100)}%"></span></i></div>`;
const deskOf = r => r.w.desk || r.t.lead.name;
const badge = r => r.status === 'Resolved' ? '<span class="tag ok">Resolved</span>' : r.status === 'In progress' ? '<span class="tag ok">In progress</span>' : r.t.person ? '<span class="tag">Needs a person</span>' : '<span class="tag">New, routed</span>';
const kpis = list => `<div class="kpis">${list.map(k => `<div class="card kpi"><strong>${k[0]}</strong><span>${k[1]}</span></div>`).join('')}</div>`;

function visible(all) {
  const q = view.q.toLowerCase();
  return all.filter(r => (view.show === 'all' || (view.show === 'resolved') === (r.status === 'Resolved')) && (view.show !== 'open' || r.status !== 'Resolved') && (!view.desk || deskOf(r) === view.desk || r.t.specialists.includes(view.desk)) && (!q || `${r.c.id} ${r.c.title} ${r.c.text} ${r.w.owner || ''}`.toLowerCase().includes(q)))
    .sort((a, b) => (a.status === 'Resolved') - (b.status === 'Resolved') || a.t.priority - b.t.priority || a.d.left - b.d.left);
}
const tableRows = rows => rows.map(r => `<tr data-id="${r.c.id}"><td><button>${esc(r.c.title)}</button><small>${r.c.id}, ${esc(r.c.channel)}${r.w.owner ? `, with ${esc(r.w.owner)}` : ''}</small></td><td><span class="tag p${r.t.priority}">${PRI[r.t.priority]}</span></td><td>${esc(deskOf(r))}</td><td>${badge(r)}</td><td>${clock(r)}</td></tr>`).join('') || '<tr class="none"><td colspan="5">No complaints match.</td></tr>';

function drawQueue(open) {
  const all = cases(), wait = all.filter(r => r.status !== 'Resolved'), o = all.find(r => r.c.id === open), desks = [...Object.values(Engine.rules.teams), ...SPECIAL];
  $('#p-queue').innerHTML = `<h1>Complaint queue</h1><p class="lead">Urgent cases come first, then the ones closest to the 56-day limit. Open one to assign it, work on it and close it.</p>
  ${kpis([[wait.length, 'open complaints'], [wait.filter(r => r.t.person && r.status === 'New').length, 'waiting for a person'], [wait.filter(r => r.t.priority === 1).length, 'urgent (P1)'], [wait.filter(r => r.d.left <= 14).length, 'due within 14 days or overdue']])}
  ${notice ? `<p class="alert" role="status" style="margin-bottom:16px">${esc(notice)}</p>` : ''}${o ? panel(o) : ''}
  <div class="tools"><label class="grow">Search<input id="q" type="search" value="${esc(view.q)}" placeholder="Words, reference or name"></label><label>Show<select id="show">${[['open', 'Open'], ['resolved', 'Resolved'], ['all', 'All']].map(x => `<option value="${x[0]}" ${view.show === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></label><label>Desk<select id="bydesk"><option value="">All desks</option>${desks.map(x => `<option ${view.desk === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label></div>
  <div class="card scroll" style="padding:6px 10px"><table class="queue"><thead><tr><th>Complaint</th><th>Priority</th><th>Desk</th><th>Status</th><th>Time left</th></tr></thead><tbody>${tableRows(visible(all))}</tbody></table></div>
  <div class="actions"><button class="btn main" id="new">Add a complaint</button><button class="btn" id="import">Import CSV</button><button class="btn" id="export">Export CSV</button><button class="btn" id="reset">Reset demo</button><input type="file" id="file" accept=".csv,text/csv" hidden></div>
  <p class="note">The starting complaints are made up. Your work is saved only in this browser. An import file needs a <b>text</b> column, and can have <b>title</b>, <b>channel</b> and <b>received</b> (YYYY-MM-DD).</p>`;
  notice = '';
}

function panel(r) {
  const { c, t, w, d, status } = r, desks = [...Object.values(Engine.rules.teams), ...SPECIAL], reply = Engine.reply(t, d, c.id), done = status === 'Resolved';
  return `<div class="card" id="panel" data-id="${c.id}" style="margin-bottom:20px"><div class="row"><div><h2 tabindex="-1">${esc(c.title)}</h2><p class="meta">${c.id}, received ${Engine.fmt(d.received)}, response due ${Engine.fmt(d.due)}</p></div><button class="btn" id="close">Close</button></div>
  <p class="letter" style="font-size:.98rem">${marked(c.text, t)}</p>
  <p class="note" style="margin:14px 0">Suggested desk: ${esc(t.lead.name)}${t.lead.p === null ? '' : `, ${t.lead.p > .99 ? 'over 99%' : pct(t.lead.p)} certain`}. ${t.specialists.length ? `Also notify: ${esc(t.specialists.join(', '))}. ` : ''}${esc(t.why.join('. '))}</p>
  ${done ? `<p><b>Resolved:</b> ${esc(w.outcome)}</p><div class="actions"><button class="btn" id="reopen">Reopen</button></div>` : `<div class="fields"><label>Desk<select id="desk">${t.lead.id || w.desk ? '' : '<option value="">Choose a desk</option>'}${desks.map(x => `<option ${x === deskOf(r) ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label><label>Assigned to<input id="owner" maxlength="40" value="${esc(w.owner || '')}" placeholder="Name"></label><label class="full">Note<textarea id="note" maxlength="1000" class="short" placeholder="What was done or decided"></textarea></label></div>
  <div class="actions"><button class="btn main" id="save">Save</button>${w.ack ? '<span class="tag ok">Acknowledgement sent</span>' : '<button class="btn" id="ack">Mark acknowledgement sent</button>'}</div>
  <div class="fields close-case"><label>Outcome<select id="outcome"><option value="">Choose an outcome</option>${OUTCOMES.map(x => `<option>${x}</option>`).join('')}</select></label><div class="actions" style="margin:0;align-self:end"><button class="btn" id="resolve">Resolve complaint</button></div></div><p class="alert" id="formerr" role="alert" hidden></p>
  ${reply ? `<details><summary>Draft reply</summary><div class="reply" tabindex="0">${esc(reply)}</div><div class="actions"><button class="btn" data-copy>Copy</button></div></details>` : '<p class="alert" style="margin-top:14px">No automatic reply. Contact the customer now. In Canada, anyone can call or text 9-8-8, or 9-1-1 in an emergency.</p>'}`}
  ${w.log ? `<h3 style="margin-top:18px">History</h3><ul class="log">${w.log.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}</div>`;
}

/* CSV. Cells that a spreadsheet could run as a formula are made plain text. */
const cell = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
function exportCsv() {
  const head = 'reference,title,channel,received,response_due,days_left,priority,suggested_desk,certainty,desk,also_notify,risk_flags,needs_person,status,assigned_to,acknowledged,outcome,history,text'.split(',');
  return '\ufeff' + [head, ...cases().map(r => [r.c.id, r.c.title, r.c.channel, iso(r.d.received), iso(r.d.due), r.d.left, 'P' + r.t.priority, r.t.lead.name, r.t.lead.p === null ? '' : r.t.lead.p.toFixed(3), deskOf(r), r.t.specialists.join('; '), r.t.flags.map(f => f.name).join('; '), r.t.person ? 'yes' : 'no', r.status, r.w.owner, r.w.ack ? 'yes' : 'no', r.w.outcome, (r.w.log || []).join(' | '), r.c.text])].map(x => x.map(cell).join(',')).join('\r\n');
}
function parseCsv(s) {
  const rows = [[]]; let v = '', quoted = false; s = s.replace(/^\ufeff/, '');
  for (let i = 0; i < s.length; i++) { const ch = s[i];
    if (quoted) { if (ch === '"') { if (s[i + 1] === '"') { v += '"'; i++; } else quoted = false; } else v += ch; }
    else if (ch === '"' && !v) quoted = true; else if (ch === ',') { rows.at(-1).push(v); v = ''; }
    else if (ch === '\n') { rows.at(-1).push(v.replace(/\r$/, '')); v = ''; rows.push([]); } else v += ch; }
  rows.at(-1).push(v); return rows.filter(r => r.some(x => x.trim()));
}
function importCsv(s) {
  const [head = [], ...rows] = parseCsv(s), at = n => head.findIndex(h => h.trim().toLowerCase() === n), i = at('text');
  if (i < 0) return 'Nothing was imported. The file needs a column named "text".';
  const good = rows.filter(r => (r[i] || '').trim()), take = good.slice(0, 500), get = (r, n) => at(n) < 0 ? '' : (r[at(n)] || '').trim();
  const badDate = take.filter(r => get(r, 'received') && !validDate(get(r, 'received'))).length;
  take.forEach(r => addCase({ text: r[i].trim(), title: get(r, 'title'), channel: get(r, 'channel'), received: get(r, 'received') })); store(saved());
  return `Imported ${take.length} complaint${take.length === 1 ? '' : 's'}.${rows.length > good.length ? ` Skipped ${rows.length - good.length} with no text.` : ''}${good.length > 500 ? ` Only the first 500 were taken.` : ''}${badDate ? ` ${badDate} had a date that could not be used, so today was used instead.` : ''}`;
}

function drawDashboard() {
  const all = cases(), open = all.filter(r => r.status !== 'Resolved'), done = all.filter(r => r.status === 'Resolved'), judged = all.filter(r => r.w.desk && r.t.lead.id), agree = judged.filter(r => r.w.desk === r.t.lead.name).length;
  const count = (keys, f) => { const n = keys.map(k => [k, open.filter(r => f(r, k)).length]), max = Math.max(1, ...n.map(x => x[1])); return `<div class="bars">${n.map(([k, v]) => `<div class="b" title="${esc(k)}: ${v}"><span>${esc(k)}</span><i><span style="width:${v / max * 100}%"></span></i><em>${v}</em></div>`).join('')}</div>`; };
  const late = [['Overdue', -1e9, -1], ['0 to 14 days', 0, 14], ['15 to 28 days', 15, 28], ['29 to 42 days', 29, 42], ['43 to 56 days', 43, 56]];
  $('#p-dashboard').innerHTML = `<h1>Dashboard</h1><p class="lead">Live counts from the complaint queue in this browser. They change as you work.</p>
  ${kpis([[open.length, 'open'], [done.length, 'resolved'], [open.filter(r => r.d.left < 0).length, 'overdue'], [judged.length ? pct(agree / judged.length) : '–', judged.length ? `of ${judged.length} desk decisions kept the suggestion` : 'desk suggestions kept (none reviewed yet)']])}
  <div class="grid2"><div class="card"><h2>Open by desk</h2><p>Where the work is sitting.</p>${count([...new Set([...Object.values(Engine.rules.teams), ...open.map(deskOf)])], (r, k) => deskOf(r) === k)}</div>
  <div class="card"><h2>Time left to respond</h2><p>Out of the 56 days allowed.</p>${count(late.map(x => x[0]), (r, k) => { const x = late.find(y => y[0] === k); return r.d.left >= x[1] && r.d.left <= x[2]; })}</div>
  <div class="card"><h2>Open by priority</h2><p>P1 needs action today.</p>${count(Object.values(PRI), (r, k) => PRI[r.t.priority] === k)}</div>
  <div class="card"><h2>Risk flags on open complaints</h2><p>One complaint can have several.</p>${count(Engine.rules.risks.map(x => x.name), (r, k) => r.t.flags.some(f => f.name === k))}</div></div>`;
}

function drawResults() {
  const r = results, names = Engine.model.teams.map(t => Engine.rules.teams[t]), max = Math.max(...r.confusion.flat());
  $('#p-results').innerHTML = `<h1>Right desk ${pct(r.accuracy, 1)} of the time</h1><p class="lead">Measured once, on ${r.test_size.toLocaleString()} real complaints from July 2026 that the model had never seen. It learned from earlier months only.</p>
  <div class="kpis">${[[pct(r.routed_alone_share, 1), 'routed without review'], [pct(r.routed_alone_accuracy, 1), 'of those went to the right desk'], [pct(r.sent_to_person_share, 1), 'sent to a person'], ['$0', 'running cost per complaint']].map(k => `<div class="card kpi"><strong>${k[0]}</strong><span>${k[1]}</span></div>`).join('')}</div>
  <div class="grid2">
  <div class="card"><h2>Better than simple rules</h2><p>Share sent to the right desk, same complaints.</p><div class="bars">${bar('This system', r.accuracy)}${bar('Keyword rules', r.baseline_keywords, 1)}${bar('Always the biggest desk', r.baseline_most_common, 1)}</div></div>
  <div class="card"><h2>It knows when it’s unsure</h2><p>Accuracy above and below the ${pct(r.threshold)} certainty line. Cases below it go to a person.</p><div class="bars">${bar('Sure', r.confident_accuracy)}${bar('Unsure', r.unsure_accuracy, 1)}</div></div>
  <div class="card wide"><h2>Where it gets confused</h2><p>Each row is the desk the customer’s own category points to. Payments is the weak spot: many transfer problems read like bank account problems.</p><div class="scroll"><table class="matrix"><thead><tr><th>Actual desk</th>${names.map(n => `<th style="text-align:center">Sent to ${esc(n)}</th>`).join('')}<th class="n">Correct</th></tr></thead><tbody>${r.confusion.map((row, i) => { const sum = row.reduce((a, b) => a + b); return `<tr><th>${esc(names[i])}</th>${row.map((n, j) => { const a = n / max; return `<td title="${esc(names[i])} sent to ${esc(names[j])}: ${n}" style="background:color-mix(in oklab,var(--brand) ${Math.round(4 + a * 92)}%,var(--card));color:${a > .45 ? 'var(--brand-ink)' : 'var(--ink)'}">${n.toLocaleString()}</td>`; }).join('')}<td class="n" style="text-align:right">${pct(row[i] / sum)}</td></tr>`; }).join('')}</tbody></table></div></div>
  <div class="card wide"><h2>Serious cases sent to a person: ${risk.serious_sent} of ${risk.serious}</h2><p>From ${risk.reviewed} July complaints read before seeing what the rules found. The goal was 95%; this is ${pct(risk.serious_sent / risk.serious)}. It also sent ${risk.other_sent} of ${risk.other} that were not serious.</p><div class="bars long">${risk.types.filter(x => x.present > 4).map(x => bar(`${x.name} (${x.caught} of ${x.present})`, x.caught / x.present, x.caught / x.present < .7)).join('')}</div><p class="note">Weak spots: money troubles and blocked accounts are often described in words the rules don’t know. Those two flags raise the priority but don’t decide whether a person looks.</p></div>
  <div class="card"><h2>Its certainty can be trusted</h2><p>When it says 75%, it should be right about 75% of the time.</p><table><thead><tr><th>Certainty</th><th class="n">Complaints</th><th class="n">It said</th><th class="n">It was</th></tr></thead><tbody>${r.calibration.map(c => { const [a, b] = c.range.split('-'); return `<tr><td>${pct(a)} to ${pct(b)}</td><td class="n">${c.n.toLocaleString()}</td><td class="n">${pct(c.said)}</td><td class="n">${pct(c.was)}</td></tr>`; }).join('')}</tbody></table></div>
  <div class="card"><h2>What these numbers don’t show</h2><p>Read this before trusting the headline.</p><ul class="plain"><li>The goal set beforehand was 85%. It reached ${pct(r.accuracy, 1)}, just short.</li><li>“Right” means matching the product the customer chose, and customers sometimes choose the wrong one.</li><li>The risk check used 60 complaints chosen because they looked risky, judged by an AI reviewer. A person has not confirmed those judgments.</li><li>The data is American. A Canadian bank would need to test it on its own complaints.</li><li>People who file public complaints are not typical of all bank customers.</li></ul></div></div>`;
}

function drawAbout() {
  $('#p-about').innerHTML = `<h1>How it works</h1><p class="lead">A small model does the sorting. Written rules decide what a computer isn’t allowed to handle alone.</p>
  <ol class="steps"><li><div><h2>Sort by product</h2><p>A text model trained on ${results.train_size.toLocaleString()} real complaints picks one of four desks and says how certain it is.</p></div></li><li><div><h2>Look for risk</h2><p>Rules search for signs of fraud, hardship, discrimination, legal threats, vulnerable customers and personal safety. Every flag shows the customer’s exact words.</p></div></li><li><div><h2>Decide who decides</h2><p>Serious flags, unclear text, other languages, low certainty and attempts to instruct the system always go to a person. The model can’t override this.</p></div></li><li><div><h2>Start the clock</h2><p>Canadian banks have 56 days to deal with a complaint. The queue counts down from the day it arrived, and the draft reply names the date and the ombudsman.</p></div></li><li><div><h2>Work the case</h2><p>Staff confirm the desk, assign a name, add notes and record the outcome. Every step is kept in the history. A complaint can’t be closed until someone has confirmed the desk.</p></div></li></ol>
  <div class="grid2"><div class="card"><h2>Why not a chatbot?</h2><p>For sorting, a small model is free to run, gives the same answer every time and can show which words mattered.</p><ul class="plain"><li>Complaint text never leaves the device</li><li>No reply can promise money, because the wording is fixed</li><li>The trade-off: it can’t summarise a complaint or understand unusual phrasing the way a large language model can</li></ul></div>
  <div class="card"><h2>Before a real bank used it</h2><p>This is a prototype. It would still need:</p><ul class="plain"><li>Testing on the bank’s own complaints</li><li>Risk rules reviewed by compliance staff</li><li>Checks that it works equally well for different customer groups</li><li>French tested on real French complaints</li><li>A shared database, sign-in, access control and monitoring</li></ul></div></div>`;
}

const PAGES = { triage: drawTriage, queue: () => drawQueue(), dashboard: drawDashboard, results: drawResults, about: drawAbout };
function go() {
  const p = PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'triage';
  Object.keys(PAGES).forEach(k => $('#p-' + k).hidden = k !== p); PAGES[p]();
  $$('nav a').forEach(a => a.hash === '#' + p ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); scrollTo(0, 0);
}
document.addEventListener('click', async e => {
  const b = e.target.closest('button'), row = e.target.closest('.queue tbody tr');
  if (b?.dataset.i) { own = false; current = +b.dataset.i; drawTriage(); $(`[data-i="${current}"]`).focus({ preventScroll: true }); }
  else if (b && 'own' in b.dataset) { own = true; drawTriage(); $('#mine').focus(); }
  else if (b?.id === 'go') { const text = $('#mine').value.trim(); if (!text) return $('#mine').focus(); $('#slip').innerHTML = slip({ id: 'HM-DEMO', text, days: 0 }); if (innerWidth < 900) $('#slip').scrollIntoView({ behavior: 'smooth' }); }
  else if (b && 'copy' in b.dataset) { try { await navigator.clipboard.writeText($('.reply').textContent); b.textContent = 'Copied'; } catch { b.textContent = 'Select the text to copy'; } }
  else if (b?.id === 'add') { const text = $('#mine').value.trim(), date = $('#received').value; if (!text) return fail('Write the complaint first.', '#mine'); if (!validDate(date)) return fail('Choose a received date that is today or earlier.', '#received'); const id = addCase({ text, channel: $('#channel').value, received: date }); store(saved()); own = false; view = { q: '', show: 'open', desk: '' }; notice ||= `${id} was added to the queue.`; location.hash = 'queue'; }
  else if (b?.id === 'new') { own = true; location.hash = 'triage'; }
  else if (row?.dataset.id) openCase(row.dataset.id);
  else if (b?.id === 'close') drawQueue();
  else if (b?.id === 'reset') { if (!confirm('Reset the demo? This removes your added complaints and all decisions from this browser.')) return; store(blank()); view = { q: '', show: 'open', desk: '' }; drawQueue(); }
  else if (b?.id === 'export') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportCsv()], { type: 'text/csv' })); a.download = `complaints-${iso(new Date())}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  else if (b?.id === 'import') $('#file').click();
  else if (b && ['save', 'ack', 'resolve', 'reopen'].includes(b.id)) work(b.id, $('#panel').dataset.id);
});
const fail = (m, focus) => { const e = $('#formerr'); e.textContent = m; e.hidden = false; $(focus).focus(); };
function openCase(id) { drawQueue(id); $('#panel').scrollIntoView({ block: 'start' }); $('#panel h2').focus({ preventScroll: true }); }
function work(action, id) {
  const r = cases().find(x => x.c.id === id), s = r.t.lead.name;
  if (action === 'reopen') update(id, { status: 'In progress', outcome: '' }, 'reopened');
  else {
    const desk = $('#desk').value, owner = $('#owner').value.trim(), note = $('#note').value.trim(), outcome = $('#outcome').value, said = [];
    if (action === 'resolve' && !r.w.desk) return fail('Save the desk first, so a person has confirmed it.', '#desk');
    if (action === 'resolve' && !outcome) return fail('Choose an outcome before resolving.', '#outcome');
    if (action !== 'ack' && !desk) return fail('Choose a desk.', '#desk');
    const change = {};
    if (action !== 'ack') { if (desk !== r.w.desk) said.push(desk === s ? `confirmed ${desk}` : `set the desk to ${desk} (system suggested ${s})`); if (owner !== (r.w.owner || '')) said.push(owner ? `assigned to ${owner}` : 'removed the assigned name'); if (note) said.push(`note: ${note}`); Object.assign(change, { desk, owner, status: 'In progress' }); }
    if (action === 'ack') { said.push('acknowledgement sent'); change.ack = true; change.status = 'In progress'; }
    if (action === 'resolve') { said.push(`resolved: ${outcome}`); Object.assign(change, { status: 'Resolved', outcome }); }
    if (said.length) update(id, change, said.join('; '));
  }
  openCase(id);
}
document.addEventListener('input', e => { if (e.target.id === 'q') { view.q = e.target.value; $('.queue tbody').innerHTML = tableRows(visible(cases())); } });
document.addEventListener('change', async e => {
  const x = e.target;
  if (x.id === 'show' || x.id === 'bydesk') { view[x.id === 'show' ? 'show' : 'desk'] = x.value; $('.queue tbody').innerHTML = tableRows(visible(cases())); }
  else if (x.id === 'file' && x.files[0]) { notice = x.files[0].size > 3e6 ? 'That file is too large. The limit is 3 MB.' : importCsv(await x.files[0].text()); drawQueue(); }
});
addEventListener('hashchange', go);
Promise.all(['model.json', 'rules.json', 'samples.json', 'results.json', 'risk.json'].map(f => fetch(f).then(r => { if (!r.ok) throw Error(f); return r.json(); })))
  .then(([m, r, s, t, k]) => { Engine.setup(m, r); samples = s; results = t; risk = k; $('#loading').remove(); go(); })
  .catch(() => { $('#loading').textContent = 'The model could not be loaded. If you opened this file directly, use “START HERE - Windows.bat” instead.'; });
