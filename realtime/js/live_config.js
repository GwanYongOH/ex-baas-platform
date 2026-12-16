/* ex-BaaS 통합 플랫폼 실시간판 설정
 *
 * 실시간판은 공통 화면 코드와 자료(..\offline 폴더)의 설정·계산·화면 파일을 불러 쓰고, 이 파일에서 실시간 현황 화면에만 필요한 값을 더함.
 * 수집 주기, 달력 기준에 쓰는 기간, 대체 기준 등 수집·예측에 관한 값은 settings.ini 에, 단기 예측 계수는 data/model.json 에 있음.
 * 공통 설정(명칭, 색, 공휴일 등)은 ..\offline\js\config.js 에서 고침.
 */
(function (B) {
  'use strict';
  B.C.EDITION = '실시간판';

  B.C.LIVE = {
    reloadMin: 1,                 // 화면이 수집 자료(data/live.js)를 다시 읽는 간격(분)
    staleMin: 90,                 // 마지막 수집 후 이 시간(분)이 지나면 수집 지연으로 표시
    tableMaxHeight: 560,          // 휴게소별 표 최대 높이(픽셀)
    mapMaxHeight: 600,            // 지도 기본 높이(픽셀). 화면에서는 오른쪽 열 높이에 맞춰 늘이거나 줄임
    mapMinHeight: 420,            // 지도 최소 높이(픽셀)
    chipMax: 24,                  // 선택 휴게소 상자에서 휴게소를 고르지 않았을 때 목록마다 표시하는 휴게소 수

    /* 현재 이용률 구간(지도와 표의 색). from 이상이면 해당 구간 */
    bands: [
      {from: 0.75, label: '75% 이상', color: '#0b4752'},
      {from: 0.50, label: '50~75%', color: '#0f7d76'},
      {from: 0.25, label: '25~50%', color: '#2aa58a'},
      {from: 0, label: '25% 미만', color: '#6ccbb0'}
    ],
    noDataColor: '#b8bec6',       // 자료가 없는 휴게소
    fillColor: '#9a7bd1'          // 추이 그림에서 대체(보간·추정) 회차의 색
  };

  /* 주소에 탭 지정이 없으면 실시간 현황을 먼저 엶 */
  if (!location.hash) history.replaceState(null, '', '#live');
})(window.BAAS);
