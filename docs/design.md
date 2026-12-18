# 提出版の設計と結合確認

基準は [develop (`69764a4`)](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/commit/69764a4) です。画面とAPIの接続、機能の取り込み状況、提出時に確認する画面の遷移を記録します。起動手順は [Issue #17](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/issues/17)、公開するAPI契約と使用例は [Issue #20](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/issues/20) を参照してください。

| 状態 | 基準時点の内容 |
|---|---|
| develop に反映済み | 一覧・詳細・検索・集計API、日英の食材入力と辞書による食材名表示。画面での絞り込み・ソート・送信済み条件を保持したページ移動（PR #29）、詳細モーダルのAPI接続（PR #33）、一覧・検索・ページ切替の読み込み表示（PR #34）、不足食材数・食材活用率の内訳表示（PR #36、#35）。 |
| 未完了 | [#17](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/issues/17) 提出環境の起動・配信手順の確定、[#18](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/issues/18) ブラウザ結合テストと提出版の最終確認。 |
| 未完了 | [#32](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/issues/32) 画面の固定文言の日本語化。 |

## シーケンス図

関連Issue #13・#14・#15・#16・#17・#18・#35。一覧・検索・詳細の正常時の通信を示します。失敗時の表示は状態図と図の補足を参照してください。

```mermaid
sequenceDiagram
    actor User as 利用者
    participant UI as ブラウザ
    participant API as Go API

    User->>UI: 画面を開く
    UI->>UI: 食材辞書を読み込む
    UI->>API: GET /api/v1/recipes
    API-->>UI: 200 data と meta
    UI-->>User: 一覧を表示
    User->>UI: 食材を追加して検索
    Note over UI,API: 検索と集計は同じ ingredients と絞り込み条件を使う
    par 検索結果を取得
        UI->>API: GET /api/v1/recipes/search（sort、page、limit も送信）
        API-->>UI: 200 data と meta
        UI-->>User: カードまたは0件表示。集計パネルを表示
    and 食材または絞り込み条件が前の要求と異なる場合
        UI->>API: GET /api/v1/recipes/stats
        alt 集計成功
            API-->>UI: 200 matchedRecipes と内訳を含む集計
            UI->>UI: 内訳の表示内容を更新
        else 集計取得失敗
            UI->>UI: 内訳に失敗メッセージと再試行ボタンを表示
        end
    end
    opt 利用者が内訳の再試行を押す
        User->>UI: 再試行
        UI->>API: GET /api/v1/recipes/stats（同じ条件）
        API-->>UI: 集計の応答
    end
    opt 絞り込み・ソートを変更、またはページ移動
        User->>UI: 検索結果の操作
        UI->>API: GET /api/v1/recipes/search
        Note over UI,API: 条件変更は送信済みの食材で1ページ目。絞り込みを変更した場合は集計も再取得
        Note over UI: ソートだけの変更やページ移動では集計を再取得しない
        API-->>UI: 200 data と meta
        UI-->>User: 結果とページ情報を更新
    end
    User->>UI: 料理カードを選択
    UI-->>User: モーダルを開き読み込み中を表示
    UI->>API: GET /api/v1/recipes/{id}
    alt 取得成功
        API-->>UI: 200 レシピ詳細
        UI-->>User: 食材・分量・作り方を表示
    else IDが見つからない
        API-->>UI: 404 error
        UI-->>User: モーダルに見つからない旨を表示
    else その他の取得失敗
        UI-->>User: モーダルに再試行の案内を表示
    end
```

詳細では、別のカードを開くかモーダルを閉じると `AbortController` で前の取得を中断します。中断済みの成功・失敗はモーダルに反映しません。集計は検索と並行して取得し、最新の検索が成功すると折りたたみ式の「検索結果の内訳」パネルが表示対象になります。検索が失敗した場合と全件一覧ではパネルを隠します。不足食材数は0〜3種類と4種類以上、活用率は高い順に件数を表示します。集計は絞り込み後の全ページ分です。 [ルーティング](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/blob/69764a4/handler.go#L24) · [詳細の取得](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/blob/69764a4/static/script.js#L343)

## アクティビティ図

関連Issue #11・#14・#15・#20。ブラウザでの入力確認と、Goでの検証・検索処理を順に示します。

```mermaid
flowchart TD
    Input["画面で食材を入力"] --> Resolve{"食材入力の判定"}
    Resolve -->|"空欄"| Ignore["追加せず待機"]
    Resolve -->|"曖昧・未登録の日本語"| Guide["英語の候補や入力方法を案内"]
    Resolve -->|"英語・辞書登録済みの日本語"| Chips["英語キーでチップを重複排除"]
    Chips --> Submit["検索を実行、または検索中に条件を変更"]
    Submit --> Check{"食材あり、かつ不足数と活用率の入力が有効か"}
    Check -->|"いいえ"| Stop["通信せず、数値が不正なら入力欄に案内"]
    Check -->|"はい"| Request["1ページ目を要求。ingredients を繰り返し、指定済み条件を送信"]
    PageMove["ページ移動では送信済み条件を再利用"] --> Validate
    Request --> Validate{"Goでクエリ形式、食材、不足数、活用率、ソート、page と limit の順に検証"}
    Validate -->|"不正"| Bad["400 と error"]
    Validate -->|"有効"| Match["食材を正規化・重複除去し、照合と活用率計算"]
    Match --> Filter["不足食材数と活用率で絞り込み"]
    Filter --> Sort["絞り込み後の全件をソート"]
    Sort --> Page["ページ分割して data と meta を返す"]
    Request --> StatsRequest{"集計の送信条件が変わったか"}
    StatsRequest -->|"はい"| Stats["並行して集計APIを取得。食材と絞り込みを共有"]
    StatsRequest -->|"いいえ"| Reuse["作成済みの内訳を再利用"]
    Stats --> StatsFilter["Goで照合・絞り込み後の全件を集計"]
    Page --> Display["最新の応答をAPI順に描画し、食材名に日本語ラベルを適用"]
```

検索中に条件を変えた場合は、編集中のチップとは別に、最後に送信した食材を使います。空欄の絞り込みは送信せず、`0` は送信します。Go側は最初にGETを確認し、クエリの検証でエラーが見つかれば検索処理に進みません。未登録の英語も所持食材として送信し、正規化・重複除去後の所持食材の種類数に含めます。訳語がない表示値は原文を使います。 [ブラウザの入力検証](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/blob/69764a4/static/script.js#L414) · [Goの検証順](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/blob/69764a4/search_handler.go#L29) · [検索の処理順](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/blob/69764a4/search_handler.go#L129)

## 状態図

関連Issue #15・#16・#18・#32・#35。一覧・検索結果欄の遷移を示します。読み込み時は件数欄に「レシピを読み込んでいます…」を表示し、ページ操作が表示されていればページ番号欄にも読み込みを表示します。前後ボタンは無効になり、結果欄に `aria-busy` が付きます。

```mermaid
stateDiagram-v2
    state "辞書を初期化" as Initializing
    state "読み込み中" as Loading
    state "結果あり" as Results
    state "結果0件" as Empty
    state "取得エラー" as Failed
    state "辞書の読み込みエラー" as DictionaryFailed

    [*] --> Initializing : 画面を開く
    Initializing --> Loading : 辞書取得後に初期一覧を要求
    Initializing --> DictionaryFailed : 再読み込みを案内
    DictionaryFailed --> Initializing : ページを再読み込み
    Loading --> Results : 最新の200で data に結果あり
    Loading --> Empty : 最新の200で data が空
    Loading --> Failed : 最新の取得が失敗（400を含む）
    Loading --> Loading : 新しい要求で更新対象を切り替え
    Results --> Loading : 有効な検索、条件変更、ページ移動、全件表示
    Empty --> Loading : 有効な再検索、条件変更、全件表示
    Failed --> Loading : 有効な再検索、条件変更、全件表示
    state "内訳の取得（結果欄と並行）" as Stats {
        state "集計を読み込み中" as StatsLoading
        state "件数と内訳を表示" as StatsReady
        state "内訳0件" as StatsEmpty
        state "集計失敗・再試行を表示" as StatsFailed
        [*] --> StatsLoading : 食材または絞り込みを変更して検索
        StatsLoading --> StatsReady : 最新の集計に一致あり
        StatsLoading --> StatsEmpty : 最新の集計が0件
        StatsLoading --> StatsFailed : 最新の集計取得が失敗
        StatsFailed --> StatsLoading : 同じ条件で集計だけ再試行
    }
```

ブラウザの入力検証で止まった場合、結果欄はそのままです。最新の取得に失敗した場合はエラーを表示し、以前のカード・件数・ページ表示を消します。一覧・検索の `runLoad` は通信ごとに `loadVersion` を更新します。古い通信は成功しても失敗しても画面を更新できず、最新の結果欄の `aria-busy` も解除できません。 [一覧・検索の読み込み制御](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/blob/69764a4/static/script.js#L380)

集計は一覧・検索とは別に、食材と絞り込み条件のクエリ文字列をキーにして管理します。キーが変わるか全件一覧へ戻ると、前の集計要求を `AbortController` で中断します。中断済みの要求は成功・失敗のいずれでも内訳を更新しません。集計の失敗は検索結果のカードに影響せず、再試行は集計APIだけを同じ条件で呼び直します。 [集計の取得と描画](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/blob/69764a4/static/script.js#L512)
