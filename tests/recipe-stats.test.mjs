// 実行例: node --test tests/recipe-stats.test.mjs （Node.js 22以降）
import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

// ブラウザや外部通信なしで検索・条件変更のイベントから表示まで確認する。
class Element extends EventTarget {
  labels = [{}];
  classList = { toggle() {} };
  style = { setProperty() {} };
  children = [];
  value = "";
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  set innerHTML(value) { this.replaceChildren(); }
  before(item) { this.previous = item; }
  setAttribute(key, value) { this[key] = value; }
  removeAttribute(key) { delete this[key]; }
  setCustomValidity(message) { this.message = message; }
  reportValidity() { return !this.message; }
  focus() {}
  click() { this.dispatchEvent(new Event("click")); }
}

test("食材検索と集計結果の連携", async (t) => {
  const elements = new Map();
  function get(id) {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  }
  globalThis.document = {
    getElementById: get,
    createElement: () => new Element(),
    createTextNode: text => text,
  };
  globalThis.window = { location: { origin: "http://localhost" } };
  globalThis.Option = Element;
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.Option;
  });

  const requests = [];
  const searches = [];
  const initial = Promise.withResolvers();
  const stats = {
    matchedRecipes: 12,
    byMissingCount: { 1: 2, 3: 1, 4: 4, 7: 5 },
    byIngredientUsageRate: { "33.33": 5, "66.67": 4, "100": 3 },
  };
  let respond = () => Response.json(stats);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.pathname === "/api/v1/recipes/stats") {
      requests.push({ url, signal: options.signal });
      return respond();
    }
    initial.resolve();
    if (url.pathname === "/api/v1/recipes/search") searches.push(url);
    const page = Number(url.searchParams.get("page"));
    const total = url.searchParams.get("maxMissing") === "0" ? 0 : 12;
    const meta = { page, limit: 4, total, totalPages: Math.ceil(total / 4) };
    const card = { name: "Omelette", ingredientUsageRate: 100,
      matchedIngredients: ["egg"], missingIngredients: [] };
    return Response.json({ data: total ? [card] : [], meta });
  });
  await import("../static/script.js");
  await initial.promise;
  await setImmediate();

  const panel = get("results").previous;
  const [summary, body] = panel.children;
  const total = () => summary.children[1].textContent;
  function add(name) {
    get("ingredientInput").value = name;
    get("addBtn").click();
  }
  async function search() {
    get("searchBtn").click();
    await setImmediate();
  }

  await t.test("初期一覧は集計せず、検索時に英語の食材だけを送り内訳を表示する", async () => {
    assert.ok(panel.hidden);
    assert.equal(requests.length, 0);
    for (const name of ["卵", "tomato", "onion"]) add(name);
    await search();
    assert.deepEqual([...requests[0].url.searchParams], [
      ["ingredients", "egg"], ["ingredients", "tomato"], ["ingredients", "onion"],
    ]);
    assert.equal(panel.hidden, false);
    assert.equal(total(), "全12件");
    const rows = body.children[0].children.map(group =>
      group.children[1].children.map(item => item.textContent));
    assert.deepEqual(rows[0], ["なし", "0件", "1種類", "2件", "2種類", "0件", "3種類", "1件", "4種類以上", "9件"]);
    assert.deepEqual(rows[1], ["100%", "3件", "66.7%", "4件", "33.3%", "5件"]);
  });

  await t.test("ソートとページ変更では取得済みの内訳と検索APIの件数を維持する", async () => {
    get("sortSelect").dispatchEvent(new Event("change"));
    await setImmediate();
    get("nextPageBtn").click();
    await setImmediate();
    assert.equal(requests.length, 1);
    assert.equal(total(), "全12件");
    assert.match(get("resultCount").textContent, /of 12 recipes/);
  });

  await t.test("絞り込みの変更と解除で検索と内訳に同じ条件を送る", async () => {
    const row = get("status").previous.children[0];
    const fields = row.children.map(label => label.children.at(-1));
    async function change(id, value) {
      const field = fields.find(input => input.id === id);
      field.value = value;
      field.dispatchEvent(new Event("input"));
      field.dispatchEvent(new Event("change"));
      await setImmediate();
    }
    function checkParams(filters) {
      const params = searches.at(-1).searchParams;
      const expected = [["ingredients", "egg"], ["ingredients", "tomato"], ["ingredients", "onion"],
        ...Object.entries(filters)];
      assert.deepEqual([...requests.at(-1).url.searchParams], expected);
      assert.deepEqual([...params].filter(([name]) => !["page", "limit", "sort"].includes(name)), expected);
      assert.equal(params.get("page"), "1");
    }

    await change("maxMissing", "1e1");
    assert.equal(requests.length, 1);
    respond = () => Response.json({ matchedRecipes: 0, byMissingCount: {}, byIngredientUsageRate: {} });
    await change("maxMissing", "0");
    checkParams({ maxMissing: "0" });
    assert.equal(total(), "全0件");
    assert.match(body.children[0], /現在の検索条件/);
    await change("minIngredientUsageRate", "33.3");
    checkParams({ maxMissing: "0", minIngredientUsageRate: "33.3" });
    respond = () => Response.json(stats);
    await change("maxMissing", "");
    checkParams({ minIngredientUsageRate: "33.3" });
    await change("minIngredientUsageRate", "");
    checkParams({});
    assert.equal(requests.length, 5);
    assert.equal(total(), "全12件");
  });

  await t.test("集計の遅延・失敗時もカードを残し、再試行後に古い応答を反映しない", async () => {
    const pending = Promise.withResolvers();
    respond = () => pending.promise;
    add("potato");
    await search();
    assert.match(body.children[0], /読み込/);
    assert.ok(get("results").children.length);
    respond = () => new Response(null, { status: 503 });
    add("carrot");
    await search();
    assert.ok(requests.at(-2).signal.aborted);
    assert.match(body.children[0], /取得できません/);
    assert.ok(get("results").children.length);
    respond = () => Response.json(stats);
    body.children[1].click();
    await setImmediate();
    pending.resolve(Response.json({ ...stats, matchedRecipes: 22 }));
    await setImmediate();
    assert.equal(total(), "全12件");
    get("allBtn").click();
    await setImmediate();
    assert.ok(panel.hidden);
  });
});
