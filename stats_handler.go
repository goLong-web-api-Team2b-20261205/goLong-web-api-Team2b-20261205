package main

import (
	"net/http"
	"net/url"
	"strconv"
	"strings"
)

type recipeStats struct {
	TotalRecipes      int            `json:"totalRecipes"`
	ByCategory        map[string]int `json:"byCategory"`
	ByCountry         map[string]int `json:"byCountry"`
	ByIngredient      map[string]int `json:"byIngredient"`
	ByIngredientCount map[int]int    `json:"byIngredientCount"`
}

// 手持ちの食材が指定されたときだけ、絞り込み後の全ページ分の内訳を追加する。
type recipeMatchStats struct {
	recipeStats
	MatchedRecipes        int            `json:"matchedRecipes"`
	ByMissingCount        map[int]int    `json:"byMissingCount"`
	ByIngredientUsageRate map[string]int `json:"byIngredientUsageRate"`
}

func recipeStatsHandler(recipes []Recipe) http.HandlerFunc {
	// 全レシピの集計は起動時に一度だけ行う。
	stats := recipeStats{
		TotalRecipes:      len(recipes),
		ByCategory:        make(map[string]int),
		ByCountry:         make(map[string]int),
		ByIngredient:      make(map[string]int),
		ByIngredientCount: make(map[int]int),
	}
	for _, recipe := range recipes {
		stats.ByCategory[statsLabel(recipe.Category)]++
		stats.ByCountry[statsLabel(recipe.Country)]++
		required := normalizeIngredients(recipe.Ingredients)
		stats.ByIngredientCount[len(required)]++
		for ingredient := range required {
			stats.ByIngredient[ingredient]++
		}
	}

	return func(w http.ResponseWriter, r *http.Request) {
		if !requireGet(w, r) {
			return
		}
		query, err := url.ParseQuery(r.URL.RawQuery)
		if err != nil {
			writeError(w, http.StatusBadRequest, "クエリパラメータの形式が正しくありません")
			return
		}
		if !query.Has("ingredients") {
			writeJSON(w, http.StatusOK, stats)
			return
		}
		ingredients, err := parseIngredients(query["ingredients"])
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		maxMissing, err := parseMaxMissing(query["maxMissing"])
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		minRate, err := parseMinIngredientUsageRate(query["minIngredientUsageRate"])
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}

		results := searchRecipes(recipes, ingredients)
		filtered := filterRecipes(results, maxMissing, minRate)
		writeJSON(w, http.StatusOK, summarizeMatches(stats, filtered))
	}
}

func summarizeMatches(stats recipeStats, results []SearchResult) recipeMatchStats {
	summary := recipeMatchStats{
		recipeStats:           stats,
		MatchedRecipes:        len(results),
		ByMissingCount:        make(map[int]int),
		ByIngredientUsageRate: make(map[string]int),
	}
	for _, result := range results {
		summary.ByMissingCount[len(result.MissingIngredients)]++
		// 百分率は小数第2位までに丸め、整数なら "50" のように表す。
		rate := strconv.FormatFloat(result.IngredientUsageRate, 'f', 2, 64)
		rate = strings.TrimRight(strings.TrimRight(rate, "0"), ".")
		summary.ByIngredientUsageRate[rate]++
	}
	return summary
}

// 未設定の項目も集計に含め、各内訳の合計を総件数と一致させる。
func statsLabel(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return "Unknown"
	}
	return value
}
