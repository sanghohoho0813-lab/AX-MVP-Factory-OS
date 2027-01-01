/**
 * D-963 기록에서 찾기 — '○○ 대표님 골프 좋아한다고 했었나 · ○○ 세무사 이름 뭐였더라 · 기록에서 골프 찾아 줘 · 골프 얘기 나온 업체 어디였지'
 *
 * 업무 일기(메모 · 통화 · 결정 · 끝낸 할 일) · 업체 메모 칸 · 기억 창고에 적힌 글에서 그 낱말이 든 줄만 그대로 보여 준다.
 * 새로 짓지 않는다 — 없으면 '못 찾았어요'(AI 로 넘기면 없는 이야기를 지어낼 수 있다) · 줄에 사람 이름이 있을 수 있어 AI · 소리로 넘기지 않는다.
 * 낱말이 없는 '○○ 지난번에 뭐라고 했지' 는 예전처럼 업체 최근 기록(D-793) · 회사 정보 칸('대표 이름 뭐였더라 · 직원 몇 명이었지')은 업체 한 줄이 받는다.
 */
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { Memory } from '../assistant/model'
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { JOURNAL_TYPE_LABEL } from '../journalService'
import { localDateOf } from '../../lib/appClock'
import { particle } from '../../lib/josa'
import type { CommandResult, CommandRow } from './types'

export interface RecallAsk {
  kind: 'recall'
  /** null = 모든 업체에서 */
  clientId: string | null
  words: string[]
  heard: string
}

/** 기억을 더듬는 말끝 — '했었나 · 였더라 · 뭐였지 · 누구였지 · 어디였지'(언제 · 몇 시 · 얼마는 다른 길잡이) */
const RECALL_END = /(?:했었(?:나|지|어|던가|더라)?|했던가|했더라|했었나|였더라|이었더라|였던가|이었던가|였었나|이었나|있었(?:나|지|어|던가|더라)|그랬(?:었나|지|더라|었지)|말했(?:었|었나|었지|더라)|하셨(?:더라|었나|었지|지)|셨더라|셨었(?:나|지)?|뭐였(?:지|어|더라|었지)|누구였(?:지|어|더라)|어디였(?:지|어|더라))\s*\??$/
/** 찾아 달라는 말 — '기록에서 골프 찾아 줘 · 골프 들어간 메모 보여 줘' */
const SEARCH_IN = /^(?:(.+?)\s+)?(?:업무\s*일기|기록|메모|일지|노트|기억)\s*(?:에서|중에서?|중에|에)\s*(.+?)\s*(?:(?:이|가|을|를)\s*)?(?:찾아\s*(?:줘|봐\s*줘|봐)|검색해\s*줘|들어간\s*(?:거|것|게)\s*(?:있어|있나|뭐\s*있어|찾아\s*줘|보여\s*줘)?|나온\s*(?:거|것|게)\s*(?:있어|있나|뭐\s*있어)?|있어|있나)\s*\??$/
const SEARCH_HAS = /^(.+?)\s*(?:이라는\s*말이?|라는\s*말이?|얘기가?|이야기가?|이|가)?\s*(?:들어간|나온|적힌|있는)\s*(?:기록|메모|업무\s*일기|일지)\s*(?:찾아\s*줘|보여\s*줘|뭐\s*있어|있어|있나|알려\s*줘)\s*\??$/
/** 여러 업체에서 — '골프 좋아하는 대표님 누구였지 · 세무사 얘기 나온 업체 어디야' */
const WHO_END = /(?:누구였(?:지|어|더라)|누구야|누구지|어디였(?:지|어|더라)|어디야|어디지|어느\s*(?:업체|고객|회사)(?:였지|였더라|야|지)?)\s*\??$/
const TALK = /(얘기|이야기|언급|말한|말했|나온|나왔|좋아하|좋아한다|싫어하|했던|하던|했다던|그랬던|다던|라던|댔던)/
/** 다른 길잡이가 그 칸으로 답하는 낱말(서류 · 일정 · 돈 · 업무) */
const DOMAIN = new Set(['서류', '일정', '약속', '할일', '업무', '진행', '다음', '돈', '잔금', '계약금', '중도금', '성공보수', '수수료', '입금', '수금', '미수금', '매출', '비용', '지원사업', '공고', '정책자금', '인증', '서류함', '벤처', '연구소', '이노비즈', '메인비즈', '특허', '사업자등록증'])
/** 쓰는 말 · 다른 일 */
const NOT = /(적어|넣어|메모해|기록해|남겨|지워|삭제|보내|바꿔|고쳐|옮겨|미뤄|등록해|만들어|열어|기억해\s*(?:줘|둬|두세요)|해야|하기로|할\s*일|제일|가장|순위|다음\s*(?:주|달)|내일|모레)/
/** 때 · 수를 묻는 말은 다른 길잡이(업체 한 줄 · 일정 · 지난 기록) */
const FACT_Q = /(언제|몇\s*(?:시|번|일|명|개|월|살|년)|얼마|며칠)/

/** 낱말이 아닌 것 — 업체 · 사람을 부르는 말 · 기록 낱말 · 물음 · 회사 정보 칸(그것은 업체 한 줄) */
const STOP = new Set([
  '대표', '대표님', '사장', '사장님', '님', '분', '그분', '이분', '저분', '관련', '관련해서', '관련된', '대해', '대해서', '얘기', '이야기', '말', '말씀', '언급', '기록', '메모', '일지', '일기', '업무', '노트', '기억', '내용',
  '업체', '고객', '회사', '고객사', '곳', '어디', '누구', '뭐', '무슨', '어떤', '어느', '그', '이', '저', '거', '것', '게', '좀', '혹시', '그때', '전에', '예전에', '예전', '지난번', '지난번에', '저번', '저번에', '지난', '최근', '최근에', '요즘', '마지막', '처음',
  '미팅', '통화', '전화', '상담', '방문', '연락', '회의', '만남',
  '이름', '번호', '전화번호', '연락처', '주소', '이메일', '메일', '직원', '직원수', '매출', '업종', '생일', '생년월일', '사업자', '사업자번호', '담당자', '대표자', '설립', '설립일', '계약', '계약일', '단계', '영업', '자본금', '나이',
  '성함', '연세', '핸드폰', '휴대폰', '폰', '팩스', '홈페이지', '사이트', '법인번호', '업태', '종목', '주소지', '사무실', '본사',
  '그거', '이거', '저거', '그게', '그건', '이건', '저건', '그것', '이것', '아까', '방금',
  '주', '주에', '달', '달에', '제일', '가장', '많이', '많은', '적은', '적게',
  '오늘', '어제', '내일', '모레', '그저께', '그제', '이번', '이번에', '지난주', '지난주에', '이번주', '다음주', '다음', '지난달', '이번달', '올해', '작년', '언제', '기간', '사업장', '주업종', '어디까지', '까지', '진행', '상황', '신청', '신청했던',
  '좋아', '좋아해', '좋아하는', '좋아한다', '좋아한다고', '싫어하는', '싫어한다고', '있다고', '없다고', '한다고', '했다고', '라고', '다고', '하는', '한', '했던', '하던', '나온', '들어간', '적힌', '있는', '찾아', '줘', '보여', '검색해',
])
/** 낱말 끝의 토씨 · 말끝 */
const TAIL = /(?:에서는|에서|에게|한테|이랑|랑|하고|으로|로|에는|에도|에|의|은|는|이|가|을|를|도|만|과|와|이라고|라고|이란|란)$/
/** '얘기한 · 이야기했던 · 말한' 같은 말하기 낱말 */
const TALK_WORD = /^(?:얘기|이야기|언급|말씀|말한|말했|말하)/
/** 말꼴이 붙은 낱말('좋아한다고 · 타셨더라 · 있었지')은 낱말이 아니다 */
const VERBISH = /(?:다고|라고|하는|한다|했|었|았|였|셨|더라|던|나온|들어간|적힌|있는|없는|좋아|싫어|한대|했대|이래)$/

function keywords(t: string, clientNames: string[], base = ''): string[] {
  const cut = clientNames.reduce((s, n) => s.split(n).join(' '), t)
  const out: string[] = []
  for (const raw of cut.split(/[\s,·]+/)) {
    let w = raw.replace(/['"‘’“”?.!~(){}[\]]/g, '')
    if (!w) continue
    if (STOP.has(w)) continue
    // 띄어 쓴 업체 이름 조각('한솔 테크')은 낱말이 아니다
    if (base && w.length >= 2 && base.includes(w)) continue
    // 토씨를 떼도 두 글자 넘게 남을 때만(휴가 · 단가 · 원가 를 한 글자로 만들지 않게)
    const cut0 = w.replace(TAIL, '')
    if (cut0.length >= 2) w = cut0
    // '이전한다던 · 이전한다고 · 이사했던' 처럼 '하다' 가 붙은 이름씨는 앞 낱말만(받는다던 · 뽑는다던 같은 말은 그대로 버린다)
    const stem = w.replace(/(?:한다던|했다던|된다던|한다고|했다고|한다는|한대|했대|하던|했던|하는|한다)$/, '')
    if (stem !== w && stem.length >= 2 && !STOP.has(stem)) w = stem
    if (w.length < 2 || STOP.has(w) || VERBISH.test(w) || TALK_WORD.test(w) || /^\d+$/.test(w)) continue
    if (!out.includes(w)) out.push(w)
  }
  return out.slice(0, 3)
}

/** 띄어 쓴 업체 이름 조각을 알아보려고 — '(주)' 를 뺀 붙여 쓴 이름 */
const baseOf = (rec: NamedClient | undefined): string => (rec ? rec.companyName.replace(/\(주\)|㈜|주식회사|\(유\)|유한회사|\s+/g, '') : '')

/** 업체 이름이 든 말에서 업체 이름 조각(띄어 쓴 '한솔 테크' · '(주)' 를 뺀 것)을 떼어 낼 낱말들 */
function nameParts(t: string, rec: NamedClient | undefined, aliases: Readonly<Record<string, string>>): string[] {
  if (!rec) return []
  const base = rec.companyName.replace(/\(주\)|㈜|주식회사|\(유\)|유한회사/g, '').trim()
  const parts = [rec.companyName, base, ...Object.entries(aliases).filter(([, id]) => id === rec.id).map(([a]) => a)]
  return parts.filter((p) => p && t.includes(p)).sort((a, b) => b.length - a.length)
}

export function recallAsk(text: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>> = {}): RecallAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 5 || t.length > 60 || NOT.test(t)) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length > 1) return null
  const rec = ids.length === 1 ? clients.find((c) => c.id === ids[0]) : undefined
  const names = nameParts(t, rec, aliases)
  const label = (w: string[], who: string) => `${who}${w.map((x) => `'${x}'`).join(' · ')} 찾기`
  // ① 찾아 달라는 말
  const s1 = SEARCH_IN.exec(t)
  const s2 = s1 ? null : SEARCH_HAS.exec(t)
  if (s1 || s2) {
    const words = keywords(s1 ? s1[2] : s2![1], names, baseOf(rec))
    if (!words.length) return null
    return { kind: 'recall', clientId: rec?.id ?? null, words, heard: label(words, rec ? `${rec.companyName} 기록에서 ` : '기록에서 ') }
  }
  if (FACT_Q.test(t)) return null
  // ② 업체 한 곳 + 기억을 더듬는 말끝
  if (rec && RECALL_END.test(t)) {
    const body = t.replace(RECALL_END, '').replace(/\s*(?:뭐|무슨|어떤|누구|어디)\s*$/, '')
    const words = keywords(body, names, baseOf(rec))
    if (!words.length) return null
    // '○○ 서류 뭐였지 · 일정 뭐였지' 는 그 칸 이야기 — 서류 · 일정 · 돈 한 줄이 받는다('잔금 얘기 했었나' 처럼 말한 것을 묻을 때만 기록에서)
    if (words.every((w) => DOMAIN.has(w)) && !TALK.test(t)) return null
    return { kind: 'recall', clientId: rec.id, words, heard: label(words, `${rec.companyName} 기록에서 `) }
  }
  // ③ 업체를 말하지 않고 '…한 대표님 누구였지 · …얘기 나온 업체 어디야'
  if (!rec && WHO_END.test(t) && TALK.test(t)) {
    const words = keywords(t.replace(WHO_END, ''), [])
    if (!words.length || words.every((w) => DOMAIN.has(w))) return null
    return { kind: 'recall', clientId: null, words, heard: label(words, '모든 업체 기록에서 ') }
  }
  return null
}

const md = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')
const squash = (s: string) => s.replace(/\s+/g, '').toLowerCase()
const MAX = 6

/** 낱말 가까운 곳만(긴 글이면 앞뒤를 잘라 보여 준다) */
function around(text: string, word: string): string {
  const one = text.replace(/\s+/g, ' ').trim()
  if (one.length <= 120) return one
  const i = Math.max(0, one.indexOf(word))
  const from = Math.max(0, i - 40)
  return `${from > 0 ? '… ' : ''}${one.slice(from, from + 120)}${from + 120 < one.length ? ' …' : ''}`
}

interface Hit {
  day: string
  clientId: string | null
  what: string
  text: string
}

/** 기록에서 찾기 한 장 — 업무 일기 · 업체 메모 칸 · 기억 창고(있는 계정만)를 같은 낱말로 거르기만 */
export function recallResult(ask: RecallAsk, records: readonly ClientOpsRecord[], journal: readonly JournalEntry[], memories: readonly Memory[] | null, today: string): CommandResult {
  const nameOf = new Map(records.map((r) => [r.id, r.companyName]))
  const rec = ask.clientId ? records.find((r) => r.id === ask.clientId) : undefined
  const words = ask.words.map(squash)
  const all = (s: string) => {
    const q = squash(s)
    return words.every((w) => q.includes(w))
  }
  const some = (s: string) => {
    const q = squash(s)
    return words.some((w) => q.includes(w))
  }
  const pool: Hit[] = []
  for (const j of journal) {
    if (j.serviceKey === 'personal' || !j.clientId) continue
    if (ask.clientId && j.clientId !== ask.clientId) continue
    if (!nameOf.has(j.clientId)) continue
    if (j.entryType === 'follow_up' && !j.completed) continue
    const day = j.entryDate && j.entryDate <= today ? j.entryDate : j.createdAt.slice(0, 10)
    pool.push({ day, clientId: j.clientId, what: j.entryType === 'follow_up' ? '끝낸 할 일' : (JOURNAL_TYPE_LABEL[j.entryType] ?? '기록'), text: j.content })
  }
  for (const r of rec ? [rec] : records) {
    if (r.notes?.trim()) pool.push({ day: '', clientId: r.id, what: '업체 메모', text: r.notes })
    const concern = r.sales?.concern?.trim()
    if (concern) pool.push({ day: '', clientId: r.id, what: '영업 · 고민', text: concern })
    // D-1007 미팅 준비 · 약속 결과 창에서 적은 말(미팅 기록)도 — 업무 일기에는 들어 있지 않다
    for (const m of r.sales?.meetings ?? []) if (m.text.trim()) pool.push({ day: localDateOf(m.at), clientId: r.id, what: `${m.roundNo ?? m.round}차 미팅 기록`, text: m.text })
  }
  for (const m of memories ?? []) {
    const nm = m.clientId ? nameOf.get(m.clientId) : undefined
    if (ask.clientId) {
      const mine = m.clientId === ask.clientId || (rec && squash(m.text).includes(squash(rec.companyName.replace(/\(주\)|㈜|주식회사/g, ''))))
      if (!mine) continue
    }
    pool.push({ day: (m.updatedAt || m.createdAt || '').slice(0, 10), clientId: m.clientId && nm ? m.clientId : null, what: '기억', text: m.text })
  }
  const strict = pool.filter((h) => all(h.text))
  const loose = strict.length || words.length < 2 ? [] : pool.filter((h) => some(h.text))
  const hits = (strict.length ? strict : loose).sort((a, b) => (b.day || '').localeCompare(a.day || ''))
  const shown = ask.words.map((w) => `'${w}'`).join(' · ')
  const last = ask.words[ask.words.length - 1] ?? ''
  const where = rec ? rec.companyName : '모든 업체'
  const link = rec ? { label: '업무 일기 열기', path: `/ops/clients/${encodeURIComponent(rec.id)}?tab=journal&find=${encodeURIComponent(ask.words.slice(0, 2).join(' '))}` } : { label: '고객 관리 열기', path: '/ops/clients' }
  if (!hits.length) {
    return {
      kind: 'recall',
      ok: true,
      title: `${where} 기록에서 ${shown}${particle(last, '을/를')} 못 찾았어요`,
      heard: [ask.heard],
      rows: [],
      notes: ['업무 일기 · 업체 메모 · 기억 창고에 적힌 글만 찾아요 — 적어 두면 다음에 찾을 수 있어요'],
      links: [link],
      aiText: '',
    }
  }
  const rows: CommandRow[] = hits.slice(0, MAX).map((h, i) => ({
    label: [rec ? '' : (h.clientId ? nameOf.get(h.clientId) ?? '' : ''), h.day ? md(h.day) : '', h.what].filter(Boolean).join(' · '),
    value: around(h.text, ask.words[0]),
    strong: i === 0,
  }))
  const firms = new Set(hits.map((h) => h.clientId).filter(Boolean))
  const title = rec
    ? `${rec.companyName} 기록에 ${shown}${particle(last, '이/가')} 나온 곳 ${hits.length}개`
    : `${shown}${particle(last, '이/가')} 나온 기록 ${hits.length}개${firms.size ? ` · 업체 ${firms.size}곳` : ''}`
  return {
    kind: 'recall',
    ok: true,
    title,
    heard: [ask.heard],
    rows,
    notes: [
      ...(hits.length > MAX ? [`최근 것 ${MAX}개만 보여요`] : []),
      ...(!strict.length ? ['낱말이 모두 든 기록은 없어서 하나라도 든 것을 보여요'] : []),
    ],
    links: [link],
    aiText: '',
  }
}
