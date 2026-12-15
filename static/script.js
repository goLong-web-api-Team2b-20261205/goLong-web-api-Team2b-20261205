const API_CONFIG = {
  // 別オリジンで配信する場合は、ブラウザから到達できるAPIのURLを指定します。
  baseUrl: "",
  listPath: "/api/v1/recipes",
  searchPath: "/api/v1/recipes/search",
  pageSize: 4,
};

const selectedIngredients = [];
let ingredientLabel;
let resolveIngredientInput;
let currentMode = "all"; // "all" または "search"
let currentPage = 1;
let totalPages = 1;
let loadVersion = 0;

const dom = {
  input: document.getElementById("ingredientInput"),
  addBtn: document.getElementById("addBtn"),
  quickList: document.getElementById("quickList"),
  chips: document.getElementById("chips"),
  searchBtn: document.getElementById("searchBtn"),
  allBtn: document.getElementById("allBtn"),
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

// #15 の画面からも同じ通信処理に検索条件とページ番号を渡せます。
async function fetchRecipes({
  mode,
  ingredients = [],
  page = 1,
  limit = API_CONFIG.pageSize,
  maxMissing,
  minIngredientUsageRate,
  sort,
}) {
  const path = mode === "search" ? API_CONFIG.searchPath : API_CONFIG.listPath;
  const url = new URL(path, API_CONFIG.baseUrl || window.location.origin);

  if (mode === "search") {
    for (const name of ingredients) {
      url.searchParams.append("ingredients", name);
    }
    if (maxMissing !== undefined && maxMissing !== null && maxMissing !== "") {
      url.searchParams.set("maxMissing", String(maxMissing));
    }
    if (
      minIngredientUsageRate !== undefined &&
      minIngredientUsageRate !== null &&
      minIngredientUsageRate !== ""
    ) {
      url.searchParams.set("minIngredientUsageRate", String(minIngredientUsageRate));
    }
    if (sort) {
      url.searchParams.set("sort", sort);
    }
  }
  url.searchParams.set("page", String(page));
  url.searchParams.set("limit", String(limit));

  const response = await fetch(url);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const error = new Error(body?.error || `HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function renderResults(list) {
  dom.results.className = "";
  dom.results.innerHTML = "";

  if (!list.length) {
    dom.results.className = "empty";
    dom.results.innerHTML =
      '<div class="big">🔎</div><strong>No matching recipes found</strong><p>Try adding more ingredients or click "Browse All Recipes".</p>';
    dom.paginationBar.hidden = true;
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
      currentMode === "search"
        ? `${recipe.matchedIngredients.length} matched`
        : recipe.category || "Recipe";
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

    if (currentMode === "search") {
      const matchLine = document.createElement("div");
      matchLine.className = "match-line";
      const rateLabel = document.createElement("span");
      rateLabel.textContent = "Ingredient usage rate";
      const rateValue = document.createElement("strong");
      rateValue.textContent = `${recipe.ingredientUsageRate}%`;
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
    detailBtn.textContent = "View Ingredients & Measurements";
    detailBtn.addEventListener("click", () => openDetail(recipe));

    body.append(detailBtn);
    card.append(visual, body);
    grid.append(card);
  });

  dom.results.append(grid);

  dom.paginationBar.hidden = totalPages <= 1;
  dom.pageLabel.textContent = `Page ${currentPage} / ${totalPages}`;
  dom.prevPageBtn.disabled = currentPage <= 1;
  dom.nextPageBtn.disabled = currentPage >= totalPages;
}

function openDetail(recipe) {
  dom.modalTitle.textContent = recipe.name;
  dom.modalSub.textContent = [recipe.country, recipe.category]
    .filter(Boolean)
    .join(" \u00b7 ");

  const existingImg = dom.modalBackdrop.querySelector(".modal-img");
  if (existingImg) existingImg.remove();
  if (recipe.imageUrl) {
    const img = document.createElement("img");
    img.className = "modal-img";
    img.src = recipe.imageUrl;
    img.alt = recipe.name;
    dom.modalSub.insertAdjacentElement("afterend", img);
  }

  dom.modalIngredients.innerHTML = "";
  const items = recipe.amounts?.length ? recipe.amounts : (recipe.ingredients ?? []);
  items.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    dom.modalIngredients.append(li);
  });

  dom.modalSteps.innerHTML = "";
  (recipe.steps ?? []).forEach((step) => {
    const li = document.createElement("li");
    li.textContent = step;
    dom.modalSteps.append(li);
  });

  dom.modalBackdrop.classList.add("open");
}

async function runLoad({ mode, page = 1 }) {
  // 古いリクエストの応答で最新の検索結果を上書きしないようにします。
  const version = ++loadVersion;
  dom.searchBtn.disabled = selectedIngredients.length === 0;
  dom.allBtn.disabled = true;
  hideStatus();

  try {
    const { data, meta } = await fetchRecipes({
      mode,
      ingredients: [...selectedIngredients],
      page,
    });
    if (version !== loadVersion) return;
    currentMode = mode;
    currentPage = meta.page;
    totalPages = meta.totalPages;
    dom.resultCount.textContent = `${meta.total} recipe(s) found`;
    renderResults(data);
  } catch (error) {
    if (version !== loadVersion) return;
    showStatus(`Failed to load recipes (${error.message}).`, "error");
    dom.paginationBar.hidden = true;
  } finally {
    if (version === loadVersion) {
      dom.searchBtn.disabled = selectedIngredients.length === 0;
      dom.allBtn.disabled = false;
    }
  }
}

dom.addBtn.addEventListener("click", () => addIngredient(dom.input.value));
dom.input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    addIngredient(dom.input.value);
  }
});
dom.quickList.addEventListener("click", (event) => {
  const btn = event.target.closest("button[data-name]");
  if (btn) {
    addIngredient(btn.dataset.name);
  }
});

dom.modalClose.addEventListener("click", () => dom.modalBackdrop.classList.remove("open"));
dom.modalBackdrop.addEventListener("click", (event) => {
  if (event.target === dom.modalBackdrop) dom.modalBackdrop.classList.remove("open");
});

dom.searchBtn.addEventListener("click", () => {
  if (!selectedIngredients.length) return;
  runLoad({ mode: "search", page: 1 });
});

dom.allBtn.addEventListener("click", () => {
  runLoad({ mode: "all", page: 1 });
});

dom.prevPageBtn.addEventListener("click", () => {
  if (currentPage > 1) {
    runLoad({ mode: currentMode, page: currentPage - 1 });
  }
});

dom.nextPageBtn.addEventListener("click", () => {
  if (currentPage < totalPages) {
    runLoad({ mode: currentMode, page: currentPage + 1 });
  }
});

// 既存のHTMLを変更せず、辞書を初期化してから一覧を表示します。
import("./recipe-labels.js").then((labels) => {
  ({ ingredientLabel, resolveIngredientInput } = labels);
  dom.input.placeholder = "例: 卵、tomato（1品ずつ）";
  renderChips();
  runLoad({ mode: "all", page: 1 });
}).catch(() => {
  showStatus("食材辞書を読み込めませんでした。ページを再読み込みしてください。", "error");
});
