package main

import (
	"encoding/json"
	"fmt"
	"os"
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
