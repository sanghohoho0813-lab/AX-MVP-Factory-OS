/**
 * D-996 업무 탭에서 '벤처인증' 을 끝냈는데 그 결과 확인서가 아직 보유 기록(회사 정보 인증서 칸 · 보유 인증)에 없으면 —
 * 판정 · 말로 묻는 답 · 맞춤 추천이 다시 '지금 추천: 벤처' 를 내지 않고 확인서부터 말하게 하는 한 규칙.
 * 보유라고 단정하지 않는다(확인서가 들어와야 '보유 중').
 */
/** 벤처 확인 유효기간(3년) 안의 업무만 본다 */
export const VENTURE_WORK_DAYS = 3 * 365
/** 업무 뒤 이만큼 넘게 이어지는 인증만 그 업무로 받은 것으로 본다(갱신 업무 전에 받아 둔 예전 확인서와 가르려고) */
export const VENTURE_FROM_WORK_DAYS = 365

/** 확인서를 기다릴 때의 다음 행동 이름 — 모듈 화면이 이 이름으로 주 단추를 서류함으로 · 고객 글을 '확인서를 보내 주세요' 로 바꾼다 */
export const VENTURE_DOC_NEXT = '확인서 서류함에 넣기'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const diff = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
const plusDays = (d: string, n: number) => {
  const t = new Date(`${d}T00:00:00Z`)
  t.setUTCDate(t.getUTCDate() + n)
  return t.toISOString().slice(0, 10)
}

export interface VentureWorkPending {
  /** 업무를 끝낸 날 — 확인서를 기다리지 않으면 '' */
  on: string
  /** 예전 보유 기록이 있는 채로 다시 한 업무(갱신 · 재확인)인가 */
  renewal: boolean
}

/**
 * 확인서를 기다리는 벤처 업무인가.
 * @param doneOn 업무 탭 완료일(이 기기 날짜 'YYYY-MM-DD' · 모르면 '')
 * @param held 지금 보유 기록(끝날 · 없으면 null)
 */
export function ventureWorkPendingOn(doneOn: string, today: string, held: { validUntil: string } | null): VentureWorkPending {
  const none = { on: '', renewal: false }
  if (!DAY.test(doneOn) || doneOn > today || diff(doneOn, today) > VENTURE_WORK_DAYS) return none
  if (!held) return { on: doneOn, renewal: false }
  // 끝날을 모르는 보유 기록 — 그 업무의 결과인지 알 수 없어 보유 쪽을 따른다
  if (!DAY.test(held.validUntil)) return none
  // 업무 뒤 1년 넘게 이어지는 인증 → 그 업무(또는 그 뒤)로 받은 확인서가 이미 들어와 있다
  if (held.validUntil >= plusDays(doneOn, VENTURE_FROM_WORK_DAYS)) return none
  return { on: doneOn, renewal: true }
}

/**
 * 업무 탭 벤처인증 칸 → 벤처 확인 유효기간(3년) 안에 '완료' 로 바꾼 날 · 없거나 오래됐으면 ''.
 * 끝낸 때를 이 기기 날짜로 바꾸는 것은 부르는 쪽(Core 는 OS 를 들여오지 않는다) — toDay 로 넘긴다.
 */
export function ventureWorkDoneOf(svc: { status?: string; completedAt?: string | null } | undefined, today: string, toDay: (iso: string) => string): string {
  if (!svc || svc.status !== 'done' || !svc.completedAt) return ''
  const on = toDay(svc.completedAt)
  if (!DAY.test(on) || on > today) return ''
  return diff(on, today) <= VENTURE_WORK_DAYS ? on : ''
}
