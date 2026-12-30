const $ = (id) => document.getElementById(id);
const money = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const day = (d) => new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
let token = '';

function showStart() {
  token = '';
  $('account').hidden = true;
  $('intro').hidden = false;
}

async function call(path, { method = 'GET', body, type = 'application/json' } = {}) {
  const res = await fetch('/api' + path, {
    method, body,
    headers: { ...(body && { 'Content-Type': type }), ...(token && { Authorization: 'Bearer ' + token }) },
  });
  if (res.status === 401) {
    // The server slept and forgot this account.
    showStart();
    throw new Error('The demo went to sleep and erased your data. Please start again.');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'That did not work. Please try again.');
  return data;
}

function element(tag, text, className) {
  const e = document.createElement(tag);
  e.textContent = text;
  if (className) e.className = className;
  return e;
}

function row(name, value) {
  const li = document.createElement('li');
  li.append(element('span', name), element('b', value));
  return li;
}

const explain = {
  DOUBLE_CHARGE: (a) => ['Charged twice?', `${money(a.amount)} was taken two times within a day.`],
  PRICE_RISE: (a) => ['Price went up', `From ${money(a.comparedWith)} to ${money(a.amount)} a month. That is ${money((a.amount - a.comparedWith) * 12)} more a year.`],
  UNUSUAL_AMOUNT: (a) => ['Unusual amount', `${money(a.amount)}, when ${money(a.comparedWith)} is normal.`],
  NEW_AND_LARGE: (a) => ['New and large', `${money(a.amount)} to a place you had not paid before.`],
};

function alertCard(a) {
  const [title, detail] = explain[a.type](a);
  const li = document.createElement('li');
  li.append(element('p', title, 'what'), element('p', a.merchant, 'who'), element('p', detail), element('p', day(a.date)));
  return li;
}

async function analyse(file) {
  const id = crypto.randomUUID();
  token = '';
  token = (await call('/auth/register', { method: 'POST', body: JSON.stringify({ email: `demo-${id}@example.com`, password: id }) })).token;
  const result = await call('/statements', { method: 'POST', body: file, type: 'text/csv' });
  const [insights, summary, payments] = await Promise.all([call('/insights'), call('/transactions/summary'), call('/transactions')]);

  const n = insights.alerts.length;
  $('headline').textContent = n ? `${n} thing${n > 1 ? 's' : ''} to check.` : 'Nothing looks wrong.';
  const dates = payments.map((p) => p.date).sort();
  $('read').textContent = `Read ${result.imported} payments, ${day(dates[0])} to ${day(dates.at(-1))}.`
    + (result.skipped ? ` ${result.skipped} could not be read.` : '')
    + (n ? ' These are hints, so check them before you complain to anyone.' : '');
  $('alerts').replaceChildren(...insights.alerts.map(alertCard));

  const monthly = insights.monthlyPayments;
  $('monthly').replaceChildren(...monthly.map((m) => row(m.merchant, money(m.amount))));
  $('yearly').textContent = monthly.length
    ? `That is ${money(monthly.reduce((sum, m) => sum + m.perYear, 0))} a year.`
    : 'Nothing found. It needs at least three months of the same payment.';
  const income = new Set(payments.filter((p) => p.type === 'INCOME').map((p) => p.category));
  $('summary').replaceChildren(...summary.filter((s) => !income.has(s.category))
    .sort((a, b) => b.totalAmount - a.totalAmount).map((s) => row(s.category, money(s.totalAmount))));

  $('intro').hidden = true;
  $('account').hidden = false;
  scrollTo(0, 0);
  $('headline').focus({ preventScroll: true });
}

async function run(control, busy, work) {
  const text = control.textContent;
  control.textContent = busy;
  control.classList.add('busy');
  $('status').textContent = '';
  try {
    await work();
  } catch (e) {
    $('status').textContent = e instanceof TypeError ? 'Could not reach the server. Check your connection and try again.' : e.message;
  }
  control.textContent = text;
  control.classList.remove('busy');
}

$('sample').addEventListener('click', () => run($('sample'), 'Reading…', async () => {
  const sample = await fetch('/sample.csv');
  await analyse(await sample.arrayBuffer());
}));
$('file').addEventListener('change', () => {
  const file = $('file').files[0];
  if (!file) return;
  run(document.querySelector('label[for=file]'), 'Reading…', async () => {
    if (file.size > 1_000_000) throw new Error('The file is too large. The limit is 1 MB.');
    await analyse(await file.arrayBuffer());
  }).then(() => { $('file').value = ''; });
});
$('erase').addEventListener('click', () => run($('erase'), 'Deleting…', async () => {
  await call('/account', { method: 'DELETE' });
  showStart();
}));
