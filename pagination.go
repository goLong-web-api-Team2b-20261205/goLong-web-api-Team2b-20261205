package main

import (
	"errors"
	"net/url"
	"strconv"
)

type pageMeta struct {
	Page       int `json:"page"`
	Limit      int `json:"limit"`
	Total      int `json:"total"`
	TotalPages int `json:"totalPages"`
}

type pageRequest struct {
	page  int
	limit int
}

func parsePageRequest(rawQuery string) (pageRequest, error) {
	query, err := url.ParseQuery(rawQuery)
	if err != nil {
		return pageRequest{}, errors.New("クエリパラメータの形式が正しくありません")
	}

	page, validPage := positiveInt(query["page"], 1)
	limit, validLimit := positiveInt(query["limit"], 20)
	if !validPage || !validLimit {
		return pageRequest{}, errors.New("page と limit には正の整数を指定してください")
	}
	return pageRequest{page: page, limit: limit}, nil
}

// paginate は絞り込みと並べ替えが済んだ全件から、指定ページを取り出す。
// request には parsePageRequest が返した値を渡す。
func paginate[T any](items []T, request pageRequest) ([]T, pageMeta) {
	total := len(items)
	totalPages := total / request.limit
	if total%request.limit != 0 {
		totalPages++
	}

	meta := pageMeta{
		Page:       request.page,
		Limit:      request.limit,
		Total:      total,
		TotalPages: totalPages,
	}
	// 範囲外のページを先に除外し、開始位置の計算での整数オーバーフローを防ぐ。
	if request.page > totalPages {
		return []T{}, meta
	}

	start := (request.page - 1) * request.limit
	end := start + min(request.limit, total-start)
	return items[start:end], meta
}

func positiveInt(values []string, fallback int) (int, bool) {
	if len(values) == 0 {
		return fallback, true
	}
	if len(values) != 1 {
		return 0, false
	}
	number, err := strconv.Atoi(values[0])
	return number, err == nil && number > 0
}
