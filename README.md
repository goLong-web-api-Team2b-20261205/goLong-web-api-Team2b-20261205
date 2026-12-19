# 手持ちの食材からレシピを探す Web API

## 概要

冷蔵庫にある食材を入力すると、793件のレシピから、入力した食材を1種類以上使う料理を探せます。料理ごとに、使える食材と買い足す食材を確認できます。

## 背景と目的

「手持ちの食材を多く使いたい」ときと「買い足す食材を少なくしたい」ときでは、選びたい料理が変わります。このアプリでは、**食材活用率**と**不足食材数**の両方で候補を比較できます。

## デモ・画面イメージ

「卵」と「玉ねぎ」を選んで「レシピを検索」を押すと、どちらか一方でも使う料理が425件見つかります。両方を使う料理だけを見るには、食材活用率の下限を `100` にします。

![卵と玉ねぎを使うレシピの検索結果。各カードに一致食材、不足食材、活用率を表示](docs/images/search.jpg)

<details>
<summary>一覧・検索結果の内訳・レシピ詳細を見る</summary>

起動時の一覧です。「すべてのレシピを見る」でこの一覧に戻れます。

![793件のレシピ一覧の先頭4件](docs/images/list.jpg)

「検索結果の内訳」を開くと、絞り込み後の全ページを対象に、不足食材数と食材活用率ごとの件数を確認できます。

![卵と玉ねぎの検索結果を不足食材数と活用率で集計したグラフ](docs/images/stats.jpg)

料理カードの詳細ボタンを押すと、材料・分量・作り方が開きます。

![Salt cod tortilla の材料と分量、作り方を表示した詳細画面](docs/images/detail.jpg)

</details>

料理写真の出典は [TheMealDB](https://www.themealdb.com/) です。

## 主な機能

- 一覧と検索結果をページごとに閲覧し、料理の詳細を確認できます。
- 画面では日本語と英語を混ぜて食材を追加できます。複数の候補がある場合は英語名を案内します。
- 食材活用率の高い順、不足食材数の少ない順で並べ替えられます。絞り込みは両方の条件を併用できます。

## 使用技術

| 技術 | 用途 |
|---|---|
| Go・`net/http` | HTTP サーバー、ルーティング、静的ファイル配信 |
| `encoding/json` | 起動時に `data/recipes.json` をメモリに読み込み、API の応答を JSON に変換 |
| HTML・CSS・JavaScript | 食材入力、API 通信、検索結果・集計・詳細の表示 |
| OpenAPI 3.0.3・Swagger UI 5.32.0 | API 仕様の閲覧とリクエストの実行 |
| `testing`・`net/http/httptest`・`node:test` | Go と JavaScript の自動テスト |

## 検索仕様

### 食材の入力と選択

「たま」と入力して日本語の変換を確定すると、約0.3秒後に「卵」「玉ねぎ」「タマリンドペースト」などの候補が表示されます。追加済みの食材を除き、最大4件まで表示します。

- 候補をクリックするか、上下キーで選んで Enter を押すと追加できます。Esc で候補だけを閉じられます。
- 「卵」「米」「塩」などは、1文字でも「追加」ボタンまたは Enter で直接追加できます。
- 「候補なし」は追加できる候補がない状態です。通信エラーの場合も手入力は引き続き使えます。

### レシピの検索条件

1. 画面では食材を1品ずつ追加します。辞書にある日本語は英語名に変換し、未登録の日本語は英語での入力を案内します。
2. API は前後の空白を除き、小文字に統一します。対応表にある複数形を単数形に変換し、重複を除きます。例えば `Egg` と `eggs` は1種類です。
3. 一致食材が1種類以上のレシピを選び、活用率と不足食材数で絞り込みます。並べ替えた後で、指定ページの結果を返します。

**食材活用率（%）＝ 一致した食材の種類数 ÷ 手持ちの食材の種類数 × 100**

例えば、卵・玉ねぎ・牛乳を持っていて、卵・玉ねぎ・トマトが必要な料理なら、一致は卵と玉ねぎ、不足はトマトです。活用率は 2 ÷ 3 × 100 で約66.7%です。データに存在しない食材も、入力した場合は分母に含まれます。

| 探したい料理 | 指定する条件 |
|---|---|
| 手持ちの食材をすべて使う料理 | `minIngredientUsageRate=100`。追加の食材が必要な場合もあります。 |
| 手持ちの食材だけで作れる料理 | `maxMissing=0`。手持ちの食材が余る場合もあります。 |

## API 一覧

| メソッド | パス | 取得できる情報 |
|---|---|---|
| GET | `/api/v1/recipes` | レシピ一覧とページ情報 |
| GET | `/api/v1/recipes/{id}` | 指定した料理の材料・分量・作り方 |
| GET | `/api/v1/recipes/search` | 一致・不足食材と食材活用率を含む検索結果 |
| GET | `/api/v1/recipes/stats` | 全件集計。食材指定時は絞り込み後の内訳も返します。 |
| GET | `/api/v1/ingredients/suggestions` | 入力した文字で始まる食材の日本語名と英語キー |

検索 API には英語の食材名を1〜50個指定します。複数の場合は `?ingredients=egg&ingredients=onion` のようにキーを繰り返します。

### 食材候補 API

`q` に前後の空白を除いて2文字以上の検索語を1つ指定します。起動後に次のコマンドで確認できます。

```bash
curl -G --data-urlencode 'q=たま' http://localhost:8080/api/v1/ingredients/suggestions
```

```json
{
  "suggestions": [
    {"name": "卵", "key": "egg"},
    {"name": "玉ねぎ", "key": "onion"},
    {"name": "タマリンドペースト", "key": "tamarind paste"}
  ]
}
```

日本語名・別名・英語キーを前方一致で検索し、同じ英語キーの候補は1件にまとめます。該当なしは HTTP 200 と `{"suggestions":[]}`、検索語の未指定・重複・文字数不足は HTTP 400 です。1文字の食材は従来どおり画面で直接追加できます。

## 動作環境・インストール

- **Go**: `1.27.3`（`go.mod` に合わせています）
  - 公式サイトからインストールしてください: https://go.dev/dl/
- **Node.js**（フロントエンドの自動テストを実行する場合のみ必要）
  - 公式サイト: https://nodejs.org/
- 外部 Go パッケージの追加インストールは不要です（標準ライブラリのみ使用）。

バージョン確認例:

```bash
go version
```

## リポジトリの取得

```bash
git clone --branch develop https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205.git
cd goLong-web-api-Team2b-20261205
```

## 起動方法（実行・コンパイル）

次のどちらか一方を選びます。

### 1. そのまま実行する（開発・確認向け）

リポジトリのルートディレクトリ（`go.mod` がある場所）で以下を実行します。

```bash
go run .
```

### 2. ビルドして実行する

**Windows（PowerShell）**

```powershell
go build -o recipe-api.exe .
.\recipe-api.exe
```

**macOS / Linux**

```bash
go build -o recipe-api .
./recipe-api
```

※`data/recipes.json` と `static/` を相対パスで読み込むため、**必ずリポジトリのルートディレクトリから実行**してください。  
※停止する場合はターミナルで `Ctrl + C` を押します。

## アクセス先 URL

サーバー起動後（既定ポート `8080`）、ブラウザまたは HTTP クライアントから以下へアクセスできます。

| 用途 | URL |
|---|---|
| デモ画面（検索 UI） | http://localhost:8080/ |
| API ドキュメント（Swagger UI） | http://localhost:8080/docs.html |
| レシピ一覧 API | http://localhost:8080/api/v1/recipes |
| レシピ詳細 API | http://localhost:8080/api/v1/recipes/53439 （Arepa） |
| レシピ検索 API | http://localhost:8080/api/v1/recipes/search?ingredients=egg&ingredients=onion |
| レシピ集計 API | http://localhost:8080/api/v1/recipes/stats |
| 食材候補 API | http://localhost:8080/api/v1/ingredients/suggestions?q=egg |

### ブラウザからの通信方法・注意点

- **同一オリジン配信（既定）**: Go サーバーが `static/` のファイルと `/api/v1/...`（API）を同じ `http://localhost:8080` から配信します。`static/script.js` の `API_CONFIG.baseUrl` は空文字（`""`）のまま動作します。
- **直接ファイルを開かない**: `static/index.html` や `static/docs.html` をエクスプローラー等から `file://` で直接開くと、ブラウザの同一オリジンポリシーにより API や `openapi.yaml` の読み込みがブロックされます。必ず起動した Go サーバー経由でアクセスしてください。
- **別オリジンから API を呼ぶ場合**: API レスポンスには `Access-Control-Allow-Origin: *` が付与されています。画面を別サーバーで配信する場合は `static/script.js` の `API_CONFIG.baseUrl` に `http://localhost:8080` を指定し、Swagger UI では画面上部の `Servers` から `http://localhost:8080` を選択してください。
- **404 の例**: 未定義のAPIパス `/api/v1/unknown` は `{"error":"エンドポイントが見つかりません"}`、存在しないレシピ ID を指定した `/api/v1/recipes/does-not-exist` は `{"error":"レシピが見つかりません"}` を返します。

## API ドキュメント（Swagger UI）の閲覧

1. サーバーが停止している場合は、リポジトリのルートで `go run .` を実行します。
2. ブラウザで http://localhost:8080/docs.html を開きます。
3. `Servers` で「同じサーバー」を選び、試したい API を開きます。
4. `Try it out` を押し、入力値を確認して `Execute` を押します。
5. `Server response` で HTTP ステータスと応答本文を確認します。

## テストの実行

[API の応答時間と測定条件](docs/performance.md) に、793件のデータを使った測定結果を掲載しています。

### Go（バックエンド）

```bash
go test -count=1 ./...
go vet ./...
```

### JavaScript（フロントエンドのロジック・連携テスト）

```bash
node --test tests/ingredient-suggestions.test.mjs tests/recipe-detail.test.mjs tests/recipe-labels.test.mjs tests/recipe-stats.test.mjs
```

## 設計資料・主なファイル

- [docs/design.md](docs/design.md): 画面と API の設計図（シーケンス図・アクティビティ図・状態図）
- [OpenAPI 仕様書](static/openapi.yaml)（リクエストの制約と応答例）
- `main.go`: エントリポイント（データ読み込み・ポート `8080` で起動）
- `handler.go`: ルーティング、一覧・詳細 API、`static/` の静的ファイル配信
- `search.go` / `search_handler.go`: 食材正規化、検索・絞り込み・ソート、検索 API
- `stats_handler.go`: レシピ集計 API
- `ingredient.go` / `ingredient_handler.go`: 食材候補の前方一致検索と候補取得 API
- `static/ingredient-suggestions.js`: 食材候補の取得タイミング、表示、選択操作
- `static/ingredients.json`: Go と JavaScript が共有する食材辞書。変更後は Go サーバーを再起動し、画面を再読み込みしてください。
- `pagination.go`: 共通ページネーション
- `data/recipes.json`: レシピデータ（793 件）
- `static/`: Web 画面（`index.html`, `script.js`, `style.css` 等）および API ドキュメントの配置先

## データ・画像の出典および利用条件

本アプリのレシピデータ（`data/recipes.json` の 793 件）およびレシピ画像 URL は、**[TheMealDB](https://www.themealdb.com/)** の公式 API から事前に取得したデータを使用しています。アプリは外部 URL から料理画像を読み込みます。README の画面キャプチャには表示時の料理写真が含まれます。第三者が権利を持つコンテンツの利用には、権利者の許可または法的根拠が必要です。

TheMealDB の利用規約・API ドキュメント（https://www.themealdb.com/terms_of_use.php / https://www.themealdb.com/api.php）に基づき、以下の点に留意しています。

- **出典の明記**: データの出典として TheMealDB を明記し、公式サイト（https://www.themealdb.com/）へリンクしています。画像・データを自作として扱わず、著作権・商標表記の削除や改変は行いません。
- **取得方法**: 公式 API エンドポイントから返されたデータを使用しており、Web サイト自体の HTML スクレイピングは行いません。
- **無料 API（テストキー）の用途制限**: テスト用 API キーはアプリの開発および教育用途向けです。アプリストアへ一般公開する場合は有料サポーター登録が必要です。
- **再販の禁止**: TheMealDB の許可なく API を再販することは禁止されています。
