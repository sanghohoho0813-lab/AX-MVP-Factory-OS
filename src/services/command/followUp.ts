/**
 * D-833 이어 묻기 — "한솔테크 전화번호 뭐야" 다음의 "주소는?" · "오늘 일정 뭐 있어" 다음의 "내일은?" · "다움에너지는?"
 *
 * 대표(2026-12-08): "중소기업 컨설팅계의 LLM 처럼." 대화는 앞 말을 이어 묻는다 — 오늘 대화창은 말마다 따로 읽어
 * 이어 묻는 짧은 말을 못 알아들었다(대화로 넘어가 엉뚱한 답 · 업체 이름만 말한 것으로 읽음).
 *
 * 여기는 이어 묻는 말을 **온전한 말로 고쳐 주기만** 한다(규칙 · AI 가 아니다) — 고친 말은 같은 길잡이(planCommand)가 읽는다.
 *  ① 때만 바꿔 묻기 — 앞 물음의 때 말을 바꾼다('오늘 일정 뭐 있어' → '내일은?' = '내일 일정 뭐 있어')
 *  ② 업체만 바꿔 묻기 — 앞 물음의 업체를 바꾼다('한솔테크 전화번호 뭐야' → '다움에너지는?' = '다움에너지 전화번호 뭐야')
 *  ③ 업체 이어받기 — 업체 이름 없이 그 업체 일을 물으면 앞 말의 업체로('주소는?' = '한솔테크 주소는?')
 * 지키는 것:
 *  - **묻는 말만** 이어받는다. 앞 말이 바꾸는 말(수금 처리 · 영업 단계 · 메모 · 할 일)이었으면 ① ② 는 하지 않고,
 *    ③ 도 읽는 답(업체 한 줄 · 보낼 문구 · 최근 기록)으로 읽힐 때만 — 말한 적 없는 업체에 무엇을 적지 않는다.
 *  - 그 말만으로 이미 읽히는 말은 건드리지 않는다(업체 이름만 말한 것 '다움에너지는?' 만 ② 가 먼저).
 *  - 10분이 지난 앞 말은 잊는다.
 */
import { findClients, normName, tokensOf } from '../homeAsk/homeAsk'
import { planCommand, type CommandPlan, type PlanContext } from './router'

export interface LastSay {
  /** 앞에 한 말(이어받아 고친 말이면 고친 말) */
  q: string
  /** 한 때(ms) */
  at: number
}

export interface FollowUp {
  /** 온전한 말로 고친 것 */
  text: string
  why: 'period' | 'client' | 'carry'
}

const WINDOW_MS = 10 * 60 * 1000

/** 때를 가리키는 말(앞 물음에서 찾아 바꿀 것) */
const PERIOD = '(?:오늘|내일|모레|글피|어제|그저께|그제|이번\\s*주|다음\\s*주|담주|지난\\s*주|저번\\s*주|이번\\s*달|지난\\s*달|저번\\s*달|다음\\s*달|올해|작년|[월화수목금토일]요일|\\d{1,2}\\s*월(?:\\s*\\d{1,2}\\s*일)?)'
/** 때만 말한 이어 묻기 — '내일은?' · '지난달은' · '금요일도' */
const PERIOD_ONLY = new RegExp(`^(?:그럼\\s*|그러면\\s*)?(${PERIOD})(?:은|는|도|엔|에는|에)?(?:요)?\\s*\\??$`)
const PERIOD_IN = new RegExp(PERIOD)

/** 묻는 말(읽기만 하는 답)인가 — 이어받아 다시 물어도 아무것도 바뀌지 않는 갈래 */
const readOnly = (p: CommandPlan | null): boolean =>
  !!p &&
  (p.kind === 'schedule' || p.kind === 'money' || p.kind === 'week' || p.kind === 'history' || p.kind === 'inbox' || p.kind === 'notices' || p.kind === 'brief' || p.kind === 'list' || p.kind === 'grants' || (p.kind === 'client' && (p.ask.kind === 'info' || p.ask.kind === 'text')))

const sameKind = (a: CommandPlan | null, b: CommandPlan | null): boolean => !!a && !!b && a.kind === b.kind && (a.kind !== 'client' || b.kind !== 'client' || a.ask.kind === b.ask.kind)

/** 앞 말에서 그 업체를 가리킨 낱말(이름 · 앞부분 · 별명) */
function clientToken(q: string, clientId: string, ctx: PlanContext): string | null {
  for (const t of tokensOf(q)) if (findClients(t, ctx.clients, ctx.aliases ?? {}).includes(clientId)) return t
  return null
}

/**
 * 이어 묻는 말이면 온전한 말로 — 아니면 null(그 말 그대로 읽는다).
 * now · last.at 은 ms. ctx 는 그 대화창이 길잡이에 주는 것 그대로.
 */
export function followUp(raw: string, last: LastSay | null, now: number, ctx: PlanContext): FollowUp | null {
  const t = String(raw ?? '').replace(/\s+/g, ' ').trim()
  if (!last || now - last.at > WINDOW_MS || t.length < 2 || t.length > 24) return null
  const lastPlan = planCommand(last.q, ctx)
  const lastIds = findClients(last.q, ctx.clients, ctx.aliases ?? {})
  const lastClient = lastIds.length === 1 ? ctx.clients.find((c) => c.id === lastIds[0]) : undefined
  const mine = planCommand(t, ctx)
  // 끝의 '는 · 도' 를 뗀 것이 업체 이름뿐인가('다움에너지는?' · '다움에너지도')
  const tail = /(?:은|는|도)(?:요)?\s*\??$/.test(t)
  const stemPlan = tail ? planCommand(t.replace(/(?:은|는|도)(?:요)?\s*\??$/, ''), ctx) : null
  const named = stemPlan?.kind === 'client' && stemPlan.ask.kind === 'info' && stemPlan.ask.bare === true ? stemPlan.ask.clientId : ''

  // ① 때만 바꿔 묻기 — 앞 물음이 묻는 말이고 때 말이 들어 있을 때
  const period = PERIOD_ONLY.exec(t)
  if (period && readOnly(lastPlan) && PERIOD_IN.test(last.q)) {
    const text = last.q.replace(PERIOD_IN, period[1])
    if (text !== last.q && sameKind(planCommand(text, ctx), lastPlan)) return { text, why: 'period' }
  }

  // ② 업체만 바꿔 묻기 — '다움에너지는?' · '다움에너지도'(끝에 '는 · 도' 가 붙은 업체 이름뿐인 말)
  if (named && lastClient && readOnly(lastPlan) && named !== lastClient.id) {
    const token = clientToken(last.q, lastClient.id, ctx)
    const next = ctx.clients.find((c) => c.id === named)
    if (token && next) {
      const text = last.q.replace(token, next.companyName)
      if (sameKind(planCommand(text, ctx), lastPlan)) return { text, why: 'client' }
    }
  }

  // ③ 업체 이어받기 — 그 말만으로는 안 읽히고 · 업체 이름이 없고 · 앞 말이 업체 한 곳을 말했을 때(읽는 답으로 읽힐 때만)
  if (!mine && lastClient && !ctx.focusClientId && findClients(t, ctx.clients, ctx.aliases ?? {}).length === 0) {
    const said = t.replace(/^(?:그럼|그러면|그리고|또)\s+/, '').replace(/^(?:거기|그\s*업체|그\s*회사|그\s*곳|그쪽)\s*/, '')
    const text = `${lastClient.companyName} ${said}`
    const plan = planCommand(text, ctx)
    // 업체 한 줄 · 보낼 문구 · 최근 기록 · 판정 물음(판정은 그 업체 자료로 대화가 답한다) — 무엇을 적는 말은 이어받지 않는다
    const readable = !!plan && (plan.kind === 'history' || (plan.kind === 'client' && (plan.ask.kind === 'text' || plan.ask.kind === 'verdict' || (plan.ask.kind === 'info' && !plan.ask.bare))))
    if (readable && normName(said).length >= 2) return { text, why: 'carry' }
  }
  return null
}
