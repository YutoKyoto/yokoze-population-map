# 横瀬川流域 人口マップ 2020

**横瀬川の流域に、だれが、どこに住んでいるか。**
e-Stat（統計地理情報システム）の2020年国勢調査データで、埼玉県秩父郡横瀬町を流れる横瀬川の流域の人口を地図にしました。

- ウェブマップ：https://yutokyoto.github.io/yokoze-population-map/
- 12月 YOKOZE Atlas ハッカソン by MORIGAWA（古橋研究室）の成果物です。
- [YOKOZE Atlas 2026](https://github.com/furuhashilab/YOKOZEatlas2026) の「MORIGAWA 流域 Maps」に入ることをめざしています。

## わかったこと

| | |
|---|---|
| 流域の人口 | **11,470人**（250mメッシュの中心が流域に入るもの） |
| 流域の高齢化率 | **33.3%**（65歳以上、年齢不詳を除く） |
| 流域の面積 | 59.9 km²（横瀬町の97%が入り、流域の約2割は秩父市側） |
| 人が住んでいるメッシュ | 215個。人口の多い上位1割のメッシュに、流域人口の約3分の1が住む |

荒川との合流点（流域の北端）からの直線距離で分けると、次のようになります。

| 合流点からの距離 | 人口 | 高齢化率 |
|---|---:|---:|
| 0〜2 km | 2,923人 | 29.6% |
| 2〜4 km | 3,198人 | 38.2% |
| 4〜6 km | 4,792人 | 31.7% |
| 6〜8 km | 498人 | 35.1% |
| 8〜10 km | 59人 | 55.3% |

いちばん上流（芦ヶ久保・正丸峠のほう）に住んでいるのは59人で、その半分以上が65歳以上です。

## なぜ250mメッシュなのか

最初は「町丁・字等」の人口を使う予定でした。ところが2020年国勢調査では、**横瀬町の町丁・字は「大字横瀬」（7,559人）と「大字芦ケ久保」（420人）の2つだけ**です。2地区では流域の中の違いが見えません。
そこで地図では、まず**町丁・字**で色分けし、ボタンで同じ統計地理情報システムの**250mメッシュ人口**に切り替えられるようにしました。メッシュにすると、流域の中のどこに人が住んでいるかが見えます。

## 地図でできること

- 単位の切り替え：**町丁・字**（最初の表示）／ **250mメッシュ**（`?unit=mesh` で最初からメッシュ）
- 色の切り替え：人口（町丁・字では人口密度）／ 高齢化率 ／ 子どもの割合（0〜14歳）
- メッシュや町丁・字をクリックすると、人数と割合が出ます
- 流域の外のメッシュ、町丁・字の境界、陰影起伏図の表示切り替え
- URL に地図の位置が入るので、見ている場所をそのまま共有できます

## データ

### RAW データ（`data/raw/`）

e-Stat からダウンロードしたファイルを、そのまま置いています（GitHub Actions がダウンロード元から取得）。

| ファイル | 内容 | 出典 |
|---|---|---|
| `estat/tblT001102Q11.zip` | 250mメッシュ 人口及び世帯（JGD2000）埼玉県 | e-Stat 統計地理情報システム 2020年国勢調査 |
| `estat/tblT001081C11.zip` | 小地域（町丁・字等）男女別人口総数及び世帯総数 埼玉県 | 同上 |
| `estat/tblT001082C11.zip` | 小地域（町丁・字等）年齢（5歳階級、4区分）別人口 埼玉県 | 同上 |
| `estat/A002005212020DDSWC11361.zip` | 小地域境界（世界測地系緯度経度・Shape）横瀬町 | 同上 |
| `estat/A002005212020DDSWC11207.zip` | 小地域境界（世界測地系緯度経度・Shape）秩父市 | 同上 |
| `morigawa/YOKOZEriverWatershed.geojson` | 横瀬川流域ポリゴン | YOKOZE Atlas 2026（`data/morigawa/watershed/`、国土数値情報 流域界より） |

e-Stat のダウンロード元：<https://www.e-stat.go.jp/gis/statmap-search?type=1>（統計データ）、<https://www.e-stat.go.jp/gis/statmap-search?type=2>（境界データ）

### 変換したデータ（`data/processed/`）

ファイル名は YOKOZE Atlas の決まり（`YOKOZEatlas2026_分類_名前_バージョン_イニシャル`）に合わせています。

| ファイル | 形式 | 内容 |
|---|---|---|
| `..._population250mMesh2020_v0.1.0_YW` | GeoJSON / FlatGeobuf / **PMTiles** | 流域とその周り（約1.5km）の250mメッシュ 687個 |
| `..._chomeAzaPopulation2020_v0.1.0_YW` | GeoJSON / FlatGeobuf | 横瀬町の2字＋流域にかかる秩父市の8地区 |
| `..._yokozeRiverWatershed_v0.1.0_YW` | GeoJSON | 横瀬川流域 |
| `..._yokozeTownBoundary_estat_v0.1.0_YW` | GeoJSON | 横瀬町の境界（e-Stat の字を統合したもの） |
| `..._watershedSummary2020_v0.1.0_YW` | JSON | 流域の集計値 |

ウェブマップでは、メッシュを PMTiles（HTTP Range Request で必要な部分だけ読む）、それ以外を GeoJSON で読み込んでいます。

**メッシュの主な属性**

| 属性 | 意味 |
|---|---|
| `KEY_CODE` | 250mメッシュコード（10桁） |
| `pop` / `households` | 人口 ／ 世帯数 |
| `age0_14` `age15_64` `age65p` `age75p` | 年齢別人口（秘匿されたメッシュは空） |
| `aging_rate` / `child_rate` | 65歳以上の割合 ／ 0〜14歳の割合（%、年齢不詳を除く） |
| `rate_from_group` | `true` なら、割合は合算グループ（下記）の値 |
| `in_watershed` | メッシュの中心が流域に入るか |
| `ws_share` | メッシュの面積のうち流域に入る割合 |
| `dist_outlet_km` | 荒川との合流点（流域の北端）からの直線距離 |
| `htksyori` / `htksaki` | e-Stat の秘匿処理の区分 ／ 合算先メッシュ |

### 秘匿処理の扱い

e-Stat では、人が少ないメッシュの内訳（年齢など）は、近くのメッシュにまとめて公表されます（`htksyori = 2` のメッシュは総人口だけ）。
この地図では、内訳が載っている「合算グループ」ごとに割合を計算し、グループ内のメッシュに同じ値を付けています。流域全体の集計では、二重に数えないように内訳が公表された行だけを使っています。

## 作り直し方

このリポジトリでは GitHub Actions（`.github/workflows/build-data.yml`）が、e-Stat から RAW データをダウンロードし、`scripts/build_data.py` で変換データを作って保存します（Actions タブの「build-data」→「Run workflow」でもう一度実行できます）。

手元で作るときは：

```bash
pip install geopandas pyogrio shapely pandas
# PMTiles を作るには tippecanoe（v2.17 以上）が必要
python scripts/build_data.py
```

ローカルで見るときは、Range Request に対応したサーバーを使ってください（例：`npx http-server`）。

## 使ったもの

- [MapLibre GL JS](https://maplibre.org/) 4.7.1 ／ [PMTiles](https://github.com/protomaps/PMTiles) 3.2.1
- 背景：[地理院タイル](https://maps.gsi.go.jp/development/ichiran.html)（淡色地図・陰影起伏図）
- データ変換：Python（GeoPandas）、tippecanoe
- 作成にあたり AI（Claude）を使いました

## ライセンス

このリポジトリのデータとコードは **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)** です。

使うときは次のように出典を書いてください。

> 出典：「政府統計の総合窓口(e-Stat)」令和2年国勢調査（250mメッシュ・小地域）を加工して作成／YOKOZE Atlas 2026／横瀬川流域 人口マップ 2020（Yuto Watanabe）

- e-Stat のデータは[政府標準利用規約（第2.0版）](https://www.e-stat.go.jp/terms-of-use)に従っています（CC BY 4.0 と互換）。
- 流域ポリゴンは YOKOZE Atlas 2026（CC0）から。元は国土数値情報です。
- 背景地図の地理院タイルは、このリポジトリには含まれていません。

## 注意

- 2020年国勢調査のデータです。2025年国勢調査の小地域集計は2026年12月に公表されましたが、統計地理情報システムの境界・メッシュデータにはまだ入っていません（2026年12月21日時点）。
- 「流域の中」はメッシュの中心で判定しています。流域の境目のメッシュは、一部が流域の外に出ています。
- 合流点からの距離は直線距離です。川に沿った距離ではありません。
