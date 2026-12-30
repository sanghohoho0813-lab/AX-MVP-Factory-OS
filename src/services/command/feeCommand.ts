/**
 * D-771 말로 수금 확인 — "한솔테크 잔금 받았어" · "미래상사 계약금 입금 처리해 줘" · "한솔테크 300만 원 들어왔어"
 *
 * 업체 돈 탭의 [입금 확인] 과 같은 일(withFee · 활동 기록 '입금 확인' 한 줄)을 말로.
 *   - 분명히 시킨 말('입금 처리해 줘' · '받았다고 적어 줘')이고 어느 돈인지 하나로 정해지면 → 바로 적고 [되돌리기]
 *   - '받았어' · '들어왔어' · '입금 확인해 줘' 처럼 묻는 말일 수도 있으면 → 지금 상태를 보여 주고 한 번 누르면 적는다
 *     (말로 받아 적으면 물음표가 없다 — "잔금 받았어?" 와 "잔금 받았어." 를 가를 수 없다)
 *   - 안 받은 돈이 여럿이면 고르게 한다. 지우기 · 금액 고치기는 말로 하지 않는다.
 * 규칙만 쓴다(AI 0). 영업자 이름 · 수수료는 결과에 싣지 않는다.
 */
import { keptOf } from '../feeRefund'
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { clientIsSubject } from '../homeAsk/todoEdit'
import type { ClientOpsRecord, FeeItem } from '../../types/clientOps'
import { spokenWon } from './writeCommand'
import { askableFees } from '../monthlyFee'
import { isLaterMonth } from '../feeStatus'
import { amountSay, REST_LABEL } from '../partialFee'
import { askish } from './spoken'
import type { CommandAction, CommandResult, CommandRow } from './types'
import { won } from './types'

export interface FeeCommand {
  clientId: string
  /** 말한 돈 이름(잔금 · 계약금 · 성공보수 …) */
  words: string[]
  /** 말한 금액(원) — 없으면 null */
  amount: number | null
  /** D-1019 '1월분 받았어' — 매달 받는 돈의 어느 달 치인지 */
  month?: number
  /** 분명히 적으라고 시킨 말인가 — 아니면 한 번 누르게 한다 */
  sure: boolean
  heard: string
}

export const FEE_WORDS: readonly [string, RegExp, FeeItem['kind'][]][] = [
  ['계약금', /계약금|착수금|선금|선수금/, ['deposit']],
  ['중도금', /중도금/, ['interim']],
  ['잔금', /잔금|잔액/, ['interim', 'success']],
  ['성공보수', /성공\s*보수|성과\s*보수|성공\s*수수료/, ['success']],
  // D-1019 매달 받는 돈 — 이름에 그 말이 있는 것만(종류로 짐작하지 않는다)
  ['자문료', /자문료|고문료|자문비/, []],
  ['기장료', /기장료|기장\s*수수료|기장비/, []],
]
const MONEY_WORD = /(잔금|잔액|계약금|착수금|선금|선수금|중도금|성공\s*보수|성과\s*보수|수수료|컨설팅\s*비|자문료|고문료|자문비|기장료|기장비|용역비|대금|돈|입금|수금|송금|완납|(?:\d|만|천|백|억)\s*원)/
/** 분명히 적으라는 말 */
const SURE = /(?:(?:입금|수금|완납)\s*(?:처리|완료|체크)|(?:입금|수금|완납)\s*(?:으로|로)\s*(?=체크|표시|처리|바꿔|해\s*줘|해줘)|받았다고|받은\s*걸로|받은\s*것으로|들어왔다고|들어온\s*걸로|입금됐다고|입금\s*된\s*걸로|받음으로|받음\s*처리)\s*(?:로|으로)?\s*(?:해|적어|처리|표시|체크|바꿔|기록|올려|넣어|$)/
/** 받았다는 말 · 입금 확인 — 묻는 말일 수도 있어 한 번 누르게 한다 */
const CASUAL = /(?:받았|들어왔|입금\s*됐|입금\s*했|입금\s*되었|들어옴|입금\s*완료|입금됨|받음|보내\s*왔|넣어\s*줬|송금\s*(?:했|됐|받았)|수금\s*(?:했|됐)|결제\s*(?:했|됐)|완납\s*(?:했|됐))(?:어요|어|다|음|네|습니다|네요|대요|대|더라)?\s*[.!~]*$|(?:입금|수금)\s*확인\s*(?:해|좀|부탁|$)/
/** 묻는 말 · 아직 안 받은 말 · 청구하라는 말은 이 길이 아니다 */
const NOT = /(\?|받았나|받았는지|받았을까|받았니|들어왔나|들어왔는지|들어왔니|됐나|됐는지|됐니|언제|얼마|안\s*받|못\s*받|안\s*들어|안\s*됐|아직|받으면|들어오면|받아야|받을\s|받기로|주기로|청구|요청|독촉|안내|문구|메모|기록해|일정|할\s*일|하기로)/

export function feeCommand(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): FeeCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 60) return null
  const told = SURE.test(t)
  // D-841 '○○가 잔금 보냈어 · ○○에서 300만 원 보냈어' — 업체가 보냈다는 말은 들어왔다는 말이다(전에는 할 일 끝내기로 읽히거나 못 알아들었다 · 한 번 누르게)
  const who = findClients(t, clients, aliases)
  const theySent = !told && /(?:보냈|줬|이체했)(?:어요|어|다|음|네|습니다)?\s*[.!~]*$/.test(t) && !/(?:내|제|우리|저희)가\s/.test(t) && (clientIsSubject(t, clients, who) || /[가-힣A-Za-z0-9)](?:측에서|쪽에서|에서)\s/.test(t))
  if (!told && !CASUAL.test(t) && !theySent) return null
  // D-807 '입금 처리해도 돼 · 처리해야 해' 는 바로 적지 않는다 — 지금 상태를 보여 주고 한 번 누르게
  const sure = told && !askish(t)
  if (NOT.test(t.replace(SURE, ' '))) return null
  if (!MONEY_WORD.test(t)) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const words = FEE_WORDS.filter(([, re]) => re.test(t)).map(([w]) => w)
  const amount = spokenWon(t)?.won ?? null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  const month = monthOfTalk(t)
  return { clientId: ids[0], words, amount, ...(month ? { month } : {}), sure, heard: `${name} ${words[0] ?? '돈'} 입금 확인` }
}

/**
 * D-1050 '○○ 계약금 환불해 줬어 · ○○에 50만 원 돌려줬어' — 받은 돈을 돌려준 말. 저절로 적지 않고 수금 탭의 [돌려준 것으로 적기] 칸을 채워 연다.
 * '돌려 달래 · 환불해야 해 · 돌려받았어' 는 돌려준 말이 아니다.
 */
const REFUNDED = /(?:환불|반환)\s*(?:해\s*)?(?:줬|주었|드렸|했|처리\s*(?:했|해\s*줘|해줘|완료))|돌려\s*(?:줬|주었|드렸|보냈)/
export function refundSaid(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): { clientId: string; word: string; amount: number | null } | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length > 60 || !REFUNDED.test(t) || /(\?|지원금|보조금|서류|전화|안\s*돌려|안\s*(?:환불|반환)|언제|얼마|달래|달라|해야|할까|받았)/.test(t)) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  return { clientId: ids[0], word: FEE_WORDS.find(([, re]) => re.test(t))?.[0] ?? '', amount: spokenWon(t)?.won ?? null }
}

/** 돌려준 돈이 어느 줄인가 — 하나로 정해질 때만(아니면 null) */
export function refundTarget(fees: readonly FeeItem[], word: string, amount: number | null): FeeItem | null {
  const got = fees.filter((f) => (keptOf(f) ?? 0) > 0 && !!f.receivedAt && (amount === null || (keptOf(f) ?? 0) >= amount))
  const byWord = word ? got.filter((f) => hasWord(f, word)) : got
  return byWord.length === 1 ? byWord[0] : null
}

export const hasWord = (fee: FeeItem, word: string): boolean => {
  const w = FEE_WORDS.find(([k]) => k === word)
  if (!w) return false
  return w[1].test(fee.label) || (!fee.monthly && !FEE_WORDS.some(([, re]) => re.test(fee.label)) && w[2].includes(fee.kind))
}

export interface FeeMatch {
  /** 하나로 정해진 돈 */
  picked: FeeItem | null
  /** 여럿이면 고를 것(5개까지) */
  choices: FeeItem[]
  /** 말한 이름 · 금액과 딱 맞았나(아니면 바로 적지 않는다) */
  exact: boolean
}

/** 'N월분 · N월 치' 라고 적힌 줄인가 */
export const monthSaid = (label: string, month: number): boolean => new RegExp(`(?:^|\\D)${month}월\\s*(?:분|치)`).test(label)
/** 말한 글에서 몇 월분인가(없으면 0) */
export const monthOfTalk = (t: string): number => {
  const n = Number(/(\d{1,2})\s*월\s*(?:분|치|달\s*치)/.exec(t)?.[1] ?? 0)
  return n >= 1 && n <= 12 ? n : 0
}

/** 아직 안 받은 돈 가운데 말한 것 찾기 */
export function matchFees(cmd: Pick<FeeCommand, 'words' | 'amount' | 'month'>, record: Pick<ClientOpsRecord, 'fees'>, today: string): FeeMatch {
  // D-1019 '1월분' 이라고 말했으면 그 달 · 아니면 매달 받는 돈은 받을 날이 된 달(없으면 다음 달)만
  // 같은 이름의 달이 여럿(두 해 치)이면 받을 날이 된 것부터
  const months = cmd.month ? record.fees.filter((f) => !f.receivedAt && monthSaid(f.label, cmd.month as number)) : []
  const dueMonths = months.filter((f) => f.dueDate && f.dueDate <= today)
  const inMonth = dueMonths.length ? dueMonths : months.slice(0, 1)
  const unpaid = inMonth.length ? inMonth : askableFees(record, today)
  if (!unpaid.length) return { picked: null, choices: [], exact: false }
  let pool = unpaid
  // 말한 달이 없으면(이미 받은 달) 다른 달을 바로 적지 않는다
  let exact = !cmd.month || inMonth.length > 0
  if (cmd.words.length) {
    const byWord = unpaid.filter((f) => cmd.words.some((w) => hasWord(f, w)))
    if (byWord.length) pool = byWord
    else exact = false
  }
  if (cmd.amount !== null) {
    const byAmount = pool.filter((f) => f.amount === cmd.amount)
    if (byAmount.length) pool = byAmount
    else {
      exact = false
      // 부가세를 더한 금액 · 3.3% 뗀 금액으로 말했으면 그 돈을 먼저
      const byFit = pool.filter((f) => ['vat', 'withheld'].includes(amountSay(f, cmd.amount)))
      if (byFit.length) pool = byFit
    }
  }
  // 아직 안 온 달은 미리 받은 것인지 사람이 한 번 누른다(같은 말을 두 번 해도 다음 달이 저절로 적히지 않게)
  if (pool.length === 1) return { picked: pool[0], choices: [], exact: exact && !isLaterMonth(pool[0], today) }
  return { picked: null, choices: pool.slice(0, 5), exact: false }
}

const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`
const amountText = (fee: FeeItem) => (fee.amount === null ? '금액 미정' : won(fee.amount))
const dueText = (fee: FeeItem, today: string) => (!fee.dueDate ? '받을 날 미정' : fee.dueDate < today ? `받을 날 ${md(fee.dueDate)} 지남` : `받을 날 ${md(fee.dueDate)}`)
const feesPath = (id: string) => `/ops/clients/${encodeURIComponent(id)}?tab=fees`
const feeRow = (fee: FeeItem, today: string, strong = false): CommandRow => ({ label: fee.label, value: `${amountText(fee)} · ${dueText(fee, today)}`, ...(strong ? { strong: true } : {}) })
const feeAction = (fee: FeeItem, label?: string): CommandAction => ({ id: fee.id, label: label ?? `${fee.label}${fee.amount === null ? '' : ` ${won(fee.amount)}`}` })

/** D-1039 일부만 받은 것으로 적는 단추 */
export const PART_ACTION = 'part:'
/**
 * 그 돈의 단추 — 말한 금액이 적어 둔 것보다 적으면 그만큼만 받은 것으로(전부 받은 것으로 적지 않는다).
 * 더 많으면 단추를 내지 않는다 — 무슨 돈인지 모르는 채 금액을 고치지 않는다.
 */
function actionOf(cmd: Pick<FeeCommand, 'amount'>, fee: FeeItem, whole: string, primary: boolean): CommandAction | null {
  const say = amountSay(fee, cmd.amount)
  if (say === 'over') return null
  if (say === 'part') return { id: `${PART_ACTION}${fee.id}`, label: `${fee.label} 가운데 ${won(cmd.amount as number)}만 받은 것으로`, ...(primary ? { primary: true } : {}) }
  return { ...feeAction(fee, whole || undefined), ...(primary ? { primary: true } : {}) }
}
/** 말한 금액이 적어 둔 것과 다르면 한 줄 */
function amountNote(cmd: Pick<FeeCommand, 'amount'>, fee: FeeItem): string {
  const got = cmd.amount
  if (got === null) return ''
  const say = amountSay(fee, got)
  if (say === 'part') return `말씀하신 ${won(got)}은 적어 둔 ${amountText(fee)}보다 적어요 — 남은 ${won((fee.amount as number) - got)}은 '${REST_LABEL(fee.label)}' 로 남겨 둬요`
  if (say === 'over') return `말씀하신 ${won(got)}이 적어 둔 ${amountText(fee)}보다 많아요 — 돈 탭에서 금액을 확인해 주세요`
  if (say === 'vat') return `말씀하신 ${won(got)}은 적어 둔 금액에 부가세 10%를 더한 금액이에요 — 적어 둔 ${amountText(fee)}으로 적어요`
  if (say === 'withheld') return `말씀하신 ${won(got)}은 적어 둔 금액에서 3.3%를 뗀 금액이에요 — 다 받은 것으로 적어 둔 ${amountText(fee)}으로 적어요`
  if (say === 'unknown') return `적어 둔 금액이 없어요 — 들어온 ${won(got)}은 돈 탭에서 금액 칸에 적어 주세요`
  return ''
}

/** 한 번 묻기 — 지금 상태 + [오늘 입금으로 적기] */
export function feeAskResult(cmd: FeeCommand, record: ClientOpsRecord, fee: FeeItem, today: string): CommandResult {
  const note = amountNote(cmd, fee)
  const action = actionOf(cmd, fee, `오늘(${md(today)}) 입금으로 적기`, true)
  return {
    kind: 'fee',
    ok: true,
    title: `${record.companyName} ${fee.label} — 아직 안 들어온 돈으로 적혀 있어요`,
    heard: [cmd.heard],
    rows: [feeRow(fee, today, true), ...(cmd.amount !== null && amountSay(fee, cmd.amount) !== 'same' ? [{ label: '말씀하신 금액', value: won(cmd.amount) }] : [])],
    notes: [...(note ? [note] : []), ...(action ? ['받으셨으면 아래 단추를 누르세요 — 업체 기록에 입금 확인으로 남아요'] : [])],
    actions: action ? [action] : [],
    links: [{ label: '돈 탭 열기', path: feesPath(record.id) }],
    aiText: '',
  }
}

/** 여럿 — 어느 돈인지 고르기 */
export function feePickResult(cmd: FeeCommand, record: ClientOpsRecord, choices: readonly FeeItem[], today: string): CommandResult {
  const differ = cmd.amount !== null && choices.every((f) => !['same', 'vat', 'withheld'].includes(amountSay(f, cmd.amount)))
  const actions = choices.map((f) => actionOf(cmd, f, '', false)).filter((x): x is CommandAction => x !== null)
  return {
    kind: 'fee',
    ok: true,
    title: `${record.companyName} — 어느 돈이 들어왔나요?`,
    heard: [cmd.heard],
    rows: choices.map((f) => feeRow(f, today)),
    notes: [
      ...(differ ? [`말씀하신 ${won(cmd.amount as number)}과 금액이 같은 돈은 없어요${actions.some((a) => a.id.startsWith(PART_ACTION)) ? ' — 일부만 받으셨으면 남은 돈은 따로 남겨 둬요' : ''}`] : []),
      ...(actions.length ? ['누르면 오늘 입금으로 적어요'] : ['돈 탭에서 금액을 확인해 주세요']),
    ],
    actions,
    links: [{ label: '돈 탭 열기', path: feesPath(record.id) }],
    aiText: '',
  }
}

/** 적은 뒤 */
export function feeDoneResult(record: ClientOpsRecord, fee: FeeItem, today: string, heard: string): CommandResult {
  // D-1019 매달 받는 돈의 아직 안 온 달은 '받을 돈' 으로 세지 않는다
  const left = record.fees.filter((f) => !f.receivedAt && f.id !== fee.id && !isLaterMonth(f, today))
  const leftSum = left.reduce((s, f) => s + (f.amount ?? 0), 0)
  return {
    kind: 'fee',
    ok: true,
    title: `${record.companyName} ${fee.label}${fee.amount === null ? '' : ` ${won(fee.amount)}`} — 오늘 입금으로 적었어요`,
    heard: [heard],
    rows: [
      { label: fee.label, value: `${amountText(fee)} · ${md(today)} 입금`, strong: true },
      ...(left.length ? [{ label: '아직 받을 돈', value: `${left.length}건${leftSum > 0 ? ` · ${won(leftSum)}` : ''}` }] : [{ label: '아직 받을 돈', value: '없어요 — 다 받았어요' }]),
    ],
    links: [{ label: '돈 탭 열기', path: feesPath(record.id) }],
    aiText: '',
  }
}

/** 안 받은 돈이 없을 때(분명히 시킨 말에만 보인다) */
export function feeNoneResult(cmd: FeeCommand, record: ClientOpsRecord): CommandResult {
  const any = record.fees.length > 0
  return {
    kind: 'fee',
    ok: false,
    title: any ? `${record.companyName}은 아직 안 받은 돈이 없어요 — 모두 입금으로 적혀 있어요` : `${record.companyName}에는 적어 둔 받을 돈이 없어요 — 돈 탭에서 먼저 적어 주세요`,
    heard: [cmd.heard],
    rows: [],
    links: [{ label: '돈 탭 열기', path: feesPath(record.id) }],
    aiText: '',
  }
}
