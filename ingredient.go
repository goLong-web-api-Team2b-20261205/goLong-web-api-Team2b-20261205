package main

// Ingredient は画面と候補検索で共有する食材辞書の1件です。
type Ingredient struct {
	Key     string   `json:"key"`
	Name    string   `json:"name"`
	Aliases []string `json:"aliases"`
}
