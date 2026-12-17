// Run with node --experimental-strip-types --test tests/roadmap-schedule.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { buildSchedule, shift } from "../src/modules/roadmap/schedule.ts";

const now = new Date("2026-12-31T22:00Z");
const dayOf = (date) => new Date(+date + 3 * 3600000).toISOString().slice(0, 10);
const plan = (items, status = "ACTIVE") =>
  buildSchedule(
    {
      goal: { hoursPerWeek: 3 },
      phases: [{ items }],
      status,
    },
    dayOf,
    now,
  );
const moduleItem = { id: "a", status: "AVAILABLE", tasks: [], module: { title: "APIs" }, estHours: 1 };
const task = { id: "1", required: true, status: "TODO", estMinutes: 15, title: "HTTP" };

test("module estimates span local dates and preserve their full duration", () => {
  const { days, today } = plan([moduleItem]);
  assert.equal(today, "2027-01-01");
  assert.deepEqual(
    Object.values(days)
      .flat()
      .map((s) => s.minutes),
    [26, 26, 8],
  );
  assert.equal(shift("2028-02-28", 1), "2028-02-29");
});

test("completed tasks count toward today and large projects stay intact", () => {
  const { days, today } = plan([
    {
      ...moduleItem,
      status: "IN_PROGRESS",
      tasks: [
        { ...task, status: "COMPLETED", completedAt: now },
        { ...task, id: "2", estMinutes: 90 },
        { ...task, id: "3", required: false },
      ],
    },
  ]);
  assert.equal(days[today].length, 1);
  assert.equal(days[today][0].done, true);
  assert.equal(days[shift(today, 1)][0].minutes, 90);
  assert.equal(Object.keys(days).length, 2);
});

test("locked modules stay behind available work and completed plans have no forecast", () => {
  const items = [{ ...moduleItem, id: "locked", status: "LOCKED" }, moduleItem];
  assert.equal(plan(items).current, "a");
  assert.deepEqual(plan(items, "COMPLETED").days, {});
});
