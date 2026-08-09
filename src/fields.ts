/**
 * 필드 정의 — 열 위치가 아니라 **머리글 이름**으로 값을 찾는다.
 *
 * 화면에서 긁는 코드가 "네 번째 칸"을 읽게 짜면 열이 하나 끼어드는 순간 조용히 틀린 값이
 * 들어온다. 이름으로 찾으면 이름이 바뀌었을 때 **못 찾았다고 멈춘다.** 멈추는 쪽이 안전하다.
 *
 * 화면이 바뀌면 고치는 것은 이 파일 하나다. 수집 코드는 건드리지 않는다.
 */
export type FieldType = 'text' | 'number' | 'money' | 'datetime';

export interface FieldDef {
  key: string;
  /** 화면에서 이 이름 중 하나를 찾는다. 앞에서부터 먼저 맞는 것을 쓴다. */
  headers: string[];
  required: boolean;
  type: FieldType;
}

/** 계약 시점의 화면(v1)만 아는 정의. */
export const FIELDS: FieldDef[] = [
  { key: 'broadcastId', headers: ['방송ID'], required: true, type: 'text' },
  { key: 'name', headers: ['방송명'], required: true, type: 'text' },
  { key: 'startedAt', headers: ['시작시각'], required: true, type: 'datetime' },
  { key: 'viewers', headers: ['시청자수'], required: true, type: 'number' },
  { key: 'payment', headers: ['결제금액'], required: true, type: 'money' },
  { key: 'status', headers: ['상태'], required: false, type: 'text' },
];

/** 화면이 바뀐 뒤 이름만 덧붙인 정의. 시나리오 4가 이것으로 보관 원본을 다시 읽는다. */
export const FIELDS_AFTER_FIX: FieldDef[] = [
  { key: 'broadcastId', headers: ['방송ID', '방송번호'], required: true, type: 'text' },
  { key: 'name', headers: ['방송명'], required: true, type: 'text' },
  { key: 'startedAt', headers: ['시작시각', '시작일시'], required: true, type: 'datetime' },
  { key: 'viewers', headers: ['시청자수', '누적 시청'], required: true, type: 'number' },
  { key: 'payment', headers: ['결제금액', '결제금액(원)'], required: true, type: 'money' },
  { key: 'status', headers: ['상태'], required: false, type: 'text' },
];
