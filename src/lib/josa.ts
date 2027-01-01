/**
 * 조사 붙이기 (D-127) — '할 일는' · '모듈을(를)' 같은 어색한 말을 없앤다.
 *
 * 마지막 글자의 받침을 보고 고른다. 한글이 아니면 읽는 소리로(숫자 1 '일' · 영문 L '엘').
 * 괄호로 끝나면 괄호 앞 글자를 본다 — '재무 분석(크레탑)' → '재무 분석(크레탑)은'.
 */

type Pair = '은/는' | '이/가' | '을/를' | '과/와' | '으로/로' | '이에요/예요'

const DIGIT_BATCHIM: Record<string, boolean> = { '0': true, '1': true, '2': false, '3': true, '4': false, '5': false, '6': true, '7': true, '8': true, '9': false }
// 영문 한 글자를 읽을 때 받침이 있는 것: L(엘) M(엠) N(엔) R(알)
const LATIN_BATCHIM = new Set(['l', 'm', 'n', 'r'])

/** 받침이 있나 — 모르면 null. 'ㄹ' 받침이면 'rieul' */
export function batchimOf(word: string): 'none' | 'some' | 'rieul' | null {
  // 괄호 덩이를 먼저 뗀다 — 닫는 괄호부터 지우면 '후보(학위 · 경력)' 가 '력' 으로 읽혀 '후보(…)을' 이 됐다.
  // 한 글자 괄호('(주)' · '(금)')는 소리 내어 읽는 말이라 그 글자로 본다 — '한솔정밀(주)를' · '12/25 (금)은'
  let trimmed = word.trimEnd()
  for (let before = ''; before !== trimmed; ) {
    before = trimmed
    trimmed = trimmed.replace(/[\s\]}'"’”·.,!?]+$/u, '').replace(/(?<=\S)\s*\([^()]{2,}\)$/u, '')
  }
  trimmed = trimmed.replace(/[\s)\]}'"’”·.,!?]+$/u, '')
  const ch = trimmed.slice(-1)
  if (!ch) return null
  const code = ch.charCodeAt(0)
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28
    if (jong === 0) return 'none'
    return jong === 8 ? 'rieul' : 'some'
  }
  if (ch in DIGIT_BATCHIM) return ch === '1' || ch === '7' || ch === '8' ? 'rieul' : DIGIT_BATCHIM[ch] ? 'some' : 'none'
  if (/[a-z]/i.test(ch)) return LATIN_BATCHIM.has(ch.toLowerCase()) ? (ch.toLowerCase() === 'l' || ch.toLowerCase() === 'r' ? 'rieul' : 'some') : 'none'
  return null
}

/** 조사만 — 받침을 모르면 뒤 것(는 · 가 · 를 …) */
export function particle(word: string, pair: Pair): string {
  const [withB, withoutB] = pair.split('/')
  const b = batchimOf(word)
  if (pair === '으로/로') return b === 'some' ? withB : withoutB
  return b === 'some' || b === 'rieul' ? withB : withoutB
}

/** 낱말 + 조사 */
export function josa(word: string, pair: Pair): string {
  return `${word}${particle(word, pair)}`
}

/** D-222 따옴표로 감싼 낱말 + 조사 — "'환율 · 달러'를" (따옴표 뒤에 붙여도 받침은 낱말로 본다) */
export function quoted(word: string, pair: Pair): string {
  return `'${word}'${particle(word, pair)}`
}
