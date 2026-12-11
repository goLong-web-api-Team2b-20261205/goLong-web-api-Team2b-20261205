package main

import "strings"

// ingredientSingularForms は複数形の食材名と対応する単数形の一覧です。
var ingredientSingularForms = map[string]string{
	"eggs":            "egg",
	"onions":          "onion",
	"tomatoes":        "tomato",
	"lemons":          "lemon",
	"carrots":         "carrot",
	"chicken breasts": "chicken breast",
	"cloves":          "clove",
	"buns":            "bun",
}

// normalizeIngredient は食材名の空白と大文字小文字、登録済みの複数形を統一します。
func normalizeIngredient(name string) string {
	name = strings.TrimSpace(name)
	name = strings.ToLower(name)
	if singular, ok := ingredientSingularForms[name]; ok {
		return singular
	}
	return name
}
