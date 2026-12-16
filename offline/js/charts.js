/* ex-BaaS 통합 플랫폼 그림 도구
 *
 * SVG로 그리는 그림 함수를 모아 둔 파일임. 지도의 확대·이동에만 js/leaflet.js 를 씀.
 *   BAAS.CH.line(host, cfg)   꺾은선 그림(마우스를 올리면 해당 시점 값 표시)
 *   BAAS.CH.map(host, rows)   휴게소 지도(OpenStreetMap 지도 또는 경계 지도)
 * 그림은 상자(host)의 현재 너비에 맞춰 그리며, 창 크기가 바뀌면 화면 파일에서 다시 그림.
 */
(function (B) {
  'use strict';
  const C = B.C, U = B.U, D = B.D, G = B.G;
  const svg = U.svg, text = U.text;
  const CH = {};

  /* 1. 꺾은선 그림
   * cfg.x        모든 계열이 공유하는 x 값 배열
   * cfg.series   [{name, color, y: [...], width, area, dashFrom, markers, markAt, hollow}]  y 가 null 이면 끊어 그림, hollow 는 빈 원 표식
   * cfg.xDomain, cfg.yDomain, cfg.xTicks [{v, label}], cfg.yTicks, cfg.yFmt
   * cfg.bands    [{x0, x1, fill, label}]   세로 음영 구간(cfg.bandLabelAbove 가 true 이면 이름을 그림 위 여백에 표시)
   * cfg.hlines   [{y, label, color}]       가로 기준선
   * cfg.vlines   [{x, label, color}]       세로 표시선
   * cfg.strip    {cells: [색...], label}   그림 아래 칸 띠(시간대별 대기 구간 등)
   * cfg.tip(i)   i 번째 x 의 말풍선 내용
   * cfg.onPick(i) 그림을 누르면 가장 가까운 i 번째 x 를 넘겨받음(cfg.tip 이 있을 때만) */
  CH.line = function (host, cfg) {
    host.innerHTML = '';
    const W = Math.max(260, host.clientWidth || 560), Ht = cfg.height || 240;
    const m = Object.assign({l: 50, r: 16, t: 14, b: 32}, cfg.margin || {});
    const stripH = cfg.strip ? 26 : 0;
    const iw = W - m.l - m.r, ih = Ht - m.t - m.b - stripH;
    const root = svg('svg', {width: W, height: Ht, viewBox: '0 0 ' + W + ' ' + Ht, class: 'chart'});
    const [x0, x1] = cfg.xDomain, [y0, y1] = cfg.yDomain;
    const X = v => m.l + (v - x0) / (x1 - x0) * iw;
    const Y = v => m.t + ih - (Math.min(Math.max(v, y0), y1) - y0) / (y1 - y0) * ih;

    for (const b of cfg.bands || []) {
      if (b.fill) svg('rect', {x: X(b.x0), y: m.t, width: Math.max(0, X(b.x1) - X(b.x0)), height: ih, fill: b.fill}, root);
      if (b.label) text(root, (X(b.x0) + X(b.x1)) / 2, cfg.bandLabelAbove ? m.t - 6 : m.t + 12, b.label, {'text-anchor': 'middle', class: 'ax', fill: b.labelColor || C.COLOR.ink3});
    }
    for (const v of cfg.yTicks || U.niceTicks(y0, y1, cfg.yN || 4)) {
      svg('line', {x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: '#e9ecef'}, root);
      text(root, m.l - 7, Y(v) + 4, cfg.yFmt ? cfg.yFmt(v) : U.nf(v), {'text-anchor': 'end', class: 'ax'});
    }
    svg('line', {x1: m.l, x2: W - m.r, y1: Y(y0), y2: Y(y0), stroke: '#c3c9d1'}, root);
    for (const tk of cfg.xTicks || []) text(root, X(tk.v), m.t + ih + stripH + 17, tk.label, {'text-anchor': 'middle', class: 'ax'});
    for (const h of cfg.hlines || []) {
      svg('line', {x1: m.l, x2: W - m.r, y1: Y(h.y), y2: Y(h.y), stroke: h.color || C.COLOR.ink3, 'stroke-dasharray': '4 3'}, root);
      if (h.label) text(root, W - m.r - 2, Y(h.y) - 5, h.label, {'text-anchor': 'end', class: 'ax', fill: h.color || C.COLOR.ink3});
    }
    for (const v of cfg.vlines || []) {
      svg('line', {x1: X(v.x), x2: X(v.x), y1: m.t, y2: m.t + ih, stroke: v.color || '#8a9099', 'stroke-dasharray': v.dash || '3 3'}, root);
      /* 표시선이 오른쪽 끝에 가까우면 이름을 선의 왼쪽에 적어 잘리지 않게 함 */
      const left = X(v.x) > W - m.r - 70;
      if (v.label) text(root, X(v.x) + (left ? -3 : 3), m.t + (v.dy || 24), v.label, {class: 'ax', fill: v.color || C.COLOR.ink3, 'text-anchor': left ? 'end' : 'start'});
    }

    const xs = cfg.x;
    for (const s of cfg.series) {
      /* 값이 끊기거나 점선 구간이 시작되는 곳에서 선을 나눔 */
      const segs = [];
      let cur = null;
      for (let i = 0; i < xs.length; i++) {
        const y = s.y[i];
        if (y == null || !isFinite(y)) { cur = null; continue; }
        const dash = s.dashFrom != null && xs[i] > s.dashFrom;
        if (!cur || cur.dash !== dash) {
          const prev = cur && cur.pts.length ? cur.pts[cur.pts.length - 1] : null;
          cur = {dash, pts: prev ? [prev] : []};
          segs.push(cur);
        }
        cur.pts.push([X(xs[i]), Y(y)]);
      }
      for (const sg of segs) {
        if (sg.pts.length < 2) continue;
        if (s.area) {
          const d = 'M' + sg.pts[0][0] + ',' + Y(y0) + sg.pts.map(p => 'L' + p[0] + ',' + p[1]).join('') + 'L' + sg.pts[sg.pts.length - 1][0] + ',' + Y(y0) + 'Z';
          svg('path', {d, fill: s.color, 'fill-opacity': 0.1, stroke: 'none'}, root);
        }
        svg('path', {d: 'M' + sg.pts.map(p => p[0] + ',' + p[1]).join('L'), fill: 'none', stroke: s.color, 'stroke-width': s.width || 2,
          'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': sg.dash ? '5 4' : 'none'}, root);
      }
      if (s.markers) {
        xs.forEach((x, i) => {
          const y = s.y[i];
          if (y == null || !isFinite(y) || (s.markAt && !s.markAt.includes(x))) return;
          svg('circle', s.hollow ? {cx: X(x), cy: Y(y), r: 6, fill: 'none', stroke: s.color, 'stroke-width': 1.8}
            : {cx: X(x), cy: Y(y), r: 4, fill: s.color, stroke: '#fff', 'stroke-width': 2}, root);
        });
      }
    }

    if (cfg.strip) {
      const cw = iw / xs.length, sy = m.t + ih + 6;
      cfg.strip.cells.forEach((c, i) => svg('rect', {x: X(xs[i]) - cw / 2 + 1, y: sy, width: Math.max(1, cw - 2), height: 12, rx: 2, fill: c}, root));
      text(root, m.l - 7, sy + 10, cfg.strip.label, {'text-anchor': 'end', class: 'ax'});
    }
    if (cfg.yTitle) text(root, 12, m.t + ih / 2, cfg.yTitle, {'text-anchor': 'middle', class: 'axt', transform: 'rotate(-90 12 ' + (m.t + ih / 2) + ')'});
    if (cfg.xTitle) text(root, m.l + iw / 2, Ht - 3, cfg.xTitle, {'text-anchor': 'middle', class: 'axt'});

    /* 마우스 위치에 가장 가까운 x 의 값을 말풍선으로 표시 */
    if (cfg.tip) {
      const cross = svg('line', {y1: m.t, y2: m.t + ih, stroke: '#8a9099', visibility: 'hidden'}, root);
      const dots = cfg.series.map(s => svg('circle', {r: 4.5, fill: s.color, stroke: '#fff', 'stroke-width': 2, visibility: 'hidden'}, root));
      const ov = svg('rect', {x: m.l, y: m.t, width: iw, height: ih + stripH, fill: 'transparent'}, root);
      const nearest = ev => {
        const r = root.getBoundingClientRect(), px = (ev.clientX - r.left) * W / r.width;
        let bi = 0, bd = Infinity;
        xs.forEach((x, i) => { const d = Math.abs(X(x) - px); if (d < bd) { bd = d; bi = i; } });
        return bi;
      };
      if (cfg.onPick) {
        ov.style.cursor = 'pointer';
        ov.addEventListener('click', ev => { U.hideTip(); cfg.onPick(nearest(ev)); });
      }
      ov.addEventListener('mousemove', ev => {
        const bi = nearest(ev);
        cross.setAttribute('x1', X(xs[bi]));
        cross.setAttribute('x2', X(xs[bi]));
        cross.setAttribute('visibility', 'visible');
        cfg.series.forEach((s, k) => {
          const y = s.y[bi];
          if (y == null || !isFinite(y)) { dots[k].setAttribute('visibility', 'hidden'); return; }
          dots[k].setAttribute('cx', X(xs[bi]));
          dots[k].setAttribute('cy', Y(y));
          dots[k].setAttribute('visibility', 'visible');
        });
        U.showTip(cfg.tip(bi), ev);
      });
      ov.addEventListener('mouseleave', () => {
        cross.setAttribute('visibility', 'hidden');
        dots.forEach(d => d.setAttribute('visibility', 'hidden'));
        U.hideTip();
      });
    }
    host.appendChild(root);
  };

  /* 2. 휴게소 지도 : 휴게소를 대기 구간 색으로 표시
   * rows  evaluate() 결과의 rows
   * cfg   {maxH, tip(row), onClick(site), selected(휴게소명), color(row), order(row)}
   *       color 와 order 를 주지 않으면 대기 구간(row.band)의 색과 순서로 그림
   * 바탕 지도는 두 가지이며, 설정은 config.js 12번 항목(MAP)에 있음
   *   OpenStreetMap 지도  웹 주소(http, https)로 열었고 지도 타일을 받을 수 있을 때. js/leaflet.js 사용
 *                       확대·축소 단추, 두 번 누르기, Ctrl 키를 누른 채 마우스 휠로 크기를 바꾸고 끌어서 이동함. 「전국」 단추로 처음 화면
   *   경계 지도           그 밖의 경우(파일을 두 번 눌러 연 경우, 인터넷이 막힌 경우). data/geo.js 의 시도 경계와 고속국도 본선
   * OpenStreetMap 타일 서버는 이용 정책상 웹 주소가 없는 파일(file://)의 요청에 타일을 내주지 않으므로, 이때는 확인 없이 경계 지도를 씀 */
  const GB = (function () {
    let a = 180, b = -180, c = 90, d = -90;
    for (const h of G.highway) { a = Math.min(a, h[0], h[2]); b = Math.max(b, h[0], h[2]); c = Math.min(c, h[1], h[3]); d = Math.max(d, h[1], h[3]); }
    for (const s of D.sites) { a = Math.min(a, s.lng); b = Math.max(b, s.lng); c = Math.min(c, s.lat); d = Math.max(d, s.lat); }
    return {lon0: a - 0.28, lon1: b + 0.22, lat0: c - 0.2, lat1: d + 0.22};
  })();

  /* 지도 크기 : 상자 너비에 맞추되 높이는 cfg.maxH 를 넘지 않음(두 바탕 지도가 같은 크기를 씀) */
  function mapSize(host, cfg) {
    const W = Math.max(280, host.clientWidth || 520), Hmax = cfg.maxH || 600, pad = 6;
    const k = Math.cos((GB.lat0 + GB.lat1) / 2 * Math.PI / 180);
    const sc = Math.min((W - 2 * pad) / ((GB.lon1 - GB.lon0) * k), (Hmax - 2 * pad) / (GB.lat1 - GB.lat0));
    const mw = (GB.lon1 - GB.lon0) * k * sc;
    return {W, Hmax, k, sc, ox: (W - mw) / 2, oy: pad, Ht: (GB.lat1 - GB.lat0) * sc + 2 * pad};
  }

  /* 휴게소 표시 : 전기차 충전기 모양(충전기 몸체, 받침, 번개 표시, 충전 케이블). 그림 틀은 가로 20, 세로 24이며 받침 가운데 아래가 휴게소 위치임
   * 바탕색은 구간 색, 테두리는 흰색(선택한 휴게소는 검은색) */
  const EV = {w: 20, h: 24, size: 17, sizeSel: 25};
  function evShape(color, sel) {
    const o = sel ? '#1a1a1a' : '#ffffff';
    return '<path d="M15.2 8.2h1.6a1.6 1.6 0 0 1 1.6 1.6v6.4a1.4 1.4 0 0 1-2.8 0v-2.6" fill="none" stroke="' + color + '" stroke-width="1.7" stroke-linecap="round"/>' +
      '<rect x="2" y="1.2" width="13.2" height="19.6" rx="2.6" fill="' + color + '" stroke="' + o + '" stroke-width="' + (sel ? 1.8 : 1.4) + '"/>' +
      '<rect x="0.8" y="20" width="15.6" height="3.2" rx="1.2" fill="' + color + '" stroke="' + o + '" stroke-width="1.2"/>' +
      '<path d="M9.6 4L5.4 11.6H8.4L7.4 17.4L12 9.6H9L9.6 4Z" fill="#ffffff"/>';
  }
  CH.evShape = evShape;

  /* 대기가 긴 휴게소가 위에 보이도록 구간 순서대로 정렬하고, 선택한 휴게소는 맨 위에 그림 */
  function drawOrder(rows, cfg) {
    const ord = cfg.order || (r => C.BANDS.indexOf(r.band));
    const out = rows.slice().sort((a, b) => ord(a) - ord(b));
    const i = cfg.selected ? out.findIndex(r => r.site.name === cfg.selected) : -1;
    if (i >= 0) out.push(out.splice(i, 1)[0]);
    return out;
  }
  const colorOf = cfg => cfg.color || (r => C.BAND_COLOR[r.band]);

  /* 2-1. 경계 지도(SVG) */
  const pathCache = {};
  function drawBoundary(host, rows, cfg) {
    if (host._osm) host._osm.remove();
    host.innerHTML = '';
    host._osm = null;
    const s = mapSize(host, cfg), W = s.W, Ht = s.Ht;
    const P = (lon, lat) => [s.ox + (lon - GB.lon0) * s.k * s.sc, s.oy + (GB.lat1 - lat) * s.sc];
    const key = W + '|' + s.Hmax;
    if (!pathCache[key]) {
      const f = v => v.toFixed(1);
      pathCache[key] = {
        sido: G.sido.map(sd => sd.rings.map(rg => 'M' + rg.map(q => { const p = P(q[0], q[1]); return f(p[0]) + ',' + f(p[1]); }).join('L') + 'Z').join('')),
        hw: G.highway.map(h => { const a = P(h[0], h[1]), b = P(h[2], h[3]); return 'M' + f(a[0]) + ',' + f(a[1]) + 'L' + f(b[0]) + ',' + f(b[1]); }).join('')
      };
    }
    const pc = pathCache[key], col = colorOf(cfg);
    const root = svg('svg', {width: W, height: Ht, viewBox: '0 0 ' + W + ' ' + Ht, class: 'chart'});
    svg('rect', {x: 0, y: 0, width: W, height: Ht, fill: '#f7f9fb', rx: 4}, root);
    pc.sido.forEach(d => svg('path', {d, fill: '#e6eaef', stroke: '#ffffff', 'stroke-width': 1.1}, root));
    svg('path', {d: pc.hw, fill: 'none', stroke: '#aab3be', 'stroke-width': 1, 'stroke-linecap': 'round'}, root);
    for (const r of drawOrder(rows, cfg)) {
      const p = P(r.site.lng, r.site.lat), sel = cfg.selected === r.site.name, h = sel ? EV.sizeSel : EV.size, k = h / EV.h;
      const c = svg('g', {transform: 'translate(' + (p[0] - 8.6 * k).toFixed(1) + ',' + (p[1] - 23.2 * k).toFixed(1) + ') scale(' + k.toFixed(3) + ')',
        style: 'cursor:pointer', class: 'ev-g'}, root);
      c.innerHTML = evShape(col(r), sel);
      c.addEventListener('mousemove', ev => U.showTip(cfg.tip(r), ev));
      c.addEventListener('mouseleave', U.hideTip);
      if (cfg.onClick) c.addEventListener('click', () => { U.hideTip(); cfg.onClick(r.site); });
    }
    host.appendChild(root);
  }

  /* 2-2. OpenStreetMap 지도 사용 가능 여부 : 화면을 연 뒤 한 번만 확인함(타일 1장을 받아 봄) */
  const MAP = C.MAP || {};
  let osmOK = null;                       // null 확인 전, true 사용, false 사용 안 함
  const waiting = [];
  function checkOSM(done) {
    if (osmOK !== null) return done(osmOK);
    waiting.push(done);
    if (waiting.length > 1) return;
    const finish = ok => { if (osmOK !== null) return; osmOK = ok; waiting.splice(0).forEach(f => f(ok)); };
    if (!MAP.osm || !window.L || !/^https?:$/.test(location.protocol)) return finish(false);
    const img = new Image();
    img.onload = () => finish(img.naturalWidth > 0);
    img.onerror = () => finish(false);
    setTimeout(() => finish(false), MAP.waitMs || 4000);
    img.src = MAP.probe;
  }

  /* 화면 전체 비례 축소(main.js 의 fit)를 지도에는 적용하지 않음. 축소 배율이 1보다 작은 소수이면 지도 타일의 경계가 흰 선으로
   * 보이므로, 지도 상자에 반대 배율을 주어 지도는 원래 배율로 그리고 상자 높이만 축소 배율에 맞춤 */
  function pageZoom(el) {
    let k = 1;
    for (let e = el; e; e = e.parentElement) {
      const z = parseFloat(getComputedStyle(e).zoom);
      if (z > 0 && isFinite(z)) k *= z;
    }
    return k;
  }
  function fitBox(host, box, Ht) {
    const k = pageZoom(host);
    box.style.zoom = Math.abs(k - 1) > 1e-4 ? (1 / k).toFixed(5) : '';
    box.style.height = Math.round(Ht * k) + 'px';
  }

  /* 2-3. OpenStreetMap 지도 : 처음 한 번 만들고, 다시 그릴 때는 휴게소 점만 바꿔 확대·이동 상태를 유지함 */
  function drawOSM(host, rows, cfg) {
    const LF = window.L, s = mapSize(host, cfg), shown = host.offsetWidth > 0;
    let m = host._osm;
    if (!m || !host.contains(m.getContainer())) {
      host.innerHTML = '';
      const box = document.createElement('div');
      box.className = 'osm-map';
      host.appendChild(box);
      fitBox(host, box, s.Ht);
      const area = LF.latLngBounds([GB.lat0, GB.lon0], [GB.lat1, GB.lon1]);
      m = LF.map(box, {zoomSnap: 0.25, zoomDelta: 1, zoomControl: false, scrollWheelZoom: true, wheelPxPerZoomLevel: 100,
        dragging: !LF.Browser.mobile, minZoom: 5, maxZoom: 17, maxBounds: area.pad(0.6), maxBoundsViscosity: 0.8});
      m.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank">Leaflet</a>');
      LF.tileLayer(MAP.tileUrl, {maxZoom: 19, attribution: MAP.attribution}).addTo(m);
      m.fitBounds(area);
      /* 확대·축소 단추와 전국 보기 단추 */
      LF.control.zoom({position: 'topleft', zoomInTitle: '확대', zoomOutTitle: '축소'}).addTo(m);
      const home = LF.control({position: 'topleft'});
      home.onAdd = () => {
        const d = LF.DomUtil.create('div', 'leaflet-bar osm-home'), a = LF.DomUtil.create('a', '', d);
        a.href = '#';
        a.title = '처음 화면(전국)으로 돌아가기';
        a.setAttribute('role', 'button');
        a.textContent = '전국';
        LF.DomEvent.disableClickPropagation(d);
        LF.DomEvent.on(a, 'click', e => { LF.DomEvent.preventDefault(e); m.fitBounds(area); });
        return d;
      };
      home.addTo(m);
      /* 마우스 휠 : Ctrl(맥은 command) 키를 누른 채 돌리면 지도를 확대·축소하고, 그냥 돌리면 화면을 넘기며 안내 문구를 잠시 보임 */
      const tip = document.createElement('div');
      tip.className = 'osm-wheel-tip';
      tip.textContent = 'Ctrl 키를 누른 채 마우스 휠을 돌리면 지도가 확대·축소됨';
      box.appendChild(tip);
      host._tip = tip;
      if (!host._wheel) {
        host._wheel = true;
        host.addEventListener('wheel', e => {
          if (e.ctrlKey || e.metaKey || !host._tip) return;
          e.stopPropagation();
          host._tip.classList.add('on');
          clearTimeout(host._tipT);
          host._tipT = setTimeout(() => host._tip.classList.remove('on'), 1300);
        }, {capture: true, passive: true});
      }
      host._osm = m;
      host._dots = LF.layerGroup().addTo(m);
    } else if (shown) {
      fitBox(host, m.getContainer(), s.Ht);
      m.invalidateSize(false);
    }
    const col = colorOf(cfg);
    let n = 0;
    host._dots.clearLayers();
    for (const r of drawOrder(rows, cfg)) {
      const sel = cfg.selected === r.site.name;
      const h = sel ? EV.sizeSel : EV.size, w = h * EV.w / EV.h, k = h / EV.h;
      const icon = LF.divIcon({className: 'ev-pin', iconSize: [w, h], iconAnchor: [8.6 * k, 23.2 * k],
        html: '<svg xmlns="http://www.w3.org/2000/svg" width="' + w.toFixed(1) + '" height="' + h + '" viewBox="0 0 20 24">' + evShape(col(r), sel) + '</svg>'});
      const c = LF.marker([r.site.lat, r.site.lng], {icon, keyboard: false, bubblingMouseEvents: false, zIndexOffset: sel ? 1e6 : 1000 * n++}).addTo(host._dots);
      c.on('mousemove', e => U.showTip(cfg.tip(r), e.originalEvent));
      c.on('mouseout', U.hideTip);
      if (cfg.onClick) c.on('click', () => { U.hideTip(); cfg.onClick(r.site); });
    }
  }

  CH.map = function (host, rows, cfg) {
    host._args = [rows, cfg];
    if (osmOK === true && (host._osm || host.offsetWidth > 0)) return drawOSM(host, rows, cfg);
    drawBoundary(host, rows, cfg);
    if (osmOK === null) checkOSM(ok => { if (ok && host.offsetWidth > 0) drawOSM(host, host._args[0], host._args[1]); });
  };

  B.CH = CH;
})(window.BAAS);
