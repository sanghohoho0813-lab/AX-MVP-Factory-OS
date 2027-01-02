/**
 * D-1136 전화 단추를 눌러 걸고 돌아온 통화 — 어느 업체에 언제 걸었는지만 이 기기에 잠깐 기억한다.
 *
 * 통화한 말은 끊은 직후가 가장 또렷한데, 약속에 없던 통화는 적을 자리를 찾아가야 해서 그대로 잊혔다.
 *  - 업체 id · 누른 때만(이름 · 번호는 적지 않는다) · 두 시간이 지나면 잊는다 · 걸었다고 단정하지 않는다(돌아오면 묻는다).
 *  - 여러 곳에 이어서 걸어도 하나씩 묻는다(네 곳까지 · 방금 건 것부터).
 *  - 앱 뼈대가 읽는 파일이라 아무것도 들여오지 않는다.
 */
const KEY = 'axmvp.call'
const KEEP_MS = 2 * 60 * 60 * 1000
const KEEP_N = 4
/** 누르고 이만큼은 지나야 통화하고 온 것으로 본다(잘못 눌러 바로 돌아온 것은 묻지 않는다) */
const AWAY_MS = 6_000
/** 누른 뒤 이 안에 화면이 가려져야 전화 앱으로 넘어간 것이다 — 전화 앱이 없는 PC 에서 한참 뒤 탭을 바꾼 것은 통화가 아니다 */
const LEAVE_MS = 30_000
/** 적었거나 · 안 걸었다고 한 때 — 떠 있는 줄이 같이 사라지게 */
export const CALL_EVENT = 'axmvp:call'

export interface CallBack {
  id: string
  /** 누른 때(ms) */
  at: number
  /** 전화 앱으로 넘어갔다 */
  left?: true
  /** 적다 만 말이 있다 — 두 시간이 지나도 하루는 묻는다 */
  held?: true
}

const read = (now: number): CallBack[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    return (Array.isArray(v) ? (v as CallBack[]) : []).filter((x) => x && typeof x.id === 'string' && x.id !== '' && typeof x.at === 'number' && now - x.at <= (x.held ? 12 * KEEP_MS : KEEP_MS) && x.at - now <= 60_000)
  } catch {
    return []
  }
}
const write = (v: CallBack[]): void => {
  try {
    // 적다 만 말이 있는 통화는 여러 곳에 더 걸어도 밀려나지 않는다
    const kept = v.filter((x, i) => i < KEEP_N || x.held)
    if (kept.length) localStorage.setItem(KEY, JSON.stringify(kept))
    else localStorage.removeItem(KEY)
  } catch {
    /* 저장 공간이 없으면 묻지 않는다 */
  }
}

/** [전화] 를 눌렀다 — 같은 업체에 다시 걸면 그 한 통만(앞 통화에 적다 만 말이 있으면 이어서 묻는다) */
export const noteCall = (clientId: string | undefined, now = Date.now()): void => {
  if (!clientId) return
  const all = read(now)
  const held = all.some((x) => x.id === clientId && x.held)
  write([{ id: clientId, at: now, ...(held ? { left: true as const, held: true as const } : {}) }, ...all.filter((x) => x.id !== clientId)])
}
/** 적었거나 · 안 걸었다 — 그 업체 것은 더 묻지 않는다 */
export const dropCall = (clientId: string): void => {
  write(read(Date.now()).filter((x) => x.id !== clientId))
  try {
    window.dispatchEvent(new Event(CALL_EVENT))
  } catch {
    /* 화면 밖(시험) */
  }
}
/** 그 통화의 말을 적기 시작했다 */
export const holdCall = (clientId: string, now = Date.now()): void => {
  const all = read(now)
  if (all.some((x) => x.id === clientId && !x.held)) write(all.map((x) => (x.id === clientId ? { ...x, held: true } : x)))
}
/** 화면이 가려졌다 — 방금 누른 것이면 전화 앱으로 넘어간 것 */
export const markLeft = (now = Date.now()): void => {
  const all = read(now)
  if (all.some((x) => !x.left && now - x.at <= LEAVE_MS)) write(all.map((x) => (!x.left && now - x.at <= LEAVE_MS ? { ...x, left: true } : x)))
}
/** 지금 물어볼 통화 — 전화 앱에 다녀왔고 몇 초는 지났을 때만. 바로 돌아온 것은 잊는다(나중에 다른 앱에 다녀와도 묻지 않게) */
export const callToAsk = (now = Date.now()): CallBack | null => {
  const all = read(now)
  const short = all.filter((x) => x.left && !x.held && now - x.at < AWAY_MS)
  if (short.length) write(all.filter((x) => !short.includes(x)))
  return all.find((x) => x.left && !short.includes(x)) ?? null
}
