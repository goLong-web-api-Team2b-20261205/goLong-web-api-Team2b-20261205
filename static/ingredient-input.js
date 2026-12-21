// 候補検索と直接追加で、全角英字・半角カナ・前後の空白を同じように扱う。
export function normalizeIngredientInput(value) {
  return value.normalize("NFKC").trim();
}
