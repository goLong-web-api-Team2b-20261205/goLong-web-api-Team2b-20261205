# レシピ API の応答時間

[Issue #21](https://github.com/goLong-web-api-Team2b-20261205/goLong-web-api-Team2b-20261205/issues/21) の検証として、`develop` の `fd64b3d` に含まれる793件のレシピで測定しました。計5,000回のリクエストはすべて HTTP 200 を返しました。

## 測定結果

単位はミリ秒です。各条件の95パーセンタイル（P95）は、応答時間を短い順に並べたときの475番目の値です。

| API と入力条件 | 平均 | 中央値 | P95 | 最大 |
|---|---:|---:|---:|---:|
| 一覧・既定の20件 | 0.375 | 0.274 | 0.773 | 8.714 |
| 一覧・全793件 | 1.374 | 1.020 | 2.756 | 32.051 |
| 詳細・Arepa（53439） | 0.368 | 0.245 | 0.714 | 19.259 |
| 詳細・データ末尾（52885） | 0.357 | 0.268 | 0.767 | 4.079 |
| 検索・egg | 3.919 | 3.652 | 6.436 | 17.584 |
| 検索・2食材と絞り込み | 3.710 | 3.593 | 5.794 | 13.384 |
| 検索・50食材 | 4.297 | 4.076 | 6.596 | 31.679 |
| 集計・全件 | 0.863 | 0.658 | 1.508 | 20.783 |
| 集計・2食材 | 4.495 | 4.209 | 6.907 | 27.140 |
| 集計・2食材と絞り込み | 4.612 | 4.145 | 7.719 | 53.202 |

## 測定条件

- Cloud Linux x86_64、Intel Xeon Platinum 8573C、CPU 上限2コア相当、メモリ上限8 GiB。Go 1.27.3、Python 3.12.14。
- 隔離コピーで待受先を `127.0.0.1:18021` に変更してビルドしました。Python の `http.client` で HTTP/1.1 接続を1本再利用し、同時実行数1で GET を送信しました。
- 各周回で10条件を無作為に並べ替えました（Python の乱数シード21）。各条件30回のウォームアップ後に500回測定しました。
- `time.perf_counter_ns()` で送信開始から本文の読み取り完了までを計測しました。サーバー起動とクライアント側の JSON 解析は計測外です。
- 2食材は `egg` と `onion`。絞り込みは不足2種類以下、活用率50%以上です。検索・集計ともに絞り込み後は2件でした。
- 50食材は全レシピの食材名を Python の `strip().lower()` で整え、重複を除いて文字列昇順の先頭50個を選びました。

<details>
<summary>測定に使用したリクエスト</summary>

```text
GET /api/v1/recipes
GET /api/v1/recipes?page=1&limit=793
GET /api/v1/recipes/53439
GET /api/v1/recipes/52885
GET /api/v1/recipes/search?ingredients=egg
GET /api/v1/recipes/search?ingredients=egg&ingredients=onion&maxMissing=2&minIngredientUsageRate=50&sort=missingCount&page=1&limit=1
GET /api/v1/recipes/search?ingredients=achiote+paste&ingredients=achiote+seeds&ingredients=ackee&ingredients=alinos+sauce&ingredients=all+purpose+flour&ingredients=all-purpose+seasoning&ingredients=allspice&ingredients=allspice+berries&ingredients=almond+essence&ingredients=almond+extract&ingredients=almond+flour&ingredients=almond+milk&ingredients=almond+paste&ingredients=almonds&ingredients=ancho+chillies&ingredients=anchovy+fillet&ingredients=apple+cider+vinegar&ingredients=apples&ingredients=apricot&ingredients=apricot+jam&ingredients=asparagus&ingredients=aubergine&ingredients=avocado&ingredients=baby+aubergine&ingredients=baby+lettuce+leaves&ingredients=baby+new+potatoes&ingredients=baby+pak+koi&ingredients=baby+plum+tomatoes&ingredients=baby+squid&ingredients=bacon&ingredients=bacon+lardon&ingredients=baguette&ingredients=baked+beans&ingredients=baking+powder&ingredients=balsamic+vinegar&ingredients=bamboo+shoot&ingredients=banana&ingredients=banana+leaves&ingredients=banana+pepper&ingredients=barbeque+sauce&ingredients=barramundi&ingredients=basil&ingredients=basil+leaves&ingredients=basmati+rice&ingredients=bay+leaf&ingredients=bay+leaves&ingredients=bean+sprouts&ingredients=beef&ingredients=beef+brisket&ingredients=beef+cutlet
GET /api/v1/recipes/stats
GET /api/v1/recipes/stats?ingredients=egg&ingredients=onion
GET /api/v1/recipes/stats?ingredients=egg&ingredients=onion&maxMissing=2&minIngredientUsageRate=50
```

</details>

## 評価

最も高い P95 は絞り込み付き集計の7.719 msで、同条件の最大値は53.202 msでした。全件集計は起動時に計算されます。食材を指定した集計ではリクエストごとに全レシピを照合して内訳を計算するため、処理量が増えます。[集計処理](../stats_handler.go)・[検索処理](../search.go)

今回の逐次実行では、提出前に性能改善を優先する問題は確認できませんでした。数値目標は未設定です。同時アクセス、外部ネットワーク、ブラウザ描画を含む待ち時間は未測定です。
