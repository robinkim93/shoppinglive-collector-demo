/**
 * 화면 한 장에서 값을 꺼낸다. 살아 있는 화면이든 보관해 둔 원본이든 **같은 함수**를 쓴다.
 * 보관 원본을 다시 읽을 때 다른 코드를 쓰면, 다시 읽어서 나온 값이 처음 값과 같다고
 * 말할 수 없기 때문이다.
 */
import { Page } from 'playwright';
import { FieldDef } from './fields';

export interface Fingerprint {
  /** 화면에 실제로 있던 머리글 전부. 순서까지 그대로. */
  headers: string[];
  rowCount: number;
  /** 필드가 몇 번째 칸에서 나왔나. 열이 밀리면 여기부터 달라진다. */
  columnIndex: Record<string, number>;
}

export interface ExtractResult {
  fingerprint: Fingerprint;
  records: Record<string, string | number>[];
}

/**
 * 수집이 실패했다는 뜻. 값을 0으로 채우는 대신 이것을 던진다.
 *
 * `detail` 은 고치는 사람이 볼 것이라 필드 이름이 들어간다.
 * `missingHeaders` 는 운영자 화면에 그대로 띄울 수 있는 말이다 — 내부 이름을 화면에 내보내지 않는다.
 */
export class CollectionError extends Error {
  constructor(
    readonly reason: string,
    readonly detail: string[],
    readonly fingerprint: Fingerprint,
    readonly missingHeaders: string[] = []
  ) {
    super(`${reason}: ${detail.join(', ')}`);
    this.name = 'CollectionError';
  }
}

function toNumber(text: string): number {
  const digits = text.replace(/[^0-9.-]/g, '');
  if (digits === '') throw new Error(`숫자로 읽을 수 없음: "${text}"`);
  return Number(digits);
}

export async function extract(page: Page, fields: FieldDef[]): Promise<ExtractResult> {
  const table = await page.evaluate(() => {
    const el = document.querySelector('#broadcast-table');
    if (!el) return null;
    const headers = Array.from(el.querySelectorAll('thead th')).map((th) => (th.textContent ?? '').trim());
    const rows = Array.from(el.querySelectorAll('tbody tr')).map((tr) =>
      Array.from(tr.querySelectorAll('td')).map((td) => (td.textContent ?? '').trim())
    );
    return { headers, rows };
  });

  if (!table) {
    const empty: Fingerprint = { headers: [], rowCount: 0, columnIndex: {} };
    throw new CollectionError('표를 찾지 못함', ['#broadcast-table'], empty);
  }

  const columnIndex: Record<string, number> = {};
  const missing: string[] = [];
  const missingHeaders: string[] = [];
  for (const f of fields) {
    const idx = table.headers.findIndex((h) => f.headers.includes(h));
    if (idx === -1) {
      if (f.required) {
        missing.push(`${f.key}(찾은 이름: ${f.headers.join('|')})`);
        missingHeaders.push(f.headers[0]);
      }
      continue;
    }
    columnIndex[f.key] = idx;
  }

  const fingerprint: Fingerprint = { headers: table.headers, rowCount: table.rows.length, columnIndex };

  // 여기가 이 데모의 핵심이다. 못 찾은 필수 열이 있으면 0 을 만들지 않고 멈춘다.
  if (missing.length > 0) {
    throw new CollectionError('필수 열을 화면에서 찾지 못함', missing, fingerprint, missingHeaders);
  }

  const records = table.rows.map((cells) => {
    const rec: Record<string, string | number> = {};
    for (const f of fields) {
      const idx = columnIndex[f.key];
      if (idx === undefined) continue;
      const raw = cells[idx] ?? '';
      rec[f.key] = f.type === 'number' || f.type === 'money' ? toNumber(raw) : raw;
    }
    return rec;
  });

  return { fingerprint, records };
}

/** 계약 시점 지문과 지금 지문을 맞대 본다. 달라진 것을 문장으로 돌려준다. */
export function diffFingerprint(base: Fingerprint, now: Fingerprint): string[] {
  const changes: string[] = [];
  if (base.headers.join('|') !== now.headers.join('|')) {
    changes.push(`머리글: [${base.headers.join(', ')}] → [${now.headers.join(', ')}]`);
  }
  for (const key of Object.keys(base.columnIndex)) {
    if (base.columnIndex[key] !== now.columnIndex[key]) {
      changes.push(`${key} 열 위치: ${base.columnIndex[key]} → ${now.columnIndex[key] ?? '없음'}`);
    }
  }
  return changes;
}
