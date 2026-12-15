// 英語キーは実データに合わせ、訳語と入力用の別名をまとめます。
const ingredientLabels = new Map([
  ["salt", ["塩", "しお"]],
  ["onion", ["玉ねぎ", "たまねぎ", "玉葱"]],
  ["garlic", ["にんにく", "大蒜"]],
  ["egg", ["卵", "たまご", "玉子"]],
  ["olive oil", ["オリーブオイル", "オリーブ油"]],
  ["butter", ["バター"]],
  ["sugar", ["砂糖", "さとう"]],
  ["water", ["水", "みず"]],
  ["milk", ["牛乳", "ぎゅうにゅう"]],
  ["vegetable oil", ["植物油", "しょくぶつゆ"]],
  ["pepper", ["ペッパー（種類指定なし）", "こしょう", "胡椒"]],
  ["black pepper", ["黒こしょう", "こしょう", "胡椒", "黒胡椒", "ブラックペッパー"]],
  ["parsley", ["パセリ"]],
  ["flour", ["小麦粉", "こむぎこ"]],
  ["potatoes", ["じゃがいも", "馬鈴薯"]],
  ["carrot", ["にんじん", "人参"]],
  ["soy sauce", ["しょうゆ", "醤油"]],
  ["tomato", ["トマト"]],
  ["baking powder", ["ベーキングパウダー"]],
  ["lemon", ["レモン"]],
  ["lime", ["ライム"]],
  ["garlic clove", ["にんにくのひとかけ", "にんにくひとかけ"]],
  ["ginger", ["しょうが", "生姜"]],
  ["chicken stock", ["鶏だし", "チキンストック"]],
  ["tomato puree", ["トマトピューレ"]],
  ["thyme", ["タイム"]],
  ["vanilla extract", ["バニラエキス"]],
  ["brown sugar", ["ブラウンシュガー"]],
  ["cinnamon", ["シナモン"]],
  ["bay leaf", ["ローリエ（bay leaf）", "ローリエ", "月桂樹の葉"]],
  ["bay leaves", ["ローリエ（bay leaves）", "ローリエ", "月桂樹の葉"]],
  ["coconut milk", ["ココナッツミルク"]],
  ["red onions", ["赤玉ねぎ", "紫玉ねぎ"]],
  ["mint", ["ミント"]],
  ["cumin", ["クミン"]],
  ["fish sauce", ["魚醤", "ぎょしょう"]],
  ["cornstarch", ["コーンスターチ"]],
  ["rice", ["米", "こめ"]],
  ["beef", ["牛肉", "ぎゅうにく"]],
  ["lemon juice", ["レモン汁", "レモン果汁"]],
  ["egg yolks", ["卵黄", "黄身"]],
  ["unsalted butter", ["無塩バター"]],
  ["bacon", ["ベーコン"]],
  ["beef stock", ["牛だし", "ビーフストック"]],
  ["ground cumin", ["クミンパウダー"]],
  ["sunflower oil", ["ひまわり油"]],
  ["celery", ["セロリ"]],
  ["chicken breast", ["鶏むね肉", "鶏胸肉", "とりむね肉"]],
  ["vegetable stock", ["野菜だし", "ベジタブルストック"]],
  ["bread", ["パン"]],
  ["cucumber", ["きゅうり", "胡瓜"]],
  ["icing sugar", ["粉糖", "粉砂糖"]],
  ["yeast", ["酵母", "イースト"]],
  ["allspice", ["オールスパイス"]],
  ["almonds", ["アーモンド"]],
  ["breadcrumbs", ["パン粉"]],
  ["chicken thighs", ["鶏もも肉", "とりもも肉"]],
  ["chorizo", ["チョリソー"]],
  ["honey", ["はちみつ", "蜂蜜"]],
  ["nutmeg", ["ナツメグ"]],
  ["sesame seed oil", ["ごま油", "胡麻油"]],
  ["shallots", ["エシャロット"]],
  ["cardamom", ["カルダモン"]],
  ["extra virgin olive oil", ["エキストラバージンオリーブオイル"]],
  ["greek yogurt", ["ギリシャヨーグルト"]],
  ["mushrooms", ["きのこ", "茸"]],
  ["cabbage", ["キャベツ"]],
  ["chicken", ["鶏肉", "とり肉"]],
  ["ground cinnamon", ["シナモンパウダー"]],
  ["mayonnaise", ["マヨネーズ"]],
  ["sour cream", ["サワークリーム"]],
  ["basil", ["バジル"]],
  ["mustard", ["マスタード"]],
  ["dill", ["ディル"]],
  ["orange", ["オレンジ"]],
  ["raisins", ["レーズン", "干しぶどう"]],
  ["cherry tomatoes", ["ミニトマト", "プチトマト"]],
  ["cinnamon stick", ["シナモンスティック"]],
  ["ground beef", ["牛ひき肉", "牛挽き肉"]],
  ["turmeric", ["ターメリック", "ウコン"]],
  ["white wine", ["白ワイン"]],
  ["clove", ["クローブ（香辛料）", "クローブ", "丁子"]],
  ["kosher salt", ["コーシャーソルト"]],
  ["melted butter", ["溶かしバター"]],
  ["rosemary", ["ローズマリー"]],
  ["chickpeas", ["ひよこ豆"]],
  ["chives", ["チャイブ"]],
  ["ground ginger", ["しょうがパウダー"]],
  ["mozzarella", ["モッツァレラ"]],
  ["parmesan", ["パルメザン"]],
  ["pork", ["豚肉", "ぶた肉"]],
  ["rice noodles", ["米麺", "ライスヌードル"]],
  ["egg white", ["卵白", "白身"]],
  ["green beans", ["さやいんげん"]],
  ["lamb", ["子羊肉", "ラム肉"]],
  ["lettuce", ["レタス"]],
  ["red wine vinegar", ["赤ワインビネガー"]],
  ["rice vinegar", ["米酢"]],
  ["sesame seed", ["ごま", "胡麻"]],
  ["aubergine", ["なす", "茄子"]],
]);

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
for (const [key, names] of ingredientLabels) {
  for (const name of names) {
    const alias = japaneseAliasKey(name);
    if (!japaneseAliases.has(alias)) japaneseAliases.set(alias, new Set());
    japaneseAliases.get(alias).add(key);
  }
}

export function ingredientLabel(key) {
  const lower = key.trim().toLowerCase();
  return ingredientLabels.get(englishAliases.get(lower) ?? lower)?.[0] ?? key;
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
