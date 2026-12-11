package main

// IngredientDetail は詳細画面に表示する食材名と分量です。
type IngredientDetail struct {
	Name   string `json:"name"`
	Amount string `json:"amount"`
}

// Recipe は一覧・詳細・集計と食材検索で共用するレシピです。
type Recipe struct {
	ID                string             `json:"id"`
	Name              string             `json:"name"`
	Category          string             `json:"category"`
	Country           string             `json:"country"`
	Ingredients       []string           `json:"ingredients"`
	IngredientDetails []IngredientDetail `json:"ingredientDetails"`
	Instructions      string             `json:"instructions"`
	ImageURL          string             `json:"imageUrl"`
}
