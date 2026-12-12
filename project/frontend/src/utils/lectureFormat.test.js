import test from "node:test";
import assert from "node:assert/strict";
import { groupByDate, formatDuration, formatDate } from "./lectureFormat.js";

// Local noon, so day boundaries do not depend on the machine's time zone.
const NOW = new Date(2026, 11, 12, 12, 0, 0);
const daysAgo = (n, hour = 9) => new Date(2026, 11, 12 - n, hour, 0, 0).toISOString();
const lec = (id, created_at) => ({ lecture_id: id, title: id, created_at });

test("groups lectures under Today, Yesterday, Previous 7 days, Previous 30 days and Older", () => {
  const groups = groupByDate(
    [lec("a", daysAgo(0)), lec("b", daysAgo(1)), lec("c", daysAgo(4)), lec("d", daysAgo(20)), lec("e", daysAgo(90))],
    NOW
  );
  assert.deepEqual(
    groups.map((g) => [g.label, g.items.map((l) => l.lecture_id)]),
    [
      ["Today", ["a"]],
      ["Yesterday", ["b"]],
      ["Previous 7 days", ["c"]],
      ["Previous 30 days", ["d"]],
      ["Older", ["e"]],
    ]
  );
});

test("skips groups that have no lectures", () => {
  const groups = groupByDate([lec("a", daysAgo(0)), lec("e", daysAgo(90))], NOW);
  assert.deepEqual(groups.map((g) => g.label), ["Today", "Older"]);
});

test("newest lecture comes first inside a group", () => {
  const groups = groupByDate([lec("early", daysAgo(0, 8)), lec("late", daysAgo(0, 11))], NOW);
  assert.deepEqual(groups[0].items.map((l) => l.lecture_id), ["late", "early"]);
});

test("a lecture with no date goes under Older instead of crashing", () => {
  const groups = groupByDate([lec("a", null), lec("b", "not a date")], NOW);
  assert.deepEqual(groups.map((g) => g.label), ["Older"]);
  assert.equal(groups[0].items.length, 2);
});

test("empty and missing lists give no groups", () => {
  assert.deepEqual(groupByDate([], NOW), []);
  assert.deepEqual(groupByDate(null, NOW), []);
});

test("duration is shown in minutes, or hours and minutes", () => {
  assert.equal(formatDuration(47 * 60), "47 min");
  assert.equal(formatDuration(65 * 60), "1 h 05 min");
  assert.equal(formatDuration(2 * 3600), "2 h");
  assert.equal(formatDuration(20), "1 min");
});

test("duration is empty when unknown", () => {
  assert.equal(formatDuration(null), "");
  assert.equal(formatDuration(undefined), "");
  assert.equal(formatDuration(0), "");
});

test("recent dates read as words and older ones as a short date", () => {
  assert.equal(formatDate(daysAgo(0), NOW), "Today");
  assert.equal(formatDate(daysAgo(1), NOW), "Yesterday");
  assert.equal(formatDate(new Date(2026, 8, 3, 9).toISOString(), NOW), "3 Sep 2026");
  assert.equal(formatDate(null, NOW), "");
});
