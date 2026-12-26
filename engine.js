/* Triage engine. Runs entirely in the browser: no server, no paid AI, nothing is sent anywhere.
   Text handling must match scripts/common.py (checked by tests/parity.html). */
const Engine = (() => {
  let M, R, index, risks, injection, low, fr; const seen = new Map();
  const DULL = new Set('the and that this with for was were are have has had not but you your our they them their its from will would when what which who then than there been being all any can did does about into out just also because of to in on at is it my me we an as by or if so be no do'.split(' '));
  const clean = t => t.toLowerCase().replace(/[\u2018\u2019]/g, "'");
  const words = t => clean(t).replace(/x{2,}/g, ' ').match(/[a-z]+(?:'[a-z]+)?/g) || [];
  const re = p => new RegExp(p);

  function setup(model, rules) {
    M = model; R = rules; index = new Map(M.vocab.map((w, i) => [w, i]));
    risks = R.risks.map(r => ({ ...r, res: r.patterns.map(re) }));
    injection = R.injection.map(re); low = R.low.map(re); seen.clear();
    fr = { words: new Set(R.french.words), teams: Object.entries(R.french.teams).map(([id, x]) => [id, new RegExp(x, 'g')]), risks: Object.fromEntries(Object.entries(R.french.risks).map(([id, x]) => [id, x.map(re)])) };
  }

  function first(text, res) {
    let best = null;
    for (const r of res) { const m = r.exec(text); if (m && (!best || m.index < best.start)) best = { start: m.index, end: m.index + m[0].length }; }
    return best;
  }

  function classify(text) {
    const w = words(text), counts = new Map();
    const add = k => { const i = index.get(k); if (i !== undefined) counts.set(i, (counts.get(i) || 0) + 1); };
    w.forEach((x, i) => { add(x); if (i) add(w[i - 1] + ' ' + x); });
    let norm = 0; const v = [];
    for (const [i, n] of counts) { const x = (1 + Math.log(n)) * M.idf[i]; v.push([i, x]); norm += x * x; }
    norm = Math.sqrt(norm) || 1;
    const z = M.teams.map((_, t) => M.bias[t] + v.reduce((s, [i, x]) => s + x / norm * M.weights[t][i] / 100, 0));
    const top = Math.max(...z), e = z.map(x => Math.exp(x - top)), sum = e.reduce((a, b) => a + b);
    const probs = M.teams.map((id, t) => ({ id, name: R.teams[id], p: e[t] / sum })).sort((a, b) => b.p - a.p);
    const t = M.teams.indexOf(probs[0].id);
    const reasons = v.map(([i, x]) => ({ word: M.vocab[i], push: x / norm * (M.weights[t][i] - M.weights.reduce((s, q) => s + q[i], 0) / M.teams.length) / 100 }))
      .filter(r => r.push > 0 && r.word.split(' ').some(x => x.length > 2 && !DULL.has(x))).sort((a, b) => b.push - a.push).slice(0, 6);
    const known = w.length ? w.filter(x => index.has(x)).length / w.length : 0;
    return { probs, reasons, known, count: text.split(/\s+/).filter(Boolean).length };
  }

  const isFrench = c => { const w = c.match(/[a-zà-ÿœ]+(?:'[a-zà-ÿœ]+)?/g) || []; return w.length > 3 && w.filter(x => fr.words.has(x)).length / w.length >= .25; };

  /* The model only learned English. French gets a desk from key words and always goes to a person. */
  function frenchDesk(c) {
    const [id, n] = fr.teams.map(([id, x]) => [id, (c.match(x) || []).length]).sort((a, b) => b[1] - a[1])[0];
    return n ? { id, name: R.teams[id], p: null } : { id: null, name: 'Not clear', p: null };
  }

  function triage(text) {
    if (!seen.has(text)) { if (seen.size > 2000) seen.clear(); seen.set(text, decide(text)); }
    return seen.get(text);
  }

  function decide(text) {
    const c = clean(text), french = isFrench(c), k = classify(text), lead = french ? frenchDesk(c) : k.probs[0];
    const flags = risks.map(r => { const m = first(c, french ? [...r.res, ...(fr.risks[r.id] || [])] : r.res); return m && { id: r.id, name: r.name, priority: r.priority, human: r.human, specialist: r.specialist, ...m, quote: text.slice(m.start, m.end) }; }).filter(Boolean);
    const trick = first(c, injection);
    const why = [];
    flags.filter(f => f.human).forEach(f => why.push(`${f.name} flag: always reviewed by a person`));
    if (trick) why.push('Contains text that tries to give the system instructions');
    if (french) why.push('Written in French: needs a French-speaking person');
    else if (k.count < R.min_words) why.push(`Too short to sort reliably (${k.count} words)`);
    else if (k.known < .25) why.push('May not be in English, or uses words the model does not know');
    else if (lead.p < M.threshold) why.push(`Certainty is ${Math.round(lead.p * 100)}%, below the ${Math.round(M.threshold * 100)}% needed`);
    let priority = flags.length ? Math.min(...flags.map(f => f.priority)) : 3;
    if (!flags.length && !/\$/.test(text) && low.some(r => r.test(c))) priority = 4;
    return { ...k, french, lead, flags, trick, priority, person: why.length > 0, why, specialists: [...new Set(flags.map(f => f.specialist).filter(Boolean))] };
  }

  const fmt = (d, lang = 'en-CA') => d.toLocaleDateString(lang, { year: 'numeric', month: 'long', day: 'numeric' });
  function dates(days) { const a = new Date(); a.setHours(12, 0, 0, 0); a.setDate(a.getDate() - days); const b = new Date(a); b.setDate(b.getDate() + R.deadline_days); return { received: a, due: b, left: R.deadline_days - days }; }

  /* Fixed wording. It never promises money, admits fault or closes a complaint. */
  function reply(t, d, ref) {
    if (t.flags.some(f => f.id === 'safety')) return null;
    if (t.french) return replyFr(t, d, ref);
    const topic = { cards: 'your card', accounts: 'your account', payments: 'a payment or transfer', lending: 'your loan or mortgage' }[t.lead.id], has = id => t.flags.some(f => f.id === id), p = [];
    p.push('Hello,', `Thank you for contacting us. We received your complaint on ${fmt(d.received)}. Your reference number is ${ref}.`);
    p.push(t.person ? 'A member of our team will read it in full and contact you.' : `We understand it is about ${topic}, and we have sent it to our ${t.lead.name} team.`);
    if (has('fraud')) p.push('Because you mentioned a transaction you may not have approved, our Fraud team will also look at it. Please do not share passwords or one-time codes with anyone, including someone who says they work for the bank.');
    if (has('home') || has('hardship')) p.push('If you are having difficulty making payments, please tell us. We would like to go through the options with you.');
    if (has('access')) p.push('We know that being unable to reach your money is urgent, and we have marked your complaint that way.');
    p.push(`We will send you a written response by ${fmt(d.due)}. If you are not satisfied with it, or have not heard from us by then, you can contact the Ombudsman for Banking Services and Investments (OBSI).`, 'Harbour Maple Bank');
    return p.join('\n\n');
  }
  function replyFr(t, d, ref) {
    const has = id => t.flags.some(f => f.id === id), on = x => fmt(x, 'fr-CA'), p = ['Bonjour,', `Merci de nous avoir écrit. Nous avons reçu votre plainte le ${on(d.received)}. Votre numéro de référence est le ${ref}.`, 'Un membre de notre équipe la lira en entier et communiquera avec vous.'];
    if (has('fraud')) p.push('Comme vous mentionnez une opération que vous n’avez peut-être pas autorisée, notre équipe de lutte contre la fraude l’examinera aussi. Ne communiquez jamais vos mots de passe ni vos codes à usage unique, même à une personne qui dit travailler pour la banque.');
    if (has('home') || has('hardship')) p.push('Si vous avez de la difficulté à faire vos paiements, dites-le-nous. Nous aimerions examiner les options avec vous.');
    if (has('access')) p.push('Nous savons qu’il est urgent de pouvoir accéder à votre argent, et votre plainte a été classée en conséquence.');
    p.push(`Nous vous enverrons une réponse écrite au plus tard le ${on(d.due)}. Si elle ne vous satisfait pas, ou si vous n’avez pas eu de nouvelles d’ici là, vous pouvez vous adresser à l’Ombudsman des services bancaires et d’investissement (OSBI).`, 'Harbour Maple Bank');
    return p.join('\n\n');
  }
  return { setup, classify, triage, dates, fmt, reply, get rules() { return R; }, get model() { return M; } };
})();
