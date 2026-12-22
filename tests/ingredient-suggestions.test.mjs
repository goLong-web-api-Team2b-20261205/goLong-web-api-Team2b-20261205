// 実行例: node --test tests/ingredient-suggestions.test.mjs （Node.js 22以降）
import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

// 入力イベントから実際の食材チップ追加までを、ブラウザや外部通信なしで確認する。
class Element extends EventTarget {
  labels = [{}];
  classList = { toggle() {} };
  children = [];
  value = "";
  set innerHTML(value) { this.replaceChildren(); }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  setAttribute(key, value) { this[key] = value; }
  removeAttribute(key) { delete this[key]; }
  before() {}
  scrollIntoView() {}
  focus() {
    if (document.activeElement === this) return;
    document.activeElement = this;
    this.dispatchEvent(new Event("focus"));
  }
  click() { this.dispatchEvent(new Event("click")); }
}

const egg = { key: "egg", name: "卵" };
const onion = { key: "onion", name: "玉ねぎ" };

test("食材の入力候補と追加", async (t) => {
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
  globalThis.window = { location: { origin: "http://localhost:8080" } };
  globalThis.Option = Element;
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.Option;
  });

  const initial = Promise.withResolvers();
  const requests = [];
  let respond;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.pathname === "/api/v1/recipes") {
      initial.resolve();
      return Response.json({ data: [], meta: { page: 1, total: 0, totalPages: 0, limit: 4 } });
    }
    requests.push({ url, signal: options.signal });
    return respond();
  });
  await import("../static/script.js");
  await initial.promise;
  await setImmediate();
  t.mock.timers.enable({ apis: ["setTimeout"] });

  const input = get("ingredientInput");
  const list = get("ingredientSuggestions");
  const status = get("suggestionStatus");
  const chips = get("chips");
  const names = () => list.children.map(option => option.textContent);
  const added = () => chips.children.map(chip => chip.children[0]);
  const event = (type, props = {}) =>
    input.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props));
  const key = (key, props) => event("keydown", { key, ...props });
  function type(value) {
    input.value = value;
    event("input");
  }
  async function tick(ms = 300) {
    t.mock.timers.tick(ms);
    await setImmediate();
  }
  t.beforeEach(() => {
    for (const chip of [...chips.children].reverse()) chip.children[1].click();
    input.focus();
    type("");
    requests.length = 0;
    respond = () => Response.json({ suggestions: [egg, onion] });
  });

  await t.test("空欄・1文字では通信せず、連続入力の最後だけ正規化して送る", async () => {
    for (const value of ["", "　た ", "🍅"]) {
      type(value);
      await tick();
    }
    type("たま");
    await tick(200);
    type("　ﾀﾏﾈ ");
    await tick(299);
    assert.equal(requests.length, 0);
    await tick(1);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url.pathname, "/api/v1/ingredients/suggestions");
    assert.equal(requests[0].url.searchParams.get("q"), "タマネ");
    type("た");
    assert.ok(list.hidden);
    assert.equal(input["aria-expanded"], "false");
  });

  await t.test("追加済みと重複を除いてから先頭4件を表示し、クリックで追加する", async () => {
    type("卵");
    get("addBtn").click();
    respond = () => Response.json({ suggestions: [
      egg, onion, onion, { key: "salt", name: "塩" }, { key: "rice", name: "米" },
      { key: "tomato", name: "トマト" }, { key: "carrot", name: "にんじん" },
    ] });
    type("たま");
    await tick();
    assert.deepEqual(names(), ["玉ねぎ", "塩", "米", "トマト"]);
    assert.equal(input["aria-expanded"], "true");
    const option = list.children[0];
    assert.equal(option.dispatchEvent(new Event("pointerdown", { cancelable: true })), false);
    option.click();
    assert.deepEqual(added(), ["卵", "玉ねぎ"]);
    assert.equal(input.value, "");
    assert.ok(list.hidden);
    assert.equal(get("searchBtn").disabled, false);
  });

  await t.test("上下キーで選択しEnterで追加、Escapeでは入力を残して閉じる", async () => {
    type("たま");
    await tick();
    assert.equal(key("ArrowDown"), false);
    assert.equal(input["aria-activedescendant"], list.children[0].id);
    key("ArrowUp");
    assert.equal(list.children[1]["aria-selected"], "true");
    assert.equal(list.children[0]["aria-selected"], "false");
    key("Escape");
    assert.equal(input.value, "たま");
    assert.ok(list.hidden);
    assert.equal(input["aria-activedescendant"], undefined);
    type("たま");
    await tick();
    key("ArrowDown");
    key("ArrowDown");
    key("Enter");
    assert.deepEqual(added(), ["玉ねぎ"]);
    assert.ok(list.hidden);
  });

  await t.test("変換中は通信も追加もせず、変換確定後に候補を取得する", async () => {
    event("compositionstart");
    type("たま");
    key("Enter");
    await tick();
    assert.equal(requests.length, 0);
    event("compositionend");
    key("Enter", { keyCode: 229 });
    key("Enter", { isComposing: true });
    await tick();
    assert.deepEqual(added(), []);
    assert.deepEqual(names(), ["卵", "玉ねぎ"]);
  });

  await t.test("卵・米・塩は候補を待たずにEnterで直接追加できる", async () => {
    for (const name of ["卵", "米", "塩"]) {
      type(name);
      key("Enter");
    }
    await tick();
    assert.deepEqual(added(), ["卵", "米", "塩"]);
    assert.equal(requests.length, 0);
  });

  await t.test("卵の追加後に全角ＥＧＧを入力しても候補とEnter追加の両方で重複を除く", async () => {
    type("卵");
    get("addBtn").click();
    respond = () => Response.json({ suggestions: [egg] });
    type("ＥＧＧ");
    await tick();
    assert.equal(requests[0].url.searchParams.get("q"), "EGG");
    assert.deepEqual(names(), []);
    key("Enter");
    assert.deepEqual(added(), ["卵"]);
    assert.equal(input.value, "");
  });

  await t.test("候補なしと通信失敗を区別し、失敗時も手入力できる", async () => {
    respond = () => Response.json({ suggestions: [] });
    type("なし");
    await tick();
    assert.equal(status.textContent, "候補なし");
    respond = () => new Response(null, { status: 503 });
    type("たまご");
    await tick();
    assert.match(status.textContent, /候補を取得できませんでした/);
    key("Enter");
    assert.deepEqual(added(), ["卵"]);
    assert.equal(status.textContent, "");
  });

  await t.test("古い成功応答は新しい候補を上書きせず、閉じた後の失敗も反映しない", async () => {
    const old = Promise.withResolvers();
    respond = () => old.promise;
    type("たま");
    await tick();
    type("oni");
    assert.ok(requests[0].signal.aborted);
    respond = () => Response.json({ suggestions: [onion] });
    await tick();
    old.resolve(Response.json({ suggestions: [egg] }));
    await setImmediate();
    assert.deepEqual(names(), ["玉ねぎ"]);

    for (const close of [() => type("た"), () => key("Escape"), () => event("blur")]) {
      const late = Promise.withResolvers();
      respond = () => late.promise;
      type("たま");
      await tick();
      close();
      assert.ok(requests.at(-1).signal.aborted);
      late.reject(new Error("offline"));
      await setImmediate();
      assert.ok(list.hidden);
      assert.equal(status.textContent, "");
    }
  });
});
