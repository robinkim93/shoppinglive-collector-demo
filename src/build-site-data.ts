/**
 * 운영자 콘솔이 읽을 데이터를 만든다.  실행: `npm run site:data`
 *
 * **화면에 뜨는 숫자를 손으로 적지 않는다.** 스토어 10개를 실제로 6회씩 수집해서 나온 값만 쓴다.
 * 중간에 스토어 3곳의 화면 구조를 바꿔(v1 → v2) 수집이 깨지게 만든다. 현황판의 실패 3건과
 * 알림 이력은 그래서 생긴 것이지 지어낸 것이 아니다.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { startMockAdmin, STORES, STORE_KEYS } from './mock-admin';
import { openProfile, collectStore } from './collector';
import { CollectionError } from './extract';
import { FIELDS } from './fields';
import { DATA_DIR, resetData } from './store';
import { buildReports, Report } from './verify';

/** 이 세 곳의 화면이 4회차부터 바뀐다. */
const 화면바뀌는_스토어 = ['C', 'F', 'J'];
const 바뀌는_회차 = 4;
const 회차수 = 6;

interface StoreRow {
  key: string;
  name: string;
  state: '정상' | '실패';
  lastAttemptAt: string;
  lastSuccessAt: string | null;
  history: boolean[];
  broadcastCount: number;
  error: string | null;
  errorDetail: string[];
}

interface AlertRow {
  at: string;
  kind: '수집실패' | '검증실패' | '구조변경';
  storeKey: string;
  storeName: string;
  message: string;
}

async function main() {
  resetData();
  const layouts: Record<string, 'v1' | 'v2'> = {};
  for (const k of STORE_KEYS) layouts[k] = 'v1';
  const admin = await startMockAdmin(layouts);

  const stores: StoreRow[] = [];
  const reports: (Report & { storeName: string; edition: '속보판' | '확정판' })[] = [];
  const alerts: AlertRow[] = [];

  try {
    for (const key of STORE_KEYS) {
      const name = STORES[key].name;
      const context = await openProfile(path.join(DATA_DIR, 'profiles', key));
      const history: boolean[] = [];
      let lastSuccess: { at: string; records: Record<string, string | number>[] } | null = null;
      let lastAttemptAt = '';
      let lastError: CollectionError | null = null;

      for (let round = 1; round <= 회차수; round++) {
        if (화면바뀌는_스토어.includes(key) && round === 바뀌는_회차) {
          admin.setLayout(key, 'v2');
        }
        // 마지막 회차만 재시도까지 돌린다. 공고의 "지정 횟수 초과 시 실패로 확정" 을 보이는 자리다.
        const maxAttempts = round === 회차수 ? 3 : 1;
        const at = new Date().toISOString();
        const out = await collectStore(context, admin.url, key, FIELDS, `${key}-r${round}`, maxAttempts);
        lastAttemptAt = at;
        history.push(out.ok);

        if (out.ok && out.result) {
          lastSuccess = { at, records: out.result.records };
        } else if (out.error) {
          lastError = out.error;
          if (round === 회차수) {
            const 못찾은열 = out.error.missingHeaders.map((h) => `'${h}'`).join(', ');
            alerts.push({
              at, kind: '구조변경', storeKey: key, storeName: name,
              message: `방송 목록 화면에서 ${못찾은열} 열을 찾지 못했습니다. 열 이름이 바뀐 것으로 보입니다.`,
            });
            alerts.push({ at, kind: '수집실패', storeKey: key, storeName: name, message: `${out.attempts}회 재시도 후 실패로 확정` });
          }
        }
      }
      await context.close();

      const ok = history[history.length - 1];
      stores.push({
        key, name,
        state: ok ? '정상' : '실패',
        lastAttemptAt,
        lastSuccessAt: lastSuccess?.at ?? null,
        history,
        broadcastCount: lastSuccess?.records.length ?? 0,
        // 화면에 그대로 뜨는 말이라 내부 필드 이름을 쓰지 않는다.
        error: ok ? null : '화면 구조가 바뀌어 수집을 멈췄습니다',
        errorDetail: ok ? [] : (lastError?.missingHeaders ?? []),
      });

      if (lastSuccess) {
        const rs = buildReports(key, lastSuccess.records);
        rs.forEach((r, i) => {
          // 발행 구분은 규칙으로 정한다 — 가장 최근 회차는 아직 구매 확정이 안 반영됐다고 보고 속보판.
          const edition = i === rs.length - 1 ? '속보판' : '확정판';
          reports.push({ ...r, storeName: name, edition });
          if (r.state === '보류') {
            alerts.push({
              at: lastSuccess!.at, kind: '검증실패', storeKey: key, storeName: name,
              message: `${r.broadcastId} ${r.holdReason}`,
            });
          }
        });
      }
    }
  } finally {
    await admin.close();
  }

  alerts.sort((a, b) => b.at.localeCompare(a.at));

  const payload = {
    generatedAt: new Date().toISOString(),
    summary: {
      storeCount: stores.length,
      okCount: stores.filter((s) => s.state === '정상').length,
      failCount: stores.filter((s) => s.state === '실패').length,
      broadcastCount: reports.length,
      holdCount: reports.filter((r) => r.state === '보류').length,
      rounds: 회차수,
    },
    stores,
    reports,
    alerts,
    recipients: stores.map((s) => ({
      storeKey: s.key,
      brand: s.name,
      // 지어낸 주소다. 실제 사람의 주소가 아니다.
      emails: [`report@${s.key.toLowerCase()}-brand.example.com`, `ops@${s.key.toLowerCase()}-brand.example.com`],
    })),
  };

  const out = path.join(__dirname, '..', 'site', 'data.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(payload, null, 2), 'utf8');

  console.log(`스토어 ${payload.summary.storeCount}개 × ${회차수}회 수집 완료`);
  console.log(`  정상 ${payload.summary.okCount} · 실패 ${payload.summary.failCount}`);
  console.log(`  회차 ${payload.summary.broadcastCount}건 중 보류 ${payload.summary.holdCount}건`);
  console.log(`  알림 ${payload.alerts.length}건`);
  console.log(`→ ${path.relative(process.cwd(), out)}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
