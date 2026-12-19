package main

import (
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Ingredient は画面と候補検索で共有する食材辞書の1件です。
type Ingredient struct {
	Key     string   `json:"key"`
	Name    string   `json:"name"`
	Aliases []string `json:"aliases"`
}

type IngredientSuggestion struct {
	Name string `json:"name"`
	Key  string `json:"key"`
}

type ingredientTerm struct {
	text       string
	suggestion IngredientSuggestion
}

type ingredientIndex []ingredientTerm

func normalizeSuggestionText(value string) string {
	return strings.Map(func(r rune) rune {
		switch {
		case 'ァ' <= r && r <= 'ヶ':
			return r - 'ァ' + 'ぁ'
		case '！' <= r && r <= '～':
			r -= '！' - '!'
		}
		return unicode.ToLower(r)
	}, strings.TrimSpace(value))
}

// 表示名、別名、英語キーを検索用に展開し、起動時に一度だけ並べ替えます。
func newIngredientIndex(ingredients []Ingredient) ingredientIndex {
	var index ingredientIndex
	for _, item := range ingredients {
		suggestion := IngredientSuggestion{Name: item.Name, Key: item.Key}
		add := func(text string) {
			index = append(index, ingredientTerm{normalizeSuggestionText(text), suggestion})
		}
		add(item.Name)
		add(item.Key)
		for _, alias := range item.Aliases {
			add(alias)
		}
		for plural, singular := range ingredientSingularForms {
			if singular == item.Key {
				add(plural)
			}
		}
	}
	// 一致した語が短い順（完全一致が先）、同じ長さなら辞書の掲載順。
	slices.SortStableFunc(index, func(a, b ingredientTerm) int {
		return utf8.RuneCountInString(a.text) - utf8.RuneCountInString(b.text)
	})
	return index
}

func (index ingredientIndex) suggest(prefix string) []IngredientSuggestion {
	found := []IngredientSuggestion{}
	seen := make(map[string]bool)
	for _, term := range index {
		if !strings.HasPrefix(term.text, prefix) || seen[term.suggestion.Key] {
			continue
		}
		seen[term.suggestion.Key] = true
		found = append(found, term.suggestion)
	}
	return found
}
