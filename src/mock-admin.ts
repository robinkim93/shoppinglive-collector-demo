/**
 * 관리툴 흉내 서버.
 *
 * 네이버 쇼핑라이브 관리툴에는 접근 권한이 없다. 그래서 공고가 말한 성질만 그대로 옮긴
 * 화면을 직접 세워 놓고 그 위에서 수집기를 돌린다. 옮긴 성질은 셋이다.
 *   1) 로그인이 있어야 목록이 보인다
 *   2) 세션 쿠키가 브라우저마다 하나뿐이라 한 브라우저는 스토어 하나만 유지한다
 *   3) 화면 구조(열 이름·순서)가 바뀔 수 있다  ← layout: 'v1' | 'v2'
 *
 * 여기 들어간 값은 전부 지어낸 것이다. 발주처 자료가 아니다.
 */
import * as http from 'node:http';
import { AddressInfo } from 'node:net';

export type Layout = 'v1' | 'v2';

export interface Broadcast {
  id: string;
  name: string;
  startedAt: string;
  viewers: number;
  payment: number;
  status: string;
}

export const STORES: Record<string, { name: string; broadcasts: Broadcast[] }> = {
  A: {
    name: '라라뷰티',
    broadcasts: [
      { id: 'LV-2401', name: '8월 신상 립 키트', startedAt: '2026-08-01 20:00', viewers: 1240, payment: 3180000, status: '종료' },
      { id: 'LV-2402', name: '여름 쿨링 앰플', startedAt: '2026-08-04 20:00', viewers: 1310, payment: 3450000, status: '종료' },
      // 직전 회차 대비 결제금액이 크게 떨어진다. 검증 규칙이 잡아야 하는 회차다.
      { id: 'LV-2403', name: '수분 크림 앵콜', startedAt: '2026-08-07 20:00', viewers: 1180, payment: 240000, status: '종료' },
    ],
  },
  B: {
    name: '온담리빙',
    broadcasts: [
      { id: 'OD-1150', name: '주방 정리함 기획전', startedAt: '2026-08-02 21:00', viewers: 980, payment: 2010000, status: '종료' },
      { id: 'OD-1151', name: '여름 침구 세트', startedAt: '2026-08-05 21:00', viewers: 1020, payment: 2240000, status: '종료' },
      { id: 'OD-1152', name: '수납 선반 신제품', startedAt: '2026-08-08 21:00', viewers: 1105, payment: 2390000, status: '종료' },
    ],
  },
  C: {
    name: '모아푸드',
    broadcasts: [
      { id: 'MF-0771', name: '반찬 6종 새벽특가', startedAt: '2026-08-03 19:00', viewers: 2430, payment: 5120000, status: '종료' },
      { id: 'MF-0772', name: '한우 국거리 한정', startedAt: '2026-08-06 19:00', viewers: 2510, payment: 5480000, status: '종료' },
      { id: 'MF-0773', name: '아침 간편식 모음', startedAt: '2026-08-09 19:00', viewers: 2380, payment: 4960000, status: '종료' },
    ],
  },
};

/** v1 과 v2 의 차이가 이 표 전부다. 열 이름 셋이 바뀌고 상태 열이 앞으로 온다. */
const HEADERS: Record<Layout, string[]> = {
  v1: ['방송ID', '방송명', '시작시각', '시청자수', '결제금액', '상태'],
  v2: ['방송번호', '방송명', '상태', '시작일시', '누적 시청', '결제금액(원)'],
};

function row(layout: Layout, b: Broadcast): string[] {
  const won = b.payment.toLocaleString('ko-KR');
  return layout === 'v1'
    ? [b.id, b.name, b.startedAt, String(b.viewers), won, b.status]
    : [b.id, b.name, b.status, b.startedAt, String(b.viewers), won];
}

function page(title: string, body: string): string {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`;
}

function listPage(layout: Layout, storeKey: string): string {
  const store = STORES[storeKey];
  const head = HEADERS[layout].map((h) => `<th>${h}</th>`).join('');
  const rows = store.broadcasts
    .map((b) => `<tr>${row(layout, b).map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('');
  return page(
    `방송 목록 - ${store.name}`,
    `<h1 id="store-name">${store.name}</h1>
     <table id="broadcast-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`
  );
}

export function startMockAdmin(layout: Layout): Promise<{ url: string; close: () => Promise<void> }> {
  const sessions = new Map<string, string>(); // sid → storeKey
  let seq = 0;

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const storeKey = url.searchParams.get('store') ?? 'A';
    const cookie = req.headers.cookie ?? '';
    const sid = /sid=([^;]+)/.exec(cookie)?.[1];

    if (url.pathname === '/login' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(
        page(
          '로그인',
          `<form method="post" action="/login">
             <input type="hidden" name="store" value="${storeKey}">
             <input name="password" type="password" id="password">
             <button type="submit" id="login-button">로그인</button>
           </form>`
        )
      );
      return;
    }

    if (url.pathname === '/login' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const target = new URLSearchParams(body).get('store') ?? 'A';
        const newSid = `s${++seq}`;
        sessions.set(newSid, target);
        // 쿠키 이름이 하나뿐이다 — 다른 스토어로 로그인하면 앞의 세션을 덮는다.
        // Max-Age 를 준다. 브라우저를 닫아도 남는 쿠키여야 다음 실행에서 로그인을 건너뛴다.
        res.writeHead(302, {
          'set-cookie': `sid=${newSid}; Path=/; Max-Age=3600`,
          location: `/broadcasts?store=${target}`,
        });
        res.end();
      });
      return;
    }

    if (url.pathname === '/broadcasts') {
      if (!sid || !sessions.has(sid)) {
        res.writeHead(302, { location: `/login?store=${storeKey}` });
        res.end();
        return;
      }
      const loggedIn = sessions.get(sid);
      if (loggedIn !== storeKey) {
        res.writeHead(403, { 'content-type': 'text/html; charset=utf-8' });
        res.end(
          page(
            '접근 불가',
            `<h1 id="error">다른 스토어 세션입니다</h1><p>현재 세션: ${STORES[loggedIn!].name}</p>`
          )
        );
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(listPage(layout, storeKey));
      return;
    }

    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('없는 화면');
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}
