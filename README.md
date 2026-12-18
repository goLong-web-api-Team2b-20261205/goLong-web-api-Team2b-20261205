# 食材の余り物からレシピ検索できるWeb API

手持ちの食材を1種類以上使うレシピを検索し、一致食材・不足食材を確認できる Web アプリケーションです。

データベースは使用せず、事前に取得した 793 件のレシピデータ（`data/recipes.json`）を Go サーバー起動時にメモリへ読み込んで提供します。

## 主な機能

- レシピ一覧の取得（ページネーション対応）
- レシピ詳細の取得（材料・分量・作り方）
- 手持ちの食材によるレシピ検索（一致・不足食材、食材活用率、絞り込み、ソート、ページネーション）
- レシピ集計（全件集計、検索条件に連動した不足食材数・食材活用率別の内訳）
- Web 画面での検索操作（日本語・英語の食材入力、曖昧な食材名の候補提示、詳細モーダル、集計内訳表示）
- API ドキュメント（Swagger UI / PR #31 取り込み後に利用可能）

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

PR #37 のレビュー中は、静的配信を追加したブランチを取得します。

```bash
git clone --branch feature/static-serving-readme https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205.git
cd goLong-web-api-Team2b-20261205
```

提出時は、PR #37 が取り込まれた `develop` を取得して同じ起動手順を使います。

## 起動方法（実行・コンパイル）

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
| API ドキュメント（PR #31 取り込み後） | http://localhost:8080/docs.html |
| レシピ一覧 API | http://localhost:8080/api/v1/recipes |
| レシピ詳細 API | http://localhost:8080/api/v1/recipes/53439 （Arepa） |
| レシピ検索 API | http://localhost:8080/api/v1/recipes/search?ingredients=egg&ingredients=onion |
| レシピ集計 API | http://localhost:8080/api/v1/recipes/stats |

### ブラウザからの通信方法・注意点

- **同一オリジン配信（既定）**: Go サーバーが `static/` のファイルと `/api/v1/...`（API）を同じ `http://localhost:8080` から配信します。`static/script.js` の `API_CONFIG.baseUrl` は空文字（`""`）のまま動作します。
- **直接ファイルを開かない**: `static/index.html` や `static/docs.html` をエクスプローラー等から `file://` で直接開くと、ブラウザの同一オリジンポリシーにより API や `openapi.yaml` の読み込みがブロックされます。必ず起動した Go サーバー経由でアクセスしてください。
- **別オリジンから API を呼ぶ場合**: API レスポンスには `Access-Control-Allow-Origin: *` が付与されています。画面を別サーバーで配信する場合は `static/script.js` の `API_CONFIG.baseUrl` に `http://localhost:8080` を指定し、PR #31 取り込み後の Swagger UI では画面上部の `Servers` から `http://localhost:8080` を選択してください。
- **404 の例**: 未定義のAPIパス `/api/v1/unknown` は `{"error":"エンドポイントが見つかりません"}`、存在しないレシピ ID を指定した `/api/v1/recipes/does-not-exist` は `{"error":"レシピが見つかりません"}` を返します。

## API ドキュメント（Swagger UI）の閲覧

以下の手順は、静的配信（PR #37）と Swagger UI・OpenAPI 定義（PR #31）が同じブランチに揃ってから利用できます。PR #37 単体の `/docs.html` にはひな形が表示されます。

1. `go run .`（またはビルド済みバイナリ）でサーバーを起動します。
2. ブラウザで http://localhost:8080/docs.html を開きます。
3. 各エンドポイントの `Try it out` → `Execute` から、一覧・詳細・検索・集計 API をブラウザ上で直接試せます。

## テストの実行

### Go（バックエンド）

```bash
go test -count=1 ./...
go vet ./...
```

### JavaScript（フロントエンドのロジック・連携テスト）

```bash
node --test tests/recipe-detail.test.mjs tests/recipe-labels.test.mjs tests/recipe-stats.test.mjs
```

## 設計資料・主なファイル

- [docs/design.md](docs/design.md): 画面と API の設計図（シーケンス図・アクティビティ図・状態図）
- `main.go`: エントリポイント（データ読み込み・ポート `8080` で起動）
- `handler.go`: ルーティング、一覧・詳細 API、`static/` の静的ファイル配信
- `search.go` / `search_handler.go`: 食材正規化、検索・絞り込み・ソート、検索 API
- `stats_handler.go`: レシピ集計 API
- `pagination.go`: 共通ページネーション
- `data/recipes.json`: レシピデータ（793 件）
- `static/`: Web 画面（`index.html`, `script.js`, `style.css` 等）および API ドキュメントの配置先

## データ・画像の出典および利用条件

本アプリのレシピデータ（`data/recipes.json` の 793 件）およびレシピ画像 URL は、**[TheMealDB](https://www.themealdb.com/)** の公式 API から事前に取得したデータを使用しています。画像自体はリポジトリに含めず、外部 URL を参照しています。第三者が権利を持つコンテンツの利用には、権利者の許可または法的根拠が必要です。

TheMealDB の利用規約・API ドキュメント（https://www.themealdb.com/terms_of_use.php / https://www.themealdb.com/api.php）に基づき、以下の点に留意しています。

- **出典の明記**: データの出典として TheMealDB を明記し、公式サイト（https://www.themealdb.com/）へリンクしています。画像・データを自作として扱わず、著作権・商標表記の削除や改変は行いません。
- **取得方法**: 公式 API エンドポイントから返されたデータを使用しており、Web サイト自体の HTML スクレイピングは行いません。
- **無料 API（テストキー）の用途制限**: テスト用 API キーはアプリの開発および教育用途向けです。アプリストアへ一般公開する場合は有料サポーター登録が必要です。
- **再販の禁止**: TheMealDB の許可なく API を再販することは禁止されています。
