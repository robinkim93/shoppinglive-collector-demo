/**
 * 검증과 발송 차단.
 *
 * 공고 [사용자 스토리]: "운영자는 잘못된 수치가 브랜드에 전달되는 상황을 막고자 합니다.
 * 검증에 실패하면 발송이 중단되고 … 운영자에게 알림이 도착하면 충족합니다."
 *
 * 그래서 리포트는 **만들어 두고 보내지 않는** 상태가 따로 있다.
 */
export type Record_ = Record<string, string | number>;

export interface Report {
  storeKey: string;
  broadcastId: string;
  name: string;
  startedAt: string;
  viewers: number;
  payment: number;
  /** 직전 회차 대비. 직전 회차가 없으면 null 이다. 0 으로 쓰지 않는다. */
  paymentChangeRate: number | null;
  viewersChangeRate: number | null;
  state: '발송가능' | '보류';
  holdReason?: string;
}

const 필수 = ['broadcastId', 'name', 'startedAt', 'viewers', 'payment'] as const;

/** 직전 회차 대비 결제금액이 이 비율보다 더 떨어지면 사람이 한 번 보게 한다. */
const 편차_하한 = -0.6;

export function buildReports(storeKey: string, records: Record_[]): Report[] {
  const sorted = [...records].sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)));

  return sorted.map((r, i) => {
    const prev = i > 0 ? sorted[i - 1] : null;
    const payment = Number(r.payment);
    const viewers = Number(r.viewers);
    const changeRate = prev ? (payment - Number(prev.payment)) / Number(prev.payment) : null;
    const viewersRate = prev ? (viewers - Number(prev.viewers)) / Number(prev.viewers) : null;

    const missing = 필수.filter((k) => r[k] === undefined || r[k] === '');
    let state: Report['state'] = '발송가능';
    let holdReason: string | undefined;

    if (missing.length > 0) {
      state = '보류';
      holdReason = `필수 항목 누락: ${missing.join(', ')}`;
    } else if (changeRate !== null && changeRate < 편차_하한) {
      state = '보류';
      holdReason = `직전 회차 대비 결제금액 ${(changeRate * 100).toFixed(1)}% (기준 ${편차_하한 * 100}%)`;
    }

    return {
      storeKey,
      broadcastId: String(r.broadcastId),
      name: String(r.name),
      startedAt: String(r.startedAt),
      viewers,
      payment,
      paymentChangeRate: changeRate,
      viewersChangeRate: viewersRate,
      state,
      holdReason,
    };
  });
}

export function 발송할것(reports: Report[]): Report[] {
  return reports.filter((r) => r.state === '발송가능');
}

export function 보류된것(reports: Report[]): Report[] {
  return reports.filter((r) => r.state === '보류');
}
