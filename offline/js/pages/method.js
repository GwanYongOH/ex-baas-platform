/* 화면 5. 방법 및 가정
 * 산정식, 적용 상수, 계산 재현 검증, 해석상 유의사항을 제시함.
 * 수치는 모두 자료 파일과 계산 엔진에서 읽어 표시하므로, 자료를 갱신하면 이 화면도 함께 갱신됨.
 */
(function (B) {
  'use strict';
  const C = B.C, U = B.U, D = B.D, M = B.M, E = B.E;
  const nf = U.nf, pc = U.pc;

  function init() {}

  const card = (h, body) => '<div class="card"><h3>' + h + '</h3>' + body + '</div>';
  const tbl = (head, rows) => '<div class="tbl-wrap"><table class="tbl">' + U.table(head, rows) + '</table></div>';

  /* 계산 엔진이 과업 분석의 기준 산출값을 재현하는지 확인 */
  function verify() {
    const base = D.ref.baseline.map(r => {
      const q = B.evaluate({growth: r.증가율}).agg;
      return {g: r.증가율, ref: [r.대기10분이상, r.처리불가, r.문제개소, r.증설], cal: [q.waitOver, q.infeasible, q.problem, q.addPlug]};
    });
    let ok = 0;
    for (const r of D.ref.policy) {
      const q = B.evaluate({growth: r.증가율, swapScen: r.시나리오, th: r.기준}).agg;
      if (q.bss === r.BSS개소 && q.bays === r.베이 && q.batteries === r.배터리 && q.addMixed === r.추가충전기_혼합 && q.addPlug === r.추가충전기_단독 &&
        Math.abs(q.powerMixed / 1000 - r.추가전력_혼합MW) < 0.051) ok++;
    }
    return {base, baseOk: base.every(c => c.ref.every((x, i) => x === c.cal[i])), polOk: ok, polN: D.ref.policy.length};
  }

  /* 요일 유형 안의 요일별 하루 이용 총량 차이 : 유형마다 평균과 가장 크게 다른 요일을 하나씩 제시함 */
  function wkLimit() {
    const rows = (D.weekday && D.weekday.rows) || [];
    const nm = r => (r.요일 === '공휴일' ? '공휴일' : r.요일 + '요일');
    const ps = ['평일', '주말·공휴일'].map(t => {
      const rs = rows.filter(r => r.유형 === t);
      return rs.length ? {t, r: rs.reduce((a, b) => (Math.abs(b.유형대비) > Math.abs(a.유형대비) ? b : a))} : null;
    }).filter(p => p && p.r.유형대비 !== 0);
    let s = '<li>요일은 평일과 주말·공휴일 두 유형으로 구분하여 시간대별 이용 형태를 적용하므로, 같은 유형 안의 요일별 하루 이용 총량 차이는 반영하지 않음';
    if (ps.length) {
      s += '. 관측 기간 ' + ps.map((p, i) => nm(p.r) + (i ? '은 ' : ' 일평균 충전은 ') + p.t + ' 평균보다 ' + nf(Math.abs(p.r.유형대비) * 100, 1) + '% ' +
        (p.r.유형대비 > 0 ? '많았' : '적었')).join('고, ') + '으므로, ' +
        ps.map(p => nm(p.r) + (ps.length > 1 && p !== ps[0] ? '은' : '의 예측 이용량은') + ' 실제보다 ' + (p.r.유형대비 > 0 ? '낮게' : '높게')).join(', ') + ' 나타날 수 있음';
    }
    return s + '</li>';
  }

  /* 첫 전망 연도 말의 이용 배수가 1보다 작은 시나리오 : 곡선이 최근 실적보다 낮게 지나는 경우를 자료에서 찾아 적음 */
  function lowStart() {
    const F = D.forecast, y0 = F.years[0], low = [];
    C.SCENARIOS.forEach(sc => C.BOUNDS.forEach(bd => { const v = F.scen[sc][bd].mult[0]; if (v < 1) low.push({k: sc + ' ' + bd, v}); }));
    if (!low.length) return '';
    const vs = low.map(r => r.v), all = low.length === C.SCENARIOS.length * C.BOUNDS.length;
    return '<li>' + (all ? '모든 시나리오' : low.map(r => r.k).join(', ')) + '에서 ' + y0 + '년 말의 이용 배수가 1보다 작게 나타남(' +
      nf(Math.min.apply(null, vs), 3) + (low.length > 1 ? '~' + nf(Math.max.apply(null, vs), 3) : '') + '배). 성장곡선은 ' + (y0 - 1) +
      '년 말까지의 연말 실적으로 적합하였으며, ' + y0 + '년 들어 승용 전기차 등록 증가가 이 추세보다 빨라 ' + y0 + '년 말 전망 등록대수가 기준 시점(' +
      U.ymLabel(F.base.ym) + ') 실적보다 낮거나 비슷하게 산정되기 때문임. 따라서 ' + y0 + '~' + (y0 + 1) + '년의 전망값은 실제 증가보다 낮게 나타날 수 있음</li>';
  }

  function render() {
    const v = D.valid, vr = verify(), yrs = C.POLICY.stageYears;
    /* 계절지수(연평균 = 1) : 자료 파일의 model.season, 없으면 달별 값에서 계절 대표 달을 읽음 */
    const SEA = M.season || {봄: M.SI['4'], 여름: M.SI['7'], 가을: M.SI['10'], 겨울: M.SI['1']};
    const FE = D.festive || null;
    const html = [];

    html.push(card('1. 분석 자료와 범위',
      '<p>고속도로 휴게소 급속충전기의 상태를 30분 간격으로 관측한 자료를 사용함. 관측 기간은 ' + D.meta.period + '이며, 분석 대상은 급속충전기가 설치된 휴게소 ' +
      nf(B.N_SITE) + '개소, 급속충전기 ' + nf(B.N_CH) + '기(' + D.meta.base + ' 현재)임.</p>' +
      '<p>휴게소 이용률은 관측 기간에 동시에 충전 중인 충전기 수의 평균을 현재 충전기 수로 나눈 값임. 관측 기간에 충전기가 새로 설치되거나 철거된 휴게소가 ' +
      nf(D.sites.filter(s => s.chgStock || s.from).length) + '개소이므로, 이용 수요는 각 회차에 설치되어 있던 충전기 전체로 구하고 공급은 현재 충전기 수로 두었음. ' +
      '전국 시간대별 이용률은 회차마다 응답한 충전기 가운데 충전 중인 충전기의 비율임. 요일 유형은 ' + D.daySummary.map(r => r.요일유형 + '(' + r.일수 + '일)').join(', ') + '로 구분함.</p>'));

    html.push(card('2. 첨두 도착률과 평균 대기',
      '<p>휴게소 i의 설계 첨두 도착률은 평균 이용률에 계절 보정 배수와 일중 첨두 배수를 곱하고, 충전기 수를 평균 점유시간으로 나누어 산정함.</p>' +
      '<div class="formula">λ<sub>i</sub> = ȳ<sub>i</sub> × (SI<sub>s</sub> / SI<sub>obs</sub>) × PF × c<sub>i</sub> / E[S] × (1 + g)</div>' +
      '<p>SI<sub>s</sub>는 휴게소 충전 이용의 계절지수(연평균 = 1)이며, 충전 이용 이력과 30분 관측 자료로 추정한 전국 계절 고정 지수를 모든 휴게소에 같게 적용함. ' +
      'SI<sub>obs</sub>는 관측 기간의 일수 가중 계절지수이며, 설계 기본값은 겨울 첨두(' + nf(SEA.겨울 / M.baseSI, 2) + '배)임.</p>' +
      '<p>평균 대기는 M/G/c 대기행렬 근사식으로 계산함. a = λE[S]는 제공 부하, C(c, a)는 Erlang C 확률, CV는 점유시간의 변동계수임.</p>' +
      '<div class="formula">W<sub>q</sub> = C(c, a) × E[S] / (c − a) × (1 + CV²) / 2</div>' +
      '<p>필요 충전기 수는 평균 대기가 허용 기준 이하가 되는 최소 충전기 수이며, 현행 충전기 수와의 차이를 증설 소요로 봄. 제공 부하가 충전기 수 이상이면 대기행렬이 정상 상태에 도달하지 않으므로 처리 불가로 판정함.</p>'));

    html.push(card('3. 충전·교환 혼합 확충',
      '<p>교환소는 현행 설비로 허용 대기를 넘어 증설이 필요하고, 첨두 교환 수요(첨두 도착률 × 교환 비율)가 배치 기준 이상인 휴게소에 배치함(정책 목표형).</p>' +
      '<ul class="dl"><li>플러그인 충전 수요 λ(1 − r)와 교환 수요 λr에 대하여 각각 필요 설비를 산정함</li>' +
      '<li>교환 베이는 교환 소요 ' + nf(M.S_SW, 1) + '분의 M/G/k 모형으로 허용 대기를 충족하는 최소 베이 수임</li>' +
      '<li>교환 배터리는 재충전 회전시간 ' + M.R_MIN + '분의 Erlang 손실모형에서 하루 도착 가중 교환 실패율이 ' + nf((1 - M.SL) * 100) + '% 이하가 되는 최소 수량임</li>' +
      '<li>추가 수전 용량은 추가 충전기 수 × 휴게소 평균 정격출력과 동시 충전 슬롯 수 × ' + M.KW_SLOT + 'kW의 합임</li></ul>'));

    /* 시나리오별 포화비율 범위와 단계 연도별 전망값 */
    const F = D.forecast, at = (sc, bd, y, k) => E.fcAt(D, sc, bd, y * 100 + 12, k);
    const defOf = (sc, bd) => F.def.find(r => r.시나리오 === sc && r.범위 === bd);
    const rng = (sc, y, k, fmt) => B.rangeText(at(sc, '하한', y, k), at(sc, '상한', y, k), fmt);

    html.push(card('4. 전기차 보급 전망 시나리오',
      '<p>전기차 등록대수는 차종별(승용, 승합, 화물) 등록 실적에 곰페르츠 성장곡선을 적합하여 전망함. 전체 등록 차량 중 전기차 비율이 장기적으로 도달하는 수준(포화비율)의 가정에 따라 보수, 중립, 긍정 시나리오로 구분하며, 각 시나리오는 포화비율의 하한과 상한에 해당하는 두 경로를 범위로 제시함.</p>' +
      '<p>휴게소 이용 횟수는 관측 기간의 전기차 1대당 이용 빈도(계절지수로 연평균 수준으로 환산한 값)가 장래에도 유지된다고 가정하고, 일반(승용·승합)과 화물의 등록대수에 각각의 1대당 이용 빈도를 곱하여 산정함. 전망 기준 시점은 ' +
      U.ymLabel(F.base.ym) + '(등록대수 ' + nf(F.base.n) + '대)임. 전망 등록대수는 승용·승합·화물의 합계로 특수차를 포함하지 않음' +
      (F.base.nAll ? '(같은 달 특수차 포함 합계 ' + nf(F.base.nAll) + '대). 정책가 모델 화면의 등록대수 실적선은 특수차를 포함한 국토교통부 등록현황 합계임.' : '.') + '</p>' +
      '<p class="hint">연도별 칸의 윗줄은 전기차 등록대수, 아랫줄은 관측 기준 대비 휴게소 이용 배수임.</p>' +
      tbl(['시나리오', '포화비율'].concat(yrs.map(y => y + '년 말')),
        C.SCENARIOS.map(sc => '<tr><td class="c nw">' + sc + '</td><td class="nw">' + nf(defOf(sc, '하한').포화비율 * 100, 1) + '~' + nf(defOf(sc, '상한').포화비율 * 100, 1) + '%</td>' +
          yrs.map(y => '<td class="nw">' + rng(sc, y, 'ev', v => U.man(v)) + '만 대<br>' + rng(sc, y, 'mult', v => nf(v, 2)) + '배</td>').join('') + '</tr>'))));

    html.push(card('5. 교체형 전기차와 교환 비율 전망',
      '<p>교체형 전기차는 서비스 도입 이후 새로 구매되는 전기차에서만 발생한다고 보고, 도입 연도 이후의 전기차 증가분과 말소 후 대체 구매에 교체형 구매 선택률을 곱하여 해마다 누적함. 구매 선택률은 설문 선택실험의 ' +
      nf(F.share * 100, 1) + '%이며, 보수와 중립 시나리오에서는 진술 응답의 가상편의를 고려하여 보정계수 1.35로 나눈 값을 적용함.</p>' +
      '<p>교환 비율은 휴게소 이용 중 배터리 교환이 차지하는 비율이며, 교체형 차량 비중에 교환 선택 확률을 곱하여 산정함. 교환 선택 확률은 설문 선택실험의 로짓 모형에 시나리오별 교환 요금을 적용한 값임.</p>' +
      '<p class="hint">연도별 칸의 윗줄은 교체형 전기차 대수, 아랫줄은 교환 비율임.</p>' +
      tbl(['시나리오', '도입 연도(가정)', '가상편의 보정'].concat(yrs.map(y => y + '년 말')),
        C.SCENARIOS.map(sc => { const d = defOf(sc, '상한');
          return '<tr><td class="c nw">' + sc + '</td><td class="c">' + d.도입연도 + '년</td><td class="c">' + (d.보정 > 1 ? nf(d.보정, 2) + '로 나눔' : '적용하지 않음') + '</td>' +
            yrs.map(y => '<td class="nw">' + (at(sc, '상한', y, 'swap') > 0 ? rng(sc, y, 'swapVeh', v => U.man(v)) + '만 대<br>' + rng(sc, y, 'swap', v => nf(v * 100, 1)) + '%' : '도입 전') + '</td>').join('') + '</tr>'; })) +
      '<p class="mt">설문조사는 일반(승용·승합) 운전자 ' + nf(F.sample['일반(승용·승합)']) + '명과 화물차 운전자 ' + nf(F.sample['화물']) + '명을 대상으로 하였으며, 집단별 교환 선택 확률의 산정 조건은 다음과 같음.</p>' +
      tbl(['집단', '시나리오', '비교 조건', '충전 시간가치(원/분)', '교환 요금(원)', '교환 선택 확률'],
        F.choice.map(r => '<tr><td class="c nw">' + r.집단 + '</td><td class="c">' + r.시나리오 + '</td><td class="l">' + r.기준조건 + '</td><td>' + nf(r.시간가치) + '</td><td>' +
          nf(r.교환요금) + '</td><td>' + pc(r.확률, 1) + '</td></tr>')) +
      '<p class="hint">표의 교환 선택 확률과 교환 비율은 네 계절 평균임. 정책가 모델은 평가 계절(계절 첨두는 겨울, 월을 고르면 그 달의 계절)의 교환 선택 확률로 산정한 전국 교환 비율을 모든 휴게소에 같게 적용함.</p>'));

    /* 요일을 월~일과 공휴일로 세분한 형상과 요일 유형 형상의 검증 오차 비교(같은 학습·검증 기간) */
    function weekdayNote() {
      const w = D.weekday, wv = w && w.검증;
      if (!wv) return '';
      const n = w.rows.map(r => r.일수), lo = Math.min.apply(null, n), hi = Math.max.apply(null, n);
      const a = nf(wv.MAE_요일별 * 100, 2), b = nf(wv.MAE_요일유형 * 100, 2);
      return '<p class="hint">요일을 월~일과 공휴일로 세분한 형상을 같은 학습·검증 기간에 적용한 경우 평균 절대 오차는 ' + a + '%p로, 요일 유형 형상(' + b + '%p, 같은 ' +
        nf(wv.칸수) + '칸 기준)보다 ' + (wv.MAE_요일별 >= wv.MAE_요일유형 ? '작지 않았음' : '작았음') + '. 관측 기간의 요일별 관측일은 ' + lo + '~' + hi + '일임. ' +
        (wv.MAE_요일별 >= wv.MAE_요일유형 ? '이에 따라 예측에는 요일 유형 두 가지를 적용하고, 요일별 차이는 현황 진단 화면에 관측 실적으로 제시함.'
          : '현재 예측에는 요일 유형 두 가지를 적용하며, 요일별 형상의 적용 여부는 추가 관측 자료로 재검토가 필요함.') + '</p>';
    }

    html.push(card('6. 달력 기반 이용률 예측',
      '<p>방문일 d, 시간대 t의 예측 이용률은 휴게소별 요일 유형 이용률 형상에 방문일이 속한 계절의 계절지수 비율과 수요 증가 배수를 곱하여 산정함. 요일 유형은 평일과 주말·공휴일로 구분하며, 공휴일과 설날·추석 연휴는 주말·공휴일로 판정함.</p>' +
      '<div class="formula">ô<sub>i,t</sub>(d) = p<sub>i,τ(d),t</sub> × SI<sub>s(d)</sub> / SI<sub>obs</sub> × (1 + g)</div>' +
      tbl(['검증 항목', '값'], [
        ['학습 기간 / 검증 기간', v.학습기간 + ' / ' + v.검증기간], ['검증 칸 수(휴게소 × 시간대 × 요일 유형)', nf(v.칸수)],
        ['평균 절대 오차(계절 보정 적용)', nf(v.MAE_계절환산 * 100, 1) + '%p'], ['평균 절대 오차(휴게소 평균 일괄 적용, 비교 기준)', nf(v.MAE_휴게소평균 * 100, 1) + '%p'],
        ['실측과의 상관계수', nf(v.상관, 3)]].map(r => '<tr><td class="l">' + r[0] + '</td><td>' + r[1] + '</td></tr>')) + weekdayNote()));

    html.push(card('7. 적용 상수', tbl(['기호', '정의', '값'], [
      ['E[S]', '충전기 평균 점유시간', nf(M.ES, 2) + '분'], ['(1 + CV²)/2', 'M/G/c 보정계수', nf(M.MG, 4)],
      ['PF', '일중 첨두 배수(관측 평균)', nf(M.PF, 3)], ['PF', '일중 첨두 배수(' + C.DAYTYPES.join(' / ') + ')', C.DAYTYPES.map(d => nf(M.PFdt[d], 3)).join(' / ')],
      ['SI<sub>obs</sub>', '관측 기간 계절지수', nf(M.baseSI, 4)], ['SI<sub>s</sub>', '계절지수(봄 / 여름 / 가을 / 겨울, 연평균 = 1)', ['봄', '여름', '가을', '겨울'].map(k => nf(SEA[k], 3)).join(' / ')],
      ['S<sub>SW</sub>', '배터리 교환 소요시간', nf(M.S_SW, 1) + '분'], ['R', '재충전 회전시간', M.R_MIN + '분'], ['SL', '배터리 서비스 수준', nf(M.SL * 100) + '%'],
      ['P<sub>slot</sub>', '배터리 충전 슬롯 출력', M.KW_SLOT + 'kW']].map(r => '<tr><td class="c nw">' + r[0] + '</td><td class="l">' + r[1] + '</td><td>' + r[2] + '</td></tr>'))));

    html.push(card('8. 계산 재현 검증',
      '<p>화면을 열 때마다 기준 조건을 다시 계산하여 과업 분석의 산출값과 비교함. 혼합 확충의 기준 조건은 계산식 검증을 위한 고정 조건이며, 화면의 수요 전망 시나리오와는 별개임.</p><p>' +
      (vr.baseOk ? '<span class="ok">현행 방식 ' + vr.base.length + '개 조건 일치</span>' : '<span class="ng">현행 방식 불일치</span>') + ' ' +
      (vr.polOk === vr.polN ? '<span class="ok">혼합 확충 ' + vr.polN + '개 조건 일치</span>' : '<span class="ng">혼합 확충 ' + vr.polOk + '/' + vr.polN + ' 일치</span>') + '</p>' +
      tbl(['수요 증가율', '대기 10분 이상(개소)', '처리 불가(개소)', '30분 이상·처리 불가(개소)', '증설 소요(기)'],
        vr.base.map(c => '<tr><td class="c">' + nf(c.g * 100) + '%</td>' + c.cal.map((x, i) => '<td>' + nf(x) + (x === c.ref[i] ? '' : ' (기준 ' + nf(c.ref[i]) + ')') + '</td>').join('') + '</tr>'))));

    html.push(card('9. 해석상 유의사항', '<ul class="dl">' +
      '<li>관측 이용률은 실제로 처리된 수요만 반영하므로, 대기로 이용을 포기한 수요가 있는 시간대에는 잠재 수요를 과소 반영할 수 있음</li>' +
      '<li>관측 기간 밖의 달은 계절지수로 환산하며, 시간대별 이용 형태는 관측 기간과 같다고 가정함</li>' +
      '<li>설날·추석 연휴는 주말·공휴일의 이용 형태를 적용함' + (FE ? '. 관측 기간 명절 연휴(' + FE.일수 + '일)의 일평균 충전 건수는 ' + nf(FE.일평균세션) + '건으로 주말·공휴일 평균(' +
        nf(FE.주말공휴일평균) + '건)보다 ' + nf((FE.일평균세션 / FE.주말공휴일평균 - 1) * 100) + '% 많았으므로, 명절 당일의 예측 이용률은 실제보다 낮을 수 있음' : '') + '</li>' +
      '<li>관측 기간에 충전기가 늘어난 휴게소의 수요는 설치 전후를 합한 평균이므로, 증설로 새로 생긴 수요는 일부만 반영될 수 있음</li>' +
      wkLimit() +
      '<li>계절지수는 전국 값이며 휴게소별 계절 차이는 반영하지 않음(휴게소별 계절 편차는 해마다 재현되지 않음)</li>' +
      '<li>수요 전망은 포화비율과 교체형 전기차 도입 연도의 가정에 따른 범위이며, 특정 시점의 예측값이 아님. 도입 연도(보수 ' + defOf('보수', '상한').도입연도 + '년, 중립 ' +
      defOf('중립', '상한').도입연도 + '년, 긍정 ' + defOf('긍정', '상한').도입연도 + '년)는 가정임</li>' +
      '<li>설문의 요금과 구독료는 가상 조건이며, 구매 선택률과 교환 선택 확률은 진술 응답이므로 실제 구매율이나 이용률로 해석하지 않음</li>' +
      '<li>전기차 1대당 휴게소 이용 빈도가 장래에도 유지된다는 가정을 두었으므로, 충전기 보급과 차량 성능의 변화에 따라 실제 이용은 달라질 수 있음</li>' +
      lowStart() + '</ul>'));

    U.$('#mth').innerHTML = html.join('');
  }

  B.pages['p-mth'] = {init, render};
})(window.BAAS);
