// Deterministic money logic. All amounts are integers in paise/cents.
const Money = (() => {
  // Parse "12.50" into 1250. Integers avoid floating-point money errors.
  const toMinor = (s) =>
    /^\d{1,9}(\.\d{1,2})?$/.test(String(s).trim()) ? Math.round(Number(s) * 100) : NaN;
  // Late joiners and early leavers: "from" and "left" bound what a person is charged for.
  // Empty "from" means from the start; empty "left" means still on the trip.
  const eligible = (m, at) => (!m.from || at >= m.from) && (!m.left || at <= m.left);
  // Equal split and rounding: everyone gets the rounded-down share, then the leftover
  // paise go one each, so the shares always add up to the total.
  function split(total, ids, seed = '') {
    const s = [...ids].sort(),
      n = s.length,
      base = Math.floor(total / n),
      out = {};
    const off = [...seed].reduce((a, c) => a + c.charCodeAt(0), 0) % n; // rotates who gets the spare paisa
    s.forEach((id, i) => (out[id] = base + ((i - off + n) % n < total % n ? 1 : 0)));
    return out;
  }
  // Eligibility is re-checked on every read, so later join/exit edits apply to old entries.
  // Who owes what for one expense. "force" lists people an admin included outside their dates.
  // Exact (custom) splits: an excluded person's amount is divided among the others.
  // If nobody is eligible, the original selection is kept.
  function shares(e, members) {
    const all = e.type === 'exact' ? Object.keys(e.exact) : e.ids;
    let ok = all.filter(
      (id) => (e.force || []).includes(id) || members.some((m) => m.id === id && eligible(m, e.at)),
    );
    if (!ok.length) ok = all;
    if (e.type !== 'exact') return split(e.amount, ok, e.id);
    const spare = e.amount - ok.reduce((a, id) => a + e.exact[id], 0);
    const extra = split(spare, ok, e.id);
    return Object.fromEntries(ok.map((id) => [id, e.exact[id] + extra[id]]));
  }
  // Balance = paid - consumed, adjusted by recorded settlement payments.
  // Positive: is owed money. Negative: owes money.
  function summary(t) {
    const paid = {},
      used = {},
      net = {},
      cat = {},
      day = {};
    let total = 0;
    t.members.forEach((m) => (paid[m.id] = used[m.id] = net[m.id] = 0));
    for (const e of t.expenses) {
      total += e.amount;
      paid[e.payer] += e.amount;
      cat[e.cat] = (cat[e.cat] || 0) + e.amount;
      day[e.at.slice(0, 10)] = (day[e.at.slice(0, 10)] || 0) + e.amount;
      for (const [id, v] of Object.entries(shares(e, t.members))) used[id] += v;
    }
    for (const id in net) net[id] = paid[id] - used[id];
    for (const p of t.payments) {
      net[p.from] += p.amount;
      net[p.to] -= p.amount;
    }
    return { total, paid, used, net, cat, day };
  }
  // Fewest transfers: split balances into as many zero-sum groups as possible (exact up to 16 people).
  // Minimum transactions: a group of k people whose balances total zero needs k - 1 payments,
  // so we find the most zero-sum groups (bitmask search, up to 16 people).
  function settle(net) {
    const balances = Object.entries(net).filter((x) => x[1]),
      count = balances.length,
      transfers = [];
    // Within a group, the largest debtor pays the largest creditor until all are zero.
    const greedy = (group) => {
      const queue = group.map((x) => [...x]);
      for (;;) {
        queue.sort((a, b) => a[1] - b[1]);
        const debtor = queue[0],
          creditor = queue[queue.length - 1];
        if (!debtor || debtor[1] >= 0 || creditor[1] <= 0) return;
        const transfer = Math.min(-debtor[1], creditor[1]);
        transfers.push({ from: debtor[0], to: creditor[0], amount: transfer });
        debtor[1] += transfer;
        creditor[1] -= transfer;
      }
    };
    // The exact search grows exponentially; larger groups use greedy only (may not be minimal).
    if (count > 16) {
      greedy(balances);
      return transfers;
    }
    const subsetSum = [0],
      maxGroups = [0];
    for (let mask = 1; mask < 1 << count; mask++) {
      const low = 31 - Math.clz32(mask & -mask);
      subsetSum[mask] = subsetSum[mask & (mask - 1)] + balances[low][1];
      maxGroups[mask] = 0;
      for (let i = 0; i < count; i++)
        if ((mask >> i) & 1)
          maxGroups[mask] = Math.max(maxGroups[mask], maxGroups[mask ^ (1 << i)]);
      if (!subsetSum[mask]) maxGroups[mask]++;
    }
    // Walk back through the search to recover each zero-sum group.
    let mask = (1 << count) - 1,
      group = [];
    while (mask) {
      const closesGroup = subsetSum[mask] ? 0 : 1;
      const i = balances.findIndex(
        (_, i) => (mask >> i) & 1 && maxGroups[mask ^ (1 << i)] + closesGroup === maxGroups[mask],
      );
      group.push(balances[i]);
      mask ^= 1 << i;
      if (!subsetSum[mask]) {
        greedy(group);
        group = [];
      }
    }
    return transfers;
  }
  return { toMinor, eligible, split, shares, summary, settle };
})();
if (typeof module !== 'undefined') module.exports = Money;
