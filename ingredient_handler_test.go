package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"testing"
)

func TestIngredientSuggestionsAPI(t *testing.T) {
	ingredients, err := loadIngredients("static/ingredients.json")
	if err != nil {
		t.Fatal(err)
	}
	handler := recipeRoutes(nil, ingredients)
	request := func(t *testing.T, method, query string, status int) *httptest.ResponseRecorder {
		t.Helper()
		req := httptest.NewRequest(method, "/api/v1/ingredients/suggestions?"+query, nil)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req)
		if w.Code != status || w.Header().Get("Content-Type") != "application/json" ||
			w.Header().Get("Access-Control-Allow-Origin") != "*" {
			t.Fatalf("%s %s: %d %v %s", method, query, w.Code, w.Header(), w.Body)
		}
		return w
	}

	suggest := func(t *testing.T, input string) []IngredientSuggestion {
		t.Helper()
		w := request(t, http.MethodGet, "q="+url.QueryEscape(input), http.StatusOK)
		var response ingredientSuggestionsResponse
		if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil || response.Suggestions == nil {
			t.Fatalf("suggestions 配列を期待: %s", w.Body)
		}
		return response.Suggestions
	}

	t.Run("ひらがなとカタカナから同じ食材を取得", func(t *testing.T) {
		want := []IngredientSuggestion{
			{Name: "卵", Key: "egg"},
			{Name: "玉ねぎ", Key: "onion"},
			{Name: "タマリンドペースト", Key: "tamarind paste"},
		}
		for _, input := range []string{"たま", "　タマ "} {
			if got := suggest(t, input); !slices.Equal(got, want) {
				t.Errorf("%s の候補 = %v", input, got)
			}
		}
	})
	t.Run("英語キーと表示件数を超える候補", func(t *testing.T) {
		if got := suggest(t, "EG"); len(got) == 0 || got[0].Key != "egg" {
			t.Errorf("EG の最初の候補に卵を期待: %v", got)
		}
		if got := suggest(t, "chicken"); len(got) <= 4 || got[0].Key != "chicken" {
			t.Errorf("完全一致を先頭に、5件目以降も必要です: %v", got)
		}
	})
	t.Run("該当なしは空配列", func(t *testing.T) {
		if got := suggest(t, "存在しない食材"); len(got) != 0 {
			t.Errorf("空配列を期待: %v", got)
		}
	})
	t.Run("不正な検索語は400", func(t *testing.T) {
		for _, query := range []string{"", "q=", "q=++", "q=+" + url.QueryEscape("た") + "+", "q=a",
			"q=egg&q=onion", "q=%ZZ", "q=%FF%FF"} {
			w := request(t, http.MethodGet, query, http.StatusBadRequest)
			var body map[string]string
			if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil || body["error"] == "" {
				t.Errorf("%s のエラー応答 = %s", query, w.Body)
			}
		}
	})
	t.Run("GET以外はクエリ検証より先に405", func(t *testing.T) {
		w := request(t, http.MethodPost, "", http.StatusMethodNotAllowed)
		if w.Header().Get("Allow") != http.MethodGet {
			t.Errorf("Allow = %q", w.Header().Get("Allow"))
		}
	})
	t.Run("ブラウザがJSONとして辞書を読み込める", func(t *testing.T) {
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/ingredients.json", nil))
		if w.Code != http.StatusOK || !strings.HasPrefix(w.Header().Get("Content-Type"), "application/json") {
			t.Fatalf("辞書の配信: %d %v", w.Code, w.Header())
		}
	})
}
