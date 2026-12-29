/**
 * D-831 한 마디에 두 가지 일 — "택시비 2만 원 비용으로 적고 내일 10시 세무사 통화 일정에 넣어 줘" ·
 * "오늘 일정 알려 주고 한솔테크 전화번호도 알려 줘" · "한솔테크 통화했어 그리고 다움에너지 서류 뭐 남았는지 알려 줘"
 *
 * 대표(2026-12-08): "음성 하나로 OS 안에서 할 수 있는 모든 것이 컨트롤되게." 말로 시키면 일을 이어서 말한다 —
 * 예전에는 한쪽만 하고 다른 쪽은 말없이 빠지거나('오늘 일정 알려 주고 …전화번호도' → 일정만), 두 말이 한 줄로 뭉쳐 엉뚱한 할 일이 생겼다.
 *
 * 여기는 말을 마디로 나누기만 한다(규칙 · AI 가 아니다). 마디마다 같은 길잡이(planCommand)가 읽는다 — 새 규칙을 만들지 않는다.
 *  - 이어 주는 말('그리고 · 그 다음에 · 또')이나 '…고' 로 이어진 시키는 말끝('알려 주고 · 적고 · 넣고 · 잡고 · 옮기고 · 바꾸고 · 미루고')에서만 나눈다.
 *  - **모든 마디가 길잡이에 읽힐 때만** 나눈다(하나라도 안 읽히면 예전처럼 한 말로) · 셋까지.
 *  - 뒤 마디에 업체 이름이 없고 그대로는 안 읽히면 앞 마디의 업체를 이어받는다('○○ 미팅 내일 3시로 잡고 서류 요청 문자도 보여 줘').
 *  - 할 일 넣기만 이어 말한 것('A 넣고 B 도 넣어 줘')은 나누지 않는다 — 할 일 길잡이가 한 판에 여러 줄로 받는다(D-760).
 *  - 화면을 옮기는 말(열기 · 뒤로) · 되돌리기 · 계정 말 · 도움말이 낀 말은 나누지 않는다 · 들은 말('…달라고 하심')도.
 */
import { isKakaoTalk } from '../kakaoShape'
import { findClients } from '../homeAsk/homeAsk'
import { planCommand, type CommandPlan, type PlanContext } from './router'
import { normalizeSpoken } from './spoken'
import { pastDateOf, spokenWons } from './writeCommand'

export interface CompoundPart {
  /** 그 마디만으로 다시 읽을 수 있는 말(업체 이름을 이어받았으면 붙인 채) */
  text: string
  plan: CommandPlan
}

/** 들은 말을 전하는 꼴 — 그 안의 '…고' 는 시킨 말이 아니다 */
const HEARSAY_END = /(?:하심|하셨어요?|하셨음|하셨대요?|했대요?|한대요?|이래요?|달라고\s*(?:함|하심|했어요?|하셨어요?|하네요?)|[다라]고\s*(?:함|하심|했어요?|하셨어요?|하네요?|하더라))\s*[.!~]*$/

/** 메모를 시키는 말끝 자리 · 그 뒤에 붙은 글 */
const MEMO_AT = /(?:메모|기록)\s*(?:해\s*(?:줘요|줘|주세요|줄래|둬|놔)?|(?:로\s*)?(?:남겨|적어)\s*(?:줘요|줘|주세요|줄래|둬|놔)?)\s*(.*)$/

/** 이어 주는 말 */
const JOIN_WORD = '(?:그리고(?:\\s*나서)?|그\\s*다음(?:에|엔)?|그다음(?:에|엔)?|그러고\\s*나서|그\\s*뒤에|또)'
const JOINER = `\\s*,?\\s*${JOIN_WORD}\\s*,?\\s+`
/** '…고' 로 이어진 시키는 말끝 → 시키는 말끝으로 되돌린 꼴 */
const VERB_JOIN: readonly [string, (m: RegExpExecArray) => string][] = [
  ['(알려|보여|읽어|말해|찾아|정리해|뽑아|써|만들어|넣어|적어|잡아|옮겨|바꿔|미뤄|올려|등록해|메모해|기록해|처리해|요청해|해)\\s*주(?:시)?고(?:요)?', (m) => `${m[1]} 줘`],
  ['넣고', () => '넣어 줘'],
  ['적고', () => '적어 줘'],
  ['잡고', () => '잡아 줘'],
  ['옮기고', () => '옮겨 줘'],
  ['바꾸고', () => '바꿔 줘'],
  ['미루고', () => '미뤄 줘'],
  ['(크게|작게|넓게|좁게)\\s*하고', (m) => `${m[1]} 해 줘`],
  ['(메모|기록|등록|추가|처리|완료|요청)\\s*하고', (m) => `${m[1]}해 줘`],
  // D-840 했다는 말을 이은 것 — '택시비 2만 원 썼고 점심값 만 원 썼어' · '○○ 잔금 받았고 서류도 받았어'(마디마다 읽힐 때만 나뉜다)
  ['(썼|냈|샀|받았|들어왔|결제했|나갔)고', (m) => `${m[1]}어`],
  // D-849 끝냈다는 말 · 끝내라는 말을 이은 것 — '세무사 통화 끝냈고 잔금 청구는 내일로 미뤄 줘' · '… 끝내고 …'
  ['(끝났|했|마쳤|보냈|다녀왔)고', (m) => `${m[1]}어`],
  ['끝내고', () => '끝내 줘'],
  ['마무리하고', () => '마무리해 줘'],
]

interface Cut {
  /** 나눈 자리(말 안에서) */
  at: number
  left: string
  right: string
  /** 말끝('…고')에서 나눈 것인가(이어 주는 말이 아니라) */
  verb: boolean
}

function cutsOf(text: string): Cut[] {
  const out: Cut[] = []
  for (const m of text.matchAll(new RegExp(JOINER, 'g'))) {
    const at = m.index ?? 0
    out.push({ at, left: text.slice(0, at).trim(), right: text.slice(at + m[0].length).trim(), verb: false })
  }
  for (const [src, back] of VERB_JOIN) {
    const re = new RegExp(`${src}(?:\\s*나서)?\\s*,?\\s+`, 'g')
    for (let m = re.exec(text); m; m = re.exec(text)) {
      // 바로 뒤에 이어 주는 말이 또 오면('적고 그리고 …') 그것까지 뗀다
      const rest = text.slice(m.index + m[0].length).replace(new RegExp(`^${JOIN_WORD}\\s*,?\\s+`), '')
      out.push({ at: m.index, left: `${text.slice(0, m.index)}${back(m)}`.trim(), right: rest.trim(), verb: true })
    }
  }
  // D-840 돈 두 가지를 이어 말한 것 — '택시비 2만 원이랑 점심값 만 원 썼어' → '택시비 2만 원 썼어' + '점심값 만 원 썼어'
  //   금액 바로 뒤의 '이랑 · 랑 · 하고 · 과 · 와 · ,' 에서 나누고, 맨 끝 금액 뒤의 말끝('썼어 · 비용으로 적어 줘')을 앞 마디에도 붙인다
  const norm = normalizeSpoken(text)
  const wons = spokenWons(norm)
  if (wons.length >= 2 && wons.length <= 3) {
    const tail = norm.slice(wons[wons.length - 1].end)
    for (let i = 0; i < wons.length - 1; i++) {
      const join = /^\s*(?:이랑|랑|하고|과|와|,|그리고)\s*,?\s+/.exec(norm.slice(wons[i].end))
      if (!join || !tail.trim()) continue
      // 맨 앞의 날짜 말('어제 택시비 …, 점심값 …')은 뒤 마디에도 같은 날이다
      const lead = pastDateOf(norm.slice(0, wons[0].index), '2000-01-15')?.said ?? ''
      const rest = norm.slice(wons[i].end + join[0].length).trim()
      const right = lead && !pastDateOf(rest.replace(/\d[\d,]*\s*(?:억|만|천)?[\d,\s억만천]*원/g, ' '), '2000-01-15') ? `${lead} ${rest}` : rest
      out.push({ at: wons[i].end, left: `${norm.slice(0, wons[i].end)}${tail}`.trim(), right, verb: false })
    }
  }
  return out.sort((a, b) => a.at - b.at)
}

/** 나눈 마디로 쓰지 않는 갈래 — 화면을 옮기거나(뒤 마디가 사라진다) · 방금 한 일을 되돌리거나 · 그 말만으로 끝나는 것 */
const SOLO: ReadonlySet<CommandPlan['kind']> = new Set<CommandPlan['kind']>(['open', 'nav', 'undo', 'help', 'account'])

const usable = (p: CommandPlan | null): p is CommandPlan => !!p && !SOLO.has(p.kind)

/** '○○도 알려 줘' 의 '도' — 그대로 안 읽힐 때만 떼어 본다 */
const dropAlso = (s: string) => s.replace(/([가-힣A-Za-z0-9)])도(?=\s)/, '$1')

/** 앞 마디의 결과를 가리키는 말('그중에 · 그걸로 · 거기에') — 따로 떼면 뜻이 달라진다 */
const ANAPHORA = /^(?:그\s*중|그걸|그거|그것|그건|이걸|이거|거기|그\s*내용|그\s*결과|위\s*(?:에|의)|방금\s*(?:거|것|그))/

interface Carry {
  id: string
  name: string
}

/**
 * 마디 하나를 길잡이에 읽힌다. 마디에 업체 이름이 없고 앞 마디가 업체 한 곳을 말했으면 —
 * 길잡이가 '고른 업체' 로 읽을 때(D-780 focusClientId · 업체 일만 그 업체로 · 일정 · 내 돈 · 콘텐츠는 그대로)와 같은 뜻으로 읽고,
 * 그렇게 읽힌 마디는 이름을 붙여 혼자서도 같은 뜻이 되게 한다('매출 30억으로 적어 줘' 가 내 장부로 가지 않게 · D-800).
 */
function planPart(part: string, carry: Carry | null, ctx: PlanContext): CompoundPart | null {
  for (const t of [...new Set([part, dropAlso(part)])]) {
    const base = planCommand(t, ctx)
    if (carry && findClients(t, ctx.clients, ctx.aliases ?? {}).length === 0) {
      const scoped = planCommand(t, { ...ctx, focusClientId: carry.id })
      if (usable(scoped) && JSON.stringify(scoped) !== JSON.stringify(base)) {
        const named = `${carry.name} ${t}`
        const again = planCommand(named, ctx)
        if (usable(again)) return { text: named, plan: again }
      }
    }
    if (usable(base)) return { text: t, plan: base }
  }
  return null
}

/**
 * D-956 '한솔테크 통화 완료하고 다음 주 화요일에 다시 연락 · 세무사 통화 끝냈고 금요일에 다시 전화하기' —
 * 뒤 마디의 '다시 …' 는 앞 마디의 상대(업체 · 사람)와 하는 일이다. 그 이름을 붙여 혼자서도 같은 뜻이 되게(전에는 '다시 연락' 만 들어갔다).
 */
const AGAIN_HEAD = /^((?:(?:오늘|내일|모레|글피|(?:이번|다음|다다음)\s*주|담주|[월화수목금토일]요일|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*일|오전|오후|저녁|아침|\d{1,2}\s*시(?:\s*반)?)(?:\s*(?:에|쯤|중에|중))?\s*)*)다시\s/
function withSubject(right: string, left: string, carry: Carry | null, ctx: PlanContext): string {
  const m = AGAIN_HEAD.exec(right)
  if (!m || findClients(right, ctx.clients, ctx.aliases ?? {}).length) return right
  const who = carry?.name ?? /^([가-힣A-Za-z]{2,10})(?=\s|님|랑|하고|와\s|과\s)/.exec(left.replace(/^(?:오늘|어제|방금|아까|지금)\s*/, ''))?.[1] ?? ''
  if (!who || /^(?:다시|오늘|내일|어제|방금|아까|미팅|통화|전화|연락|상담|회의|그거|이거|할\s*일)$/.test(who)) return right
  return `${m[1]}${who} ${right.slice(m[1].length)}`.replace(/\s+/g, ' ').trim()
}

/** verbLimit — 말끝('…고')으로 나눌 수 있는 자리의 끝(그 뒤는 메모에 적을 글이다) */
function split(text: string, carry: Carry | null, ctx: PlanContext, depth: number, verbLimit: number): CompoundPart[] | null {
  for (const cut of cutsOf(text)) {
    if (cut.verb && cut.at >= verbLimit) continue
    if (cut.left.length < 4 || cut.right.length < 4 || ANAPHORA.test(cut.right)) continue
    const left = planPart(cut.left, carry, ctx)
    if (!left) continue
    const names = findClients(left.text, ctx.clients, ctx.aliases ?? {})
    const c = names.length === 1 ? ctx.clients.find((x) => x.id === names[0]) : undefined
    const next: Carry | null = c ? { id: c.id, name: c.companyName } : carry
    const rightText = withSubject(cut.right, left.text, next, ctx)
    const more = depth < 2 ? split(rightText, next, ctx, depth + 1, verbLimit - (text.length - cut.right.length)) : null
    if (more) return [left, ...more]
    const right = planPart(rightText, next, ctx)
    if (right) return [left, right]
  }
  return null
}

/**
 * 한 마디에 여러 일을 이어 말했으면 마디들(2 ~ 3) — 아니면 null(예전처럼 한 말로 읽는다).
 * ctx 는 그 대화창이 길잡이에 주는 것 그대로.
 */
export function compoundParts(raw: string, ctx: PlanContext): CompoundPart[] | null {
  // D-910 붙여 넣은 여러 줄 글은 이어 말한 것이 아니다 — 붙여 넣기 길이 받는다
  if (isKakaoTalk(String(raw ?? ''))) return null
  if (/\n/.test(String(raw ?? '')) && planCommand(String(raw), ctx)?.kind === 'paste') return null
  const text = String(raw ?? '').replace(/\s+/g, ' ').trim().replace(/[.!~]+$/, '')
  if (text.length < 12 || text.length > 160) return null
  const whole = planCommand(text, ctx)
  // 메모는 적을 글이 길게 붙는다 — 그 글 안의 '…주고' 는 시킨 말이 아니다.
  //   '… 메모해 줘 <적을 글>' 꼴이면 '메모해 줘' 앞에서만 말끝으로 나누고(뒤는 적을 글), '<적을 글>이라고 메모해 줘' 꼴이면 말끝으로는 나누지 않는다('그리고' 로 이은 것만).
  const memo = whole?.kind === 'memo' ? MEMO_AT.exec(text) : null
  const memoTail = memo ? (memo[1] ?? '').trim().length >= 2 : false
  if (!memoTail && HEARSAY_END.test(text)) return null
  const verbLimit = whole?.kind !== 'memo' ? Number.POSITIVE_INFINITY : memo && memoTail ? memo.index : 0
  const parts = split(text, null, ctx, 1, verbLimit)
  if (!parts || parts.length < 2) return null
  // 할 일 넣기만 이어 말한 것은 할 일 길잡이가 한 판으로 받는다
  if (parts.every((p) => p.plan.kind === 'todo')) return null
  return parts
}
