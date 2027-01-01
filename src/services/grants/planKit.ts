/**
 * D-1096 신청서 준비 — 심사 항목대로 대표님께 여쭙고 · 답을 모아 드리고 · 대표님이 쓴 글을 점검한다.
 *
 * **글을 대신 써 주지 않는다**(까닭은 planForm 머리). 여기서 나가는 글은 셋뿐이다 —
 *  ① 여쭤볼 것 문구(`planAskMessage`) ② 대표님 말씀과 우리 기록의 숫자를 심사 항목대로 모은 한 장(`planNotes`) ③ 점검 결과(`planCheck` — 화면에만).
 * 규칙 계산 · 외부 호출 0. 답 · 글은 모듈 기록 `grants/plans` 한 줄(신청 건마다)에 남는다(새 표 0 · 업체 기록을 무겁게 하지 않는다).
 */
import type { ClientOpsRecord, FundingApplication } from '../../types/clientOps'
import { josa } from '../../lib/josa'
import { readFact, usableFactValue } from '../customerFacts'
import { customerWho } from '../customerWho'
import { talkNumbers } from '../homeAsk/homeTalk'
import { formatKrwCompact } from '../../lib/format'
import { yearsInBusiness } from '../clientOpsProfile'
import { credentialsOf } from './grantProfile'
import { CERT_LABEL } from './grantMatch'
import { formDocLine, planFormOf, selfRuleOf, type PlanAsk, type PlanFactKey, type PlanForm, type PlanItem } from './planForm'

export interface PlanRecord {
  /** 여쭌 것의 답 — PlanAsk.id → 대표님 말씀 */
  answers: Record<string, string>
  /** 대표님이 쓰신 글(점검하려고 붙여 넣은 것) */
  draft: string
  /** 마지막으로 보낸 문구의 물음 차례 — 답장의 '3번' 이 무엇인지 안다 */
  sent: string[]
  /** 물어본 날(사람이 [보냈어요] 를 누른 날 · '' = 아직) */
  sentOn: string
}

export const EMPTY_PLAN: PlanRecord = { answers: {}, draft: '', sent: [], sentOn: '' }
export const PLAN_ANSWER_MAX = 2000
export const PLAN_DRAFT_MAX = 40_000

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')

export function normalizePlan(raw: unknown): PlanRecord {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const answers: Record<string, string> = {}
  const a = (r.answers && typeof r.answers === 'object' ? r.answers : {}) as Record<string, unknown>
  for (const [k, v] of Object.entries(a).sort(([x], [y]) => (x < y ? -1 : 1))) if (/^[a-z-]{2,40}$/.test(k) && str(v, PLAN_ANSWER_MAX).trim()) answers[k] = str(v, PLAN_ANSWER_MAX)
  const sent = Array.isArray(r.sent) ? r.sent.filter((x): x is string => typeof x === 'string' && /^[a-z-]{2,40}$/.test(x)).slice(0, 40) : []
  const on = str(r.sentOn, 10)
  return { answers, draft: str(r.draft, PLAN_DRAFT_MAX), sent, sentOn: /^20\d{2}-\d{2}-\d{2}$/.test(on) ? on : '' }
}

/* ------------------------------------------------------------------ */
/* 우리 기록의 숫자                                                       */
/* ------------------------------------------------------------------ */

export interface PlanFact {
  label: string
  value: string
  /** 아직 확인 안 된 값(예상 · 들은 말) */
  loose?: boolean
}

const won = (v: string): string => {
  const n = Number(v.replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) && v.trim() ? formatKrwCompact(n) : ''
}

/** 이 항목에 쓸 우리 기록 — 적혀 있는 것만(없으면 빈 배열). 연락처 · 번호 · 주민등록번호는 넣지 않는다 */
export function planFacts(record: ClientOpsRecord, keys: readonly PlanFactKey[], today: string): PlanFact[] {
  const out: PlanFact[] = []
  const fact = (key: string, asWon = false) => {
    const f = readFact(record, key)
    if (!f || f.status === 'missing' || !f.value.trim()) return
    const value = asWon ? won(f.value) : f.value.trim()
    if (!value) return
    const asOf = record.factMeta?.[key]?.asOf ?? ''
    out.push({ label: f.label, value: `${value}${/^20\d{2}$/.test(asOf) ? `(${asOf}년)` : ''}`, ...(f.status === 'estimated' ? { loose: true } : {}) })
  }
  for (const k of keys) {
    if (k === 'company') {
      const est = usableFactValue(record, 'establishedAt')
      const years = est ? (yearsInBusiness(est, today)?.fullYears ?? null) : null
      if (est) out.push({ label: '설립일', value: `${est}${years !== null ? `(만 ${years}년)` : ''}` })
      fact('businessItem')
    } else if (k === 'sales') {
      fact('revenue', true)
      fact('expectedRevenue', true)
    } else if (k === 'people') fact('employeeCount')
    else if (k === 'customers') fact('mainCustomers')
    else if (k === 'money') {
      fact('operatingProfit', true)
      fact('totalAssets', true)
      fact('totalLiabilities', true)
    } else {
      const held = credentialsOf(record, today)
      if (held.certs.length) out.push({ label: '보유 인증', value: held.certs.map((c) => CERT_LABEL[c]).join(' · ') })
      const patents = usableFactValue(record, 'patents').trim()
      if (patents && !/^(없음|아니오|아니요|-)$/.test(patents)) out.push({ label: '특허', value: patents.slice(0, 80) })
    }
  }
  return out
}

/* ------------------------------------------------------------------ */
/* 묶음                                                                  */
/* ------------------------------------------------------------------ */

export interface PlanKitItem extends PlanItem {
  known: PlanFact[]
  open: PlanAsk[]
  done: number
}

export interface PlanKit {
  form: PlanForm
  docLine: string
  self: ReturnType<typeof selfRuleOf>
  items: PlanKitItem[]
  /** 아직 답이 없는 것 — 문구의 번호 순서 */
  open: PlanAsk[]
  asked: number
  done: number
}

export function planKit(record: ClientOpsRecord, app: Pick<FundingApplication, 'programName' | 'fund'>, plan: PlanRecord, today: string): PlanKit {
  const form = planFormOf(app)
  const items = form.items.map((it) => {
    const open = it.asks.filter((a) => !plan.answers[a.id]?.trim())
    return { ...it, known: planFacts(record, it.facts ?? [], today), open, done: it.asks.length - open.length }
  })
  const asked = items.reduce((n, x) => n + x.asks.length, 0)
  const open = items.flatMap((x) => x.open)
  return { form, docLine: formDocLine(form, app), self: selfRuleOf(form), items, open, asked, done: asked - open.length }
}

const nameOf = (app: Pick<FundingApplication, 'programName'>): string => app.programName.trim() || '이번 신청'

/** 여쭤볼 것 문구 — 답이 없는 것만. 다 답하셨으면 '' */
export function planAskMessage(record: ClientOpsRecord, app: Pick<FundingApplication, 'programName' | 'fund'>, kit: PlanKit): string {
  if (!kit.open.length) return ''
  return [
    `안녕하세요, ${customerWho(record)}.`,
    '',
    `'${nameOf(app)}' 신청서는 대표님께서 직접 쓰셔야 하는 글이라, ${kit.form.usual ? '쓰실 때 꼭 들어가야 할 것' : '심사에서 보는 것'}부터 먼저 여쭙니다.`,
    '아시는 만큼 편하게 짧게 적어 주세요. 번호만 붙여 답해 주셔도 됩니다.',
    '',
    ...kit.open.map((a, i) => `${i + 1}. ${a.q}`),
    '',
    '답해 주시면 항목대로 모아 다시 보내 드리고, 쓰신 글에 빠진 곳은 없는지 함께 보겠습니다. 감사합니다.',
  ].join('\n')
}

/** 대표님 말씀 · 숫자를 심사 항목대로 모은 한 장 — 대표님이 보고 쓰실 재료(글을 지어 잇지 않는다) */
export function planNotes(record: ClientOpsRecord, app: Pick<FundingApplication, 'programName' | 'fund'>, kit: PlanKit, plan: PlanRecord): string {
  const blocks = kit.items.map((it) => {
    const lines = [`■ ${it.title}${it.points ? ` (${it.points})` : ''}`, `${kit.form.usual ? '들어갈 것' : '심사에서 보는 것'}: ${it.looks}`]
    if (it.known.length) lines.push(`확인된 숫자: ${it.known.map((f) => `${f.label} ${f.value}${f.loose ? '(예상)' : ''}`).join(' · ')}`)
    for (const a of it.asks) {
      const said = plan.answers[a.id]?.trim()
      lines.push(said ? `- ${a.q}\n  → ${said.replace(/\n+/g, '\n    ')}` : `- ${a.q}\n  → (아직)`)
    }
    return lines.join('\n')
  })
  return [
    `[${nameOf(app)} — 신청서에 쓸 재료]`,
    record.companyName.trim(),
    '',
    blocks.join('\n\n'),
    '',
    '※ 신청서는 대표님 말씀으로 직접 쓰시고 직접 내셔야 합니다. 쓰신 글을 보내 주시면 빠진 항목과 맞지 않는 숫자가 없는지 함께 보겠습니다.',
    kit.form.usual ? '' : `※ 심사 항목은 ${kit.docLine.replace(/예요 — .*$|이에요 — .*$|에서 확인했어요$/, '')}에 적힌 것입니다.`,
  ]
    .filter((l, i, all) => l !== '' || all[i - 1] !== '')
    .join('\n')
    .trim()
}

/* ------------------------------------------------------------------ */
/* 대표님이 쓰신 글 점검                                                   */
/* ------------------------------------------------------------------ */

export type PlanFindingKind = 'missing' | 'number' | 'blank' | 'claim' | 'same' | 'name'

export interface PlanFinding {
  kind: PlanFindingKind
  text: string
  /** 대표님께 그대로 보내도 되는 글 — 다른 업체 이름이 든 것은 비운다(보내지 않는다) */
  say: string
}

/** 다른 업체의 신청서 글 — 똑같은 문장이 있는지 본다 */
export interface OtherPlan {
  clientId: string
  companyName: string
  draft: string
}

const BLANK_RE = /\[[^\]\n]{0,40}(?:직접\s*적기|입력|작성|기재)[^\]\n]{0,40}\]|[○◯]{2,}|(?<![A-Za-z])O{2,}(?![A-Za-z])|_{3,}|…{2,}|\(\s*\)/g
const CLAIM_RE = /(?:국내|세계|업계|전국)\s*(?:최초|유일|1위|최고)|100\s*%|무조건|반드시\s*(?:성공|선정)|독보적/g

const sentences = (text: string): string[] =>
  text
    .split(/[\n.!?。]+/)
    .map((s) => s.replace(/[^가-힣A-Za-z0-9]/g, ''))
    .filter((s) => s.length >= 18)

const amount = (v: string): number => Number(v.replace(/[^\d.-]/g, '')) || 0

/** 글의 회사 숫자가 기록과 다른가 — 같은 해(또는 해를 안 적은) 숫자만 · 5% 안은 같은 것으로 */
function numberFindings(text: string, record: ClientOpsRecord, today: string): PlanFinding[] {
  const out: PlanFinding[] = []
  for (const n of talkNumbers(text, Number(today.slice(0, 4)))) {
    if (n.key === 'expectedRevenue') continue
    const f = readFact(record, n.key)
    if (!f || f.status === 'missing' || f.status === 'estimated') continue
    const asOf = record.factMeta?.[n.key]?.asOf ?? ''
    if (n.asOf && asOf && n.asOf !== asOf.slice(0, 4)) continue
    const a = amount(n.value)
    const b = amount(f.value)
    if (!a || !b || Math.abs(a - b) <= Math.max(Math.abs(b) * 0.05, n.key === 'employeeCount' ? 0 : 1)) continue
    const ours = n.key === 'employeeCount' ? `${b}명` : formatKrwCompact(b)
    const both = `글에는 ${n.display}, %에는 ${ours}${asOf ? `(${asOf.slice(0, 4)}년)` : ''}`
    out.push({
      kind: 'number',
      text: `${josa(n.label, '이/가')} ${both.replace('%', '우리 기록')}이에요 — 어느 쪽이 맞는지 봐 주세요`,
      say: `${josa(n.label, '이/가')} ${both.replace('%', '저희가 받은 자료')}으로 되어 있습니다. 어느 쪽이 맞는지 확인 부탁드립니다.`,
    })
  }
  const est = usableFactValue(record, 'establishedAt')
  const said = /(20\d{2}|19\d{2})\s*년(?:\s*\d{1,2}\s*월)?(?:\s*\d{1,2}\s*일)?\s*(?:에\s*)?(?:설립|창업|개업|창립)/.exec(text)
  if (est && said && said[1] !== est.slice(0, 4)) out.push({ kind: 'number', text: `설립한 해가 글에는 ${said[1]}년, 우리 기록에는 ${est.slice(0, 4)}년이에요 — 등기부 · 사업자등록증으로 확인해 주세요`, say: `설립한 해가 글에는 ${said[1]}년, 저희가 받은 자료에는 ${est.slice(0, 4)}년으로 되어 있습니다. 확인 부탁드립니다.` })
  return out
}

/** 대표님이 쓰신 글 점검 — 짚기만 한다(고쳐 쓰지 않는다). 글이 너무 짧으면 빈 배열 */
export function planCheck(text: string, record: ClientOpsRecord, form: PlanForm, today: string, others: readonly OtherPlan[] = [], clients: readonly { id: string; companyName: string }[] = []): PlanFinding[] {
  const t = text.replace(/\r/g, '').trim()
  if (t.length < 60) return []
  const out: PlanFinding[] = []
  // 가장 무거운 것부터 — 다른 회사 글이 섞였나
  const mine = new Set(sentences(t))
  for (const o of others) {
    if (o.clientId === record.id || !o.draft.trim()) continue
    const same = new Set(sentences(o.draft).filter((s) => mine.has(s)))
    if (same.size) out.push({ kind: 'same', text: `'${o.companyName}' 글과 똑같은 문장이 ${same.size}개 있어요 — 비슷한 사업계획서는 두 회사 모두 떨어질 수 있어요(창업지원사업 공고)`, say: '' })
  }
  const flat = t.replace(/\s/g, '')
  const plain = (s: string) => s.replace(/주식회사|유한회사|㈜|\(주\)|\(유\)|\s/g, '')
  const me = plain(record.companyName)
  for (const c of clients) {
    const name = plain(c.companyName)
    if (c.id === record.id || name.length < 3 || name === me || me.includes(name) || !flat.includes(name)) continue
    if (usableFactValue(record, 'mainCustomers').replace(/\s/g, '').includes(name)) continue
    out.push({ kind: 'name', text: `다른 업체 이름 '${name}' 이 들어 있어요 — 거래처가 아니면 빼 주세요`, say: '' })
    if (out.length > 6) break
  }
  const blanks = [...new Set((t.match(BLANK_RE) ?? []).map((s) => s.trim()))]
  if (blanks.length) {
    const where = `${blanks.slice(0, 3).join(' ')}${blanks.length > 3 ? ` 외 ${blanks.length - 3}곳` : ''}`
    out.push({ kind: 'blank', text: `아직 안 채운 자리가 있어요 — ${where}`, say: `아직 비어 있는 자리가 있습니다: ${where}` })
  }
  out.push(...numberFindings(t, record, today))
  for (const it of form.items) if (it.cue && !it.cue.test(t)) out.push({ kind: 'missing', text: `'${it.title}'${it.points ? `(${it.points})` : ''} 이야기를 못 찾았어요 — ${it.looks}`, say: `'${it.title}' 부분이 잘 보이지 않습니다. ${form.usual ? '꼭 들어갈 것은' : '심사에서 보는 것은'} '${it.looks}' 입니다.` })
  if ((t.match(/\d/g) ?? []).length < 4) out.push({ kind: 'missing', text: '숫자가 거의 없어요 — 판 금액 · 만드는 양 · 걸리는 시간처럼 셀 수 있는 것을 넣어 주세요', say: '숫자가 거의 없습니다. 판 금액 · 만드는 양 · 걸리는 시간처럼 셀 수 있는 것을 넣어 주시면 좋겠습니다.' })
  const claims = [...new Set((t.match(CLAIM_RE) ?? []).map((s) => s.replace(/\s+/g, ' ').trim()))]
  if (claims.length) {
    const words = `'${claims.slice(0, 3).join("' · '")}'`
    out.push({ kind: 'claim', text: `${words} — 보여 줄 근거(특허 · 시험 성적서 · 통계)가 있는지 확인해 주세요`, say: `${words} 같은 말은 보여 줄 근거(특허 · 시험 성적서 · 통계)가 있을 때만 쓰시는 것이 안전합니다.` })
  }
  return out
}

/** 짚은 것을 대표님께 보내는 문구 — 고칠지는 대표님이 정하신다. 보낼 것이 없으면 '' */
export function planFixMessage(record: ClientOpsRecord, app: Pick<FundingApplication, 'programName'>, findings: readonly PlanFinding[]): string {
  const say = findings.map((f) => f.say).filter(Boolean)
  if (!say.length) return ''
  return [`안녕하세요, ${customerWho(record)}.`, '', `보내 주신 '${nameOf(app)}' 신청서 글을 잘 읽었습니다. 내시기 전에 한 번 더 보시면 좋을 곳을 알려 드립니다.`, '', ...say.map((t, i) => `${i + 1}. ${t}`), '', '대표님께서 고치신 뒤 다시 보내 주시면 한 번 더 보겠습니다. 감사합니다.'].join('\n')
}

/** AI 비서에게 읽혀 물을 것 찾기 — 대신 쓰게 하지 않는다 */
export function planReviewAsk(app: Pick<FundingApplication, 'programName'>, kit: PlanKit): string {
  return [
    `붙인 글은 고객사 대표님이 '${nameOf(app)}' 신청서에 쓰려고 직접 쓴 글(또는 답)이야.`,
    `${kit.form.usual ? '꼭 들어갈 것' : '심사 항목'}은 ${kit.items.map((i) => `${i.title}${i.points ? `(${i.points})` : ''}: ${i.looks}`).join(' / ')}.`,
    '항목마다 ① 빠진 것 ② 앞뒤가 안 맞는 것 ③ 근거가 없는 숫자 · 주장만 짧게 짚고, 대표님께 여쭤볼 질문으로 바꿔 줘.',
    '글을 대신 쓰거나 고쳐 쓰지 마 — 신청서는 대표님이 직접 써야 해. 선정 가능성도 말하지 마.',
  ].join('\n')
}
