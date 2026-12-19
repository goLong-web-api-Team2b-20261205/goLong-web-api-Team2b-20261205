import { setupIngredientSuggestions } from "./ingredient-suggestions.js";

const API_CONFIG = {
  // 別オリジンで配信する場合は、ブラウザから到達できるAPIのURLを指定します。
  baseUrl: "",
  listPath: "/api/v1/recipes",
  searchPath: "/api/v1/recipes/search",
  statsPath: "/api/v1/recipes/stats",
  suggestionsPath: "/api/v1/ingredients/suggestions",
  pageSize: 4,
};

const selectedIngredients = [];
let ingredientLabel;
let resolveIngredientInput;
// 編集中のチップと、ページ移動で使う送信済みの条件を分けます。
let submittedQuery = { mode: "all" };
let currentPage = 1;
let totalPages = 0;
let loadVersion = 0;
let detailRequest;
let detailTrigger;

const dom = {
  input: document.getElementById("ingredientInput"),
  addBtn: document.getElementById("addBtn"),
  quickList: document.getElementById("quickList"),
  chips: document.getElementById("chips"),
  searchBtn: document.getElementById("searchBtn"),
  allBtn: document.getElementById("allBtn"),
  searchOptions: document.createElement("div"),
  maxMissing: document.createElement("input"),
  minIngredientUsageRate: document.createElement("input"),
  sortSelect: document.getElementById("sortSelect"),
  resultCount: document.getElementById("resultCount"),
  statusBox: document.getElementById("status"),
  results: document.getElementById("results"),
  paginationBar: document.getElementById("paginationBar"),
  prevPageBtn: document.getElementById("prevPageBtn"),
  nextPageBtn: document.getElementById("nextPageBtn"),
  pageLabel: document.getElementById("pageLabel"),
  modalBackdrop: document.getElementById("modalBackdrop"),
  modalClose: document.getElementById("modalClose"),
  modalTitle: document.getElementById("modalTitle"),
  modalSub: document.getElementById("modalSub"),
  modalIngredients: document.getElementById("modalIngredients"),
  modalSteps: document.getElementById("modalSteps"),
};

// 既存の並べ替え欄を使い、絞り込み欄は検索結果の上に追加します。
function setupSearchOptions() {
  dom.sortSelect.replaceChildren(
    new Option("食材活用率が高い順", "usageRate"),
    new Option("不足食材が少ない順", "missingCount")
  );
  dom.sortSelect.labels[0].hidden = true;
  dom.resultCount.setAttribute("aria-live", "polite");

  const row = document.createElement("div");
  row.className = "chips";
  for (const [input, id, text] of [
    [dom.maxMissing, "maxMissing", "不足食材数の上限（種類）"],
    [dom.minIngredientUsageRate, "minIngredientUsageRate", "食材活用率の下限（%）"],
  ]) {
    const label = document.createElement("label");
    label.className = "sort-label";
    input.id = id;
    // 指数表記や小数点の位置も検証できるよう、入力した文字列をそのまま受け取ります。
    input.type = "text";
    input.inputMode = input === dom.maxMissing ? "numeric" : "decimal";
    input.addEventListener("input", () => input.setCustomValidity(""));
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) input.blur();
    });
    input.placeholder = "指定なし";
    input.className = "ingredient-input";
    label.append(text, document.createElement("br"), input);
    row.append(label);
  }
  dom.searchOptions.id = "searchOptions";
  dom.searchOptions.hidden = true;
  dom.searchOptions.append(row);
  dom.statusBox.before(dom.searchOptions);
}

// pagination-bar の display: flex が hidden を上書きしないよう、表示時だけ適用します。
function showPagination(visible) {
  dom.paginationBar.hidden = !visible;
  dom.paginationBar.classList.toggle("pagination-bar", visible);
}

setupSearchOptions();
showPagination(false);
const searchStats = createSearchStats();

//注：選択中の食材チップを描画します
function renderChips() {
  dom.chips.innerHTML = "";
  selectedIngredients.forEach((name, index) => {
    const chip = document.createElement("span");
    chip.className = "chip";
    const label = ingredientLabel(name);
    chip.append(document.createTextNode(label));

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.textContent = "\u00d7";
    removeBtn.setAttribute("aria-label", `${label}を削除`);
    removeBtn.addEventListener("click", () => {
      selectedIngredients.splice(index, 1);
      renderChips();
    });

    chip.append(removeBtn);
    dom.chips.append(chip);
  });
  dom.searchBtn.disabled = selectedIngredients.length === 0;
}

//注：入力欄や候補ボタン（Egg / onion など）から食材を追加します
function addIngredient(rawValue) {
  if (!resolveIngredientInput) return;
  closeSuggestions();
  const resolved = resolveIngredientInput(rawValue);
  if (resolved.kind === "empty") return;
  if (resolved.kind === "ambiguous") {
    const names = resolved.candidates.map((key) => `${ingredientLabel(key)} [${key}]`);
    showStatus(`食材を特定できません。候補の英語名を入力してください: ${names.join("、")}`, "error");
    return;
  }
  if (resolved.kind === "unknownJapanese") {
    showStatus("辞書にない食材です。英語名で入力してください。", "error");
    return;
  }
  if (!selectedIngredients.includes(resolved.key)) {
    selectedIngredients.push(resolved.key);
  }
  hideStatus();

  dom.input.value = "";
  renderChips();
  dom.input.focus();
}

function showStatus(message, type = "info") {
  dom.statusBox.textContent = message;
  dom.statusBox.className = `status show ${type}`;
}

function hideStatus() {
  dom.statusBox.className = "status";
  dom.statusBox.textContent = "";
}

// 検索と内訳に同じ条件を送ります。空欄は省略し、0 は有効な値として扱います。
function matchParams({ ingredients, maxMissing, minIngredientUsageRate }) {
  const params = new URLSearchParams();
  for (const name of ingredients) params.append("ingredients", name);
  for (const [key, value] of Object.entries({ maxMissing, minIngredientUsageRate })) {
    if (value != null && value !== "") params.set(key, String(value));
  }
  return params;
}

async function fetchRecipes(query) {
  const { mode, page = 1, limit = API_CONFIG.pageSize, sort } = query;
  const path = mode === "search" ? API_CONFIG.searchPath : API_CONFIG.listPath;
  const url = new URL(path, API_CONFIG.baseUrl || window.location.origin);

  if (mode === "search") {
    url.search = matchParams(query).toString();
    if (sort) {
      url.searchParams.set("sort", sort);
    }
  }
  url.searchParams.set("page", String(page));
  url.searchParams.set("limit", String(limit));

  return fetchJSON(url);
}

function fetchRecipeDetail(id, signal) {
  const path = `${API_CONFIG.listPath}/${encodeURIComponent(id)}`;
  return fetchJSON(new URL(path, API_CONFIG.baseUrl || window.location.origin), signal);
}

async function fetchJSON(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = new Error(body?.error || `HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function renderResults(list, mode) {
  dom.results.className = "";
  dom.results.innerHTML = "";

  if (!list.length) {
    dom.results.className = "empty";
    dom.results.innerHTML =
      '<div class="big">🔎</div><strong>条件に合うレシピがありません</strong><p>食材や絞り込み条件を変えて、もう一度検索してください。</p>';
    return;
  }

  const grid = document.createElement("div");
  grid.className = "cards";

  list.forEach((recipe) => {
    const card = document.createElement("article");
    card.className = "recipe-card";

    const visual = document.createElement("div");
    visual.className = "food-visual";

    if (recipe.imageUrl) {
      const img = document.createElement("img");
      img.src = recipe.imageUrl;
      img.alt = recipe.name;
      img.loading = "lazy";
      visual.append(img);
    } else {
      const emoji = document.createElement("span");
      emoji.className = "emoji";
      emoji.textContent = "🍽️";
      visual.append(emoji);
    }

    const tag = document.createElement("span");
    tag.className = "food-tag";
    tag.textContent =
      mode === "search"
        ? `${recipe.matchedIngredients.length}種類の食材が一致`
        : recipe.category || "レシピ";
    visual.append(tag);

    const body = document.createElement("div");
    body.className = "card-body";

    const title = document.createElement("h3");
    title.className = "card-title";
    title.textContent = recipe.name;

    const meta = document.createElement("div");
    meta.className = "meta";
    const metaParts = [recipe.country, recipe.category].filter(Boolean);
    meta.textContent = metaParts.join(" \u00b7 ");

    body.append(title, meta);

    if (mode === "search") {
      const matchLine = document.createElement("div");
      matchLine.className = "match-line";
      const rateLabel = document.createElement("span");
      rateLabel.textContent = "食材活用率";
      const rateValue = document.createElement("strong");
      rateValue.textContent = `${Number(recipe.ingredientUsageRate.toFixed(1))}%`;
      matchLine.append(rateLabel, rateValue);

      const progress = document.createElement("div");
      progress.className = "progress";
      const bar = document.createElement("span");
      bar.style.width = `${recipe.ingredientUsageRate}%`;
      progress.append(bar);

      const matched = document.createElement("p");
      matched.className = "missing";
      matched.textContent = `一致食材: ${recipe.matchedIngredients.map(ingredientLabel).join("、")}`;

      const missing = document.createElement("p");
      missing.className = "missing";
      missing.textContent = recipe.missingIngredients.length
        ? `不足食材: ${recipe.missingIngredients.map(ingredientLabel).join("、")}`
        : "不足食材なし";

      body.append(matchLine, progress, matched, missing);
    }

    const detailBtn = document.createElement("button");
    detailBtn.className = "detail-btn";
    detailBtn.type = "button";
    detailBtn.textContent = "材料・分量・作り方を見る";
    detailBtn.addEventListener("click", () => openDetail(recipe, detailBtn));

    body.append(detailBtn);
    card.append(visual, body);
    grid.append(card);
  });

  dom.results.append(grid);
}

function renderPagination(meta, count) {
  currentPage = meta.page;
  totalPages = meta.totalPages;
  if (submittedQuery.mode === "search") {
    const names = document.createElement("strong");
    names.className = "searched-ingredients";
    names.textContent = submittedQuery.ingredients.map(ingredientLabel).join("、");
    dom.resultCount.replaceChildren("検索した食材：", names);
  } else {
    const start = (meta.page - 1) * meta.limit + 1;
    const range = count > 1 ? `${start}〜${start + count - 1}` : start;
    dom.resultCount.textContent = count ? `全${meta.total}件中 ${range}件目を表示` : `全${meta.total}件`;
  }
  showPagination(totalPages > 1);
  dom.pageLabel.textContent = totalPages ? `${currentPage} / ${totalPages} ページ` : "";
  dom.prevPageBtn.disabled = currentPage <= 1;
  dom.nextPageBtn.disabled = currentPage >= totalPages;
}

function renderDetail(recipe) {
  dom.modalTitle.textContent = recipe.name;
  dom.modalSub.textContent = [recipe.country, recipe.category]
    .filter(Boolean)
    .join(" \u00b7 ");

  if (recipe.imageUrl) {
    const img = document.createElement("img");
    img.className = "modal-img";
    img.src = recipe.imageUrl;
    img.alt = recipe.name;
    dom.modalSub.insertAdjacentElement("afterend", img);
  }

  const items = recipe.ingredientDetails?.length
    ? recipe.ingredientDetails
    : (recipe.ingredients ?? []).map((name) => ({ name }));
  for (const { name, amount } of items) {
    const li = document.createElement("li");
    const label = ingredientLabel(name);
    const ingredient = label === name ? name : `${label} (${name})`;
    li.textContent = [ingredient, amount?.trim()].filter(Boolean).join(" — ");
    dom.modalIngredients.append(li);
  }

  // 原文に「Step 1」「1.」などがある場合、リストの連番を重ねない。
  const instructions = recipe.instructions?.trim() ?? "";
  const numbered = /^(?:step[ \t]+\d+\b|\d+(?:[.)]|[ \t]*$))/im.test(instructions);
  dom.modalSteps.style.listStyleType = numbered ? "none" : "";
  for (const step of instructions.split(/\r\n?|\n/)) {
    if (!step.trim()) continue;
    const li = document.createElement("li");
    li.textContent = step.trim();
    dom.modalSteps.append(li);
  }
  for (const heading of dom.modalBackdrop.querySelectorAll("h3")) heading.hidden = false;
}

async function openDetail(card, trigger) {
  // 一覧と検索結果のカードには分量・作り方がないので、開いた料理だけ取得します。
  detailRequest?.abort();
  const request = new AbortController();
  detailRequest = request;
  detailTrigger = trigger;
  dom.modalBackdrop.querySelector(".modal-img")?.remove();
  dom.modalIngredients.replaceChildren();
  dom.modalSteps.replaceChildren();
  for (const heading of dom.modalBackdrop.querySelectorAll("h3")) heading.hidden = true;
  dom.modalTitle.textContent = card.name;
  dom.modalSub.setAttribute("aria-live", "polite");
  dom.modalSub.textContent = "レシピを読み込んでいます…";
  dom.modalBackdrop.classList.add("open");
  dom.modalBackdrop.querySelector(".modal").scrollTop = 0;
  dom.modalClose.focus({ preventScroll: true });

  try {
    const recipe = await fetchRecipeDetail(card.id, request.signal);
    if (request.signal.aborted) return;
    renderDetail(recipe);
  } catch (error) {
    if (request.signal.aborted) return;
    dom.modalSub.textContent = error.status === 404
      ? "レシピが見つかりません。"
      : "詳細を取得できませんでした。閉じてからもう一度お試しください。";
  }
}

function closeDetail() {
  detailRequest?.abort();
  detailRequest = null;
  dom.modalBackdrop.classList.remove("open");
  detailTrigger?.focus({ preventScroll: true });
  detailTrigger = null;
}

async function runLoad(query, page = 1) {
  // 古いリクエストの応答で最新の検索結果を上書きしないようにします。
  const version = ++loadVersion;
  submittedQuery = query;
  searchStats.prepare(query);
  dom.searchOptions.hidden = query.mode !== "search";
  dom.sortSelect.labels[0].hidden = query.mode !== "search";
  dom.prevPageBtn.disabled = true;
  dom.nextPageBtn.disabled = true;
  dom.results.setAttribute("aria-busy", "true");
  hideStatus();
  // 入力エラーと干渉しないよう、件数欄とページ操作の位置で読み込みを知らせます。
  dom.resultCount.textContent = "レシピを読み込んでいます…";
  if (!dom.paginationBar.hidden) dom.pageLabel.textContent = `${page}ページ目を読み込み中…`;

  try {
    const { data, meta } = await fetchRecipes({ ...query, page });
    if (version !== loadVersion) return;
    renderResults(data, query.mode);
    renderPagination(meta, data.length);
    searchStats.panel.hidden = query.mode !== "search";
  } catch (error) {
    if (version !== loadVersion) return;
    searchStats.panel.hidden = true;
    let message = "レシピを取得できませんでした。時間をおいてもう一度お試しください。";
    if (error.status === 400) {
      message = /[ぁ-んァ-ン一-龯]/.test(error.message) ? error.message : "入力内容を確認してください。";
    }
    showStatus(message, "error");
    dom.results.replaceChildren();
    dom.resultCount.textContent = "";
    dom.pageLabel.textContent = "";
    showPagination(false);
  } finally {
    if (version === loadVersion) dom.results.removeAttribute("aria-busy");
  }
}

function isValidMaxMissing(value) {
  if (value === "") return true;
  if (!/^[+-]?[0-9]+$/.test(value)) return false;
  // Go の strconv.Atoi と同じく、64ビット環境の int の上限を超える値は拒否します。
  const count = BigInt(value);
  return count >= 0n && count <= 9223372036854775807n;
}

function isValidUsageRate(value) {
  if (value === "") return true;
  if (!/^[0-9]+(?:\.[0-9]+)?$/.test(value)) return false;
  // 100 をわずかに超える小数が丸められないよう、整数部と小数部を別々に確認します。
  const [whole, fraction = ""] = value.split(".");
  const integer = Number(whole);
  return integer < 100 || (integer === 100 && !/[1-9]/.test(fraction));
}

function searchFromFirstPage(ingredients) {
  if (!ingredients.length) return;
  dom.maxMissing.setCustomValidity(
    isValidMaxMissing(dom.maxMissing.value) ? "" : "不足食材数は 3 など、0以上の整数で入力してください。指数表記は使えません。"
  );
  dom.minIngredientUsageRate.setCustomValidity(
    isValidUsageRate(dom.minIngredientUsageRate.value) ? "" : "食材活用率は 50.5 など、0〜100の数値で入力してください。指数表記は使えません。"
  );
  if (!dom.maxMissing.reportValidity() || !dom.minIngredientUsageRate.reportValidity()) return;

  runLoad({
    mode: "search",
    ingredients: [...ingredients],
    maxMissing: dom.maxMissing.value,
    minIngredientUsageRate: dom.minIngredientUsageRate.value,
    sort: dom.sortSelect.value,
  });
}

const closeSuggestions = setupIngredientSuggestions({
  input: dom.input,
  list: document.getElementById("ingredientSuggestions"),
  status: document.getElementById("suggestionStatus"),
  selectedIngredients,
  addIngredient,
  fetchSuggestions(query, signal) {
    const url = new URL(API_CONFIG.suggestionsPath, API_CONFIG.baseUrl || window.location.origin);
    url.searchParams.set("q", query);
    return fetchJSON(url, signal);
  },
});

dom.addBtn.addEventListener("click", () => addIngredient(dom.input.value));
dom.quickList.addEventListener("click", (event) => {
  const btn = event.target.closest("button[data-name]");
  if (btn) {
    addIngredient(btn.dataset.name);
  }
});

dom.modalClose.addEventListener("click", closeDetail);
dom.modalBackdrop.addEventListener("click", (event) => {
  if (event.target === dom.modalBackdrop) closeDetail();
});
dom.modalBackdrop.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeDetail();
});

dom.searchBtn.addEventListener("click", () => {
  searchFromFirstPage(selectedIngredients);
});

for (const control of [dom.maxMissing, dom.minIngredientUsageRate, dom.sortSelect]) {
  control.addEventListener("change", () => {
    if (submittedQuery.mode === "search") searchFromFirstPage(submittedQuery.ingredients);
  });
}

dom.allBtn.addEventListener("click", () => {
  dom.maxMissing.value = "";
  dom.minIngredientUsageRate.value = "";
  dom.sortSelect.value = "usageRate";
  runLoad({ mode: "all" });
});

dom.prevPageBtn.addEventListener("click", () => {
  if (currentPage > 1) {
    runLoad(submittedQuery, currentPage - 1);
  }
});

dom.nextPageBtn.addEventListener("click", () => {
  if (currentPage < totalPages) {
    runLoad(submittedQuery, currentPage + 1);
  }
});

// 辞書を初期化してから一覧を表示します。
import("./recipe-labels.js").then((labels) => {
  ({ ingredientLabel, resolveIngredientInput } = labels);
  dom.input.placeholder = "卵やトマトなどを1品ずつ入力";
  renderChips();
  runLoad({ mode: "all" });
}).catch(() => {
  showStatus("食材辞書を読み込めませんでした。ページを再読み込みしてください。", "error");
});

// 内訳は絞り込み後の全件が対象です。並べ替えやページ移動では再取得しません。
function createSearchStats() {
  const panel = document.createElement("details");
  panel.className = "search-stats";
  panel.lang = "ja";
  panel.hidden = true;
  const summary = document.createElement("summary");
  const total = document.createElement("span");
  summary.append("検索結果の内訳", total);
  const body = document.createElement("div");
  body.className = "stats-body";
  body.setAttribute("aria-live", "polite");
  panel.append(summary, body);
  dom.results.before(panel);

  let currentKey = "";
  let request;

  function prepare(query) {
    const key = query.mode === "search" ? matchParams(query).toString() : "";
    if (currentKey === key) return;
    currentKey = key;
    request?.abort();
    panel.hidden = true;
    if (!key) {
      panel.open = false;
      return;
    }
    const url = new URL(API_CONFIG.statsPath, API_CONFIG.baseUrl || window.location.origin);
    url.search = key;
    load(url);
  }

  async function load(url) {
    request = new AbortController();
    const { signal } = request;
    total.textContent = "";
    body.replaceChildren("内訳を読み込んでいます…");
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const stats = await response.json();
      if (signal.aborted) return;
      renderSearchStats(body, stats);
      total.textContent = `全${stats.matchedRecipes}件`;
    } catch {
      if (signal.aborted) return;
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = "再試行";
      retry.addEventListener("click", () => load(url));
      body.replaceChildren("内訳を取得できませんでした。", retry);
    }
  }
  return { panel, prepare };
}

function renderSearchStats(body, { matchedRecipes, byMissingCount, byIngredientUsageRate }) {
  if (matchedRecipes === 0) {
    body.replaceChildren("現在の検索条件に一致するレシピはありません。");
    return;
  }
  const missing = ["なし", "1種類", "2種類", "3種類"].map((label, n) =>
    [label, byMissingCount[n] ?? 0]
  );
  const upToThree = missing.reduce((sum, [, count]) => sum + count, 0);
  missing.push(["4種類以上", matchedRecipes - upToThree]);

  // 活用率はカードと同じ小数第1位まで表示します。
  const rates = Object.entries(byIngredientUsageRate)
    .sort(([a], [b]) => Number(b) - Number(a))
    .map(([rate, count]) => [`${Number(Number(rate).toFixed(1))}%`, count]);
  const charts = document.createElement("div");
  charts.className = "stats-charts";
  const usage = statsChart("食材活用率", rates, matchedRecipes);
  const note = document.createElement("p");
  note.textContent = "活用率は入力した食材のうち、料理に使える割合です。100%でもほかの食材が必要な場合があります。";
  usage.append(note);
  charts.append(statsChart("不足食材数", missing, matchedRecipes), usage);
  body.replaceChildren(charts);
}

function statsChart(title, rows, total) {
  const group = document.createElement("section");
  const heading = document.createElement("h3");
  heading.textContent = title;
  const list = document.createElement("dl");
  for (const [label, count] of rows) {
    const term = document.createElement("dt");
    term.textContent = label;
    const value = document.createElement("dd");
    value.textContent = `${count}件`;
    value.style.setProperty("--share", `${count / total * 100}%`);
    list.append(term, value);
  }
  group.append(heading, list);
  return group;
}
