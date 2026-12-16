/* 화면 4. 정책가 모델
 * 정책 담당자가 수요 전망 시나리오(보수, 중립, 긍정)의 범위(하한, 상한)와 목표 연도를 바꾸어
 * 대안 1(플러그인 단독 확충)과 대안 2(충전·교환 혼합 확충)의 설비 소요를 비교하는 화면임.
 * 화면 구성 : 조건(수요 전망, 설계 기준, 교환소 배치, 세부 설정), 결과 요약, 핵심 지표, 확충 대안 비교, 교환 비율 민감도,
 *             전망 그림, 휴게소별 산정 결과, 연도별·본부별 설비 소요, 용어와 산정 기준
 * 시나리오 전망값(등록대수, 수요 배수, 교환 비율)은 자료 파일의 forecast 항목에서 읽음.
 * 기본 조건과 선택지는 js/config.js 의 POLICY 항목에서 바꿀 수 있음.
 */
(function (B) {
  'use strict';
  const C = B.C, U = B.U, D = B.D, M = B.M, E = B.E, CH = B.CH, P = C.POLICY;
  const $ = U.$, nf = U.nf, pc = U.pc;
  const st = Object.assign({}, P.defaults);
  /* 첨두 평균 대기 표기 : 30분 이상은 대기 구간 경계로만 표시함(CSV 에는 산정값을 수록함) */
  const wDisp = w => (!isFinite(w) ? '처리 불가' : w >= 30 ? '30분 이상' : w < 0.05 ? '0.1분 미만' : nf(w, 1) + '분');
  const periodText = () => (window.BAAS_CHARGER_STATE ? U.periodText(window.BAAS_CHARGER_STATE.period) : D.meta.period.replace(/\(.*$/, ''));
  const defOf = (sc, bd) => F.def.find(r => r.시나리오 === sc && r.범위 === bd);

  const F = D.forecast, YM = () => st.year * 100 + 12;
  const fc = (key, scen, bound) => E.fcAt(D, scen || st.rs, bound || st.rb, YM(), key);
  /* 전망 기간 중 교환 비율의 최댓값(%) : 그림의 전망 범위 음영(계절별 값 가운데 가장 큰 겨울 값까지 포함) */
  const SWAP_MAX = Math.max.apply(null, C.SCENARIOS.map(sc => Math.max.apply(null, (F.scen[sc]['상한'].swap_겨울 || F.scen[sc]['상한'].swap)))) * 100;
  const DASH_FROM = P.sweepSteps.find(v => v >= SWAP_MAX) || 100;

  function growth() {
    return st.dm === 'dir' ? st.g : B.growthAt(st.rs, YM(), st.rb);
  }
  /* 평가 계절 : 계절 첨두는 겨울, 월을 고르면 그 달의 계절 */
  const season = () => (st.month === '' ? '겨울' : E.seasonOf(+st.month));
  /* 시나리오 전망의 교환 비율(0~1) : 평가 계절의 값(같은 해 교체형 비중 × 그 계절 교환 선택 확률). 제3장 제4절 분석과 같은 기준 */
  const fcSwap = (scen, bound) => {
    const k = 'swap_' + season();
    return F.scen[scen || st.rs][bound || st.rb][k] ? fc(k, scen, bound) : fc('swap', scen, bound);
  };
  /* 적용 교환 비율(0~1) : 시나리오 전망은 선택한 시나리오·범위·목표 연도·평가 계절의 값, 단일 교환 비율은 입력값 */
  function swapNow() {
    return st.dm === 'reg' && st.sm === 'scenario' ? fcSwap() : st.su / 100;
  }
  function option(extra) {
    return Object.assign({growth: growth(), dayType: st.dt, month: st.month === '' ? null : +st.month, wmax: st.wmax,
      swapMode: 'uniform', swapUniform: swapNow(), rule: st.rule, th: st.th}, extra || {});
  }

  function init() {
    const years = [];
    for (let y = P.yearFrom; y <= P.yearTo; y++) years.push({v: y, t: y + '년'});
    U.options($('#p-year'), years, st.year);
    U.options($('#p-dt'), [{v: 'all', t: '관측 평균'}].concat(C.DAYTYPES.map(d => ({v: d, t: d}))), st.dt);
    U.options($('#p-month'), [{v: '', t: '계절 첨두(겨울)'}].concat(Array.from({length: 12}, (_, i) => ({v: i + 1, t: (i + 1) + '월(' + E.seasonOf(i + 1) + ')'}))), st.month);
    U.options($('#p-w'), C.WMAX_OPTIONS.map(w => ({v: w, t: w + '분'})), st.wmax);
    U.options($('#p-th'), C.TH_OPTIONS.map(t => ({v: t, t: '시간당 ' + t + '회 이상'})), st.th);
    $('#p-g').max = P.growthMax;
    ['dm', 'rs', 'rb', 'sm', 'rule'].forEach(k => U.segSet('p-' + k, st[k]));
    $('#p-g').value = Math.round(st.g * 100);
    $('#p-su').value = st.su;
    U.segBind('p-dm', v => { st.dm = v; sync(); render(); });
    U.segBind('p-rs', v => { st.rs = v; render(); });
    U.segBind('p-rb', v => { st.rb = v; render(); });
    U.segBind('p-sm', v => { st.sm = v; sync(); render(); });
    U.segBind('p-rule', v => { st.rule = v; sync(); render(); });
    $('#p-year').addEventListener('change', e => { st.year = +e.target.value; render(); });
    $('#p-dt').addEventListener('change', e => { st.dt = e.target.value; render(); });
    $('#p-month').addEventListener('change', e => { st.month = e.target.value; render(); });
    $('#p-w').addEventListener('change', e => { st.wmax = +e.target.value; render(); });
    $('#p-th').addEventListener('change', e => { st.th = +e.target.value; render(); });
    let tm = null;
    const later = () => { clearTimeout(tm); tm = setTimeout(render, 60); };
    $('#p-g').addEventListener('input', e => { st.g = +e.target.value / 100; sync(); later(); });
    $('#p-su').addEventListener('input', e => { st.su = +e.target.value; sync(); later(); });
    $('#p-reset').addEventListener('click', reset);
    $('#p-csv').addEventListener('click', downloadTable);
    sync();
    notes();
  }

  /* 선택에 따라 입력 상자 표시와 값 표기를 맞춤 */
  function sync() {
    $('#p-dm-reg').style.display = st.dm === 'reg' ? '' : 'none';
    $('#p-dm-dir').style.display = st.dm === 'dir' ? '' : 'none';
    /* 증가율을 직접 입력하면 시나리오 전망의 교환 비율을 쓸 수 없으므로 단일 교환 비율만 입력받음 */
    const uni = st.dm === 'dir' || st.sm === 'uniform';
    $('#p-sm-box').style.display = st.dm === 'reg' ? '' : 'none';
    $('#p-sm-uni').style.display = uni ? '' : 'none';
    $('#p-th-box').style.display = st.rule === 'policy' ? '' : 'none';
    $('#p-gv').textContent = Math.round(st.g * 100) + '%';
    $('#p-suv').textContent = st.su + '%';
  }

  function reset() {
    Object.assign(st, P.defaults);
    ['dm', 'rs', 'rb', 'sm', 'rule'].forEach(k => U.segSet('p-' + k, st[k]));
    $('#p-year').value = st.year;
    $('#p-dt').value = st.dt;
    $('#p-month').value = st.month;
    $('#p-w').value = st.wmax;
    $('#p-th').value = st.th;
    $('#p-g').value = Math.round(st.g * 100);
    $('#p-su').value = st.su;
    sync();
    render();
  }

  function render() {
    const g = growth();
    const sr = swapNow();
    const ds = defOf(st.rs, '하한'), du = defOf(st.rs, '상한');
    $('#p-rsinfo').textContent = st.rs + ' 시나리오는 전기차 포화비율 ' + nf(ds.포화비율 * 100, 1) + '~' + nf(du.포화비율 * 100, 1) + '%와 교체형 전기차 ' + du.도입연도 +
      '년 도입을 가정하며, 하한과 상한은 포화비율 범위의 두 경로임';
    if (st.dm === 'reg') {
      $('#p-dminfo').textContent = st.year + '년 말 전기차 등록대수는 ' + U.man(fc('ev')) + '만 대(기준 ' + U.ymLabel(F.base.ym) + ' ' + U.man(F.base.n) +
        '만 대)로 전망되며, 휴게소 충전 수요는 관측 기간의 ' + nf(1 + g, 2) + '배임(' + st.rs + ' 범위 ' +
        B.rangeText(fc('mult', st.rs, '하한'), fc('mult', st.rs, '상한'), v => nf(v, 2)) + '배)';
      $('#p-sminfo').textContent = st.sm === 'scenario'
        ? (sr > 0 ? st.year + '년 말 교체형 전기차는 ' + U.man(fc('swapVeh')) + '만 대, ' + season() + ' 교환 비율은 ' + nf(sr * 100, 1) + '%임'
          : st.rs + ' 시나리오는 ' + introYear(st.rs) + '년에 교체형 전기차가 도입된다고 가정하므로 ' + st.year + '년 말에는 교환 수요가 없음')
        : '세부 설정의 단일 교환 비율 ' + st.su + '%를 모든 휴게소에 적용함';
    } else {
      $('#p-dminfo').textContent = '세부 설정에서 증가율 직접 입력을 선택하였으므로 시나리오 대신 관측 기간 대비 수요 ' + nf(1 + g, 2) + '배(증가율 ' + nf(g * 100) + '%)를 적용함';
      $('#p-sminfo').textContent = '세부 설정의 단일 교환 비율 ' + st.su + '%를 모든 휴게소에 적용함';
    }
    $('#p-ruleinfo').textContent = st.rule === 'policy' ? '현행 설비로 허용 대기를 넘어 증설이 필요하고 첨두 교환 수요가 배치 기준 이상인 휴게소에 교환소를 둠'
      : '교환 수요가 있는 모든 휴게소에 교환소를 둠';
    const res = E.evaluate(D, option()), a = res.agg, wl = st.wmax + '분';
    summary(a, g, wl, sr);
    kpis(a, g, wl, sr);
    alternatives(a, wl, sr);
    sweep(sr);
    registration();
    swapOutlook();
    table(res);
    stages();
    hqNeed(res);
    /* 휴게소별 산정 결과 표 상자 높이를 왼쪽 열(조건, 연도별·본부별 설비 소요)에 맞춰 두 열 아래 빈 칸을 없앰 */
    const w = $('#p-tbl').closest('.tbl-wrap');
    w.style.maxHeight = '';
    const h = U.fitRow($('#p-pol .g-side'), w, 300);
    if (h) w.style.maxHeight = h + 'px';
  }

  /* 본부별 설비 소요 : 오른쪽 산정 결과(휴게소별)를 본부별로 합계함 */
  function hqNeed(res) {
    const rows = res.rows, hqs = Array.from(new Set(rows.map(r => r.site.hq)));
    const sum = rs => ({plug: rs.reduce((x, r) => x + r.base, 0), mix: rs.reduce((x, r) => x + r.addMixed, 0), bss: rs.filter(r => r.bss).length});
    const list = hqs.map(h => Object.assign({h}, sum(rows.filter(r => r.site.hq === h)))).sort((a, b) => b.plug - a.plug || b.mix - a.mix || a.h.localeCompare(b.h, 'ko'));
    const tot = sum(rows);
    $('#p-hq-cap').textContent = '오른쪽 산정 결과를 본부별로 합계한 값이며, 대안 1은 플러그인 단독 확충, 대안 2는 충전·교환 혼합 확충의 추가 충전기임';
    const tr = (x, cls) => '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td class="l">' + x.h + '</td><td>' + nf(x.plug) + '</td><td>' + nf(x.mix) + '</td><td>' + nf(x.bss) + '</td></tr>';
    $('#p-hq').innerHTML = U.table(['본부', '대안 1(기)', '대안 2(기)', '교환소(개소)'], list.map(x => tr(x)).concat([tr(Object.assign({h: '합계'}, tot), 'tot')]));
  }

  /* 연도별 설비 소요 : 오른쪽 산정과 같은 조건에서 목표 연도만 P.stageYears 의 각 연도로 바꾸어 계산함(시나리오 전망일 때만) */
  function stages() {
    const yrs = P.stageYears.filter(y => y >= P.yearFrom && y <= P.yearTo);
    if (st.dm !== 'reg') {
      $('#p-stage-cap').textContent = '수요 조건 설정을 시나리오 전망으로 두면 연도별 설비 소요가 표시됨';
      $('#p-stage').innerHTML = '';
      $('#p-stage-note').textContent = '';
      return;
    }
    const k = 'swap_' + season();
    const col = yrs.map(y => {
      const ym = y * 100 + 12, at = key => E.fcAt(D, st.rs, st.rb, ym, key);
      const g = B.growthAt(st.rs, ym, st.rb), sw = st.sm === 'scenario' ? (F.scen[st.rs][st.rb][k] ? at(k) : at('swap')) : st.su / 100;
      return {y, ev: at('ev'), g, sw, a: E.evaluate(D, option({growth: g, swapUniform: sw})).agg};
    });
    const wl = st.wmax + '분';
    const rows = [
      ['전기차 등록대수(만 대)', c => U.man(c.ev)],
      ['휴게소 충전 수요(배)', c => nf(1 + c.g, 2)],
      ['교환 비율' + (st.sm === 'scenario' ? '(' + season() + ')' : ''), c => nf(c.sw * 100, 1) + '%'],
      ['허용 대기 ' + wl + ' 이상 휴게소, 현행 설비(개소)', c => nf(c.a.waitOver)],
      ['대안 1 추가 충전기(기)', c => nf(c.a.addPlug)],
      ['대안 2 추가 충전기(기)', c => nf(c.a.addMixed)],
      ['교환소(개소)', c => nf(c.a.bss)],
      ['교환 베이(기)', c => nf(c.a.bays)],
      ['대안 2 추가 수전 용량(MW)', c => nf(c.a.powerMixed / 1000, 1)]
    ];
    const on = y => (y === st.year ? ' class="on"' : '');
    $('#p-stage-cap').textContent = st.rs + ' 시나리오 ' + st.rb + ', 오른쪽 산정과 같은 설계 기준에서 목표 연도만 바꾼 결과(연말 기준)이며, 대안 1은 플러그인 단독 확충, 대안 2는 충전·교환 혼합 확충임';
    $('#p-stage').innerHTML = '<thead><tr><th>구분</th>' + col.map(c => '<th' + on(c.y) + '>' + c.y + '년</th>').join('') + '</tr></thead><tbody>' +
      rows.map(r => '<tr><td class="l">' + r[0] + '</td>' + col.map(c => '<td' + on(c.y) + '>' + r[1](c) + '</td>').join('') + '</tr>').join('') + '</tbody>';
    $('#p-stage-note').textContent = '연도는 중장기 로드맵의 시범 도입(2028~2030년)과 상용화 개시(2031~2033년) 단계의 마지막 연도와 전망 마지막 연도이며, 선택한 목표 연도와 같은 열은 음영으로 표시함. ' +
      (st.sm === 'scenario' ? '교환 비율은 시나리오 전망의 연도별 값이며, 0%인 연도는 교체형 전기차 도입 전이므로 교환소를 두지 않음' : '교환 비율은 입력한 단일 교환 비율을 모든 연도에 적용함');
  }

  const introYear = sc => F.def.find(r => r.시나리오 === sc).도입연도;

  /* 결과 요약 : 수요 전망, 현행 설비 진단, 대안 1 증설 소요, 대안 2 교환소 효과를 문장으로 제시함 */
  function summary(a, g, wl, sr) {
    const rule = st.rule === 'policy' ? '정책 목표형, 시간당 ' + st.th + '회 이상' : '전면 배치';
    const cond = C.DAYTYPE_LABEL[st.dt] + ' 이용 형태, ' + (st.month === '' ? '계절 첨두(겨울)' : st.month + '월') + ', 허용 대기 ' + wl + ', 교환소 ' + rule;
    const head = st.dm === 'reg' ? st.rs + ' 시나리오 ' + st.rb + ', ' + st.year + '년 말' : '수요 증가율 직접 입력(' + nf(g * 100) + '%)';
    const ps = [];
    if (st.dm === 'reg') ps.push(st.year + '년 말 전기차 등록대수는 <b>' + U.man(fc('ev')) + '만 대</b>로 전망되며, 휴게소 충전 수요는 관측 기간의 <b>' + nf(1 + g, 2) + '배</b>로 산정됨.');
    else ps.push('관측 기간 대비 휴게소 충전 수요를 <b>' + nf(1 + g, 2) + '배</b>로 가정함.');
    ps.push(a.waitOver ? '현행 급속충전기 ' + nf(a.chargers) + '기를 유지하면 ' + nf(a.n) + '개소 가운데 <b>' + nf(a.waitOver) + '개소</b>에서 첨두 평균 대기가 허용 대기 ' + wl + ' 이상이며' +
      (a.infeasible ? ', 이 가운데 ' + nf(a.infeasible) + '개소는 처리 불가 상태임.' : '.') : '현행 급속충전기 ' + nf(a.chargers) + '기로 모든 휴게소가 허용 대기 ' + wl + ' 이내임.');
    if (a.addPlug) {
      let t = '플러그인 충전기만으로 기준을 충족하려면(대안 1) <b>' + nf(a.addPlug) + '기</b>를 증설해야 함';
      if (st.dm === 'reg') {
        /* 같은 시나리오의 반대쪽 범위를 함께 계산하여 증설 소요의 범위를 제시함 */
        const other = st.rb === '하한' ? '상한' : '하한';
        const b = E.evaluate(D, option({growth: B.growthAt(st.rs, YM(), other), swapUniform: st.sm === 'scenario' ? fcSwap(st.rs, other) : st.su / 100})).agg;
        t += '. ' + st.rs + ' 시나리오의 하한과 상한 사이에서 증설 소요는 ' + B.rangeText(Math.min(a.addPlug, b.addPlug), Math.max(a.addPlug, b.addPlug), v => nf(v)) + '기임';
      }
      ps.push(t + '.');
    }
    if (sr > 0 && a.bss) {
      ps.push((st.dm === 'reg' && st.sm === 'scenario' ? season() + ' ' : '') + '교환 비율 ' + nf(sr * 100, 1) + '%를 반영하여 <b>' + nf(a.bss) + '개소</b>에 교환소를 두면(대안 2) 추가 충전기는 <b>' +
        nf(a.addMixed) + '기</b>로 ' + (a.replaced > 0 ? nf(a.replaced) + '기 줄고' : '대안 1과 같고') + ', 교환 베이 ' + nf(a.bays) + '기와 교환 배터리 ' + nf(a.batteries) + '개가 필요함.');
    } else if (sr > 0) {
      ps.push('교환 비율 ' + nf(sr * 100, 1) + '%에서는 교환소 배치 규칙(' + rule + ')을 충족하는 휴게소가 없어 교환소를 두지 않으므로 대안 2는 대안 1과 같음.');
    } else if (st.dm === 'reg' && st.sm === 'scenario') {
      const y = firstSwapYear(st.rs, st.rb);
      ps.push(st.rs + ' 시나리오는 교체형 전기차가 ' + introYear(st.rs) + '년에 도입된다고 가정하므로 ' + st.year + '년 말에는 교환 수요가 없어 교환소 소요를 산정하지 않음' +
        (y ? '. 교환소 소요는 목표 연도를 ' + y + '년 이후로 바꾸면 확인할 수 있음.' : '.'));
    } else ps.push('교환 비율이 0%이므로 교환소 소요를 산정하지 않음.');
    const sum = $('#p-sum');
    sum.style.setProperty('--lv', a.infeasible ? C.BAND_COLOR['처리 불가'] : a.waitOver ? C.BAND_COLOR['30분 이상'] : C.BAND_COLOR['5분 미만']);
    sum.innerHTML = '<div class="u-lv"><span>허용 대기 ' + wl + ' 충족을 위한 충전기 증설(대안 1)</span><b>' + nf(a.addPlug) + '기</b><small>현행 ' + nf(a.chargers) + '기 대비 ' +
      nf(a.chargers ? a.addPlug / a.chargers * 100 : 0, 1) + '%</small></div>' +
      '<div class="u-sum-b"><div class="u-sum-h">' + head + '<small>' + cond + '</small></div>' + ps.map(x => '<p>' + x + '</p>').join('') +
      '<div class="u-sum-f"><span class="hint">아래 확충 대안 비교에서 두 대안의 설비 소요를 나란히 확인할 수 있으며, 용어의 정의는 화면 아래 용어와 산정 기준에 정리함</span></div></div>';
  }
  /* 시나리오·범위에서 평가 계절 교환 비율이 처음 0보다 커지는 연도 */
  function firstSwapYear(sc, bd) {
    for (let y = P.yearFrom; y <= P.yearTo; y++) {
      const ym = y * 100 + 12, k = 'swap_' + season();
      if ((F.scen[sc][bd][k] ? E.fcAt(D, sc, bd, ym, k) : E.fcAt(D, sc, bd, ym, 'swap')) > 0) return y;
    }
    return null;
  }

  function kpis(a, g, wl, sr) {
    const k1 = st.dm === 'reg' ? U.kpi('전기차 등록대수(' + st.year + '년 말)', U.man(fc('ev')), '만 대', '기준 ' + U.ymLabel(F.base.ym) + ' ' + U.man(F.base.n) + '만 대')
      : U.kpi('수요 조건', '직접 입력', '', '관측 기간 대비 수요 증가율 ' + nf(g * 100) + '%');
    const k3note = st.dm === 'reg' && st.sm === 'scenario'
      ? (sr > 0 ? '교체형 전기차 ' + U.man(fc('swapVeh')) + '만 대' : '교체형 전기차 도입 전(' + introYear(st.rs) + '년 도입 가정)') : '세부 설정의 단일 교환 비율';
    $('#p-kpi').innerHTML = k1 +
      U.kpi('휴게소 충전 수요', nf(1 + g, 2), '배', '관측 기간 대비' + (st.dm === 'reg' ? ', ' + st.rs + ' 범위 ' + B.rangeText(fc('mult', st.rs, '하한'), fc('mult', st.rs, '상한'), v => nf(v, 2)) + '배' : '')) +
      U.kpi('교환 비율(' + (st.dm === 'reg' && st.sm === 'scenario' ? season() : '적용값') + ')', nf(sr * 100, 1), '%', k3note, true) +
      U.kpi('허용 대기 ' + wl + ' 이상 휴게소', nf(a.waitOver), '개소', '현행 설비 유지 시, 처리 불가 ' + nf(a.infeasible) + '개소 포함');
  }

  /* 확충 대안 비교 : 대안 1(플러그인 단독 확충)과 대안 2(충전·교환 혼합 확충)의 설비 소요 */
  function alternatives(a, wl, sr) {
    const rule = st.rule === 'policy' ? '현행 설비로 허용 대기를 넘어 증설이 필요하고 첨두 교환 수요가 시간당 ' + st.th + '회 이상인' : '교환 수요가 있는 모든';
    $('#p-alt-cap').textContent = '두 대안 모두 모든 휴게소의 첨두 평균 대기가 허용 대기 ' + wl + ' 이하가 되도록 산정함. 대안 2는 ' + rule +
      ' 휴게소에 배터리 교환소를 두어 교환 이용분을 처리하고, 나머지 충전 수요는 충전기로 충족함';
    const diff = (v, unit, d) => (Math.abs(v) < (d ? 0.05 : 0.5) ? '같음' : nf(Math.abs(v), d || 0) + unit + (v < 0 ? ' 적음' : ' 많음'));
    const none = '<span class="na">해당 없음</span>';
    const rows = [
      ['추가 충전기(기)', nf(a.addPlug), nf(a.addMixed), diff(a.addMixed - a.addPlug, '기')],
      ['충전기 합계(기)', nf(a.chargers + a.addPlug), nf(a.chargers + a.addMixed), diff(a.addMixed - a.addPlug, '기')],
      ['교환소(개소)', none, nf(a.bss), ''],
      ['교환 베이(기)', none, nf(a.bays), ''],
      ['교환 배터리(개)', none, nf(a.batteries), ''],
      ['추가 수전 용량(MW)', nf(a.powerPlug / 1000, 1), nf(a.powerMixed / 1000, 1), diff((a.powerMixed - a.powerPlug) / 1000, 'MW', 1)],
      ['교환소 처리 비율(전국 첨두 도착 대비)', none, nf(a.swapShare * 100, 1) + '%', '']
    ];
    $('#p-alt').innerHTML = '<thead><tr><th>구분</th><th>대안 1. 플러그인 단독 확충</th><th class="alt2">대안 2. 충전·교환 혼합 확충</th><th>대안 2와 대안 1의 차이</th></tr></thead><tbody>' +
      rows.map(r => '<tr><td class="l">' + r[0] + '</td><td>' + r[1] + '</td><td class="alt2">' + r[2] + '</td><td>' + r[3] + '</td></tr>').join('') + '</tbody>';
    $('#p-alt-note').textContent = a.bss ? '추가 수전 용량은 추가 충전기 수 × 휴게소 평균 정격출력과 교환 배터리 동시 충전 슬롯 수 × ' + M.KW_SLOT + 'kW의 합임'
      : '이 조건에서는 교환소가 설치되지 않으므로 대안 2는 대안 1과 같음';
  }

  /* 용어와 산정 기준 */
  function notes() {
    const josa = (w, t, f) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return c >= 0 && c <= 11171 && c % 28 ? t : f; };
    const sc = C.SCENARIOS.map(x => x + josa(x, '은', '는') + ' 포화비율 ' + nf(defOf(x, '하한').포화비율 * 100, 1) + '~' + nf(defOf(x, '상한').포화비율 * 100, 1) + '%와 ' + defOf(x, '상한').도입연도 + '년 도입').join(', ');
    const items = [
      '<b>수요 전망 시나리오</b>는 전기차 등록대수를 곰페르츠 성장곡선으로 전망할 때 전체 등록 차량 중 전기차 비율이 장기적으로 도달하는 수준(포화비율)과 교체형 전기차 도입 연도를 달리 가정한 것임. ' +
        sc + '을 가정하며, 하한과 상한은 포화비율 범위의 두 경로임. 수요 전망은 가정에 따른 범위이며 특정 시점의 예측값이 아님.',
      '<b>휴게소 충전 수요 배수</b>는 관측 기간(' + periodText() + ')의 전기차 1대당 휴게소 이용 빈도가 유지된다고 가정하고 전망 등록대수에 곱하여 산정한 휴게소 이용 횟수의 관측 기간 대비 비율임.',
      '<b>교환 비율</b>은 휴게소 충전·교환 이용 가운데 배터리 교환의 비율로, 교체형 전기차 비중에 평가 계절의 교환 선택 확률(설문 선택실험)을 곱한 값이며 교체형 전기차 도입 전에는 0%임.',
      '<b>대안 1(플러그인 단독 확충)</b>은 플러그인 급속충전기만 늘려 모든 휴게소의 첨두 평균 대기를 허용 대기 이하로 맞추는 대안이고, <b>대안 2(충전·교환 혼합 확충)</b>는 교환소 배치 대상 휴게소에서 ' +
        '교환 이용분을 배터리 교환소가 처리하고 나머지 충전 수요를 충전기로 충족하는 대안이며 그 밖의 휴게소는 대안 1과 같음.',
      '<b>교환소 배치 규칙</b>의 정책 목표형은 현행 설비로 허용 대기를 넘어 증설이 필요하고 첨두 교환 수요(첨두 도착률 × 교환 비율)가 배치 기준 이상인 휴게소에, 전면 배치는 교환 수요가 있는 모든 휴게소에 교환소를 둠.',
      '<b>교환 베이</b>는 교환 소요 ' + nf(M.S_SW, 1) + '분의 M/G/k 모형으로 허용 대기를 충족하는 최소 베이 수, <b>교환 배터리</b>는 재충전 회전시간 ' + M.R_MIN +
        '분의 Erlang 손실모형에서 교환 실패율이 ' + nf((1 - M.SL) * 100) + '% 이하가 되는 최소 수량, <b>추가 수전 용량</b>은 추가 충전기 수 × 휴게소 평균 정격출력과 동시 충전 슬롯 수 × ' + M.KW_SLOT + 'kW의 합임.',
      '<b>설계 기준</b>인 설계 요일 유형, 설계 시점(계절 첨두는 겨울), 허용 대기 기준과 첨두 평균 대기, 처리 불가의 정의는 운영자 모델과 같음. 처리 불가는 첨두 수요가 충전기 처리 능력을 넘어 대기가 계속 늘어나는 상태임.'
    ];
    $('#p-note').innerHTML = items.map(x => '<li>' + x + '</li>').join('');
  }

  /* 교환 비율별 설비 소요 : 현재 조건에서 균등 교환 비율만 0~100%로 바꾸어 계산 */
  function sweep(sr) {
    /* 세로 표시선 : 시나리오 전망은 목표 연도의 시나리오별 교환 비율(상한), 그 밖에는 적용 중인 단일 교환 비율 */
    const MARKS = (st.dm === 'reg' ? C.SCENARIOS.map(sc => ({scen: sc, x: +(fcSwap(sc, '상한') * 100).toFixed(1)})) :
      [{scen: '적용값', x: +(sr * 100).toFixed(1)}]).filter(m => m.x > 0);
    const SWEEP = Array.from(new Set(P.sweepSteps.concat(MARKS.map(m => m.x)))).sort((x, y) => x - y);
    const sw = SWEEP.map(x => E.evaluate(D, option({swapUniform: x / 100})).agg);
    $('#p-sw-cap').textContent = '현재 수요 조건에서 모든 휴게소에 같은 교환 비율을 적용하고 교환 비율만 0~100%로 바꾼 결과이며, 교환소 배치 규칙은 왼쪽 설정을 따름. 혼합 확충은 대안 2, 플러그인 단독은 대안 1임';
    $('#p-sw-hint').textContent = '음영은 수요 전망 시나리오에서 ' + P.yearTo + '년까지 나타나는 교환 비율의 범위(0~' + nf(SWAP_MAX, 1) + '%)이며, 그보다 높은 점선 구간은 전망 범위를 벗어난 계산 결과임. ' +
      (st.dm === 'reg' ? '세로선은 ' + st.year + '년 말의 시나리오별 ' + season() + ' 교환 비율(상한)이며, 교체형 전기차 도입 전인 시나리오는 표시하지 않음.' : '세로선은 적용 중인 단일 교환 비율임.');
    const markAt = MARKS.map(m => m.x);
    const common = {
      x: SWEEP, xDomain: [0, 100], xTicks: [0, 20, 40, 60, 80, 100].map(v => ({v, label: v + '%'})), height: 240, margin: {l: 46, r: 20, t: 24}, bandLabelAbove: true,
      bands: [{x0: 0, x1: SWAP_MAX, fill: C.COLOR.evidence, label: '전망 범위'},
        {x0: DASH_FROM, x1: 100, label: '전망 범위 밖', labelColor: C.COLOR.ref}],
      vlines: MARKS.map((m, k) => ({x: m.x, color: '#8a9099', label: m.scen, dy: 12 + k * 12})),
      tip: i => {
        const x = SWEEP[i], hit = MARKS.find(m => m.x === x), q = sw[i];
        return U.tipHTML('교환 비율 ' + nf(x, x % 1 ? 1 : 0) + '%' + (hit ? ' (' + hit.scen + ')' : '') + (x > SWAP_MAX ? ', 전망 범위 밖' : ''), [
          ['추가 충전기(혼합)', nf(q.addMixed) + '기', C.COLOR.main], ['추가 충전기(단독)', nf(q.addPlug) + '기', C.COLOR.ref], ['교환소', nf(q.bss) + '개소'],
          ['교환 베이', nf(q.bays) + '기'], ['교환 배터리', nf(q.batteries) + '개'], ['추가 수전(혼합)', nf(q.powerMixed / 1000, 1) + 'MW']]);
      }
    };
    const mx = arr => U.niceMax(Math.max(1, Math.max.apply(null, arr)) * 1.1);
    const lgPair = [{label: '혼합 확충', color: C.COLOR.main, type: 'line'}, {label: '플러그인 단독', color: C.COLOR.ref, type: 'line'}];

    $('#p-sw1-lg').innerHTML = U.legend(lgPair);
    CH.line($('#p-sw1'), Object.assign({}, common, {
      yDomain: [0, mx([sw[0].addPlug])],
      series: [{name: '혼합', color: C.COLOR.main, y: sw.map(q => q.addMixed), dashFrom: DASH_FROM, markers: true, markAt},
        {name: '단독', color: C.COLOR.ref, y: sw.map(q => q.addPlug), width: 1.5}]
    }));
    $('#p-sw2-lg').innerHTML = U.legend([{label: '교환소(개소)', color: C.COLOR.main, type: 'line'}, {label: '교환 베이(기)', color: C.COLOR.second, type: 'line'}]);
    CH.line($('#p-sw2'), Object.assign({}, common, {
      yDomain: [0, mx(sw.map(q => Math.max(q.bays, q.bss)))],
      series: [{name: '개소', color: C.COLOR.main, y: sw.map(q => q.bss), dashFrom: DASH_FROM, markers: true, markAt},
        {name: '베이', color: C.COLOR.second, y: sw.map(q => q.bays), dashFrom: DASH_FROM, markers: true, markAt}]
    }));
    $('#p-sw3-lg').innerHTML = U.legend(lgPair);
    CH.line($('#p-sw3'), Object.assign({}, common, {
      yDomain: [0, mx(sw.map(q => Math.max(q.powerMixed, q.powerPlug) / 1000))],
      series: [{name: '혼합', color: C.COLOR.main, y: sw.map(q => q.powerMixed / 1000), dashFrom: DASH_FROM, markers: true, markAt},
        {name: '단독', color: C.COLOR.ref, y: sw.map(q => q.powerPlug / 1000), width: 1.5}]
    }));
  }

  /* 전기차 등록대수 실적과 시나리오별 전망 범위 : x 는 월 일련번호(연 × 12 + 월 − 1) */
  const ymOf = t => Math.floor(t / 12) * 100 + (t % 12) + 1;
  const stageLines = () => P.stageYears.filter(y => y <= P.yearTo).map(y => ({x: y * 12 + 11, color: '#c5cad1'}))
    .concat(st.dm === 'reg' ? [{x: st.year * 12 + 11, color: C.COLOR.navy, label: st.year + '년 말', dy: 12}] : []);
  const boundSeries = (key, scale, ts, tb) => [].concat.apply([], C.SCENARIOS.map(sc => C.BOUNDS.map(bd => ({name: sc + ' ' + bd, color: C.SCEN_COLOR[sc],
    width: bd === '상한' ? 2.2 : 1.1, y: ts.map(t => (t >= tb ? E.fcAt(D, sc, bd, ymOf(t), key) * scale : null))}))));
  const scenLegend = () => C.SCENARIOS.map(sc => ({label: sc, color: C.SCEN_COLOR[sc], type: 'line'}));

  function registration() {
    const t0 = 2021 * 12, tEnd = P.yearTo * 12 + 11, base = F.base.ym, tb = Math.floor(base / 100) * 12 + (base % 100) - 1;
    const ts = [];
    for (let t = t0; t <= tEnd; t++) ts.push(t);
    const act = {};
    D.reg.series.forEach(r => { act[Math.floor(r.ym / 100) * 12 + (r.ym % 100) - 1] = r.n; });
    $('#p-reg-lg').innerHTML = U.legend([{label: '실적', color: C.COLOR.navy, type: 'line'}].concat(scenLegend()));
    const yrs = [];
    for (let y = 2022; y <= P.yearTo; y += 3) yrs.push(y);
    CH.line($('#p-reg'), {
      x: ts, xDomain: [t0, tEnd], yDomain: [0, U.niceMax(E.fcAt(D, '긍정', '상한', P.yearTo * 100 + 12, 'ev') / 10000 * 1.05)], height: 250,
      xTicks: yrs.map(y => ({v: y * 12, label: y + '년'})), margin: {t: 24}, vlines: stageLines(),
      series: [{name: '실적', color: C.COLOR.navy, y: ts.map(t => (act[t] != null ? act[t] / 10000 : null)), width: 2.2}].concat(boundSeries('ev', 1 / 10000, ts, tb)),
      tip: i => {
        const t = ts[i], ym = ymOf(t), rows = [];
        if (act[t] != null) rows.push(['실적', U.man(act[t]) + '만 대', C.COLOR.navy]);
        if (t > tb) C.SCENARIOS.forEach(sc => rows.push([sc, B.rangeText(E.fcAt(D, sc, '하한', ym, 'ev'), E.fcAt(D, sc, '상한', ym, 'ev'), v => U.man(v)) + '만 대', C.SCEN_COLOR[sc]]));
        return U.tipHTML(U.ymLabel(ym), rows);
      }
    });
  }

  /* 시나리오별 교환 비율 전망(%) : 교체형 전기차 도입 연도 이후에 0보다 커짐 */
  function swapOutlook() {
    const t0 = P.yearFrom * 12 + 11, tEnd = P.yearTo * 12 + 11, ts = [];
    for (let t = t0; t <= tEnd; t++) ts.push(t);
    $('#p-sr-lg').innerHTML = U.legend(scenLegend());
    const yrs = [];
    for (let y = P.yearFrom; y <= P.yearTo; y += 2) yrs.push(y);
    CH.line($('#p-sr'), {
      x: ts, xDomain: [t0, tEnd], yDomain: [0, U.niceMax(SWAP_MAX * 1.1)], yFmt: v => v + '%', height: 250,
      xTicks: yrs.map(y => ({v: y * 12 + 11, label: y + '년'})), margin: {t: 24}, vlines: stageLines(),
      series: boundSeries('swap', 100, ts, t0),
      tip: i => {
        const ym = ymOf(ts[i]);
        return U.tipHTML(U.ymLabel(ym), C.SCENARIOS.map(sc => {
          const lo = E.fcAt(D, sc, '하한', ym, 'swap') * 100, hi = E.fcAt(D, sc, '상한', ym, 'swap') * 100;
          return [sc, hi > 0 ? B.rangeText(lo, hi, v => nf(v, 1)) + '%' : '도입 전', C.SCEN_COLOR[sc]];
        }));
      }
    });
  }

  /* 휴게소별 산정 결과(증설이 필요하거나 교환소가 설치되는 휴게소) */
  const listOf = res => res.rows.filter(r => r.base > 0 || r.bss).sort((x, y) => y.base - x.base || y.lamH - x.lamH);
  function table(res) {
    const list = listOf(res);
    $('#p-count').textContent = nf(list.length) + '개소';
    /* 화면에는 설비 소요 중심의 열만 두고, 노선·교환 비율·수전 용량은 CSV 내려받기에 포함함. 교환 베이가 비어 있으면 교환소 미설치임 */
    $('#p-tbl').innerHTML = U.table(['휴게소', '충전기', '현행 설비 첨두 평균 대기', '추가 충전기(대안 1)', '추가 충전기(대안 2)', '교환 베이', '교환 배터리',
      '첨두 교환 수요'],
    list.length ? list.map(r => '<tr><td class="l">' + r.site.name + '</td><td>' + r.site.c + '</td><td>' + wDisp(r.W) + '</td><td>' + r.base + '</td><td>' + r.addMixed +
      '</td><td>' + (r.bss ? r.bays : '') + '</td><td>' + (r.bss ? nf(r.batteries) : '') + '</td><td>' + nf(r.swapH, 1) + '</td></tr>')
      : ['<tr><td class="l" colspan="8">증설이 필요한 휴게소가 없음</td></tr>']);
  }

  function downloadTable() {
    const list = listOf(E.evaluate(D, option()));
    U.downloadCSV(U.stamp() + '_정책가모델_휴게소별_산정결과.csv',
      ['휴게소', '노선', '방향', '충전기(기)', '첨두 도착률(대/시)', '현행 설비 첨두 평균 대기(분)', '교환 비율(%)', '첨두 교환 수요(회/시)', '교환소 설치', '교환 베이(기)',
        '교환 배터리(개)', '추가 충전기 대안 1(기)', '추가 충전기 대안 2(기)', '추가 수전 대안 1(kW)', '추가 수전 대안 2(kW)'],
      list.map(r => [r.site.name, r.site.route, r.site.dir, r.site.c, r.lamH.toFixed(2), isFinite(r.W) ? r.W.toFixed(1) : '처리 불가', (r.swapRatio * 100).toFixed(2),
        r.swapH.toFixed(2), r.bss ? '설치' : '', r.bays, r.batteries, r.base, r.addMixed, Math.round(r.powerPlug), Math.round(r.powerMixed)]));
  }

  B.pages['p-pol'] = {init, render};
})(window.BAAS);
