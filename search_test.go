package main

import (
	"maps"
	"math"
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
