/* 화면 2. 이용자 모델
 * 고속도로 이용자가 휴게소에 들르기 전에 방문 일시의 충전기 혼잡 수준과 예측 평균 대기시간을 확인하는 화면임.
 * 예측 이용률 = 휴게소별 요일 유형 이용률 형상 × (방문 월이 속한 계절의 계절지수 / 관측 기간 계절지수) × (1 + 수요 증가율)
 * 예측 평균 대기시간은 충전기 수, 평균 점유시간, 예측 이용률에 M/G/c 근사식(engine.js 의 wq)을 적용한 값이며,
 * 혼잡 수준은 대기 구간(config.js 의 BANDS)을 일반 이용자가 이해하기 쉬운 이름(config.js 의 BAND_PLAIN)으로 바꾸어 표시함.
 * 요일 유형은 평일과 주말·공휴일 두 가지이며, 설날·추석 연휴는 주말·공휴일로 판정함
 */
(function (B) {
  'use strict';
  const C = B.C, U = B.U, D = B.D, M = B.M, E = B.E, CH = B.CH;
  const $ = U.$, nf = U.nf, hm = U.hm;
  const st = {route: C.USER.route, site: C.USER.site, date: null, slot: C.USER.slot, dt: 'auto', gr: 'none'};
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const NEAR = C.USER.nearSlots || 4;

  /* 날짜의 요일 유형 판정 : 명절 연휴·공휴일·주말은 주말·공휴일, 그 밖은 평일
   * 공휴일 목록이 수록된 연도는 목록을, 그 밖의 연도는 양력 고정 공휴일만 적용함 */
  function dayInfo(str) {
    const d = new Date(str + 'T00:00:00'), wd = d.getDay();
    const covered = C.HOLIDAY_YEARS.includes(d.getFullYear());
    const info = {wd: WD[wd], covered, name: ''};
    const holiday = covered ? C.HOLIDAYS[str] : C.FIXED_HOLIDAYS[str.slice(5)];
    if (covered && C.MYEONGJEOL[str]) return Object.assign(info, {dt: '주말·공휴일', name: C.MYEONGJEOL[str], festive: true});
    if (holiday) return Object.assign(info, {dt: '주말·공휴일', name: holiday});
    if (wd === 0 || wd === 6) return Object.assign(info, {dt: '주말·공휴일'});
    return Object.assign(info, {dt: '평일'});
  }
  B.dayInfo = dayInfo;   // 실시간판 화면에서도 같은 판정을 씀

  /* 표기 도구 */
  const plain = b => (C.BAND_PLAIN && C.BAND_PLAIN[b]) || b;
  const lvCell = b => '<span class="band-cell"><i style="background:' + C.BAND_COLOR[b] + '"></i>' + plain(b) + '</span>';
  const pct = v => nf(Math.min(v, 9.99) * 100, 0) + '%';
  /* 예측 평균 대기시간 표기 : 30분 이상은 대기 구간 경계로만 표시함(포화에 가까울수록 산정값이 급격히 커져 수치 자체의 의미가 작음) */
  const wText = w => (!isFinite(w) ? '계속 증가' : w < 1 ? '1분 미만' : w >= 30 ? '30분 이상' : nf(w, 1) + '분');
  const dateText = str => { const d = new Date(str + 'T00:00:00'); return d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.(' + WD[d.getDay()] + ')'; };
  const slotText = i => hm(i) + '~' + hm((i + 1) % 48);
  /* 받침 유무에 따른 조사 선택(마지막 글자가 한글이 아니면 받침 없음으로 봄) */
  const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return c >= 0 && c <= 11171 && c % 28 ? a : b; };
  /* 평균 충전 중 기수 표기 */
  const inUseText = (o, c) => (o >= 1 ? c + '기 모두' : o * c < 0.5 ? '1기 미만' : '약 ' + Math.round(o * c) + '기');
  const clampDate = s => (s < C.USER.dateMin ? C.USER.dateMin : s > C.USER.dateMax ? C.USER.dateMax : s);
  const periodText = () => (window.BAAS_CHARGER_STATE ? U.periodText(window.BAAS_CHARGER_STATE.period) : D.meta.period.replace(/\(.*$/, ''));

  /* 시간대별 예측 이용률(48칸)과 평균 대기시간 */
  function predict(site, dt, month, g) {
    const k = M.SI[String(month)] / M.baseSI * (1 + g);
    return site.prof[dt].map(v => v * k);
  }
  const waitOf = (site, occ) => E.wq(site.c, M.ES, occ * site.c / M.ES, M.MG);
  const byName = (a, b) => a.name.localeCompare(b.name, 'ko');
  const sitesOf = route => D.sites.filter(s => s.route === route).sort(byName);

  function fillSites() {
    const list = sitesOf(st.route);
    if (!list.find(s => s.name === st.site)) st.site = list[0].name;
    U.options($('#u-site'), list.map(s => ({v: s.name, t: s.name + ' (' + s.dir + ')'})), st.site);
  }

  /* 날짜 바로가기 : 오늘, 내일, 이번 토요일, 이번 일요일 */
  function quickDates() {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    const add = n => { const d = new Date(t); d.setDate(d.getDate() + n); return U.ds(d); };
    const wd = t.getDay();
    return [['오늘', add(0)], ['내일', add(1)], ['이번 토요일', add((6 - wd + 7) % 7)], ['이번 일요일', add((7 - wd) % 7)]]
      .filter(q => q[1] >= C.USER.dateMin && q[1] <= C.USER.dateMax);
  }

  /* 이름으로 찾은 휴게소 적용 */
  function pickSite(name) {
    const s = D.sites.find(x => x.name === name);
    if (!s) return false;
    st.route = s.route;
    st.site = s.name;
    $('#u-route').value = s.route;
    fillSites();
    $('#u-find').value = '';
    $('#u-find-msg').textContent = s.name + '(' + s.route + ' ' + s.dir + ')' + josa(s.name, '을', '를') + ' 선택함';
    render();
    return true;
  }

  function init() {
    const routes = Array.from(new Set(D.sites.map(s => s.route))).sort((a, b) => a.localeCompare(b, 'ko'));
    U.options($('#u-route'), routes.map(r => ({v: r, t: r})), st.route);
    fillSites();
    $('#u-find-list').innerHTML = D.sites.slice().sort(byName).map(s => '<option value="' + s.name + '">' + s.route + ' ' + s.dir + '</option>').join('');
    let today = U.ds(new Date());
    if (today < C.USER.dateMin || today > C.USER.dateMax) today = C.USER.dateFallback;
    st.date = today;
    const di = $('#u-date');
    di.min = C.USER.dateMin;
    di.max = C.USER.dateMax;
    di.value = today;
    U.options($('#u-time'), Array.from({length: 48}, (_, i) => ({v: i, t: hm(i) + ' ~ ' + hm((i + 1) % 48)})), st.slot);
    $('#u-qd').innerHTML = quickDates().map(q => '<button type="button" class="chip" data-d="' + q[1] + '" title="' + dateText(q[1]) + '">' + q[0] + '</button>').join('');

    const find = $('#u-find');
    find.addEventListener('input', () => pickSite(find.value.trim()));
    find.addEventListener('change', () => {
      const q = find.value.trim();
      if (!q || pickSite(q)) return;
      const hit = D.sites.filter(s => s.name.includes(q));
      if (hit.length === 1) { pickSite(hit[0].name); return; }
      $('#u-find-msg').textContent = hit.length ? '「' + q + '」' + josa(q, '이', '가') + ' 들어간 휴게소가 ' + hit.length + '개소임. 입력란 아래 목록에서 하나를 고름'
        : '「' + q + '」에 해당하는 휴게소가 없음. 노선과 휴게소 목록에서 고를 수 있음';
    });
    $('#u-route').addEventListener('change', e => { st.route = e.target.value; fillSites(); render(); });
    $('#u-site').addEventListener('change', e => { st.site = e.target.value; render(); });
    di.addEventListener('change', e => { if (e.target.value) { st.date = clampDate(e.target.value); render(); } });
    $('#u-time').addEventListener('change', e => { st.slot = +e.target.value; render(); });
    $('#u-qd').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      st.date = b.dataset.d;
      di.value = st.date;
      render();
    });
    $('#u-now').addEventListener('click', () => {
      const n = new Date();
      st.date = clampDate(U.ds(n));
      st.slot = n.getHours() * 2 + (n.getMinutes() >= 30 ? 1 : 0);
      di.value = st.date;
      $('#u-time').value = st.slot;
      render();
    });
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
    const sl = st.slot, o = occ[sl], w = waits[sl], b = bands[sl];
    const dayTxt = info.wd + '요일' + (info.name ? ', ' + info.name : '');

    U.$$('#u-qd .chip').forEach(x => x.classList.toggle('on', x.dataset.d === st.date));

    /* 2단계 안내 : 방문일에 적용하는 요일 유형 */
    let dl = dateText(st.date) + (info.name ? ' ' + info.name : '') + josa(info.name || info.wd, '은', '는') + ' ';
    if (st.dt !== 'auto') dl += '세부 설정에서 지정한 ' + dt + ' 이용 형태로 예측함';
    else if (info.festive) dl += '명절 연휴는 주말·공휴일 이용 형태로 예측함';
    else dl += dt + ' 이용 형태로 예측함';
    if (st.dt === 'auto' && !info.covered) dl += '. 공휴일 목록이 없는 연도이므로 양력 고정 공휴일만 반영하며 설날·추석과 대체공휴일은 반영하지 않음';
    $('#u-dayline').textContent = dl;

    /* 세부 설정 안내 */
    let note = st.dt === 'auto' ? '자동 판정 결과는 ' + dt + '(' + dayTxt + ')임' : '방문일의 자동 판정 결과(' + info.dt + ')와 관계없이 ' + dt + ' 이용 형태를 적용함';
    const wg = info.dt === '주말·공휴일' && info.wd !== '토' && info.wd !== '일' ? '공휴일' : info.wd;
    const wk = D.weekday && D.weekday.rows.find(r => r.요일 === wg);
    if (wk && wk.유형 === dt) note += '. 참고로 관측 기간 전국 ' + (wg === '공휴일' ? '공휴일' : wg + '요일') + ' 일평균 충전 건수는 ' + dt + ' 평균보다 ' +
      nf(Math.abs(wk.유형대비) * 100, 1) + '% ' + (wk.유형대비 >= 0 ? '많았음' : '적었음');
    $('#u-dtinfo').textContent = note;
    if (st.gr === 'none') $('#u-grinfo').textContent = '관측 기간과 같은 전기차 보급 수준으로 예측함';
    else if (ym <= D.forecast.base.ym) $('#u-grinfo').textContent = '전망 기준 시점(' + U.ymLabel(D.forecast.base.ym) + ') 이전이므로 증가분을 적용하지 않음';
    else {
      const at = (bd, k) => E.fcAt(D, st.gr, bd, ym, k);
      $('#u-grinfo').textContent = U.ymLabel(ym) + ' ' + st.gr + ' 전망의 전기차 등록대수는 ' + B.rangeText(at('하한', 'ev'), at('상한', 'ev'), v => U.man(v)) + '만 대, 관측 기간 대비 휴게소 충전 수요는 ' +
        B.rangeText(at('하한', 'mult'), at('상한', 'mult'), v => nf(v, 2)) + '배이며, 예측에는 하한과 상한의 평균인 ' + nf(1 + g, 2) + '배를 적용함';
    }

    /* 가장 붐비는 시각과 앞뒤 비교 범위에서 가장 한산한 시각 */
    let pk = 0, best = sl;
    occ.forEach((v, i) => { if (v > occ[pk]) pk = i; });
    for (let i = Math.max(0, sl - NEAR); i <= Math.min(47, sl + NEAR); i++) {
      if (waits[i] < waits[best] - 1e-9 || (!(Math.abs(waits[i] - waits[best]) > 1e-9) && occ[i] < occ[best])) best = i;
    }

    /* 같은 노선·방향의 인근 휴게소(같은 방문 시각) */
    const sameDir = s => s.dir === site.dir || s.dir === '양방향' || site.dir === '양방향';
    const alts = D.sites.filter(s => s !== site && s.route === site.route && sameDir(s))
      .map(s => ({s, km: E.haversine(site, s)})).filter(a => a.km <= C.USER.altMaxKm).sort((x, y) => x.km - y.km).slice(0, C.USER.altMaxCount)
      .map(a => { const ao = predict(a.s, dt, month, g)[sl], aw = waitOf(a.s, ao); return Object.assign(a, {o: ao, w: aw, b: E.band(aw)}); });

    /* 결과 요약 */
    const crit = b === '처리 불가';
    let s1 = '<b>' + dateText(st.date) + ' ' + hm(sl) + '</b>에 방문하면 ';
    if (crit) s1 += '급속충전기 ' + site.c + '기가 모두 충전 중이고 충전 수요가 처리 능력을 넘어 대기가 계속 늘어날 것으로 예측됨.';
    else if (o * site.c < 0.5) s1 += '급속충전기 ' + site.c + '기 가운데 충전 중인 충전기는 평균 1기 미만이고, 예측 평균 대기시간은 ' + wText(w) + '임.';
    else if (Math.round(o * site.c) >= site.c) s1 += (site.c === 1 ? '급속충전기 1기의 예측 이용률이 ' + pct(o) + '로 대부분의 시간 동안 충전 중이고'
      : '급속충전기 ' + site.c + '기가 거의 모두 충전 중이고(예측 이용률 ' + pct(o) + ')') + ', 예측 평균 대기시간은 ' + wText(w) + '임.';
    else s1 += '급속충전기 ' + site.c + '기 가운데 평균 약 ' + Math.round(o * site.c) + '기가 충전 중이고, 예측 평균 대기시간은 ' + wText(w) + '임.';
    let s2;
    if (b === '5분 미만') s2 = w < 1 ? '이 시각에는 충전 대기가 거의 없을 것으로 예측됨.' : '이 시각에는 짧은 충전 대기가 생길 수 있음.';
    else {
      /* 대기가 더 짧게 예측되는 시각과 인근 휴게소를 안내함(표기상 같은 값이면 안내하지 않음) */
      const opt = [];
      if (best !== sl && waits[best] < w && wText(waits[best]) !== wText(w)) {
        const wb = wText(waits[best]);
        opt.push('같은 날 ' + hm(best) + '에 방문하면 예측 평균 대기시간이 ' + wb + '(' + plain(bands[best]) + ')' + josa(wb, '으로', '로') + ' 줄어듦.');
      }
      const ba = alts.filter(a => a.w < w && wText(a.w) !== wText(w)).sort((x, y) => x.w - y.w || x.km - y.km)[0];
      if (ba) opt.push('같은 시각 인근 ' + ba.s.name + '(직선거리 ' + nf(ba.km, 0) + 'km)' + josa(ba.s.name, '은', '는') + ' 예측 평균 대기시간이 ' + wText(ba.w) + '(' + plain(ba.b) + ')임.');
      s2 = (crit ? '다른 시각이나 휴게소를 이용하는 것이 바람직함. ' : '충전 대기가 예상되는 시각임. ') +
        (opt.length ? opt.join(' ') : '앞뒤 ' + NEAR / 2 + '시간과 인근 휴게소 가운데 예측 평균 대기시간이 이보다 짧은 곳은 없음.');
    }
    const ex = [];
    if (st.dt !== 'auto' || st.gr !== 'none') {
      ex.push('세부 설정 적용 사항은 ' + [st.dt !== 'auto' ? '요일 유형 ' + st.dt : '', st.gr !== 'none' ? '전기차 증가 ' + st.gr + ' 전망' : ''].filter(Boolean).join(', ') + '임.');
    }
    const y1 = Math.floor(D.forecast.base.ym / 100) + 1;
    if (st.gr === 'none' && d.getFullYear() >= y1) ex.push(y1 + '년 이후 날짜는 전기차 증가로 실제 혼잡이 이 예측보다 클 수 있으므로, 세부 설정의 전기차 증가 반영 결과를 함께 확인하는 것이 좋음.');
    if (info.festive && st.dt === 'auto') ex.push('명절 연휴는 실제 충전 수요가 주말·공휴일보다 많았던 기간이므로 이 예측보다 혼잡할 수 있음.');
    const sum = $('#u-sum');
    sum.style.setProperty('--lv', C.BAND_COLOR[b]);
    sum.innerHTML = '<div class="u-lv' + (crit ? ' crit' : '') + '"><span>방문 시각 혼잡 수준</span><b>' + plain(b) + '</b><small>예측 평균 대기 ' + wText(w) + '</small></div>' +
      '<div class="u-sum-b"><div class="u-sum-h">' + site.name + '<small>' + site.route + ' ' + site.dir + ' · 급속충전기 ' + site.c + '기</small></div>' +
      '<p>' + s1 + '</p><p>' + s2 + '</p>' + ex.map(x => '<p class="u-sum-x">' + x + '</p>').join('') +
      '<div class="u-sum-f">' + (B.liveSelect ? '<button type="button" class="btn" id="u-golive">실시간 현황에서 이 휴게소의 현재 상태 보기</button>' : '') +
      '<span class="hint">이 결과는 관측 기간의 이용 형태로 계산한 예측이며 현재 상태가 아님. 출발 직전에는 현재 상태를 함께 확인함</span></div></div>';
    const gl = $('#u-golive');
    if (gl) gl.addEventListener('click', () => B.liveSelect(site.name));

    /* 핵심 지표 */
    $('#u-kpi').innerHTML =
      U.kpi('충전 중 충전기(예측)', o >= 1 ? nf(site.c) : o * site.c < 0.5 ? '1 미만' : '약 ' + Math.round(o * site.c), '/ ' + site.c + '기', '예측 이용률 ' + pct(o) + (o >= 1 ? ', 수요가 충전기 수를 넘음' : '')) +
      U.kpi('예측 평균 대기시간', !isFinite(w) ? '계속 증가' : w < 1 ? '1분 미만' : w >= 30 ? '30분 이상' : nf(w, 1), isFinite(w) && w >= 1 && w < 30 ? '분' : '', '대기 구간 ' + b + ' · ' + plain(b), true) +
      U.kpi('이날 가장 붐비는 시각', hm(pk), '', '예측 이용률 ' + pct(occ[pk]) + ' · ' + plain(bands[pk])) +
      U.kpi('앞뒤 ' + NEAR / 2 + '시간 중 가장 한산한 시각', hm(best), '', best === sl ? '선택한 시각이 가장 한산함' : '예측 이용률 ' + pct(occ[best]) + ' · ' + plain(bands[best]));

    /* 시간대별 예측 이용률과 혼잡 수준 */
    $('#u-title').textContent = '시간대별 예측 이용률과 혼잡 수준';
    $('#u-cap').textContent = site.name + ', ' + dateText(st.date) + ', ' + dt + ' 이용 형태 적용. 그림 위에 마우스를 올리면 시각별 값이 보이고, 누르면 그 시각으로 방문 시각이 바뀜';
    $('#u-lg').innerHTML = U.legend([{label: '선택 휴게소 예측 이용률', color: C.COLOR.main, type: 'line'}, {label: '전국 휴게소 평균', color: C.COLOR.ref, type: 'line'}]);
    $('#u-strip-lg').innerHTML = '<span>혼잡 수준(예측 평균 대기시간)</span>' +
      U.legend(C.BANDS.map(x => ({label: plain(x) + '(' + (x === '처리 불가' ? '대기 계속 증가' : x) + ')', color: C.BAND_COLOR[x]})));
    const xs = Array.from({length: 48}, (_, i) => i);
    /* 세로축 : 예측 이용률이 높지 않으면 그 범위에 맞춰 그리고, 90%를 넘으면 모든 충전기 충전 중(100%) 기준선이 보이게 함 */
    const top = Math.max(Math.max.apply(null, occ), Math.max.apply(null, nat)) * 1.15, full = top >= 0.9;
    CH.line($('#u-chart'), {
      x: xs, xDomain: [-0.5, 47.5], yDomain: [0, U.niceMax(full ? Math.max(1.05, top) : Math.max(0.2, top))],
      yFmt: v => nf(v * 100) + '%', height: st.chartH || C.USER.chartHeight || 290, margin: {b: 30},
      xTicks: [0, 6, 12, 18, 24, 30, 36, 42].map(i => ({v: i, label: hm(i)})),
      hlines: full ? [{y: 1, label: '모든 충전기 충전 중(이용률 100%)', color: C.COLOR.critical}] : [],
      vlines: [{x: sl, label: '방문 예정 ' + hm(sl), color: C.COLOR.navy, dash: '4 3', dy: 12}],
      series: [{name: '선택 휴게소', color: C.COLOR.main, y: occ, area: true, width: 2.2}, {name: '전국 평균', color: C.COLOR.ref, y: nat, width: 1.5}],
      strip: {cells: bands.map(x => C.BAND_COLOR[x]), label: '혼잡 수준'},
      tip: i => U.tipHTML(slotText(i) + (i === sl ? ' (방문 예정)' : ''), [['선택 휴게소 예측 이용률', pct(occ[i]), C.COLOR.main],
        ['충전 중 충전기(예측)', inUseText(occ[i], site.c) + ' / ' + site.c + '기'], ['전국 휴게소 평균', U.pc(nat[i]), C.COLOR.ref],
        ['예측 평균 대기시간', wText(waits[i])], ['혼잡 수준', plain(bands[i]), C.BAND_COLOR[bands[i]]]]),
      onPick: i => { st.slot = i; $('#u-time').value = i; render(); }
    });

    /* 인근 휴게소 비교 */
    const row = (s, km, ao, aw, self) => '<tr' + (self ? ' class="sel"' : '') + ' data-n="' + s.name + '"><td class="l">' + s.name + (self ? ' (선택)' : '') + '</td><td>' + (self ? '' : nf(km, 0)) +
      '</td><td>' + s.c + '</td><td>' + pct(ao) + '</td><td>' + wText(aw) + '</td><td class="l">' + lvCell(E.band(aw)) + '</td></tr>';
    $('#u-alt-cap').textContent = hm(sl) + ' 방문 기준. 같은 노선·방향에서 직선거리 ' + C.USER.altMaxKm + 'km 이내인 휴게소를 가까운 순으로 최대 ' + C.USER.altMaxCount +
      '개소 표시함. 직선거리는 진행 방향의 앞뒤를 구분하지 않으며, 행을 누르면 그 휴게소로 바뀜';
    $('#u-alt').innerHTML = U.table(['휴게소', '직선거리(km)', '충전기(기)', '예측 이용률', '예측 평균 대기시간', '혼잡 수준'],
      [row(site, 0, o, w, true)].concat(alts.length ? alts.map(a => row(a.s, a.km, a.o, a.w, false)) : ['<tr><td class="l" colspan="6">조건에 맞는 인근 휴게소가 없음</td></tr>']));
    U.$$('#u-alt tbody tr[data-n]').forEach(tr => tr.addEventListener('click', () => {
      if (tr.dataset.n === st.site) return;
      st.site = tr.dataset.n;
      fillSites();
      render();
    }));

    siteInfo(site);
    guide(month, mul, g);

    /* 그림 높이를 왼쪽 열(예측 조건, 충전기 정보)에 맞춰 두 열 아래 빈 칸을 줄임. 최대 높이는 config.js 의 USER.chartMaxHeight */
    const base0 = C.USER.chartHeight || 290, ch = U.fitRow($('#p-user .g-side'), $('#u-chart'), base0);
    const want = ch ? Math.min(ch, C.USER.chartMaxHeight || 480) : null;
    if (want && want !== (st.chartH || base0)) { st.chartH = want; render(); }
  }

  /* 휴게소 충전기 정보 : 방문 조건과 관계없는 관측 기간 실적 */
  function siteInfo(site) {
    const sm = B.chargerSummary(site.name);
    const pk = dt => {
      const p = site.prof[dt], v = p.filter(x => x != null && isFinite(x)), m = Math.max.apply(null, v);
      return hm(p.indexOf(m)) + '(이용률 ' + U.pc(m) + ')';
    };
    const rows = [
      ['노선·방향', site.route + ' ' + site.dir],
      ['급속충전기', '<b>' + site.c + '기</b>' + (sm ? '<br><span class="sub">' + sm.typeText + (sm.kwText ? ', 출력 ' + sm.kwText : '') + '</span>' : '')],
      ['평균 이용률', '<b>' + U.pc(site.y) + '</b><br><span class="sub">평일 ' + U.pc(site.yDt['평일']) + ', 주말·공휴일 ' + U.pc(site.yDt['주말·공휴일']) + '</span>'],
      ['가장 붐빈 시각', '평일 ' + pk('평일') + '<br>주말·공휴일 ' + pk('주말·공휴일')],
      ['점검·통신 이상', sm && sm.share[2] != null ? U.pc(sm.share[2] + sm.share[3]) + '<br><span class="sub">점검·운영 중지 ' + U.pc(sm.share[2]) +
        ', 통신 이상·상태 미확인 ' + U.pc(sm.share[3]) + '</span>' : '']
    ];
    $('#u-info').innerHTML = rows.filter(x => x[1]).map(x => '<tr><th>' + x[0] + '</th><td>' + x[1] + '</td></tr>').join('');
    /* 평균 이용률은 충전기별 이용률의 평균(과업 분석의 휴게소 이용률)이고, 시간대별 예측은 회차마다 응답한 충전기 가운데 충전 중인 비율의 평균임.
     * 관측 회차의 일부에만 응답한 충전기가 있는 휴게소는 두 값이 1%p 이상 다를 수 있으므로 그때만 따로 밝힘 */
    const sm2 = dt => site.prof[dt].reduce((a, b) => a + b, 0) / site.prof[dt].length;
    const gap = Math.max.apply(null, C.DAYTYPES.map(dt => Math.abs(sm2(dt) - site.yDt[dt])));
    $('#u-info-note').textContent = '관측 기간(' + periodText() + ')의 실적임. 평균 이용률은 충전기별로 충전 중이었던 회차의 비율을 평균한 값이며, 점검·통신 이상은 관측 회차 가운데 ' +
      '점검·운영 중지 또는 통신 이상·상태 미확인으로 기록된 비율(충전기 평균)임' +
      (gap >= 0.01 ? '. 이 휴게소는 관측 회차의 일부에만 응답한 충전기가 있어, 시간대별 예측의 기준인 회차별 이용률(응답 충전기 가운데 충전 중인 비율)의 평균이 평일 ' +
        U.pc(sm2('평일')) + ', 주말·공휴일 ' + U.pc(sm2('주말·공휴일')) + '로 위 평균 이용률과 다름' : '');
  }

  /* 예측값을 볼 때 유의할 점 */
  function guide(month, mul, g) {
    const v = D.valid, f = D.festive, sp = t => String(t).replace(/(\d)\.(?=\d)/g, '$1. ');
    const items = [
      '이 화면의 값은 현재 상태가 아니라 관측 기간(' + periodText() + ')에 휴게소별로 수집된 요일·시각별 충전기 이용 형태에 방문 월의 계절 차이를 반영한 예측값임. ' +
        '출발 직전의 상태는 실시간 현황 탭에서 확인함.',
      '예측 이용률은 급속충전기 가운데 충전 중인 충전기의 비율이며, 예측 평균 대기시간은 충전기 수와 충전기 1회 평균 점유시간(약 ' + nf(M.ES, 0) +
        '분)을 적용한 M/G/c 대기행렬 모형의 산정값임.',
      '혼잡 수준은 예측 평균 대기시간에 따라 원활(5분 미만), 다소 혼잡(5~10분), 혼잡(10~30분), 매우 혼잡(30분 이상), 수용 초과(충전 수요가 처리 능력을 넘어 대기가 계속 늘어나는 상태)로 구분함.',
      month + '월(' + E.seasonOf(month) + ')의 이용률은 계절지수에 따라 관측 기간 평균의 ' + nf(mul, 2) + '배로 반영함' +
        (g !== 0 ? '. 전기차 증가 전망에 따른 ' + nf(1 + g, 2) + '배를 추가로 적용함' : '') + '.',
      sp(v.학습기간) + ' 자료로 ' + sp(v.검증기간) + '의 휴게소·요일 유형·시각별 이용률을 예측한 결과 평균 절대 오차는 ' + nf(v.MAE_계절환산 * 100, 1) +
        '%p로, 휴게소 평균 이용률을 일괄 적용한 경우(' + nf(v.MAE_휴게소평균 * 100, 1) + '%p)보다 작았음.'
    ];
    if (f && f.주말공휴일평균) items.push('명절 연휴는 주말·공휴일 이용 형태로 예측함. 관측 기간 명절 연휴 ' + f.일수 + '일의 전국 일평균 충전 건수는 주말·공휴일 평균보다 ' +
      nf((f.일평균세션 / f.주말공휴일평균 - 1) * 100, 0) + '% 많았으므로 명절 연휴의 실제 혼잡은 예측보다 클 수 있음. 충전기 고장·점검이나 교통사고 등 관측 기간과 다른 상황에서도 실제 대기는 달라질 수 있음.');
    $('#u-note').innerHTML = items.map(x => '<li>' + x + '</li>').join('');
  }

  B.pages['p-user'] = {init, render};
})(window.BAAS);
