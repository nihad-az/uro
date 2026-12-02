/* Uro themes: one palette per character, used when the player picks a main in the Theme tab.
   a = accent (buttons, gauge liquid, veins/embers), b = secondary (bezel, labels; Wesker's gold by default).
   No main (or The Mastermind as main) keeps the default Wesker look. Edit any colour here freely. */
(function (root) {
  const K = [
    ['#b5532a', '#d9c7a1'], ['#5f9e9a', '#cfd6c4'], ['#e0631c', '#c9a24a'], ['#6fa9d6', '#e8e2d6'], ['#e8782a', '#d9d9d9'],
    ['#6f9a3a', '#b9a46a'], ['#2f9dff', '#bfe6ff'], ['#c2452d', '#e3b77a'], ['#a0522d', '#d8b26a'], ['#c7262b', '#5f9a4a'],
    ['#b3122a', '#e0d2c0'], ['#e94b8a', '#f2c84b'], ['#a94dd0', '#f08fb5'], ['#e0b331', '#5b8fb9'], ['#94b82a', '#d9b26a'],
    ['#9aa0ad', '#f2f2f2'], ['#d23c4f', '#5d8fd6'], ['#d11f1f', '#e9a23b'], ['#b8862f', '#d9c49a'], ['#9a3220', '#c49a6c'],
    ['#2fb3a0', '#d9b24a'], ['#6f8f3a', '#c9a0b8'], ['#ff3fa4', '#7de1ff'], ['#c1272d', '#e8e8e8'], ['#d4a640', '#a32424'],
    ['#8550d6', '#d6b04a'], ['#3fa39f', '#9fd4c6'], ['#5a6a8a', '#b9a46a'], null, ['#a8b0bd', '#c9a24a'],
    ['#2fc6d6', '#e0e0e0'], ['#35c48f', '#9ad7ff'], ['#6fc23a', '#9fb89a'], ['#3a6fd0', '#e0602a'], ['#a3b347', '#e0e0c0'],
    ['#8a4fff', '#d4af37'], ['#a3122a', '#d4af37'], ['#c0702f', '#4e8fbf'], ['#d0102c', '#e8e8e8'], ['#8a9a3a', '#d9a441'],
    ['#c8243c', '#f0c060'], ['#b0283a', '#5aa0e0'], ['#4a8a4a', '#d9d2b0'], ['#c9a24a', '#9aa0ad'], ['#c8c8c8', '#d0102c']
  ];
  const S = [
    ['#3f72c0', '#d8c48a'], ['#e0722a', '#e8d2a8'], ['#5f9a3a', '#d8c48a'], ['#8a6a3a', '#9fbf7a'], ['#e85aa0', '#5ad1e8'],
    ['#4a7fc1', '#e8a03a'], ['#d4a640', '#c2452d'], ['#6b7a4a', '#c9a24a'], ['#ff5ab4', '#5ad1ff'], ['#c43a2a', '#d9c7a1'],
    ['#6a7fbf', '#e0b36a'], ['#8a7a5a', '#c9a24a'], ['#e8b23a', '#e86a6a'], ['#3f948e', '#d8c48a'], ['#a5582e', '#e0a05a'],
    ['#c2307a', '#e8c06a'], ['#3f5fa8', '#c43a2a'], ['#b52a4a', '#e8d0a0'], ['#3a6ab5', '#e0b04a'], ['#e83a3a', '#f0f0f0'],
    ['#e8803a', '#4ab0a0'], ['#4a8ad8', '#e8e0d0'], ['#3a8a6a', '#d8c48a'], ['#8a4ab5', '#d4af37'], ['#ff4fa0', '#a27aff'],
    ['#2f6fd0', '#e8e8e8'], ['#4a6fa0', '#c9a24a'], ['#8a5ad0', '#e8c06a'], ['#3a7ab5', '#c9c9c9'], ['#3aaed0', '#e0d0a0'],
    ['#6a4ad0', '#e85a8a'], ['#c4102a', '#e8e8e8'], ['#3a9a5a', '#e8e8e8'], ['#a0522d', '#d4af37'], ['#e86a2a', '#2ab0a0'],
    ['#2a9ad0', '#e8b03a'], ['#4a8ab5', '#9ad7ff'], ['#d4a640', '#c43a2a'], ['#6a8a4a', '#d8c48a'], ['#e0c43a', '#4a6fa0'],
    ['#8a3ac0', '#c4102a'], ['#c43a8a', '#d4af37'], ['#3a8a8a', '#c08a4a'], ['#8a1c2a', '#c9a24a'], ['#b5532a', '#d0d0d0'],
    ['#c0704a', '#6a8aa0'], ['#8a7a4a', '#c9a24a'], ['#6a4a8a', '#d0d0d0'], ['#e85a3a', '#4ad0b0'], ['#3a8ad0', '#e8c03a'],
    ['#e0607a', '#5a8ad8'], ['#3a6ad0', '#e85a8a'], ['#3a8a5a', '#c0a070'], ['#7ab0e8', '#b080e8'], ['#c45a3a', '#e8c06a']
  ];
  const WESKER = { id: null, wesker: true, a: '#d71a2e', b: '#c9a24a' };

  const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const toHex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (h, w, t) => { const a = hex(h), b = hex(w); return toHex(a.map((v, i) => v + (b[i] - v) * t)); };
  const lum = h => { const [r, g, b] = hex(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };

  /* Full palette for a character id (or the Wesker default). */
  function theme(id) {
    const m = /^([ks])(\d+)$/.exec(String(id || '')); const row = m ? (m[1] === 'k' ? K : S)[+m[2]] : null;
    return build(row ? { id, wesker: false, role: m[1], a: row[0], b: row[1] } : { ...WESKER, role: m ? m[1] : null });
  }
  function build(base) {
    const a = base.a, b = base.b;
    return { ...base,
      a2: mix(a, '#ffffff', .22), aDeep: mix(a, '#000000', .45), aDark: mix(a, '#000000', .7),
      b2: mix(b, '#ffffff', .3), on: lum(a) > .42 ? '#111214' : '#ffffff', rgb: hex(a).join(','),
      // liquid gradient stops for the streak ring
      liq: [mix(a, '#000000', .45), mix(a, '#000000', .08), mix(a, '#ffffff', .25), mix(a, '#000000', .08), mix(a, '#000000', .45)] };
  }
  /* The theme in force: a custom theme if one is on, else the player's main; Wesker when neither (or the easter egg).
     Every palette says which background (bg: 'k' veins, 's' fog and embers), font ('tw' typewriter, 'dbd' DBD site)
     and cursor ('w' Wesker, 'k' blade, 's' rounded) goes with it. */
  function active(settings, opts) {
    if (opts && opts.wesker) return { ...theme(null), bg: 'k', font: 'tw', cursor: 'w' };
    const c = settings && settings.custom;
    if (c && c.on) return { ...build({ id: 'custom', wesker: false, custom: true, role: c.bg, a: c.a, b: c.b }), bg: c.bg, font: c.font, cursor: c.cursor };
    const m = settings && settings.main;
    if (!m || !m.id) return { ...theme(null), bg: 'k', font: 'tw', cursor: 'w' };
    const t = theme(m.id);
    return t.wesker ? { ...t, bg: 'k', font: 'tw', cursor: 'w' } : { ...t, bg: t.role, font: 'dbd', cursor: t.role };
  }

  const T = { theme, build, active, mix, lum, K, S };
  if (typeof module === 'object' && module.exports) module.exports = T; else root.UroThemes = T;
})(typeof self !== 'undefined' ? self : this);
