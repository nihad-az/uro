/* Random build generator, shared by the app and its main process. data = the shaped game data from dbd.js. */
(function (root) {
  const R = (typeof module === 'object' && module.exports) ? require('./roster.js') : root.UroRoster;
  function pick(list, n, rnd, keep) {
    const pool = list.filter(x => !(keep || []).some(k => k && k.id === x.id)), out = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    return out;
  }
  /* role 'k' | 's'. locks keeps chosen slots in place: { char?, perks?: [p|null x4], item?, addons?: [a|null x2] }.
     Killer builds pick a killer (unless chosen) and add-ons for that killer's power.
     Survivor builds have no character: which survivor you play doesn't matter. */
  function randomBuild(data, role, locks, rnd) {
    rnd = rnd || Math.random; locks = locks || {};
    const perks = Object.values(data.perks).filter(p => p.r === role);
    const kept = [0, 1, 2, 3].map(i => (locks.perks || [])[i] || null);
    const fresh = pick(perks, 4 - kept.filter(Boolean).length, rnd, kept);
    const outPerks = kept.map(p => p || fresh.shift() || null);
    const fill = (pool, keptA) => { const k2 = [0, 1].map(i => keptA[i] || null), more = pick(pool, 2 - k2.filter(Boolean).length, rnd, k2); return k2.map(a => a || more.shift() || null); };
    if (role === 'k') {
      const killers = Object.keys(data.powers);
      const char = locks.char && data.powers[locks.char] ? locks.char : killers[Math.floor(rnd() * killers.length)];
      const pw = data.powers[char];
      const keptA = (locks.addons || []).map(a => a && pw.addons.some(x => x.id === a.id) ? a : null);
      return { role, char, item: { id: pw.id, n: pw.n, d: pw.d, img: pw.img, power: true }, addons: fill(pw.addons, keptA), perks: outPerks };
    }
    const item = locks.item || data.items[Math.floor(rnd() * data.items.length)];
    const keptA = (locks.addons || []).map(a => a && a.t === item.t ? a : null);
    return { role, char: null, item, addons: fill(data.addons.filter(a => a.t === item.t), keptA), perks: outPerks };
  }
  const B = { randomBuild, pick };
  if (typeof module === 'object' && module.exports) module.exports = B; else root.UroBuilds = B;
})(typeof self !== 'undefined' ? self : this);
