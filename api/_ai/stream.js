/**
 * D-740 답이 글자 단위로 흐른다(대표 2026-12-02 "Claude 보다 낫다는 생각이 들어야" — 점수표 §1 '답이 흐름' 없음 → 있음).
 *
 * 서버 지킴이(guard.js)를 지나지 않은 글은 한 글자도 화면에 가지 않는다:
 *   1. 모델이 쓰는 JSON 에서 답 본문(headline)만 앞부분을 읽는다(아직 닫히지 않은 글도).
 *   2. 쓰지 않는 이름 · 출처 이름을 바꾼다(scrubBrand — 끝난 답과 같은 함수).
 *   3. 서버만 가진 글(지시 · 기준 문서)과 40자가 그대로 겹치면 그 자리에서 미리 보기를 멈춘다(끝난 답보다 엄하게 — 한 조각도).
 *      겹침은 40자가 모여야 보이므로 맨 끝 40자는 늘 남겨 두고 보낸다(다음 글이 와서 겹침이 아님을 안 뒤에).
 *   4. 미리 보기는 화면이 잠깐 보이는 글일 뿐 — 끝나면 예전과 같은 길(guardOutput · 고객 이름 바꾸기 · 보관 · 정산)을 지난 답으로 바꾼다.
 */
import { leakedChars, scrubBrand } from './guard.js'

/** 맨 끝에 남겨 두는 글자 수(guard.js 의 겹침 조각 길이와 같게) */
export const PREVIEW_HOLD = 40

/**
 * 쓰는 중인 JSON 에서 한 칸의 글 — 닫히지 않았어도 지금까지 쓴 만큼. 칸이 아직 없으면 null.
 * done = 닫는 따옴표까지 왔다.
 */
export function partialField(raw, key = 'headline') {
  const s = String(raw ?? '')
  const m = new RegExp(`"${key}"\\s*:\\s*"`).exec(s)
  if (!m) return null
  let i = m.index + m[0].length
  const begin = i
  let done = false
  while (i < s.length) {
    const c = s[i]
    if (c === '\\') {
      i += 2
      continue
    }
    if (c === '"') {
      done = true
      break
    }
    i += 1
  }
  let body = s.slice(begin, Math.min(i, s.length))
  if (!done) {
    // 반쯤 온 이스케이프(\ · \u12)는 다음 글이 올 때까지 뺀다
    body = body.replace(/\\u[0-9a-fA-F]{0,3}$/, '').replace(/(^|[^\\])((?:\\\\)*)\\$/, '$1$2')
  }
  try {
    return { text: JSON.parse(`"${body}"`), done }
  } catch {
    // 모델이 JSON 규칙을 어긴 글 — 미리 보기는 건너뛴다(끝난 답은 예전처럼 처리)
    return null
  }
}

/**
 * 미리 보기 거르개 — push(모델이 새로 쓴 글) 를 부를 때마다 emit 으로 화면에 보낼 것만.
 *   { t: 'd', d } 이어 붙일 글 · { t: 's', s } 미리 보기 전체를 이 글로(앞부분이 바뀐 때) · { t: 'x' } 미리 보기 멈춤(겹침)
 * index = 서버만 가진 글 조각(secretIndex) · extra = 이번 부름에만 있는 비공개 글 · known = 화면이 보낸 자료(그 안의 글은 세지 않음)
 */
export function makePreview({ index, extra = null, known = '', emit, hold = PREVIEW_HOLD, field = 'headline' }) {
  let raw = ''
  let shown = ''
  let stopped = false
  return {
    push(chunk) {
      if (stopped || !chunk) return
      raw += chunk
      const head = partialField(raw, field)
      if (!head) return
      const s = scrubBrand(head.text)
      const leak = leakedChars(s, index, known) + (extra ? leakedChars(s, extra, known) : 0)
      if (leak > 0) {
        stopped = true
        if (shown) emit({ t: 'x' })
        shown = ''
        return
      }
      const next = s.slice(0, head.done ? s.length : Math.max(0, s.length - hold))
      if (next.length <= shown.length && next === shown.slice(0, next.length)) return
      if (next.startsWith(shown)) emit({ t: 'd', d: next.slice(shown.length) })
      else emit({ t: 's', s: next })
      shown = next
    },
    /** 미리 보기를 멈췄나(겹침) */
    get stopped() {
      return stopped
    },
    /** 지금까지 보낸 글 */
    get shown() {
      return shown
    },
  }
}

/**
 * D-741 쓰는 중인 JSON 에서 같은 이름 칸의 글을 모두(앞에서부터) — 안(1안 · 2안 · 3안)의 본문(items[].body)처럼.
 * 마지막 칸만 아직 안 닫혔을 수 있다(done=false). 규칙을 어긴 글이 나오면 그 앞까지만.
 */
export function partialFields(raw, key = 'body') {
  const s = String(raw ?? '')
  const re = new RegExp(`"${key}"\\s*:\\s*"`, 'g')
  const out = []
  let m
  while ((m = re.exec(s))) {
    const begin = m.index + m[0].length
    let i = begin
    let done = false
    while (i < s.length) {
      const c = s[i]
      if (c === '\\') {
        i += 2
        continue
      }
      if (c === '"') {
        done = true
        break
      }
      i += 1
    }
    let body = s.slice(begin, Math.min(i, s.length))
    if (!done) body = body.replace(/\\u[0-9a-fA-F]{0,3}$/, '').replace(/(^|[^\\])((?:\\\\)*)\\$/, '$1$2')
    try {
      out.push({ text: JSON.parse(`"${body}"`), done, at: m.index })
    } catch {
      break
    }
    if (!done) break
    re.lastIndex = i + 1
  }
  return out
}

/**
 * D-741 안마다 흐르는 미리 보기 — 글 쓰기 단추(스레드 · 릴스 대본 …)처럼 결과가 안(items) 여러 개일 때.
 *   { t: 'i', i, d } i번째 안에 이어 붙일 글 · { t: 'i', i, s } i번째 안을 이 글로 · { t: 'h', i, s } i번째 안의 이름(D-742 · 다 쓴 것만) · { t: 'x' } 미리 보기 멈춤(겹침)
 * 지킴이는 makePreview 와 같다 — 안마다 이름 바꾸기 · 어느 안이든 서버만 가진 글과 40자가 겹치면 전부 멈춤 · 쓰는 중인 안은 맨 끝 40자를 남겨 둔다.
 */
export function makeItemsPreview({ index, extra = null, known = '', emit, hold = PREVIEW_HOLD, key = 'body', titleKey = 'title' }) {
  let raw = ''
  const shown = []
  // D-742 안 · 부분 이름(items[].title — '도입' · '1안 첫 줄') — 다 쓴 것만 · 그 본문이 시작되면 { t: 'h', i, s } (바뀔 때만)
  const titled = []
  let stopped = false
  const leaks = (s) => leakedChars(s, index, known) + (extra ? leakedChars(s, extra, known) : 0)
  return {
    push(chunk) {
      if (stopped || !chunk) return
      raw += chunk
      const heads = titleKey ? partialFields(raw, titleKey) : []
      const parts = partialFields(raw, key)
      // 본문 i 의 이름 = 앞 본문과 이 본문 사이에 다 쓴 마지막 이름(이름 없는 항목이 끼어도 번호가 밀리지 않게)
      for (let i = 0; i < parts.length; i++) {
        const lo = i > 0 ? parts[i - 1].at : -1
        const head = heads.filter((h) => h.done && h.at > lo && h.at < parts[i].at).at(-1)
        if (!head) continue
        const h = scrubBrand(head.text).slice(0, 120)
        if (titled[i] === h) continue
        if (leaks(h) > 0) {
          stopped = true
          if (shown.some(Boolean) || titled.some(Boolean)) emit({ t: 'x' })
          return
        }
        titled[i] = h
        emit({ t: 'h', i, s: h })
      }
      for (let i = 0; i < parts.length; i++) {
        const s = scrubBrand(parts[i].text)
        if (leaks(s) > 0) {
          stopped = true
          if (shown.some(Boolean) || titled.some(Boolean)) emit({ t: 'x' })
          shown.length = 0
          return
        }
        const next = s.slice(0, parts[i].done ? s.length : Math.max(0, s.length - hold))
        const before = shown[i] ?? ''
        if (next === before || (next.length < before.length && before.startsWith(next))) continue
        if (next.startsWith(before)) emit({ t: 'i', i, d: next.slice(before.length) })
        else emit({ t: 'i', i, s: next })
        shown[i] = next
      }
    },
    get stopped() {
      return stopped
    },
    /** 지금까지 보낸 안들 */
    get shown() {
      return shown.join('')
    },
  }
}

/**
 * 공급자의 SSE 글(줄마다 'data: {...}')을 읽어 한 덩이씩 넘긴다. '[DONE]' 은 끝.
 * 줄이 잘려 와도 다음 조각과 이어 붙여 읽는다.
 */
export async function readSse(body, onData) {
  const reader = body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  const flush = (line) => {
    const t = line.replace(/\r$/, '')
    if (!t.startsWith('data:')) return false
    const payload = t.slice(5).trim()
    if (!payload) return false
    if (payload === '[DONE]') return true
    let obj
    try {
      obj = JSON.parse(payload)
    } catch {
      return false
    }
    onData(obj)
    return false
  }
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let nl
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl)
      buf = buf.slice(nl + 1)
      if (flush(line)) {
        try {
          await reader.cancel()
        } catch {
          /* 이미 끝남 */
        }
        return
      }
    }
  }
  buf += dec.decode()
  if (buf) flush(buf)
}
