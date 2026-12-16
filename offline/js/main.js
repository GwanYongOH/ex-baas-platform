/* ex-BaaS 통합 플랫폼 시작 파일
 * 머리말·꼬리말을 채우고, 탭 전환과 창 크기 변경 시 다시 그리기를 담당함.
 * 새 화면을 추가할 때는 index.html 에 탭과 section 을 만들고, js/pages 에 같은 id 로 등록한 파일을 추가함.
 */
(function (B) {
  'use strict';
  const U = B.U, D = B.D;
  let current = null;

  /* 주소 끝의 #ov, #user, #ops, #pol, #mth 로 탭을 바로 열 수 있음(화면 id 앞의 p- 를 뺀 이름) */
  const hashOf = id => '#' + id.replace(/^p-/, '');
  const idOf = h => 'p-' + h.replace(/^#/, '');

  function show(id) {
    if (!B.pages[id]) id = 'p-ov';
    current = id;
    U.$$('.tab').forEach(t => t.classList.toggle('on', t.dataset.p === id));
    U.$$('.page').forEach(p => p.classList.toggle('on', p.id === id));
    U.hideTip();
    B.pages[id].render();
    if (location.hash !== hashOf(id)) history.replaceState(null, '', hashOf(id));
  }
  B.show = show;

  /* 창 폭이 기준 폭(config.js 의 PAGE_WIDTH)보다 좁으면 머리말·탭·본문·꼬리말을 같은 비율로 축소하여
   * 모니터 크기와 Windows 배율 설정이 달라도 같은 배치로 보이게 함. 말풍선(#tip)은 축소하지 않음 */
  function fit() {
    const k = Math.min(1, document.documentElement.clientWidth / B.C.PAGE_WIDTH);
    U.$$('.hdr, .tabs, .wrap, .foot').forEach(e => { e.style.zoom = k < 1 ? k.toFixed(4) : ''; });
  }

  /* 지도 등에서 휴게소를 누르면 운영자 모델에서 해당 휴게소를 엶 */
  B.goSite = function (name) {
    B.pages['p-ops'].select(name);
    show('p-ops');
    window.scrollTo(0, 0);
  };

  function start() {
    const C = B.C;
    document.title = C.TITLE;
    U.$('#h-title').textContent = C.TITLE;
    U.$('#h-sub').textContent = C.SUBTITLE;
    U.$('#h-edition').textContent = C.EDITION;
    U.$('#m-period').textContent = D.meta.period;
    U.$('#m-scope').textContent = '휴게소 ' + U.nf(B.N_SITE) + '개소, 급속충전기 ' + U.nf(B.N_CH) + '기';
    U.$('#foot').innerHTML = '한국도로공사 「' + D.meta.task + '」 · ' + C.FOOTER_ORG + '<br>자료 생성 ' + D.meta.built.replace(/^(\d{4})-(\d{2})-(\d{2})/, (m, y, mo, d) => y + '.' + (+mo) + '.' + (+d) + '.');
    fit();
    Object.values(B.pages).forEach(p => p.init());
    U.$$('.tab').forEach(t => t.addEventListener('click', () => show(t.dataset.p)));
    let timer = null;
    window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => { fit(); B.pages[current].render(); }, 150); });
    show(idOf(location.hash || '#ov'));
  }
  start();
})(window.BAAS);
