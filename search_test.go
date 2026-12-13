package main

import (
	"encoding/json"
	"maps"
	"math"
	"reflect"
	"slices"
	"testing"
)

func TestNormalizeIngredient(t *testing.T) {
	tests := []struct {
		name  string
		input string
		want  string
	}{
		{name: "T01/title_case", input: "Egg", want: "egg"},
		{name: "T01/uppercase", input: "EGG", want: "egg"},
		{name: "T01/spaces", input: " egg ", want: "egg"},
		{name: "T02/eggs", input: " Eggs ", want: "egg"},
		{name: "T02/onions", input: "onions", want: "onion"},
		{name: "T02/tomatoes", input: "tomatoes", want: "tomato"},
		{name: "T02/lemons", input: "lemons", want: "lemon"},
		{name: "T02/carrots", input: "carrots", want: "carrot"},
		{name: "T02/chicken_breasts", input: "chicken breasts", want: "chicken breast"},
		{name: "T02/cloves", input: "cloves", want: "clove"},
		{name: "T02/buns", input: "buns", want: "bun"},
		{name: "T03/asparagus", input: "asparagus", want: "asparagus"},
		{name: "T03/molasses", input: "molasses", want: "molasses"},
		{name: "T03/eggplant", input: "eggplant", want: "eggplant"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := normalizeIngredient(tt.input); got != tt.want {
				t.Errorf("normalizeIngredient(%q) = %q, want %q", tt.input, got, tt.want)
			}
		})
	}
}

func TestNormalizeIngredients(t *testing.T) {
	// T04-1: 表記ゆれと同じ名前の重複をまとめる。
	names := []string{"Egg", "eggs", "onion", "onion"}
	original := slices.Clone(names)
	want := map[string]struct{}{"egg": {}, "onion": {}}

	got := normalizeIngredients(names)
	if !maps.Equal(got, want) {
		t.Errorf("normalizeIngredients(%q) = %v, want %v", original, got, want)
	}
	if !slices.Equal(names, original) {
		t.Errorf("入力が変化しました: got %q, want %q", names, original)
	}
}

func TestCompareIngredients(t *testing.T) {
	tests := []struct {
		name        string
		owned       map[string]struct{}
		required    map[string]struct{}
		wantMatched []string
		wantMissing []string
	}{
		{
			name:        "T05-1_T06-1_T10-1/分類と不要な所持食材の除外",
			owned:       map[string]struct{}{"egg": {}, "milk": {}, "tomato": {}},
			required:    map[string]struct{}{"sugar": {}, "milk": {}, "egg": {}},
			wantMatched: []string{"egg", "milk"},
			wantMissing: []string{"sugar"},
		},
		{
			name:        "T06-2_T11-1/全件一致",
			owned:       map[string]struct{}{"egg": {}, "onion": {}},
			required:    map[string]struct{}{"egg": {}},
			wantMatched: []string{"egg"},
			wantMissing: []string{},
		},
		{
			name:        "T05-2_T11-2/一致なし",
			owned:       map[string]struct{}{"egg": {}},
			required:    map[string]struct{}{"eggplant": {}},
			wantMatched: []string{},
			wantMissing: []string{"eggplant"},
		},
		{
			name:        "T10-2/両方の一覧を昇順にする",
			owned:       map[string]struct{}{"onion": {}, "egg": {}, "milk": {}},
			required:    map[string]struct{}{"onion": {}, "egg": {}, "milk": {}, "sugar": {}, "rice": {}},
			wantMatched: []string{"egg", "milk", "onion"},
			wantMissing: []string{"rice", "sugar"},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			ownedBefore := maps.Clone(tt.owned)
			requiredBefore := maps.Clone(tt.required)

			matched, missing := compareIngredients(tt.owned, tt.required)
			if matched == nil || !slices.Equal(matched, tt.wantMatched) {
				t.Errorf("matched = %#v, want %#v", matched, tt.wantMatched)
			}
			if missing == nil || !slices.Equal(missing, tt.wantMissing) {
				t.Errorf("missing = %#v, want %#v", missing, tt.wantMissing)
			}
			if !maps.Equal(tt.owned, ownedBefore) {
				t.Errorf("所持食材が変化しました: got %v, want %v", tt.owned, ownedBefore)
			}
			if !maps.Equal(tt.required, requiredBefore) {
				t.Errorf("必要食材が変化しました: got %v, want %v", tt.required, requiredBefore)
			}
		})
	}
}

func TestCalculateIngredientUsageRate(t *testing.T) {
	const tolerance = 1e-9
	tests := []struct {
		name         string
		matchedCount int
		ownedCount   int
		want         float64
	}{
		{name: "3_of_4", matchedCount: 3, ownedCount: 4, want: 75},
		{name: "2_of_3", matchedCount: 2, ownedCount: 3, want: 200.0 / 3},
		{name: "1_of_1", matchedCount: 1, ownedCount: 1, want: 100},
		{name: "0_of_1", matchedCount: 0, ownedCount: 1, want: 0},
		{name: "0_of_4", matchedCount: 0, ownedCount: 4, want: 0},
		{name: "3_of_3", matchedCount: 3, ownedCount: 3, want: 100},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := calculateIngredientUsageRate(tt.matchedCount, tt.ownedCount)
			if !(math.Abs(got-tt.want) <= tolerance) {
				t.Errorf("calculateIngredientUsageRate(%d, %d) = %v, want %v", tt.matchedCount, tt.ownedCount, got, tt.want)
			}
		})
	}
}

func TestSearchRecipes(t *testing.T) {
	t.Run("T08-1_T13-1/表記ゆれと重複を含む検索", func(t *testing.T) {
		recipes := []Recipe{
			{
				ID: "r1", Name: "Egg and rice", Category: "Main", Country: "Japan",
				ImageURL:    "https://example.com/r1.jpg",
				Ingredients: []string{"Eggs", "egg", "onion", "rice"},
			},
			{ID: "r2", Ingredients: []string{"eggplant"}},
		}
		ingredients := []string{"Egg", "eggs", "onion", "milk"}
		recipesBefore := slices.Clone(recipes)
		for i := range recipesBefore {
			recipesBefore[i].Ingredients = slices.Clone(recipesBefore[i].Ingredients)
		}
		ingredientsBefore := slices.Clone(ingredients)

		results := searchRecipes(recipes, ingredients)
		if !reflect.DeepEqual(recipes, recipesBefore) {
			t.Errorf("レシピ一覧が変化しました: got %#v, want %#v", recipes, recipesBefore)
		}
		if !slices.Equal(ingredients, ingredientsBefore) {
			t.Errorf("所持食材が変化しました: got %q, want %q", ingredients, ingredientsBefore)
		}

		if len(results) != 1 {
			t.Fatalf("検索結果は %d 件でした。期待値は1件です", len(results))
		}
		result := results[0]
		const wantRate = 200.0 / 3
		if !(math.Abs(result.IngredientUsageRate-wantRate) <= 1e-9) {
			t.Errorf("活用率 = %v, want %v", result.IngredientUsageRate, wantRate)
		}
		result.IngredientUsageRate = 0 // 活用率は上の許容誤差付き比較で検証済み。
		want := SearchResult{
			ID: "r1", Name: "Egg and rice", Category: "Main", Country: "Japan",
			ImageURL:           "https://example.com/r1.jpg",
			MatchedIngredients: []string{"egg", "onion"},
			MissingIngredients: []string{"rice"},
		}
		if !reflect.DeepEqual(result, want) {
			t.Errorf("検索結果 = %#v, want %#v", result, want)
		}
	})

	t.Run("T09-1/未登録食材を分母に含める", func(t *testing.T) {
		recipes := []Recipe{{ID: "r1", Ingredients: []string{"egg"}}}
		results := searchRecipes(recipes, []string{"egg", "unknown-food"})
		want := []SearchResult{{
			ID:                  "r1",
			MatchedIngredients:  []string{"egg"},
			MissingIngredients:  []string{},
			IngredientUsageRate: 50,
		}}
		if !reflect.DeepEqual(results, want) {
			t.Errorf("検索結果 = %#v, want %#v", results, want)
		}
	})

	emptyResultTests := []struct {
		name    string
		recipes []Recipe
	}{
		{name: "T11-3/一致なし", recipes: []Recipe{{ID: "r2", Ingredients: []string{"eggplant"}}}},
		{name: "T11-4/レシピ一覧が空", recipes: []Recipe{}},
	}
	for _, tt := range emptyResultTests {
		t.Run(tt.name, func(t *testing.T) {
			results := searchRecipes(tt.recipes, []string{"egg"})
			if results == nil || len(results) != 0 {
				t.Fatalf("検索結果 = %#v, want 非nilの空スライス", results)
			}
			data, err := json.Marshal(results)
			if err != nil {
				t.Fatal(err)
			}
			if string(data) != "[]" {
				t.Errorf("検索結果のJSON = %s, want []", data)
			}
		})
	}
}

func TestSearchResultJSON(t *testing.T) {
	// T12-1: JSONのキーと値を順序に依存せず検証する。
	result := SearchResult{
		ID: "r1", Name: "Egg", Category: "Main", Country: "Japan",
		ImageURL:            "https://example.com/r1.jpg",
		MatchedIngredients:  []string{"egg"},
		MissingIngredients:  []string{},
		IngredientUsageRate: 75,
	}
	data, err := json.Marshal(result)
	if err != nil {
		t.Fatal(err)
	}
	var got map[string]any
	if err := json.Unmarshal(data, &got); err != nil {
		t.Fatal(err)
	}
	want := map[string]any{
		"id":                  "r1",
		"name":                "Egg",
		"category":            "Main",
		"country":             "Japan",
		"imageUrl":            "https://example.com/r1.jpg",
		"matchedIngredients":  []any{"egg"},
		"missingIngredients":  []any{},
		"ingredientUsageRate": float64(75),
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("検索結果のJSON = %s, want %v", data, want)
	}
}

func searchResultFixtures() []SearchResult {
	return []SearchResult{
		{ID: "A", Name: "Soup", IngredientUsageRate: 100, MissingIngredients: []string{"salt", "rice"}},
		{ID: "B", MatchedIngredients: []string{"egg"}, IngredientUsageRate: 75},
		{ID: "C", IngredientUsageRate: 75, MissingIngredients: []string{"salt"}},
		{ID: "D", IngredientUsageRate: 100, MissingIngredients: []string{"salt"}},
		{ID: "E", IngredientUsageRate: 75},
		{ID: "F", IngredientUsageRate: 50, MissingIngredients: []string{"salt", "rice", "milk"}},
	}
}

func resultIDs(results []SearchResult) []string {
	ids := make([]string, 0, len(results))
	for _, result := range results {
		ids = append(ids, result.ID)
	}
	return ids
}

func TestFilterRecipes(t *testing.T) {
	zero, one, two := 0, 1, 2
	basic := searchResultFixtures()
	fractional := []SearchResult{{ID: "fraction", IngredientUsageRate: 200.0 / 3}}
	for _, tc := range []struct {
		name  string
		input []SearchResult
		max   *int
		min   float64
		ids   []string
	}{
		{"default", basic, nil, 0, []string{"A", "B", "C", "D", "E", "F"}},
		{"missing", basic, &one, 0, []string{"B", "C", "D", "E"}},
		{"rate", basic, nil, 80, []string{"A", "D"}},
		{"both", basic, &one, 80, []string{"D"}},
		{"zero_missing", basic, &zero, 0, []string{"B", "E"}},
		{"inclusive_missing", basic, &two, 0, []string{"A", "B", "C", "D", "E"}},
		{"inclusive_rate", basic, nil, 75, []string{"A", "B", "C", "D", "E"}},
		{"66.6", fractional, nil, 66.6, []string{"fraction"}},
		{"66.7", fractional, nil, 66.7, []string{}},
		{"67", fractional, nil, 67, []string{}},
		{"no_match", basic, &zero, 100, []string{}},
		{"empty", []SearchResult{}, nil, 0, []string{}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			before, err := json.Marshal(tc.input)
			if err != nil {
				t.Fatal(err)
			}
			got := filterRecipes(tc.input, tc.max, tc.min)
			if got == nil || !slices.Equal(resultIDs(got), tc.ids) {
				t.Errorf("結果 = %#v、期待ID = %v", got, tc.ids)
			}
			after, err := json.Marshal(tc.input)
			if err != nil {
				t.Fatal(err)
			}
			if string(before) != string(after) {
				t.Error("入力が変更されました")
			}
		})
	}
}

func TestSortRecipes(t *testing.T) {
	basic := searchResultFixtures()
	fractional := []SearchResult{{ID: "A", IngredientUsageRate: 66.66}, {ID: "B", IngredientUsageRate: 66.67}}
	lexical := []SearchResult{{ID: "2"}, {ID: "10"}}
	type testCase struct {
		name, order string
		input       []SearchResult
		ids         []string
	}
	cases := []testCase{
		{"all_by_rate", "usageRate", basic, []string{"D", "A", "B", "E", "C", "F"}},
		{"rate_tie", "usageRate", []SearchResult{basic[0], basic[3]}, []string{"D", "A"}},
		{"rate_id_tie", "usageRate", []SearchResult{basic[4], basic[1]}, []string{"B", "E"}},
		{"all_by_missing", "missingCount", basic, []string{"B", "E", "D", "C", "A", "F"}},
		{"missing_tie", "missingCount", []SearchResult{basic[2], basic[3]}, []string{"D", "C"}},
		{"missing_id_tie", "missingCount", []SearchResult{basic[4], basic[1]}, []string{"B", "E"}},
	}
	for _, order := range []string{"usageRate", "missingCount"} {
		cases = append(cases,
			testCase{"fraction/" + order, order, fractional, []string{"B", "A"}},
			testCase{"empty/" + order, order, []SearchResult{}, []string{}},
			testCase{"single/" + order, order, basic[:1], []string{"A"}},
			testCase{"lexical/" + order, order, lexical, []string{"10", "2"}},
		)
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := slices.Clone(tc.input)
			before := make(map[string]SearchResult)
			for _, item := range got {
				item.MatchedIngredients = slices.Clone(item.MatchedIngredients)
				item.MissingIngredients = slices.Clone(item.MissingIngredients)
				before[item.ID] = item
			}
			sortRecipes(got, tc.order)
			if !slices.Equal(resultIDs(got), tc.ids) {
				t.Errorf("ID順序 = %v、期待値 = %v", resultIDs(got), tc.ids)
			}
			for _, item := range got {
				if !reflect.DeepEqual(item, before[item.ID]) {
					t.Errorf("結果が変更されました: %v", item.ID)
				}
			}
		})
	}
}
