package main

import (
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"net/url"
	"reflect"
	"slices"
	"strconv"
	"strings"
	"testing"
)

const (
	queryError         = "クエリパラメータの形式が正しくありません"
	ingredientRequired = "食材を1個以上指定してください"
	ingredientLimit    = "食材は50個まで指定できます"
	ingredientEmpty    = "空の食材名は指定できません"
	missingInvalid     = "不足食材数は0以上の整数で指定してください。"
	missingRepeated    = "不足食材数は1つだけ指定してください。"
	rateInvalid        = "食材活用率は0〜100の数値で指定してください。"
	rateRepeated       = "食材活用率は1つだけ指定してください。"
	sortInvalid        = "正しい並べ替え条件を選択してください。"
	sortRepeated       = "並べ替え条件は1つだけ指定してください。"
	pageInvalid        = "page と limit には正の整数を指定してください"
	searchQuery        = "ingredients=egg&ingredients=tomato&ingredients=onion"
)

func checkSearchError(t *testing.T, err error, want string) {
	t.Helper()
	if want == "" {
		if err != nil {
			t.Fatal(err)
		}
		return
	}
	if err == nil || err.Error() != want {
		t.Fatalf("エラー = %v、期待値 = %q", err, want)
	}
}

func TestParseIngredients(t *testing.T) {
	names := make([]string, 51)
	for i := range names {
		names[i] = "food-" + strconv.Itoa(i)
	}
	repeated := slices.Repeat([]string{"egg"}, 51)
	cases := []struct {
		name   string
		values []string
		err    string
	}{
		{"missing", nil, ingredientRequired},
		{"one", names[:1], ""},
		{"two", names[:2], ""},
		{"49", names[:49], ""},
		{"50", names[:50], ""},
		{"51", names, ingredientLimit},
		{"empty", []string{""}, ingredientEmpty},
		{"blank", []string{" \t"}, ingredientEmpty},
		{"mixed", []string{"egg", ""}, ingredientEmpty},
		{"untrimmed", []string{" egg "}, ""},
		{"duplicates", []string{"egg", "egg"}, ""},
		{"unknown", []string{"unknown-food"}, ""},
		{"51_duplicates", repeated, ingredientLimit},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := parseIngredients(tc.values)
			checkSearchError(t, err, tc.err)
			if err == nil && !slices.Equal(got, tc.values) {
				t.Errorf("食材 = %q、期待値 = %q", got, tc.values)
			}
		})
	}
}

func TestParseMaxMissing(t *testing.T) {
	maxInt := int(^uint(0) >> 1)
	type testCase struct {
		values []string
		want   int
		err    string
	}
	cases := []testCase{
		{nil, 0, ""},
		{[]string{"-1"}, 0, missingInvalid},
		{[]string{"0"}, 0, ""},
		{[]string{"1"}, 1, ""},
		{[]string{"100"}, 100, ""},
		{[]string{"01"}, 1, ""},
		{[]string{"+1"}, 1, ""},
		{[]string{"-0"}, 0, ""},
		{[]string{strconv.Itoa(maxInt)}, maxInt, ""},
		{[]string{strconv.FormatUint(uint64(maxInt)+1, 10)}, 0, missingInvalid},
		{[]string{"1", "2"}, 0, missingRepeated},
	}
	for _, value := range []string{"", "1.5", "abc", "1e1", "0x10", "1_0", "１", " 1", "1 "} {
		cases = append(cases, testCase{[]string{value}, 0, missingInvalid})
	}
	for _, tc := range cases {
		t.Run(strconv.Quote(strings.Join(tc.values, ",")), func(t *testing.T) {
			got, err := parseMaxMissing(tc.values)
			checkSearchError(t, err, tc.err)
			if err != nil {
				return
			}
			if len(tc.values) == 0 {
				if got != nil {
					t.Errorf("省略時の期待値は nil")
				}
			} else if got == nil || *got != tc.want {
				t.Errorf("指定値が %d と一致しません", tc.want)
			}
		})
	}
}

func TestParseMinIngredientUsageRate(t *testing.T) {
	type testCase struct {
		values []string
		want   float64
		err    string
	}
	cases := []testCase{
		{nil, 0, ""},
		{[]string{"0"}, 0, ""},
		{[]string{"0.01"}, 0.01, ""},
		{[]string{"50.5"}, 50.5, ""},
		{[]string{"99.99"}, 99.99, ""},
		{[]string{"100"}, 100, ""},
		{[]string{"100.000"}, 100, ""},
		{[]string{"000100.000"}, 100, ""},
		{[]string{"99.99999999999999999"}, 100, ""},
		{[]string{"100.00000000000000001"}, 0, rateInvalid},
		{[]string{"000100.00000000000000001"}, 0, rateInvalid},
		{[]string{"01"}, 1, ""},
		{[]string{"1.0"}, 1, ""},
		{[]string{"1", "2"}, 0, rateRepeated},
	}
	for _, value := range []string{"-0.01", "100.01", "", ".5", "1.", "+1", "-0", "1e1", "0x1p2", "NaN", "Inf", "-Inf", "abc", "50%", " 1", "1 ", "１", "1_0", strings.Repeat("9", 400)} {
		cases = append(cases, testCase{[]string{value}, 0, rateInvalid})
	}
	for _, tc := range cases {
		t.Run(strconv.Quote(strings.Join(tc.values, ",")), func(t *testing.T) {
			got, err := parseMinIngredientUsageRate(tc.values)
			checkSearchError(t, err, tc.err)
			if err == nil && !(math.Abs(got-tc.want) <= 1e-9) {
				t.Errorf("活用率 = %v、期待値 = %v", got, tc.want)
			}
		})
	}
}

func TestParseSearchRequest(t *testing.T) {
	one, two := 1, 2
	for _, tc := range []struct {
		query string
		want  searchRequest
	}{
		{"ingredients=egg", searchRequest{ingredients: []string{"egg"}, sort: "usageRate", pagination: pageRequest{1, 20}}},
		{"ingredients=egg&sort=usageRate", searchRequest{ingredients: []string{"egg"}, sort: "usageRate", pagination: pageRequest{1, 20}}},
		{"ingredients=egg&sort=missingCount", searchRequest{ingredients: []string{"egg"}, sort: "missingCount", pagination: pageRequest{1, 20}}},
		{"ingredients=egg&page=2&limit=10", searchRequest{ingredients: []string{"egg"}, sort: "usageRate", pagination: pageRequest{2, 10}}},
		{"ingredients=egg&ingredients=onion&color=red", searchRequest{ingredients: []string{"egg", "onion"}, sort: "usageRate", pagination: pageRequest{1, 20}}},
		{"ingredients=%20egg%20&maxMissing=%2B1", searchRequest{ingredients: []string{" egg "}, maxMissing: &one, sort: "usageRate", pagination: pageRequest{1, 20}}},
		{"ingredients=egg&maxMissing=2&minIngredientUsageRate=50.5&sort=missingCount&page=2&limit=10", searchRequest{[]string{"egg"}, &two, 50.5, "missingCount", pageRequest{2, 10}}},
	} {
		t.Run(tc.query, func(t *testing.T) {
			got, err := parseSearchRequest(tc.query)
			checkSearchError(t, err, "")
			if !reflect.DeepEqual(got, tc.want) {
				t.Errorf("条件 = %+v、期待値 = %+v", got, tc.want)
			}
		})
	}

	tooMany := url.Values{"ingredients": append(slices.Repeat([]string{"egg"}, 50), "")}.Encode()
	for _, tc := range []struct{ query, err string }{
		{"ingredients=egg&sort=", sortInvalid},
		{"ingredients=egg&sort=unknown", sortInvalid},
		{"ingredients=egg&sort=UsageRate", sortInvalid},
		{"ingredients=egg&sort=usageRate&sort=missingCount", sortRepeated},
		{"ingredients=egg&page=0", pageInvalid},
		{"ingredients=egg&limit=0", pageInvalid},
		{"ingredients=egg&page=1&page=2", pageInvalid},
		{"ingredients=egg&limit=1&limit=2", pageInvalid},
		{"ingredients=%ZZ", queryError},
		{"ingredients=egg&color=%ZZ", queryError},
		{"ingredients=egg&maxMissing=+1", missingInvalid},
		{"color=%ZZ", queryError},
		{"maxMissing=-1", ingredientRequired},
		{tooMany, ingredientLimit},
		{"ingredients=&maxMissing=-1", ingredientEmpty},
		{"ingredients=egg&maxMissing=-1&minIngredientUsageRate=150", missingInvalid},
		{"ingredients=egg&minIngredientUsageRate=150&sort=unknown", rateInvalid},
		{"ingredients=egg&sort=unknown&page=0", sortInvalid},
		{"ingredients=egg&maxMissing=-1&maxMissing=abc", missingRepeated},
		{"ingredients=egg&minIngredientUsageRate=150&minIngredientUsageRate=abc", rateRepeated},
		{"ingredients=egg&sort=unknown&sort=", sortRepeated},
	} {
		t.Run(tc.query, func(t *testing.T) {
			_, err := parseSearchRequest(tc.query)
			checkSearchError(t, err, tc.err)
		})
	}
}

func searchRecipeFixtures() []Recipe {
	recipes := []Recipe{
		{ID: "10001", Name: "オムレツ", Ingredients: []string{"egg", "tomato", "butter"}},
		{ID: "10002", Name: "サラダ", Ingredients: []string{"tomato", "onion"}},
		{ID: "10003", Name: "野菜スープ", Ingredients: []string{"tomato", "onion", "carrot", "salt"}},
		{ID: "10004", Name: "卵サンド", Ingredients: []string{"egg", "bread"}},
		{ID: "10005", Name: "ステーキ", Ingredients: []string{"beef", "salt"}},
	}
	for i := range recipes {
		recipes[i].Category = "Main"
		recipes[i].Country = "Japan"
		recipes[i].ImageURL = "https://example.com/" + recipes[i].ID
	}
	return recipes
}

func callSearch(handler http.Handler, method, query string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, "/api/v1/recipes/search", nil)
	req.URL.RawQuery = query
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, req)
	return w
}

func TestSearchAPI(t *testing.T) {
	for _, tc := range []struct {
		name, query  string
		ids          []string
		meta         pageMeta
		emptyRecipes bool
	}{
		{"default", searchQuery, []string{"10002", "10001", "10003", "10004"}, pageMeta{1, 20, 4, 1}, false},
		{"max", searchQuery + "&maxMissing=1", []string{"10002", "10001", "10004"}, pageMeta{1, 20, 3, 1}, false},
		{"min", searchQuery + "&minIngredientUsageRate=50", []string{"10002", "10001", "10003"}, pageMeta{1, 20, 3, 1}, false},
		{"both", searchQuery + "&maxMissing=1&minIngredientUsageRate=50", []string{"10002", "10001"}, pageMeta{1, 20, 2, 1}, false},
		{"sort", searchQuery + "&sort=missingCount", []string{"10002", "10001", "10004", "10003"}, pageMeta{1, 20, 4, 1}, false},
		{"page1", searchQuery + "&limit=2&page=1", []string{"10002", "10001"}, pageMeta{1, 2, 4, 2}, false},
		{"page2", searchQuery + "&limit=2&page=2", []string{"10003", "10004"}, pageMeta{2, 2, 4, 2}, false},
		{"filter_then_page", searchQuery + "&maxMissing=1&limit=2&page=2", []string{"10004"}, pageMeta{2, 2, 3, 2}, false},
		{"no_matches", "ingredients=unknown-food", []string{}, pageMeta{1, 20, 0, 0}, false},
		{"no_filtered_matches", searchQuery + "&minIngredientUsageRate=100", []string{}, pageMeta{1, 20, 0, 0}, false},
		{"out_of_range", searchQuery + "&limit=2&page=3", []string{}, pageMeta{3, 2, 4, 2}, false},
		{"empty_recipes", searchQuery, []string{}, pageMeta{1, 20, 0, 0}, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			recipes := searchRecipeFixtures()
			if tc.emptyRecipes {
				recipes = nil
			}
			w := callSearch(recipeRoutes(recipes, nil), http.MethodGet, tc.query)
			if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "application/json" {
				t.Fatalf("status = %d, headers = %v, body = %s", w.Code, w.Header(), w.Body)
			}
			var got searchResponse
			if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
				t.Fatal(err)
			}
			if got.Data == nil || !slices.Equal(resultIDs(got.Data), tc.ids) || got.Meta != tc.meta {
				t.Errorf("結果 = %s、期待ID = %v、期待meta = %+v", w.Body, tc.ids, tc.meta)
			}
		})
	}
}

func TestSearchAPIEquivalentQueries(t *testing.T) {
	handler := recipeRoutes(searchRecipeFixtures(), nil)
	readResponse := func(t *testing.T, query string) map[string]any {
		t.Helper()
		w := callSearch(handler, http.MethodGet, query)
		if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "application/json" {
			t.Fatalf("status = %d, headers = %v, body = %s", w.Code, w.Header(), w.Body)
		}
		var body map[string]any
		if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		return body
	}

	want := readResponse(t, searchQuery)
	for _, tc := range []struct{ name, query string }{
		{"T21-04/duplicates", "ingredients=Egg&ingredients=eggs&ingredients=tomato&ingredients=onion"},
		{"T21-11/unknown_key", searchQuery + "&color=red"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := readResponse(t, tc.query); !reflect.DeepEqual(got, want) {
				t.Errorf("検索応答 = %v、基本クエリの応答 = %v", got, want)
			}
		})
	}
}

func TestSearchAPIJSON(t *testing.T) {
	recipes := searchRecipeFixtures()
	before, err := json.Marshal(recipes)
	if err != nil {
		t.Fatal(err)
	}
	w := callSearch(recipeRoutes(recipes, nil), http.MethodGet, searchQuery)
	if w.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", w.Code, w.Body)
	}
	var got map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	rows, ok := got["data"].([]any)
	if !ok || len(rows) != 4 || len(got) != 2 {
		t.Fatalf("検索応答の構造 = %s", w.Body)
	}
	wantMeta := map[string]any{"page": float64(1), "limit": float64(20), "total": float64(4), "totalPages": float64(1)}
	if !reflect.DeepEqual(got["meta"], wantMeta) {
		t.Errorf("meta = %v", got["meta"])
	}
	want := []struct {
		recipe           Recipe
		matched, missing []any
		rate             float64
	}{
		{recipes[1], []any{"onion", "tomato"}, []any{}, 200.0 / 3},
		{recipes[0], []any{"egg", "tomato"}, []any{"butter"}, 200.0 / 3},
		{recipes[2], []any{"onion", "tomato"}, []any{"carrot", "salt"}, 200.0 / 3},
		{recipes[3], []any{"egg"}, []any{"bread"}, 100.0 / 3},
	}
	for i, value := range rows {
		row, ok := value.(map[string]any)
		if !ok {
			t.Fatalf("data[%d] = %v", i, value)
		}
		rate, ok := row["ingredientUsageRate"].(float64)
		if !ok || !(math.Abs(rate-want[i].rate) <= 1e-9) {
			t.Errorf("data[%d] の活用率 = %v", i, row["ingredientUsageRate"])
		}
		delete(row, "ingredientUsageRate")
		recipe := want[i].recipe
		wantRow := map[string]any{
			"id": recipe.ID, "name": recipe.Name, "category": recipe.Category, "country": recipe.Country, "imageUrl": recipe.ImageURL,
			"matchedIngredients": want[i].matched, "missingIngredients": want[i].missing,
		}
		if !reflect.DeepEqual(row, wantRow) {
			t.Errorf("data[%d] = %v、期待値 = %v", i, row, wantRow)
		}
	}
	after, err := json.Marshal(recipes)
	if err != nil {
		t.Fatal(err)
	}
	if string(before) != string(after) {
		t.Error("検索によってレシピを変更しました")
	}
}

func TestSearchAPIErrors(t *testing.T) {
	for _, tc := range []struct {
		method, query, message string
		status                 int
	}{
		{"GET", "", ingredientRequired, 400},
		{"GET", "ingredients=", ingredientEmpty, 400},
		{"GET", searchQuery + "&maxMissing=-1", missingInvalid, 400},
		{"GET", searchQuery + "&minIngredientUsageRate=150", rateInvalid, 400},
		{"GET", searchQuery + "&minIngredientUsageRate=100.00000000000000001", rateInvalid, 400},
		{"GET", searchQuery + "&sort=unknown", sortInvalid, 400},
		{"GET", searchQuery + "&page=0", pageInvalid, 400},
		{"GET", "ingredients=%ZZ", queryError, 400},
		{"POST", searchQuery, "GET を使用してください", 405},
		{"POST", "ingredients=%ZZ", "GET を使用してください", 405},
		{"GET", searchQuery + "&maxMissing=-1&minIngredientUsageRate=150", missingInvalid, 400},
	} {
		t.Run(tc.method+"/"+tc.query, func(t *testing.T) {
			w := callSearch(recipeRoutes(searchRecipeFixtures(), nil), tc.method, tc.query)
			if w.Code != tc.status || w.Header().Get("Content-Type") != "application/json" {
				t.Fatalf("status = %d, headers = %v, body = %s", w.Code, w.Header(), w.Body)
			}
			if tc.status == 405 && w.Header().Get("Allow") != "GET" {
				t.Errorf("Allow = %q", w.Header().Get("Allow"))
			}
			var got map[string]string
			if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
				t.Fatal(err)
			}
			if len(got) != 1 || got["error"] != tc.message {
				t.Errorf("エラー応答 = %s、期待値 = %q", w.Body, tc.message)
			}
		})
	}
}

func TestRecipeListWithSearchRoute(t *testing.T) {
	recipes := searchRecipeFixtures()
	w := httptest.NewRecorder()
	recipeRoutes(recipes, nil).ServeHTTP(w, httptest.NewRequest("GET", "/api/v1/recipes", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", w.Code, w.Body)
	}
	var got struct {
		Data []map[string]string `json:"data"`
		Meta pageMeta            `json:"meta"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if len(got.Data) != 5 || got.Meta != (pageMeta{1, 20, 5, 1}) {
		t.Fatalf("一覧 = %s", w.Body)
	}
	for i, row := range got.Data {
		r := recipes[i]
		want := map[string]string{"id": r.ID, "name": r.Name, "category": r.Category, "country": r.Country, "imageUrl": r.ImageURL}
		if !reflect.DeepEqual(row, want) {
			t.Errorf("一覧[%d] = %v、期待値 = %v", i, row, want)
		}
	}
}
