const REPO = ''; // paste your GitHub URL here to show the footer link
const actionsHTML =
  '<div class="row"><button class="primary" data-a="new">Create a trip</button><button data-a="join">Join with code</button><button data-a="demo">Open demo trip</button></div>';
const footerHTML = () =>
  `<footer><a href="#about">About</a> <a href="#help">Help</a>${REPO ? ` <a href="${REPO}">GitHub</a>` : ''}</footer>`;
const homeHTML =
  () => `<header class="hero"><p>TripSplit</p><h1>Every trip. Every expense. Everyone settled.</h1><p>Plan a group route, record who paid, and see exactly who owes whom.</p>${actionsHTML}</header>
<div class="features">${[
    ['Plan multi-stop routes', 'Add and reorder stops, with a travel mode for every leg.'],
    ['Track shared expenses', 'Split equally or by exact amounts. Late joiners are handled.'],
    ['Settle fairly', 'Get the payments needed, kept to as few as possible.'],
  ]
    .map(([a, b]) => `<div class="item"><div><b>${a}</b><small>${b}</small></div></div>`)
    .join('')}</div>
<h3>How it works</h3><ol><li>Create a trip and share its link.</li><li>Add stops and expenses as you travel.</li><li>Close the trip and pay what the settlement shows.</li></ol>${footerHTML()}`;
const helpHTML =
  () => `<p><a href="#" onclick="history.back();return false">Back</a></p><h1>Help</h1>${[
    ['Create a trip', 'Choose Create a trip and fill in the form. You become the Trip Admin.'],
    [
      'Invite and join',
      'Open People and copy the invite link, or share the join code. Friends open the link or choose Join with code.',
    ],
    [
      'Plan the route',
      'In Route, add stops at the end or between two stops. Use the arrows to reorder. Pick a travel mode on each leg.',
    ],
    [
      'Add an expense',
      'In Expenses, enter the amount, date, payer and people. For a hotel booked in advance, tick exactly who must pay.',
    ],
    [
      'Equal and exact splits',
      'Equal divides the total, giving spare paise one each. Exact lets you type each share, which must add up to the total.',
    ],
    [
      'Late joiners and early leavers',
      'People are only charged for expenses dated while they are on the trip. An admin can include them anyway, and sets exit times under People, Manage.',
    ],
    [
      'Balances and settlement',
      'Balance is what you paid minus what you consumed, adjusted for settlements marked paid. The plan matches those who owe with those owed in as few payments as possible.',
    ],
    ['Export', 'In Expenses, choose Export CSV.'],
  ]
    .map(([a, b]) => `<h3>${a}</h3><p>${b}</p>`)
    .join('')}
<h2>Questions</h2>${[
    ['Can someone join after the trip starts?', 'Yes. Earlier expenses are not charged to them.'],
    ['What if someone leaves early?', 'Later expenses are not charged to them.'],
    ['Can I split unequally?', 'Yes, choose Exact amounts.'],
    ['Can I add a hotel booking before the trip?', 'Yes. Set its date and tick who pays.'],
    ['How do I invite someone?', 'People, then Copy invite link.'],
    [
      'How is settlement calculated?',
      'By fixed rules in code from your expenses. No AI is involved.',
    ],
  ]
    .map(([a, b]) => `<details><summary>${a}</summary><p>${b}</p></details>`)
    .join('')}`;
