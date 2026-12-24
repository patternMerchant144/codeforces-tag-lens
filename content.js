(() => {
  const core = globalThis.CFTagLens;
  const handle = core.parseHandle(location.pathname);
  if (!handle) return;

  const CACHE_MS = 15 * 60 * 1000;
  const CACHE_MAX_USERS = 6;
  const CACHE_VERSION = 2; // Bump when the shape of a solved problem changes.
  const API_GAP_MS = 2100; // Codeforces allows one call per two seconds.
  const PAGE_SIZE = 200;

  // ---------- data ----------

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let apiQueue = Promise.resolve();

  function callApi(user) {
    const result = apiQueue.then(() => requestSubmissions(user));
    apiQueue = result.catch(() => {}).then(() => sleep(API_GAP_MS));
    return result;
  }

  async function requestSubmissions(user, retry = true) {
    let body;
    try {
      const response = await fetch(`/api/user.status?handle=${encodeURIComponent(user)}`);
      body = await response.json();
    } catch {
      throw new Error("Couldn't reach the Codeforces API. Reload the page and try again.");
    }
    if (body.status === "OK") return body.result;
    if (retry && /limit exceeded/i.test(body.comment)) {
      await sleep(API_GAP_MS);
      return requestSubmissions(user, false);
    }
    throw new Error(body.comment || "The Codeforces API returned an error.");
  }

  const cacheKey = (user) => `solved:${user.toLowerCase()}`;

  async function readCache(user) {
    const key = cacheKey(user);
    const entry = (await chrome.storage.local.get(key))[key];
    return entry?.version === CACHE_VERSION && Date.now() - entry.savedAt < CACHE_MS ? entry : null;
  }

  async function writeCache(user, entry) {
    try {
      const all = await chrome.storage.local.get(null);
      const stale = Object.entries(all)
        .filter(([key]) => key.startsWith("solved:") && key !== cacheKey(user))
        .sort((a, b) => b[1].savedAt - a[1].savedAt)
        .slice(CACHE_MAX_USERS - 1)
        .map(([key]) => key);
      await chrome.storage.local.remove(stale);
      await chrome.storage.local.set({ [cacheKey(user)]: entry });
    } catch (error) {
      console.warn("CF Tag Lens: could not cache results", error);
    }
  }

  async function loadSolved(user, { fresh = false } = {}) {
    const cached = fresh ? null : await readCache(user);
    if (cached) return cached;
    const entry = { solved: core.collectSolved(await callApi(user)), savedAt: Date.now(), version: CACHE_VERSION };
    await writeCache(user, entry);
    return entry;
  }

  // ---------- view ----------

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  const state = {
    solved: null,
    mine: null, // null until "hide solved" is on and loaded
    tags: new Set(),
    shown: PAGE_SIZE,
  };

  const ui = {
    load: el("button", { type: "button", textContent: "Show solved problems" }),
    status: el("p", { className: "cftl-status" }),
    tags: el("div", { className: "cftl-tags" }),
    min: el("input", { type: "number", min: 800, max: 3500, step: 100, placeholder: "800" }),
    max: el("input", { type: "number", min: 800, max: 3500, step: 100, placeholder: "3500" }),
    sort: el(
      "select", {},
      el("option", { value: "newest", textContent: "Newest solve" }),
      el("option", { value: "easiest", textContent: "Easiest first" }),
      el("option", { value: "hardest", textContent: "Hardest first" }),
    ),
    hide: el("input", { type: "checkbox" }),
    me: el("input", { type: "text", placeholder: "your handle", spellcheck: false }),
    hideStatus: el("span", { className: "cftl-note" }),
    clear: el("button", { type: "button", textContent: "Clear filters" }),
    count: el("strong"),
    rows: el("tbody"),
    more: el("button", { type: "button", textContent: "Show more" }),
  };
  ui.status.setAttribute("role", "status");
  ui.me.setAttribute("aria-label", "Your Codeforces handle");

  const results = el(
    "div", { hidden: true },
    ui.tags,
    el(
      "div", { className: "cftl-controls" },
      el("label", {}, "Rating from ", ui.min),
      el("label", {}, "to ", ui.max),
      el("label", {}, "Sort ", ui.sort),
      ui.clear,
    ),
    el(
      "div", { className: "cftl-controls" },
      el("label", {}, ui.hide, " Hide problems solved by"),
      ui.me,
      ui.hideStatus,
    ),
    el("p", {}, ui.count),
    el("div", { className: "cftl-table" }, el(
      "table", {},
      el("thead", {}, el("tr", {}, ...["Problem", "Submission", "Rating", "Tags", "Solved"].map((t) => el("th", { textContent: t, scope: "col" })))),
      ui.rows,
    )),
    ui.more,
  );

  const panel = el(
    "section", { className: "cftl" },
    el("header", {}, el("h3", { textContent: "Solved problems by tag" }), ui.load),
    ui.status,
    results,
  );

  function readRating(input) {
    return input.value === "" || Number.isNaN(input.valueAsNumber) ? null : input.valueAsNumber;
  }

  function render() {
    if (!state.solved) return;
    const pool = state.mine ? core.withoutSolved(state.solved, state.mine) : state.solved;
    const range = { min: readRating(ui.min), max: readRating(ui.max) };
    const matches = core.filterProblems(pool, { ...range, tags: [...state.tags] });

    renderTags(core.countTags(matches));

    ui.count.textContent = `${matches.length} of ${state.solved.length} solved problems`;
    ui.rows.replaceChildren(...core.sortProblems(matches, ui.sort.value).slice(0, state.shown).map(renderRow));
    if (!matches.length) {
      ui.rows.append(el("tr", {}, el("td", { colSpan: 5, textContent: "No solved problems match these filters." })));
    }
    ui.more.hidden = matches.length <= state.shown;
  }

  // Counts show how many problems remain if that tag is added to the current filters.
  // Buttons are updated in place so that keyboard focus survives a click.
  function renderTags(counts) {
    for (const button of ui.tags.children) {
      const tag = button.dataset.tag;
      const count = counts.get(tag) ?? 0;
      const active = state.tags.has(tag);
      button.textContent = `${tag} ${count}`;
      button.setAttribute("aria-pressed", active);
      button.disabled = !active && count === 0;
    }
  }

  function buildTags() {
    const counts = core.countTags(state.solved);
    for (const tag of state.tags) if (!counts.has(tag)) state.tags.delete(tag);
    const sorted = [...counts].sort((a, b) => b[1] - a[1]);
    ui.tags.replaceChildren(...sorted.map(([tag]) => {
      const button = el("button", { type: "button" });
      button.dataset.tag = tag;
      return button;
    }));
  }

  function renderRow(p) {
    const id = `${p.contestId ?? p.problemsetName}${p.contestId ? "" : " "}${p.index}`;
    const link = el("a", { href: core.problemUrl(p), target: "_blank", rel: "noopener", textContent: `${id} · ${p.name}` });
    const code = el("a", { href: core.submissionUrl(p.submission), target: "_blank", rel: "noopener", textContent: "View code" });
    return el(
      "tr", {},
      el("td", {}, link),
      el("td", {}, code),
      el("td", { textContent: p.rating ?? "–" }),
      el("td", { textContent: p.tags.join(", ") || "–" }),
      el("td", { textContent: new Date(p.time * 1000).toLocaleDateString() }),
    );
  }

  // ---------- behaviour ----------

  async function showSolved(fresh) {
    ui.load.disabled = true;
    ui.status.textContent = `Loading ${handle}'s submissions. This can take a few seconds for very active users.`;
    try {
      const entry = await loadSolved(handle, { fresh });
      state.solved = entry.solved;
      ui.status.textContent = `Updated ${new Date(entry.savedAt).toLocaleTimeString()}.`;
      ui.load.textContent = "Refresh";
      results.hidden = false;
      buildTags();
      render();
    } catch (error) {
      ui.status.textContent = error.message;
    } finally {
      ui.load.disabled = false;
    }
  }

  let hideRequest = 0;
  async function updateHidden() {
    const request = ++hideRequest; // a newer change makes this one obsolete
    const me = ui.me.value.trim();
    state.mine = null;
    ui.hideStatus.textContent = "";
    if (ui.hide.checked && !me) ui.hideStatus.textContent = "Enter your handle.";
    if (ui.hide.checked && me) {
      ui.hideStatus.textContent = "Loading…";
      try {
        const { solved } = await loadSolved(me);
        if (request !== hideRequest) return;
        state.mine = solved;
        ui.hideStatus.textContent = "";
        chrome.storage.local.set({ me });
      } catch (error) {
        if (request !== hideRequest) return;
        ui.hideStatus.textContent = error.message;
      }
    }
    resetAndRender();
  }

  function resetAndRender() {
    state.shown = PAGE_SIZE;
    render();
  }

  ui.load.addEventListener("click", () => showSolved(state.solved !== null));
  ui.tags.addEventListener("click", (event) => {
    const tag = event.target.closest("button")?.dataset.tag;
    if (!tag) return;
    if (!state.tags.delete(tag)) state.tags.add(tag);
    resetAndRender();
  });
  for (const input of [ui.min, ui.max]) input.addEventListener("input", resetAndRender);
  ui.sort.addEventListener("change", resetAndRender);
  ui.hide.addEventListener("change", updateHidden);
  ui.me.addEventListener("change", updateHidden);
  ui.clear.addEventListener("click", () => {
    state.tags.clear();
    ui.min.value = ui.max.value = "";
    ui.hide.checked = false;
    updateHidden();
  });
  ui.more.addEventListener("click", () => {
    state.shown += PAGE_SIZE;
    render();
  });

  function loggedInHandle() {
    const link = document.querySelector('#header .lang-chooser a[href^="/profile/"]');
    return link && core.parseHandle(new URL(link.href).pathname);
  }

  function mount() {
    const content = document.querySelector("#pageContent");
    const profileBox = content?.querySelector(".userbox")?.closest(".roundbox");
    if (profileBox) profileBox.after(panel);
    else (content ?? document.body).append(panel);
  }

  async function start() {
    mount();
    ui.me.value = loggedInHandle() ?? (await chrome.storage.local.get("me")).me ?? "";
    if (await readCache(handle)) showSolved(false);
  }

  start();
})();
