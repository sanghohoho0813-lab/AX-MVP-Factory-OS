/**
 * D-1085 이 창이 어느 표를 언제 고쳤나 — 고치기 전에 떠난 읽기를 고친 뒤에 이어 쓰지 않게.
 *
 * 읽는 중인 같은 목록은 하나로 합친다(rowShelf). 그런데 그 사이 저장이 있었으면 앞서 떠난 읽기에는 방금 저장한 것이 없다 —
 * 그래서 저장이 떠날 때 · 끝날 때마다 그 표의 번호를 올리고, 번호가 달라졌으면 새로 읽는다.
 */
const marks = new Map<string, number>()

export const writeMarkOf = (table: string): number => marks.get(table) ?? 0

export function markWrite(table: string): void {
  marks.set(table, writeMarkOf(table) + 1)
}

/** 표를 고치는 요청이면 그 표 이름(읽기 · 서버 함수 · 파일이면 '') */
export function tableWritten(url: string, method: string): string {
  if (method === 'GET' || method === 'HEAD') return ''
  const t = /\/rest\/v1\/([a-z0-9_]+)(?:[?#]|$)/i.exec(url)
  return t ? t[1] : ''
}
