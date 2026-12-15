//注：Goバックエンドのルーティングやクエリパラメータ名は handler.go / search_handler.go に合わせて変更してください
const API_CONFIG = {
  useMockData: true, //注：API実装前や確認中は true、Go APIと接続する際は false に変更してください
  loadMockOnStart: true, //注：画面を開いた直後にモック一覧を表示したい場合は true、初期空表示にしたい場合は false にしてください
  baseUrl: "", //注：main.go で static を同一配信する場合は ""、別ポートなら "http://localhost:8080" にしてください
  listPath: "/api/v1/recipes", //注：handler.go の一覧エンドポイントに合わせて変更してください
  detailPath: "/api/v1/recipes", //注：handler.go の詳細エンドポイント（/api/v1/recipes/{id}）に合わせて変更してください
  searchPath: "/api/v1/recipes/search", //注：search_handler.go の検索ルートが決まったら変更してください
  useBackendSearch: false, //注：検索APIが実装されたら true に変更してください
  ingredientsParam: "ingredients", //注：検索APIのクエリパラメータ名に合わせて変更してください
  pageParam: "page", //注：pagination.go のクエリキーに合わせて変更してください
  pageSize: 4, //注：1ページあたりの表示件数は必要に応じて変更してください
};

//注：search.go の複数形→単数形ルールに合わせて必要に応じて追加・変更してください
const SINGULAR_MAP = {
  eggs: "egg",
  onions: "onion",
  tomatoes: "tomato",
  lemons: "lemon",
  carrots: "carrot",
  "chicken breasts": "chicken breast",
  cloves: "clove",
  buns: "bun",
};

//注：API実装前の画面確認用モックデータです。Go API接続時は useMockData: false にしてください
const SAMPLE_RECIPES = [
  {
    id: "101",
    name: "Stir-Fried Tomato and Egg",
    emoji: "🍅",
    imageUrl: "",
    country: "China",
    category: "Stir-Fry",
    time: 10,
    ingredients: ["tomato", "egg", "onion"],
    amounts: ["1 tomato", "2 eggs", "1/4 onion", "Pinch of salt and pepper"],
    steps: [
      "Chop the tomato and onion into bite-sized pieces.",
      "Beat the eggs, scramble lightly in a skillet, and set aside.",
      "Stir-fry the onion and tomato, return the eggs, and season to taste."
    ]
  },
  {
    id: "102",
    name: "Hearty Vegetable Curry",
    emoji: "🍛",
    imageUrl: "",
    country: "India",
    category: "Curry",
    time: 30,
    ingredients: ["potato", "carrot", "onion"],
    amounts: ["2 potatoes", "1/2 carrot", "1 onion", "Curry roux or spices", "150g meat (optional)"],
    steps: [
      "Cut vegetables and meat into bite-sized pieces.",
      "Saute ingredients in a pot, add water, and simmer until tender.",
      "Stir in curry roux or spices and simmer gently until thickened."
    ]
  },
  {
    id: "103",
    name: "Fluffy Tomato Omelet",
    emoji: "🍳",
    imageUrl: "",
    country: "Western",
    category: "Egg Dish",
    time: 12,
    ingredients: ["egg", "tomato"],
    amounts: ["2 eggs", "1/2 tomato", "1 tbsp milk", "Pinch of salt and pepper"],
    steps: [
      "Dice the tomato finely.",
      "Whisk eggs with milk, salt, and pepper.",
      "Cook in a pan and fold in the tomato before serving."
    ]
  },
  {
    id: "104",
    name: "Steamed Chicken and Cabbage",
    emoji: "🥬",
    imageUrl: "",
    country: "Japan",
    category: "Steamed",
    time: 20,
    ingredients: ["chicken", "cabbage", "onion"],
    amounts: ["200g chicken", "1/4 cabbage", "1/2 onion", "1 tbsp cooking wine or broth", "Pinch of salt"],
    steps: [
      "Slice the chicken and vegetables into easy-to-eat pieces.",
      "Layer ingredients and seasoning in a pot, cover, and steam.",
      "Check that the chicken is cooked through before plating."
    ]
  },
  {
    id: "105",
    name: "Savory Pork and Cabbage Stir-Fry",
    emoji: "🥘",
    imageUrl: "",
    country: "Asia",
    category: "Stir-Fry",
    time: 15,
    ingredients: ["pork", "cabbage", "carrot"],
    amounts: ["150g pork", "1/4 cabbage", "1/3 carrot", "1 tbsp soy sauce"],
    steps: [
      "Cut the pork, cabbage, and carrot into bite-sized pieces.",
      "Stir-fry the pork first, then add the vegetables.",
      "Season with soy sauce and toss well."
    ]
  },
  {
    id: "106",
    name: "Potato, Egg, and Carrot Salad",
    emoji: "🥔",
    imageUrl: "",
    country: "Western",
    category: "Salad",
    time: 20,
    ingredients: ["potato", "egg", "carrot"],
    amounts: ["2 potatoes", "1 egg", "1/3 carrot", "Mayonnaise to taste"],
    steps: [
      "Boil the potato and carrot until tender.",
      "Hard-boil and peel the egg, then mash coarsely.",
      "Combine all ingredients and mix with mayonnaise."
    ]
  }
];

const selectedIngredients = [];
let currentResults = [];
let currentMode = "all"; // "all" または "search"
let currentPage = 1;
let totalPages = 1;

const dom = {
  input: document.getElementById("ingredientInput"),
  addBtn: document.getElementById("addBtn"),
  quickList: document.getElementById("quickList"),
  chips: document.getElementById("chips"),
  searchBtn: document.getElementById("searchBtn"),
  allBtn: document.getElementById("allBtn"),
  resultCount: document.getElementById("resultCount"),
  sortSelect: document.getElementById("sortSelect"),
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

//注：食材名の表記ゆれ（大文字小文字・空白・複数形）を揃える関数です
function normalizeIngredient(raw) {
  const cleaned = String(raw ?? "").trim().replace(/[,、，]/g, "").toLowerCase();
  return SINGULAR_MAP[cleaned] ?? cleaned;
}

//注：選択中の食材チップを描画します
function renderChips() {
  dom.chips.innerHTML = "";
  selectedIngredients.forEach((name, index) => {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.append(document.createTextNode(name));

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.textContent = "\u00d7";
    removeBtn.setAttribute("aria-label", `Remove ${name}`);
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
  const cleaned = String(rawValue ?? "").trim().replace(/[,、，]/g, "");
  if (!cleaned) return;

  const targetKey = normalizeIngredient(cleaned);
  const alreadyAdded = selectedIngredients.some(
    (item) => normalizeIngredient(item) === targetKey
  );
  if (!alreadyAdded) {
    selectedIngredients.push(cleaned);
  }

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

//注：APIレスポンスやモックデータの構造を画面表示用オブジェクトに統一します
function normalizeRecipe(raw, queryKeys = [], index = 0) {
  const name = raw.name ?? raw.title ?? "Untitled Recipe";
  const imageUrl = raw.imageUrl ?? raw.image ?? raw.thumbnail ?? "";
  const country = raw.country ?? raw.area ?? "";
  const category = raw.category ?? "";
  const time = Number(raw.time ?? raw.cook_time ?? 15) || 15;

  const ingredients = Array.isArray(raw.ingredients)
    ? raw.ingredients.map((item) => String(item).trim()).filter(Boolean)
    : [];

  const amounts = Array.isArray(raw.amounts)
    ? raw.amounts.map((item) => String(item).trim()).filter(Boolean)
    : Array.isArray(raw.ingredientDetails)
      ? raw.ingredientDetails
          .map((d) => {
            const ingName = String(d?.name ?? "").trim();
            const amount = String(d?.amount ?? "").trim();
            if (!ingName && !amount) return "";
            return amount ? `${amount} ${ingName}` : ingName;
          })
          .filter(Boolean)
      : ingredients;

  const steps = Array.isArray(raw.steps)
    ? raw.steps.map((s) => String(s).trim()).filter(Boolean)
    : typeof raw.instructions === "string" && raw.instructions.trim()
      ? raw.instructions.split(/\r?\n+/).map((s) => s.trim()).filter(Boolean)
      : [];

  const matched = ingredients.filter((ing) => queryKeys.includes(normalizeIngredient(ing)));
  const missing = ingredients.filter((ing) => !queryKeys.includes(normalizeIngredient(ing)));
  const matchRate =
    ingredients.length > 0
      ? Math.round((matched.length / ingredients.length) * 100)
      : 0;

  return {
    id: String(raw.id ?? index),
    name,
    emoji: raw.emoji ?? "🍽️",
    imageUrl,
    country,
    category,
    time,
    ingredients,
    amounts,
    steps,
    matched,
    missing,
    matchRate,
  };
}

//注：useMockData が true のときはモックデータ、false のときは Go API からデータを取得します
async function fetchRecipes({ mode, names, page }) {
  const queryKeys = names.map(normalizeIngredient);

  if (API_CONFIG.useMockData) {
    const filtered =
      mode === "search"
        ? SAMPLE_RECIPES.map((recipe) => {
            const matched = recipe.ingredients.filter((item) =>
              queryKeys.includes(normalizeIngredient(item))
            );
            const missing = recipe.ingredients.filter(
              (item) => !queryKeys.includes(normalizeIngredient(item))
            );
            const matchRate =
              recipe.ingredients.length > 0
                ? Math.round((matched.length / recipe.ingredients.length) * 100)
                : 0;
            return { ...recipe, matched, missing, matchRate };
          }).filter((recipe) => recipe.matched.length > 0)
        : SAMPLE_RECIPES.map((recipe) => ({
            ...recipe,
            matched: [],
            missing: [],
            matchRate: 0,
          }));

    const total = filtered.length;
    const calcTotalPages = Math.max(1, Math.ceil(total / API_CONFIG.pageSize));
    const safePage = Math.min(Math.max(1, page), calcTotalPages);
    const start = (safePage - 1) * API_CONFIG.pageSize;
    const paged = filtered.slice(start, start + API_CONFIG.pageSize);

    return {
      recipes: paged.map((item, idx) => normalizeRecipe(item, queryKeys, idx)),
      page: safePage,
      totalPages: calcTotalPages,
      total,
    };
  }

  const base = API_CONFIG.baseUrl || window.location.origin;
  const path =
    mode === "search" && API_CONFIG.useBackendSearch
      ? API_CONFIG.searchPath
      : API_CONFIG.listPath;
  const url = new URL(path, base);

  if (mode === "search" && names.length > 0) {
    url.searchParams.set(API_CONFIG.ingredientsParam, names.join(","));
  }
  url.searchParams.set(API_CONFIG.pageParam, String(page));
  url.searchParams.set("limit", String(API_CONFIG.pageSize));

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const payload = await response.json();
  const rawList = Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload)
      ? payload
      : [];
  const meta = payload?.meta ?? {};

  return {
    recipes: rawList.map((item, idx) => normalizeRecipe(item, queryKeys, idx)),
    page: Number(meta.page) || page,
    totalPages: Math.max(1, Number(meta.totalPages) || 1),
    total: Number(meta.total) || rawList.length,
  };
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
      emoji.textContent = recipe.emoji;
      visual.append(emoji);
    }

    const tag = document.createElement("span");
    tag.className = "food-tag";
    tag.textContent =
      currentMode === "search"
        ? `${recipe.matched.length} matched`
        : recipe.category || "Recipe";
    visual.append(tag);

    const body = document.createElement("div");
    body.className = "card-body";

    const title = document.createElement("h3");
    title.className = "card-title";
    title.textContent = recipe.name;

    const meta = document.createElement("div");
    meta.className = "meta";
    const metaParts = [recipe.country, recipe.category, `~${recipe.time} min`].filter(Boolean);
    meta.textContent = metaParts.join(" \u00b7 ");

    body.append(title, meta);

    if (recipe.ingredients.length > 0) {
      const ingLine = document.createElement("p");
      ingLine.className = "missing";
      ingLine.textContent = `Ingredients: ${recipe.ingredients.join(", ")}`;
      body.append(ingLine);
    }

    if (currentMode === "search" && recipe.ingredients.length > 0) {
      const matchLine = document.createElement("div");
      matchLine.className = "match-line";
      matchLine.innerHTML = `<span>Ingredient match</span><strong>${recipe.matchRate}%</strong>`;

      const progress = document.createElement("div");
      progress.className = "progress";
      const bar = document.createElement("span");
      bar.style.width = `${recipe.matchRate}%`;
      progress.append(bar);

      const missing = document.createElement("p");
      missing.className = "missing";
      missing.textContent = recipe.missing.length
        ? `Missing: ${recipe.missing.join(", ")}`
        : "Ready to cook with your entered ingredients";

      body.append(matchLine, progress, missing);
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
  dom.modalSub.textContent = [recipe.country, recipe.category, `~${recipe.time} min`]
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
  const items = recipe.amounts.length > 0 ? recipe.amounts : recipe.ingredients;
  items.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    dom.modalIngredients.append(li);
  });

  dom.modalSteps.innerHTML = "";
  recipe.steps.forEach((step) => {
    const li = document.createElement("li");
    li.textContent = step;
    dom.modalSteps.append(li);
  });

  dom.modalBackdrop.classList.add("open");
}

function sortAndRender() {
  const sorted = [...currentResults];
  if (dom.sortSelect.value === "time") {
    sorted.sort((a, b) => a.time - b.time);
  } else if (currentMode === "search") {
    sorted.sort((a, b) => b.matchRate - a.matchRate || a.time - b.time);
  }
  renderResults(sorted);
}

async function runLoad({ mode, page = 1 }) {
  currentMode = mode;
  currentPage = page;
  dom.searchBtn.disabled = selectedIngredients.length === 0;
  dom.allBtn.disabled = true;
  hideStatus();

  try {
    const result = await fetchRecipes({
      mode,
      names: [...selectedIngredients],
      page,
    });
    currentResults = result.recipes;
    currentPage = result.page;
    totalPages = result.totalPages;

    dom.resultCount.textContent = `${result.total} recipe(s) found`;
    if (API_CONFIG.useMockData) {
      showStatus("Showing mock data for UI verification before API integration.");
    }
    sortAndRender();
  } catch (error) {
    showStatus(`Failed to load recipes (${error.message}).`, "error");
    dom.paginationBar.hidden = true;
  } finally {
    dom.searchBtn.disabled = selectedIngredients.length === 0;
    dom.allBtn.disabled = false;
  }
}

dom.addBtn.addEventListener("click", () => addIngredient(dom.input.value));
dom.input.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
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

dom.sortSelect.addEventListener("change", sortAndRender);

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

renderChips();
renderChips();
//注：初期表示時に一覧を自動読み込みしたい場合は以下のコメントを外してください
// runLoad({ mode: "all", page: 1 });

//注：API実装前の確認用に、初期表示でモックデータを表示します
if (API_CONFIG.useMockData && API_CONFIG.loadMockOnStart) {
  runLoad({ mode: "all", page: 1 });
}
