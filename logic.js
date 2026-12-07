// Deterministic money logic. All amounts are integers in paise/cents.
const L = (() => {
const toMinor = s => /^\d{1,9}(\.\d{1,2})?$/.test(String(s).trim()) ? Math.round(Number(s) * 100) : NaN;
const eligible = (m, at) => (!m.from || at >= m.from) && (!m.left || at <= m.left);
function split(total, ids, seed = '') {
  const s = [...ids].sort(), n = s.length, base = Math.floor(total / n), out = {};
  const off = [...seed].reduce((a, c) => a + c.charCodeAt(0), 0) % n; // rotates who gets the spare paisa
  s.forEach((id, i) => out[id] = base + ((i - off + n) % n < total % n ? 1 : 0));
  return out;
}
// Eligibility is re-checked on every read, so later join/exit edits apply to old entries.
function shares(e, members) {
  const all = e.type === 'exact' ? Object.keys(e.exact) : e.ids;
  let ok = all.filter(id => (e.force || []).includes(id) || members.some(m => m.id === id && eligible(m, e.at)));
  if (!ok.length) ok = all;
  if (e.type !== 'exact') return split(e.amount, ok, e.id);
  const spare = e.amount - ok.reduce((a, id) => a + e.exact[id], 0);
  const extra = split(spare, ok, e.id);
  return Object.fromEntries(ok.map(id => [id, e.exact[id] + extra[id]]));
}
function summary(t) {
  const paid = {}, used = {}, net = {}, cat = {}, day = {}; let total = 0;
  t.members.forEach(m => paid[m.id] = used[m.id] = net[m.id] = 0);
  for (const e of t.expenses) {
    total += e.amount; paid[e.payer] += e.amount;
    cat[e.cat] = (cat[e.cat] || 0) + e.amount;
    day[e.at.slice(0, 10)] = (day[e.at.slice(0, 10)] || 0) + e.amount;
    for (const [id, v] of Object.entries(shares(e, t.members))) used[id] += v;
  }
  for (const id in net) net[id] = paid[id] - used[id];
  for (const p of t.payments) { net[p.from] += p.amount; net[p.to] -= p.amount; }
  return { total, paid, used, net, cat, day };
}
// Fewest transfers: split balances into as many zero-sum groups as possible (exact up to 16 people).
function settle(net) {
  const p = Object.entries(net).filter(x => x[1]), n = p.length, out = [];
  const greedy = g => {
    const q = g.map(x => [...x]);
    for (;;) {
      q.sort((a, b) => a[1] - b[1]);
      const d = q[0], c = q[q.length - 1];
      if (!d || d[1] >= 0 || c[1] <= 0) return;
      const v = Math.min(-d[1], c[1]);
      out.push({ from: d[0], to: c[0], amount: v }); d[1] += v; c[1] -= v;
    }
  };
  if (n > 16) { greedy(p); return out; }
  const sum = [0], dp = [0];
  for (let m = 1; m < 1 << n; m++) {
    const low = 31 - Math.clz32(m & -m);
    sum[m] = sum[m & (m - 1)] + p[low][1]; dp[m] = 0;
    for (let i = 0; i < n; i++) if (m >> i & 1) dp[m] = Math.max(dp[m], dp[m ^ 1 << i]);
    if (!sum[m]) dp[m]++;
  }
  let m = (1 << n) - 1, g = [];
  while (m) {
    const z = sum[m] ? 0 : 1;
    const i = p.findIndex((_, i) => m >> i & 1 && dp[m ^ 1 << i] + z === dp[m]);
    g.push(p[i]); m ^= 1 << i;
    if (!sum[m]) { greedy(g); g = []; }
  }
  return out;
}
return { toMinor, eligible, split, shares, summary, settle };
})();
if (typeof module !== 'undefined') module.exports = L;
