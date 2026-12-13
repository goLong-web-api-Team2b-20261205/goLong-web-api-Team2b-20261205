package main

import (
	"errors"
	"math"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
)

const (
	maxSearchIngredients = 50
	sortByUsageRate      = "usageRate"
	sortByMissingCount   = "missingCount"
)

var usageRateDecimal = regexp.MustCompile(`^[0-9]+(\.[0-9]+)?$`)

type searchRequest struct {
	ingredients            []string
	maxMissing             *int
	minIngredientUsageRate float64
	sort                   string
	pagination             pageRequest
}

func parseSearchRequest(rawQuery string) (searchRequest, error) {
	query, err := url.ParseQuery(rawQuery)
	if err != nil {
		return searchRequest{}, errors.New("クエリパラメータの形式が正しくありません")
	}
	ingredients, err := parseIngredients(query["ingredients"])
	if err != nil {
		return searchRequest{}, err
	}
	maxMissing, err := parseMaxMissing(query["maxMissing"])
	if err != nil {
		return searchRequest{}, err
	}
	minRate, err := parseMinIngredientUsageRate(query["minIngredientUsageRate"])
	if err != nil {
		return searchRequest{}, err
	}

	sortBy := sortByUsageRate
	switch values := query["sort"]; len(values) {
	case 0:
	case 1:
		sortBy = values[0]
		if sortBy != sortByUsageRate && sortBy != sortByMissingCount {
			return searchRequest{}, errors.New("正しい並べ替え条件を選択してください。")
		}
	default:
		return searchRequest{}, errors.New("並べ替え条件は1つだけ指定してください。")
	}
	pagination, err := parsePageRequest(rawQuery)
	if err != nil {
		return searchRequest{}, err
	}

	return searchRequest{
		ingredients: ingredients, maxMissing: maxMissing,
		minIngredientUsageRate: minRate, sort: sortBy, pagination: pagination,
	}, nil
}

func parseIngredients(values []string) ([]string, error) {
	if len(values) == 0 {
		return nil, errors.New("食材を1個以上指定してください")
	}
	if len(values) > maxSearchIngredients {
		return nil, errors.New("食材は50個まで指定できます")
	}
	for _, value := range values {
		if strings.TrimSpace(value) == "" {
			return nil, errors.New("空の食材名は指定できません")
		}
	}
	return values, nil
}

func parseMaxMissing(values []string) (*int, error) {
	if len(values) == 0 {
		return nil, nil
	}
	if len(values) > 1 {
		return nil, errors.New("不足食材数は1つだけ指定してください。")
	}
	count, err := strconv.Atoi(values[0])
	if err != nil || count < 0 {
		return nil, errors.New("不足食材数は0以上の整数で指定してください。")
	}
	return &count, nil
}

func parseMinIngredientUsageRate(values []string) (float64, error) {
	if len(values) == 0 {
		return 0, nil
	}
	if len(values) > 1 {
		return 0, errors.New("食材活用率は1つだけ指定してください。")
	}
	invalidRate := errors.New("食材活用率は0〜100の数値で指定してください。")
	value := values[0]
	if !usageRateDecimal.MatchString(value) {
		return 0, invalidRate
	}
	// float64 では 100 をわずかに超えた値が 100 に丸められるため、先に10進表記を確認します。
	whole, fraction, _ := strings.Cut(value, ".")
	whole = strings.TrimLeft(whole, "0")
	if len(whole) > 3 || (len(whole) == 3 && whole > "100") ||
		(whole == "100" && strings.Trim(fraction, "0") != "") {
		return 0, invalidRate
	}
	rate, err := strconv.ParseFloat(value, 64)
	if err != nil || math.IsNaN(rate) || math.IsInf(rate, 0) || rate < 0 || rate > 100 {
		return 0, invalidRate
	}
	return rate, nil
}

type searchResponse struct {
	Data []SearchResult `json:"data"`
	Meta pageMeta       `json:"meta"`
}

func handleSearch(w http.ResponseWriter, r *http.Request, recipes []Recipe) {
	if !requireGet(w, r) {
		return
	}
	request, err := parseSearchRequest(r.URL.RawQuery)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	results := searchRecipes(recipes, request.ingredients)
	filtered := filterRecipes(results, request.maxMissing, request.minIngredientUsageRate)
	sortRecipes(filtered, request.sort)
	data, meta := paginate(filtered, request.pagination)
	writeJSON(w, http.StatusOK, searchResponse{Data: data, Meta: meta})
}
