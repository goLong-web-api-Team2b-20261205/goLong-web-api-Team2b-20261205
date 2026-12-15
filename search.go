package main

import (
	"cmp"
	"slices"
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
		if normalized := normalizeIngredient(name); normalized != "" {
			ingredients[normalized] = struct{}{}
		}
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

// SearchResult はレシピの概要と所持食材との一致結果を表します。
type SearchResult struct {
	ID                  string   `json:"id"`
	Name                string   `json:"name"`
	Category            string   `json:"category"`
	Country             string   `json:"country"`
	ImageURL            string   `json:"imageUrl"`
	MatchedIngredients  []string `json:"matchedIngredients"`
	MissingIngredients  []string `json:"missingIngredients"`
	IngredientUsageRate float64  `json:"ingredientUsageRate"`
}

// searchRecipes は検証済みの所持食材が1種類以上一致するレシピを返します。
func searchRecipes(recipes []Recipe, ingredients []string) []SearchResult {
	owned := normalizeIngredients(ingredients)
	results := []SearchResult{}

	for _, recipe := range recipes {
		required := normalizeIngredients(recipe.Ingredients)
		matched, missing := compareIngredients(owned, required)
		if len(matched) == 0 {
			continue
		}

		results = append(results, SearchResult{
			ID:                  recipe.ID,
			Name:                recipe.Name,
			Category:            recipe.Category,
			Country:             recipe.Country,
			ImageURL:            recipe.ImageURL,
			MatchedIngredients:  matched,
			MissingIngredients:  missing,
			IngredientUsageRate: calculateIngredientUsageRate(len(matched), len(owned)),
		})
	}

	return results
}

// filterRecipes は両方の条件を満たす結果を元の順序のまま新しいスライスに集めます。
func filterRecipes(results []SearchResult, maxMissing *int, minIngredientUsageRate float64) []SearchResult {
	filtered := []SearchResult{}
	for _, result := range results {
		if maxMissing != nil && len(result.MissingIngredients) > *maxMissing {
			continue
		}
		if result.IngredientUsageRate >= minIngredientUsageRate {
			filtered = append(filtered, result)
		}
	}
	return filtered
}

// sortRecipes は絞り込み済みの結果スライスをその場で並べ替えます。
func sortRecipes(results []SearchResult, sortBy string) {
	slices.SortFunc(results, func(a, b SearchResult) int {
		rateOrder := cmp.Compare(b.IngredientUsageRate, a.IngredientUsageRate)
		missingOrder := cmp.Compare(len(a.MissingIngredients), len(b.MissingIngredients))
		first, second := rateOrder, missingOrder
		if sortBy == sortByMissingCount {
			first, second = missingOrder, rateOrder
		}
		if first != 0 {
			return first
		}
		if second != 0 {
			return second
		}
		return cmp.Compare(a.ID, b.ID)
	})
}
