/* 운영자 콘솔 — 화면 5개. 데이터는 수집기가 만든 data.json 하나만 읽는다. */
'use strict';

var DATA = null;
var 보낸것 = {};      // 이 화면에서 발송을 누른 회차 (데모라 메모리에만 둔다)
var 고른회차 = null;

/* ── 값 다듬기 ─────────────────────────────────────────── */

function 원(n) { return Number(n).toLocaleString('ko-KR') + '원'; }
function 명(n) { return Number(n).toLocaleString('ko-KR') + '명'; }

function 시각(iso) {
  if (!iso) return '—';
  var d = new Date(iso);
  var p = function (v) { return String(v).padStart(2, '0'); };
  return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

/** 직전 회차 대비. 없으면 없다고 쓴다. 0% 로 쓰지 않는다. */
function 증감(rate) {
  if (rate === null || rate === undefined) return '<span class="delta flat">직전 회차 없음</span>';
  var pct = (rate * 100).toFixed(1);
  var cls = rate > 0 ? 'up' : (rate < 0 ? 'down' : 'flat');
  var mark = rate > 0 ? '↗' : (rate < 0 ? '↘' : '→');
  var sign = rate > 0 ? '+' : '';
  return '<span class="delta ' + cls + '">' + mark + ' ' + sign + pct + '%</span>';
}

function 상태딱지(state) {
  var cls = state === '정상' || state === '발송가능' ? 'state-ok'
          : state === '보류' ? 'state-warn' : 'state-bad';
  return '<span class="state ' + cls + '">' + state + '</span>';
}

function 막대(history) {
  var out = '<span class="strip" aria-label="최근 ' + history.length + '회 수집 결과">';
  for (var i = 0; i < history.length; i++) {
    out += '<i class="' + (history[i] ? 'on' : 'off') + '" title="' + (i + 1) + '회차: '
        + (history[i] ? '성공' : '실패') + '"></i>';
  }
  return out + '</span>';
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}

function 알림(msg) {
  var t = document.getElementById('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(t._timer);
  t._timer = setTimeout(function () { t.hidden = true; }, 4000);
}

/* ── 화면 ──────────────────────────────────────────────── */

function 수집현황() {
  var s = DATA.summary;
  var rows = DATA.stores.map(function (st) {
    return '<tr>'
      + '<td>' + esc(st.name) + '</td>'
      + '<td>' + 시각(st.lastAttemptAt) + '</td>'
      + '<td>' + 상태딱지(st.state) + '</td>'
      + '<td>' + 막대(st.history) + '</td>'
      + '<td class="num">' + st.broadcastCount + '</td>'
      + '<td class="small muted">' + (st.error ? esc(st.error) : '') + '</td>'
      + '</tr>';
  }).join('');

  return '<h1>수집 현황</h1>'
    + '<div class="summary">'
    +   '<div class="stat"><span class="label">스토어</span><span class="big">' + s.storeCount + '</span></div>'
    +   '<div class="stat"><span class="label">정상</span><span class="big">' + s.okCount + '</span></div>'
    +   '<div class="stat"><span class="label">실패</span><span class="big">' + s.failCount + '</span></div>'
    +   '<div class="when">마지막 수집 ' + 시각(DATA.generatedAt) + ' · 스토어당 ' + s.rounds + '회</div>'
    + '</div>'
    + '<div class="table-wrap"><table>'
    + '<thead><tr><th>스토어</th><th>마지막 수집</th><th>상태</th><th>최근 ' + s.rounds + '회</th>'
    + '<th class="num">회차</th><th>비고</th></tr></thead>'
    + '<tbody>' + rows + '</tbody></table></div>'
    + '<p class="small muted" style="margin-top:16px">'
    + '실패한 스토어는 관리툴 화면의 열 이름이 바뀐 경우다. 수집기가 값을 0 으로 채우지 않고 멈췄고, '
    + '보관해 둔 원본은 그대로 남아 있어 파서를 고치면 되살릴 수 있다.</p>';
}

function 방송(storeKey) {
  var list = DATA.reports.filter(function (r) { return !storeKey || r.storeKey === storeKey; });
  var options = ['<option value="">전체 스토어</option>'].concat(DATA.stores.map(function (st) {
    return '<option value="' + st.key + '"' + (st.key === storeKey ? ' selected' : '') + '>' + esc(st.name) + '</option>';
  })).join('');

  var rows = list.map(function (r) {
    return '<tr data-clickable data-id="' + r.broadcastId + '"'
      + (고른회차 === r.broadcastId ? ' aria-selected="true"' : '') + '>'
      + '<td>' + esc(r.storeName) + '</td>'
      + '<td>' + esc(r.broadcastId) + '</td>'
      + '<td>' + esc(r.name) + '</td>'
      + '<td>' + esc(r.startedAt) + '</td>'
      + '<td class="num">' + 명(r.viewers) + '</td>'
      + '<td class="num">' + 원(r.payment) + '</td>'
      + '<td>' + 증감(r.paymentChangeRate) + '</td>'
      + '<td>' + 상태딱지(r.state) + '</td>'
      + '</tr>';
  }).join('');

  return '<h1>방송</h1>'
    + '<div class="cols">'
    + '<div class="col-list">'
    +   '<div class="filters"><select id="store-filter" aria-label="스토어 고르기">' + options + '</select>'
    +   '<span class="small muted" style="align-self:center">회차 ' + list.length + '건</span></div>'
    +   '<div class="table-wrap"><table>'
    +   '<thead><tr><th>스토어</th><th>방송ID</th><th>방송명</th><th>시작시각</th>'
    +   '<th class="num">시청자</th><th class="num">결제금액</th><th>직전 대비</th><th>상태</th></tr></thead>'
    +   '<tbody>' + rows + '</tbody></table></div>'
    + '</div>'
    + '<div class="col-detail">' + 회차상세() + '</div>'
    + '</div>';
}

function 찾기(id) {
  for (var i = 0; i < DATA.reports.length; i++) if (DATA.reports[i].broadcastId === id) return DATA.reports[i];
  return null;
}

function 회차상세() {
  var r = 고른회차 ? 찾기(고른회차) : null;
  if (!r) return '<div class="card"><p class="empty">왼쪽에서 회차를 고르면 상세가 나옵니다.</p></div>';
  return '<div class="card">'
    + '<h2>' + esc(r.name) + '</h2>'
    + '<dl class="kv">'
    + '<dt>스토어</dt><dd>' + esc(r.storeName) + '</dd>'
    + '<dt>방송ID</dt><dd>' + esc(r.broadcastId) + '</dd>'
    + '<dt>시작시각</dt><dd>' + esc(r.startedAt) + '</dd>'
    + '<dt>시청자</dt><dd>' + 명(r.viewers) + ' ' + 증감(r.viewersChangeRate) + '</dd>'
    + '<dt>결제금액</dt><dd>' + 원(r.payment) + ' ' + 증감(r.paymentChangeRate) + '</dd>'
    + '<dt>발행 구분</dt><dd>' + esc(r.edition) + '</dd>'
    + '<dt>상태</dt><dd>' + 상태딱지(r.state) + '</dd>'
    + '</dl>'
    + '<p class="small muted" style="margin-top:16px">소재 정보와 채팅 로그는 이 데모의 범위 밖입니다.</p>'
    + '</div>';
}

function 리포트() {
  var rows = DATA.reports.map(function (r) {
    return '<tr data-clickable data-id="' + r.broadcastId + '"'
      + (고른회차 === r.broadcastId ? ' aria-selected="true"' : '') + '>'
      + '<td>' + esc(r.storeName) + '</td>'
      + '<td>' + esc(r.name) + '</td>'
      + '<td>' + esc(r.edition) + '</td>'
      + '<td>' + 상태딱지(보낸것[r.broadcastId] ? '발송함' : r.state) + '</td>'
      + '</tr>';
  }).join('');

  return '<h1>리포트</h1>'
    + '<div class="summary">'
    +   '<div class="stat"><span class="label">회차 리포트</span><span class="big">' + DATA.summary.broadcastCount + '</span></div>'
    +   '<div class="stat"><span class="label">보류</span><span class="big">' + DATA.summary.holdCount + '</span></div>'
    +   '<div class="when">보류된 리포트는 발송 버튼이 눌리지 않습니다</div>'
    + '</div>'
    + '<div class="cols">'
    + '<div class="col-list"><div class="table-wrap"><table>'
    +   '<thead><tr><th>브랜드</th><th>회차</th><th>발행 구분</th><th>상태</th></tr></thead>'
    +   '<tbody>' + rows + '</tbody></table></div></div>'
    + '<div class="col-detail">' + 리포트미리보기() + '</div>'
    + '</div>';
}

function 리포트미리보기() {
  var r = 고른회차 ? 찾기(고른회차) : null;
  if (!r) return '<div class="card"><p class="empty">왼쪽에서 회차를 고르면 리포트가 나옵니다.</p></div>';

  var 보류 = r.state === '보류';
  var 보냄 = !!보낸것[r.broadcastId];

  var html = '<div class="card">'
    + '<div class="report-head">'
    +   '<div class="report-title">' + esc(r.storeName) + ' 회차 리포트</div>'
    +   '<div class="small muted">' + esc(r.name) + ' · ' + esc(r.startedAt) + ' · ' + esc(r.edition) + '</div>'
    + '</div>'
    + '<div class="metrics">'
    +   '<div class="metric"><span class="label">결제금액</span>'
    +     '<span class="value">' + Number(r.payment).toLocaleString('ko-KR') + '</span>' + 증감(r.paymentChangeRate) + '</div>'
    +   '<div class="metric"><span class="label">시청자</span>'
    +     '<span class="value">' + Number(r.viewers).toLocaleString('ko-KR') + '</span>' + 증감(r.viewersChangeRate) + '</div>'
    + '</div>';

  if (r.edition === '속보판') {
    html += '<div class="notice notice-warn">속보판입니다. 구매 확정과 취소·환불이 반영되기 전 값이라 확정판에서 달라질 수 있습니다.</div>';
  }

  if (보류) {
    html += '<div class="notice notice-warn"><strong>보류 — ' + esc(r.holdReason) + '</strong><br>'
         +  '검증에 실패해 발송이 막혀 있습니다. 운영자 확인 대기 상태입니다.</div>';
  } else if (보냄) {
    html += '<div class="notice notice-ok">발송했습니다. 발송 이력에 기록됩니다.</div>';
  }

  html += '<div class="actions">'
    + '<button id="send-btn"' + (보류 || 보냄 ? ' disabled' : '') + '>발송</button>'
    + (보류 ? '<button class="secondary" id="review-btn">검토 후 발송</button>' : '')
    + (보류 ? '<span class="small muted">검증을 통과해야 발송할 수 있습니다</span>' : '')
    + '</div></div>';

  return html;
}

function 알림이력() {
  if (!DATA.alerts.length) return '<h1>알림 이력</h1><div class="card"><p class="empty">알림이 없습니다.</p></div>';
  var rows = DATA.alerts.map(function (a) {
    var cls = a.kind === '검증실패' ? 'state-warn' : 'state-bad';
    return '<tr>'
      + '<td>' + 시각(a.at) + '</td>'
      + '<td><span class="state ' + cls + '">' + esc(a.kind) + '</span></td>'
      + '<td>' + esc(a.storeName) + '</td>'
      + '<td class="small" style="white-space:normal">' + esc(a.message) + '</td>'
      + '</tr>';
  }).join('');

  return '<h1>알림 이력</h1>'
    + '<div class="summary"><div class="stat"><span class="label">쌓인 알림</span><span class="big">' + DATA.alerts.length + '</span></div>'
    + '<div class="when">수집 실패 · 검증 실패 · 구조 변경</div></div>'
    + '<div class="table-wrap"><table>'
    + '<thead><tr><th>언제</th><th>갈래</th><th>스토어</th><th>내용</th></tr></thead>'
    + '<tbody>' + rows + '</tbody></table></div>'
    + '<p class="small muted" style="margin-top:16px">'
    + '세션 만료 알림은 이 데모에서 만들어 보지 못했습니다. 네이버 관리툴의 세션 동작을 확인하지 못했기 때문입니다.</p>';
}

function 수신자() {
  var rows = DATA.recipients.map(function (r) {
    return '<tr><td>' + esc(r.brand) + '</td>'
      + '<td class="small" style="white-space:normal">' + r.emails.map(esc).join('<br>') + '</td>'
      + '<td class="num">' + r.emails.length + '</td></tr>';
  }).join('');

  return '<h1>브랜드·수신자</h1>'
    + '<div class="table-wrap"><table>'
    + '<thead><tr><th>브랜드</th><th>받는 사람</th><th class="num">명</th></tr></thead>'
    + '<tbody>' + rows + '</tbody></table></div>'
    + '<p class="small muted" style="margin-top:16px">'
    + '주소는 지어낸 것입니다. 등록·수정 폼은 이 데모의 범위 밖이라 자리만 두었습니다.</p>';
}

/* ── 화면 전환 ─────────────────────────────────────────── */

var 화면 = {
  collect: 수집현황,
  broadcasts: 방송,
  reports: 리포트,
  alerts: 알림이력,
  recipients: 수신자
};

var 고른스토어 = '';

function 그리기() {
  var route = (location.hash.replace('#/', '') || 'collect');
  if (!화면[route]) route = 'collect';

  var links = document.querySelectorAll('.nav a');
  for (var i = 0; i < links.length; i++) {
    if (links[i].getAttribute('data-route') === route) links[i].setAttribute('aria-current', 'page');
    else links[i].removeAttribute('aria-current');
  }

  document.getElementById('main').innerHTML = route === 'broadcasts' ? 방송(고른스토어) : 화면[route]();
  붙이기(route);
}

function 붙이기(route) {
  var main = document.getElementById('main');

  var filter = document.getElementById('store-filter');
  if (filter) filter.addEventListener('change', function () {
    고른스토어 = this.value;
    그리기();
  });

  var rows = main.querySelectorAll('tr[data-clickable]');
  for (var i = 0; i < rows.length; i++) {
    rows[i].addEventListener('click', function () {
      고른회차 = this.getAttribute('data-id');
      그리기();
    });
  }

  var send = document.getElementById('send-btn');
  if (send) send.addEventListener('click', function () {
    보낸것[고른회차] = true;
    var r = 찾기(고른회차);
    알림(r.storeName + ' 회차 리포트를 ' + DATA.recipients.filter(function (x) {
      return x.storeKey === r.storeKey;
    })[0].emails.length + '명에게 발송했습니다');
    그리기();
  });

  var review = document.getElementById('review-btn');
  if (review) review.addEventListener('click', function () {
    알림('운영자 확인 흐름은 이 데모의 범위 밖입니다. 실제로는 여기서 수치를 확인하고 발송 여부를 정합니다.');
  });
}

window.addEventListener('hashchange', 그리기);

fetch('data.json')
  .then(function (res) { return res.json(); })
  .then(function (json) { DATA = json; 그리기(); })
  .catch(function (e) {
    document.getElementById('main').innerHTML =
      '<div class="card"><p class="empty">데이터를 읽지 못했습니다: ' + esc(e.message) + '</p></div>';
  });
