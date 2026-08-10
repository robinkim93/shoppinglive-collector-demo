/**
 * 관리툴 흉내 서버.
 *
 * 네이버 쇼핑라이브 관리툴에는 접근 권한이 없다. 그래서 공고가 말한 성질만 그대로 옮긴
 * 화면을 직접 세워 놓고 그 위에서 수집기를 돌린다. 옮긴 성질은 셋이다.
 *   1) 로그인이 있어야 목록이 보인다
 *   2) 세션 쿠키가 브라우저마다 하나뿐이라 한 브라우저는 스토어 하나만 유지한다
 *   3) 화면 구조(열 이름·순서)가 바뀔 수 있다  ← layout: 'v1' | 'v2'
 *
 * 공고의 비기능 요구가 "스토어 10개" 라서 스토어를 10개 둔다.
 * 여기 들어간 회사명·방송명·금액은 전부 지어낸 것이다. 발주처 자료가 아니다.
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

interface Store {
  name: string;
  broadcasts: Broadcast[];
}

function bc(id: string, name: string, startedAt: string, viewers: number, payment: number): Broadcast {
  return { id, name, startedAt, viewers, payment, status: '종료' };
}

export const STORES: Record<string, Store> = {
  A: {
    name: '라라뷰티',
    broadcasts: [
      bc('LV-2401', '8월 신상 립 키트', '2026-08-01 20:00', 1240, 3180000),
      bc('LV-2402', '여름 쿨링 앰플', '2026-08-04 20:00', 1310, 3450000),
      // 직전 회차 대비 결제금액이 크게 떨어진다. 검증 규칙이 잡아야 하는 회차다.
      bc('LV-2403', '수분 크림 앵콜', '2026-08-07 20:00', 1180, 240000),
    ],
  },
  B: {
    name: '온담리빙',
    broadcasts: [
      bc('OD-1150', '주방 정리함 기획전', '2026-08-02 21:00', 980, 2010000),
      bc('OD-1151', '여름 침구 세트', '2026-08-05 21:00', 1020, 2240000),
      bc('OD-1152', '수납 선반 신제품', '2026-08-08 21:00', 1105, 2390000),
    ],
  },
  C: {
    name: '모아푸드',
    broadcasts: [
      bc('MF-0771', '반찬 6종 새벽특가', '2026-08-03 19:00', 2430, 5120000),
      bc('MF-0772', '한우 국거리 한정', '2026-08-06 19:00', 2510, 5480000),
      bc('MF-0773', '아침 간편식 모음', '2026-08-09 19:00', 2380, 4960000),
    ],
  },
  D: {
    name: '하루키친',
    broadcasts: [
      bc('HK-0330', '무쇠팬 단독 구성', '2026-08-02 20:30', 860, 1740000),
      bc('HK-0331', '밀폐용기 12종', '2026-08-05 20:30', 910, 1880000),
      bc('HK-0332', '칼 세트 재입고', '2026-08-08 20:30', 875, 1690000),
    ],
  },
  E: {
    name: '소담패션',
    broadcasts: [
      bc('SD-2210', '여름 원피스 마감전', '2026-08-01 21:30', 1720, 4260000),
      bc('SD-2211', '린넨 셔츠 3종', '2026-08-04 21:30', 1650, 3980000),
      // 여기도 크게 떨어진다
      bc('SD-2212', '가을 니트 예약', '2026-08-07 21:30', 1480, 980000),
    ],
  },
  F: {
    name: '필라스포츠',
    broadcasts: [
      bc('PS-0455', '요가매트 기획', '2026-08-03 20:00', 640, 1120000),
      bc('PS-0456', '러닝화 시즌오프', '2026-08-06 20:00', 720, 1450000),
      bc('PS-0457', '홈트 밴드 세트', '2026-08-09 20:00', 690, 1310000),
    ],
  },
  G: {
    name: '두리펫',
    broadcasts: [
      bc('DP-0912', '강아지 사료 대용량', '2026-08-02 19:30', 1130, 2670000),
      bc('DP-0913', '고양이 모래 6팩', '2026-08-05 19:30', 1080, 2510000),
      bc('DP-0914', '펫 간식 모음전', '2026-08-08 19:30', 1210, 2830000),
    ],
  },
  H: {
    name: '청담코스메틱',
    broadcasts: [
      bc('CD-3301', '앰플 3종 세트', '2026-08-01 22:00', 2040, 6120000),
      bc('CD-3302', '선크림 여름 특가', '2026-08-04 22:00', 2180, 6540000),
      bc('CD-3303', '클렌징 대용량', '2026-08-07 22:00', 1990, 5870000),
    ],
  },
  I: {
    name: '그린가든',
    broadcasts: [
      bc('GG-0088', '실내 화분 모음', '2026-08-03 18:30', 430, 620000),
      bc('GG-0089', '흙·비료 세트', '2026-08-06 18:30', 480, 710000),
      bc('GG-0090', '다육이 기획전', '2026-08-09 18:30', 455, 660000),
    ],
  },
  J: {
    name: '미담주얼리',
    broadcasts: [
      bc('MD-1201', '실버 반지 신상', '2026-08-02 22:30', 780, 2940000),
      bc('MD-1202', '진주 귀걸이 한정', '2026-08-05 22:30', 820, 3170000),
      bc('MD-1203', '목걸이 앵콜', '2026-08-08 22:30', 760, 2810000),
    ],
  },
};

export const STORE_KEYS = Object.keys(STORES);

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

export interface MockAdmin {
  url: string;
  close: () => Promise<void>;
  /** 화면 구조를 바꾼다. 네이버가 화면을 갈아엎는 것을 흉내 내는 자리다. */
  setLayout: (storeKey: string, layout: Layout) => void;
}

export function startMockAdmin(initial: Layout | Record<string, Layout>): Promise<MockAdmin> {
  const layouts: Record<string, Layout> = {};
  for (const key of STORE_KEYS) {
    layouts[key] = typeof initial === 'string' ? initial : (initial[key] ?? 'v1');
  }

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
      res.end(listPage(layouts[storeKey], storeKey));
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
        setLayout: (key, layout) => {
          layouts[key] = layout;
        },
      });
    });
  });
}
