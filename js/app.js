// 横瀬川流域 人口マップ 2020 — MapLibre GL JS
(() => {
  const DATA = "data/processed/";
  const F = {
    mesh: DATA + "YOKOZEatlas2026_morigawa_population250mMesh2020_v0.1.0_YW.pmtiles",
    chome: DATA + "YOKOZEatlas2026_morigawa_chomeAzaPopulation2020_v0.1.0_YW.geojson",
    ws: DATA + "YOKOZEatlas2026_morigawa_yokozeRiverWatershed_v0.1.0_YW.geojson",
    summary: DATA + "YOKOZEatlas2026_morigawa_watershedSummary2020_v0.1.0_YW.json",
  };

  // 指標ごとの階級と色（色覚の違いに配慮した単色相の段階）
  const IND = {
    pop: {
      label: "人口（250mメッシュあたり）", unit: "人",
      breaks: [1, 10, 30, 60, 120, 200],
      colors: ["#e3eef5", "#b5d3e6", "#7fb2d4", "#4a8bbf", "#2a5f9e", "#16336b"],
      note: "250m四方（約0.06km²）の中に住んでいる人の数。",
    },
    aging_rate: {
      label: "高齢化率（65歳以上の割合）", unit: "%",
      breaks: [0, 25, 30, 35, 40, 50],
      colors: ["#fdf0d5", "#f9d29b", "#f2a96b", "#e07a4b", "#c04a33", "#8c2421"],
      note: "人が少ないメッシュは、近くのメッシュとまとめた値です（e-Statの秘匿処理）。年齢不詳は除いています。",
    },
    child_rate: {
      label: "子どもの割合（0〜14歳）", unit: "%",
      breaks: [0, 5, 10, 15],
      colors: ["#f1ecf6", "#cdbfe0", "#9c86c4", "#5f4a99"],
      note: "人が少ないメッシュは、近くのメッシュとまとめた値です（e-Statの秘匿処理）。年齢不詳は除いています。",
    },
  };
  // 町丁・字モードの「人口」は面積がばらばらなので、人口密度で色分けする
  const IND_CHOME = {
    pop: {
      label: "人口密度", unit: "人/km²", prop: "density",
      breaks: [0, 50, 200, 500, 1000, 2500],
      colors: ["#e3eef5", "#b5d3e6", "#7fb2d4", "#4a8bbf", "#2a5f9e", "#16336b"],
      note: "地区の人口 ÷ 面積（1km²あたりの人数）。地区の大きさがちがうので、人数ではなく密度で比べています。",
    },
    aging_rate: { ...IND.aging_rate, prop: "aging_rate", note: "年齢不詳を除いて計算しています。" },
    child_rate: { ...IND.child_rate, prop: "child_rate", note: "年齢不詳を除いて計算しています。" },
  };
  const UNIT_NOTE = {
    chome: "2020年国勢調査の町丁・字等。横瀬町は「大字横瀬」「大字芦ケ久保」の2地区で、流域にかかる秩父市の8地区も入れています。",
    mesh: "250m四方のマス目。町丁・字が2地区しかない横瀬町の中の違いを見るために、同じ統計地理情報システムの250mメッシュを使っています。",
  };
  let current = "pop"; const hadHash = !!location.hash; // 最初から URL に地図の位置があったか
  let unit = new URLSearchParams(location.search).get("unit") === "mesh" ? "mesh" : "chome";
  const scale = () => (unit === "chome" ? IND_CHOME[current] : IND[current]);

  const fmt = (n) => (n == null || Number.isNaN(n) ? "–" : Number(n).toLocaleString("ja-JP"));

  function colorExpr(key, c = IND[key], prop = key) {
    const expr = ["step", ["to-number", ["get", prop], -1], "rgba(0,0,0,0)"];
    c.breaks.forEach((b, i) => expr.push(b, c.colors[i]));
    return expr;
  }

  function renderLegend() {
    const c = scale();
    const el = document.getElementById("legend");
    el.innerHTML = c.colors.map((col, i) => {
      const lo = c.breaks[i], hi = c.breaks[i + 1];
      const lb = hi == null ? `${lo}〜` : current === "pop" && unit === "mesh" ? `${lo}〜${hi - 1}` : `${lo}〜${hi}`;
      return `<div class="k"><div class="sw" style="background:${col}"></div><div class="lb">${lb}</div></div>`;
    }).join("");
    document.getElementById("legend-note").textContent = (c.unit && c.unit.includes("km") ? "単位：" + c.unit + "。" : "") + c.note;
    document.getElementById("unit-note").textContent = UNIT_NOTE[unit];
  }

  // ---- 地図 ----
  const protocol = new pmtiles.Protocol();
  maplibregl.addProtocol("pmtiles", protocol.tile);

  const map = new maplibregl.Map({
    container: "map",
    center: [139.125, 35.975],
    zoom: 12,
    minZoom: 9,
    maxZoom: 17,
    hash: true,
    attributionControl: { compact: false },
    style: {
      version: 8,
      sources: {
        pale: {
          type: "raster", tileSize: 256, maxzoom: 18,
          tiles: ["https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png"],
          attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html">地理院タイル</a>',
        },
        hill: {
          type: "raster", tileSize: 256, minzoom: 2, maxzoom: 16,
          tiles: ["https://cyberjapandata.gsi.go.jp/xyz/hillshademap/{z}/{x}/{y}.png"],
          attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html">地理院タイル（陰影起伏図）</a>',
        },
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": "#f3f1ea" } },
        { id: "pale", type: "raster", source: "pale", paint: { "raster-saturation": -0.6, "raster-opacity": 0.9 } },
        { id: "hill", type: "raster", source: "hill", paint: { "raster-opacity": 0.28 } },
      ],
    },
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "top-right");
  map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");

  const labelMarkers = [];

  map.on("load", async () => {
    const [chome, ws, summary] = await Promise.all([
      fetch(F.chome).then((r) => r.json()),
      fetch(F.ws).then((r) => r.json()),
      fetch(F.summary).then((r) => r.json()),
    ]);

    map.addSource("mesh", {
      type: "vector",
      url: "pmtiles://" + new URL(F.mesh, location.href).href,
      attribution: "出典：政府統計の総合窓口(e-Stat)「令和2年国勢調査」を加工して作成",
    });
    map.addSource("chome", { type: "geojson", data: chome, attribution: "出典：政府統計の総合窓口(e-Stat)「令和2年国勢調査」を加工して作成" });
    map.addSource("ws", { type: "geojson", data: ws });

    // 流域の外を少し暗くする（流域を目立たせる）
    const world = [[100, 20], [180, 20], [180, 50], [100, 50], [100, 20]];
    const holes = ws.features.flatMap((f) =>
      f.geometry.type === "Polygon" ? [f.geometry.coordinates[0]] : f.geometry.coordinates.map((p) => p[0]));
    map.addSource("mask", { type: "geojson", data: { type: "Feature", geometry: { type: "Polygon", coordinates: [world, ...holes] } } });
    map.addLayer({ id: "mask", type: "fill", source: "mask", paint: { "fill-color": "#3b4549", "fill-opacity": 0.16 } });

    map.addLayer({
      id: "mesh-out", type: "fill", source: "mesh", "source-layer": "mesh250",
      filter: ["!=", ["get", "in_watershed"], true],
      layout: { visibility: "none" },
      paint: { "fill-color": colorExpr(current), "fill-opacity": 0.5 },
    });
    map.addLayer({
      id: "mesh", type: "fill", source: "mesh", "source-layer": "mesh250",
      filter: ["==", ["get", "in_watershed"], true],
      paint: { "fill-color": colorExpr(current), "fill-opacity": 0.82 },
    });
    map.addLayer({
      id: "mesh-line", type: "line", source: "mesh", "source-layer": "mesh250",
      filter: ["==", ["get", "in_watershed"], true], minzoom: 13,
      paint: { "line-color": "#ffffff", "line-width": 0.5, "line-opacity": 0.6 },
    });
    map.addLayer({
      id: "mesh-hover", type: "line", source: "mesh", "source-layer": "mesh250",
      filter: ["==", ["get", "KEY_CODE"], ""],
      paint: { "line-color": "#1f2a2e", "line-width": 2 },
    });
    map.addLayer({
      id: "chome-fill", type: "fill", source: "chome", layout: { visibility: "none" },
      paint: { "fill-color": colorExpr("density", IND_CHOME.pop, "density"), "fill-opacity": 0.8 },
    });
    map.addLayer({
      id: "chome-line", type: "line", source: "chome",
      paint: { "line-color": "#1f2a2e", "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.8, 15, 2], "line-dasharray": [3, 2], "line-opacity": 0.7 },
    });
    map.addLayer({ id: "chome-hit", type: "fill", source: "chome", paint: { "fill-color": "#000", "fill-opacity": 0 } });
    map.addLayer({
      id: "ws-line", type: "line", source: "ws",
      paint: { "line-color": "#2f7ea1", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2, 15, 4] },
    });
    // 町丁・字のラベル（HTMLマーカー。日本語フォントの配信に頼らない）
    chome.features.forEach((f) => {
      const p = f.properties;
      const el = document.createElement("div");
      el.className = "chome-label";
      el.innerHTML = `<b>${p.label}</b><span>${p.city} ${fmt(p.pop)}人</span>`;
      el.style.cssText = "font:600 11px/1.3 inherit;color:#1f2a2e;text-align:center;text-shadow:0 0 3px #fff,0 0 3px #fff,0 0 3px #fff;pointer-events:none;white-space:nowrap";
      el.querySelector("span").style.cssText = "display:block;font-weight:400;font-size:10px;color:#55636a";
      el.dataset.minzoom = p.city === "横瀬町" ? 11 : 13;
      labelMarkers.push(new maplibregl.Marker({ element: el }).setLngLat([p.lx, p.ly]).addTo(map));
    });
    const labelVis = () => {
      const on = document.getElementById("t-chome").checked, z = map.getZoom();
      labelMarkers.forEach((m) => {
        const el = m.getElement();
        const mz = unit === "chome" ? 11 : Number(el.dataset.minzoom);
        el.style.display = on && z >= mz ? "" : "none";
      });
    };
    map.on("zoom", labelVis);
    labelVis();

    // 流域の範囲にズーム
    const bb = new maplibregl.LngLatBounds();
    holes.forEach((ring) => ring.forEach((c) => bb.extend(c)));
    if (!hadHash) map.fitBounds(bb, { padding: 30, duration: 0 });

    renderStats(summary);
    renderChart(summary);
    bindUI(labelVis);
    applyStyle();
    bindPopups();
  });

  function applyStyle() {
    ["mesh", "mesh-out"].forEach((id) => map.setPaintProperty(id, "fill-color", colorExpr(current)));
    const c = IND_CHOME[current];
    map.setPaintProperty("chome-fill", "fill-color", colorExpr(c.prop, c, c.prop));
    const isMesh = unit === "mesh";
    const vis = (id, on) => map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    vis("mesh", isMesh); vis("mesh-line", isMesh); vis("mesh-hover", isMesh);
    vis("mesh-out", isMesh && document.getElementById("t-outside").checked);
    vis("chome-fill", !isMesh);
    if (!isMesh) { vis("chome-line", true); vis("chome-hit", true); document.getElementById("t-chome").checked = true; }
    document.getElementById("t-outside").disabled = !isMesh;
    document.querySelectorAll(".seg-ind button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.ind === current)));
    document.querySelectorAll(".seg2 button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.unit === unit)));
    document.querySelector('.seg-ind button[data-ind="pop"]').textContent = isMesh ? "人口" : "人口密度";
    renderLegend();
    labelVisFn && labelVisFn();
  }
  let labelVisFn = null;
  function setIndicator(key) { current = key; applyStyle(); }
  function setUnit(u) { unit = u; applyStyle(); }

  function bindUI(labelVis) {
    labelVisFn = labelVis;
    document.querySelectorAll(".seg-ind button").forEach((b) => b.addEventListener("click", () => setIndicator(b.dataset.ind)));
    document.querySelectorAll(".seg2 button").forEach((b) => b.addEventListener("click", () => setUnit(b.dataset.unit)));
    const vis = (ids, on) => ids.forEach((id) => map.setLayoutProperty(id, "visibility", on ? "visible" : "none"));
    document.getElementById("t-ws").addEventListener("change", (e) => vis(["ws-line", "mask"], e.target.checked));
    document.getElementById("t-chome").addEventListener("change", (e) => {
      if (unit === "chome") { e.target.checked = true; return; } // 町丁・字モードでは境界は常に表示
      vis(["chome-line", "chome-hit"], e.target.checked); labelVis();
    });
    document.getElementById("t-outside").addEventListener("change", (e) => vis(["mesh-out"], e.target.checked && unit === "mesh"));
    document.getElementById("t-hill").addEventListener("change", (e) => vis(["hill"], e.target.checked));
  }

  function bindPopups() {
    const popup = new maplibregl.Popup({ closeButton: true, maxWidth: "260px" });
    const rows = (pairs) => `<table>${pairs.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("")}</table>`;

    map.on("click", (e) => {
      const m = map.queryRenderedFeatures(e.point, { layers: ["mesh", "mesh-out"] })[0];
      if (m) {
        const p = m.properties;
        const grp = String(p.rate_from_group) === "true";
        const hidden = p.htksyori === "2";
        popup.setLngLat(e.lngLat).setHTML(`<div class="pp"><h3>250mメッシュ ${p.KEY_CODE}</h3>${rows([
          ["人口", fmt(p.pop) + " 人"],
          ["世帯", hidden ? "–" : fmt(p.households)],
          ["65歳以上の割合", (p.aging_rate ?? "–") + " %"],
          ["0〜14歳の割合", (p.child_rate ?? "–") + " %"],
          ["合流点からの距離", p.dist_outlet_km + " km"],
        ])}${grp ? `<p class="fn">割合は近くのメッシュとまとめた値です（秘匿処理）。</p>` : ""}</div>`).addTo(map);
        return;
      }
      const c = map.queryRenderedFeatures(e.point, { layers: ["chome-hit"] })[0];
      if (c) {
        const p = c.properties;
        popup.setLngLat(e.lngLat).setHTML(`<div class="pp"><h3>${p.city} ${p.label}</h3>${rows([
          ["人口", fmt(p.pop) + " 人"],
          ["世帯", fmt(p.households)],
          ["65歳以上の割合", p.aging_rate + " %"],
          ["0〜14歳の割合", p.child_rate + " %"],
          ["人口密度", fmt(p.density) + " 人/km²"],
          ["面積", p.area_km2 + " km²"],
          ["流域に入る面積", Math.round(p.ws_share * 100) + " %"],
        ])}<p class="fn">町丁・字等（2020年国勢調査 小地域）。横瀬町はこの2地区だけです。</p></div>`).addTo(map);
      }
    });

    map.on("mousemove", (e) => {
      const m = map.queryRenderedFeatures(e.point, { layers: ["mesh", "mesh-out"] })[0];
      map.setFilter("mesh-hover", ["==", ["get", "KEY_CODE"], m ? m.properties.KEY_CODE : ""]);
      map.getCanvas().style.cursor = m || map.queryRenderedFeatures(e.point, { layers: ["chome-hit"] }).length ? "pointer" : "";
    });
  }

  function renderStats(s) {
    document.getElementById("s-pop").textContent = fmt(s.watershed_pop);
    document.getElementById("s-aging").textContent = s.watershed_aging_rate;
    document.getElementById("s-area").textContent = s.watershed_area_km2;
  }

  // 合流点からの距離帯ごとの人口（棒）と高齢化率（色と数字）
  function renderChart(s) {
    const bands = s.bands_from_outlet.filter((b) => b.pop > 0);
    const W = 316, rowH = 30, top = 18, left = 62, right = 112;
    const H = top + bands.length * rowH + 22;
    const max = Math.max(...bands.map((b) => b.pop));
    const ac = IND.aging_rate;
    const colorOf = (v) => { let c = ac.colors[0]; ac.breaks.forEach((b, i) => { if (v >= b) c = ac.colors[i]; }); return c; };
    let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
    svg += `<text x="0" y="11" font-size="10" fill="#87959b">↓ 下流（荒川との合流点＝流域の北端・秩父市）</text>`;
    bands.forEach((b, i) => {
      const y = top + i * rowH;
      const w = Math.max(2, (W - left - right) * (b.pop / max));
      svg += `<text x="0" y="${y + 17}" font-size="11" fill="#55636a">${b.from_km}〜${b.to_km}km</text>`;
      svg += `<rect x="${left}" y="${y + 5}" width="${w}" height="16" rx="2" fill="${colorOf(b.aging_rate)}" stroke="#c9c4b5" stroke-width=".5"/>`;
      svg += `<text x="${left + w + 6}" y="${y + 17}" font-size="11" fill="#1f2a2e"><tspan font-weight="700">${fmt(b.pop)}</tspan>人 ・ <tspan font-weight="700">${b.aging_rate}</tspan>%</text>`;
    });
    svg += `<text x="0" y="${H - 6}" font-size="10" fill="#87959b">↑ 上流（芦ヶ久保・正丸峠のほう）</text></svg>`;
    document.getElementById("chart").innerHTML = svg;
    const up = bands[bands.length - 1];
    const peak = bands.reduce((a, b) => (b.pop > a.pop ? b : a));
    document.getElementById("chart-note").textContent =
      `人がいちばん多いのは合流点から${peak.from_km}〜${peak.to_km}kmの帯（${fmt(peak.pop)}人）。` +
      `いちばん上流の${up.from_km}〜${up.to_km}kmは${fmt(up.pop)}人だけで、65歳以上が${up.aging_rate}%です。棒の色は高齢化率の凡例と同じです。`;
  }
})();
