package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
)

func TestRecipeDetail(t *testing.T) {
	recipe := Recipe{
		ID:                "42",
		Name:              "野菜炒め",
		Category:          "Side",
		Country:           "Japan",
		Ingredients:       []string{"キャベツ", "塩"},
		IngredientDetails: []IngredientDetail{{Name: "キャベツ", Amount: "200 g"}, {Name: "塩", Amount: ""}},
		Instructions:      "野菜を切る。\nフライパンで炒める。",
		ImageURL:          "https://example.com/recipes/42.jpg",
	}
	handler := recipeRoutes([]Recipe{{ID: "41"}, recipe}, nil)

	t.Run("指定したレシピの詳細を返す", func(t *testing.T) {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/v1/recipes/42", nil))

		if response.Code != http.StatusOK {
			t.Fatalf("ステータス = %d、本文 = %s", response.Code, response.Body)
		}
		if got := response.Header().Get("Content-Type"); got != "application/json" {
			t.Errorf("Content-Type = %q", got)
		}
		if got := response.Header().Get("Access-Control-Allow-Origin"); got != "*" {
			t.Errorf("Access-Control-Allow-Origin = %q", got)
		}

		var got Recipe
		if err := json.NewDecoder(response.Body).Decode(&got); err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(got, recipe) {
			t.Errorf("詳細の応答 = %+v、期待値 = %+v", got, recipe)
		}
	})

	t.Run("存在しないIDは404のJSONを返す", func(t *testing.T) {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/v1/recipes/999", nil))

		if response.Code != http.StatusNotFound {
			t.Fatalf("ステータス = %d、本文 = %s", response.Code, response.Body)
		}
		var got map[string]string
		if err := json.NewDecoder(response.Body).Decode(&got); err != nil {
			t.Fatal(err)
		}
		if got["error"] != "レシピが見つかりません" {
			t.Errorf("エラーの応答 = %+v", got)
		}
	})

	t.Run("POSTは405を返す", func(t *testing.T) {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodPost, "/api/v1/recipes/42", nil))

		if response.Code != http.StatusMethodNotAllowed {
			t.Fatalf("ステータス = %d、本文 = %s", response.Code, response.Body)
		}
		if got := response.Header().Get("Allow"); got != http.MethodGet {
			t.Errorf("Allow = %q", got)
		}
	})
}

func TestStaticFileServing(t *testing.T) {
	handler := recipeRoutes(nil, nil)

	t.Run("ルートでindex.htmlを返す", func(t *testing.T) {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/", nil))

		if response.Code != http.StatusOK {
			t.Fatalf("ステータス = %d", response.Code)
		}
		if got := response.Header().Get("Content-Type"); !strings.HasPrefix(got, "text/html") {
			t.Errorf("Content-Type = %q", got)
		}
	})

	t.Run("docs.htmlを返す", func(t *testing.T) {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/docs.html", nil))

		if response.Code != http.StatusOK {
			t.Fatalf("ステータス = %d", response.Code)
		}
		if got := response.Header().Get("Content-Type"); !strings.HasPrefix(got, "text/html") {
			t.Errorf("Content-Type = %q", got)
		}
	})

	t.Run("存在しない静的ファイルは404を返す", func(t *testing.T) {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/not-found.html", nil))

		if response.Code != http.StatusNotFound {
			t.Fatalf("ステータス = %d", response.Code)
		}
	})

	t.Run("未定義のAPIパスは404のJSONを返す", func(t *testing.T) {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/v1/unknown", nil))

		if response.Code != http.StatusNotFound {
			t.Fatalf("ステータス = %d、本文 = %s", response.Code, response.Body)
		}
		if got := response.Header().Get("Content-Type"); got != "application/json" {
			t.Errorf("Content-Type = %q", got)
		}
		var got map[string]string
		if err := json.NewDecoder(response.Body).Decode(&got); err != nil {
			t.Fatal(err)
		}
		if got["error"] != "エンドポイントが見つかりません" {
			t.Errorf("エラーの応答 = %+v", got)
		}
	})
}
