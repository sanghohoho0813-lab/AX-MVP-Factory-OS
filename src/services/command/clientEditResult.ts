/**
 * D-775 · D-776 말로 영업 단계 옮기기 · 업체 정보 고치기 — 무엇을 저장하고 어떤 한 장을 보일지(순수 함수).
 * 영업 단계는 보드와 같은 함수(withSalesStage · salesMoveBlocked)로 — 규칙을 따로 만들지 않는다.
 * 되돌리기는 그때의 최신 기록에 이 한 번만 거꾸로 얹는다(그 사이 다른 칸을 고쳤어도 그대로).
 * 사람 이름 · 전화는 결과 줄에만(머리 글 · AI · 소리에는 안 씀 — D-767).
 */
import { josa } from '../../lib/josa'
import { SALES_STAGE_LABEL, emptySales, type ClientOpsRecord } from '../../types/clientOps'
import { withActivity } from '../clientOpsActivity'
import { readFact, withFactValue } from '../customerFacts'
import { salesMoveBlocked, salesStageOf, withSalesStage } from '../salesPipeline'
import { EDIT_FIELD_LABEL, type ClientEditCommand, type StageCommand } from './clientEdit'
import type { CommandResult } from './types'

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
  return {
    ...out.result,
    // '지금' 줄은 아직 그 값이 아니다 — '바꾼 뒤' 로
    rows: out.result.rows.map((r) => (r.label === '지금' ? { ...r, label: '바꾼 뒤' } : r)),
    title: stage ? `${name} — 영업 단계를 이렇게 옮길까요?` : `${name} — 이렇게 바꿀까요?`,
    notes: ['맞으면 아래 단추를 누르세요 — 누르기 전에는 바뀌지 않아요'],
    actions: [{ id: APPLY_ACTION, label: stage ? '이렇게 옮기기' : '이렇게 바꾸기', primary: true }],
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
      links: [BOARD, { label: '업체 화면 열기', path: clientPath(record.id) }],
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

/** D-952 영업 관리 '유입 경로' 칸 — 영업 칸이 없던 업체(예전 계약 고객)는 지금 단계로 새 영업 칸을 만들어 적는다 */
function sourceOutcome(cmd: ClientEditCommand, record: ClientOpsRecord, now: string): ActOutcome {
  const name = record.companyName
  const before = record.sales?.source ?? ''
  const base = { kind: 'client-edit', heard: [cmd.heard], aiText: '' }
  const link = { label: '업체 화면 열기', path: clientPath(record.id) }
  if (before === cmd.value) {
    return { type: 'info', result: { ...base, ok: true, title: `${name} 유입 경로 — 이미 그렇게 적혀 있어요`, rows: [{ label: '유입 경로', value: cmd.value, strong: true }], links: [link] } }
  }
  const sales = { ...(record.sales ?? emptySales(salesStageOf(record), now)), source: cmd.value }
  return {
    type: 'write',
    next: withActivity({ ...record, sales }, 'sales', `유입 경로 · ${cmd.value}(말로)`),
    revert: (latest) => withActivity({ ...latest, sales: record.sales === null ? null : { ...(latest.sales ?? record.sales), source: before } }, 'sales', '유입 경로 · 되돌림'),
    undoLabel: `${name} 유입 경로 고치기`,
    result: {
      ...base,
      ok: true,
      title: `${name} 유입 경로를 ${josa(cmd.value, '으로/로')} 적었어요`,
      rows: [
        { label: '전에', value: before || '비어 있었어요' },
        { label: '지금', value: cmd.value, strong: true },
      ],
      notes: ["'글 보고 온 고객 몇 명이야' · 마케팅 화면 '글을 보고 온 곳' 이 이 칸으로 세요"],
      links: [link],
    },
  }
}

export function editOutcome(cmd: ClientEditCommand, record: ClientOpsRecord, now: string = new Date().toISOString(), basic = false): ActOutcome {
  if (cmd.field === 'fact') return factOutcome(cmd, record, now, basic)
  if (cmd.field === 'salesSource') return sourceOutcome(cmd, record, now)
  const name = record.companyName
  const field = cmd.field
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
