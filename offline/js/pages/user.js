/* 화면 2. 이용자 모델
 * 방문 예정 일시의 휴게소 충전기 이용률과 평균 대기시간을 달력 기반으로 예측함.
 * 예측 이용률 = 휴게소별 요일 유형 이용률 형상 × (방문 월이 속한 계절의 계절지수 / 관측 기간 계절지수) × (1 + 수요 증가율)
 * 요일 유형은 평일과 주말·공휴일 두 가지이며, 설날·추석 연휴는 주말·공휴일로 판정함
 */
(function (B) {
  'use strict';
  const C = B.C, U = B.U, D = B.D, M = B.M, E = B.E, CH = B.CH;
  const $ = U.$, nf = U.nf, hm = U.hm;
  const st = {route: C.USER.route, site: C.USER.site, date: null, slot: C.USER.slot, dt: 'auto', gr: 'none'};

  /* 날짜의 요일 유형 판정 : 명절 연휴·공휴일·주말은 주말·공휴일, 그 밖은 평일
   * 공휴일 목록이 수록된 연도는 목록을, 그 밖의 연도는 양력 고정 공휴일만 적용함 */
  function dayInfo(str) {
    const d = new Date(str + 'T00:00:00'), wd = d.getDay();
    const covered = C.HOLIDAY_YEARS.includes(d.getFullYear());
    const info = {wd: ['일', '월', '화', '수', '목', '금', '토'][wd], covered, name: ''};
    const holiday = covered ? C.HOLIDAYS[str] : C.FIXED_HOLIDAYS[str.slice(5)];
    if (covered && C.MYEONGJEOL[str]) return Object.assign(info, {dt: '주말·공휴일', name: C.MYEONGJEOL[str], festive: true});
    if (holiday) return Object.assign(info, {dt: '주말·공휴일', name: holiday});
    if (wd === 0 || wd === 6) return Object.assign(info, {dt: '주말·공휴일'});
    return Object.assign(info, {dt: '평일'});
  }
  B.dayInfo = dayInfo;   // 실시간판 화면에서도 같은 판정을 씀

  /* 시간대별 예측 이용률(48칸)과 평균 대기시간 */
  function predict(site, dt, month, g) {
    const k = M.SI[String(month)] / M.baseSI * (1 + g);
    return site.prof[dt].map(v => v * k);
  }
  const waitOf = (site, occ) => E.wq(site.c, M.ES, occ * site.c / M.ES, M.MG);
  const sitesOf = route => D.sites.filter(s => s.route === route).sort((a, b) => a.name.localeCompare(b.name, 'ko'));

  function fillSites() {
    const list = sitesOf(st.route);
    if (!list.find(s => s.name === st.site)) st.site = list[0].name;
    U.options($('#u-site'), list.map(s => ({v: s.name, t: s.name + ' (' + s.dir + ')'})), st.site);
  }

  function init() {
    const routes = Array.from(new Set(D.sites.map(s => s.route))).sort((a, b) => a.localeCompare(b, 'ko'));
    U.options($('#u-route'), routes.map(r => ({v: r, t: r})), st.route);
    fillSites();
    let today = U.ds(new Date());
    if (today < C.USER.dateMin || today > C.USER.dateMax) today = C.USER.dateFallback;
    st.date = today;
    const di = $('#u-date');
    di.min = C.USER.dateMin;
    di.max = C.USER.dateMax;
    di.value = today;
    U.options($('#u-time'), Array.from({length: 48}, (_, i) => ({v: i, t: hm(i) + ' ~ ' + hm((i + 1) % 48)})), st.slot);
    $('#u-route').addEventListener('change', e => { st.route = e.target.value; fillSites(); render(); });
    $('#u-site').addEventListener('change', e => { st.site = e.target.value; render(); });
    di.addEventListener('change', e => { if (e.target.value) { st.date = e.target.value; render(); } });
    $('#u-time').addEventListener('change', e => { st.slot = +e.target.value; render(); });
    U.segBind('u-dt', v => { st.dt = v; render(); });
    U.segBind('u-gr', v => { st.gr = v; render(); });
  }

  function render() {
    const site = D.sites.find(s => s.name === st.site);
    const info = dayInfo(st.date);
    const dt = st.dt === 'auto' ? info.dt : st.dt;
    const d = new Date(st.date + 'T00:00:00'), month = d.getMonth() + 1, ym = d.getFullYear() * 100 + month;
    const g = B.growthAt(st.gr, ym);
    const occ = predict(site, dt, month, g);
    const waits = occ.map(o => waitOf(site, o));
    const bands = waits.map(E.band);
    const mul = M.SI[String(month)] / M.baseSI;
    const nat = M.profDt[dt].map(v => v * mul * (1 + g));
    const sl = st.slot;
    let pk = 0;
    occ.forEach((v, i) => { if (v > occ[pk]) pk = i; });
    const pct = v => nf(Math.min(v, 9.99) * 100, 0) + '%';

    /* 조건 설명 */
    const dayTxt = info.wd + '요일' + (info.name ? ', ' + info.name : '');
    let note = (st.dt === 'auto' ? '자동 판정: ' : '직접 지정: ') + dt + '(' + dayTxt + ')';
    if (st.dt === 'auto' && !info.covered) note += '. 공휴일 목록이 없는 연도는 양력 고정 공휴일만 적용하며 설날·추석과 대체공휴일은 판정하지 않음';
    if (st.dt === 'auto' && info.festive) note += '. 명절 연휴는 주말·공휴일의 이용 형태를 적용함';
    /* 참고 : 방문일과 같은 요일(평일에 든 공휴일은 공휴일)의 관측 기간 전국 일평균 충전 건수 */
    const wg = info.dt === '주말·공휴일' && info.wd !== '토' && info.wd !== '일' ? '공휴일' : info.wd;
    const wk = D.weekday && D.weekday.rows.find(r => r.요일 === wg);
    if (wk && wk.유형 === dt) note += '. 참고로 관측 기간 전국 ' + (wg === '공휴일' ? '공휴일' : wg + '요일') + ' 일평균 충전 건수는 ' + dt + ' 평균보다 ' +
      nf(Math.abs(wk.유형대비) * 100, 1) + '% ' + (wk.유형대비 >= 0 ? '많음' : '적음');
    $('#u-dtinfo').textContent = note;
    if (st.gr === 'none') $('#u-grinfo').textContent = '관측 기간과 동일한 전기차 보급 수준을 가정함';
    else if (ym <= D.forecast.base.ym) $('#u-grinfo').textContent = '전망 기준 시점(' + U.ymLabel(D.forecast.base.ym) + ') 이전이므로 증가분을 적용하지 않음';
    else {
      const at = (b, k) => E.fcAt(D, st.gr, b, ym, k);
      $('#u-grinfo').textContent = U.ymLabel(ym) + ' 전망 등록대수 ' + B.rangeText(at('하한', 'ev'), at('상한', 'ev'), v => U.man(v)) + '만 대, 관측 기준 대비 수요 ' +
        B.rangeText(at('하한', 'mult'), at('상한', 'mult'), v => nf(v, 2)) + '배. 예측에는 하한과 상한의 평균 ' + nf(1 + g, 2) + '배를 적용함';
    }

    /* 핵심 지표 */
    $('#u-kpi').innerHTML =
      U.kpi('선택 시각 예측 이용률', nf(Math.min(occ[sl], 9.99) * 100, 0), '%', hm(sl) + ' 기준' + (occ[sl] >= 1 ? ', 수요가 설비 용량을 초과함' : '')) +
      U.kpi('선택 시각 예측 평균 대기시간', isFinite(waits[sl]) ? nf(waits[sl], 1) : '처리 불가', isFinite(waits[sl]) ? '분' : '', '대기 구간 ' + bands[sl], true) +
      U.kpi('당일 첨두 시각', hm(pk), '', '예측 이용률 ' + pct(occ[pk])) +
      U.kpi('보정 배수', nf(mul * (1 + g), 2), '배', E.seasonOf(month) + ' 계절 보정 ' + nf(mul, 2) + '배' + (g !== 0 ? ', 수요 전망 ' + nf(1 + g, 2) + '배' : ''));

    /* 시간대별 예측 이용률 */
    $('#u-title').textContent = site.name + ' 시간대별 예측 이용률';
    $('#u-cap').textContent = st.date.replace(/-/g, '.') + '. ' + dayTxt + ', 충전기 ' + site.c + '기, ' + site.route + ' ' + site.dir;
    $('#u-lg').innerHTML = U.legend([{label: '선택 휴게소', color: C.COLOR.main, type: 'line'}, {label: '전국 휴게소 평균', color: C.COLOR.ref, type: 'line'}]);
    $('#u-strip-lg').innerHTML = '<span>예측 평균 대기시간</span>' + U.legend(C.BANDS.map(b => ({label: b, color: C.BAND_COLOR[b]})));
    const xs = Array.from({length: 48}, (_, i) => i);
    CH.line($('#u-chart'), {
      x: xs, xDomain: [-0.5, 47.5], yDomain: [0, U.niceMax(Math.max(1, Math.max.apply(null, occ), Math.max.apply(null, nat)) * 1.05)],
      yFmt: v => nf(v * 100) + '%', height: st.chartH || C.USER.chartHeight || 290, margin: {b: 30},
      xTicks: [0, 6, 12, 18, 24, 30, 36, 42].map(i => ({v: i, label: hm(i)})),
      hlines: [{y: 1, label: '설비 용량(이용률 100%)', color: C.COLOR.critical}],
      vlines: [{x: sl, label: '방문 예정 ' + hm(sl), color: C.COLOR.navy, dash: '4 3', dy: 12}],
      series: [{name: '선택 휴게소', color: C.COLOR.main, y: occ, area: true, width: 2.2}, {name: '전국 평균', color: C.COLOR.ref, y: nat, width: 1.5}],
      strip: {cells: bands.map(b => C.BAND_COLOR[b]), label: '대기 수준'},
      tip: i => U.tipHTML(hm(i), [['선택 휴게소 이용률', pct(occ[i]), C.COLOR.main], ['전국 평균 이용률', U.pc(nat[i]), C.COLOR.ref],
        ['예측 평균 대기시간', U.wFmt(waits[i])], ['대기 구간', bands[i], C.BAND_COLOR[bands[i]]]].concat(occ[i] >= 1 ? [['비고', '수요가 설비 용량을 초과함']] : []))
    });

    /* 인근 휴게소 비교 */
    const sameDir = s => s.dir === site.dir || s.dir === '양방향' || site.dir === '양방향';
    const alts = D.sites.filter(s => s !== site && s.route === site.route && sameDir(s))
      .map(s => ({s, km: E.haversine(site, s)})).filter(a => a.km <= C.USER.altMaxKm).sort((a, b) => a.km - b.km).slice(0, C.USER.altMaxCount);
    const row = (s, km, self) => {
      const o = predict(s, dt, month, g)[sl], w = waitOf(s, o);
      return '<tr' + (self ? ' class="sel"' : '') + ' data-n="' + s.name + '"><td class="l">' + s.name + (self ? ' (선택)' : '') + '</td><td>' + (self ? '' : nf(km, 0)) +
        '</td><td>' + s.c + '</td><td>' + pct(o) + '</td><td>' + U.wFmt(w) + '</td><td class="l">' + U.bandCell(E.band(w)) + '</td></tr>';
    };
    $('#u-alt-cap').textContent = hm(sl) + ' 기준, 같은 노선·방향의 직선거리 ' + C.USER.altMaxKm + 'km 이내 휴게소(최대 ' + C.USER.altMaxCount + '개소)';
    $('#u-alt').innerHTML = U.table(['휴게소', '직선거리(km)', '충전기(기)', '예측 이용률', '예측 평균 대기시간', '대기 구간'],
      [row(site, 0, true)].concat(alts.length ? alts.map(a => row(a.s, a.km, false)) : ['<tr><td class="l" colspan="6">조건에 맞는 인근 휴게소가 없음</td></tr>']));
    U.$$('#u-alt tbody tr[data-n]').forEach(tr => tr.addEventListener('click', () => {
      if (tr.dataset.n === st.site) return;
      st.site = tr.dataset.n;
      fillSites();
      render();
    }));

    siteInfo(site);

    const v = D.valid;
    $('#u-note').textContent = '예측 정확도: ' + v.학습기간 + ' 자료로 ' + v.검증기간 + '의 휴게소·시간대별 이용률을 예측한 결과 평균 절대 오차는 ' + nf(v.MAE_계절환산 * 100, 1) +
      '%p로, 휴게소 평균 이용률을 일괄 적용한 경우(' + nf(v.MAE_휴게소평균 * 100, 1) + '%p)보다 작았음.';
    /* 그림 높이를 왼쪽 열(예측 조건, 선택 휴게소 개요)에 맞춰 두 열 아래 빈 칸을 없앰. 최대 높이는 config.js 의 USER.chartMaxHeight */
    const base0 = C.USER.chartHeight || 290, ch = U.fitRow($('#p-user .g-side'), $('#u-chart'), base0);
    const want = ch ? Math.min(ch, C.USER.chartMaxHeight || 480) : null;
    if (want && want !== (st.chartH || base0)) { st.chartH = want; render(); }
  }

  /* 선택 휴게소 개요 : 방문 조건과 관계없는 관측 기간 실적과 현행 설비 진단 */
  let base = null;
  function siteInfo(site) {
    const sm = B.chargerSummary(site.name), CS = window.BAAS_CHARGER_STATE;
    base = base || B.evaluate({});
    const r = base.rows.find(x => x.site.name === site.name);
    const pk = dt => {
      const p = site.prof[dt], v = p.filter(x => x != null && isFinite(x)), m = Math.max.apply(null, v);
      return hm(p.indexOf(m)) + '(이용률 ' + U.pc(m) + ')';
    };
    const rows = [
      ['노선·방향', site.route + ' ' + site.dir],
      ['본부', site.hq],
      ['급속충전기', site.c + '기' + (sm ? '<br><span class="sub">' + sm.typeText + (sm.kwText ? ', 출력 ' + sm.kwText : '') + '</span>' : '')],
      ['충전기 이용률', '<b>' + U.pc(site.y) + '</b><br><span class="sub">평일 ' + U.pc(site.yDt['평일']) + ', 주말·공휴일 ' + U.pc(site.yDt['주말·공휴일']) + '</span>'],
      ['첨두 시각', '평일 ' + pk('평일') + '<br>주말·공휴일 ' + pk('주말·공휴일')],
      ['첨두 평균 대기', r ? '<b>' + U.wFmt(r.W) + '</b> ' + U.bandCell(r.band) : ''],
      ['점검·통신 이상', sm && sm.share[2] != null ? U.pc(sm.share[2] + sm.share[3]) + '<br><span class="sub">점검·운영 중지 ' + U.pc(sm.share[2]) +
        ', 통신 이상·상태 미확인 ' + U.pc(sm.share[3]) + '</span>' : '']
    ];
    $('#u-info').innerHTML = rows.filter(x => x[1]).map(x => '<tr><th>' + x[0] + '</th><td>' + x[1] + '</td></tr>').join('');
    $('#u-info-note').textContent = '관측 기간' + (CS ? '(' + U.periodText(CS.period) + ')' : '') + ' 실적이며, 첨두 평균 대기는 현행 충전기 수와 겨울 첨두 기준의 산정값, ' +
      '점검·통신 이상은 점검·운영 중지와 통신 이상·상태 미확인 회차의 비율(충전기 평균)임';
  }

  B.pages['p-user'] = {init, render};
})(window.BAAS);
