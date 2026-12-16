# 提出版の設計と結合確認

基準は 2026-12-16 時点の [develop (`7c57f51`)](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/commit/7c57f51) です。画面とAPIの接続、機能の取り込み状況、提出時に確認する画面の遷移を記録します。起動手順は [Issue #17](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/issues/17)、公開するAPI契約と使用例は [Issue #20](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/issues/20) を参照してください。

| 状態 | 基準時点の内容 |
|---|---|
| develop に反映済み | 一覧・詳細・検索・集計API。画面からの一覧・検索取得、日英の食材入力、食材300種類の日本語表示。関連PR #3・#7・#9・#24・#28。 |
| 未マージ | PR #29（先頭 `0999fb7`、Issue #15）。絞り込み、両ソート方式、送信済み条件を保持したページ操作。詳細モーダルの取得処理は引き続き #13 の対象。 |
| 修正・確認予定 | 詳細画面の接続 #13、エラーと読み込み状態の確認 #16、配信と起動再現 #17、提出候補のブラウザ結合 #18、API仕様書 #20。 |

## シーケンス図

関連Issue #13・#14・#15・#16・#17・#18。実線のやり取りは基準コミットの実装です。PR #29 の追加と #13 の修正予定は注記しています。

```mermaid
sequenceDiagram
    actor User as 利用者
    participant UI as ブラウザ
    participant API as Go API

    User->>UI: 画面を開く
    UI->>API: GET /api/v1/recipes
    API-->>UI: 200 data と meta
    User->>UI: 食材を追加して検索
    UI->>API: GET /api/v1/recipes/search
    Note over UI,API: 食材ごとに ingredients を指定
    Note over UI,API: PR 29 未マージ。絞り込み・ソート・条件を保持したページ操作
    alt 有効な条件
        API-->>UI: 200 data と meta
        UI-->>User: カードまたは0件表示
    else 不正な条件
        API-->>UI: 400 error
        UI-->>User: エラー表示
    end
    User->>UI: 料理カードを選択
    UI-->>User: カード情報でモーダルを表示
    Note over UI,API: 修正予定 Issue 13。IDで詳細APIを取得し食材・分量・作り方を表示
```

集計APIは `GET /api/v1/recipes/stats` として反映済みです。#18 の集計確認ではAPIを直接呼び出します。参照箇所は [ルーティング](../handler.go)、[画面の通信とモーダル](../static/script.js)、[集計](../stats_handler.go) です。

## アクティビティ図

関連Issue #11・#14・#15・#20。青いノードはPR #29で追加する画面操作です。Go側の絞り込み・ソート・ページ分割は基準コミットに含まれます。画面からの基本的なページ移動も実装済みです。

```mermaid
flowchart TD
    Input["画面で食材を入力"] --> Resolve{"入力を英語キーに解決できるか"}
    Resolve -->|"曖昧・未登録の日本語"| Guide["候補や英語入力を案内"]
    Resolve -->|"英語・辞書登録済みの日本語"| Chips["英語キーでチップを重複排除"]
    Chips --> Request["ingredients を繰り返して送信"]
    Options["PR 29 未マージ。画面で絞り込み・ソートを指定し、条件を保持してページ移動"] -.-> Request
    Request --> Validate{"Goで条件を検証"}
    Validate -->|"不正"| Bad["400 と error"]
    Validate -->|"有効"| Match["正規化・照合・活用率計算"]
    Match --> Filter["絞り込み"]
    Filter --> Sort["全件ソート"]
    Sort --> Page["ページ分割"]
    Page --> Display["画面でAPI順に描画し、食材名に日本語ラベルを適用"]
    classDef pending fill:#e8f2ff,stroke:#3467aa,color:#183558
    class Options pending
```

日本語の別名が複数キーを指すときは候補を案内します。未登録の英語はAPIへ渡し、訳語がない表示値は原文を使います。活用率の分母は正規化・重複除去後の所持食材の種類数です。参照箇所は [辞書処理](../static/recipe-labels.js)、[検索指標](../search.go)、[検索ハンドラー](../search_handler.go) です。

## 状態図

関連Issue #15・#16・#18。図は提出候補で確認する遷移です。基準コミットでは結果・0件・エラーの表示があり、失敗前のカードが残る場合があります。PR #29 は失敗時のカード消去と `aria-busy` を追加します。視覚的に読み込み中と分かるか、失敗後に再試行できるかは #16・#18 で確認します。

```mermaid
stateDiagram-v2
    state "読み込み中" as Loading
    state "結果あり" as Results
    state "結果0件" as Empty
    state "入力エラー" as Invalid
    state "通信・取得エラー" as Failed

    [*] --> Loading : 初期一覧
    Loading --> Results : 200 かつ data あり
    Loading --> Empty : 200 かつ data が空
    Loading --> Invalid : API が 400 を返す
    Loading --> Failed : 通信失敗または取得失敗
    Results --> Loading : 検索・条件変更・ページ移動
    Empty --> Loading : 条件を変えて検索
    Invalid --> Loading : 入力を修正して再試行
    Failed --> Loading : 接続復旧後に再試行
```

旧リクエストの成功・失敗は最新表示を上書きしない想定です。ブラウザ側の入力検証で止まる場合は、通信前に入力欄の案内を確認します。参照箇所は [runLoad](../static/script.js#L279) と [PR #29](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/pull/29) です。
