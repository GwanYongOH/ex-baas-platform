/* 화면 1. 현황 진단
 * 관측 기간 이용 실적과 현행 설비 기준 첨두 대기 수준을 요약함.
 * 화면 요소 : 핵심 지표(#ov-kpi), 지도(#ov-map), 전국 시간대별 이용률(#ov-prof), 요일 유형별 실적표(#ov-dtbl),
 *             요일별 세부 현황(#ov-wd, #ov-wtbl, #ov-wprof), 날짜별 충전 건수(#ov-daily), 진단 문장(#ov-msg)
 * 요일별 값은 관측 실적이며, 예측(이용자 모델)에는 요일 유형 두 가지의 이용 형태를 적용함
 */
(function (B) {
  'use strict';
  const C = B.C, U = B.U, D = B.D, M = B.M, CH = B.CH;
  const $ = U.$, nf = U.nf;
  const st = {dt: 'all', wd: C.OVERVIEW.weekday};   // 지도에 적용할 요일 유형, 요일별 세부 현황에서 선택한 요일
  const WK = D.weekday;                              // 요일별 관측 실적(자료가 이전 판이면 없음)
  const WDAY = ['일', '월', '화', '수', '목', '금', '토'];
  const xs48 = Array.from({length: 48}, (_, i) => i);
  const hmTicks = [0, 6, 12, 18, 24, 30, 36, 42].map(i => ({v: i, label: U.hm(i)}));

  function init() {
    U.segBind('ov-dt', v => { st.dt = v; render(); });
    if (!WK) {   // 이전 판 자료에는 요일별 실적이 없으므로 해당 상자를 숨김
      ['#ov-wtbl', '#ov-daily'].forEach(q => { $(q).closest('.card').style.display = 'none'; });
      return;
    }
    $('#ov-wd').innerHTML = WK.rows.map(r => '<button data-v="' + r.요일 + '"' + (r.요일 === st.wd ? ' class="on"' : '') + '>' + r.요일 + '</button>').join('');
    U.segBind('ov-wd', v => { st.wd = v; renderWeekday(); });
  }

  function render() {
    const base = B.evaluate({}), a = base.agg, ds = D.daySummary;
    const days = ds.reduce((x, r) => x + r.일수, 0);
    const avg = ds.reduce((x, r) => x + r.일평균세션 * r.일수, 0) / days;
    const wk = ds.find(r => r.요일유형 === '평일'), we = ds.find(r => r.요일유형 === '주말·공휴일');

    $('#ov-kpi').innerHTML =
      U.kpi('분석 대상 휴게소', nf(B.N_SITE), '개소', '급속충전기 설치 휴게소') +
      U.kpi('급속충전기', nf(B.N_CH), '기', '휴게소당 평균 ' + nf(B.N_CH / B.N_SITE, 1) + '기') +
      U.kpi('일평균 충전 건수', nf(avg), '건', '평일 ' + nf(wk.일평균세션) + '건, 주말·공휴일 ' + nf(we.일평균세션) + '건') +
      U.kpi('첨두 평균 대기 10분 이상', nf(a.waitOver), '개소', '현행 설비, 겨울 첨두 기준', true) +
      U.kpi('평균 대기 30분 이상 또는 처리 불가', nf(a.problem), '개소', '처리 불가 ' + nf(a.infeasible) + '개소 포함', true);

    /* 지도 */
    const res = st.dt === 'all' ? base : B.evaluate({dayType: st.dt});
    const cnt = {};
    C.BANDS.forEach(b => { cnt[b] = 0; });
    res.rows.forEach(r => { cnt[r.band]++; });
    $('#ov-map-cap').textContent = '현행 충전기 수 기준, 겨울 첨두(전국 계절지수)의 첨두 시간대 평균 대기(' + C.DAYTYPE_LABEL[st.dt] + ' 이용 형태)';
    $('#ov-map-lg').innerHTML = U.legend(C.BANDS.map(b => ({label: b + ' ' + cnt[b] + '개소', color: C.BAND_COLOR[b], type: 'dot'})));
    CH.map($('#ov-map'), res.rows, {maxH: C.OVERVIEW.mapMaxHeight, tip: B.siteTip, onClick: s => B.goSite(s.name)});

    /* 전국 시간대별 이용률 */
    const xs = xs48;
    $('#ov-prof-lg').innerHTML = U.legend(C.DAYTYPES.map(dt => ({label: dt, color: C.DAYTYPE_COLOR[dt], type: 'line'})));
    const ymax = U.niceMax(Math.max.apply(null, C.DAYTYPES.map(dt => Math.max.apply(null, M.profDt[dt]))) * 1.08);
    CH.line($('#ov-prof'), {
      x: xs, xDomain: [0, 47], yDomain: [0, ymax], yFmt: v => nf(v * 100) + '%', height: 240,
      xTicks: hmTicks,
      series: C.DAYTYPES.map(dt => ({name: dt, color: C.DAYTYPE_COLOR[dt], y: M.profDt[dt]})),
      tip: i => U.tipHTML(U.hm(i), C.DAYTYPES.map(dt => [dt, U.pc(M.profDt[dt][i]), C.DAYTYPE_COLOR[dt]]))
    });

    /* 요일 유형별 실적 */
    $('#ov-dtbl').innerHTML = U.table(['요일 유형', '일수', '일평균 충전 건수(건)', '평균 충전시간(분)', '일중 첨두 배수', '첨두 시각'],
      ds.map(r => '<tr><td class="l"><span class="band-cell"><i class="sq" style="background:' + C.DAYTYPE_COLOR[r.요일유형] + '"></i>' + r.요일유형 + '</span></td><td>' +
        r.일수 + '</td><td>' + nf(r.일평균세션) + '</td><td>' + nf(r.평균충전분, 1) + '</td><td>' + nf(r.전국첨두배수, 2) + '</td><td class="c">' + r.첨두시각 + '</td></tr>'));

    renderWeekday();

    /* 진단 문장 */
    const half = B.evaluate({growth: M.halfGrowth});
    $('#ov-msg').innerHTML = '현행 설비 기준으로 겨울 첨두 시 평균 대기가 10분 이상인 휴게소는 <b>' + nf(a.waitOver) + '개소</b>이며, 이 가운데 <b>' + nf(a.problem) +
      '개소</b>는 평균 대기 30분 이상 또는 처리 불가 상태임.<br>수요가 관측 기간보다 <b>' + nf(M.halfGrowth * 100) + '%</b> 증가하면 평균 대기 30분 이상 또는 처리 불가 휴게소가 <b>' +
      nf(half.agg.problem) + '개소</b>로 전체의 절반을 넘어섬.';
  }

  /* 요일별 세부 현황 : 실적표, 선택 요일의 시간대별 이용률, 날짜별 충전 건수 */
  function renderWeekday() {
    if (!WK) return;
    const rows = WK.rows, sel = rows.find(r => r.요일 === st.wd) || rows[0];
    st.wd = sel.요일;
    U.segSet('ov-wd', st.wd);
    const col = C.DAYTYPE_COLOR[sel.유형], typ = M.profDt[sel.유형], yv = WK.prof[sel.요일];
    const name = sel.요일 === '공휴일' ? '공휴일' : sel.요일 + '요일';
    const sign = v => (v > 0 ? '+' : '') + nf(v * 100, 1) + '%';

    /* 실적표 : 행을 누르면 해당 요일을 선택함 */
    const nmax = Math.max.apply(null, rows.map(r => r.일평균세션));
    const bar = r => '<td class="dbar"><div class="dv"><span class="n">' + nf(r.일평균세션) + '</span><span class="trk"><i style="width:' +
      (r.일평균세션 / nmax * 100).toFixed(1) + '%;background:' + C.DAYTYPE_COLOR[r.유형] + '"></i></span></div></td>';
    $('#ov-wtbl').innerHTML = U.table(['요일', '일수', '일평균 충전 건수(건)', '요일 유형 평균 대비', '평균 이용률', '첨두 시각', '첨두 이용률'],
      rows.map(r => '<tr data-g="' + r.요일 + '"' + (r === sel ? ' class="sel"' : '') + '><td class="l"><span class="band-cell"><i class="sq" style="background:' +
        C.DAYTYPE_COLOR[r.유형] + '"></i>' + r.요일 + '</span></td><td>' + r.일수 + '</td>' + bar(r) + '<td>' + sign(r.유형대비) + '</td><td>' +
        U.pc(r.평균이용률) + '</td><td class="c">' + (r.첨두시각 || '') + '</td><td>' + U.pc(r.첨두이용률) + '</td></tr>'));
    U.$$('#ov-wtbl tbody tr').forEach(tr => tr.addEventListener('click', () => { st.wd = tr.dataset.g; renderWeekday(); }));

    /* 선택 요일의 시간대별 이용률과 같은 요일 유형의 평균 */
    $('#ov-wprof-lg').innerHTML = U.legend([{label: name, color: col, type: 'line'}, {label: sel.유형 + ' 평균', color: C.COLOR.ref, type: 'dash'}]);
    const top = Math.max.apply(null, yv.concat(typ).filter(v => v != null && isFinite(v)));
    const pk = yv.indexOf(Math.max.apply(null, yv.filter(v => v != null)));
    CH.line($('#ov-wprof'), {
      x: xs48, xDomain: [0, 47], yDomain: [0, U.niceMax(top * 1.12)], yFmt: v => nf(v * 100) + '%', height: 260, margin: {l: 58, t: 18},
      xTicks: hmTicks, yTitle: '충전기 이용률',
      vlines: pk >= 0 ? [{x: pk, label: '첨두 ' + U.hm(pk), color: col, dy: 10}] : [],
      series: [{name: sel.유형 + ' 평균', color: C.COLOR.ref, y: typ, width: 1.6, dashFrom: -1},
        {name, color: col, y: yv, width: 2.4, area: true, markers: true, markAt: [pk]}],
      tip: i => U.tipHTML(U.hm(i) + ' ~ ' + U.hm((i + 1) % 48), [[name, U.pc(yv[i]) || '자료 없음', col], [sel.유형 + ' 평균', U.pc(typ[i]), C.COLOR.ref]])
    });
    $('#ov-wd-msg').textContent = name + '(관측 ' + sel.일수 + '일)의 일평균 충전 건수는 ' + nf(sel.일평균세션) + '건으로 ' + sel.유형 + ' 평균보다 ' +
      nf(Math.abs(sel.유형대비) * 100, 1) + '% ' + (sel.유형대비 >= 0 ? '많으며' : '적으며') + ', 첨두 시각은 ' + (sel.첨두시각 || '확인 불가') + '(이용률 ' + U.pc(sel.첨두이용률) + ')임';

    /* 날짜별 충전 건수 */
    const dl = WK.daily, typeOf = g => (rows.find(r => r.요일 === g) || {}).유형;
    const avg = t => (D.daySummary.find(r => r.요일유형 === t) || {}).일평균세션;
    const lineCol = C.COLOR.ink3;
    /* 수집 회차가 적은 날 : 세션이 실제보다 적게 잡히므로 빈 원으로 표시 */
    const miss = C.OVERVIEW.missLimit, missCol = C.COLOR.ref;
    $('#ov-daily-lg').innerHTML = U.legend([{label: '일별 충전 건수', color: lineCol, type: 'line'}, {label: name, color: col, type: 'dot'},
      {label: '수집 ' + miss + '회 이하인 날', color: missCol, type: 'ring'},
      {label: '주말·공휴일', color: C.OVERVIEW.weekendFill}].concat(C.DAYTYPES.map(t => ({label: t + ' 평균 ' + nf(avg(t)) + '건', color: C.DAYTYPE_COLOR[t], type: 'dash'}))));
    /* 가로축 : 월요일마다 날짜를 표시하고, 기간이 길어 눈금이 많으면 2주 간격으로 줄임 */
    const mons = dl.map((r, i) => ({v: i, label: +r.d.slice(5, 7) + '.' + +r.d.slice(8) + '.', wd: new Date(r.d + 'T00:00:00').getDay()})).filter(t => t.wd === 1);
    const dTicks = mons.filter((t, k) => mons.length <= 12 || k % 2 === 0);
    /* 세로축 : 자료 범위에 맞춘 눈금(1,000·2,000·5,000건 단위 가운데 4~6칸이 되는 간격) */
    const nv = dl.map(r => r.n), nlo = Math.min.apply(null, nv), nhi = Math.max.apply(null, nv);
    const step = [1000, 2000, 5000, 10000].find(s => (nhi - nlo) / s <= 5) || 20000;
    const ylo = Math.floor(nlo * 0.97 / step) * step, yhi = Math.ceil(nhi * 1.03 / step) * step;
    /* 주말·공휴일 배경 : 연속한 날을 한 구간으로 묶음 */
    const bands = [];
    dl.forEach((r, i) => {
      if (typeOf(r.g) !== '주말·공휴일') return;
      const last = bands[bands.length - 1];
      if (last && last.x1 === i - 0.5) last.x1 = i + 0.5;
      else bands.push({x0: i - 0.5, x1: i + 0.5, fill: C.OVERVIEW.weekendFill});
    });
    const nMiss = dl.filter(r => r.k <= miss).length;
    $('#ov-daily-hint').textContent = '빈 원은 30분 수집 회차가 하루 48회 중 ' + miss + '회 이하(4시간 분량 이상 결측)인 날(' + nMiss +
      '일)로, 결측 시각의 충전이 빠져 실제보다 적게 집계됨. 그 밖의 날도 결측 회차가 있으면 다소 적게 집계되므로 말풍선의 수집 회차를 함께 확인할 것';
    CH.line($('#ov-daily'), {
      x: dl.map((_, i) => i), xDomain: [-0.5, dl.length - 0.5], yDomain: [ylo, yhi],
      yTicks: Array.from({length: Math.round((yhi - ylo) / step) + 1}, (_, k) => ylo + k * step),
      yFmt: v => nf(v), height: 280, margin: {l: 64, t: 12}, yTitle: '충전 건수(건)',
      xTicks: dTicks,
      bands,
      hlines: C.DAYTYPES.map(t => ({y: avg(t), color: C.DAYTYPE_COLOR[t]})),
      series: [{name: '일별 충전 건수', color: lineCol, y: nv, width: 1.9},
        {name: name, color: col, y: dl.map(r => r.g === sel.요일 ? r.n : null), markers: true},
        {name: '수집 결측', color: missCol, y: dl.map(r => r.k <= miss ? r.n : null), markers: true, hollow: true}],
      tip: i => {
        const r = dl[i], hol = C.MYEONGJEOL[r.d] || C.HOLIDAYS[r.d] || '';
        return U.tipHTML(+r.d.slice(0, 4) + '.' + +r.d.slice(5, 7) + '.' + +r.d.slice(8) + '.(' + WDAY[new Date(r.d + 'T00:00:00').getDay()] + ')', [
          ['요일 유형', typeOf(r.g) + (hol ? ', ' + hol : ''), C.DAYTYPE_COLOR[typeOf(r.g)]], ['충전 건수', nf(r.n) + '건'],
          ['평균 이용률', U.pc(r.u) || '자료 없음'], ['수집 회차', r.k + '/48']]);
      }
    });
  }

  B.pages['p-ov'] = {init, render};
})(window.BAAS);
