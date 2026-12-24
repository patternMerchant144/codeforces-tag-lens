// Run with: node --test
const test = require("node:test");
const assert = require("node:assert");
const core = require("./core.js");

const problem = (contestId, index, name, rating, tags = []) => ({ contestId, index, name, rating, tags });
const sub = (p, time = 1, verdict = "OK", id = time) => ({ id, verdict, creationTimeSeconds: time, problem: p });
const keys = (list) => list.map(core.problemKey);

test("reads the handle from profile URLs", () => {
  assert.equal(core.parseHandle("/profile/tourist"), "tourist");
  assert.equal(core.parseHandle("/profile/a.b-c_1/"), "a.b-c_1");
  assert.equal(core.parseHandle("/contest/1"), null);
});

test("keeps accepted submissions once, with the first solve time", () => {
  const a = problem(1, "A", "Theatre Square", 1000, ["math"]);
  const b = problem(1, "B", "Spreadsheets", 1600);
  const solved = core.collectSolved([sub(a, 30), sub(a, 10), sub(b, 5, "WRONG_ANSWER")]);
  assert.deepEqual(keys(solved), ["1/A"]);
  assert.equal(solved[0].time, 10);
});

test("merges Div. 1 / Div. 2 copies and combines their tags", () => {
  const solved = core.collectSolved([
    sub(problem(1889, "A", "Shared", 1300, ["greedy"])),
    sub(problem(1890, "C", "Shared", 1300, ["greedy", "strings"])),
  ]);
  assert.equal(solved.length, 1);
  assert.deepEqual(solved[0].tags, ["greedy", "strings"]);
});

test("links the first accepted submission, in the contest it was made in", () => {
  const solved = core.collectSolved([
    sub(problem(1889, "A", "Shared", 1300), 30),
    sub(problem(1890, "C", "Shared", 1300), 20),
    sub(problem(1890, "C", "Shared", 1300), 10, "WRONG_ANSWER"),
  ]);
  assert.equal(core.submissionUrl(solved[0].submission), "/contest/1890/submission/20");
  assert.equal(core.submissionUrl({ id: 7, contestId: 100001 }), "/gym/100001/submission/7");
  assert.equal(core.submissionUrl({ id: 7, problemsetName: "acmsguru" }), "/problemsets/acmsguru/submission/99999/7");
});

test("keeps different problems that share a name", () => {
  const cases = [
    [problem(1946, "B", "Maximum Sum", 1100), problem(1832, "B", "Maximum Sum", 1100)],
    [problem(516, "E", "Drazil and His Happy Friends", 3100), problem(515, "B", "Drazil and His Happy Friends", 1300)],
    [problem(316, "G1", "Good Substrings", 1700), problem(316, "G2", "Good Substrings", 2200)],
    [problem(100001, "A", "Sum"), problem(100002, "A", "Sum")],
  ];
  for (const pair of cases) assert.equal(core.collectSolved(pair.map((p) => sub(p))).length, 2, pair[0].name);
});

test("hides problems I solved, including through the other division", () => {
  const theirs = [problem(1889, "A", "Shared", 1300), problem(1946, "B", "Maximum Sum", 1100)];
  const mine = [problem(1890, "C", "Shared", 1300), problem(1832, "B", "Maximum Sum", 1100)];
  assert.deepEqual(keys(core.withoutSolved(theirs, mine)), ["1946/B"]);
});

test("filters by all chosen tags and an inclusive rating range", () => {
  const list = [
    problem(1, "A", "a", 1500, ["dp", "trees"]),
    problem(2, "A", "b", 1800, ["dp"]),
    problem(3, "A", "c", null, ["dp", "trees"]),
  ];
  assert.deepEqual(keys(core.filterProblems(list, { tags: ["dp", "trees"] })), ["1/A", "3/A"]);
  assert.deepEqual(keys(core.filterProblems(list, { min: 1500, max: 1800 })), ["1/A", "2/A"]);
  assert.deepEqual(keys(core.filterProblems(list, { max: 1500 })), ["1/A"]);
  assert.equal(core.filterProblems(list).length, 3);
});

test("sorts unrated problems last in both rating orders", () => {
  const list = [problem(1, "A", "a", null), problem(2, "A", "b", 900), problem(3, "A", "c", 2000)].map((p) => ({ ...p, time: 0 }));
  assert.deepEqual(keys(core.sortProblems(list, "easiest")), ["2/A", "3/A", "1/A"]);
  assert.deepEqual(keys(core.sortProblems(list, "hardest")), ["3/A", "2/A", "1/A"]);
});

test("links contests, gyms and archive problem sets", () => {
  assert.equal(core.problemUrl(problem(1, "A", "a")), "/contest/1/problem/A");
  assert.equal(core.problemUrl(problem(100001, "B", "b")), "/gym/100001/problem/B");
  assert.equal(core.problemUrl({ problemsetName: "acmsguru", index: "100" }), "/problemsets/acmsguru/problem/99999/100");
});
