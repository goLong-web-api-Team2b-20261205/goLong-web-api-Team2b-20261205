package main

import (
	"sort"
	"strings"
)

// ingredientSingularForms は複数形の食材名と対応する単数形の一覧です。
var ingredientSingularForms = map[string]string{
	"eggs":            "egg",
	"onions":          "onion",
	"tomatoes":        "tomato",
	"lemons":          "lemon",
	"carrots":         "carrot",
	"chicken breasts": "chicken breast",
	"cloves":          "clove",
	"buns":            "bun",
}

// normalizeIngredient は食材名の空白と大文字小文字、登録済みの複数形を統一します。
func normalizeIngredient(name string) string {
	name = strings.TrimSpace(name)
	name = strings.ToLower(name)
	if singular, ok := ingredientSingularForms[name]; ok {
		return singular
	}
	return name
}

// normalizeIngredients は食材名を正規化し、重複のない集合を返します。
func normalizeIngredients(names []string) map[string]struct{} {
	ingredients := make(map[string]struct{})
	for _, name := range names {
		ingredients[normalizeIngredient(name)] = struct{}{}
	}
	return ingredients
}

// compareIngredients は必要食材を一致食材と不足食材に分け、昇順で返します。
func compareIngredients(owned, required map[string]struct{}) (matched, missing []string) {
	matched = []string{}
	missing = []string{}

	for name := range required {
		if _, ok := owned[name]; ok {
			matched = append(matched, name)
		} else {
			missing = append(missing, name)
		}
	}

	sort.Strings(matched)
	sort.Strings(missing)
	return matched, missing
}

// calculateIngredientUsageRate は一致した食材の種類数を所持食材の種類数で割り、百分率を返します。
// 呼び出し側は ownedCount が1以上であることを保証します。
func calculateIngredientUsageRate(matchedCount int, ownedCount int) float64 {
	return float64(matchedCount) / float64(ownedCount) * 100
}
