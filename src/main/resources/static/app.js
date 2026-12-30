const $ = (id) => document.getElementById(id);
const samples = [['Groceries', 640], ['Metro', 120], ['Dinner', 850], ['Electricity', 1100], ['Books', 450], ['Groceries', 590]];
const money = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
let token = '';
let payments = [];

async function call(path, body) {
  const res = await fetch('/api' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body),
  });
  if (res.status === 401) {
    // The server slept and forgot this account.
    token = '';
    $('account').hidden = true;
    $('intro').hidden = false;
    throw new Error('The demo went to sleep and cleared your account. Press Try it for a new one.');
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'That did not work. Please try again.');
  return data;
}

const add = (category, amount) => call('/transactions', { category, amount, type: 'EXPENSE' });
const usual = () => payments.length ? payments.reduce((sum, p) => sum + p.amount, 0) / payments.length : 0;

function row(name, amount, flagged) {
  const li = document.createElement('li');
  const label = document.createElement('span');
  label.textContent = name;
  li.append(label);
  if (flagged) {
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = 'Flagged';
    li.append(tag);
  }
  const value = document.createElement('b');
  value.textContent = money(amount);
  li.append(value);
  return li;
}

async function refresh() {
  let summary;
  [payments, summary] = await Promise.all([call('/transactions'), call('/transactions/summary')]);
  payments.sort((a, b) => b.id - a.id);
  summary.sort((a, b) => b.totalAmount - a.totalAmount);
  $('list').replaceChildren(...payments.map((p) => row(p.category, p.amount, p.isFlagged)));
  $('summary').replaceChildren(...summary.map((s) => row(s.category, s.totalAmount)));
  $('total').textContent = money(payments.reduce((sum, p) => sum + p.amount, 0));
  $('usual').textContent = 'Your usual payment is ' + money(Math.round(usual())) + '.';
}

async function addAndExplain(category, amount) {
  const before = usual();
  const saved = await add(category, amount);
  await refresh();
  $('message').className = saved.isFlagged ? 'flag' : '';
  $('message').textContent = saved.isFlagged
    ? `Flagged. ${money(amount)} is ${(amount / before).toFixed(1)} times your usual ${money(Math.round(before))}.`
    : `Added. ${money(amount)} is close enough to your usual amount.`;
}

function run(button, busy, work) {
  return async (event) => {
    event.preventDefault();
    const text = button.textContent;
    button.disabled = true;
    button.textContent = busy;
    $('status').textContent = '';
    try {
      await work();
    } catch (e) {
      $('status').textContent = e instanceof TypeError ? 'Could not reach the server. Check your connection and try again.' : e.message;
    }
    button.disabled = false;
    button.textContent = text;
  };
}

$('start').addEventListener('click', run($('start'), 'Opening…', async () => {
  const id = crypto.randomUUID();
  token = (await call('/auth/register', { email: `demo-${id}@example.com`, password: id })).token;
  for (const [category, amount] of samples) await add(category, amount);
  $('message').textContent = '';
  await refresh();
  $('intro').hidden = true;
  $('account').hidden = false;
  scrollTo(0, 0);
}));
$('surprise').addEventListener('click', run($('surprise'), 'Adding…', () => addAndExplain('Phone', 9000)));
$('form').addEventListener('submit', run($('form').querySelector('button'), 'Adding…', async () => {
  const data = new FormData($('form'));
  await addAndExplain(data.get('category').trim(), Number(data.get('amount')));
  $('form').reset();
}));
