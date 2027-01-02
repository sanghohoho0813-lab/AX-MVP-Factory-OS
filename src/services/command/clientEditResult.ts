/**
 * D-775 · D-776 말로 영업 단계 옮기기 · 업체 정보 고치기 — 무엇을 저장하고 어떤 한 장을 보일지(순수 함수).
 * 영업 단계는 보드와 같은 함수(withSalesStage · salesMoveBlocked)로 — 규칙을 따로 만들지 않는다.
 * 되돌리기는 그때의 최신 기록에 이 한 번만 거꾸로 얹는다(그 사이 다른 칸을 고쳤어도 그대로).
 * 사람 이름 · 전화는 결과 줄에만(머리 글 · AI · 소리에는 안 씀 — D-767).
 */
import { josa } from '../../lib/josa'
import { SALES_STAGE_LABEL, emptySales, type ClientOpsRecord } from '../../types/clientOps'
import { withActivity } from '../clientOpsActivity'
import { withFee, withService } from '../clientOpsService'
import { SERVICE_STATUS_LABEL } from '../../content/clientOpsCatalog'
import { doneClaimText, newDoneClaims } from '../feeStatus'
import { EVERY_WORD, termGuess } from '../feeEvery'
import { addYm, askableFees, countUntil, dayWord, defaultCount, monthlyDues, monthlySeries, nextFirst, undoMonthly, withMonthly, ymOfDay } from '../monthlyFee'
import { contractEnd } from '../contractRenewal'
import { todayLocalDate } from '../../lib/appClock'
import { FEE_WORDS, monthSaid } from './feeCommand'
import { readFact, withFactValue } from '../customerFacts'
import { salesMoveBlocked, salesStageOf, withSalesStage } from '../salesPipeline'
import { EDIT_FIELD_LABEL, type ClientEditCommand, type StageCommand } from './clientEdit'
import type { CommandResult } from './types'
import { won } from './types'

export type ActOutcome =
  /** 저장하지 않는다 — 한 장만 */
  | { type: 'info'; result: CommandResult }
  /** 저장하지 않고 그 일을 하는 화면으로(계약 완료 창) */
  | { type: 'go'; path: string; toast: string }
  | { type: 'write'; next: ClientOpsRecord; revert: (latest: ClientOpsRecord) => ClientOpsRecord; result: CommandResult; undoLabel: string }

/** D-904 바꾸기 전에 한 번 누르는 판의 단추 — 가리키는 말('거기 · 그 업체')로 이어받은 영업 단계 · 업체 정보 고치기 */
export const APPLY_ACTION = 'apply:go'

/**
 * D-904 저장하기 전의 한 장 — 누구 것이 무엇에서 무엇으로 바뀌는지 그대로 보여 주고 단추 하나.
 * 바뀔 줄(rows)은 저장 뒤의 한 장과 같다(판을 따로 짓지 않는다) · '바꿨어요' 라고 쓰지 않는다(아직 안 바꿨다).
 */
export function askBeforeWrite(out: Extract<ActOutcome, { type: 'write' }>, name: string): CommandResult {
  const stage = out.result.kind === 'stage'
  const svc = out.undoLabel.endsWith('업무 상태 바꾸기')
  const add = /(매달|(?:석 달|반년|해)마다) 받는 돈 넣기$/.exec(out.undoLabel)?.[1] ?? ''
  return {
    ...out.result,
    // '지금' 줄은 아직 그 값이 아니다 — '바꾼 뒤' 로
    rows: out.result.rows.map((r) => (r.label === '지금' ? { ...r, label: '바꾼 뒤' } : r)),
    title: stage ? `${name} — 영업 단계를 이렇게 옮길까요?` : svc ? `${name} — 업무 상태를 이렇게 바꿀까요?` : add ? `${name} — ${add} 받는 돈으로 넣을까요?` : `${name} — 이렇게 바꿀까요?`,
    notes: ['맞으면 아래 단추를 누르세요 — 누르기 전에는 바뀌지 않아요'],
    actions: [{ id: APPLY_ACTION, label: stage ? '이렇게 옮기기' : add ? '넣기' : '이렇게 바꾸기', primary: true }],
  }
}

const clientPath = (id: string) => `/ops/clients/${encodeURIComponent(id)}`
const BOARD = { label: '영업 보드 열기', path: '/sales/board' }

export function stageOutcome(cmd: StageCommand, record: ClientOpsRecord, at: string = new Date().toISOString()): ActOutcome {
  const name = record.companyName
  const from = salesStageOf(record)
  const to = cmd.stage
  const base = { kind: 'stage', heard: [cmd.heard], aiText: '' }
  if (from === to) {
    return { type: 'info', result: { ...base, ok: true, title: `${name} — 이미 '${SALES_STAGE_LABEL[to]}' 단계예요`, rows: [], links: [BOARD] } }
  }
  const blocked = salesMoveBlocked(record, to)
  if (blocked) {
    return { type: 'info', result: { ...base, ok: false, title: blocked, rows: [], links: [{ label: '업체 화면 열기', path: clientPath(record.id) }] } }
  }
  if (to === 'contracted') {
    // 계약 완료는 계약 금액 · 받을 돈 · 계약일을 같이 적는 창이 있다(영업 보드 · D-122) — 말로는 단계만 바꾸지 않고 그 창을 연다(D-779)
    return { type: 'go', path: `/sales/board?close=${encodeURIComponent(record.id)}`, toast: `${name} — 계약 완료 창을 열었어요. 계약 금액 · 받을 돈을 확인하고 저장하세요` }
  }
  const next = withSalesStage(record, to, at)
  const closed = record.nextAction.trim() !== '' && next.nextAction.trim() === ''
  return {
    type: 'write',
    next,
    revert: (latest) =>
      withActivity(
        { ...latest, sales: record.sales, status: record.status, contract: record.contract, nextAction: record.nextAction, nextActionDueDate: record.nextActionDueDate },
        'sales',
        `영업 단계 되돌림 — ${SALES_STAGE_LABEL[to]} → ${SALES_STAGE_LABEL[from]}`,
      ),
    undoLabel: `영업 단계 — ${name} ${SALES_STAGE_LABEL[to]}`,
    result: {
      ...base,
      ok: true,
      title: `${name} — 영업 단계를 '${SALES_STAGE_LABEL[to]}'${josa(SALES_STAGE_LABEL[to], '으로/로').slice(SALES_STAGE_LABEL[to].length)} 옮겼어요`,
      rows: [{ label: '영업 단계', value: `${SALES_STAGE_LABEL[from]} → ${SALES_STAGE_LABEL[to]}`, strong: true }],
      ...(closed ? { notes: ['이 업체의 다음 약속은 닫았어요(활동 기록에 남아요)'] } : {}),
      // D-1118 이탈 · 보류로 옮겼으면 왜인지 적는 길도
      links: [...(to === 'hold' || to === 'lost' ? [{ label: '왜인지 적어 두기', path: `${clientPath(record.id)}?stop=1` }] : []), BOARD, { label: '업체 화면 열기', path: clientPath(record.id) }],
    },
  }
}

/**
 * D-800 회사 숫자 고치기 — 사실 창고에 '상담 메모' 출처로(오늘 대화창 [기록] 과 같은 칸 · applyTalk 와 같은 함수).
 * 되돌리기는 그 칸의 값 · 출처를 고치기 전 그대로(그 사이 다른 칸을 고쳤어도 그대로).
 */
function factOutcome(cmd: ClientEditCommand, record: ClientOpsRecord, now: string, basic = false): ActOutcome {
  const name = record.companyName
  const before = readFact(record, cmd.fact!.key)
  // D-900 보태는 칸(보유 인증) — 있던 글에 없는 이름만 뒤에 붙인다(있던 인증을 지우지 않는다). 다 있으면 아래 '이미 그렇게 적혀 있어요'
  const f = (() => {
    const raw = cmd.fact!
    if (!raw.append) return raw
    const had = (before?.value ?? '').trim()
    const flat = had.replace(/\s/g, '')
    const add = raw.value.split(',').map((x) => x.trim()).filter((x) => x && !flat.includes(x.replace(/\s/g, '')) && !(x === '벤처기업' && /벤처/.test(flat)))
    const merged = add.length ? [had, ...add].filter(Boolean).join(', ') : had
    return { ...raw, value: merged, display: merged }
  })()
  const shown = (display: string, asOf: string) => `${display}${asOf ? `(${asOf})` : ''}`
  const base = { kind: 'client-edit', heard: [cmd.heard], aiText: '' }
  const link = { label: '업체 화면 열기', path: clientPath(record.id) }
  // D-839 글자 칸(주소 · 설립일 · 사업자등록번호)은 글자가 같으면 같은 값 · 숫자 칸은 숫자가 같으면
  const numeric = /^-?[\d.]+$/.test(f.value)
  const same = !!before?.value && (numeric ? Number(before.value.replace(/[^\d.-]/g, '')) === Number(f.value) : before.value.trim() === f.value.trim()) && (before.asOf || '') === (f.asOf || '')
  if (same) {
    return { type: 'info', result: { ...base, ok: true, title: `${name} ${f.label} — 이미 그렇게 적혀 있어요`, rows: [{ label: f.label, value: shown(f.display, f.asOf), strong: true }], links: [link] } }
  }
  const beforeMeta = record.factMeta?.[f.key]
  return {
    type: 'write',
    next: withActivity(withFactValue(record, f.key, f.value, { source: 'meeting', asOf: f.asOf, now }), 'profile', `${f.label} · 고침(말로)`),
    revert: (latest) => {
      const back = withFactValue(latest, f.key, before?.value ?? '', { source: before?.source ?? 'manual', asOf: before?.asOf ?? '', now })
      const factMeta = { ...(back.factMeta ?? {}) }
      if (beforeMeta && before?.value) factMeta[f.key] = beforeMeta
      else delete factMeta[f.key]
      return withActivity({ ...back, factMeta }, 'profile', `${f.label} · 되돌림`)
    },
    undoLabel: `${name} ${f.label} 고치기`,
    result: {
      ...base,
      ok: true,
      title: `${name} ${josa(f.label, '을/를')} 바꿨어요`,
      rows: [
        { label: '전에', value: before?.value ? shown(before.display, before.asOf) : '비어 있었어요' },
        { label: '지금', value: `${shown(f.display, f.asOf)} · 상담 메모`, strong: true },
      ],
      // 구독 고객 화면에는 모듈 · 판정을 말하지 않는다(닫힌 기능 — D-900 에서 같이 고침)
      notes: [basic ? '회사 정보 칸에 들어가요' : numeric ? '회사 정보의 숫자 칸에 들어가요 — 맞춤 추천 · 모듈이 이 값으로 다시 판정해요' : '회사 정보 칸에 들어가요 — 맞춤 추천 · 모듈이 이 값으로 다시 판정해요'],
      links: [link],
    },
  }
}

/**
 * D-952 영업 관리 '유입 경로' 칸 · D-959 소개한 사람 · 관심 분야 · 예상 수수료 —
 * 영업 칸이 없던 업체(예전 계약 고객)는 지금 단계로 새 영업 칸을 만들어 적는다 · 되돌리면 그 칸만 그 전 값으로.
 */
type SalesKey = 'source' | 'referrer' | 'interests' | 'expectedFee'
const SALES_KEY: Record<'salesSource' | 'salesReferrer' | 'salesInterest' | 'salesFee', SalesKey> = { salesSource: 'source', salesReferrer: 'referrer', salesInterest: 'interests', salesFee: 'expectedFee' }
const SALES_NOTE: Partial<Record<SalesKey, string>> = {
  source: "'글 보고 온 고객 몇 명이야' · 마케팅 화면 '글을 보고 온 곳' 이 이 칸으로 세요",
  interests: '영업 관리 카드 · 미팅 준비가 이 관심 분야로 이야기를 고르세요',
  expectedFee: '영업 관리 보드의 예상 금액 합계에 들어가요',
}
function salesOutcome(cmd: ClientEditCommand & { field: keyof typeof SALES_KEY }, record: ClientOpsRecord, now: string): ActOutcome {
  const name = record.companyName
  const key = SALES_KEY[cmd.field]
  const label = EDIT_FIELD_LABEL[cmd.field]
  const cur = record.sales ?? emptySales(salesStageOf(record), now)
  const show = (v: unknown): string => (key === 'expectedFee' ? (typeof v === 'number' ? won(v) : '') : Array.isArray(v) ? v.join(', ') : String(v ?? ''))
  const beforeVal = cur[key]
  const nextVal: string | string[] | number =
    key === 'expectedFee' ? Number(cmd.value) : key === 'interests' ? [...new Set([...(cmd.append ? cur.interests : []), ...cmd.value.split(', ')])] : cmd.value
  const base = { kind: 'client-edit', heard: [cmd.heard], aiText: '' }
  const link = { label: '업체 화면 열기', path: clientPath(record.id) }
  if (show(beforeVal) === show(nextVal)) {
    return { type: 'info', result: { ...base, ok: true, title: `${name} ${label} — 이미 그렇게 적혀 있어요`, rows: [{ label, value: show(nextVal), strong: true }], links: [link] } }
  }
  const sales = { ...cur, [key]: nextVal }
  const now1 = show(nextVal)
  return {
    type: 'write',
    next: withActivity({ ...record, sales }, 'sales', `${label} · ${now1}(말로)`),
    revert: (latest) => withActivity({ ...latest, sales: record.sales === null ? null : { ...(latest.sales ?? record.sales), [key]: beforeVal } }, 'sales', `${label} · 되돌림`),
    undoLabel: `${name} ${label} 고치기`,
    result: {
      ...base,
      ok: true,
      title: cmd.append ? `${name} ${label}에 ${cmd.value} 더했어요` : `${name} ${josa(label, '을/를')} ${josa(now1, '으로/로')} 적었어요`,
      rows: [
        { label: '전에', value: show(beforeVal) || '비어 있었어요' },
        { label: '지금', value: now1, strong: true },
      ],
      ...(SALES_NOTE[key] ? { notes: [SALES_NOTE[key] as string] } : {}),
      links: [link],
    },
  }
}

/**
 * D-959 받기로 한 날 — 그 업체의 안 받은 돈에서 말한 이름(잔금 · 계약금 …)으로 하나를 고른다.
 * 하나로 안 정해지면 고치지 않고 목록만 보여 준다(어느 돈인지 말해 달라고) · 저장은 돈 탭과 같은 withFee.
 */
/** D-1019 매달 받는 돈 넣기 — 수금 탭 [매달 받는 돈] 과 같은 함수(withMonthly). 며칠인지 모르거나 이미 같은 이름이 있으면 넣지 않고 말한다 */
function monthlyOutcome(cmd: ClientEditCommand, record: ClientOpsRecord): ActOutcome {
  const name = record.companyName
  const m = cmd.monthly
  const base = { kind: 'client-edit', heard: [cmd.heard], aiText: '' }
  const link = { label: '업체 돈 탭 열기', path: `${clientPath(record.id)}?tab=fees` }
  const today = todayLocalDate()
  const day = (d: string) => `${d.slice(0, 4) === today.slice(0, 4) ? '' : `${d.slice(0, 4)}년 `}${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`
  if (cmd.unclear === 'gap') return { type: 'info', result: { ...base, ok: false, title: `${name} — 매달 · 석 달 · 반년 · 해마다 받는 돈만 한 번에 넣을 수 있어요`, rows: [], notes: ['그 밖의 간격은 업체 돈 탭에서 한 줄씩 적어 주세요'], links: [link] } }
  if (cmd.unclear === 'amount') return { type: 'info', result: { ...base, ok: false, title: `${name} — 한 번에 얼마를 받는지 말해 주세요`, rows: [], notes: [`예: "${name} 자문료 석 달마다 3월 25일부터 90만 원 받기로 했어"`], links: [link] } }
  if (!m) return { type: 'info', result: { ...base, ok: false, title: `${name} — 다시 말해 주세요`, rows: [], links: [link] } }
  const every = m.every ?? 1
  const word = EVERY_WORD[every]
  /** '매달 25일 30만원' · '석 달마다 90만원(25일)' */
  const plan = (d: number, amount: number, e = every): string => (e === 1 ? `매달 ${dayWord(d)} ${won(amount)}` : `${EVERY_WORD[e]} ${won(amount)} · 받는 달 ${dayWord(d)}`)
  if (m.day === null) {
    return { type: 'info', result: { ...base, ok: false, title: `${name} ${m.name} — ${every === 1 ? '매달 며칠에' : '몇 월 며칠에'} 받나요?`, rows: [{ label: every === 1 ? '한 달' : word, value: won(m.amount) }], notes: [`예: "${name} ${m.name} ${every === 1 ? '매달 25일' : every === 12 ? '매년 3월 31일에' : `3월 25일부터 ${word}`} ${won(m.amount)} 받기로 했어"`], links: [link] } }
  }
  const same = monthlySeries(record, today).find((s) => s.name === m.name && s.next)
  if (same) {
    return { type: 'info', result: { ...base, ok: true, title: `${name} — ${same.name}는 이미 ${EVERY_WORD[same.every]} 받고 있어요`, rows: [{ label: '지금', value: plan(same.day, same.amount, same.every), strong: true }], notes: ['금액 · 끝나는 달은 돈 탭의 그 칸 [고치기] 에서 바꿔요'], links: [link] } }
  }
  // '3월부터' 는 앞으로 올 3월 · '다음 달부터' 는 다음 달(말하지 않았으면 다음에 오는 받는 날)
  const auto = nextFirst(today, m.day)
  const comingYm = (month: number, after: string) => {
    let ym = `${after.slice(0, 4)}-${String(month).padStart(2, '0')}`
    if (ym < after) ym = addYm(ym, 12)
    return ym
  }
  const first = m.from === 'next' ? addYm(ymOfDay(today), 1) : m.from === 'this' ? ymOfDay(today) : m.from ? comingYm(m.from, auto) : auto
  const end = contractEnd(record.contract)
  // '분기마다 3월 31일부터' 는 1~3월분이다
  const prev = termGuess(first, m.day, every)
  const untilEnd = countUntil(first, m.day, end, prev, every)
  const until = m.until ? comingYm(m.until, first) : ''
  const count = until ? (Number(until.slice(0, 4)) - Number(first.slice(0, 4))) * 12 + Number(until.slice(5, 7)) - Number(first.slice(5, 7)) + 1 : (m.months ?? (untilEnd || (end >= today ? 0 : defaultCount(every))))
  if (count <= 0) {
    return { type: 'info', result: { ...base, ok: false, title: `${name} — 계약이 ${day(end)}에 끝나서 그 전에 받는 날이 없어요`, rows: [{ label: '말한 것', value: plan(m.day, m.amount) }], notes: [every > 1 ? '몇 번 받을지는 돈 탭의 [매달 · 해마다 받는 돈] 에서 고를 수 있어요' : `몇 번 받는지 같이 말해 주세요 — "${name} ${m.name} 매달 ${dayWord(m.day)} ${won(m.amount)} 6번 받기로 했어"`], links: [link] } }
  }
  // 같은 말이 두 번 저장돼도 한 벌 — 무엇을 · 언제부터로 정해지는 열쇠. 예전에 그만 받은 같은 묶음이 있으면 새 묶음으로
  const key = `m${every > 1 ? every : ''}_say_${first}_${m.day}_${m.amount}_${encodeURIComponent(m.name).replace(/%/g, '')}`
  let id = key
  for (let n = 2; record.fees.some((f) => f.monthly === id); n++) id = `${key}_${n}`
  const draft = { id, name: m.name, amount: m.amount, day: m.day, first, count, ...(prev ? { prev } : {}) }
  const dues = monthlyDues(draft)
  const next = withMonthly(record, draft)
  return {
    type: 'write',
    next,
    revert: (latest) => undoMonthly(latest, record, next, id),
    undoLabel: `${name} ${word} 받는 돈 넣기`,
    result: {
      ...base,
      ok: true,
      title: `${name} ${m.name}를 ${word} 받는 돈으로 넣었어요`,
      rows: [
        { label: word, value: every === 1 ? `${dayWord(m.day)} ${won(m.amount)}` : won(m.amount), strong: true },
        { label: '언제부터', value: `${day(dues[0])} ~ ${day(dues[dues.length - 1])} · ${dues.length}번` },
      ],
      notes: ['달 · 금액은 돈 탭의 그 칸 [고치기] 에서 바꿔요'],
      links: [link],
    },
  }
}

function feeDueOutcome(cmd: ClientEditCommand, record: ClientOpsRecord): ActOutcome {
  const name = record.companyName
  const base = { kind: 'client-edit', heard: [cmd.heard], aiText: '' }
  const link = { label: '업체 돈 탭 열기', path: `${clientPath(record.id)}?tab=fees` }
  const open = askableFees(record, todayLocalDate())
  const kinds = new Set(FEE_WORDS.filter(([w]) => (cmd.feeWords ?? []).includes(w)).flatMap(([, , k]) => k))
  // 이름이 칸 이름에 그대로 있으면 그것부터('잔금' 칸) — 없으면 종류로(잔금 = 중도금 · 성공보수)
  const byLabel = open.filter((f) => (cmd.feeWords ?? []).some((w) => f.label.replace(/\s+/g, '').includes(w)))
  const wide = byLabel.length ? byLabel : kinds.size ? open.filter((f) => kinds.has(f.kind)) : open
  // 'N월분' 이라고 말했으면 그 달만 — 없으면 고르지 않는다(다른 달의 날을 바꾸지 않게)
  const inMonth = cmd.feeMonth ? record.fees.filter((f) => !f.receivedAt && monthSaid(f.label, cmd.feeMonth as number)) : []
  const named = !cmd.feeMonth ? wide : inMonth.length > 1 ? inMonth.slice(0, 1) : inMonth
  const md = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '')
  const line = (f: (typeof open)[number]) => ({ label: f.label, value: `${f.amount === null ? '금액 미정' : won(f.amount)}${f.dueDate ? ` · 받기로 한 날 ${md(f.dueDate)}` : ''}` })
  if (!open.length) return { type: 'info', result: { ...base, ok: true, title: `${name} — 아직 안 받은 돈이 없어요`, rows: [], links: [link] } }
  if (named.length !== 1) {
    return { type: 'info', result: { ...base, ok: true, title: `${name} 어느 돈의 받을 날인지 골라 말해 주세요`, rows: (named.length ? named : open).slice(0, 5).map(line), notes: ['예: "잔금 받을 날 12월 20일로 바꿔 줘"'], links: [link] } }
  }
  const fee = named[0]
  if (fee.dueDate === cmd.value) return { type: 'info', result: { ...base, ok: true, title: `${name} ${fee.label} — 이미 ${md(cmd.value)} 로 적혀 있어요`, rows: [line(fee)], links: [link] } }
  const before = fee.dueDate
  const written = withFee(record, fee.id, { dueDate: cmd.value })
  // 조건으로 받는 돈(정책자금 집행 · 사업 완료 등)은 날짜 칸을 쓰지 않는다(withFee 가 지운다) — '적었어요' 라고 하지 않고 까닭을 말한다(독립 검토 · D-883)
  if ((written.fees ?? []).find((f) => f.id === fee.id)?.dueDate !== cmd.value) {
    return { type: 'info', result: { ...base, ok: false, title: `${name} ${josa(fee.label, '은/는')} 조건이 되면 받는 돈이라 날짜를 적지 않았어요`, rows: [line(fee)], notes: ['날짜로 받기로 바뀌었으면 돈 탭에서 언제 받는지를 \'날짜\' 로 바꾼 뒤 다시 말해 주세요'], links: [link] } }
  }
  return {
    type: 'write',
    next: withActivity(written, 'contract', `${fee.label} 받기로 한 날 · ${md(cmd.value)}(말로)`),
    revert: (latest) => withActivity(withFee(latest, fee.id, { dueDate: before }), 'contract', `${fee.label} 받기로 한 날 · 되돌림`),
    undoLabel: `${name} ${fee.label} 받을 날 고치기`,
    result: {
      ...base,
      ok: true,
      title: `${name} ${fee.label} 받기로 한 날을 ${md(cmd.value)} 로 적었어요`,
      rows: [
        { label: '전에', value: before ? md(before) : '비어 있었어요' },
        { label: '지금', value: md(cmd.value), strong: true },
      ],
      notes: ['오늘 · 브리핑의 \'받을 날 지난 돈\' · 보낼 안내가 이 날짜로 세요'],
      links: [link],
    },
  }
}

/**
 * D-988 말로 업무 상태 — 업무 탭과 같은 `withService`(활동 기록 한 줄) · 되돌리기는 그 업무만 예전 상태로.
 * 끝내서(또는 마지막 열린 업무를 멈춰서) 그 끝을 조건으로 걸어 둔 돈이 받을 때가 된 것 같으면 D-985 와 같은 글 한 줄 + [수금 탭](바꾸지 않는다 — 확인함이 묻는다).
 */
function serviceOutcome(cmd: ClientEditCommand, record: ClientOpsRecord): ActOutcome {
  const name = record.companyName
  const svc = cmd.svc
  const base = { kind: 'client-edit', heard: [cmd.heard], aiText: '' }
  const work = { label: '업무 탭 열기', path: `/ops/clients/${encodeURIComponent(record.id)}?tab=work${svc ? `&svc=${encodeURIComponent(svc.key)}` : ''}` }
  const cur = svc ? record.services[svc.key] : undefined
  if (!svc || !cur) return { type: 'info', result: { ...base, ok: false, title: `${name} — 그 업무 칸을 찾지 못했어요. 업무 탭에서 바꿔 주세요`, rows: [], links: [work] } }
  const from = SERVICE_STATUS_LABEL[cur.status]
  const to = SERVICE_STATUS_LABEL[svc.status]
  if (cur.status === svc.status) return { type: 'info', result: { ...base, ok: true, title: `${name} ${svc.label} — 이미 '${to}' 예요`, rows: [{ label: '업무', value: `${svc.label} · ${to}`, strong: true }], links: [work] } }
  const next = withService(record, svc.key, { status: svc.status })
  const claim = doneClaimText(newDoneClaims(record, next))
  return {
    type: 'write',
    next,
    revert: (latest) => {
      const now = latest.services[svc.key]
      if (now?.status !== svc.status) return latest
      // D-1057 그 사이 다른 칸을 안 고쳤으면 바꾸기 전 그대로(끝낸 날 · 끝낸 걸음까지) — 고쳤으면 상태만
      const same = JSON.stringify(now) === JSON.stringify(next.services[svc.key])
      return same ? { ...latest, services: { ...latest.services, [svc.key]: cur } } : withService(latest, svc.key, { status: cur.status })
    },
    undoLabel: `${name} ${svc.label} 업무 상태 바꾸기`,
    result: {
      ...base,
      ok: true,
      title: `${name} ${svc.label} 업무를 '${to}' 로 바꿨어요`,
      rows: [
        { label: '전에', value: from },
        { label: '지금', value: to, strong: true },
        ...(claim ? [{ label: '받을 돈', value: claim }] : []),
      ],
      links: [work, ...(claim ? [{ label: '수금 탭 열기', path: `/ops/clients/${encodeURIComponent(record.id)}?tab=fees` }] : [])],
    },
  }
}

export function editOutcome(cmd: ClientEditCommand, record: ClientOpsRecord, now: string = new Date().toISOString(), basic = false): ActOutcome {
  if (cmd.field === 'service') return serviceOutcome(cmd, record)
  if (cmd.field === 'feeDue') return feeDueOutcome(cmd, record)
  if (cmd.field === 'monthlyFee') return monthlyOutcome(cmd, record)
  if (cmd.field === 'fact') return factOutcome(cmd, record, now, basic)
  if (cmd.field === 'salesSource' || cmd.field === 'salesReferrer' || cmd.field === 'salesInterest' || cmd.field === 'salesFee') return salesOutcome(cmd as ClientEditCommand & { field: keyof typeof SALES_KEY }, record, now)
  const name = record.companyName
  const field = cmd.field
  // D-1080 정책자금 신청은 fundAct 가 한다(판정을 부르므로 따로 들여온다)
  if (field === 'fund') return { type: 'info', result: { kind: 'client-edit', ok: false, title: `${name} — 신청 탭에서 해 주세요`, heard: [cmd.heard], rows: [], links: [{ label: '신청 건 열기', path: `/ops/clients/${encodeURIComponent(record.id)}?tab=funding` }], aiText: '' } }
  const label = EDIT_FIELD_LABEL[field]
  const before = String(record[field] ?? '').trim()
  const base = { kind: 'client-edit', heard: [cmd.heard], aiText: '' }
  const link = { label: '업체 화면 열기', path: clientPath(record.id) }
  if (before === cmd.value) {
    return { type: 'info', result: { ...base, ok: true, title: `${name} ${label} — 이미 그렇게 적혀 있어요`, rows: [{ label, value: cmd.value, strong: true }], links: [link] } }
  }
  return {
    type: 'write',
    next: withActivity({ ...record, [field]: cmd.value }, 'profile', `${label} · 고침(말로)`),
    revert: (latest) => withActivity({ ...latest, [field]: before }, 'profile', `${label} · 되돌림`),
    undoLabel: `${name} ${label} 고치기`,
    result: {
      ...base,
      ok: true,
      title: `${name} ${josa(label, '을/를')} 바꿨어요`,
      rows: [
        { label: '전에', value: before || '비어 있었어요' },
        { label: '지금', value: cmd.value, strong: true },
      ],
      links: [link],
    },
  }
}
