package main

import (
	"math"
	"net/url"
	"reflect"
	"slices"
	"strconv"
	"strings"
	"testing"
)

const (
	queryError         = "クエリパラメータの形式が正しくありません"
	ingredientRequired = "食材を1個以上指定してください"
	ingredientLimit    = "食材は50個まで指定できます"
	ingredientEmpty    = "空の食材名は指定できません"
	missingInvalid     = "不足食材数は0以上の整数で指定してください。"
	missingRepeated    = "不足食材数は1つだけ指定してください。"
	rateInvalid        = "食材活用率は0〜100の数値で指定してください。"
	rateRepeated       = "食材活用率は1つだけ指定してください。"
	sortInvalid        = "正しい並べ替え条件を選択してください。"
	sortRepeated       = "並べ替え条件は1つだけ指定してください。"
	pageInvalid        = "page と limit には正の整数を指定してください"
	searchQuery        = "ingredients=egg&ingredients=tomato&ingredients=onion"
)

func checkSearchError(t *testing.T, err error, want string) {
	t.Helper()
	if want == "" {
		if err != nil {
			t.Fatal(err)
		}
		return
	}
	if err == nil || err.Error() != want {
		t.Fatalf("エラー = %v、期待値 = %q", err, want)
	}
}

func TestParseIngredients(t *testing.T) {
	names := make([]string, 51)
	for i := range names {
		names[i] = "food-" + strconv.Itoa(i)
	}
	repeated := slices.Repeat([]string{"egg"}, 51)
	cases := []struct {
		name   string
		values []string
		err    string
	}{
		{"missing", nil, ingredientRequired},
		{"one", names[:1], ""},
		{"two", names[:2], ""},
		{"49", names[:49], ""},
		{"50", names[:50], ""},
		{"51", names, ingredientLimit},
		{"empty", []string{""}, ingredientEmpty},
		{"blank", []string{" \t"}, ingredientEmpty},
		{"mixed", []string{"egg", ""}, ingredientEmpty},
		{"untrimmed", []string{" egg "}, ""},
		{"duplicates", []string{"egg", "egg"}, ""},
		{"unknown", []string{"unknown-food"}, ""},
		{"51_duplicates", repeated, ingredientLimit},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := parseIngredients(tc.values)
			checkSearchError(t, err, tc.err)
			if err == nil && !slices.Equal(got, tc.values) {
				t.Errorf("食材 = %q、期待値 = %q", got, tc.values)
			}
		})
	}
}

func TestParseMaxMissing(t *testing.T) {
	maxInt := int(^uint(0) >> 1)
	type testCase struct {
		values []string
		want   int
		err    string
	}
	cases := []testCase{
		{nil, 0, ""},
		{[]string{"-1"}, 0, missingInvalid},
		{[]string{"0"}, 0, ""},
		{[]string{"1"}, 1, ""},
		{[]string{"100"}, 100, ""},
		{[]string{"01"}, 1, ""},
		{[]string{"+1"}, 1, ""},
		{[]string{"-0"}, 0, ""},
		{[]string{strconv.Itoa(maxInt)}, maxInt, ""},
		{[]string{strconv.FormatUint(uint64(maxInt)+1, 10)}, 0, missingInvalid},
		{[]string{"1", "2"}, 0, missingRepeated},
	}
	for _, value := range []string{"", "1.5", "abc", "1e1", "0x10", "1_0", "１", " 1", "1 "} {
		cases = append(cases, testCase{[]string{value}, 0, missingInvalid})
	}
	for _, tc := range cases {
		t.Run(strconv.Quote(strings.Join(tc.values, ",")), func(t *testing.T) {
			got, err := parseMaxMissing(tc.values)
			checkSearchError(t, err, tc.err)
			if err != nil {
				return
			}
			if len(tc.values) == 0 {
				if got != nil {
					t.Errorf("省略時の期待値は nil")
				}
			} else if got == nil || *got != tc.want {
				t.Errorf("指定値が %d と一致しません", tc.want)
			}
		})
	}
}

func TestParseMinIngredientUsageRate(t *testing.T) {
	type testCase struct {
		values []string
		want   float64
		err    string
	}
	cases := []testCase{
		{nil, 0, ""},
		{[]string{"0"}, 0, ""},
		{[]string{"0.01"}, 0.01, ""},
		{[]string{"50.5"}, 50.5, ""},
		{[]string{"99.99"}, 99.99, ""},
		{[]string{"100"}, 100, ""},
		{[]string{"01"}, 1, ""},
		{[]string{"1.0"}, 1, ""},
		{[]string{"1", "2"}, 0, rateRepeated},
	}
	for _, value := range []string{"-0.01", "100.01", "", ".5", "1.", "+1", "-0", "1e1", "0x1p2", "NaN", "Inf", "-Inf", "abc", "50%", " 1", "1 ", "１", "1_0", strings.Repeat("9", 400)} {
		cases = append(cases, testCase{[]string{value}, 0, rateInvalid})
	}
	for _, tc := range cases {
		t.Run(strconv.Quote(strings.Join(tc.values, ",")), func(t *testing.T) {
			got, err := parseMinIngredientUsageRate(tc.values)
			checkSearchError(t, err, tc.err)
			if err == nil && !(math.Abs(got-tc.want) <= 1e-9) {
				t.Errorf("活用率 = %v、期待値 = %v", got, tc.want)
			}
		})
	}
}

func TestParseSearchRequest(t *testing.T) {
	one, two := 1, 2
	for _, tc := range []struct {
		query string
		want  searchRequest
	}{
		{"ingredients=egg", searchRequest{ingredients: []string{"egg"}, sort: "usageRate", pagination: pageRequest{1, 20}}},
		{"ingredients=egg&sort=usageRate", searchRequest{ingredients: []string{"egg"}, sort: "usageRate", pagination: pageRequest{1, 20}}},
		{"ingredients=egg&sort=missingCount", searchRequest{ingredients: []string{"egg"}, sort: "missingCount", pagination: pageRequest{1, 20}}},
		{"ingredients=egg&page=2&limit=10", searchRequest{ingredients: []string{"egg"}, sort: "usageRate", pagination: pageRequest{2, 10}}},
		{"ingredients=egg&ingredients=onion&color=red", searchRequest{ingredients: []string{"egg", "onion"}, sort: "usageRate", pagination: pageRequest{1, 20}}},
		{"ingredients=%20egg%20&maxMissing=%2B1", searchRequest{ingredients: []string{" egg "}, maxMissing: &one, sort: "usageRate", pagination: pageRequest{1, 20}}},
		{"ingredients=egg&maxMissing=2&minIngredientUsageRate=50.5&sort=missingCount&page=2&limit=10", searchRequest{[]string{"egg"}, &two, 50.5, "missingCount", pageRequest{2, 10}}},
	} {
		t.Run(tc.query, func(t *testing.T) {
			got, err := parseSearchRequest(tc.query)
			checkSearchError(t, err, "")
			if !reflect.DeepEqual(got, tc.want) {
				t.Errorf("条件 = %+v、期待値 = %+v", got, tc.want)
			}
		})
	}

	tooMany := url.Values{"ingredients": append(slices.Repeat([]string{"egg"}, 50), "")}.Encode()
	for _, tc := range []struct{ query, err string }{
		{"ingredients=egg&sort=", sortInvalid},
		{"ingredients=egg&sort=unknown", sortInvalid},
		{"ingredients=egg&sort=UsageRate", sortInvalid},
		{"ingredients=egg&sort=usageRate&sort=missingCount", sortRepeated},
		{"ingredients=egg&page=0", pageInvalid},
		{"ingredients=egg&limit=0", pageInvalid},
		{"ingredients=egg&page=1&page=2", pageInvalid},
		{"ingredients=egg&limit=1&limit=2", pageInvalid},
		{"ingredients=%ZZ", queryError},
		{"ingredients=egg&color=%ZZ", queryError},
		{"ingredients=egg&maxMissing=+1", missingInvalid},
		{"color=%ZZ", queryError},
		{"maxMissing=-1", ingredientRequired},
		{tooMany, ingredientLimit},
		{"ingredients=&maxMissing=-1", ingredientEmpty},
		{"ingredients=egg&maxMissing=-1&minIngredientUsageRate=150", missingInvalid},
		{"ingredients=egg&minIngredientUsageRate=150&sort=unknown", rateInvalid},
		{"ingredients=egg&sort=unknown&page=0", sortInvalid},
		{"ingredients=egg&maxMissing=-1&maxMissing=abc", missingRepeated},
		{"ingredients=egg&minIngredientUsageRate=150&minIngredientUsageRate=abc", rateRepeated},
		{"ingredients=egg&sort=unknown&sort=", sortRepeated},
	} {
		t.Run(tc.query, func(t *testing.T) {
			_, err := parseSearchRequest(tc.query)
			checkSearchError(t, err, tc.err)
		})
	}
}
