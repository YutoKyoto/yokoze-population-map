"""
横瀬川流域 人口マップ — データ変換スクリプト

data/raw/ の e-Stat 元データ（zip のまま）から、ウェブマップ用のデータを作る。
  - 250mメッシュ人口（2020年国勢調査）   → GeoJSON / FlatGeobuf / PMTiles
  - 町丁・字等の人口（2020年国勢調査）   → GeoJSON / FlatGeobuf
  - 横瀬川流域ポリゴン（YOKOZE Atlas）   → GeoJSON
  - 流域の集計値                         → JSON

使い方:  python scripts/build_data.py   （リポジトリのルートで実行）
必要:    pip install geopandas pyogrio shapely pandas  ／ tippecanoe（PMTiles 用）
"""
import io
import json
import math
import subprocess
import zipfile
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
from shapely.geometry import box

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data" / "processed"
OUT.mkdir(parents=True, exist_ok=True)

PREFIX = "YOKOZEatlas2026_morigawa"
SUFFIX = "v0.1.0_YW"
CRS_IN = "EPSG:4612"   # JGD2000 緯度経度（e-Stat の世界測地系データ）
CRS_OUT = "EPSG:4326"  # ウェブ表示用
CRS_AREA = "EPSG:6677" # 平面直角座標系 第IX系（面積計算用）


# ---------- 読み込みヘルパー ----------
def read_estat_table(zip_name):
    """e-Stat 統計データ（Shift_JIS の CSV、2行目が日本語見出し）を読む。"""
    with zipfile.ZipFile(RAW / "estat" / zip_name) as z:
        name = z.namelist()[0]
        text = z.read(name).decode("cp932")
    lines = text.splitlines()
    header, labels = lines[0].split(","), lines[1].split(",")
    df = pd.read_csv(io.StringIO("\n".join([lines[0]] + lines[2:])), dtype=str)
    return df, dict(zip(header, labels))


def num(s):
    """'*'（秘匿）や '-'（該当なし）は NaN にする。"""
    return pd.to_numeric(s.replace({"*": np.nan, "-": np.nan, "": np.nan}), errors="coerce")


def read_estat_boundary(zip_name):
    """e-Stat 境界データ（Shapefile の zip）を読む。"""
    return gpd.read_file(f"zip://{RAW / 'estat' / zip_name}", encoding="cp932")


def mesh250_polygon(code):
    """5次メッシュ（250m, 10桁）コード → 矩形（経度・緯度）。"""
    c = str(code)
    lat = int(c[0:2]) / 1.5 + int(c[4]) * 5 / 60 + int(c[6]) * 30 / 3600
    lon = int(c[2:4]) + 100 + int(c[5]) * 7.5 / 60 + int(c[7]) * 45 / 3600
    h, k = int(c[8]), int(c[9])
    lat += 15 / 3600 if h >= 3 else 0
    lon += 22.5 / 3600 if h % 2 == 0 else 0
    lat += 7.5 / 3600 if k >= 3 else 0
    lon += 11.25 / 3600 if k % 2 == 0 else 0
    return box(lon, lat, lon + 11.25 / 3600, lat + 7.5 / 3600)


def write_all(gdf, stem, fgb=True):
    path = OUT / f"{PREFIX}_{stem}_{SUFFIX}.geojson"
    if path.exists():
        path.unlink()
    gdf.to_file(path, driver="GeoJSON", COORDINATE_PRECISION=6, RFC7946="YES")
    if fgb:
        fpath = path.with_suffix(".fgb")
        if fpath.exists():
            fpath.unlink()
        gdf.to_file(fpath, driver="FlatGeobuf")
    return path


# ---------- 1. 流域ポリゴン ----------
ws = gpd.read_file(RAW / "morigawa" / "YOKOZEriverWatershed.geojson").to_crs(CRS_OUT)
ws = ws[["geometry"]].assign(name="横瀬川流域")
ws_geom = ws.geometry.union_all()
ws_area_km2 = ws.to_crs(CRS_AREA).area.sum() / 1e6
write_all(ws, "yokozeRiverWatershed", fgb=False)

# ---------- 2. 町丁・字等（横瀬町＋流域にかかる秩父市） ----------
pop, lab_pop = read_estat_table("tblT001081C11.zip")
age, lab_age = read_estat_table("tblT001082C11.zip")

b = pd.concat([read_estat_boundary("A002005212020DDSWC11361.zip"),
               read_estat_boundary("A002005212020DDSWC11207.zip")])
b = gpd.GeoDataFrame(b, crs=CRS_IN).to_crs(CRS_OUT)
# 島状の飛び地などで同じ KEY_CODE が複数行になるので統合
b = b.dissolve(by="KEY_CODE", as_index=False, aggfunc="first")

# 流域に面積の1%以上かかる地区だけ残す（横瀬町は全部残す）
b_area = b.to_crs(CRS_AREA)
inter = b_area.intersection(gpd.GeoSeries([ws_geom], crs=CRS_OUT).to_crs(CRS_AREA).iloc[0]).area
b["ws_share"] = (inter / b_area.area).round(3)
b = b[(b["CITY_NAME"] == "横瀬町") | (b["ws_share"] >= 0.01)].copy()
b["area_km2"] = (b.to_crs(CRS_AREA).area / 1e6).round(3)

p = pop[["KEY_CODE", "HTKSYORI", "HTKSAKI", "T001081001", "T001081004"]].copy()
p.columns = ["KEY_CODE", "htksyori", "htksaki", "pop", "households"]
a = age[["KEY_CODE", "T001082001", "T001082017", "T001082018", "T001082019", "T001082020"]].copy()
a.columns = ["KEY_CODE", "age_total", "age0_14", "age15_64", "age65p", "age75p"]
for col in ["pop", "households"]:
    p[col] = num(p[col])
for col in a.columns[1:]:
    a[col] = num(a[col])

chome = b.merge(p, on="KEY_CODE", how="left").merge(a, on="KEY_CODE", how="left")
known_age = chome[["age0_14", "age15_64", "age65p"]].sum(axis=1, min_count=3)
chome["aging_rate"] = (chome["age65p"] / known_age * 100).round(1)   # 年齢不詳を除いた割合
chome["child_rate"] = (chome["age0_14"] / known_age * 100).round(1)
chome["density"] = (chome["pop"] / chome["area_km2"]).round(0)
chome = chome.rename(columns={"CITY_NAME": "city", "S_NAME": "name"})
# 同じ字名が「山田」「山田」…と分かれている地区は、番号を付けて見分けられるようにする
dup = chome["name"].duplicated(keep=False) & (chome["KEY_CODE"].str.len() == 11)
chome["label"] = np.where(dup, chome["name"] + "（" + chome["KEY_CODE"].str[-3:].astype(int).astype(str) + "）",
                          chome["name"])
# ラベルを置く位置（流域の中に入っている部分の代表点）
_clip = chome.geometry.intersection(ws_geom)
_pt = gpd.GeoSeries([c if c.area > 0 else g for c, g in zip(_clip, chome.geometry)],
                    crs=CRS_OUT, index=chome.index).representative_point()
chome["lx"], chome["ly"] = _pt.x.round(5), _pt.y.round(5)
chome = chome[["KEY_CODE", "city", "name", "label", "lx", "ly", "pop","households", "age0_14", "age15_64", "age65p",
               "age75p", "aging_rate", "child_rate", "area_km2", "density", "ws_share",
               "htksyori", "htksaki", "geometry"]]
write_all(chome, "chomeAzaPopulation2020")

# 横瀬町の境界（e-Stat の字を統合。OSM 由来ではなく e-Stat だけで作る）
town = chome[chome["city"] == "横瀬町"].dissolve()[["geometry"]].assign(name="横瀬町")
write_all(town, "yokozeTownBoundary_estat", fgb=False)

# ---------- 3. 250mメッシュ ----------
m, lab_m = read_estat_table("tblT001102Q11.zip")
cols = {
    "T001102001": "pop", "T001102004": "age0_14", "T001102007": "age15p",
    "T001102010": "age15_64", "T001102019": "age65p", "T001102022": "age75p",
    "T001102034": "households",
}
m = m[["KEY_CODE", "HTKSYORI", "HTKSAKI", "GASSAN"] + list(cols)].rename(columns=cols)
m = m.rename(columns={"HTKSYORI": "htksyori", "HTKSAKI": "htksaki", "GASSAN": "gassan"})
for col in cols.values():
    m[col] = num(m[col])
m = m[m["KEY_CODE"].str.fullmatch(r"\d{10}")]

# 流域の周り（外接矩形＋約1.5km）のメッシュだけ作る
minx, miny, maxx, maxy = ws_geom.bounds
m["geometry"] = m["KEY_CODE"].map(mesh250_polygon)
mesh = gpd.GeoDataFrame(m, geometry="geometry", crs=CRS_IN).to_crs(CRS_OUT)
mesh = mesh[mesh.intersects(box(minx - 0.015, miny - 0.015, maxx + 0.015, maxy + 0.015))].copy()

# 秘匿処理:
#   htksyori=2 … 人数が少なく、内訳を「合算先(htksaki)」のメッシュにまとめたメッシュ（総人口だけ公表）
#   htksyori=1 … 他のメッシュの内訳を受け入れたメッシュ（内訳＝自分＋合算されたメッシュの合計）
# → 割合は内訳が載っている「合算グループ」単位で計算し、グループ内の全メッシュに同じ値を付ける。
mesh["group"] = np.where(mesh["htksyori"] == "2", mesh["htksaki"], mesh["KEY_CODE"])
full = m.set_index("KEY_CODE")
grp = mesh["group"].map(lambda g: g if g in full.index else None)
known = full["age0_14"] + full["age15p"]
mesh["aging_rate"] = grp.map((full["age65p"] / known * 100).round(1))
mesh["child_rate"] = grp.map((full["age0_14"] / known * 100).round(1))
mesh["rate_from_group"] = (mesh["htksyori"] != "0")  # 割合が合算グループの値かどうか

# 面積・密度・流域内の割合
mesh_area = mesh.to_crs(CRS_AREA)
ws_area_geom = gpd.GeoSeries([ws_geom], crs=CRS_OUT).to_crs(CRS_AREA).iloc[0]
mesh["area_km2"] = (mesh_area.area / 1e6).round(4)
mesh["density"] = (mesh["pop"] / mesh["area_km2"]).round(0)
mesh["ws_share"] = (mesh_area.intersection(ws_area_geom).area / mesh_area.area).round(3)
mesh["in_watershed"] = mesh_area.centroid.within(ws_area_geom)

# 流域の中で、荒川との合流点（流域の北端＝流域の出口）からの直線距離（上流・下流の目安）
ws_xy = gpd.GeoSeries([ws_geom], crs=CRS_OUT).to_crs(CRS_AREA).iloc[0]
coords = np.array(ws_xy.exterior.coords if ws_xy.geom_type == "Polygon"
                  else max(ws_xy.geoms, key=lambda g: g.area).exterior.coords)
outlet = coords[coords[:, 1].argmax()]
cen = mesh_area.centroid
mesh["dist_outlet_km"] = (np.hypot(cen.x - outlet[0], cen.y - outlet[1]) / 1000).round(2)

mesh_out = mesh[["KEY_CODE", "pop", "households", "age0_14", "age15_64", "age65p", "age75p",
                 "aging_rate", "child_rate", "rate_from_group", "density", "area_km2",
                 "ws_share", "in_watershed", "dist_outlet_km", "htksyori", "htksaki", "geometry"]]
mesh_path = write_all(mesh_out, "population250mMesh2020")

# PMTiles（ベクタタイル）: tippecanoe で直接書き出す
pm = OUT / f"{PREFIX}_population250mMesh2020_{SUFFIX}.pmtiles"
if pm.exists():
    pm.unlink()
subprocess.run(["tippecanoe", "-o", str(pm), "-l", "mesh250", "-Z", "9", "-z", "16",
                "--no-tile-size-limit", "--no-feature-limit", "--force", "-q",
                "--attribution", "出典：政府統計の総合窓口(e-Stat) 2020年国勢調査 250mメッシュ（加工して作成）",
                str(mesh_path)], check=True)

# ---------- 4. 流域の集計 ----------
inside = mesh[mesh["in_watershed"]]
# 割合の集計は「内訳が公表されている行」（htksyori 0/1）だけで計算する（二重計上を避ける）
pub = inside[inside["htksyori"] != "2"]
known_in = pub["age0_14"].sum() + pub["age15_64"].sum() + pub["age65p"].sum()


def band(lo, hi):
    s = mesh[(mesh["in_watershed"]) & (mesh["dist_outlet_km"] >= lo) & (mesh["dist_outlet_km"] < hi)]
    s_pub = s[s["htksyori"] != "2"]
    k = s_pub["age0_14"].sum() + s_pub["age15_64"].sum() + s_pub["age65p"].sum()
    return {"from_km": lo, "to_km": hi, "pop": int(s["pop"].sum()),
            "aging_rate": round(float(s_pub["age65p"].sum() / k * 100), 1) if k else None,
            "meshes": int((s["pop"] > 0).sum())}


bands = [band(lo, lo + 2) for lo in range(0, 14, 2)]
summary = {
    "source": "政府統計の総合窓口(e-Stat) 統計地理情報システム 2020年国勢調査（250mメッシュ・小地域）",
    "watershed_area_km2": round(float(ws_area_km2), 1),
    "watershed_pop": int(inside["pop"].sum()),
    "watershed_households": int(inside["households"].sum(min_count=1) or 0),
    "watershed_aging_rate": round(float(pub["age65p"].sum() / known_in * 100), 1),
    "watershed_child_rate": round(float(pub["age0_14"].sum() / known_in * 100), 1),
    "inhabited_meshes": int((inside["pop"] > 0).sum()),
    "pop_top10pct_meshes_share": round(float(
        inside["pop"].sort_values(ascending=False).head(max(1, len(inside) // 10)).sum()
        / inside["pop"].sum() * 100), 1),
    "yokoze_town_pop": int(chome.loc[chome["city"] == "横瀬町", "pop"].sum()),
    "bands_from_outlet": bands,
    "note": "流域内＝メッシュの中心が流域ポリゴンの中にあるもの。高齢化率・子ども割合は年齢不詳を除いて計算。",
}
(OUT / f"{PREFIX}_watershedSummary2020_{SUFFIX}.json").write_text(
    json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(summary, ensure_ascii=False, indent=2))
print("chome:", len(chome), "mesh:", len(mesh_out), "in watershed:", len(inside))
