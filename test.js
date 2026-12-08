const assert = require('assert'),
  Money = require('./logic.js');
const m = (id, from = '', left = '') => ({ id, from, left });
const e = { id: 'x', amount: 10000, type: 'equal', ids: ['a', 'b', 'c'], at: '2026-01-02T10:00' };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
assert.equal(sum(Money.shares(e, [m('a'), m('b'), m('c')])), 10000);
assert(!('c' in Money.shares(e, [m('a'), m('b'), m('c', '2026-01-03T00:00')])));
assert(!('c' in Money.shares(e, [m('a'), m('b'), m('c', '', '2026-01-01T00:00')])));
assert('c' in Money.shares({ ...e, force: ['c'] }, [m('a'), m('b'), m('c', '2026-01-03T00:00')]));
assert.equal(
  sum(
    Money.shares({ ...e, type: 'exact', exact: { a: 5000, b: 2000, c: 3000 } }, [
      m('a'),
      m('b'),
      m('c', '2026-01-03T00:00'),
    ]),
  ),
  10000,
);
assert.equal(Money.settle({ a: 0, b: 0, c: 0 }).length, 0);
assert.equal(Money.settle({ a: 500, b: -500, c: 300, d: 200, e: -500 }).length, 3);
assert(isNaN(Money.toMinor('-5')) && isNaN(Money.toMinor('1.234')));
console.log('All tests passed');
