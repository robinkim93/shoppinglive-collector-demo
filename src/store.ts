/**
 * 보관. 공고 요구사항 두 줄을 그대로 옮겼다.
 *   "방송을 고유 식별자 기준으로 저장하고 파싱 전 원본을 함께 보관합니다"
 *   "동일 방송 재수집 시 덮어쓰지 않고 이력으로 저장합니다"
 *
 * 그래서 원본은 **파싱 성공 여부와 무관하게** 먼저 저장한다. 파싱이 깨져도 원본이 남아
 * 있으면 나중에 다시 읽어 되살릴 수 있다. 시나리오 4 가 그것을 보인다.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Fingerprint } from './extract';

export const DATA_DIR = path.join(__dirname, '..', 'data');

function ensure(dir: string): string {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function resetData(): void {
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
}

/** 원본 HTML 을 이력으로 쌓는다. 같은 스토어를 다시 수집해도 앞의 것을 지우지 않는다. */
export function saveRaw(storeKey: string, html: string, stamp: string): string {
  const dir = ensure(path.join(DATA_DIR, 'raw', storeKey));
  const file = path.join(dir, `${stamp}.html`);
  fs.writeFileSync(file, html, 'utf8');
  return file;
}

export function listRaw(storeKey: string): string[] {
  const dir = path.join(DATA_DIR, 'raw', storeKey);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort().map((f) => path.join(dir, f));
}

export function readRaw(file: string): string {
  return fs.readFileSync(file, 'utf8');
}

/** 계약 시점의 화면 지문. 이것과 달라지면 화면이 바뀐 것이다. */
export function saveBaseline(storeKey: string, fp: Fingerprint): void {
  const dir = ensure(path.join(DATA_DIR, 'baseline'));
  fs.writeFileSync(path.join(dir, `${storeKey}.json`), JSON.stringify(fp, null, 2), 'utf8');
}

export function readBaseline(storeKey: string): Fingerprint | null {
  const file = path.join(DATA_DIR, 'baseline', `${storeKey}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8')) as Fingerprint;
}

export interface Alert {
  at: string;
  kind: '수집실패' | '세션만료' | '검증실패' | '구조변경';
  storeKey: string;
  message: string;
}

export function addAlert(alert: Alert): void {
  const dir = ensure(DATA_DIR);
  const file = path.join(dir, 'alerts.jsonl');
  fs.appendFileSync(file, JSON.stringify(alert) + '\n', 'utf8');
}

export function readAlerts(): Alert[] {
  const file = path.join(DATA_DIR, 'alerts.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Alert);
}
