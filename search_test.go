package main

import (
	"maps"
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
