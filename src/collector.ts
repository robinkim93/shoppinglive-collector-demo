/**
 * 수집기. 스토어 하나를 열어 목록 화면의 원본을 보관하고 값을 꺼낸다.
 *
 * 스토어마다 **브라우저 프로필 폴더를 따로 쓴다.** 쿠키가 폴더에 남으므로 두 번째 실행부터는
 * 로그인을 건너뛰고, 스토어끼리 세션이 섞이지 않는다.
 */
import { chromium, BrowserContext, Page } from 'playwright';
import { extract, ExtractResult, CollectionError } from './extract';
import { FieldDef } from './fields';
import { saveRaw } from './store';

export interface CollectOutcome {
  storeKey: string;
  ok: boolean;
  loggedIn: boolean;
  rawFile?: string;
  result?: ExtractResult;
  error?: CollectionError;
  attempts: number;
}

export async function openProfile(profileDir: string): Promise<BrowserContext> {
  return chromium.launchPersistentContext(profileDir, { headless: true });
}

/** 목록 화면까지 간다. 로그인 화면으로 튕기면 한 번 로그인하고 다시 온다. */
async function gotoList(page: Page, baseUrl: string, storeKey: string): Promise<{ loggedIn: boolean }> {
  await page.goto(`${baseUrl}/broadcasts?store=${storeKey}`, { waitUntil: 'domcontentloaded' });

  if (page.url().includes('/login')) {
    await page.fill('#password', 'demo-password');
    await Promise.all([
      page.waitForURL(/broadcasts/, { timeout: 5000 }),
      page.click('#login-button'),
    ]);
    return { loggedIn: true };
  }
  return { loggedIn: false };
}

export async function collectStore(
  context: BrowserContext,
  baseUrl: string,
  storeKey: string,
  fields: FieldDef[],
  stamp: string,
  maxAttempts = 3
): Promise<CollectOutcome> {
  const page = await context.newPage();
  let attempts = 0;
  let lastError: CollectionError | undefined;
  let loggedIn = false;

  try {
    // 공고: "수집 실패 시 재시도하고 지정 횟수 초과 시 실패로 확정합니다."
    while (attempts < maxAttempts) {
      attempts++;
      const nav = await gotoList(page, baseUrl, storeKey);
      loggedIn = loggedIn || nav.loggedIn;

      const html = await page.content();
      // 파싱보다 먼저 저장한다. 파싱이 깨져도 원본은 남는다.
      const rawFile = saveRaw(storeKey, html, `${stamp}-try${attempts}`);

      const conflict = await page.locator('#error').count();
      if (conflict > 0) {
        const shown = await page.locator('body').innerText();
        lastError = new CollectionError('세션 충돌', [shown.replace(/\s+/g, ' ').trim()], {
          headers: [],
          rowCount: 0,
          columnIndex: {},
        });
        continue;
      }

      try {
        const result = await extract(page, fields);
        return { storeKey, ok: true, loggedIn, rawFile, result, attempts };
      } catch (e) {
        if (!(e instanceof CollectionError)) throw e;
        lastError = e;
      }
    }
    return { storeKey, ok: false, loggedIn, error: lastError, attempts };
  } finally {
    await page.close();
  }
}
