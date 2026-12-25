/* 화면. 실시간 현황(실시간판 전용)
 * 수집·예측 프로그램(collect.py)이 쓴 data/live.js 를 읽어 표시함. 집계, 대체, 달력 기준 이용률, 단기 예측은 모두 collect.py 가 계산하고
 * 이 파일은 표시만 담당함.
 * 화면 요소 : 수집 상태(#lv-status), 핵심 지표(#lv-kpi), 지도(#lv-map), 전국 추이·예측(#lv-chart), 예측표(#lv-fc),
 *             선택 휴게소의 현재 상태(#lv-site-card : 충전기별 현재 상태, 최근 추이. 고르지 않았을 때는 전체 상태 구성과 확인이 필요한 휴게소 목록),
 *             휴게소별 표(#lv-tbl).
 *             지도의 점이나 표의 행을 누르면 다른 화면으로 넘어가지 않고 선택 휴게소만 바뀜
 */
(function (B) {
  'use strict';
  const C = B.C, L = C.LIVE, U = B.U, D = B.D, CH = B.CH;
  const $ = U.$, nf = U.nf, pc = U.pc;
  const st = {hq: '', q: '', sort: 'u', desc: true, site: ''};   // 표 거르기·정렬, 선택한 휴게소
  let lastSeen = null, cur = null;

  /* 1. 시각 도구 : 'YYYY-MM-DD HH:MM' 문자열을 한국 시각 그대로 다룸 */
  const toDate = s => new Date(s.replace(' ', 'T') + ':00');
  const fmtT = d => d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '. ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const hmOf = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const pp = v => (v == null ? '' : nf(v * 100, 1) + '%p');
  const bandOf = u => (u == null ? null : L.bands.find(b => u >= b.from));

  /* 2. 수집 자료 다시 읽기 : 파일을 직접 여는 환경에서도 되도록 script 요소를 새로 넣음 */
  function reload() {
    const s = document.createElement('script');
    s.src = 'data/live.js?t=' + Date.now();
    s.onload = () => { s.remove(); const v = window.BAAS_LIVE; if (v && v.collected !== lastSeen && $('#p-live').classList.contains('on')) render(); };
    s.onerror = () => s.remove();
    document.body.appendChild(s);
  }

  function init() {
    const hqs = Array.from(new Set(D.sites.map(s => s.hq))).sort((a, b) => a.localeCompare(b, 'ko'));
    U.options($('#lv-hq'), [{v: '', t: '전체'}].concat(hqs.map(h => ({v: h, t: h}))), '');
    $('#lv-hq').addEventListener('change', e => { st.hq = e.target.value; table(); });
    $('#lv-q').addEventListener('input', e => { st.q = e.target.value.trim(); table(); });
    $('#lv-site-sum').addEventListener('click', ev => {
      const c = ev.target.closest('.chip[data-n]');
      if (c) selectSite(c.dataset.n);
    });
    $('#lv-tbl').addEventListener('click', ev => {
      const th = ev.target.closest('th[data-k]');
      if (th) { st.desc = st.sort === th.dataset.k ? !st.desc : true; st.sort = th.dataset.k; table(); return; }
      const tr = ev.target.closest('tr[data-n]');
      if (tr) selectSite(tr.dataset.n);
    });
    $('#lv-csv').addEventListener('click', csv);
    setInterval(reload, L.reloadMin * 60000);
    reload();   // 새로 고침 직후 웹브라우저나 웹 서버에 남아 있던 이전 자료 대신 최신 자료를 바로 다시 읽음
  }

  /* 3. 화면 자료 정리 */
  function compute() {
    const V = window.BAAS_LIVE;
    if (!V || !V.sites) return null;
    const rows = D.sites.map(s => {
      const a = V.sites[s.name];
      const r = a ? {site: s, n: a[0], chg: a[1], free: a[2], etc: a[3], cal: a[4], p60: a[5], est: !!a[6]} : {site: s, n: 0, chg: 0, free: null, etc: null, cal: null, p60: null, est: false};
      r.u = r.n ? r.chg / r.n : null;
      return r;
    });
    /* 전국 합계 : 정상 회차에는 이번 회차에 응답한 충전기만 합계함. 응답이 없어 추정값을 넣은 휴게소는 빼고 그 수를 따로 둠 */
    const fail = V.status !== 'ok', base = fail ? rows : rows.filter(r => !r.est);
    const sum = k => base.reduce((x, r) => x + (r[k] || 0), 0);
    const now = V.hist[V.hist.length - 1];
    return {V, t0: toDate(V.slot), rows, fail, nat: {n: sum('n'), chg: sum('chg'), free: sum('free'), etc: sum('etc'), u: now.u, cal: now.cal,
      est: fail ? 0 : rows.length - base.length}};
  }

  function render() {
    cur = compute();
    $('#lv-body').style.display = cur ? '' : 'none';
    if (!cur) {
      $('#lv-status').innerHTML = '<b>수집 자료가 없음.</b> 실시간판 폴더의 「실시간판 열기.bat」을 실행하면 수집이 시작되고 이 화면에 표시됨. 실행 방법은 README.md 의 실시간판 항목에 있음.';
      return;
    }
    const V = cur.V, nat = cur.nat, fail = cur.fail;
    lastSeen = V.collected;
    const age = (Date.now() - toDate(V.collected).getTime()) / 60000;
    let msg = '수집 회차 <b>' + fmtT(cur.t0) + '</b>';
    if (!fail) msg += ' · 분석 대상 충전기 ' + nf(V.expected) + '기 가운데 <b>' + nf(V.matched) + '기</b> 응답';
    const so = V.source || {};
    const srcTxt = so.type === 'json' ? '수집 파일 ' + nf(so.files) + '개, ' + so.run.slice(11) + ' 시작 회차' : (so.type === 'api' ? 'API 호출 ' + nf(V.calls) + '회' : '');
    msg += ' · 최근 24시간 관측 ' + nf(V.day.obs) + '회차, 대체 ' + nf(V.day.fill) + '회차 · 자료 한국환경공단 전기자동차 충전소 정보' + (srcTxt ? '(' + srcTxt + ')' : '');
    if (fail) msg += '<br><b>이 회차는 수집 오류로 대체값을 표시함.</b> ' + (V.lastOk ? '마지막 관측(' + fmtT(toDate(V.lastOk)) + ')과 달력 기준 이용률로 추정한 값이며' : '달력 기준 이용률로 추정한 값이며') +
      ', 다음 수집이 정상적으로 끝나면 관측 사이의 보간값으로 바뀜. 오류 내용: ' + (V.error || '확인되지 않음');
    if (V.example) msg += '<br><b>예시 자료임.</b> 수집을 시작하기 전 화면 확인을 위해 기존 수집 자료의 한 회차를 넣어 둔 것이며 현재 상태가 아님. 수집을 시작하면 실제 수집 자료로 바뀜.';
    else if (age > L.staleMin) msg += '<br><b>수집 지연.</b> 마지막 처리 후 ' + nf(age / 60, 1) + '시간이 지남. 수집 프로그램 실행 여부와 collect.log 를 확인해야 함.';
    $('#lv-status').innerHTML = msg;

    const full = cur.rows.filter(r => r.n > 0 && r.free === 0).length, tag = fail ? '(추정)' : '';
    $('#lv-kpi').innerHTML =
      U.kpi('충전 중' + tag, nf(nat.chg), '기', (fail ? '분석 대상 ' : '응답 충전기 ') + nf(nat.n) + '기 기준' + (nat.est ? ', 응답이 없어 추정한 ' + nf(nat.est) + '개소 제외' : '')) +
      U.kpi('충전 대기(이용 가능)', fail ? '' : nf(nat.free), fail ? '' : '기', fail ? '수집 오류 회차에는 산정하지 않음' : '응답 충전기의 ' + pc(nat.n ? nat.free / nat.n : null)) +
      U.kpi('그 밖의 상태', fail ? '' : nf(nat.etc), fail ? '' : '기', fail ? '수집 오류 회차에는 산정하지 않음' : '통신 이상, 운영 중지, 점검 중, 상태 미확인') +
      U.kpi('전국 이용률' + tag, nf(nat.u * 100, 1), '%', '같은 요일 유형·시각의 달력 기준 ' + pc(nat.cal), true) +
      U.kpi('이용 가능 충전기 0기', fail ? '' : nf(full), fail ? '' : '개소', fail ? '수집 오류 회차에는 산정하지 않음' : '충전 대기 상태의 충전기가 없는 휴게소', true);

    /* 지도 */
    const cnt = L.bands.map(b => cur.rows.filter(r => bandOf(r.u) === b).length), nod = cur.rows.filter(r => r.u == null).length;
    $('#lv-map-lg').innerHTML = U.legend(L.bands.map((b, i) => ({label: b.label + ' ' + cnt[i] + '개소', color: b.color, type: 'ev'}))
      .concat(nod ? [{label: '자료 없음 ' + nod + '개소', color: L.noDataColor, type: 'ev'}] : []));
    drawMap();

    chart();

    /* 예측표 : 모형 검증 오차와 최근 실제 오차 */
    const ev = {};
    V.eval.rows.forEach(e => { ev[e.min] = e; });
    const hz = {};
    V.model.horizon.forEach(h => { hz[h.min] = h; });
    $('#lv-fc-cap').textContent = '검증 오차는 계수 추정 시 검증 구간(' + V.model.test + ')의 평균 절대 오차, 최근 오차는 최근 ' + V.eval.days + '일 동안 이 프로그램이 기록한 예측과 이후 관측의 평균 절대 오차임(%p는 퍼센트포인트)';
    $('#lv-fc').innerHTML = U.table(['시각', '달력 기준', '예측 이용률', '검증 오차', '최근 오차(비교 횟수)'],
      V.fc.map(f => { const e = ev[f.min]; return '<tr><td class="c">' + hmOf(toDate(f.t)) + ' (' + f.min + '분 뒤)</td><td>' + pc(f.cal) + '</td><td><b>' + pc(f.pred) + '</b></td><td>' + pp(hz[f.min].maeNat) +
        '</td><td>' + (e ? pp(e.mae) + ' (' + nf(e.n) + '회)' : '기록 누적 중') + '</td></tr>'; }));
    table();
    siteDetail();
    /* 지도 높이를 오른쪽 열(전국 추이, 단기 예측표)에 맞춰 두 열 아래 빈 칸을 없앰 */
    const mh = U.fitRow($('#p-live .g-map'), $('#lv-map'), L.mapMinHeight || 420);
    if (mh && mh !== st.mapH) { st.mapH = mh; drawMap(); }

    const a = V.model.horizon[0], z = V.model.horizon[V.model.horizon.length - 1], h60 = V.model.horizon.find(h => h.min === 60) || a, P = V.profile;
    $('#lv-note').innerHTML = '달력 기준 이용률은 누적 자료의 최근 ' + P.weeks + '주 관측(' + nf(P.slots) + '회차, ' + (P.from ? fmtT(toDate(P.from)) + '부터 ' + fmtT(toDate(P.to)) + '까지' : '') +
      ')을 요일 유형과 30분 시각별로 평균한 값이며 수집할 때마다 다시 계산함. 단기 예측은 달력 기준에 현재 전국 관측과 달력 기준의 차이를 반영한 값임. ' +
      '검증 구간(' + V.model.test + ')의 전국 이용률 평균 절대 오차는 달력 기준만 쓸 때 ' + pp(a.maeNatCal) + ', 보정 후 ' + a.min + '분 뒤 ' + pp(a.maeNat) + ', ' + z.min + '분 뒤 ' + pp(z.maeNat) +
      '였음. 휴게소 단위는 충전기 수가 적어 회차별 변동이 크며, 같은 검증에서 ' + h60.min + '분 뒤 평균 절대 오차가 달력 기준 ' + pp(h60.maeSiteCal) + ', 보정 후 ' + pp(h60.maeSite) +
      '로 개선 폭이 작았으므로 휴게소별 예측값은 참고 수준으로 해석해야 함. 수집 오류나 누락 회차는 앞뒤 관측이 가까우면 선형 보간으로, 그렇지 않으면 직전 관측과 달력 기준으로 추정하여 채우며, 대체값은 달력 기준 계산과 오차 계산에 쓰지 않음.';
  }

  /* 지도 : 선택한 휴게소를 크게 표시함. 점을 누르면 다른 화면으로 넘어가지 않고 선택 휴게소만 바뀜 */
  function drawMap() {
    if (!cur) return;
    CH.map($('#lv-map'), cur.rows, {
      maxH: st.mapH || L.mapMaxHeight, selected: st.site,
      color: r => (r.u == null ? L.noDataColor : bandOf(r.u).color),
      order: r => (r.u == null ? -1 : r.u),
      tip: r => U.tipHTML(r.site.name, [['노선·방향', r.site.route + ' ' + r.site.dir], ['구분', r.est ? '대체값(추정)' : '관측'], ['충전기', nf(r.n) + '기'], ['충전 중', nf(r.chg, r.est ? 1 : 0) + '기'],
        ['충전 대기', r.free == null ? '' : nf(r.free) + '기'], ['이용률', r.u == null ? '자료 없음' : pc(r.u)], ['달력 기준', pc(r.cal)]].filter(x => x[1] !== '')),
      onClick: s => selectSite(s.name)
    });
  }

  /* 4. 전국 이용률 추이와 예측 */
  function chart() {
    const V = cur.V, H = V.hist, back = H.length - 1, fwd = V.fc.length, step = V.fc[0].min;
    const xs = [], obs = [], fill = [], cal = [], pred = [], when = [];
    H.forEach((h, i) => { xs.push(i - back); when.push(toDate(h.t)); cal.push(h.cal); obs.push(h.src === 'obs' ? h.u : null); fill.push(h.src === 'fill' ? h.u : null); pred.push(i === back ? h.u : null); });
    V.fc.forEach((f, i) => { xs.push(i + 1); when.push(toDate(f.t)); cal.push(f.cal); obs.push(null); fill.push(null); pred.push(f.pred); });
    /* 대체 회차가 관측선과 이어져 보이도록 대체 구간 양 끝의 관측값을 대체 계열에도 넣음 */
    const fillLine = fill.slice();
    H.forEach((h, i) => { if (h.src === 'obs' && ((H[i - 1] && H[i - 1].src === 'fill') || (H[i + 1] && H[i + 1].src === 'fill'))) fillLine[i] = h.u; });
    const ymax = U.niceMax(Math.max.apply(null, cal.concat(obs, fill, pred).filter(v => v != null)) * 1.1);
    const ticks = [];
    for (let i = -back; i <= fwd; i += 4) ticks.push({v: i, label: hmOf(when[i + back])});
    const col = C.COLOR, any = fill.some(v => v != null);
    $('#lv-chart-lg').innerHTML = U.legend([{label: '관측', color: col.navy, type: 'line'}].concat(any ? [{label: '대체(보간·추정)', color: L.fillColor, type: 'line'}] : [],
      [{label: '단기 예측', color: col.second, type: 'line'}, {label: '달력 기준', color: col.ref, type: 'line'}]));
    CH.line($('#lv-chart'), {
      x: xs, xDomain: [-back, fwd], yDomain: [0, ymax], yFmt: v => nf(v * 100) + '%', height: 250, xTicks: ticks,
      bands: [{x0: 0, x1: fwd, fill: col.evidence, label: '예측 구간'}],
      vlines: [{x: 0, label: '수집 ' + hmOf(cur.t0), color: col.navy}],
      series: [{name: '달력 기준', color: col.ref, y: cal, width: 1.4}, {name: '대체', color: L.fillColor, y: fillLine, width: 2.2}, {name: '관측', color: col.navy, y: obs, width: 2.2},
        {name: '단기 예측', color: col.second, y: pred, width: 2.2, markers: true}],
      tip: i => U.tipHTML(fmtT(when[i]), [['관측', obs[i] == null ? '' : pc(obs[i]), col.navy], ['대체', fill[i] == null ? '' : pc(fill[i]), L.fillColor],
        ['단기 예측', pred[i] == null || xs[i] === 0 ? '' : pc(pred[i]), col.second], ['달력 기준', pc(cal[i]), col.ref]].filter(r => r[1] !== ''))
    });
  }

  /* 6. 선택 휴게소의 현재 상태 : 지도나 표에서 고른 휴게소의 충전기별 현재 상태, 최근 12시간 추이와 3시간 이내 예측 */
  function selectSite(name) {
    st.site = name;
    drawMap();
    siteDetail();
    $('#lv-site-card').scrollIntoView({behavior: 'smooth', block: 'nearest'});
  }
  function siteDetail() {
    if (!cur) return;
    const r = st.site ? cur.rows.find(x => x.site.name === st.site) : null;
    $('#lv-site-body').style.display = r ? '' : 'none';
    $('#lv-site-sum').style.display = r ? 'none' : '';
    if (!r) {
      summary();
      return;
    }
    const s = r.site, V = cur.V, band = bandOf(r.u), h60 = V.model.horizon.find(h => h.min === 60) || V.model.horizon[0];
    $('#lv-site-name').textContent = s.name + ' · ' + s.route + ' ' + s.dir + ' · ' + s.hq + ' · 분석 대상 급속충전기 ' + s.c + '기';
    $('#lv-site-cap').textContent = '수집 회차 ' + fmtT(cur.t0) + ' 기준' + (r.est ? '. 이번 회차에 이 휴게소의 응답이 없어 직전 관측과 달력 기준으로 추정한 값을 표시함' : '');
    $('#lv-site-kpi').innerHTML =
      U.kpi('충전 중' + (r.est ? '(추정)' : ''), nf(r.chg, r.est ? 1 : 0), '기', '응답 충전기 ' + nf(r.n) + '기 기준') +
      U.kpi('충전 대기(이용 가능)', r.free == null ? '' : nf(r.free), r.free == null ? '' : '기', r.free == null ? '추정 회차에는 산정하지 않음' : (r.free === 0 ? '바로 이용할 수 있는 충전기 없음' : '바로 이용할 수 있는 충전기')) +
      U.kpi('그 밖의 상태', r.etc == null ? '' : nf(r.etc), r.etc == null ? '' : '기', '통신 이상, 운영 중지, 점검 중, 상태 미확인') +
      U.kpi('현재 이용률', r.u == null ? '자료 없음' : nf(r.u * 100, 1), r.u == null ? '' : '%', '달력 기준 ' + pc(r.cal) + (band ? ' · ' + band.label + ' 구간' : ''), true) +
      U.kpi('1시간 뒤 예측 이용률', r.p60 == null ? '' : nf(r.p60 * 100, 1), r.p60 == null ? '' : '%', '참고값(휴게소 단위 예측 오차가 큼)', true);
    chargers(r);
    $('#lv-site-note').textContent = '휴게소 이용률은 응답 충전기 가운데 충전 중인 충전기의 비율이며, 충전기 수가 적어 한두 기의 상태 변화에도 값이 크게 바뀜. 검증 구간(' +
      V.model.test + ')에서 휴게소 단위 ' + h60.min + '분 뒤 예측의 평균 절대 오차는 달력 기준만 쓸 때 ' + pp(h60.maeSiteCal) + ', 보정 후 ' + pp(h60.maeSite) + '였으므로 예측값은 참고 수준으로 해석함';
    const H = V.siteHist && V.siteHist[s.name];
    if (!H) {
      $('#lv-site-lg').innerHTML = '';
      $('#lv-site-chart').innerHTML = '<div class="hint">휴게소별 추이는 수집 프로그램을 새 판으로 다시 시작한 뒤의 수집 자료부터 표시됨</div>';
      return;
    }
    const f1 = v => (v == null ? null : v / 1000), back = H.u.length - 1, fwd = H.fc.length;
    const xs = [], obs = [], fill = [], cal = [], pred = [], when = [];
    H.u.forEach((v, i) => {
      const h = V.hist[i] || {};
      xs.push(i - back); when.push(toDate(h.t || V.slot)); cal.push(f1(H.cal[i]));
      obs.push(h.src === 'obs' ? f1(v) : null); fill.push(h.src === 'fill' ? f1(v) : null); pred.push(i === back ? f1(v) : null);
    });
    H.fc.forEach((v, i) => { xs.push(i + 1); when.push(toDate(V.fc[i].t)); cal.push(f1(H.fcal[i])); obs.push(null); fill.push(null); pred.push(f1(v)); });
    const ymax = U.niceMax(Math.max.apply(null, cal.concat(obs, fill, pred, [0.1]).filter(v => v != null)) * 1.1);
    const ticks = [];
    for (let i = -back; i <= fwd; i += 4) ticks.push({v: i, label: hmOf(when[i + back])});
    const col = C.COLOR, any = fill.some(v => v != null);
    $('#lv-site-lg').innerHTML = U.legend([{label: '관측', color: col.navy, type: 'line'}].concat(any ? [{label: '대체(보간·추정)', color: L.fillColor, type: 'line'}] : [],
      [{label: '단기 예측', color: col.second, type: 'line'}, {label: '달력 기준', color: col.ref, type: 'line'}]));
    CH.line($('#lv-site-chart'), {
      x: xs, xDomain: [-back, fwd], yDomain: [0, ymax], yFmt: v => nf(v * 100) + '%', height: 240, xTicks: ticks, yTitle: '충전기 이용률',
      bands: [{x0: 0, x1: fwd, fill: col.evidence, label: '예측 구간'}],
      vlines: [{x: 0, label: '수집 ' + hmOf(cur.t0), color: col.navy}],
      series: [{name: '달력 기준', color: col.ref, y: cal, width: 1.4}, {name: '대체', color: L.fillColor, y: fill, width: 2.2, markers: true},
        {name: '관측', color: col.navy, y: obs, width: 2.2, markers: true}, {name: '단기 예측', color: col.second, y: pred, width: 2.2, markers: true}],
      tip: i => U.tipHTML(s.name + ' · ' + fmtT(when[i]), [['관측', obs[i] == null ? '' : pc(obs[i]), col.navy], ['대체', fill[i] == null ? '' : pc(fill[i]), L.fillColor],
        ['단기 예측', pred[i] == null || xs[i] === 0 ? '' : pc(pred[i]), col.second], ['달력 기준', pc(cal[i]), col.ref]].filter(x => x[1] !== ''))
    });
  }

  /* 6-0. 휴게소를 고르지 않았을 때 : 전체 충전기 상태 구성과 바로 확인이 필요한 휴게소 목록 */
  function summary() {
    const V = cur.V, nat = cur.nat, lim = L.chipMax || 24;
    $('#lv-site-name').textContent = U.nf(B.N_SITE) + '개 휴게소 전체 · 수집 회차 ' + fmtT(cur.t0) + ' 기준';
    $('#lv-site-cap').textContent = '지도의 점, 아래 목록의 휴게소명, 휴게소별 표의 행 가운데 하나를 누르면 해당 휴게소의 충전기별 현재 상태, 최근 12시간 이용률 추이, 3시간 이내 예측이 표시됨';
    if (cur.fail) {
      ['#lv-sum-lg', '#lv-sum-bar', '#lv-sum-full', '#lv-sum-etc'].forEach(q => { $(q).innerHTML = ''; });
      $('#lv-sum-note').textContent = '이번 회차는 수집 오류로 충전기 상태를 산정하지 않음. 다음 수집이 정상적으로 끝나면 표시됨';
      return;
    }
    let parts, none = 0;
    if (V.chargers) {
      const cnt = CST.map(() => 0);
      Object.keys(V.chargers).forEach(k => V.chargers[k].forEach(c => { if (!c[4]) none++; else cnt[CST.indexOf(groupOf(c[4]))]++; }));
      const tot = cnt.reduce((a, b) => a + b, 0);
      parts = CST.map((g, i) => ({label: g.label, color: g.color, n: cnt[i], v: tot ? cnt[i] / tot : 0}));
    } else {
      parts = [{label: '충전 중', color: CST[0].color, n: nat.chg}, {label: '충전 대기', color: CST[1].color, n: nat.free},
        {label: '그 밖의 상태', color: CST[3].color, n: nat.etc}].map(p => Object.assign(p, {v: nat.n ? p.n / nat.n : 0}));
    }
    $('#lv-sum-lg').innerHTML = U.legend(parts.map(p => ({label: p.label + ' ' + nf(p.n) + '기(' + pc(p.v) + ')', color: p.color})));
    $('#lv-sum-bar').innerHTML = '<div class="stk-lg">' + U.stackBar(parts) + '</div>';
    const rows = cur.rows.filter(r => !r.est && r.n > 0);
    const chips = (list, sub) => (list.length ? '<div class="chips">' + list.slice(0, lim).map(r => '<button class="chip" data-n="' + r.site.name + '">' + r.site.name +
      '<small>' + sub(r) + '</small></button>').join('') + '</div>' + (list.length > lim ? '<div class="chip-none">외 ' + nf(list.length - lim) + '개소는 휴게소별 표에서 확인함</div>' : '')
      : '<div class="chip-none">해당 휴게소 없음</div>');
    const full = rows.filter(r => r.free === 0).sort((a, b) => b.n - a.n || a.site.name.localeCompare(b.site.name, 'ko'));
    $('#lv-sum-full').innerHTML = chips(full, r => (r.chg === r.n ? nf(r.n) + '기 모두 충전 중' : '충전 중 ' + nf(r.chg) + '기, 그 밖 ' + nf(r.etc) + '기'));
    const etc = rows.filter(r => r.etc > 0).sort((a, b) => b.etc - a.etc || b.etc / b.n - a.etc / a.n);
    $('#lv-sum-etc').innerHTML = chips(etc, r => nf(r.etc) + '/' + nf(r.n) + '기');
    $('#lv-sum-note').textContent = (V.chargers ? '상태 구성은 이번 회차에 응답한 분석 대상 충전기 기준' + (none ? '이며 응답하지 않은 ' + nf(none) + '기는 제외함' : '임') + '. '
      : '상태 구성은 응답 충전기 기준이며, 수집 프로그램을 새 판으로 다시 시작하면 그 밖의 상태가 점검·운영 중지와 통신 이상·상태 미확인으로 나뉘어 표시됨. ') +
      '휴게소 목록은 이번 회차에 응답한 휴게소 기준이며, 통신 이상과 상태 미확인에는 자료 전송 문제로 실제 상태를 알 수 없는 경우가 포함됨';
  }

  /* 6-1. 충전기별 현재 상태 : 수집 회차의 충전기마다 상태, 상태 변경 시각, 최근 충전 시각(data/live.js 의 chargers) */
  const CST = C.CHG_STATE;
  const groupOf = c => CST.find(g => g.codes.indexOf(c) >= 0) || CST[CST.length - 1];
  const typeName = c => (c ? C.CHGER_TYPE[c] || '기타(코드 ' + c + ')' : '');
  function chargers(r) {
    const V = cur.V, list = V.chargers && V.chargers[r.site.name];
    const day = V.slot.slice(0, 10).replace(/-/g, '');
    const ts = v => (!v || v.length < 12 ? '' : (v.slice(0, 8) === day ? '' : +v.slice(4, 6) + '. ' + +v.slice(6, 8) + '. ') + v.slice(8, 10) + ':' + v.slice(10, 12));
    if (!list) {
      $('#lv-chg-lg').innerHTML = '';
      $('#lv-chg').innerHTML = '';
      $('#lv-chg-note').textContent = cur.fail ? '이번 회차는 수집 오류로 충전기별 상태가 없음. 다음 수집이 정상적으로 끝나면 표시됨'
        : '충전기별 상태는 수집 프로그램을 새 판으로 다시 시작한 뒤의 수집 회차부터 표시됨';
      return;
    }
    const cnt = CST.map(() => 0);
    let none = 0;
    const cards = list.map(c => {
      const id = c[0] + '-' + c[1];
      if (!c[4]) {
        none++;
        return '<div class="chg"><div class="chg-h"><span class="chg-id">' + id + '</span><span class="chg-st" style="color:#7a7f87">응답 없음</span></div>' +
          '<div class="chg-m">' + [typeName(c[2]), c[3] ? nf(+c[3]) + 'kW' : ''].filter(Boolean).join(' · ') + '</div><div class="chg-t">이번 회차 응답에 포함되지 않음</div></div>';
      }
      const g = groupOf(c[4]);
      cnt[CST.indexOf(g)]++;
      const t = [];
      if (c[5]) t.push('상태 변경 ' + ts(c[5]));
      /* 충전 중이면 이번 충전의 시작 시각(현재 충전 시작, 없으면 마지막 종료보다 늦은 최근 충전 시작), 아니면 마지막 충전의 시작·종료 시각 */
      const s0 = c[6], e0 = c[7], open = s0 && (!e0 || s0 > e0);
      if (c[4] === '3') {
        const on = c[8] || (open ? s0 : '');
        if (on) t.push('충전 시작 ' + ts(on));
      } else if (s0 && !open) {
        t.push('최근 충전 ' + ts(s0) + '~' + ts(e0));
      } else if (s0) {
        t.push('최근 충전 시작 ' + ts(s0));
      }
      return '<div class="chg" style="border-left-color:' + g.color + '"><div class="chg-h"><span class="chg-id">' + id + '</span><span class="chg-st" style="color:' + g.ink + '">' +
        (C.CHG_STAT_NAME[c[4]] || '상태 미확인') + '</span></div><div class="chg-m">' + [typeName(c[2]), c[3] ? nf(+c[3]) + 'kW' : ''].filter(Boolean).join(' · ') +
        '</div><div class="chg-t">' + t.join('<br>') + '</div></div>';
    });
    $('#lv-chg-lg').innerHTML = U.legend(CST.map((g, i) => ({label: g.label + ' ' + cnt[i] + '기', color: g.color}))
      .concat(none ? [{label: '응답 없음 ' + none + '기', color: '#d5dae0'}] : []));
    $('#lv-chg').innerHTML = cards.join('');
    $('#lv-chg-note').textContent = '수집 회차 ' + fmtT(cur.t0) + '의 한국환경공단 전기자동차 충전소 정보 기준. 상태 변경은 충전기 상태가 마지막으로 바뀐 시각, ' +
      '충전 시작은 진행 중인 충전의 시작 시각, 최근 충전은 마지막 충전의 시작·종료 시각이며 날짜가 없는 시각은 수집일과 같은 날임. 운영기관이 상태를 늦게 갱신하면 실제 상태와 다를 수 있음';
  }

  /* 5. 휴게소별 표 */
  const COLS = [['name', '휴게소'], ['route', '노선·방향'], ['n', '충전기'], ['chg', '충전 중'], ['free', '충전 대기'], ['etc', '그 밖의 상태'], ['u', '현재 이용률'], ['cal', '달력 기준'], ['p60', '1시간 뒤 예측']];
  function listed() {
    const val = {name: r => r.site.name, route: r => r.site.route + r.site.dir};
    const f = val[st.sort] || (r => (r[st.sort] == null ? -1 : r[st.sort]));
    return cur.rows.filter(r => (!st.hq || r.site.hq === st.hq) && (!st.q || r.site.name.includes(st.q)))
      .sort((a, b) => { const x = f(a), y = f(b); return (typeof x === 'string' ? x.localeCompare(y, 'ko') : x - y) * (st.desc ? -1 : 1); });
  }
  function table() {
    if (!cur) return;
    const rows = listed();
    $('#lv-count').textContent = nf(rows.length) + '개소';
    const cell = r => (r.u == null ? '<span class="band-cell"><i style="background:' + L.noDataColor + '"></i>자료 없음</span>'
      : '<span class="band-cell"><i style="background:' + bandOf(r.u).color + '"></i>' + pc(r.u) + (r.est ? ' (대체)' : '') + '</span>');
    $('#lv-tbl').innerHTML = '<thead><tr>' + COLS.map(c => '<th data-k="' + c[0] + '" style="cursor:pointer">' + c[1] + (st.sort === c[0] ? (st.desc ? ' ▼' : ' ▲') : '') + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(r => '<tr data-n="' + r.site.name + '" style="cursor:pointer"><td class="l">' + r.site.name + '</td><td class="l">' + r.site.route + ' ' + r.site.dir + '</td><td>' + nf(r.n) + '</td><td>' + nf(r.chg, r.est ? 1 : 0) +
        '</td><td>' + (r.free == null ? '' : nf(r.free)) + '</td><td>' + (r.etc == null ? '' : nf(r.etc)) + '</td><td class="l">' + cell(r) + '</td><td>' + pc(r.cal) + '</td><td>' + pc(r.p60) + '</td></tr>').join('') + '</tbody>';
  }
  function csv() {
    if (!cur) return;
    const f4 = v => (v == null ? '' : v.toFixed(4));
    U.downloadCSV(U.stamp() + ' 실시간 현황_' + cur.V.slot.replace(/[-: ]/g, '') + '.csv',
      ['휴게소', '본부', '노선', '방향', '구분', '충전기(기)', '충전 중(기)', '충전 대기(기)', '그 밖의 상태(기)', '현재 이용률', '달력 기준 이용률', '1시간 뒤 예측 이용률', '수집 회차'],
      listed().map(r => [r.site.name, r.site.hq, r.site.route, r.site.dir, r.est ? '대체' : '관측', r.n, r.chg, r.free, r.etc, f4(r.u), f4(r.cal), f4(r.p60), cur.V.slot]));
  }

  /* 다른 화면(이용자 모델)에서 휴게소를 넘겨받아 실시간 현황 탭을 열고 그 휴게소를 선택함 */
  B.liveSelect = function (name) {
    B.show('p-live');
    selectSite(name);
  };

  B.pages['p-live'] = {init, render};
})(window.BAAS);
