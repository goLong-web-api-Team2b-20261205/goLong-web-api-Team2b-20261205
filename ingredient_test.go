package main

import (
	"slices"
	"testing"
)

func TestIngredientSuggestions(t *testing.T) {
	index := newIngredientIndex([]Ingredient{
		{Key: "onion", Name: "玉ねぎ", Aliases: []string{"たまねぎ", "玉葱"}},
		{Key: "egg", Name: "卵", Aliases: []string{"たまご", "タマゴ", "玉子"}},
		{Key: "red onions", Name: "赤玉ねぎ"},
		{Key: "egg white", Name: "卵白"},
	})
	egg := IngredientSuggestion{Name: "卵", Key: "egg"}
	onion := IngredientSuggestion{Name: "玉ねぎ", Key: "onion"}
	for _, tc := range []struct {
		input string
		want  []IngredientSuggestion
	}{
		{"たま", []IngredientSuggestion{egg, onion}},
		{" タマ　", []IngredientSuggestion{egg, onion}},
		{"たまご", []IngredientSuggestion{egg}},
		{"玉ね", []IngredientSuggestion{onion}},
		{"玉葱", []IngredientSuggestion{onion}},
		{"EG", []IngredientSuggestion{egg, {Name: "卵白", Key: "egg white"}}},
		{"ｅｇｇｓ", []IngredientSuggestion{egg}},
		{"OnI", []IngredientSuggestion{onion}},
		{"まねぎ", []IngredientSuggestion{}},
	} {
		got := index.suggest(normalizeSuggestionText(tc.input))
		if got == nil || !slices.Equal(got, tc.want) {
			t.Errorf("%q の候補 = %v, 期待値 = %v", tc.input, got, tc.want)
		}
	}
}

func TestIngredientSuggestionsSharedAlias(t *testing.T) {
	index := newIngredientIndex([]Ingredient{
		{Key: "pepper", Name: "ペッパー", Aliases: []string{"こしょう"}},
		{Key: "black pepper", Name: "黒こしょう", Aliases: []string{"こしょう"}},
	})
	got := index.suggest("こし")
	if len(got) != 2 || got[0].Key != "pepper" || got[1].Key != "black pepper" {
		t.Errorf("同じ別名でも別の食材は辞書順に残す: %v", got)
	}
}
