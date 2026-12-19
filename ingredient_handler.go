package main

import (
	"net/http"
	"net/url"
	"unicode/utf8"
)

type ingredientSuggestionsResponse struct {
	Suggestions []IngredientSuggestion `json:"suggestions"`
}

func ingredientSuggestionsHandler(ingredients []Ingredient) http.HandlerFunc {
	index := newIngredientIndex(ingredients)
	return func(w http.ResponseWriter, r *http.Request) {
		if !requireGet(w, r) {
			return
		}
		query, err := url.ParseQuery(r.URL.RawQuery)
		if err != nil {
			writeError(w, http.StatusBadRequest, "クエリパラメータの形式が正しくありません")
			return
		}
		if len(query["q"]) != 1 || !utf8.ValidString(query.Get("q")) {
			writeError(w, http.StatusBadRequest, "検索語 q をUTF-8で1つ指定してください。")
			return
		}
		prefix := normalizeSuggestionText(query.Get("q"))
		if utf8.RuneCountInString(prefix) < 2 {
			writeError(w, http.StatusBadRequest, "食材名を2文字以上入力してください。")
			return
		}

		// 画面側で追加済みの食材を除いてから4件に絞れるよう、候補をすべて返します。
		writeJSON(w, http.StatusOK, ingredientSuggestionsResponse{Suggestions: index.suggest(prefix)})
	}
}
