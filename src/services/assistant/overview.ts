/**
 * D-748 AI 비서가 OS 전체를 보고 답한다 — 대표(2026-12-04) "AI 비서가 운영 OS 의 모든 걸 다 답해 줄 수 있는 건가?"
 *
 * 물음이 '우리 고객 전체 · 영업 · 내 돈' 을 가리킬 때만, 그 화면의 오른쪽 AI 도우미가 이미 보내는 묶음을 그대로 같이 보낸다:
 *   고객 관리(clientsBundle — 업체마다 한 줄 + OS 추천 칩) · 영업 관리(salesBundle) · 매출 · 비용(moneyBundle).
 * 판정 · 숫자를 따로 만들지 않는다(D-618 — 추천 칩은 고객 관리 카드 띠와 같은 cardRecoChips).
 * 평소 물음 · 업체 하나를 물을 때는 싣지 않는다(물음과 상관없는 고객 목록 · 돈을 AI 에 보내지 않게 · 자료를 아끼게).
 * 순수 함수는 여기(단위 시험) — 묶기는 turn.ts buildTurnContext.
 */

export type OverviewScope = 'clients' | 'sales' | 'money' | 'cost'

/** '우리 고객 전체' 를 분명히 가리키는 말 — 업체 하나를 물을 때도 목록을 같이 */
const ALL_CLIENTS = /우리\s*고객|내\s*고객|고객\s*(중|들|전체|목록|명단|전부)|(전체|모든|전부)\s*(고객|업체|회사)|업체\s*(중|들|전체|목록)|몇\s*(곳|군데)|어느\s*(곳|업체|회사|고객)|어떤\s*(업체|회사|고객)들?/
/** 업체를 하나도 묻지 않았을 때만 목록을 부르는 말 */
const CLIENT_HINT = /연락\s*(할|안\s*한|못\s*한|해야|드릴)|조용한|오래\s*(된|연락)|먼저\s*(연락|챙|전화)|계약\s*고객|잠재\s*고객|우선순위|누구(부터|한테|에게)/
/** 영업 흐름 — 잠재고객 · 단계 · 계약 가능성 */
const SALES = /영업|파이프라인|잠재\s*고객|계약\s*(가능|직전|앞둔|임박|될\s*만한)|클로징|제안\s*(중|단계|한\s*곳)|미팅\s*(중|단계|한\s*곳)|이번\s*달\s*계약/
/** 내 돈 — 들어올 · 들어온 · 밀린 돈 */
const MONEY = /매출|수금|미수|들어올\s*돈|들어온\s*돈|받을\s*돈|밀린\s*돈|못\s*받은|입금|남는\s*돈|순이익|현금|돈\s*(흐름|얼마|계산|사정)|이번\s*달\s*(돈|얼마|수입)|지난\s*달\s*(돈|얼마|수입)|수입/
/** 나갈 돈 — 비용 · 정기 결제(업체 일의 '비용'(연구소 설립 비용 같은)과 갈리게 내 · 우리 · 달 · 정기 결제만) */
const COST = /(내|우리|이번\s*달|지난\s*달|올해|회사|사무실)\s*(비용|지출)|지출|나가는\s*돈|나갈\s*돈|정기\s*결제|구독료|카드\s*값|비용\s*(줄|아끼|절약|정리|분석)/

/**
 * 물음이 가리키는 OS 전체 자료.
 * hasFocus = 물음(또는 대화)에 업체가 잡혔는지 — 업체 하나를 물으면 '매출' 은 그 업체 매출이라 내 돈을 싣지 않는다.
 */
export function overviewScopes(question: string, hasFocus: boolean): OverviewScope[] {
  const q = String(question ?? '')
  const out: OverviewScope[] = []
  const all = ALL_CLIENTS.test(q)
  if (all || (!hasFocus && CLIENT_HINT.test(q))) out.push('clients')
  if (SALES.test(q) && (all || !hasFocus)) out.push('sales')
  if (!hasFocus && MONEY.test(q)) out.push('money')
  if (!hasFocus && COST.test(q)) out.push('cost')
  return out
}

/** 매출 · 비용 묶음에서 실을 칸(앞에서부터 — 칸 자리가 모자라면 뒤에서 뺀다) */
export function moneySectionsFor(scopes: readonly OverviewScope[], ym: string): string[] {
  const names: string[] = []
  if (scopes.includes('money')) names.push(`이번 달(${ym}) 들어올 돈 · 들어온 돈`, '앞으로 6달(달마다)')
  if (scopes.includes('cost')) {
    if (!names.includes('앞으로 6달(달마다)')) names.push('앞으로 6달(달마다)')
    names.push('이번 달 비용 분류별', '정기 결제(지금 쓰는 것)', '최근 6달 비용(한 번씩 쓴 것)')
  }
  return names
}

/** 화면 한 줄 — '고객 전체 23곳 · 영업 8곳 · 이번 달 돈' */
export function overviewLabel(sent: { clients?: number; sales?: number; money?: boolean; cost?: boolean }): string {
  return [
    sent.clients ? `고객 전체 ${sent.clients}곳` : '',
    sent.sales ? `영업 ${sent.sales}곳` : '',
    sent.money ? '이번 달 돈' : '',
    sent.cost ? '비용' : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * 전체 자료는 짧게 — 업체 한 줄에서 메모 · 고민 같은 긴 글은 뺀다(업체 하나를 물으면 그 업체 묶음에 다 있다).
 * 서버 글자 예산(4만 자)을 전체 자료가 다 먹으면 뒤에 오는 할 일 · 앞선 대화가 잘린다 — 그래서 전체 자료는 OVERVIEW_CHARS 안.
 */
export const OVERVIEW_DROP_KEYS = ['메모', '고민']
export const OVERVIEW_CHARS = 18000

type Row = Record<string, unknown>
interface Sec {
  name: string
  rows: Row[]
  total?: number
}

/** 칸마다 긴 글 칸을 빼고 · 모두 합쳐 budget 자 안이 되게 뒤쪽 줄부터 뺀다(빠진 수는 total 로 남아 서버가 '(n건 더 — 줄임)') */
export function slimOverview<T extends Sec>(sections: readonly T[], budget = OVERVIEW_CHARS, drop: readonly string[] = OVERVIEW_DROP_KEYS): T[] {
  const slim = sections.map((s) => ({ ...s, rows: s.rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !drop.includes(k)))) }))
  const size = (r: Row) => JSON.stringify(r).length
  let used = slim.reduce((n, s) => n + s.rows.reduce((m, r) => m + size(r), 0), 0)
  // 줄이 가장 많은 칸부터 한 줄씩 — 한 칸만 바닥나지 않게
  while (used > budget) {
    const big = slim.reduce((a, b) => (b.rows.length > a.rows.length ? b : a))
    if (big.rows.length <= 1) break
    const r = big.rows.pop() as Row
    used -= size(r)
  }
  return slim.map((s, i) => {
    const before = sections[i].rows.length
    const total = Math.max(sections[i].total ?? before, before)
    return s.rows.length < total ? { ...s, total } : s
  })
}

/** 서버가 받는 칸 수(api/_ai/assists.js buildAssistPrompt · homeAsk mergeBundles 와 같은 한도) */
export const MAX_SECTIONS = 12

/** 칸 자리 나누기 — 고정 칸(기억 · 첨부 · 할 일 · 앞선 대화 …)을 먼저 두고 남은 자리에 업체 · 전체 자료를 앞에서부터 */
export function fitSections<T>(fixed: number, groups: readonly T[][], max = MAX_SECTIONS): T[][] {
  let room = Math.max(0, max - fixed)
  return groups.map((g) => {
    const take = g.slice(0, room)
    room -= take.length
    return take
  })
}
