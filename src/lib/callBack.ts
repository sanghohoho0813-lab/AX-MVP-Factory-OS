/**
 * D-1136 전화 단추를 눌러 걸고 돌아온 통화 — 어느 업체에 언제 걸었는지만 이 기기에 잠깐 기억한다.
 *
 * 통화한 말은 끊은 직후가 가장 또렷한데, 약속에 없던 통화는 적을 자리를 찾아가야 해서 그대로 잊혔다.
 *  - 업체 id · 누른 때만(이름 · 번호는 적지 않는다) · 두 시간이 지나면 잊는다 · 걸었다고 단정하지 않는다(돌아오면 묻는다).
 *  - 앱 뼈대가 읽는 파일이라 아무것도 들여오지 않는다.
 */
const KEY = 'axmvp.call'
const KEEP_MS = 2 * 60 * 60 * 1000
/** 누르고 이만큼은 지나야 통화하고 온 것으로 본다(잘못 눌러 바로 돌아온 것은 묻지 않는다) */
const AWAY_MS = 6_000

export interface CallBack {
  id: string
  /** 누른 때(ms) */
  at: number
  /** 전화 앱으로 넘어갔다 */
  left?: true
}

const read = (now: number): CallBack | null => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as CallBack | null
    if (!v || typeof v.id !== 'string' || !v.id || typeof v.at !== 'number' || now - v.at > KEEP_MS || v.at - now > 60_000) return null
    return v
  } catch {
    return null
  }
}
const write = (v: CallBack | null): void => {
  try {
    if (v) localStorage.setItem(KEY, JSON.stringify(v))
    else localStorage.removeItem(KEY)
  } catch {
    /* 저장 공간이 없으면 묻지 않는다 */
  }
}

/** [전화] 를 눌렀다 */
export const noteCall = (clientId: string | undefined, now = Date.now()): void => {
  if (clientId) write({ id: clientId, at: now })
}
/** 적었거나 · 안 걸었다 — 더 묻지 않는다(다른 업체 것이면 그대로) */
export const dropCall = (clientId?: string): void => {
  if (!clientId || read(Date.now())?.id === clientId) write(null)
}
/** 화면이 가려졌다 — 전화 앱으로 넘어간 것 */
export const markLeft = (now = Date.now()): void => {
  const v = read(now)
  if (v && !v.left) write({ ...v, left: true })
}
/** 지금 물어볼 통화 — 전화 앱에 다녀왔고 몇 초는 지났을 때만 */
export const callToAsk = (now = Date.now()): CallBack | null => {
  const v = read(now)
  return v?.left && now - v.at >= AWAY_MS ? v : null
}
