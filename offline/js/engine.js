/* ex-BaaS 통합 플랫폼 계산 엔진
 *
 * 과업 분석(플러그인 충전기와 교환소의 혼합 확충)의 대기행렬 식과 판정 규칙을 옮긴 파일임.
 * 계산 상수와 휴게소 자료는 자료 파일(data/data.js)에서 읽고, 화면에서 바꾸는 값은 시나리오 조건뿐임.
 * 이 파일의 식을 고친 뒤에는 tools/verify_engine.js 로 기준 산출값 재현 여부를 확인해야 함.
 *
 * 주요 함수
 *   wq(c, s, lam, mg)            M/G/c 근사 평균 대기(분)
 *   needServers(lam, s, mg, w)   평균 대기가 w분 이하가 되는 최소 설비 수
 *   needBatteries(...)           교환 배터리 최소 수량
 *   siteLambda(D, site, opt)     휴게소 첨두 도착률(대/분)
 *   evaluate(D, opt)             전 휴게소 산정과 전국 집계
 *   fcAt(D, scen, bound, ym, key) 시나리오별 수요 전망값(등록대수, 수요 배수, 교환 비율)
 */
(function (root) {
  'use strict';

  function erlangB(c, a) {
    let b = 1.0;
    for (let k = 1; k <= c; k++) b = a * b / (k + a * b);
    return b;
  }

  /* M/G/c 근사 평균 대기(분). lam 은 대/분, s 는 평균 점유시간(분), mg 는 (1+CV²)/2 */
  function wq(c, s, lam, mg) {
    if (lam <= 0) return 0;
    const a = lam * s;
    if (c <= a) return Infinity;
    const b = erlangB(c, a);
    const cc = c * b / (c - a * (1 - b));
    return cc * s / (c - a) * mg;
  }

  function needServers(lam, s, mg, wmax) {
    if (lam <= 0) return 0;
    let c = Math.max(1, Math.floor(lam * s) + 1);
    while (wq(c, s, lam, mg) > wmax) c++;
    return c;
  }

  /* 하루 도착 가중 Erlang 손실 확률이 1 - sl 이하가 되는 최소 배터리 수
   * 시간대별 Erlang B 값을 S 증가에 따라 점화식으로 갱신하여 계산량을 줄임(결과는 직접 계산과 동일) */
  function needBatteries(lamPk, prof, r, sl) {
    if (lamPk <= 0) return 0;
    let pmax = 0;
    for (const p of prof) if (p > pmax) pmax = p;
    const lt = prof.map(p => lamPk * p / pmax);
    const at = lt.map(l => l * r);
    const lsum = lt.reduce((x, y) => x + y, 0);
    let S = Math.max(1, Math.ceil(Math.max(...at)));
    const B = at.map(a => erlangB(S, a));
    for (;;) {
      let loss = 0;
      for (let i = 0; i < lt.length; i++) loss += lt[i] * B[i];
      if (loss / lsum <= 1 - sl) return S;
      S++;
      for (let i = 0; i < B.length; i++) B[i] = at[i] * B[i] / (S + at[i] * B[i]);
    }
  }

  function band(w) {
    if (!isFinite(w)) return '처리 불가';
    if (w < 5) return '5분 미만';
    if (w < 10) return '5~10분';
    if (w < 30) return '10~30분';
    return '30분 이상';
  }

  /* 휴게소별 첨두 도착률(대/분)
   * dayType : 'all'(관측 기간 전체 평균) 또는 요일 유형(평일, 주말·공휴일)
   * month   : null 이면 계절 첨두(겨울, 전국 계절지수 ÷ 관측 기간 지수), 숫자면 그 달이 속한 계절의 계절지수
   * 계절지수는 전국 계절 고정 지수(연평균 = 1)를 모든 휴게소에 같게 적용함 */
  function siteLambda(D, site, opt) {
    const M = D.model;
    const g = opt.growth || 0;
    if (opt.dayType === 'all' && (opt.month == null)) return site.lam0 * (1 + g);
    const y = opt.dayType === 'all' ? site.y : site.yDt[opt.dayType];
    const pf = opt.dayType === 'all' ? M.PF : M.PFdt[opt.dayType];
    const sm = opt.month == null ? site.seasonMul : M.SI[String(opt.month)] / M.baseSI;
    if (y == null) return 0;
    return y * sm * pf * site.c / M.ES * (1 + g);
  }

  function seasonOf(month) {
    if ([12, 1, 2].includes(month)) return '겨울';
    if ([3, 4, 5].includes(month)) return '봄';
    if ([6, 7, 8].includes(month)) return '여름';
    return '가을';
  }

  function swapRatio(D, site, opt) {
    if (opt.swapMode === 'uniform') return opt.swapUniform;
    /* 'scenario' 는 계산 재현 검증용 기준 조건(계절별 교환 비율)이며 화면의 수요 전망에는 쓰지 않음 */
    const season = opt.month == null ? site.peakSeason : seasonOf(opt.month);
    const hit = D.ref.swap.season.find(r => r.시나리오 === opt.swapScen && r.계절 === season);
    return hit ? hit.교환비율 : 0;
  }

  /* 시나리오 평가 : 정책 목표형(기본) 또는 교환 수요가 있는 모든 휴게소에 교환소 배치
   * opt = {growth, dayType, month, wmax, swapMode, swapScen, swapUniform, rule, th} */
  function evaluate(D, opt) {
    const M = D.model;
    const ES = M.ES, MG = M.MG, wmax = opt.wmax;
    const prof = opt.dayType === 'all' ? M.profAll : M.profDt[opt.dayType];
    const rows = [];
    const agg = {n: 0, waitOver: 0, over30: 0, infeasible: 0, problem: 0, chargers: 0, needPlug: 0, addPlug: 0,
      bss: 0, bays: 0, batteries: 0, addMixed: 0, replaced: 0, arr: 0, swapServed: 0, powerMixed: 0, powerPlug: 0};
    for (const s of D.sites) {
      const lam = siteLambda(D, s, opt);
      const c0 = s.c;
      const W = wq(c0, ES, lam, MG);
      const base = Math.max(c0, needServers(lam, ES, MG, wmax)) - c0;
      const sr = swapRatio(D, s, opt);
      const lsH = lam * sr * 60;
      let useBss;
      if (opt.rule === 'all') useBss = lsH > 0 && lam > 0;
      else useBss = lsH >= opt.th && lam > 0 && base > 0;
      let ap = base, k = 0, nb = 0, slots = 0;
      if (useBss) {
        const lp = lam * (1 - sr), ls = lam * sr;
        ap = Math.max(c0, needServers(lp, ES, MG, wmax)) - c0;
        k = needServers(ls, M.S_SW, MG, wmax);
        nb = needBatteries(ls, prof, M.R_MIN, M.SL);
        slots = Math.min(nb, Math.ceil(ls * M.R_MIN));
      }
      const r = {site: s, lam, lamH: lam * 60, W, band: band(W), base, need: c0 + base, swapRatio: sr, swapH: lsH,
        bss: useBss, addMixed: ap, bays: k, batteries: nb, slots,
        powerMixed: ap * s.kw + slots * M.KW_SLOT, powerPlug: base * s.kw};
      rows.push(r);
      agg.n++;
      agg.chargers += c0;
      if (W >= wmax) agg.waitOver++;
      if (isFinite(W) && W >= 30) agg.over30++;
      if (!isFinite(W)) agg.infeasible++;
      if (!isFinite(W) || W >= 30) agg.problem++;
      agg.needPlug += c0 + base;
      agg.addPlug += base;
      agg.addMixed += ap;
      if (useBss) { agg.bss++; agg.bays += k; agg.batteries += nb; agg.swapServed += lsH; }
      agg.arr += lam * 60;
      agg.powerMixed += r.powerMixed;
      agg.powerPlug += r.powerPlug;
    }
    agg.replaced = agg.addPlug - agg.addMixed;
    agg.swapShare = agg.arr > 0 ? agg.swapServed / agg.arr : 0;
    return {rows, agg};
  }

  /* 수요 전망값 : 시나리오(보수, 중립, 긍정)와 범위(하한, 상한)의 연말 값을 월 단위로 선형 보간함
   * key  'ev' 전기차 등록대수(대), 'mult' 관측 기간 대비 휴게소 이용 배수, 'swap' 교환 비율, 'swapVeh' 교체형 전기차(대)
   * 기준 시점 이전은 기준값(등록대수는 기준 시점 실적, 배수 1, 교환 0)을 돌려주고, 전망 기간 이후는 마지막 연도 값을 유지함 */
  function fcAt(D, scen, bound, ym, key) {
    const F = D.forecast, a = F.scen[scen][bound][key];
    const b0 = key === 'mult' ? 1 : key === 'ev' ? F.base.n : 0;
    const tb = Math.floor(F.base.ym / 100) + (F.base.ym % 100) / 12;
    const t = Math.floor(ym / 100) + (ym % 100) / 12;
    const t0 = F.years[0] + 1;                       // 첫 전망 연도의 연말
    if (t <= tb) return b0;
    if (t <= t0) return b0 + (a[0] - b0) * (t - tb) / (t0 - tb);
    const pos = t - t0, i = Math.floor(pos);
    if (i >= a.length - 1) return a[a.length - 1];
    return a[i] + (a[i + 1] - a[i]) * (pos - i);
  }

  function haversine(a, b) {
    const R = 6371, toR = Math.PI / 180;
    const dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }

  const E = {erlangB, wq, needServers, needBatteries, band, siteLambda, swapRatio, evaluate, fcAt,
    seasonOf, haversine};
  if (typeof module !== 'undefined') module.exports = E;
  root.BAAS_ENGINE = E;
})(typeof window !== 'undefined' ? window : globalThis);
