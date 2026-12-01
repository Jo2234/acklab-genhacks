import { policies, scenarios, simulate } from './sim.mjs';

const byId = id => document.getElementById(id);
const left = byId('left');
const right = byId('right');
const timeout = byId('timeout');
const attempts = byId('attempts');
const buttons = byId('scenario-buttons');
let scenarioId;
let currentTrace;

function element(tag, content, className) {
  const item = document.createElement(tag);
  item.textContent = content;
  if (className) item.className = className;
  return item;
}

for (const control of [left, right]) {
  for (const [id, name] of Object.entries(policies)) control.add(new Option(name, id));
  control.addEventListener('change', render);
}
left.value = 'repeat';
right.value = 'atomic';

for (const [id, scenario] of Object.entries(scenarios)) {
  const button = element('button', scenario.title);
  button.type = 'button';
  button.dataset.scenario = id;
  button.addEventListener('click', () => choose(id));
  buttons.append(button);
}
for (const input of [timeout, attempts]) input.addEventListener('input', render);
byId('download').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(currentTrace, null, 2) + '\n'],
    { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'acklab-trace.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

function choose(id) {
  scenarioId = id;
  timeout.value = scenarios[id].timeout;
  attempts.value = scenarios[id].attempts;
  byId('scenario-description').textContent = scenarios[id].description;
  for (const button of buttons.children) button.setAttribute('aria-pressed', button.dataset.scenario === id);
  render();
}

function panel(letter, policy, result) {
  const card = element('article', '', 'card');
  const title = element('h3', policies[policy]);
  title.prepend(element('span', letter, 'letter'));
  card.append(title);
  const stats = element('dl', '', 'stats');
  for (const [value, label] of [[result.effects, 'Writes'], [result.duplicates, 'Duplicates'], [result.sends, 'Attempts']]) {
    const stat = element('div', '');
    stat.append(element('dt', label), element('dd', String(value)));
    stats.append(stat);
  }
  card.append(stats, element('p', `Caller: ${result.outcome} at ${result.callerTime} ms`,
    result.outcome === 'Unknown' ? 'outcome uncertain' : 'outcome'));
  const trace = element('ol', '', 'trace');
  for (const event of result.events) {
    const row = element('li', '', event.kind);
    row.append(element('time', `${event.time} ms`), element('span', `#${event.id}`, 'attempt'),
      element('span', event.message));
    trace.append(row);
  }
  card.append(trace);
  return card;
}

function render() {
  if (!timeout.validity.valid || !attempts.validity.valid) {
    byId('finding').textContent = 'Enter a whole-number timeout from 50 to 1,500 ms and 1 to 3 attempts.';
    byId('download').disabled = true;
    byId('compare').replaceChildren();
    return;
  }
  const scenario = { ...scenarios[scenarioId], timeout: timeout.valueAsNumber, attempts: attempts.valueAsNumber };
  const a = simulate(scenario, left.value);
  const b = simulate(scenario, right.value);
  currentTrace = { synthetic: true, scenario: scenarioId, settings: { timeout: scenario.timeout, attempts: scenario.attempts },
    runs: [{ policy: left.value, ...a }, { policy: right.value, ...b }] };
  const writes = a.effects === b.effects ? `Both policies produce ${a.effects} ${a.effects === 1 ? 'write' : 'writes'}.`
    : `Policy A writes ${a.effects} times. Policy B writes ${b.effects === 1 ? 'once' : `${b.effects} times`}.`;
  const certainty = a.outcome === 'Unknown' && b.outcome === 'Unknown'
    ? ' The caller never received confirmation in either run.' : '';
  byId('finding').textContent = writes + certainty;
  byId('download').disabled = false;
  byId('compare').replaceChildren(panel('A', left.value, a), panel('B', right.value, b));
}

choose('lost');
