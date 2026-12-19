package main

import (
	"encoding/json"
	"fmt"
	"os"
	"strings"
)

// loadRecipes は保存済みのレシピ一覧を読み込む。
func loadRecipes(path string) ([]Recipe, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("レシピファイル %q の読み込み: %w", path, err)
	}

	var recipes []Recipe
	if err := json.Unmarshal(data, &recipes); err != nil {
		return nil, fmt.Errorf("レシピファイル %q の JSON を解析: %w", path, err)
	}
	return recipes, nil
}

// loadIngredients は表示順の基準になる辞書の並びを保って読み込みます。
func loadIngredients(path string) ([]Ingredient, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("食材辞書 %q の読み込み: %w", path, err)
	}
	var ingredients []Ingredient
	if err := json.Unmarshal(data, &ingredients); err != nil {
		return nil, fmt.Errorf("食材辞書 %q の JSON を解析: %w", path, err)
	}
	if len(ingredients) == 0 {
		return nil, fmt.Errorf("食材辞書 %q が空です", path)
	}

	// 別名は複数の食材で共有できますが、検索に渡す英語キーは一意です。
	seen := make(map[string]bool, len(ingredients))
	for i, item := range ingredients {
		if item.Key == "" || item.Key != normalizeIngredient(item.Key) ||
			strings.TrimSpace(item.Name) == "" || item.Aliases == nil {
			return nil, fmt.Errorf("食材辞書 %q の%d件目の key, name, aliases を確認してください", path, i+1)
		}
		if seen[item.Key] {
			return nil, fmt.Errorf("食材辞書 %q のキー %q が重複しています", path, item.Key)
		}
		seen[item.Key] = true
	}
	return ingredients, nil
}
