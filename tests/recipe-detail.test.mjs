// 実行例: node --test tests/recipe-detail.test.mjs （Node.js 22以降）
import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

// ブラウザや外部パッケージなしで、実際のカードのクリック処理を通すための最小限のDOM。
class Element extends EventTarget {
  children = [];
  classList = new Set();
  style = {};
  labels = [{}];
  value = "";
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  set innerHTML(value) { this.replaceChildren(); }
  setAttribute(key, value) { this[key] = value; }
  removeAttribute(key) { delete this[key]; }
  setCustomValidity(message) { this.validationMessage = message; }
  reportValidity() { return !this.validationMessage; }
  before() {}
  focus() {}
  click() { this.dispatchEvent(new Event("click")); }
}

const elements = new Map();
function get(id) {
  if (!elements.has(id)) elements.set(id, new Element());
  return elements.get(id);
}

const backdrop = get("modalBackdrop");
backdrop.querySelector = (selector) => selector === ".modal" ? get("modal") : null;
backdrop.querySelectorAll = () => [];
backdrop.classList.remove = (key) => backdrop.classList.delete(key);
get("paginationBar").classList.toggle = () => {};

const listCard = { id: "42", name: "Omelette" };
const searchCard = {
  id: "53", name: "Salmon", matchedIngredients: ["egg"],
  missingIngredients: ["salmon"], ingredientUsageRate: 100,
};
const detail = {
  ...listCard,
  ingredientDetails: [{ name: "Egg", amount: "2" }, { name: "Salt", amount: "" }],
  instructions: "Beat eggs.\r\n\r\nCook.\nServe.",
};

function detailButton(index = 0) {
  const grid = get("results").children[0];
  const card = grid.children[index];
  return card.children[1].children.find((child) => child.className === "detail-btn");
}

function lines(id) {
  return get(id).children.map((item) => item.textContent);
}

test("一覧と検索結果からのレシピ詳細表示", async (t) => {
  const calls = [];
  let respond;
  globalThis.document = {
    getElementById: get,
    createElement: () => new Element(),
    createTextNode: (text) => text,
  };
  globalThis.window = { location: { origin: "http://localhost:8080" } };
  globalThis.Option = Element;
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.Option;
  });

  const initialLoad = Promise.withResolvers();
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ path: url.pathname, signal: options.signal });
    const meta = { page: 1, limit: 4, total: 1, totalPages: 1 };
    if (url.pathname === "/api/v1/recipes") {
      initialLoad.resolve();
      return Response.json({ data: [listCard], meta });
    }
    if (url.pathname === "/api/v1/recipes/search") {
      return Response.json({ data: [searchCard], meta });
    }
    return respond();
  });
  await import("../static/script.js");
  await initialLoad.promise;
  await setImmediate();

  await t.test("一覧のIDで取得し、分量の空欄と改行を扱う", async () => {
    assert.equal(calls.length, 1);
    respond = () => Response.json(detail);
    detailButton().click();
    await setImmediate();
    assert.equal(calls.at(-1).path, "/api/v1/recipes/42");
    assert.ok(backdrop.classList.has("open"));
    assert.deepEqual(lines("modalIngredients"), ["卵 (Egg) — 2", "塩 (Salt)"]);
    assert.deepEqual(lines("modalSteps"), ["Beat eggs.", "Cook.", "Serve."]);
    assert.equal(get("modalSteps").style.listStyleType, "");
    get("modalClose").click();
  });

  await t.test("検索結果のIDで詳細を取得して前の料理を置き換える", async () => {
    get("ingredientInput").value = "卵";
    get("addBtn").click();
    get("searchBtn").click();
    await setImmediate();
    assert.equal(calls.at(-1).path, "/api/v1/recipes/search");
    respond = () => Response.json({
      ...searchCard,
      ingredientDetails: [{ name: "Salmon", amount: "1 lb" }],
      instructions: "STEP 1 - PREPARE\nBake.",
    });
    detailButton().click();
    assert.deepEqual(lines("modalSteps"), []);
    await setImmediate();
    assert.equal(calls.at(-1).path, "/api/v1/recipes/53");
    assert.deepEqual(lines("modalIngredients"), ["サーモン (Salmon) — 1 lb"]);
    assert.deepEqual(lines("modalSteps"), ["STEP 1 - PREPARE", "Bake."]);
    assert.equal(get("modalSteps").style.listStyleType, "none");
    get("modalClose").click();
  });

  await t.test("404と通信失敗時に前の材料や手順を残さない", async () => {
    for (const [response, message] of [
      [() => Response.json({ error: "not found" }, { status: 404 }), /見つかりません/],
      [() => Promise.reject(new TypeError("offline")), /取得できません/],
    ]) {
      respond = response;
      detailButton().click();
      await setImmediate();
      assert.match(get("modalSub").textContent, message);
      assert.deepEqual(lines("modalIngredients"), []);
      assert.deepEqual(lines("modalSteps"), []);
      backdrop.click();
      assert.ok(!backdrop.classList.has("open"));
    }
  });

  await t.test("閉じた後に届いた応答で新しい詳細を上書きしない", async () => {
    const pending = Promise.withResolvers();
    respond = () => pending.promise;
    detailButton().click();
    const { signal } = calls.at(-1);
    get("modalClose").click();
    assert.ok(signal.aborted);
    get("allBtn").click();
    await setImmediate();
    respond = () => Response.json(detail);
    detailButton().click();
    await setImmediate();
    pending.resolve(Response.json({ ...searchCard, instructions: "Stale" }));
    await setImmediate();
    assert.equal(get("modalTitle").textContent, "Omelette");
    assert.deepEqual(lines("modalSteps"), ["Beat eggs.", "Cook.", "Serve."]);
  });
});
