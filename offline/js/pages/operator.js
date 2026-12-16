/* 화면 3. 운영자 모델
 * 휴게소별 첨두 대기와 증설 소요를 진단표로 제시하고, 선택한 휴게소의 상세 진단을 그림으로 보여줌.
 * 진단표의 열 구성은 아래 COLS 에서 추가·삭제할 수 있음.
 */
(function (B) {
  'use strict';
  const C = B.C, U = B.U, D = B.D, M = B.M, E = B.E, CH = B.CH;
  const $ = U.$, nf = U.nf, pc = U.pc, hm = U.hm;
  const st = {hq: '', route: '', band: '', q: '', dt: 'all', g: 0, wmax: C.WMAX_DEFAULT, sort: 'W', dir: -1, sel: null};

  /* 진단표 열 : k 정렬 키, t 제목, v 값, f 표시 서식, l 왼쪽 정렬
   * 본부, 평균 이용률, 첨두 도착률, 설계 계절은 오른쪽 상세 진단과 CSV 내려받기에 포함됨 */
  const COLS = [
    {k: 'name', t: '휴게소', l: true, v: r => r.site.name},
    {k: 'route', t: '노선·방향', l: true, v: r => r.site.route + ' ' + r.site.dir},
    {k: 'c', t: '충전기', v: r => r.site.c},
    {k: 'rho', t: '첨두 이용률', v: r => r.rhoPk, f: v => pc(v)},
    {k: 'W', t: '첨두 평균 대기', l: true, v: r => (isFinite(r.W) ? r.W : 1e9),
      f: (v, r) => '<span class="band-cell"><i style="background:' + C.BAND_COLOR[r.band] + '"></i>' + U.wFmt(r.W) + '</span>'},
    {k: 'need', t: '필요 기수', v: r => r.need},
    {k: 'base', t: '증설 소요', v: r => r.base}
  ];
  const TEXT_KEYS = ['name', 'route'];

  function compute() {
    const res = B.evaluate({dayType: st.dt, growth: st.g, wmax: st.wmax});
    res.rows.forEach(r => {
      r.yUse = st.dt === 'all' ? r.site.y : r.site.yDt[st.dt];
      r.rhoPk = r.lam * M.ES / r.site.c;
    });
    return res;
  }
  function filtered(rows) {
    return rows.filter(r => (!st.hq || r.site.hq === st.hq) && (!st.route || r.site.route === st.route) &&
      (!st.band || (st.band === 'over' ? r.W >= st.wmax : r.band === st.band)) && (!st.q || r.site.name.includes(st.q)));
  }

  /* 걸러보기 선택 항목
   * 노선은 고른 본부에 속한 노선만, 대기 구간은 고른 본부·노선의 휴게소에 실제로 있는 구간만 개소 수와 함께 보여 줌.
   * 대기 구간은 설계 요일 유형, 수요 증가율, 허용 대기 기준에 따라 달라지므로 화면을 그릴 때마다 다시 만듦.
   * 본부를 바꾸어 고른 노선이 그 본부에 없으면 노선 선택을 해제함. 고른 대기 구간이 조건 변경으로 0개소가 되면 목록에 0개소로 남겨 둠 */
  const ko = (a, b) => a.localeCompare(b, 'ko');
  const n개소 = n => ' (' + nf(n) + '개소)';
  function syncFilters(res) {
    const inHq = D.sites.filter(s => !st.hq || s.hq === st.hq);
    const routes = Array.from(new Set(inHq.map(s => s.route))).sort(ko);
    if (st.route && !routes.includes(st.route)) st.route = '';
    U.options($('#o-route'), [{v: '', t: '전체 노선' + n개소(inHq.length)}]
      .concat(routes.map(r => ({v: r, t: r + n개소(inHq.filter(s => s.route === r).length)}))), st.route);
    const scope = res.rows.filter(r => (!st.hq || r.site.hq === st.hq) && (!st.route || r.site.route === st.route));
    const over = scope.filter(r => r.W >= st.wmax).length, list = [{v: '', t: '전체 구간' + n개소(scope.length)}];
    if (over || st.band === 'over') list.push({v: 'over', t: '평균 대기 ' + st.wmax + '분 이상' + n개소(over)});
    C.BANDS.forEach(b => {
      const n = scope.filter(r => r.band === b).length;
      if (n || st.band === b) list.push({v: b, t: b + n개소(n)});
    });
    U.options($('#o-band'), list, st.band);
  }

  function init() {
    const hqs = Array.from(new Set(D.sites.map(s => s.hq))).sort(ko);
    U.options($('#o-hq'), [{v: '', t: '전체 본부' + n개소(D.sites.length)}].concat(hqs.map(h => ({v: h, t: h + n개소(D.sites.filter(s => s.hq === h).length)}))), '');
    U.options($('#o-dt'), [{v: 'all', t: '관측 평균'}].concat(C.DAYTYPES.map(d => ({v: d, t: d}))), 'all');
    U.options($('#o-w'), C.WMAX_OPTIONS.map(w => ({v: w, t: w + '분'})), st.wmax);
    const g = $('#o-g');
    g.max = C.OPERATOR.growthMax;
    $('#o-gv').textContent = '0%';
    /* 수요 전망 시나리오의 가까운 연도(config.js 의 OPERATOR.fcYear) 말 이용 배수를 참고값으로 표시함. 연도별 전망에 따른 산정은 정책가 모델에서 함 */
    const y1 = C.OPERATOR.fcYear || 2027, lo = E.fcAt(D, '보수', '하한', y1 * 100 + 12, 'mult'), hi = E.fcAt(D, '긍정', '상한', y1 * 100 + 12, 'mult');
    $('#o-fc').textContent = y1 + '년 말 전망 ' + U.nf((lo - 1) * 100) + '~' + U.nf((hi - 1) * 100) + '% 증가';
    $('#o-hq').addEventListener('change', e => { st.hq = e.target.value; render(); });
    $('#o-route').addEventListener('change', e => { st.route = e.target.value; render(); });
    $('#o-band').addEventListener('change', e => { st.band = e.target.value; render(); });
    $('#o-q').addEventListener('input', e => { st.q = e.target.value.trim(); render(); });
    $('#o-dt').addEventListener('change', e => { st.dt = e.target.value; render(); });
    $('#o-w').addEventListener('change', e => { st.wmax = +e.target.value; render(); });
    g.addEventListener('input', e => { st.g = +e.target.value / 100; $('#o-gv').textContent = e.target.value + '%'; render(); });
    $('#o-csv').addEventListener('click', downloadTable);
    $('.tbl-wrap.tall', $('#p-ops')).style.maxHeight = C.OPERATOR.tableMaxHeight + 'px';
  }

  function downloadTable() {
    const rows = filtered(compute().rows);
    U.downloadCSV(U.stamp() + '_휴게소별_진단표.csv',
      ['휴게소', '노선', '방향', '본부', '충전기(기)', '평균 이용률(%)', '첨두 이용률(%)', '첨두 도착률(대/시)', '첨두 평균 대기(분)', '대기 구간', '필요 기수(기)', '증설 소요(기)', '설계 계절',
        '설계 요일 유형', '수요 증가율(%)', '허용 대기(분)'],
      rows.map(r => [r.site.name, r.site.route, r.site.dir, r.site.hq, r.site.c, (r.yUse * 100).toFixed(1), (r.rhoPk * 100).toFixed(1), r.lamH.toFixed(2),
        isFinite(r.W) ? r.W.toFixed(1) : '처리 불가', r.band, r.need, r.base, r.site.peakSeason, C.DAYTYPE_LABEL[st.dt], Math.round(st.g * 100), st.wmax]));
  }

  function render() {
    const res = compute();
    syncFilters(res);
    const col = COLS.find(c => c.k === st.sort);
    const rows = filtered(res.rows).sort((a, b) => {
      const va = col.v(a), vb = col.v(b);
      if (typeof va === 'string') return st.dir * va.localeCompare(vb, 'ko');
      return va === vb ? b.rhoPk - a.rhoPk : st.dir * (va - vb);
    });
    if (!st.sel || (rows.length && !rows.find(r => r.site.name === st.sel))) st.sel = (rows[0] || res.rows[0]).site.name;
    const over = rows.filter(r => r.W >= st.wmax).length, add = rows.reduce((x, r) => x + r.base, 0);
    $('#o-count').textContent = nf(rows.length) + '개소 중 평균 대기 ' + st.wmax + '분 이상 ' + nf(over) + '개소, 증설 소요 ' + nf(add) + '기';
    hqSummary(rows);

    $('#o-tbl').innerHTML = '<thead><tr>' + COLS.map(c => '<th class="sortable" data-k="' + c.k + '">' + c.t + (st.sort === c.k ? (st.dir < 0 ? ' ▼' : ' ▲') : '') + '</th>').join('') +
      '</tr></thead><tbody>' + rows.map(r => '<tr data-n="' + r.site.name + '"' + (r.site.name === st.sel ? ' class="sel"' : '') + '>' + COLS.map(c => {
        const v = c.v(r);
        return '<td class="' + (c.l ? 'l' : c.c ? 'c' : '') + '">' + (c.f ? c.f(v, r) : (typeof v === 'number' ? nf(v) : v)) + '</td>';
      }).join('') + '</tr>').join('') + '</tbody>';
    U.$$('#o-tbl th.sortable').forEach(th => th.addEventListener('click', () => {
      const k = th.dataset.k;
      if (st.sort === k) st.dir = -st.dir;
      else { st.sort = k; st.dir = TEXT_KEYS.includes(k) ? 1 : -1; }
      render();
    }));
    U.$$('#o-tbl tbody tr').forEach(tr => tr.addEventListener('click', () => {
      st.sel = tr.dataset.n;
      U.$$('#o-tbl tbody tr').forEach(x => x.classList.toggle('sel', x === tr));
      detail(res);
    }));
    if (st.scroll) {
      const tr = $('#o-tbl tr.sel'), box = tr && tr.closest('.tbl-wrap');
      if (box) box.scrollTop = tr.offsetTop - box.clientHeight / 2;
      st.scroll = false;
    }
    detail(res);
  }

  /* 진단표 상자 높이를 오른쪽 상세 진단의 높이에 맞춤(두 열 아래 빈 칸 방지) */
  function fitTable() {
    const w = $('#o-tbl').closest('.tbl-wrap');
    w.style.maxHeight = '';
    const h = U.fitRow($('#p-ops .g-ops'), w, 280);
    if (h) w.style.maxHeight = h + 'px';
  }

  /* 본부별 요약 : 진단표에 표시된 휴게소(걸러보기 결과)를 본부별로 합계함 */
  function hqSummary(rows) {
    const hqs = Array.from(new Set(rows.map(r => r.site.hq)));
    const sum = rs => ({n: rs.length, c: rs.reduce((x, r) => x + r.site.c, 0), over: rs.filter(r => r.W >= st.wmax).length,
      need: rs.reduce((x, r) => x + r.need, 0), base: rs.reduce((x, r) => x + r.base, 0)});
    const list = hqs.map(h => Object.assign({h}, sum(rows.filter(r => r.site.hq === h)))).sort((a, b) => b.base - a.base || b.over - a.over || a.h.localeCompare(b.h, 'ko'));
    const tot = sum(rows), mx = Math.max.apply(null, list.map(x => x.base).concat([1]));
    const gtxt = st.g ? ', 수요 증가율 ' + nf(st.g * 100) + '%' : '';
    $('#o-hqsum-cap').textContent = '진단표와 같은 조건(' + C.DAYTYPE_LABEL[st.dt] + ' 이용 형태' + gtxt + ', 허용 대기 ' + st.wmax + '분)에서 진단표에 표시된 휴게소를 본부별로 합계한 값임. ' +
      '충전기·필요 기수·증설 소요의 단위는 기임';
    const bar = v => '<td class="dbar"><div class="dv"><span class="n">' + nf(v) + '</span><span class="trk"><i style="width:' + (v / mx * 100).toFixed(1) + '%;background:' + C.COLOR.navy + '"></i></span></div></td>';
    const tr = (x, cls) => '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td class="l">' + x.h + '</td><td>' + nf(x.n) + '</td><td>' + nf(x.c) + '</td><td>' + nf(x.over) + '</td><td>' + nf(x.need) + '</td>' +
      (cls ? '<td class="dbar"><div class="dv"><span class="n">' + nf(x.base) + '</span><span class="trk"></span></div></td>' : bar(x.base)) + '</tr>';
    $('#o-hqsum').innerHTML = rows.length ? U.table(['본부', '휴게소(개소)', '현행 충전기', '평균 대기 ' + st.wmax + '분 이상(개소)', '필요 기수', '증설 소요'],
      list.map(x => tr(x)).concat(list.length > 1 ? [tr(Object.assign({h: '합계'}, tot), 'tot')] : [])) : U.table(['본부'], ['<tr><td class="l">조건에 맞는 휴게소가 없음</td></tr>']);
  }

  /* 선택 휴게소 상세 진단 */
  function detail(res) {
    const r = res.rows.find(x => x.site.name === st.sel), s = r.site;
    const mini = (l, v) => '<div class="mini"><div class="l">' + l + '</div><div class="v">' + v + '</div></div>';
    $('#o-detail').innerHTML =
      '<div class="det-h"><h3>' + s.name + '</h3>' + U.bandCell(r.band) + '</div>' +
      '<div class="det-meta">' + s.route + ' ' + s.dir + ', ' + s.hq + ', 설계 계절 ' + s.peakSeason + '(계절 배수 ' + nf(s.seasonMul, 2) + '배)</div>' +
      '<div class="dt-box">' +
      mini('현행 충전기', s.c + '<small>기, 평균 ' + nf(s.kw, 0) + 'kW</small>') +
      mini('첨두 평균 대기', isFinite(r.W) ? nf(r.W, 1) + '<small>분</small>' : '처리 불가') +
      mini('평균 이용률 / 첨두 이용률', pc(r.yUse) + '<small>/ ' + pc(r.rhoPk) + '</small>') +
      mini('허용 대기 ' + st.wmax + '분 충족 필요 기수', r.need + '<small>기 (증설 소요 ' + r.base + '기)</small>') +
      '</div>' +
      '<h4 class="sub-h mt">요일 유형별 시간대별 이용률</h4><div class="legend" id="od-lg1"></div><div id="od-c1"></div>' +
      '<h4 class="sub-h mt">수요 증가율별 첨두 평균 대기</h4><div class="cap tight">현행 ' + s.c + '기 유지 시, ' + C.DAYTYPE_LABEL[st.dt] + ' 기준</div><div id="od-c2"></div>' +
      '<h4 class="sub-h mt">수요 증가율별 필요 충전기 수</h4><div class="cap tight">허용 대기 ' + st.wmax + '분 충족 기준</div><div id="od-c3"></div>';

    const xs = Array.from({length: 48}, (_, i) => i);
    $('#od-lg1').innerHTML = U.legend(C.DAYTYPES.map(dt => ({label: dt, color: C.DAYTYPE_COLOR[dt], type: 'line'})));
    CH.line($('#od-c1'), {
      x: xs, xDomain: [0, 47], yDomain: [0, U.niceMax(Math.max.apply(null, C.DAYTYPES.map(dt => Math.max.apply(null, s.prof[dt]))) * 1.08)],
      yFmt: v => nf(v * 100) + '%', height: 190, xTicks: [0, 12, 24, 36].map(i => ({v: i, label: hm(i)})),
      series: C.DAYTYPES.map(dt => ({name: dt, color: C.DAYTYPE_COLOR[dt], y: s.prof[dt]})),
      tip: i => U.tipHTML(hm(i) + ', 관측 기간 평균', C.DAYTYPES.map(dt => [dt, pc(s.prof[dt][i]), C.DAYTYPE_COLOR[dt]]))
    });

    const gs = Array.from({length: C.OPERATOR.growthMax + 1}, (_, i) => i / 100);
    const lam = gs.map(g => E.siteLambda(D, s, {growth: g, dayType: st.dt, month: null}));
    const ws = lam.map(l => E.wq(s.c, M.ES, l, M.MG));
    const iInf = ws.findIndex(w => !isFinite(w));
    const xt = [0, 20, 40, 60, 80, 100].filter(v => v <= C.OPERATOR.growthMax).map(v => ({v, label: v + '%'}));
    const now = {x: st.g * 100, color: C.COLOR.navy, dash: '2 3'};
    CH.line($('#od-c2'), {
      x: gs.map(g => g * 100), xDomain: [0, C.OPERATOR.growthMax], yDomain: [0, 60], yTicks: [0, 10, 20, 30, 40, 50, 60], yFmt: v => v + '분', height: 170, xTicks: xt,
      bands: iInf >= 0 ? [{x0: gs[iInf] * 100, x1: C.OPERATOR.growthMax, fill: C.COLOR.infeasible, label: '처리 불가', labelColor: '#a12b2b'}] : [],
      hlines: [{y: st.wmax, label: '허용 대기 ' + st.wmax + '분', color: C.COLOR.critical}], vlines: [now],
      series: [{name: '첨두 평균 대기', color: C.COLOR.main, y: ws.map(w => (isFinite(w) ? Math.min(w, 60) : null))}],
      tip: i => U.tipHTML('수요 증가율 ' + Math.round(gs[i] * 100) + '%', [['첨두 이용률', pc(lam[i] * M.ES / s.c)], ['첨두 평균 대기', U.wFmt(ws[i])]])
    });

    const need = lam.map(l => Math.max(s.c, E.needServers(l, M.ES, M.MG, st.wmax)));
    CH.line($('#od-c3'), {
      x: gs.map(g => g * 100), xDomain: [0, C.OPERATOR.growthMax], yDomain: [0, U.niceMax(Math.max.apply(null, need) * 1.1)], height: 170, xTicks: xt,
      hlines: [{y: s.c, label: '현행 ' + s.c + '기', color: C.COLOR.ref}], vlines: [now],
      series: [{name: '필요 충전기', color: C.COLOR.main, y: need}],
      tip: i => U.tipHTML('수요 증가율 ' + Math.round(gs[i] * 100) + '%', [['필요 충전기 수', need[i] + '기'], ['증설 소요', (need[i] - s.c) + '기']])
    });
    fitTable();
  }

  /* 다른 화면(지도)에서 휴게소를 지정하여 열 때 사용하며, 지정한 휴게소가 표에 보이도록 걸러보기 조건을 해제함 */
  function select(name) {
    Object.assign(st, {hq: '', route: '', band: '', q: '', sel: name, scroll: true});
    $('#o-hq').value = '';
    $('#o-route').value = '';
    $('#o-band').value = '';
    $('#o-q').value = '';
  }

  B.pages['p-ops'] = {init, render, select};
})(window.BAAS);
