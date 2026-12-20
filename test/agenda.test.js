const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

// Pull the real functions out of the wall display's inline <script> (same
// approach as renderIcon.test.js). Each ends at the first unindented `}`.
const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
function source(name) {
  const m = html.match(new RegExp(`^function ${name}\\([\\s\\S]*?^\\}`, 'm'));
  assert.ok(m, `${name} not found in public/index.html`);
  return m[0];
}
const { parseEventDate, inAgendaWindow } = new Function(
  `${source('parseEventDate')}\n${source('inAgendaWindow')}\nreturn { parseEventDate, inAgendaWindow };`
)();

const today = new Date(2026, 11, 19); // Saturday, local midnight
const windowEnd = new Date(2027, 1, 17);
const allDay = (start, end) => inAgendaWindow(
  { start: parseEventDate(start, true), end: parseEventDate(end, true) }, today, windowEnd);
const timed = (start, end) => inAgendaWindow({ start, end }, today, windowEnd);

test("yesterday's all-day event is gone from the agenda", () => {
  assert.strictEqual(allDay('2026-12-18T00:00:00Z', '2026-12-19T00:00:00Z'), false);
});

test("today's all-day event is listed", () => {
  assert.strictEqual(allDay('2026-12-19T00:00:00Z', '2026-12-20T00:00:00Z'), true);
});

test('a multi-day event is listed through its last day and then drops off', () => {
  assert.strictEqual(allDay('2026-12-16T00:00:00Z', '2026-12-20T00:00:00Z'), true);
  assert.strictEqual(allDay('2026-12-16T00:00:00Z', '2026-12-19T00:00:00Z'), false);
});

test('a timed event ending exactly at midnight is over; one running past it is not', () => {
  const start = new Date(2026, 11, 18, 22);
  assert.strictEqual(timed(start, today), false);
  assert.strictEqual(timed(start, new Date(2026, 11, 19, 1)), true);
});

test('a zero-length event at midnight today is still listed', () => {
  assert.strictEqual(timed(today, today), true);
});

test('events at or past the end of the window are left out', () => {
  assert.strictEqual(timed(windowEnd, new Date(2027, 1, 17, 1)), false);
});
