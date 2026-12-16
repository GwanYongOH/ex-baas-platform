/* ex-BaaS 통합 플랫폼 공통 화면 도구
 *
 * 여러 화면이 함께 쓰는 서식 함수, 입력 요소 도구, 말풍선, CSV 내려받기, 공통 계산을 모아 둔 파일임.
 * 각 화면 파일(js/pages)은 BAAS.U 로 이 도구를 불러 씀.
 */
(function (B) {
  'use strict';
  const C = B.C;
  B.D = window.BAAS_DATA;
  B.G = window.BAAS_GEO;
  B.E = window.BAAS_ENGINE;
  B.M = B.D.model;
  B.pages = {};
  const D = B.D, E = B.E, M = B.M;

  const U = {};

  /* 1. 요소 선택과 생성 */
  U.$ = (s, r) => (r || document).querySelector(s);
  U.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const NS = 'http://www.w3.org/2000/svg';
  U.svg = function (tag, at, parent) {
    const e = document.createElementNS(NS, tag);
    if (at) for (const k in at) e.setAttribute(k, at[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  U.text = function (parent, x, y, txt, at) {
    const t = U.svg('text', Object.assign({x, y}, at || {}), parent);
    t.textContent = txt;
    return t;
  };

  /* 2. 숫자와 시각 서식 */
  U.nf = function (v, d) {
    if (v == null || Number.isNaN(v)) return '';
    if (!isFinite(v)) return '처리 불가';
    d = d || 0;
    return Number(v).toLocaleString('ko-KR', {minimumFractionDigits: d, maximumFractionDigits: d});
  };
  U.pc = (v, d) => (v == null || !isFinite(v) ? '' : U.nf(v * 100, d == null ? 1 : d) + '%');
  U.hm = i => String(Math.floor(i / 2)).padStart(2, '0') + ':' + (i % 2 ? '30' : '00');   // 30분 칸 번호를 시각으로
  U.man = (v, d) => U.nf(v / 10000, d == null ? 1 : d);                                     // 만 단위
  U.ymLabel = ym => Math.floor(ym / 100) + '년 ' + (ym % 100) + '월';
  U.wFmt = w => (!isFinite(w) ? '처리 불가' : U.nf(w, 1) + '분');
  U.ds = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  U.stamp = function () {
    const d = new Date();
    return String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  };

  /* 3. 축 눈금 */
  U.niceTicks = function (lo, hi, n) {
    const span = hi - lo;
    if (span <= 0) return [lo];
    const st0 = span / (n || 5), mag = Math.pow(10, Math.floor(Math.log10(st0))), e = st0 / mag;
    const st = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag;
    const out = [];
    for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + 1e-9; v += st) out.push(+v.toFixed(10));
    return out;
  };
  U.niceMax = function (v) {
    if (!(v > 0)) return 1;
    const mag = Math.pow(10, Math.floor(Math.log10(v))), r = v / mag;
    const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    return steps.find(s => r <= s) * mag;
  };

  /* 4. 화면 조각 */
  U.kpi = function (label, value, unit, note, alt) {
    return '<div class="kpi' + (alt ? ' alt' : '') + '"><div class="kpi-l">' + label + '</div><div class="kpi-v">' + value +
      (unit ? '<small>' + unit + '</small>' : '') + '</div>' + (note ? '<div class="kpi-n">' + note + '</div>' : '') + '</div>';
  };
  /* 범례 항목 : {label, color, type} type 은 line, dash, dot, ring(빈 원), 없음(사각형) */
  U.legend = function (items) {
    return items.map(it => {
      const cls = it.type === 'line' || it.type === 'dash' ? 'ln' : it.type === 'dot' || it.type === 'ring' ? 'dot' : '';
      const bg = it.type === 'dash' ? 'repeating-linear-gradient(90deg,' + it.color + ' 0 4px,transparent 4px 7px)' : it.color;
      const st = it.type === 'ring' ? 'background:transparent;border:1.8px solid ' + it.color + ';box-sizing:border-box' : 'background:' + bg;
      return '<span><i class="' + cls + '" style="' + st + '"></i>' + it.label + '</span>';
    }).join('');
  };
  U.bandCell = b => '<span class="band-cell"><i style="background:' + C.BAND_COLOR[b] + '"></i>' + b + '</span>';
  U.table = function (head, rows) {
    return '<thead><tr>' + head.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody>';
  };

  /* 5. 입력 요소 */
  U.options = function (sel, list, val) {
    sel.innerHTML = list.map(o => '<option value="' + o.v + '"' + (String(o.v) === String(val) ? ' selected' : '') + '>' + o.t + '</option>').join('');
  };
  U.segBind = function (id, fn) {
    const el = document.getElementById(id);
    el.addEventListener('click', ev => {
      const b = ev.target.closest('button');
      if (!b) return;
      U.$$('button', el).forEach(x => x.classList.toggle('on', x === b));
      fn(b.dataset.v);
    });
  };
  U.segSet = (id, v) => U.$$('#' + id + ' button').forEach(x => x.classList.toggle('on', x.dataset.v === String(v)));

  /* 6. 말풍선 */
  U.showTip = function (html, ev) {
    const tip = document.getElementById('tip');
    tip.innerHTML = html;
    tip.style.display = 'block';
    const r = tip.getBoundingClientRect();
    let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 14;
    if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - 14;
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  };
  U.hideTip = () => { document.getElementById('tip').style.display = 'none'; };
  /* rows : [[항목, 값, 색(생략 가능)], ...] */
  U.tipHTML = function (title, rows) {
    return '<div class="t">' + title + '</div>' + rows.map(r =>
      '<div class="r"><span>' + (r[2] ? '<i class="sw" style="background:' + r[2] + '"></i>' : '') + r[0] + '</span><span>' + r[1] + '</span></div>').join('');
  };

  /* 7. CSV 내려받기(엑셀에서 한글이 깨지지 않도록 BOM 포함) */
  U.downloadCSV = function (name, header, rows) {
    const q = v => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const txt = '﻿' + [header].concat(rows).map(r => r.map(q).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], {type: 'text/csv;charset=utf-8'}));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  };

  /* 8. 공통 계산 */
  B.N_SITE = D.sites.length;
  B.N_CH = D.sites.reduce((a, s) => a + s.c, 0);
  /* 과업 분석의 기준 조건. 화면별 조건은 이 값을 덮어써서 씀 */
  B.BASE_OPT = {growth: 0, dayType: 'all', month: null, wmax: C.WMAX_DEFAULT, swapMode: 'scenario', swapScen: '중립',
    swapUniform: 0.16, rule: 'policy', th: M.TH0 || 3};
  B.evaluate = o => E.evaluate(D, Object.assign({}, B.BASE_OPT, o || {}));
  /* 수요 전망 시나리오의 관측 기준 대비 수요 증가율(기준 시점 이전은 0)
   * bound : '하한', '상한' 또는 'mid'(하한과 상한의 평균) */
  B.growthAt = function (scen, ym, bound) {
    if (!scen || scen === 'none' || ym <= D.forecast.base.ym) return 0;
    const at = b => E.fcAt(D, scen, b, ym, 'mult');
    return (bound && bound !== 'mid' ? at(bound) : (at('하한') + at('상한')) / 2) - 1;
  };
  /* 하한~상한 범위 표기 : 두 값이 같으면 한 번만 적음 */
  B.rangeText = function (lo, hi, fmt) {
    const a = fmt(lo), b = fmt(hi);
    return a === b ? a : a + '~' + b;
  };
  /* 지도·표에서 휴게소 말풍선 */
  B.siteTip = function (r) {
    const s = r.site;
    return U.tipHTML(s.name, [['노선·방향', s.route + ' ' + s.dir], ['충전기', U.nf(s.c) + '기'],
      ['첨두 이용률', U.pc(Math.min(r.lam * M.ES / s.c, 9.99))], ['첨두 평균 대기', U.wFmt(r.W)], ['대기 구간', r.band, C.BAND_COLOR[r.band]]]);
  };

  B.U = U;
})(window.BAAS);
