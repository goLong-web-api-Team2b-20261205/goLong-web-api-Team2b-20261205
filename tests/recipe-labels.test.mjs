// 実行例: node --test tests/recipe-labels.test.mjs （Node.js 22以降）
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ingredients from "../static/ingredients.json" with { type: "json" };
import { ingredientLabel, resolveIngredientInput } from "../static/recipe-labels.js";

const goSource = readFileSync(new URL("../search.go", import.meta.url), "utf8");
const mapBody = goSource.match(/var ingredientSingularForms = map\[string\]string\{([\s\S]*?)\n\}/)?.[1];
assert.ok(mapBody, "Goの単複変換表を取得できません");
const goAliases = new Map(
  Array.from(mapBody.matchAll(/"([^"]+)"\s*:\s*"([^"]+)"/g), ([, key, value]) => [key, value])
);
const recipes = JSON.parse(readFileSync(new URL("../data/recipes.json", import.meta.url), "utf8"));
const sourceKeys = new Set(recipes.flatMap(({ ingredients }) => ingredients.map((name) => {
  const key = name.trim().toLowerCase();
  return goAliases.get(key) ?? key;
})));

test("登録キーは実データに存在し、英語・日本語から同じキーを引ける", () => {
  const keys = new Set();
  for (const { key, name: label, aliases } of ingredients) {
    assert.ok(sourceKeys.has(key), `実データにないキー: ${key}`);
    assert.ok(!keys.has(key), `重複キー: ${key}`);
    assert.ok(label.trim(), `空の訳語: ${key}`);
    keys.add(key);
    assert.equal(ingredientLabel(key), label);
    assert.deepEqual(resolveIngredientInput(key), { kind: "ingredient", key });
    for (const name of [label, ...aliases]) {
      const resolved = resolveIngredientInput(name);
      if (resolved.kind === "ambiguous") {
        assert.ok(resolved.candidates.includes(key), `候補にない別名: ${name}`);
      } else {
        assert.deepEqual(resolved, { kind: "ingredient", key }, name);
      }
    }
  }
});

test("日英の表記ゆれは同じチップキーになり、混在入力は種類単位で重複除去できる", () => {
  const names = ["卵", "たまご", "タマゴ", "ﾀﾏｺﾞ", " egg ", "EGGS", "ＥＧＧ", "　Ｅｇｇｓ　", "トマト", "tomato"];
  const keys = new Set(names.map((name) => {
    const found = resolveIngredientInput(name);
    assert.equal(found.kind, "ingredient", name);
    return found.key;
  }));
  assert.deepEqual([...keys], ["egg", "tomato"]);
});

test("曖昧な名前は英語キーを一意に決めず、別のキーを候補として維持する", () => {
  for (const [name, candidates] of [
    ["こしょう", ["pepper", "black pepper"]],
    ["ローリエ", ["bay leaf", "bay leaves"]],
    ["なす", ["aubergine", "egg plants"]],
    ["エビ", ["prawns", "shrimp"]],
    ["牛ひき肉", ["ground beef", "minced beef"]],
    ["チリパウダー", ["chilli powder", "chili powder"]],
    ["粉糖", ["icing sugar", "powdered sugar"]],
  ]) {
    const found = resolveIngredientInput(name);
    assert.equal(found.kind, "ambiguous", name);
    assert.deepEqual(new Set(found.candidates), new Set(candidates), name);
  }
  assert.equal(resolveIngredientInput("黒こしょう").key, "black pepper");
});

test("空欄、辞書にない日本語、未登録英語、表示の原文フォールバックを区別する", () => {
  assert.deepEqual(resolveIngredientInput("　 "), { kind: "empty" });
  assert.deepEqual(resolveIngredientInput("未登録食材"), { kind: "unknownJapanese" });
  assert.deepEqual(resolveIngredientInput("unknown-food"), { kind: "ingredient", key: "unknown-food" });
  assert.equal(ingredientLabel("unknown-food"), "unknown-food");
});

test("Goの単複変換と実データ中の英語キーの扱いが一致する", () => {
  assert.ok(goAliases.size > 0);
  for (const [alias, expected] of goAliases) {
    assert.deepEqual(resolveIngredientInput(` ${alias.toUpperCase()} `), { kind: "ingredient", key: expected });
  }
  for (const key of sourceKeys) {
    assert.deepEqual(resolveIngredientInput(key), { kind: "ingredient", key }, key);
  }
});
