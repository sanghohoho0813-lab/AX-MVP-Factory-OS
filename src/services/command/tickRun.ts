/**
 * D-797 · D-798 말로 [보냈어요] · 서류 받음 — 어느 안내 · 어느 서류인지 정하고 결과 한 장을 만든다(저장은 useClientAct 가).
 *
 *  보냈어요: 그 업체의 보낼 안내(outboundNotices — 오늘 [보낼 안내] 판과 같은 목록)에서 말한 종류만.
 *  서류 받음: ① 고객에게 부탁해 둔 서류 줄(요청한 서류 — 서류함 [받았어요] 와 같은 기록 withItemDone)
 *            ② 서류함 칸(받음 체크와 같은 기록 withDocument). 칸 이름은 파일 이름으로 칸을 찾을 때와 같은 표(docNameHints) + 칸 이름에 들어 있는 말.
 * 규칙만 쓴다(AI 0). 줄에는 서류 이름 · 안내 한 줄만(문구 · 전화 · 사람 이름은 싣지 않는다).
 */
import type { ClientOpsRecord, DocumentKey, DocumentState } from '../../types/clientOps'
import { allDocumentMetas } from '../clientOpsDocuments'
import { BUILTIN_NAME_HINTS } from '../docNameHints'
import { askedWhen, openRequests, requestProgress, withItemDone } from '../docRequests'
import { NOTICE_KIND_WORD, type OutboundNotice } from '../outbound'
import { noticeSays } from '../noticeShape'
import type { DocDate, DocTick, SentTick } from './tickCommand'
import type { CommandAction, CommandResult, CommandRow } from './types'

const docsPath = (id: string, key = '') => `/ops/clients/${encodeURIComponent(id)}?tab=docs${key ? `&doc=${encodeURIComponent(key)}` : ''}`
const NOTICES_LINK = { label: '보낼 안내 판 열기', path: '/?notices=1' }

/* ------------------------------------------------------------------ */
/* 보냈어요                                                              */
/* ------------------------------------------------------------------ */

/** 그 업체의 보낼 안내 가운데 말한 종류(종류를 말하지 않았으면 전부) */
export function sentChoices(cmd: Pick<SentTick, 'kinds'>, notices: readonly OutboundNotice[]): OutboundNotice[] {
  if (!cmd.kinds.length) return [...notices]
  const said = notices.filter((n) => noticeSays(n, cmd.kinds))
  if (said.length) return said
  // D-1028 계약 첫 안내가 입금 · 서류를 같이 말했으면 '입금 안내 보냈어' 는 그 글이다
  return notices.filter((n) => n.kind === 'start' && ((cmd.kinds.includes('fee') && n.text.includes('■ 비용')) || (cmd.kinds.includes('docs') && n.text.includes('■ 보내 주실 서류'))))
}

const noticeRow = (n: OutboundNotice, strong = false): CommandRow => ({ label: n.kindWord ?? NOTICE_KIND_WORD[n.kind] ?? '안내', value: n.title, ...(strong ? { strong: true } : {}) })
export const sentActionId = (n: Pick<OutboundNotice, 'key'>) => `sent:${n.key}`

/** 한 번 묻기 — 보낼 안내 한 줄 + [보냈어요] */
export function sentAskResult(cmd: SentTick, record: ClientOpsRecord, n: OutboundNotice): CommandResult {
  return {
    kind: 'tick',
    ok: true,
    title: `${record.companyName} ${n.kindWord ?? NOTICE_KIND_WORD[n.kind] ?? '안내'} — 아직 안 보낸 안내로 남아 있어요`,
    heard: [cmd.heard],
    rows: [noticeRow(n, true)],
    notes: ['보내셨으면 아래 단추를 누르세요 — 업체 기록에 남고 보낼 안내에서 빠져요'],
    actions: [{ id: sentActionId(n), label: '보냈어요', primary: true }],
    links: [NOTICES_LINK],
    aiText: '',
  }
}

/** 여럿 — 어느 안내인지 고르기 */
export function sentPickResult(cmd: SentTick, record: ClientOpsRecord, choices: readonly OutboundNotice[]): CommandResult {
  const shown = choices.slice(0, 4)
  return {
    kind: 'tick',
    ok: true,
    title: `${record.companyName} — 어느 안내를 보내셨나요?`,
    heard: [cmd.heard],
    rows: shown.map((n) => noticeRow(n)),
    notes: ['누르면 보낸 것으로 적어요'],
    actions: shown.map((n): CommandAction => ({ id: sentActionId(n), label: `${n.kindWord ?? NOTICE_KIND_WORD[n.kind] ?? '안내'} 보냈어요` })),
    links: [NOTICES_LINK],
    aiText: '',
  }
}

/** 적은 뒤 — left = 그 업체에 아직 남은 보낼 안내 수 */
export function sentDoneResult(record: ClientOpsRecord, n: OutboundNotice, heard: string, o: { closedRequest: boolean; todoDone: boolean; left: number }): CommandResult {
  return {
    kind: 'tick',
    ok: true,
    title: `${record.companyName} ${n.kindWord ?? NOTICE_KIND_WORD[n.kind] ?? '안내'} — 보낸 것으로 적었어요${o.closedRequest ? ` · 서류 요청을 끝냈어요${o.todoDone ? '(할 일도 완료)' : ''}` : ''}`,
    heard: [heard],
    rows: [noticeRow(n, true), { label: '이 업체에 남은 안내', value: o.left > 0 ? `${o.left}건` : '없어요' }],
    links: [NOTICES_LINK],
    aiText: '',
  }
}

/** 보낼 안내가 없을 때(분명히 시킨 말에만 보인다) */
export function sentNoneResult(cmd: SentTick, record: ClientOpsRecord): CommandResult {
  return {
    kind: 'tick',
    ok: false,
    title: `${record.companyName}에 지금 보낼 안내가 없어요 — 이미 보냈거나 아직 보낼 때가 아니에요`,
    heard: [cmd.heard],
    rows: [],
    links: [NOTICES_LINK],
    aiText: '',
  }
}

/* ------------------------------------------------------------------ */
/* 서류 받음                                                             */
/* ------------------------------------------------------------------ */

export interface DocTarget {
  id: string
  label: string
  /** 요청한 서류 줄 — 그 요청에 받았다고 적는다(서류함 [받았어요]) */
  req?: { id: string; label: string }
  /** 서류함 칸 — 받음으로 표시한다(받음 체크) */
  key?: DocumentKey
  /** 부탁하고 기다린 날 */
  days?: number
  /** 고객이 주시기로 한 날(그날까지만) */
  due?: string
}

const compact = (s: string) => s.replace(/\([^)]*\)/g, '').replace(/[\s·・,.'"‘’“”]/g, '')
/** 서류 이름이 아닌 말 */
const STOP = /^(서류|자료|파일|받았|받음|받은|들어왔|도착|보내|왔어|왔다|줬어|줬다|수령|챙겼|처리|표시|체크|걸로|것으로|대표님?|사장님?|담당자?|오늘|방금|아까|어제|드디어|이제|전부|모두|해줘|해\s*줘|적어|기록)/
/** 여러 칸에 다 들어 있는 말 — 이것만으로는 어느 서류인지 모른다 */
const GENERIC = new Set(['사본', '원본', '최근', '법인', '개인', '증명', '증명서', '확인', '확인서', '등본', '보고서', '신고서', '명부', '대표', '대표자', '회사', '업체', '규정', '계약서', '영수증'])
const JOSA = /(이랑|하고|까지|부터|은|는|이|가|을|를|도|랑|과|와|만)$/

/** 말에서 서류 이름일 수 있는 낱말 — 회사 이름 · 흔한 말은 뺀다 */
export function docTokens(spoken: string, companyName: string): string[] {
  const company = compact(companyName.replace(/\(주\)|㈜|주식회사|유한회사/g, ''))
  const out: string[] = []
  for (const raw of spoken.split(/[\s,·]+/)) {
    let w = raw.replace(/[.!~?]+$/, '')
    if (w.length > 3) w = w.replace(JOSA, '')
    if (w.length < 2 || STOP.test(w) || GENERIC.has(w)) continue
    if (company && (company.includes(w) || w.includes(company))) continue
    out.push(w)
  }
  return [...new Set(out)]
}

/**
 * D-885 말한 서류 이름 → 그 업체 서류함의 칸(기본 칸 + 직접 만든 칸) — 받음 표시(D-798)와 같은 읽기(칸 이름에 든 말 · 서류 이름 표).
 * 서류 이름을 말하지 않았으면 빈 목록.
 */
export function docsNamed(spoken: string, record: ClientOpsRecord): { key: DocumentKey; label: string }[] {
  const tokens = docTokens(spoken, record.companyName)
  // 줄여 부른 이름('벤처확인서' = 벤처기업확인서 · '4대보험명부') — 첫 글자가 같고 글자가 차례대로 다 들어 있을 때(네 글자 이상)
  const short = (t: string, label: string) => {
    if (t.length < 4 || t[0] !== label[0]) return false
    let at = 0
    for (const ch of t) {
      at = label.indexOf(ch, at)
      if (at < 0) return false
      at += 1
    }
    return true
  }
  return allDocumentMetas(record)
    .filter((m) => tokens.some((t) => compact(m.label).includes(t) || (t.length >= 3 && t.includes(compact(m.label))) || short(t, compact(m.label))) || BUILTIN_NAME_HINTS[m.key]?.test(spoken) === true)
    .map((m) => ({ key: m.key, label: m.label }))
}

export interface DocMatch {
  targets: DocTarget[]
  /** 말한 서류인데 이미 받음으로 돼 있는 것 */
  already: string[]
  /** 서류 이름을 말하지 않아('서류 받았어') 부탁해 둔 서류를 보여 준다 — 바로 적지 않고 고르게 한다 */
  guessed: boolean
}

/** 말한 서류 → 아직 안 받은 요청 줄 · 서류함 칸 */
export function docTargets(cmd: Pick<DocTick, 'spoken' | 'all'>, record: ClientOpsRecord, today: string): DocMatch {
  const tokens = docTokens(cmd.spoken, record.companyName)
  const hinted = (key: string) => BUILTIN_NAME_HINTS[key]?.test(cmd.spoken) === true
  const named = (label: string, keys: readonly string[] = []) => {
    const core = compact(label)
    return tokens.some((t) => core.includes(t)) || keys.some(hinted)
  }
  const targets: DocTarget[] = []
  const already: string[] = []
  const covered = new Set<string>()
  // ① 고객에게 부탁해 둔 서류(끝내지 않은 요청 · 아직 안 온 줄)
  for (const r of openRequests(record)) {
    const p = requestProgress(record, r, today)
    for (const v of p.items) {
      if (!cmd.all && !named(v.item.label, v.keys)) continue
      for (const k of v.keys) covered.add(k)
      // D-1131 '다 받았어' 는 부탁해 둔 것만 — 내가 떼기로 했거나 안 받기로 한 것까지 받았다고 적지 않는다
      if (cmd.all && v.off) continue
      if (v.got) {
        if (!cmd.all) already.push(v.item.label)
        continue
      }
      if (targets.some((t) => t.label === v.item.label)) continue
      targets.push({ id: `doc:${targets.length}`, label: v.item.label, req: { id: r.id, label: v.item.label }, days: p.waitingDays, due: p.due })
    }
  }
  // ② 서류함 칸(요청 줄이 이미 맡은 칸은 뺀다) — '다 받았어' 는 부탁한 서류만
  if (!cmd.all) {
    for (const m of allDocumentMetas(record)) {
      if (covered.has(m.key) || !named(m.label, [m.key])) continue
      const st: DocumentState | undefined = record.documents[m.key]
      if (st?.received) already.push(m.label)
      else targets.push({ id: `doc:${targets.length}`, label: m.label, key: m.key })
    }
  }
  const seen = [...new Set(already)].filter((l) => !targets.some((t) => t.label === l))
  // 서류 이름 없이 '서류 받았어' — 부탁해 둔 서류가 있으면 그것을 보여 주고 고르게 한다
  if (!cmd.all && !targets.length && !seen.length && /(서류|자료)/.test(cmd.spoken)) {
    const guess = docTargets({ spoken: cmd.spoken, all: true }, record, today)
    return { targets: guess.targets, already: [], guessed: guess.targets.length > 0 }
  }
  return { targets, already: seen, guessed: false }
}

type WithDocument = (record: ClientOpsRecord, key: DocumentKey, patch: Partial<DocumentState>) => ClientOpsRecord

/** 받음으로 적기 — 요청 줄은 [받았어요], 칸은 받음 체크와 같은 기록 */
export function applyDocTargets(record: ClientOpsRecord, targets: readonly DocTarget[], today: string, withDocument: WithDocument): ClientOpsRecord {
  let next = record
  for (const t of targets) {
    if (t.req) next = withItemDone(next, t.req.id, t.req.label, today)
    else if (t.key) next = withDocument(next, t.key, { received: true })
  }
  return next
}

/** 되돌리기 — 그때의 최신 기록에 이 표시만 거꾸로 */
export function revertDocTargets(latest: ClientOpsRecord, targets: readonly DocTarget[], withDocument: WithDocument): ClientOpsRecord {
  let back = latest
  for (const t of targets) {
    if (t.req) back = withItemDone(back, t.req.id, t.req.label, null)
    else if (t.key) back = withDocument(back, t.key, { received: false })
  }
  return back
}

const docRow = (t: DocTarget, strong = false): CommandRow => ({ label: t.label, value: t.req ? `부탁한 서류 · ${askedWhen(t.days ?? 0, t.due ?? '')}` : '서류함 칸 · 아직 안 받음', ...(strong ? { strong: true } : {}) })
export const DOC_ALL_ACTION = 'doc:all'

/** 한 번 묻기 · 고르기 — 하나면 [받음으로 표시], 여럿이면 [모두] + 하나씩 */
export function docAskResult(cmd: DocTick, record: ClientOpsRecord, targets: readonly DocTarget[]): CommandResult {
  const shown = targets.slice(0, 4)
  const one = targets.length === 1
  return {
    kind: 'tick',
    ok: true,
    title: one ? `${record.companyName} ${targets[0].label} — 아직 안 받은 서류로 적혀 있어요` : `${record.companyName} — 아직 안 받은 서류 ${targets.length}가지예요`,
    heard: [cmd.heard],
    rows: shown.map((t, i) => docRow(t, one && i === 0)),
    notes: [one ? '받으셨으면 아래 단추를 누르세요 — 서류함에 받음으로 남아요' : '받은 것을 누르세요 — 서류함에 받음으로 남아요', ...(targets.length > shown.length ? [`그 밖에 ${targets.length - shown.length}가지 — 서류함에서 볼 수 있어요`] : [])],
    actions: one
      ? [{ id: targets[0].id, label: '받음으로 표시', primary: true }]
      : [{ id: DOC_ALL_ACTION, label: `${targets.length}가지 모두 받음`, primary: true }, ...shown.map((t): CommandAction => ({ id: t.id, label: t.label.slice(0, 16) }))].slice(0, 4),
    links: [{ label: '서류함 열기', path: docsPath(record.id) }],
    aiText: '',
  }
}

/** 적은 뒤 — saved 는 저장된 기록(남은 서류를 다시 센다) */
export function docDoneResult(saved: ClientOpsRecord, done: readonly DocTarget[], heard: string, today: string): CommandResult {
  const open = openRequests(saved).map((r) => requestProgress(saved, r, today))
  const left = [...new Set(open.flatMap((p) => p.pending.map((v) => v.item.label)))]
  const askedAll = open.length > 0 && left.length === 0
  return {
    kind: 'tick',
    ok: true,
    title: `${saved.companyName} ${done.length === 1 ? done[0].label : `서류 ${done.length}가지`} — 받음으로 표시했어요`,
    heard: [heard],
    rows: [
      ...done.slice(0, 4).map((t, i) => ({ label: t.label, value: '받음', ...(i === 0 ? { strong: true } : {}) })),
      ...(open.length ? [{ label: '부탁한 서류', value: askedAll ? '다 받았어요' : `아직 ${left.length}가지 — ${left.slice(0, 3).join(' · ')}${left.length > 3 ? ' …' : ''}` }] : []),
    ],
    ...(askedAll ? { notes: ["다 받았으면 '받았다고 알리기' 가 보낼 안내에 생겨요"] } : {}),
    links: [{ label: '서류함 열기', path: docsPath(saved.id, done.length === 1 ? (done[0].key ?? '') : '') }, ...(askedAll ? [NOTICES_LINK] : [])],
    aiText: '',
  }
}

/** 말한 서류가 이미 받음 */
export function docAlreadyResult(cmd: DocTick, record: ClientOpsRecord, already: readonly string[]): CommandResult {
  return {
    kind: 'tick',
    ok: true,
    title: `${record.companyName} ${already.slice(0, 2).join(' · ')} — 이미 받음으로 돼 있어요`,
    heard: [cmd.heard],
    rows: already.slice(0, 4).map((l) => ({ label: l, value: '받음' })),
    links: [{ label: '서류함 열기', path: docsPath(record.id) }],
    aiText: '',
  }
}

/** 어느 서류인지 못 찾았을 때(분명히 시킨 말에만 보인다) */
export function docNoneResult(cmd: DocTick, record: ClientOpsRecord): CommandResult {
  return {
    kind: 'tick',
    ok: false,
    title: cmd.all ? `${record.companyName}에는 지금 부탁해 둔 서류가 없어요 — 서류함에서 직접 표시해 주세요` : `${record.companyName} — 어느 서류인지 못 알아들었어요. 서류함에서 눌러 주세요`,
    heard: [cmd.heard],
    rows: [],
    links: [{ label: '서류함 열기', path: docsPath(record.id) }],
    aiText: '',
  }
}

/* ------------------------------------------------------------------ */
/* D-891 말로 서류 날짜 적기 — 서류함 칸의 발급일 · 유효기간                  */
/* ------------------------------------------------------------------ */

export const docDateActionId = (key: DocumentKey) => `docdate:${key}`
const fieldWord = (cmd: Pick<DocDate, 'field'>) => (cmd.field === 'validUntil' ? '유효기간' : '발급일')
const dateWord = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${Number(d.slice(0, 4))}년 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일` : '적지 않음')

/** 어느 칸인가 — 말한 서류 이름으로 그 업체 서류함 칸을 찾는다(받음 표시 · 유효기간 묻기와 같은 찾기) */
export function docDateTargets(cmd: Pick<DocDate, 'spoken'>, record: ClientOpsRecord): { key: DocumentKey; label: string }[] {
  return docsNamed(cmd.spoken, record)
}

/** 적기 — 서류함 칸에서 손으로 고칠 때와 같다(발급일을 고치면 읽어 둔 유효기간은 지운다 · 받음 표시는 건드리지 않는다) */
export function applyDocDate(record: ClientOpsRecord, key: DocumentKey, cmd: Pick<DocDate, 'field' | 'date'>, withDocument: WithDocument): ClientOpsRecord {
  return withDocument(record, key, cmd.field === 'validUntil' ? { validUntil: cmd.date } : { issuedAt: cmd.date, validUntil: undefined })
}

/** 되돌리기 — 그때의 최신 기록에 이 칸의 두 날짜만 예전 값으로 */
export function revertDocDate(latest: ClientOpsRecord, key: DocumentKey, before: { issuedAt: string; validUntil?: string }, withDocument: WithDocument): ClientOpsRecord {
  return withDocument(latest, key, { issuedAt: before.issuedAt, validUntil: before.validUntil })
}

const beforeRow = (record: ClientOpsRecord, key: DocumentKey, cmd: Pick<DocDate, 'field'>): CommandRow => {
  const st = record.documents[key]
  return { label: `지금 ${fieldWord(cmd)}`, value: dateWord((cmd.field === 'validUntil' ? st?.validUntil : st?.issuedAt) ?? '') }
}

/** 한 번 누르기 · 고르기 — 해를 말하지 않았거나 칸이 여럿일 때 */
export function docDateAskResult(cmd: DocDate, record: ClientOpsRecord, targets: readonly { key: DocumentKey; label: string }[]): CommandResult {
  const one = targets.length === 1
  const shown = targets.slice(0, 4)
  return {
    kind: 'tick',
    ok: true,
    title: one ? `${record.companyName} ${targets[0].label} ${fieldWord(cmd)} — ${dateWord(cmd.date)}로 적을까요?` : `${record.companyName} — 어느 서류의 ${fieldWord(cmd)}인가요? (${dateWord(cmd.date)})`,
    heard: [cmd.heard],
    rows: one ? [beforeRow(record, targets[0].key, cmd), { label: `바꿀 ${fieldWord(cmd)}`, value: dateWord(cmd.date), strong: true }] : shown.map((t) => ({ label: t.label, value: `지금 ${dateWord((cmd.field === 'validUntil' ? record.documents[t.key]?.validUntil : record.documents[t.key]?.issuedAt) ?? '')}` })),
    notes: [one ? (cmd.sure ? '맞으면 아래 단추를 누르세요 — 서류함 그 칸에 적어요' : '해를 말하지 않아 짐작한 날짜예요 — 맞으면 아래 단추를 누르세요') : '적을 서류를 누르세요 — 서류함 그 칸에 적어요'],
    actions: one ? [{ id: docDateActionId(targets[0].key), label: `${fieldWord(cmd)} 적기`, primary: true }] : shown.map((t, i): CommandAction => ({ id: docDateActionId(t.key), label: t.label.slice(0, 16), ...(i === 0 ? { primary: true } : {}) })),
    links: [{ label: '서류함 열기', path: docsPath(record.id) }],
    aiText: '',
  }
}

/** 적은 뒤 — saved 는 저장된 기록 */
export function docDateDoneResult(saved: ClientOpsRecord, target: { key: DocumentKey; label: string }, cmd: DocDate, before: { issuedAt: string; validUntil?: string }): CommandResult {
  const was = cmd.field === 'validUntil' ? (before.validUntil ?? '') : before.issuedAt
  const cleared = cmd.field === 'issuedAt' && !!before.validUntil
  return {
    kind: 'tick',
    ok: true,
    title: `${saved.companyName} ${target.label} ${fieldWord(cmd)} — ${dateWord(cmd.date)}로 적었어요`,
    heard: [cmd.heard],
    rows: [{ label: fieldWord(cmd), value: dateWord(cmd.date), strong: true }, { label: '전에는', value: dateWord(was) }],
    ...(cleared ? { notes: ['발급일을 고쳐서, 서류에서 읽어 둔 유효기간은 지웠어요(서류함 칸에서 고칠 때와 같아요) — 유효기간도 말로 적을 수 있어요.'] } : {}),
    links: [{ label: '서류함 열기', path: docsPath(saved.id, target.key) }],
    aiText: '',
  }
}

/** 말한 서류 칸을 못 찾음 — 적지 않고 알려 준다(할 일로 넣지 않는다) */
export function docDateNoneResult(cmd: DocDate, record: ClientOpsRecord): CommandResult {
  return {
    kind: 'tick',
    ok: true,
    title: `${record.companyName} 서류함에서 그 서류 칸을 찾지 못했어요`,
    heard: [cmd.heard],
    rows: [{ label: `적으려던 ${fieldWord(cmd)}`, value: dateWord(cmd.date) }],
    notes: ['서류 이름을 서류함 칸 이름대로 말해 주세요(예: "벤처기업확인서 유효기간 …") — 아직 적지 않았어요.'],
    links: [{ label: '서류함 열기', path: docsPath(record.id) }],
    aiText: '',
  }
}

