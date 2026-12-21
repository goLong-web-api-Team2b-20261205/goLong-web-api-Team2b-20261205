import ingredients from "./ingredients.json" with { type: "json" };

const ingredientLabels = new Map(ingredients.map(({ key, name }) => [key, name]));

// 既存APIの8組を、画面上の同一食材の判定にも使います。
const englishAliases = new Map([
  ["eggs", "egg"],
  ["onions", "onion"],
  ["tomatoes", "tomato"],
  ["lemons", "lemon"],
  ["carrots", "carrot"],
  ["chicken breasts", "chicken breast"],
  ["cloves", "clove"],
  ["buns", "bun"],
]);

function japaneseAliasKey(value) {
  return value.normalize("NFKC").trim().replace(/[ァ-ヶ]/g, (kana) =>
    String.fromCharCode(kana.charCodeAt(0) - 0x60)
  );
}

const japaneseAliases = new Map();
for (const { key, name, aliases } of ingredients) {
  for (const value of [name, ...aliases]) {
    const alias = japaneseAliasKey(value);
    if (!japaneseAliases.has(alias)) japaneseAliases.set(alias, new Set());
    japaneseAliases.get(alias).add(key);
  }
}

export function ingredientLabel(key) {
  const lower = key.trim().toLowerCase();
  return ingredientLabels.get(englishAliases.get(lower) ?? lower) ?? key;
}

export function resolveIngredientInput(raw) {
  const value = raw.trim();
  if (!value) return { kind: "empty" };

  const candidates = japaneseAliases.get(japaneseAliasKey(value));
  if (candidates?.size > 1) {
    return { kind: "ambiguous", candidates: [...candidates] };
  }
  if (candidates) {
    const [key] = candidates;
    return { kind: "ingredient", key };
  }
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(value.normalize("NFKC"))) {
    return { kind: "unknownJapanese" };
  }

  const lower = value.toLowerCase();
  return { kind: "ingredient", key: englishAliases.get(lower) ?? lower };
}
