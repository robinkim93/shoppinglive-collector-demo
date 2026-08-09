/**
 * 시나리오 네 개를 순서대로 돌린다.  실행: `npm run all` (= node dist/run.js 1 2 3 4)
 *
 *   1  한 브라우저로 스토어 셋을 동시에 열면 어떻게 되나            → 깨지는 것을 눈으로 본다
 *   2  스토어별 프로필을 나누고 순차로 돌면 어떻게 되나              → 셋 다 수집, 두 번째부터 로그인 생략
 *   3  화면의 열 이름이 바뀌면 어떻게 되나                          → 0 을 만들지 않고 실패 확정, 발송 차단
 *   4  필드 정의만 고쳐 보관 원본을 다시 읽으면 어떻게 되나          → 놓친 회차가 되살아난다
 */
import * as path from 'node:path';
import { chromium } from 'playwright';
import { startMockAdmin } from './mock-admin';
import { openProfile, collectStore } from './collector';
import { extract, diffFingerprint, CollectionError } from './extract';
import { FIELDS, FIELDS_AFTER_FIX } from './fields';
import {
  DATA_DIR, resetData, saveBaseline, readBaseline, addAlert, readAlerts, listRaw, readRaw,
} from './store';
import { buildReports, 발송할것, 보류된것 } from './verify';

const STORE_KEYS = ['A', 'B', 'C'];
const profileDir = (name: string) => path.join(DATA_DIR, 'profiles', name);
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

function 제목(n: number, text: string) {
  console.log(`\n${'='.repeat(72)}\n[시나리오 ${n}] ${text}\n${'='.repeat(72)}`);
}
const 줄 = (s: string) => console.log(`  ${s}`);

/** 시나리오 1 — 한 브라우저 안에서 스토어 셋을 동시에 연다. */
async function 시나리오1() {
  제목(1, '한 브라우저로 스토어 3개 동시 접속 — 되는지 먼저 확인한다');
  resetData();
  const admin = await startMockAdmin('v1');
  const context = await openProfile(profileDir('shared'));

  try {
    줄('브라우저 1개, 프로필 1개. 스토어 A·B·C 를 동시에 로그인시킨다.');
    const pages = await Promise.all(
      STORE_KEYS.map(async (key) => {
        const page = await context.newPage();
        await page.goto(`${admin.url}/broadcasts?store=${key}`, { waitUntil: 'domcontentloaded' });
        await page.fill('#password', 'demo-password');
        await Promise.all([page.waitForURL(/broadcasts/, { timeout: 5000 }), page.click('#login-button')]);
        return { key, page };
      })
    );

    줄('세 개를 다 연 뒤, 각 탭을 다시 읽어 본다.');
    let 성공 = 0;
    for (const { key, page } of pages) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      const 오류 = await page.locator('#error').count();
      if (오류 > 0) {
        const 본문 = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim();
        줄(`  스토어 ${key}: 실패 — ${본문}`);
      } else {
        const 이름 = await page.locator('#store-name').innerText();
        줄(`  스토어 ${key}: 성공 — ${이름}`);
        성공++;
      }
    }
    줄('');
    줄(`결과: 3개 중 ${성공}개만 살아 있다. 세션 쿠키가 브라우저마다 하나뿐이라 뒤에 로그인한 것이 앞의 것을 덮는다.`);
    줄('→ 그래서 스토어 계정당 동시에 열 수 있는 방송 화면은 1개다. 이 값이 순회 설계의 출발점이 된다.');
  } finally {
    await context.close();
    await admin.close();
  }
}

/** 시나리오 2 — 프로필을 나누고 순차로 돈다. */
async function 시나리오2() {
  제목(2, '스토어별 프로필 분리 + 순차 실행 — 셋 다 수집되나');
  const admin = await startMockAdmin('v1');
  const 시각 = stamp();

  try {
    for (const key of STORE_KEYS) {
      const context = await openProfile(profileDir(key));
      const out = await collectStore(context, admin.url, key, FIELDS, `${시각}`);
      if (out.ok && out.result) {
        saveBaseline(key, out.result.fingerprint);
        줄(`스토어 ${key}: 수집 성공 — ${out.result.records.length}회차, 로그인 ${out.loggedIn ? '함' : '생략'}, 원본 ${path.basename(out.rawFile!)}`);
        const reports = buildReports(key, out.result.records);
        for (const r of reports) {
          const 비교 = r.paymentChangeRate === null ? '직전 회차 없음' : `${(r.paymentChangeRate * 100).toFixed(1)}%`;
          줄(`   ${r.broadcastId} ${r.name} | 결제 ${r.payment.toLocaleString('ko-KR')}원 | 직전 대비 ${비교} | ${r.state}${r.holdReason ? ` (${r.holdReason})` : ''}`);
          if (r.state === '보류') {
            addAlert({ at: new Date().toISOString(), kind: '검증실패', storeKey: key, message: `${r.broadcastId} ${r.holdReason}` });
          }
        }
        줄(`   → 발송 ${발송할것(reports).length}건, 보류 ${보류된것(reports).length}건`);
      } else {
        줄(`스토어 ${key}: 수집 실패 — ${out.error?.message}`);
      }
      await context.close();
    }

    줄('');
    줄('같은 서버에 스토어 A 를 한 번 더 붙여 본다 (세션이 프로필에 남았는지).');
    const again = await openProfile(profileDir('A'));
    const out2 = await collectStore(again, admin.url, 'A', FIELDS, `${시각}-again`);
    줄(`스토어 A 두 번째: ${out2.ok ? '수집 성공' : '수집 실패'}, 로그인 ${out2.loggedIn ? '함' : '생략'}`);
    await again.close();
    줄('→ 로그인을 생략했으면 세션이 프로필 폴더에 남아 재사용된 것이다.');
  } finally {
    await admin.close();
  }
}

/** 시나리오 3 — 화면의 열 이름이 바뀐다. */
async function 시나리오3() {
  제목(3, '화면 구조가 바뀌었다 — 0 을 내놓나, 멈추나');
  const admin = await startMockAdmin('v2'); // 열 이름 3개 변경 + 상태 열이 앞으로 이동
  const 시각 = stamp();

  try {
    for (const key of STORE_KEYS) {
      const context = await openProfile(profileDir(key));
      const out = await collectStore(context, admin.url, key, FIELDS, `v2-${시각}`);

      if (out.ok) {
        줄(`스토어 ${key}: 수집 성공 (예상과 다르다)`);
      } else {
        const err = out.error as CollectionError;
        줄(`스토어 ${key}: ${out.attempts}회 시도 후 실패로 확정 — ${err.reason}`);
        줄(`   못 찾은 열: ${err.detail.join(' / ')}`);
        const base = readBaseline(key);
        if (base) for (const c of diffFingerprint(base, err.fingerprint)) 줄(`   바뀐 것: ${c}`);
        addAlert({ at: new Date().toISOString(), kind: '구조변경', storeKey: key, message: err.message });
        addAlert({ at: new Date().toISOString(), kind: '수집실패', storeKey: key, message: `${out.attempts}회 재시도 후 실패 확정` });
      }
      await context.close();
    }

    줄('');
    줄('이 회차로 만들어 발송한 리포트: 0건. 수집이 실패로 확정되면 리포트를 만들지 않는다.');
    줄(`쌓인 알림: ${readAlerts().length}건`);
    for (const a of readAlerts().slice(-6)) 줄(`   [${a.kind}] ${a.storeKey} — ${a.message}`);
    줄('');
    줄('중요한 것은 숫자가 0 으로 나가지 않았다는 점이다. 못 읽은 값을 0 으로 채우면 리포트는 정상으로 보인다.');
  } finally {
    await admin.close();
  }
}

/** 시나리오 4 — 필드 정의만 고쳐서 보관 원본을 다시 읽는다. */
async function 시나리오4() {
  제목(4, '파서를 고치고 보관해 둔 원본을 다시 읽는다 — 놓친 회차가 되살아나나');
  줄('고친 것은 fields.ts 의 이름 목록뿐이다. 수집 코드는 건드리지 않았다.');
  줄('브라우저는 새로 띄우지만 네이버(흉내 서버)에는 접속하지 않는다. 디스크의 원본만 읽는다.');

  const browser = await chromium.launch({ headless: true });
  try {
    let 복구 = 0;
    for (const key of STORE_KEYS) {
      const files = listRaw(key).filter((f) => path.basename(f).startsWith('v2-'));
      if (files.length === 0) { 줄(`스토어 ${key}: 재처리할 원본이 없다`); continue; }

      const latest = files[files.length - 1];
      const page = await browser.newPage();
      await page.setContent(readRaw(latest), { waitUntil: 'domcontentloaded' });
      try {
        const result = await extract(page, FIELDS_AFTER_FIX);
        복구 += result.records.length;
        줄(`스토어 ${key}: ${path.basename(latest)} 재처리 성공 — ${result.records.length}회차 복구`);
        const reports = buildReports(key, result.records);
        for (const r of reports) {
          const 비교 = r.paymentChangeRate === null ? '직전 회차 없음' : `${(r.paymentChangeRate * 100).toFixed(1)}%`;
          줄(`   ${r.broadcastId} ${r.name} | 결제 ${r.payment.toLocaleString('ko-KR')}원 | 직전 대비 ${비교} | ${r.state}`);
        }
      } catch (e) {
        줄(`스토어 ${key}: 재처리 실패 — ${(e as Error).message}`);
      }
      await page.close();
    }
    줄('');
    줄(`합계 ${복구}회차를 원본에서 되살렸다. 화면이 바뀐 동안 수집은 멈췄지만 자료는 잃지 않았다.`);
  } finally {
    await browser.close();
  }
}

async function main() {
  const 목록 = process.argv.slice(2);
  const 할것 = 목록.length > 0 ? 목록 : ['1', '2', '3', '4'];
  const 표 : Record<string, () => Promise<void>> = { '1': 시나리오1, '2': 시나리오2, '3': 시나리오3, '4': 시나리오4 };
  for (const n of 할것) {
    const fn = 표[n];
    if (!fn) { console.error(`없는 시나리오: ${n}`); process.exitCode = 1; return; }
    await fn();
  }
  console.log('');
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
