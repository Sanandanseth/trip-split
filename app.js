// ---------- Helpers and shared state ----------
const $ = (s) => document.querySelector(s),
  app = $('#app'),
  dlg = $('#dlg');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const uid = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(10)),
    (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31],
  ).join('');
const now = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const MODES = ['Car/Cab', 'Bus', 'Train', 'Flight', 'Bike', 'Walking'],
  CATS = ['Stay', 'Food', 'Transport', 'Activities', 'Shopping', 'Other'];
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'];
const CHART_COLOURS = ['#35607a', '#7a9a8a', '#b59a6a', '#8d7f9e', '#a9756c', '#8a9099'];
let query = '',
  catf = 'All',
  trip,
  code,
  version,
  myId,
  tab = 'route',
  channel;
// ---------- Storage: Supabase, or localStorage when no keys are set ----------
// The table has no direct access; every call goes through a function in schema.sql.
// Only the public anon key is used here.
const cfg = window.CONFIG || {};
const sb = cfg.url && window.supabase ? supabase.createClient(cfg.url, cfg.key) : null;
const rpc = async (f, a) => {
  const r = await sb.rpc(f, a);
  if (r.error) throw Error('Could not reach the server. Check your connection and retry.');
  return r.data;
};
const db = sb
  ? {
      get: (c) => rpc('get_trip', { p_code: c }),
      create: (c, d) => rpc('create_trip', { p_code: c, p_data: d }),
      save: (c, v, d) => rpc('save_trip', { p_code: c, p_version: v, p_data: d }),
    }
  : {
      get: async (c) => JSON.parse(localStorage['trip:' + c] || 'null'),
      create: async (c, d) => (localStorage['trip:' + c] = JSON.stringify({ data: d, version: 1 })),
      save: async (c, v, d) => {
        const r = await db.get(c);
        if (r.version !== v) return false;
        localStorage['trip:' + c] = JSON.stringify({ data: d, version: v + 1 });
        return true;
      },
    };
const toast = (m) => {
  const t = $('#toast');
  t.textContent = m;
  t.hidden = false;
  clearTimeout(t.h);
  t.h = setTimeout(() => (t.hidden = true), 4000);
};
const isAdmin = (data) => data.members.find((m) => m.id === myId).admin;
const self = () => trip.members.find((m) => m.id === myId),
  admin = () => self()?.admin;
const memberName = (id) => esc(trip.members.find((m) => m.id === id)?.name);
const money = (v) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: trip.currency }).format(v / 100);
const opts = (a, sel) =>
  a
    .map(
      (x) =>
        `<option value="${x}" ${x === sel ? 'selected' : ''}>${x === 'Bike' ? 'Bike/Two-wheeler' : x}</option>`,
    )
    .join('');

// Optimistic concurrency: re-apply the change on fresh data if someone else saved first.
// ---------- Saving changes ----------
async function saveChange(fn) {
  for (let i = 0; i < 6; i++) {
    const r = await db.get(code);
    trip = r.data;
    version = r.version;
    const d = structuredClone(trip);
    fn(d);
    if (await db.save(code, version, d)) {
      trip = d;
      version++;
      channel?.send({ type: 'broadcast', event: 'saved' });
      render();
      return;
    }
  }
  throw Error('Others are saving right now. Please try again.');
}
const run = async (fn) => {
  try {
    await fn();
  } catch (e) {
    toast(e.message);
    render();
  }
};
const assertTripOpen = (d) => {
  if (d.closed) throw Error('This trip is closed. An admin can reopen it.');
};
const assertStillOnTrip = (d) => {
  const m = d.members.find((m) => m.id === myId);
  if (m.left && m.left < now()) throw Error('You have left this trip, so it is view only.');
};
const editTrip = (fn) =>
  run(() =>
    saveChange((d) => {
      assertTripOpen(d);
      assertStillOnTrip(d);
      fn(d);
    }),
  );
const find = (a, id) => {
  const x = a.find((x) => x.id === id);
  if (!x) throw Error('Someone else deleted this item.');
  return x;
};

// ---------- Forms and screens ----------
function form(title, body, submit) {
  dlg.innerHTML = `<form><h2>${title}</h2>${body}<p class="err"></p><div class="row end"><button type="button" data-a="cancel">Cancel</button><button class="primary">Save</button></div></form>`;
  const f = dlg.firstChild;
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const b = f.querySelector('.primary');
    b.disabled = true;
    try {
      await submit(new FormData(f), f);
      dlg.close();
    } catch (e) {
      f.querySelector('.err').textContent = e.message;
    }
    b.disabled = false;
  };
  dlg.showModal();
}
const PH = {
  n: 'Rajasthan Adventure',
  me: 'Aman',
  o: 'Delhi',
  d: 'Udaipur',
  title: 'Dinner in Jaipur',
  amount: '2400',
  name: 'Pushkar',
  stay: '2 nights',
  notes: 'Check-in at 12',
  c: '8-character code',
};
const field = (label, n, v = '', type = 'text', extra = 'required') =>
  `<label>${label}${extra.startsWith('required') ? ' *' : ''}<input placeholder="${PH[n] || ''}" name="${n}" type="${type}" value="${esc(v)}" maxlength="80" ${extra}></label>`;

function home() {
  app.innerHTML =
    homeHTML() + (sb ? '' : '<p class="note">Local mode: data stays in this browser.</p>');
}
const enter = (c, id) => {
  localStorage['me:' + c] = id;
  location.hash = c;
};
async function start(t, who) {
  const c = uid().slice(0, 8);
  await db.create(c, t);
  enter(c, who);
}
const newTrip = () =>
  form(
    'Create a trip',
    '<small>* Required. You will be the Trip Admin.</small>' +
      field('Trip name', 'n') +
      field('Your name', 'me') +
      field('Origin', 'o') +
      field('Destination', 'd') +
      field('Start date', 's', now().slice(0, 10), 'date') +
      field('End date', 'e', now().slice(0, 10), 'date') +
      `<label>Currency<select name="c">${opts(CURRENCIES)}</select></label>`,
    async (f) => {
      const v = Object.fromEntries(f);
      if (v.e < v.s) throw Error('End date is before the start date.');
      const id = uid();
      await start(
        {
          name: v.n,
          start: v.s,
          end: v.e,
          currency: v.c,
          closed: false,
          members: [{ id, name: v.me, admin: true, at: now(), from: '', left: '' }],
          stops: [v.o, v.d].map((n) => ({ id: uid(), name: n, mode: 'Car/Cab' })),
          expenses: [],
          payments: [],
        },
        id,
      );
    },
  );
// ---------- Demo trip ----------
function demoData() {
  const m = (id, n, from = '') => ({
    id,
    name: n,
    admin: id === 'a',
    at: from || '2026-10-25T09:00',
    from,
    left: '',
  });
  const x = (id, title, amount, cat, day, payer, ids) => ({
    id,
    title,
    amount,
    cat,
    at: `2026-11-0${day}T20:00`,
    payer,
    ids: [...ids],
    type: 'equal',
    force: [],
  });
  return {
    demo: true,
    name: 'Rajasthan Adventure',
    start: '2026-11-01',
    end: '2026-11-06',
    currency: 'INR',
    closed: false,
    members: [m('a', 'Aman'), m('r', 'Riya'), m('k', 'Karan'), m('n', 'Neha', '2026-11-04T09:00')],
    stops: [
      ['Delhi'],
      ['Jaipur', 'Train'],
      ['Ajmer', 'Car/Cab'],
      ['Pushkar', 'Bus'],
      ['Udaipur', 'Car/Cab'],
    ].map(([n, mode = 'Car/Cab'], i) => ({ id: 's' + i, name: n, mode })),
    expenses: [
      x('e1', 'Jaipur hotel booking', 900000, 'Stay', 1, 'a', 'ark'),
      x('e2', 'Dinner', 240000, 'Food', 2, 'r', 'ark'),
      x('e3', 'Local transport', 120000, 'Transport', 4, 'k', 'arkn'),
      x('e4', 'Lunch', 160000, 'Food', 4, 'n', 'arkn'),
      x('e5', 'Boat ride', 200000, 'Activities', 5, 'a', 'akn'),
    ],
    payments: [],
  };
}
// One private demo copy per browser, reused on later visits.
const demo = () =>
  run(async () => {
    const old = localStorage.demo;
    if (old && (await db.get(old))?.data.demo) return enter(old, 'a');
    const c = uid().slice(0, 8);
    await db.create(c, demoData());
    localStorage.demo = c;
    enter(c, 'a');
  });
function joinScreen() {
  const others = trip.members.filter((m) => !m.admin);
  app.innerHTML = `<header><h1>${esc(trip.name)}</h1><p>${trip.start} to ${trip.end}</p></header><section><button class="primary" data-a="joinme">Join this trip</button>
  ${others.length ? '<h3>Already a member on another device?</h3>' + others.map((m) => `<button data-a="iam" data-id="${m.id}">I am ${esc(m.name)}</button> `).join('') : ''}</section>`;
}

// ---------- Dashboard views ----------
function settlementHTML(s) {
  const plan = Money.settle(s.net);
  return (
    (plan
      .map(
        (p) =>
          `<div class="item"><span>${memberName(p.from)} pays ${memberName(p.to)} <b>${money(p.amount)}</b></span><button data-a="paid" data-v="${p.from},${p.to},${p.amount}">Mark paid</button></div>`,
      )
      .join('') || '<p class="note">Nobody owes anything.</p>') +
    trip.payments
      .map(
        (p) =>
          `<div class="item"><small>${memberName(p.from)} paid ${memberName(p.to)} ${money(p.amount)}</small><button data-a="unpay" data-id="${p.id}">Undo</button></div>`,
      )
      .join('')
  );
}
const views = {
  route: () =>
    `<ol class="route">${trip.stops
      .map(
        (
          s,
          i,
        ) => `${i ? `<li class="leg"><select data-mode="${s.id}" aria-label="Travel mode">${opts(MODES, s.mode)}</select> <a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(trip.stops[i - 1].name)}&destination=${encodeURIComponent(s.name)}">Map</a> <button data-a="stop" data-i="${i}">Add stop here</button></li>` : ''}
    <li class="stop"><b>${esc(s.name)}</b><small>${[s.arr && 'Arrive ' + s.arr.replace('T', ' '), s.dep && 'Leave ' + s.dep.replace('T', ' '), s.stay && 'Stay ' + s.stay, s.notes].filter(Boolean).map(esc).join('<br>')}</small>
    <span><button data-a="up" data-id="${s.id}" aria-label="Move up">↑</button><button data-a="down" data-id="${s.id}" aria-label="Move down">↓</button><button data-a="stop" data-id="${s.id}">Edit</button><button data-a="delstop" data-id="${s.id}">Remove</button></span></li>`,
      )
      .join(
        '',
      )}</ol><button data-a="stop">Add stop at end</button> <a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/${trip.stops.map((s) => encodeURIComponent(s.name)).join('/')}">View whole route on map</a>`,
  expenses: () =>
    `<div class="row"><button class="primary" data-a="exp">Add expense</button><button data-a="csv">Export CSV</button></div><div class="row"><input id="q" placeholder="Search title or person" value="${esc(query)}"><select id="cf" aria-label="Category">${opts(['All', ...CATS], catf)}</select></div>` +
    ([...trip.expenses]
      .filter(
        (e) =>
          (catf === 'All' || e.cat === catf) &&
          (
            e.title +
            ' ' +
            trip.members
              .filter((m) => m.id === e.payer || m.id in Money.shares(e, trip.members))
              .map((m) => m.name)
              .join(' ')
          )
            .toLowerCase()
            .includes(query.toLowerCase()),
      )
      .sort((a, b) => b.at.localeCompare(a.at))
      .map(
        (e) =>
          `<div class="item"><div><b>${esc(e.title)}</b><small>${e.cat}, ${e.at.replace('T', ' ')}, paid by ${memberName(e.payer)}<br>${Object.entries(
            Money.shares(e, trip.members),
          )
            .map(([i, v]) => memberName(i) + ' ' + money(v))
            .join(
              ', ',
            )}</small></div><div><b>${money(e.amount)}</b><button data-a="exp" data-id="${e.id}">Edit</button><button data-a="delexp" data-id="${e.id}">Delete</button></div></div>`,
      )
      .join('') ||
      `<p class="note">${trip.expenses.length ? 'No expenses match this filter.' : 'No expenses yet. Add your first expense to start tracking spending.'}</p>`),
  balances: () => {
    const s = Money.summary(trip);
    return (
      trip.members
        .map(
          (m) =>
            `<div class="item"><div><b>${esc(m.name)}</b><small>Paid ${money(s.paid[m.id])}, consumed ${money(s.used[m.id])}</small></div><span class="${s.net[m.id] < 0 ? 'owes' : 'gets'}">${s.net[m.id] ? (s.net[m.id] < 0 ? 'owes ' : 'is owed ') + money(Math.abs(s.net[m.id])) : 'settled'}</span></div>`,
        )
        .join('') +
      '<h3>Settlement plan</h3>' +
      settlementHTML(s)
    );
  },
  summary: () => {
    const s = Money.summary(trip);
    if (!s.total)
      return '<p class="note">Your settlement summary will appear once expenses are added.</p>';
    const bars = (rows) => {
      const max = Math.max(...rows.map((r) => r[1]));
      return rows
        .map(
          ([k, v], i) =>
            `<div class="bar"><span>${k}</span><i style="width:${(v / max) * 100}%;background:${CHART_COLOURS[i % 6]}"></i><span>${money(v)}</span></div>`,
        )
        .join('');
    };
    let a = 0;
    const pie = Object.values(s.cat).map(
      (v, i) => `${CHART_COLOURS[i]} ${(a / s.total) * 360}deg ${((a += v) / s.total) * 360}deg`,
    );
    return `<p class="note">${trip.closed ? 'Final report' : 'Preview. Figures can change until the trip is closed.'}</p><h2>${money(s.total)} total</h2><h3>By category</h3><div class="pie" style="background:conic-gradient(${pie})"></div>${bars(Object.entries(s.cat))}<h3>By day</h3>${bars(Object.entries(s.day).sort())}
    <h3>Paid vs consumed</h3><table><tr><th>Person</th><th>Paid</th><th>Consumed (spend)</th></tr>${trip.members.map((m) => `<tr><td>${esc(m.name)}</td><td>${money(s.paid[m.id])}</td><td>${money(s.used[m.id])}</td></tr>`).join('')}</table><h3>Settlement</h3>${settlementHTML(s)}`;
  },
  people: () =>
    `<p>Join code <b>${code}</b></p><button data-a="share">Copy invite link</button>${trip.members.length < 2 ? '<p class="note">Invite your friends to collaborate on this trip.</p>' : ''}` +
    trip.members
      .map(
        (m) =>
          `<div class="item"><div><b>${esc(m.name)}</b> ${m.admin ? '(admin)' : ''}<small>Joined ${m.at.replace('T', ' ')}${m.from ? '' : ', billed from the start'}${m.left ? '<br>Left ' + m.left.replace('T', ' ') : ''}</small></div>${admin() ? `<button data-a="member" data-id="${m.id}">Manage</button>` : ''}</div>`,
      )
      .join('') +
    (admin()
      ? `<h3>Trip</h3><div class="row"><button data-a="settings">Edit settings</button><button class="primary" data-a="close">${trip.closed ? 'Reopen trip' : 'Close trip'}</button></div>`
      : ''),
};
function render() {
  if (!code) return home();
  if (!self()) return joinScreen();
  app.innerHTML = `<header><div class="row between"><a href="#">Home</a><a href="#help">Help</a></div>${trip.demo ? '<p class="note">Demo trip with sample data. <button data-a="reset">Reset demo</button></p>' : ''}<h1>${esc(trip.name)}</h1><p>${esc(trip.stops[0]?.name)} to ${esc(trip.stops.at(-1)?.name)}, ${trip.start} to ${trip.end}${trip.closed ? ' (closed)' : ''}</p></header>
  <nav>${Object.keys(views)
    .map(
      (k) =>
        `<button data-a="tab" data-id="${k}" aria-current="${k === tab}">${k[0].toUpperCase() + k.slice(1)}</button>`,
    )
    .join('')}</nav><section>${views[tab]()}</section>`;
}

// ---------- Edit forms: stops, expenses, members ----------
function stopForm(id, i) {
  const s = trip.stops.find((s) => s.id === id) || {},
    before = trip.stops[i]?.id;
  form(
    id ? 'Edit stop' : 'Add stop',
    field('Place', 'name', s.name) +
      field('Arrival', 'arr', s.arr, 'datetime-local', '') +
      field('Departure', 'dep', s.dep, 'datetime-local', '') +
      field('Duration of stay', 'stay', s.stay, 'text', '') +
      field('Notes', 'notes', s.notes, 'text', ''),
    async (f) => {
      const v = Object.fromEntries(f);
      if (v.arr && v.dep && v.dep < v.arr) throw Error('Departure is before arrival.');
      await saveChange((d) => {
        assertTripOpen(d);
        assertStillOnTrip(d);
        if (id) Object.assign(find(d.stops, id), v);
        else {
          const at = d.stops.findIndex((x) => x.id === before);
          d.stops.splice(at < 0 ? d.stops.length : at, 0, { id: uid(), mode: 'Car/Cab', ...v });
        }
      });
    },
  );
}
function expForm(id) {
  const e = trip.expenses.find((e) => e.id === id),
    cur = e ? Money.shares(e, trip.members) : null;
  form(
    e ? 'Edit expense' : 'Add expense',
    field('Title', 'title', e?.title) +
      field('Amount', 'amount', e ? e.amount / 100 : '', 'text', 'required inputmode="decimal"') +
      `<label>Category<select name="cat">${opts(CATS, e?.cat || 'Food')}</select></label>` +
      field('Date and time (future is fine for bookings)', 'at', e?.at || now(), 'datetime-local') +
      `<label>Paid by<select name="payer">${trip.members.map((m) => `<option value="${m.id}" ${m.id === (e?.payer || myId) ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label><label>Split<select name="type"><option value="equal">Equally</option><option value="exact" ${e?.type === 'exact' ? 'selected' : ''}>Exact amounts</option></select></label>` +
      trip.members
        .map(
          (m) =>
            `<div class="who"><label><input type="checkbox" name="ids" value="${m.id}"> ${esc(m.name)} <small></small></label><input data-x="${m.id}" inputmode="decimal" placeholder="Amount" value="${e?.type === 'exact' && cur[m.id] != null ? cur[m.id] / 100 : ''}"></div>`,
        )
        .join(''),
    async (f, el) => {
      const v = Object.fromEntries(f),
        ids = f.getAll('ids'),
        amount = Money.toMinor(v.amount),
        exact = {};
      if (!(amount > 0)) throw Error('Enter an amount above 0 with at most 2 decimals.');
      if (!ids.length) throw Error('Select at least one person.');
      if (v.type === 'exact') {
        for (const i of ids) {
          exact[i] = Money.toMinor(el.querySelector(`[data-x="${i}"]`).value);
          if (isNaN(exact[i])) throw Error('Fill in an amount for each selected person.');
        }
        const diff = amount - Object.values(exact).reduce((a, b) => a + b, 0);
        if (diff) throw Error(`Exact amounts are off by ${money(diff)}.`);
      }
      await saveChange((d) => {
        assertTripOpen(d);
        assertStillOnTrip(d);
        const old = id && find(d.expenses, id);
        const force = ids.filter((i) => !Money.eligible(find(d.members, i), v.at));
        if (!isAdmin(d) && force.some((i) => !old?.force.includes(i)))
          throw Error('Only an admin can include someone outside their dates.');
        const x = { ...v, id: id || uid(), amount, ids, exact, force };
        if (old) d.expenses[d.expenses.indexOf(old)] = x;
        else d.expenses.push(x);
      });
    },
  );
  const f = dlg.firstChild;
  const sync = (ev) => {
    for (const row of f.querySelectorAll('.who')) {
      const box = row.querySelector('[name=ids]'),
        m = trip.members.find((m) => m.id === box.value),
        ok = Money.eligible(m, f.at.value);
      if (!ev || ev.target.name === 'at') box.checked = e && !ev ? cur[m.id] != null : ok;
      box.disabled = !ok && !admin() && !box.checked;
      row.querySelector('small').textContent = ok ? '' : '(outside their trip dates)';
      row.querySelector('[data-x]').hidden = f.type.value !== 'exact';
    }
  };
  f.onchange = sync;
  sync();
}
function memberForm(id) {
  const m = trip.members.find((m) => m.id === id);
  form(
    'Manage ' + esc(m.name),
    field('Billed from (empty = trip start)', 'from', m.from, 'datetime-local', '') +
      field('Left at (empty = still on trip)', 'left', m.left, 'datetime-local', '') +
      `<label><input type="checkbox" name="admin" ${m.admin ? 'checked' : ''}> Trip admin</label>`,
    (f) =>
      saveChange((d) => {
        if (!isAdmin(d)) throw Error('Only an admin can manage members.');
        const x = find(d.members, id),
          v = Object.fromEntries(f);
        if (v.from && v.left && v.left < v.from) throw Error('Exit is before joining.');
        Object.assign(x, { from: v.from, left: v.left, admin: !!v.admin });
        if (!d.members.some((x) => x.admin && !x.left))
          throw Error('The trip needs at least one active admin.');
      }),
  );
}
const joinMe = () =>
  form('Join trip', field('Your name', 'n'), async (f) => {
    const n = f.get('n').trim(),
      id = uid();
    if (!n) throw Error('Enter your name.');
    await saveChange((d) => {
      assertTripOpen(d);
      if (d.members.some((m) => m.name.toLowerCase() === n.toLowerCase()))
        throw Error('That name is taken. Add an initial.');
      const t = now();
      d.members.push({
        id,
        name: n,
        admin: false,
        at: t,
        from: t.slice(0, 10) < d.start ? '' : t,
        left: '',
      });
    });
    myId = id;
    localStorage['me:' + code] = id;
    render();
  });

// ---------- Button actions ----------
const actions = {
  new: newTrip,
  demo,
  cancel: () => dlg.close(),
  joinme: joinMe,
  join: () =>
    form('Join with code', field('Join code', 'c'), async (f) => {
      const c = f.get('c').trim().toLowerCase();
      if (!(await db.get(c))) throw Error('No trip has that code.');
      location.hash = c;
    }),
  iam: (b) => {
    myId = b.id;
    localStorage['me:' + code] = myId;
    render();
  },
  tab: (b) => {
    tab = b.id;
    render();
  },
  stop: (b) => stopForm(b.id, b.i),
  exp: (b) => expForm(b.id),
  member: (b) => memberForm(b.id),
  up: (b) => move(b.id, -1),
  down: (b) => move(b.id, 1),
  delstop: (b) =>
    confirm('Remove this stop?') &&
    editTrip((d) => {
      if (d.stops.length <= 2) throw Error('A route needs an origin and a destination.');
      d.stops = d.stops.filter((s) => s.id !== b.id);
    }),
  delexp: (b) =>
    confirm('Delete this expense?') &&
    editTrip((d) => (d.expenses = d.expenses.filter((e) => e.id !== b.id))),
  paid: (b) =>
    run(() =>
      saveChange((d) => {
        const [from, to, a] = b.v.split(',');
        if (![from, to].includes(myId) && !isAdmin(d))
          throw Error('Only the two people involved or an admin can mark this paid.');
        if (
          !Money.settle(Money.summary(d).net).some(
            (p) => p.from === from && p.to === to && p.amount === +a,
          )
        )
          throw Error('Balances changed. Check the new plan.');
        d.payments.push({ id: uid(), from, to, amount: +a });
      }),
    ),
  unpay: (b) =>
    confirm('Undo this payment?') &&
    run(() =>
      saveChange((d) => {
        const p = find(d.payments, b.id);
        if (![p.from, p.to].includes(myId) && !isAdmin(d))
          throw Error('Only the two people involved or an admin can undo this.');
        d.payments = d.payments.filter((x) => x !== p);
      }),
    ),
  reset: () =>
    confirm('Reset the demo to its original data?') &&
    run(() =>
      saveChange((d) => {
        if (d.demo) Object.assign(d, demoData());
      }),
    ),
  share: () =>
    run(async () => {
      await navigator.clipboard.writeText(location.href);
      toast('Invite link copied');
    }),
  close: () =>
    confirm(
      trip.closed ? 'Reopen this trip?' : 'Close the trip? Expenses and route become read-only.',
    ) &&
    run(() =>
      saveChange((d) => {
        if (!isAdmin(d)) throw Error('Admins only.');
        d.closed = !d.closed;
        tab = d.closed ? 'summary' : 'people';
      }),
    ),
  settings: () =>
    form(
      'Trip settings',
      field('Trip name', 'name', trip.name) +
        field('Start date', 'start', trip.start, 'date') +
        field('End date', 'end', trip.end, 'date') +
        (trip.expenses.length
          ? ''
          : `<label>Currency<select name="currency">${opts(CURRENCIES, trip.currency)}</select></label>`),
      (f) =>
        saveChange((d) => {
          if (!isAdmin(d)) throw Error('Admins only.');
          const v = Object.fromEntries(f);
          if (v.currency && d.expenses.length)
            throw Error('Currency is locked once expenses exist.');
          if (v.end < v.start) throw Error('End date is before the start date.');
          Object.assign(d, v);
        }),
    ),
  csv: () => {
    const q = (s) =>
      `"${String(s)
        .replace(/^[=+\-@]/, "'$&")
        .replace(/"/g, '""')}"`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob(
        [
          [
            'Date,Title,Category,Paid by,Amount',
            ...trip.expenses.map((e) =>
              [
                e.at,
                e.title,
                e.cat,
                trip.members.find((m) => m.id === e.payer).name,
                e.amount / 100,
              ]
                .map(q)
                .join(),
            ),
          ].join('\n'),
        ],
        { type: 'text/csv' },
      ),
    );
    a.download = 'expenses.csv';
    a.click();
  },
};
const move = (id, by) =>
  editTrip((d) => {
    const i = d.stops.findIndex((s) => s.id === id),
      j = i + by;
    if (i >= 0 && d.stops[j]) [d.stops[i], d.stops[j]] = [d.stops[j], d.stops[i]];
  });
document.onclick = (ev) => {
  const b = ev.target.closest('[data-a]');
  if (b) actions[b.dataset.a](b.dataset);
};
app.onchange = (ev) => {
  if (ev.target.id === 'q' || ev.target.id === 'cf') {
    if (ev.target.id === 'q') query = ev.target.value;
    else catf = ev.target.value;
    return render();
  }
  const id = ev.target.dataset.mode,
    v = ev.target.value;
  if (id) editTrip((d) => (find(d.stops, id).mode = v));
};

// ---------- Sync and page loading ----------
// Polls for newer versions; Supabase broadcast makes updates arrive sooner.
async function refresh() {
  if (!code || ['help', 'about'].includes(code)) return;
  const r = await db.get(code);
  if (r && r.version !== version) {
    trip = r.data;
    version = r.version;
    render();
  }
}
async function load() {
  if (dlg.open) dlg.close();
  code = location.hash.slice(1);
  version = 0;
  tab = 'route';
  if (channel) sb.removeChannel(channel);
  channel = null;
  if (!code) return home();
  if (code === 'help') return (app.innerHTML = helpHTML());
  if (code === 'about')
    return (app.innerHTML =
      '<p><a href="#">Home</a></p><h1>About</h1><p>TripSplit helps groups plan a route and share costs fairly. Built for the GDG IIT Patna × Hack2Skill hackathon.</p>');
  app.innerHTML = '<p class="note">Loading trip…</p>';
  myId = localStorage['me:' + code];
  try {
    const r = await db.get(code);
    if (!r) {
      app.innerHTML = '<p>No trip found for this link. <a href="#">Go home</a></p>';
      return;
    }
    trip = r.data;
    version = r.version;
    render();
    if (sb)
      channel = sb
        .channel(code)
        .on('broadcast', { event: 'saved' }, () => refresh().catch(() => {}))
        .subscribe();
  } catch (e) {
    app.innerHTML = `<p>${esc(e.message)} <button onclick="location.reload()">Retry</button></p>`;
  }
}
window.onhashchange = load;
window.onstorage = () => refresh();
setInterval(() => refresh().catch(() => {}), 5000);
load();
