package main

import (
	"log"
	"net/http"
)

func main() {
	recipes, err := loadRecipes("data/recipes.json")
	if err != nil {
		log.Fatal(err)
	}
	ingredients, err := loadIngredients("static/ingredients.json")
	if err != nil {
		log.Fatal(err)
	}

	log.Println("http://localhost:8080/")
	log.Println("http://localhost:8080/docs.html")
	log.Println("http://localhost:8080/api/v1/recipes")
	log.Fatal(http.ListenAndServe(":8080", recipeRoutes(recipes, ingredients)))
}
