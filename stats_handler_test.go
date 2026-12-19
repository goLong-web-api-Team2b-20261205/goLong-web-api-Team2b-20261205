package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
)

func TestRecipeStats(t *testing.T) {
	cases := []struct {
		name    string
		recipes []Recipe
		want    string
	}{
		{
			name: "カテゴリ・国・食材・必要食材数を集計し同じ料理の重複食材は一度だけ数える",
			recipes: []Recipe{
				{Category: "Seafood", Country: "Japan", Ingredients: []string{" Egg ", "eggs", "Salmon"}},
				{Category: "Seafood", Country: "Spain", Ingredients: []string{"salmon", "onion"}},
				{Category: "Side", Country: "Japan", Ingredients: []string{"egg", " "}},
			},
			want: `{
				"totalRecipes":3, "byCategory":{"Seafood":2,"Side":1}, "byCountry":{"Japan":2,"Spain":1},
				"byIngredient":{"egg":2,"salmon":2,"onion":1}, "byIngredientCount":{"1":1,"2":2}
			}`,
		},
		{
			name: "前後の空白を除き未設定はUnknownにまとめる",
			recipes: []Recipe{
				{Category: " Side ", Country: ""},
				{Category: " ", Country: " Japan "},
				{},
			},
			want: `{
				"totalRecipes":3, "byCategory":{"Side":1,"Unknown":2}, "byCountry":{"Japan":1,"Unknown":2},
				"byIngredient":{}, "byIngredientCount":{"0":3}
			}`,
		},
		{
			name: "レシピがなければ総件数0と空の内訳を返す",
			want: `{"totalRecipes":0,"byCategory":{},"byCountry":{},"byIngredient":{},"byIngredientCount":{}}`,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			response := httptest.NewRecorder()
			request := httptest.NewRequest(http.MethodGet, "/api/v1/recipes/stats", nil)
			recipeRoutes(tc.recipes, nil).ServeHTTP(response, request)

			if response.Code != http.StatusOK {
				t.Fatalf("ステータス = %d、本文 = %s", response.Code, response.Body)
			}
			if got := response.Header().Get("Content-Type"); got != "application/json" {
				t.Errorf("Content-Type = %q", got)
			}
			if got := response.Header().Get("Access-Control-Allow-Origin"); got != "*" {
				t.Errorf("Access-Control-Allow-Origin = %q", got)
			}

			var got, want map[string]any
			if err := json.Unmarshal(response.Body.Bytes(), &got); err != nil {
				t.Fatal(err)
			}
			if err := json.Unmarshal([]byte(tc.want), &want); err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(got, want) {
				t.Errorf("集計結果 = %s、期待値 = %s", response.Body, tc.want)
			}
		})
	}
}

func TestRecipeStatsWithIngredients(t *testing.T) {
	handler := recipeRoutes([]Recipe{
		{Ingredients: []string{"egg", "onion", " "}},
		{Ingredients: []string{"Eggs", "salt", "salt"}},
		{Ingredients: []string{"milk"}},
	}, nil)
	cases := []struct {
		name  string
		query string
		want  string
	}{
		{
			name:  "一致した料理だけを集計し手持ちの重複も除く",
			query: "ingredients=egg&ingredients=%20Eggs%20&ingredients=onions",
			want:  `{"matchedRecipes":2,"byMissingCount":{"0":1,"1":1},"byIngredientUsageRate":{"50":1,"100":1}}`,
		},
		{
			name:  "活用率は所持食材数を分母にして小数第2位まで表示する",
			query: "ingredients=egg&ingredients=onion&ingredients=rice",
			want:  `{"matchedRecipes":2,"byMissingCount":{"0":1,"1":1},"byIngredientUsageRate":{"33.33":1,"66.67":1}}`,
		},
		{
			name:  "不足0種類の指定を省略せず全レシピの集計は維持する",
			query: "ingredients=egg&ingredients=onion&maxMissing=0",
			want:  `{"matchedRecipes":1,"byMissingCount":{"0":1},"byIngredientUsageRate":{"100":1},"byIngredient":{"egg":2,"onion":1,"salt":1,"milk":1}}`,
		},
		{
			name:  "活用率を表示用に丸める前に下限と比較する",
			query: "ingredients=egg&ingredients=onion&ingredients=rice&minIngredientUsageRate=66.67",
			want:  `{"matchedRecipes":0,"byMissingCount":{},"byIngredientUsageRate":{}}`,
		},
		{
			name:  "境界値を含めて両条件で絞り込みページ指定には影響されない",
			query: "ingredients=egg&ingredients=onion&maxMissing=1&minIngredientUsageRate=50&page=2&limit=1",
			want:  `{"matchedRecipes":2,"byMissingCount":{"0":1,"1":1},"byIngredientUsageRate":{"50":1,"100":1}}`,
		},
		{
			name:  "該当なしなら空の内訳を返す",
			query: "ingredients=rice",
			want:  `{"matchedRecipes":0,"byMissingCount":{},"byIngredientUsageRate":{}}`,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			response := httptest.NewRecorder()
			request := httptest.NewRequest(http.MethodGet, "/api/v1/recipes/stats?"+tc.query, nil)
			handler.ServeHTTP(response, request)
			if response.Code != http.StatusOK {
				t.Fatalf("ステータス = %d、本文 = %s", response.Code, response.Body)
			}
			var got, want map[string]any
			if err := json.Unmarshal(response.Body.Bytes(), &got); err != nil {
				t.Fatal(err)
			}
			if err := json.Unmarshal([]byte(tc.want), &want); err != nil {
				t.Fatal(err)
			}
			for key, expected := range want {
				if !reflect.DeepEqual(got[key], expected) {
					t.Errorf("%s = %v、期待値 = %v", key, got[key], expected)
				}
			}
			if got["totalRecipes"] != float64(3) {
				t.Errorf("全レシピ件数 = %v、期待値 = 3", got["totalRecipes"])
			}
		})
	}
}

func TestRecipeStatsMatchesFilteredSearch(t *testing.T) {
	handler := recipeRoutes([]Recipe{
		{Ingredients: []string{"egg", "onion", "salt"}},
		{Ingredients: []string{"egg", "onion", "salt", "milk"}},
		{Ingredients: []string{"onion"}},
	}, nil)
	query := "?ingredients=egg&ingredients=onion&maxMissing=1&minIngredientUsageRate=100"
	get := func(path string, target any) {
		t.Helper()
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/v1/recipes/"+path+query, nil))
		if response.Code != http.StatusOK {
			t.Fatalf("%s: %d %s", path, response.Code, response.Body)
		}
		if err := json.Unmarshal(response.Body.Bytes(), target); err != nil {
			t.Fatal(err)
		}
	}
	var search searchResponse
	var stats recipeMatchStats
	get("search", &search)
	get("stats", &stats)
	if stats.MatchedRecipes != 1 || stats.MatchedRecipes != search.Meta.Total ||
		stats.ByMissingCount[1] != 1 || stats.ByIngredientUsageRate["100"] != 1 {
		t.Fatalf("両条件を満たす1件のみを期待、検索 = %+v、集計 = %+v", search.Meta, stats)
	}
}

func TestRecipeStatsInvalidQuery(t *testing.T) {
	handler := recipeRoutes(nil, nil)
	for _, query := range []string{
		"ingredients=",
		"ingredients=egg&ingredients=%20",
		"ingredients=egg" + strings.Repeat("&ingredients=egg", 50),
		"ingredients=%ZZ",
		"ingredients=egg&maxMissing=-1",
		"ingredients=egg&maxMissing=1e1",
		"ingredients=egg&maxMissing=0&maxMissing=1",
		"ingredients=egg&minIngredientUsageRate=100.000000000000001",
		"ingredients=egg&minIngredientUsageRate=1e1",
		"ingredients=egg&minIngredientUsageRate=0&minIngredientUsageRate=100",
	} {
		response := httptest.NewRecorder()
		request := httptest.NewRequest(http.MethodGet, "/api/v1/recipes/stats?"+query, nil)
		handler.ServeHTTP(response, request)
		var got map[string]string
		if response.Code != http.StatusBadRequest || json.Unmarshal(response.Body.Bytes(), &got) != nil || got["error"] == "" {
			t.Errorf("%s に対して400とエラー文を期待、ステータス = %d、本文 = %s", query, response.Code, response.Body)
		}
	}
}

func TestRecipeStatsMethodNotAllowed(t *testing.T) {
	response := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodPost, "/api/v1/recipes/stats", nil)
	recipeRoutes(nil, nil).ServeHTTP(response, request)

	if response.Code != http.StatusMethodNotAllowed {
		t.Fatalf("ステータス = %d、本文 = %s", response.Code, response.Body)
	}
	if got := response.Header().Get("Allow"); got != http.MethodGet {
		t.Errorf("Allow = %q", got)
	}
	var got map[string]string
	if err := json.Unmarshal(response.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got["error"] == "" {
		t.Error("エラーメッセージがありません")
	}
}
