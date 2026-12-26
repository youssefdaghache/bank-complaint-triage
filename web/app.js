const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pct = (x, d = 0) => (x * 100).toFixed(d) + '%';
let samples, results, current = 0, own = false;
const KEY = 'triage-decisions'; let memory = {};
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return memory; } };
const store = d => { memory = d; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} };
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
  <div class="part"><h3>${t.person ? 'Suggested desk' : 'Desk'}</h3><div class="bars">${t.probs.map((p, i) => bar(p.name, p.p, i)).join('')}</div>${t.reasons.length ? `<p class="words">Words that pointed there: ${t.reasons.map(x => esc(x.word)).join(', ')}</p>` : ''}</div>
  <div class="part"><h3>Risk flags</h3>${t.flags.length ? `<ul class="flags">${t.flags.map(f => `<li><span class="tag p${f.priority}">${esc(f.name)}</span><q>${esc(f.quote)}</q></li>`).join('')}</ul>` : '<p class="meta">None found. The rules look for set phrases and can miss a risk that is worded differently.</p>'}</div>
  <div class="part"><div class="row"><h3>Draft reply</h3>${r ? '<button class="btn" data-copy>Copy</button>' : ''}</div>${safety ? '<p class="alert" style="margin-top:10px">No automatic reply. Follow the bank’s safety procedure and contact the customer now. In Canada, anyone can call or text 9-8-8 for suicide crisis support, or 9-1-1 in an emergency.</p>' : `<div class="reply" tabindex="0">${esc(r)}</div><p class="note">Fixed wording for a person to check. It is never sent automatically.</p>`}</div></div>`;
}

function drawTriage() {
  const c = samples[current], el = $('#p-triage');
  el.innerHTML = `<h1>Every complaint, to the right desk</h1><p class="lead">Pick an example or paste your own. The system chooses a desk, flags risk, and hands over to a person when it shouldn’t decide alone.</p>
  <div class="picks" role="group" aria-label="Example complaints">${samples.map((s, i) => `<button class="chip" data-i="${i}" aria-pressed="${!own && i === current}">${esc(s.title)}</button>`).join('')}<button class="chip" data-own aria-pressed="${own}">Write your own</button></div>
  <div class="desk"><div class="card">${own ? `<h2><label for="mine">Your complaint</label></h2><textarea id="mine" placeholder="Describe a problem with a bank, in English."></textarea><div class="row" style="margin-top:14px"><p class="meta">Stays in this browser tab. Please don’t enter real account details.</p><button class="btn main" id="go">Triage it</button></div>` : `<div class="row"><h2>${esc(c.id)}</h2><span class="meta">${esc(c.channel)}, received ${Engine.fmt(Engine.dates(c.days).received)}</span></div><div class="letter">${marked(c.text, Engine.triage(c.text))}</div>`}</div><div id="slip">${own ? '<div class="card"><h2>Waiting for a complaint</h2><p class="note">The routing decision will appear here.</p></div>' : slip(c)}</div></div>`;
}

function drawQueue(open) {
  const dec = saved(), rows = samples.map(c => ({ c, t: Engine.triage(c.text), d: Engine.dates(c.days), s: dec[c.id] })).sort((a, b) => !!a.s - !!b.s || a.t.priority - b.t.priority || a.d.left - b.d.left);
  const wait = rows.filter(r => !r.s), el = $('#p-queue'), o = rows.find(r => r.c.id === open);
  el.innerHTML = `<h1>Today’s queue</h1><p class="lead">Urgent cases come first, then the ones closest to the 56-day limit. Open one to confirm the desk or change it.</p>
  <div class="kpis">${[[wait.length, 'open complaints'], [wait.filter(r => r.t.person).length, 'need a person'], [wait.filter(r => r.t.priority === 1).length, 'urgent (P1)'], [wait.filter(r => r.d.left <= 14).length, 'due within 14 days']].map(k => `<div class="card kpi"><strong>${k[0]}</strong><span>${k[1]}</span></div>`).join('')}</div>
  ${o ? panel(o) : ''}
  <div class="card scroll" style="padding:6px 10px"><table class="queue"><thead><tr><th>Complaint</th><th>Priority</th><th>Desk</th><th>Decision</th><th>Time left</th></tr></thead><tbody>${rows.map(({ c, t, d, s }) => `<tr data-id="${c.id}"><td><button>${esc(c.title)}</button><small>${c.id}, ${esc(c.channel)}</small></td><td><span class="tag p${t.priority}">${PRI[t.priority]}</span></td><td>${esc(s ? s.desk : t.lead.name)}</td><td>${s ? '<span class="tag ok">Decided by you</span>' : t.person ? '<span class="tag">Needs a person</span>' : '<span class="tag ok">Routed</span>'}</td><td><div class="clock ${d.left <= 14 ? 'hot' : ''}"><span>${d.left} of 56 days</span><i><span style="width:${(56 - d.left) / 56 * 100}%"></span></i></div></td></tr>`).join('')}</tbody></table></div>
  <div class="row" style="margin-top:14px"><p class="meta">Made-up complaints. Your decisions are saved only in this browser.</p><button class="btn" id="reset">Reset decisions</button></div>`;
}
function panel({ c, t, s }) {
  const desks = [...Object.values(Engine.rules.teams), 'Fraud', 'Collections & Hardship', 'Complaints Office'];
  return `<div class="card" id="panel" style="margin-bottom:20px"><div class="row"><h2 tabindex="-1">${esc(c.title)}</h2><button class="btn" id="close">Close</button></div><p class="letter" style="font-size:.98rem">${marked(c.text, t)}</p>
  <p class="note" style="margin:14px 0">Suggested: ${esc(t.lead.name)}, ${t.lead.p > .99 ? 'over 99%' : pct(t.lead.p)} certain. ${esc(t.why.join('. '))}</p>
  <div class="decide"><label for="desk">Desk</label><select id="desk">${desks.map(x => `<option ${x === (s ? s.desk : t.lead.name) ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><button class="btn main" id="save" data-id="${c.id}">Save decision</button></div>
  ${s ? `<ul class="log">${s.log.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}</div>`;
}

function drawResults() {
  const r = results, names = Engine.model.teams.map(t => Engine.rules.teams[t]), max = Math.max(...r.confusion.flat());
  $('#p-results').innerHTML = `<h1>Right desk ${pct(r.accuracy, 1)} of the time</h1><p class="lead">Measured once, on ${r.test_size.toLocaleString()} real complaints from July 2026 that the model had never seen. It learned from earlier months only.</p>
  <div class="kpis">${[[pct(r.routed_alone_share, 1), 'routed without review'], [pct(r.routed_alone_accuracy, 1), 'of those went to the right desk'], [pct(r.sent_to_person_share, 1), 'sent to a person'], ['$0', 'running cost per complaint']].map(k => `<div class="card kpi"><strong>${k[0]}</strong><span>${k[1]}</span></div>`).join('')}</div>
  <div class="grid2">
  <div class="card"><h2>Better than simple rules</h2><p>Share sent to the right desk, same complaints.</p><div class="bars">${bar('This system', r.accuracy)}${bar('Keyword rules', r.baseline_keywords, 1)}${bar('Always the biggest desk', r.baseline_most_common, 1)}</div></div>
  <div class="card"><h2>It knows when it’s unsure</h2><p>Accuracy above and below the ${pct(r.threshold)} certainty line. Cases below it go to a person.</p><div class="bars">${bar('Sure', r.confident_accuracy)}${bar('Unsure', r.unsure_accuracy, 1)}</div></div>
  <div class="card wide"><h2>Where it gets confused</h2><p>Each row is the desk the customer’s own category points to. Payments is the weak spot: many transfer problems read like bank account problems.</p><div class="scroll"><table class="matrix"><thead><tr><th>Actual desk</th>${names.map(n => `<th style="text-align:center">Sent to ${esc(n)}</th>`).join('')}<th class="n">Correct</th></tr></thead><tbody>${r.confusion.map((row, i) => { const sum = row.reduce((a, b) => a + b); return `<tr><th>${esc(names[i])}</th>${row.map((n, j) => { const a = n / max; return `<td title="${esc(names[i])} sent to ${esc(names[j])}: ${n}" style="background:color-mix(in oklab,var(--brand) ${Math.round(4 + a * 92)}%,var(--card));color:${a > .45 ? 'var(--brand-ink)' : 'var(--ink)'}">${n.toLocaleString()}</td>`; }).join('')}<td class="n" style="text-align:right">${pct(row[i] / sum)}</td></tr>`; }).join('')}</tbody></table></div></div>
  <div class="card"><h2>Its certainty can be trusted</h2><p>When it says 75%, it should be right about 75% of the time.</p><table><thead><tr><th>Certainty</th><th class="n">Complaints</th><th class="n">It said</th><th class="n">It was</th></tr></thead><tbody>${r.calibration.map(c => { const [a, b] = c.range.split('-'); return `<tr><td>${pct(a)} to ${pct(b)}</td><td class="n">${c.n.toLocaleString()}</td><td class="n">${pct(c.said)}</td><td class="n">${pct(c.was)}</td></tr>`; }).join('')}</tbody></table></div>
  <div class="card"><h2>What these numbers don’t show</h2><p>Read this before trusting the headline.</p><ul class="plain"><li>The goal set beforehand was 85%. It reached ${pct(r.accuracy, 1)}, just short.</li><li>“Right” means matching the product the customer chose, and customers sometimes choose the wrong one.</li><li>The risk flags have not been scored yet. That needs complaints labelled by hand.</li><li>The data is American. A Canadian bank would need to test it on its own complaints.</li><li>People who file public complaints are not typical of all bank customers.</li></ul></div></div>`;
}

function drawAbout() {
  $('#p-about').innerHTML = `<h1>How it works</h1><p class="lead">A small model does the sorting. Written rules decide what a computer isn’t allowed to handle alone.</p>
  <ol class="steps"><li><div><h2>Sort by product</h2><p>A text model trained on ${results.train_size.toLocaleString()} real complaints picks one of four desks and says how certain it is.</p></div></li><li><div><h2>Look for risk</h2><p>Rules search for signs of fraud, hardship, discrimination, legal threats, vulnerable customers and personal safety. Every flag shows the customer’s exact words.</p></div></li><li><div><h2>Decide who decides</h2><p>Serious flags, unclear text, other languages, low certainty and attempts to instruct the system always go to a person. The model can’t override this.</p></div></li><li><div><h2>Start the clock</h2><p>Canadian banks have 56 days to deal with a complaint. The queue counts down from the day it arrived, and the draft reply names the date and the ombudsman.</p></div></li></ol>
  <div class="grid2"><div class="card"><h2>Why not a chatbot?</h2><p>For sorting, a small model is free to run, gives the same answer every time and can show which words mattered.</p><ul class="plain"><li>Complaint text never leaves the device</li><li>No reply can promise money, because the wording is fixed</li><li>The trade-off: it can’t summarise a complaint or understand unusual phrasing the way a large language model can</li></ul></div>
  <div class="card"><h2>Before a real bank used it</h2><p>This is a prototype. It would still need:</p><ul class="plain"><li>Testing on the bank’s own complaints</li><li>Risk rules reviewed by compliance staff</li><li>Checks that it works equally well for different customer groups</li><li>French support</li><li>Sign-in, access control and monitoring</li></ul></div></div>`;
}

const PAGES = { triage: drawTriage, queue: drawQueue, results: drawResults, about: drawAbout };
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
  else if (row) { drawQueue(row.dataset.id); $('#panel').scrollIntoView({ block: 'center' }); $('#panel h2').focus({ preventScroll: true }); }
  else if (b?.id === 'close') drawQueue();
  else if (b?.id === 'reset') { store({}); drawQueue(); }
  else if (b?.id === 'save') { const d = saved(), id = b.dataset.id, desk = $('#desk').value, t = Engine.triage(samples.find(s => s.id === id).text), old = d[id]?.log || []; d[id] = { desk, log: [...old, `${new Date().toLocaleString('en-CA')}: ${desk === t.lead.name ? 'confirmed' : 'changed to'} ${desk} (system suggested ${t.lead.name})`] }; store(d); drawQueue(id); }
});
addEventListener('hashchange', go);
Promise.all(['model.json', 'rules.json', 'samples.json', 'results.json'].map(f => fetch(f).then(r => { if (!r.ok) throw Error(f); return r.json(); })))
  .then(([m, r, s, t]) => { Engine.setup(m, r); samples = s; results = t; $('#loading').remove(); go(); })
  .catch(() => { $('#loading').textContent = 'The model could not be loaded. If you opened this file directly, use “START HERE - Windows.bat” instead.'; });
