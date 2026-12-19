package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadIngredients(t *testing.T) {
	path := filepath.Join(t.TempDir(), "ingredients.json")
	if _, err := loadIngredients(path); err == nil {
		t.Fatal("ファイルがない場合はエラーを期待")
	}
	for _, contents := range []string{
		"[", "[]", "null",
		`[{"key":"egg","name":"卵"}]`,
		`[{"key":"egg","name":" ","aliases":[]}]`,
		`[{"key":"eggs","name":"卵","aliases":[]}]`,
		`[{"key":"egg","name":"卵","aliases":[]},{"key":"egg","name":"玉子","aliases":[]}]`,
	} {
		if err := os.WriteFile(path, []byte(contents), 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := loadIngredients(path); err == nil {
			t.Errorf("不正な辞書を受理しました: %s", contents)
		}
	}

	ingredients, err := loadIngredients("static/ingredients.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range ingredients {
		if item.Key == "egg" && item.Name == "卵" && len(item.Aliases) > 0 {
			return
		}
	}
	t.Fatal("共有辞書の卵と別名を読み込めませんでした")
}
