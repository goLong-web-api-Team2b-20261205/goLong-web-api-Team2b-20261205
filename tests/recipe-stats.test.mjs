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
  set textContent(value) { this.replaceChildren(value); }
  get textContent() {
    return this.children.map(item => typeof item === "string" ? item : item.textContent).join("");
  }
  set innerHTML(value) { this.replaceChildren(); this.html = value; }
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
  globalThis.Option = class {
    constructor(text, value) { this.text = text; this.value = value; }
  };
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
  let listError;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.pathname === "/api/v1/recipes/stats") {
      requests.push({ url, signal: options.signal });
      return respond();
    }
    initial.resolve();
    if (listError) return listError();
    if (url.pathname === "/api/v1/recipes/search") searches.push(url);
    const page = Number(url.searchParams.get("page"));
    const total = url.searchParams.get("maxMissing") === "0" ? 0 : 12;
    const meta = { page, limit: 4, total, totalPages: Math.ceil(total / 4) };
    const card = { name: "Omelette", ingredientUsageRate: 100,
      matchedIngredients: ["egg"], missingIngredients: [] };
    return Response.json({ data: total ? Array(meta.limit).fill(card) : [], meta });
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

  await t.test("絞り込みと並べ替えは日本語で表示し、APIの指定値を維持する", () => {
    assert.deepEqual(get("sortSelect").children.map(({ text, value }) => [text, value]), [
      ["食材活用率が高い順", "usageRate"], ["不足食材が少ない順", "missingCount"],
    ]);
    const labels = get("status").previous.children[0].children;
    assert.deepEqual(labels.map(label => label.children[0]), ["不足食材数の上限（種類）", "食材活用率の下限（%）"]);
    for (const label of labels) assert.equal(label.children.at(-1).placeholder, "指定なし");
  });

  await t.test("初期一覧は集計せず、検索時に英語の食材だけを送り内訳を表示する", async () => {
    assert.ok(panel.hidden);
    assert.equal(get("resultCount").textContent, "全12件中 1〜4件目を表示");
    assert.equal(requests.length, 0);
    for (const name of ["卵", "ＥＧＧ", "tomato", "onion"]) add(name);
    await search();
    assert.deepEqual(searches[0].searchParams.getAll("ingredients"), ["egg", "tomato", "onion"]);
    assert.deepEqual([...requests[0].url.searchParams], [
      ["ingredients", "egg"], ["ingredients", "tomato"], ["ingredients", "onion"],
    ]);
    assert.equal(panel.hidden, false);
    assert.equal(get("resultCount").textContent, "検索した食材：卵、トマト、玉ねぎ");
    const names = get("resultCount").children[1];
    assert.equal(names.className, "searched-ingredients");
    assert.equal(names.textContent, "卵、トマト、玉ねぎ");
    const [visual, card] = get("results").children[0].children[0].children;
    assert.equal(visual.children.at(-1).textContent, "1種類の食材が一致");
    assert.equal(card.children.find(el => el.className === "match-line").children[0].textContent, "食材活用率");
    assert.equal(card.children.at(-1).textContent, "材料・分量・作り方を見る");
    assert.equal(total(), "全12件");
    const rows = body.children[0].children.map(group =>
      group.children[1].children.map(item => item.textContent));
    assert.deepEqual(rows[0], ["なし", "0件", "1種類", "2件", "2種類", "0件", "3種類", "1件", "4種類以上", "9件"]);
    assert.deepEqual(rows[1], ["100%", "3件", "66.7%", "4件", "33.3%", "5件"]);
  });

  await t.test("並べ替えやページ移動後も検索した食材と取得済みの内訳を維持する", async () => {
    get("sortSelect").dispatchEvent(new Event("change"));
    await setImmediate();
    get("nextPageBtn").click();
    await setImmediate();
    assert.equal(requests.length, 1);
    assert.equal(total(), "全12件");
    assert.equal(get("resultCount").textContent, "検索した食材：卵、トマト、玉ねぎ");
    assert.equal(get("pageLabel").textContent, "2 / 3 ページ");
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
    assert.equal(get("resultCount").textContent, "検索した食材：卵、トマト、玉ねぎ");
    assert.match(get("results").html, /条件に合うレシピがありません/);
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
    assert.equal(get("resultCount").textContent, "全12件中 1〜4件目を表示");
  });

  await t.test("APIの入力エラーは案内を残し、通信失敗も日本語で表示する", async () => {
    listError = () => Response.json({ error: "食材は50個まで指定できます" }, { status: 400 });
    await search();
    assert.equal(get("status").textContent, "食材は50個まで指定できます");
    listError = () => Promise.reject(new TypeError("Failed to fetch"));
    await search();
    assert.match(get("status").textContent, /^レシピを取得できませんでした/);
  });
});
