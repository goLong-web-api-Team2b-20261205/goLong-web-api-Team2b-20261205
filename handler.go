package main

import (
	"encoding/json"
	"log"
	"net/http"
)

type recipeCard struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Category string `json:"category"`
	Country  string `json:"country"`
	ImageURL string `json:"imageUrl"`
}

type recipeListResponse struct {
	Data []recipeCard `json:"data"`
	Meta pageMeta     `json:"meta"`
}

func recipeRoutes(recipes []Recipe, ingredients []Ingredient) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/v1/ingredients/suggestions", ingredientSuggestionsHandler(ingredients))
	mux.HandleFunc("/api/v1/recipes/stats", recipeStatsHandler(recipes))
	mux.HandleFunc("/api/v1/recipes/search", func(w http.ResponseWriter, r *http.Request) {
		handleSearch(w, r, recipes)
	})
	mux.HandleFunc("/api/v1/recipes", func(w http.ResponseWriter, r *http.Request) {
		listRecipes(w, r, recipes)
	})
	mux.HandleFunc("/api/v1/recipes/{id}", func(w http.ResponseWriter, r *http.Request) {
		showRecipe(w, r, recipes)
	})
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusNotFound, "エンドポイントが見つかりません")
	})
	mux.Handle("/", http.FileServer(http.Dir("static")))
	return mux
}

func listRecipes(w http.ResponseWriter, r *http.Request, recipes []Recipe) {
	if !requireGet(w, r) {
		return
	}

	request, err := parsePageRequest(r.URL.RawQuery)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	pageRecipes, meta := paginate(recipes, request)
	cards := make([]recipeCard, 0, len(pageRecipes))
	for _, recipe := range pageRecipes {
		cards = append(cards, recipeCard{
			ID:       recipe.ID,
			Name:     recipe.Name,
			Category: recipe.Category,
			Country:  recipe.Country,
			ImageURL: recipe.ImageURL,
		})
	}

	writeJSON(w, http.StatusOK, recipeListResponse{Data: cards, Meta: meta})
}

func showRecipe(w http.ResponseWriter, r *http.Request, recipes []Recipe) {
	if !requireGet(w, r) {
		return
	}

	id := r.PathValue("id")
	for _, recipe := range recipes {
		if recipe.ID == id {
			writeJSON(w, http.StatusOK, recipe)
			return
		}
	}

	writeError(w, http.StatusNotFound, "レシピが見つかりません")
}

func requireGet(w http.ResponseWriter, r *http.Request) bool {
	if r.Method == http.MethodGet {
		return true
	}
	w.Header().Set("Allow", http.MethodGet)
	writeError(w, http.StatusMethodNotAllowed, "GET を使用してください")
	return false
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(data); err != nil {
		log.Println("JSON レスポンスの書き込み:", err)
	}
}
