// Pure logic, no DOM and no network, so it can be tested with plain Node.
(() => {
  const GYM_START = 100000;

  function parseHandle(pathname) {
    const match = /^\/profile\/([^/]+)/.exec(pathname);
    return match ? decodeURIComponent(match[1]) : null;
  }

  function problemKey(p) {
    return `${p.contestId ?? p.problemsetName}/${p.index}`;
  }

  function problemUrl(p) {
    const index = encodeURIComponent(p.index);
    if (!p.contestId) return `/problemsets/${encodeURIComponent(p.problemsetName)}/problem/99999/${index}`;
    if (p.contestId >= GYM_START) return `/gym/${p.contestId}/problem/${index}`;
    return `/contest/${p.contestId}/problem/${index}`;
  }

  function submissionUrl({ id, contestId, problemsetName }) {
    if (!contestId) return `/problemsets/${encodeURIComponent(problemsetName)}/submission/99999/${id}`;
    return `/${contestId >= GYM_START ? "gym" : "contest"}/${contestId}/submission/${id}`;
  }

  // A problem shared by a Div. 1 and a Div. 2 round exists under two contest IDs,
  // which are almost always consecutive. Name and rating alone are not enough:
  // 1946B and 1832B are different problems, both "Maximum Sum", both rated 1100.
  // Rating still matters: 515B and 516E share a name but are easy/hard versions.
  function isSameProblem(a, b) {
    if (problemKey(a) === problemKey(b)) return true;
    if (a.name !== b.name || !a.contestId || !b.contestId) return false;
    if (a.contestId >= GYM_START || b.contestId >= GYM_START) return false;
    if (Math.abs(a.contestId - b.contestId) !== 1) return false;
    return !a.rating || !b.rating || a.rating === b.rating;
  }

  function groupByName(problems) {
    const groups = new Map();
    for (const p of problems) {
      if (!groups.has(p.name)) groups.set(p.name, []);
      groups.get(p.name).push(p);
    }
    return groups;
  }

  // Submissions from user.status -> one entry per solved problem.
  // `time` and `submission` describe the first accepted submission. The submission
  // keeps its own contest ID, which can be the other division's copy.
  function collectSolved(submissions) {
    const byName = new Map();
    for (const s of submissions) {
      if (s.verdict !== "OK") continue;
      const p = s.problem;
      const submission = { id: s.id, contestId: p.contestId, problemsetName: p.problemsetName };
      if (!byName.has(p.name)) byName.set(p.name, []);
      const group = byName.get(p.name);
      const known = group.find((q) => isSameProblem(q, p));
      if (known) {
        if (s.creationTimeSeconds < known.time) {
          known.time = s.creationTimeSeconds;
          known.submission = submission;
        }
        known.rating ??= p.rating ?? null;
        known.tags = [...new Set([...known.tags, ...p.tags])];
      } else {
        group.push({
          contestId: p.contestId,
          problemsetName: p.problemsetName,
          index: p.index,
          name: p.name,
          rating: p.rating ?? null,
          tags: [...p.tags],
          time: s.creationTimeSeconds,
          submission,
        });
      }
    }
    return [...byName.values()].flat();
  }

  function withoutSolved(problems, solvedByMe) {
    const mine = groupByName(solvedByMe);
    return problems.filter((p) => !(mine.get(p.name) ?? []).some((q) => isSameProblem(p, q)));
  }

  // Every chosen tag must be present. Unrated problems drop out once a bound is set.
  function filterProblems(problems, { tags = [], min = null, max = null } = {}) {
    return problems.filter((p) => {
      if (min !== null && !(p.rating >= min && p.rating !== null)) return false;
      if (max !== null && !(p.rating <= max && p.rating !== null)) return false;
      return tags.every((t) => p.tags.includes(t));
    });
  }

  const byNewest = (a, b) => b.time - a.time;
  const SORTS = {
    newest: byNewest,
    easiest: (a, b) => (a.rating ?? Infinity) - (b.rating ?? Infinity) || byNewest(a, b),
    hardest: (a, b) => (b.rating ?? -Infinity) - (a.rating ?? -Infinity) || byNewest(a, b),
  };

  function sortProblems(problems, order) {
    return [...problems].sort(SORTS[order]);
  }

  function countTags(problems) {
    const counts = new Map();
    for (const p of problems) for (const t of p.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    return counts;
  }

  const api = {
    parseHandle, problemKey, problemUrl, submissionUrl, isSameProblem,
    collectSolved, withoutSolved, filterProblems, sortProblems, countTags,
  };
  globalThis.CFTagLens = api;
  if (typeof module !== "undefined") module.exports = api;
})();
