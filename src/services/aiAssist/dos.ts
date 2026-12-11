/**
 * D-899 '시킬 말' 항목을 답 항목에서 뗀다 — 어느 화면이 그리든 '○○ 서류함 열어 줘' 같은 줄이 답 항목으로 섞여 보이지 않게(한 곳).
 * 떼어 낸 말은 `dos` 에(이미 뗀 답은 그대로).
 *
 * 따로 둔 까닭: 답을 너그럽게 읽는 곳(looseJson)과 답을 받는 곳(client)이 같이 쓴다 — looseJson 이 client 를 실행 시점에 끌어오면
 * 가벼운 화면들이 AI 부르는 길 전체를 같이 받게 된다(로그인 화면 조각 수가 두 배가 됐었다). 이 파일은 형만 들여온다.
 */
import type { AssistAnswer, AssistItem } from './client'

const DO_TAG = /^(시키기|바로하기|시킬말)$/

export function liftDos<T extends AssistAnswer | null | undefined>(a: T): T {
  if (!a || !Array.isArray(a.items)) return a
  const isDo = (i: AssistItem) => DO_TAG.test(String(i?.tag ?? '').replace(/\s+/g, ''))
  if (!a.items.some(isDo)) return a
  const said = a.items.filter(isDo).map((i) => String(i.title ?? '').trim().slice(0, 80)).filter(Boolean)
  return { ...a, items: a.items.filter((i) => !isDo(i)), dos: [...(a.dos ?? []), ...said].slice(0, 3) }
}
