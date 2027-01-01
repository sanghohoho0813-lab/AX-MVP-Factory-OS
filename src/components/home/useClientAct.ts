/**
 * 말로 업체 기록을 바꾸는 일 — 오늘 대화창과 AI 비서가 같이 쓴다. 결과는 한 장(CommandResultCard) · 바꿨으면 [되돌리기](방금 거 취소도 됨).
 *
 * D-771 수금 확인 — "한솔테크 잔금 받았어" · "미래상사 계약금 입금 처리해 줘"
 *   분명히 시킨 말 + 어느 돈인지 하나 → 바로 적고 [되돌리기] / '받았어'(묻는 말일 수도) · 여럿 → 결과 한 장에서 한 번 누르면 적는다
 *   받았다는 말인데 안 받은 돈이 없으면 → 가로채지 않는다(보통 물음으로). 저장은 업체 돈 탭 [입금 확인] 과 같은 길(withFee).
 * D-775 영업 단계 — "미래상사 2차 미팅으로 옮겨 줘"(보드와 같은 함수 · 계약 완료는 화면으로 안내)
 * D-776 업체 정보 — "한솔테크 전화번호 010-…로 바꿔 줘" · 담당자 · 대표 · 직원 수 · 이메일
 * D-797 보냈어요 — "한솔테크 미팅 안내 보냈어"(오늘 [보낼 안내] 판의 [보냈어요] 와 같은 함수 markNoticeSent)
 * D-798 서류 받음 — "한솔테크 사업자등록증 받았어" · "한솔테크 서류 다 받았어"(서류함 받음 체크 · 요청한 서류 [받았어요] 와 같은 기록)
 */
import { useRef, useState } from 'react'
import { todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { speakResult } from '../../lib/speakPref'
import { PART_ACTION, feeAskResult, feeDoneResult, feeNoneResult, feePickResult, matchFees, type FeeCommand } from '../../services/command/feeCommand'
import { forgetUndo, rememberUndo } from '../../services/command/lastUndo'
import type { CommandResult } from '../../services/command/types'
import type { ClientEditCommand, StageCommand } from '../../services/command/clientEdit'
import { APPLY_ACTION, askBeforeWrite, type ActOutcome } from '../../services/command/clientEditResult'
import type { DocTick, SentTick, DocDate } from '../../services/command/tickCommand'
import { applyDocDate, docDateAskResult, docDateDoneResult, docDateNoneResult, docDateTargets, revertDocDate, applyDocTargets, DOC_ALL_ACTION, docAlreadyResult, docAskResult, docDoneResult, docNoneResult, docTargets, revertDocTargets, sentActionId, sentAskResult, sentChoices, sentDoneResult, sentNoneResult, sentPickResult, type DocTarget } from '../../services/command/tickRun'
import { NOTICE_KIND_WORD, againNoticeNow, outboundNotices, type OutboundNotice } from '../../services/outbound'
import { recontactOf } from '../../services/recontact'
import { referAskedNotice } from '../../services/referral'
import { reviewAskedNotice } from '../../services/clientReviews'
import { contractStageOf, isGrantApp, type ClientOpsRecord, type DocumentKey, type FeeItem } from '../../types/clientOps'
import { useToast } from '../ui/toastContext'

export interface ClientActState {
  q: string
  /** 아직 읽는 중이면 null */
  result: CommandResult | null
  busy: boolean
  undo?: () => Promise<void>
}

export function useClientAct(deps: {
  records: () => readonly ClientOpsRecord[]
  onSaved?: (r: ClientOpsRecord) => void
  /** 업무 일기(할 일)가 같이 바뀌었을 때 — 그 화면의 할 일 목록을 다시 읽는다 */
  onJournal?: () => void
  /** 저장 대신 그 화면으로(계약 완료 창 — D-779) */
  onGo?: (path: string, toast: string) => void
  /** D-797 [보냈어요] — 누르기 직전 기록을 새로 읽을 작업공간 · 보낸 글을 적을 사람(빈 값이면 안 적음) · 고객에게 가는 글의 보내는 사람 줄 */
  workspaceId?: () => string | null
  logOwner?: () => string
  sender?: () => string
  /** D-1028 내 정보의 받을 계좌 — 입금 · 계약 첫 안내 글에 한 줄 */
  bank?: () => string
  /** 구독 고객 화면 — 결과 글에 닫힌 기능(모듈 · 판정)을 말하지 않는다 */
  basic?: () => boolean
}) {
  const { showToast } = useToast()
  const [state, setState] = useState<ClientActState | null>(null)
  const depsRef = useRef(deps)
  depsRef.current = deps
  const pending = useRef<{ cmd: FeeCommand; clientId: string } | null>(null)
  const pendingSent = useRef<{ cmd: SentTick; clientId: string } | null>(null)
  const pendingDoc = useRef<{ cmd: DocTick; clientId: string; targets: DocTarget[] } | null>(null)
  const pendingDate = useRef<{ cmd: DocDate; clientId: string } | null>(null)
  /** D-904 한 번 누르면 할 영업 단계 · 업체 정보 고치기(가리키는 말로 이어받은 것) — 누를 때 그때의 기록으로 다시 정한다 */
  const pendingApply = useRef<{ clientId: string; pick: (m: typeof import('../../services/command/clientEditResult'), record: ClientOpsRecord) => ActOutcome | Promise<ActOutcome> } | null>(null)
  const clearPending = () => {
    pending.current = null
    pendingSent.current = null
    pendingDoc.current = null
    pendingDate.current = null
    pendingApply.current = null
  }
  /** 되돌릴 때는 그때의 최신 판에 얹는다 — 그 사이 다른 칸을 고쳤으면(저장 소식으로 이 화면 목록이 더 새것) 그 판을 쓴다 */
  const latestOf = (saved: ClientOpsRecord): ClientOpsRecord => {
    const cur = depsRef.current.records().find((r) => r.id === saved.id)
    return cur && (cur.updatedAt ?? '') >= (saved.updatedAt ?? '') ? cur : saved
  }

  /** D-1039 말한 금액만큼만 받은 것으로 — 나머지는 받을 돈으로 남긴다. 누른 그때 저장된 기록 위에서 나눈다(그 사이 받았거나 고쳤으면 멈춘다) */
  const writePart = async (q: string, cmd: FeeCommand, record: ClientOpsRecord, feeId: string) => {
    const today = todayLocalDate()
    const seen = record.fees.find((f) => f.id === feeId)
    const got = cmd.amount
    if (!seen || got === null) return
    setState((s) => (s ? { ...s, busy: true } : s))
    try {
      const { editClient } = await import('../../services/clientOpsService')
      const { undoPartialFee, withPartialFee } = await import('../../services/partialFee')
      const where = depsRef.current.workspaceId?.() ?? record.workspaceId ?? null
      let before: FeeItem | null = null
      let restId = ''
      const saved = await editClient(where, record.id, (fresh) => {
        const fee = fresh.fees.find((f) => f.id === feeId)
        const out = fee && fee.amount === seen.amount ? withPartialFee(fresh, feeId, got, today) : null
        before = out && fee ? fee : null
        restId = out?.restId ?? ''
        return out?.record ?? null
      })
      depsRef.current.onSaved?.(saved)
      const was = before as FeeItem | null
      const part = saved.fees.find((f) => f.id === feeId)
      if (!was || !part) throw new Error('그 사이 이 돈이 바뀌었어요 — 돈 탭에서 확인해 주세요')
      pending.current = null
      const undo = async () => {
        let done = false
        const back = await editClient(where, record.id, (fresh) => {
          const out = undoPartialFee(fresh, was, restId)
          done = Boolean(out)
          return out
        })
        depsRef.current.onSaved?.(back)
        if (!done) throw new Error('그 뒤에 나머지 돈을 고쳐서 되돌리지 못했어요 — 돈 탭에서 직접 고쳐 주세요')
      }
      const result = feeDoneResult(saved, part, today, cmd.heard)
      setState({ q, result, busy: false, undo })
      rememberUndo(`입금 확인 — ${record.companyName} ${part.label}`, undo)
      speakResult(result.title)
    } catch (e) {
      const title = errorText(e, '입금으로 적지 못했어요 — 업체 돈 탭에서 직접 눌러 주세요')
      setState((s) => (s ? { ...s, busy: false } : s))
      showToast(title)
    }
  }

  const write = async (q: string, cmd: FeeCommand, record: ClientOpsRecord, feeId: string) => {
    const today = todayLocalDate()
    const fee = record.fees.find((f) => f.id === feeId)
    if (!fee) return
    setState((s) => (s ? { ...s, busy: true } : s))
    try {
      const { saveClient, withFee } = await import('../../services/clientOpsService')
      const saved = await saveClient(withFee(record, feeId, { receivedAt: today }))
      depsRef.current.onSaved?.(saved)
      pending.current = null
      const undo = async () => {
        const back = await saveClient(withFee(latestOf(saved), feeId, { receivedAt: null }))
        depsRef.current.onSaved?.(back)
      }
      const result = feeDoneResult(saved, fee, today, cmd.heard)
      setState({ q, result, busy: false, undo })
      rememberUndo(`입금 확인 — ${record.companyName} ${fee.label}`, undo)
      speakResult(result.title)
    } catch (e) {
      const title = errorText(e, '입금으로 적지 못했어요 — 업체 돈 탭에서 직접 눌러 주세요')
      setState((s) => (s ? { ...s, busy: false } : s))
      showToast(title)
    }
  }

  /** 맡았으면 true — 받았다는 말인데 안 받은 돈이 없으면 false(보통 물음으로) */
  const run = (raw: string, cmd: FeeCommand): boolean => {
    const q = raw.trim()
    const today = todayLocalDate()
    const record = depsRef.current.records().find((r) => r.id === cmd.clientId)
    if (!record) return false
    const m = matchFees(cmd, record, today)
    if (!m.picked && m.choices.length === 0) {
      if (!cmd.sure) return false
      clearPending()
      setState({ q, result: feeNoneResult(cmd, record), busy: false })
      return true
    }
    clearPending()
    pending.current = { cmd, clientId: record.id }
    if (m.picked && cmd.sure && m.exact) {
      setState({ q, result: feeAskResult(cmd, record, m.picked, today), busy: true })
      void write(q, cmd, record, m.picked.id)
      return true
    }
    setState({ q, result: m.picked ? feeAskResult(cmd, record, m.picked, today) : feePickResult(cmd, record, m.choices, today), busy: false })
    return true
  }

  /** D-775 · D-776 영업 단계 · 업체 정보 — 무엇을 할지는 clientEditResult 가 정한다(여기는 저장 · 되돌리기만) */
  const apply = async (q: string, pick: (m: typeof import('../../services/command/clientEditResult')) => ActOutcome | Promise<ActOutcome>, ask?: { clientId: string; name: string; pick: (m: typeof import('../../services/command/clientEditResult'), record: ClientOpsRecord) => ActOutcome | Promise<ActOutcome> }) => {
    clearPending()
    setState({ q, result: null, busy: true })
    try {
      const mod = await import('../../services/command/clientEditResult')
      const out = await pick(mod)
      // D-904 가리키는 말로 이어받은 것 — 바로 저장하지 않고 무엇이 어떻게 바뀌는지 보여 준 뒤 한 번 누르게(이미 그 값 · 막힌 단계 · 계약 완료 창은 저장이 아니라 그대로)
      if (ask && out.type === 'write') {
        pendingApply.current = { clientId: ask.clientId, pick: ask.pick }
        setState({ q, result: askBeforeWrite(out, ask.name), busy: false })
        return
      }
      if (out.type === 'info') {
        setState({ q, result: out.result, busy: false })
        speakResult(out.result.title)
        return
      }
      if (out.type === 'go') {
        setState(null)
        depsRef.current.onGo?.(out.path, out.toast)
        return
      }
      const { saveClient } = await import('../../services/clientOpsService')
      const before = depsRef.current.records().find((r) => r.id === out.next.id)
      const saved = await saveClient(out.next)
      depsRef.current.onSaved?.(saved)
      // D-1011 말로 이탈 · 보류로 옮겼으면 열려 있던 '영업 제안 반응 확인' 할 일도 끝낸다(되돌리면 다시 연다)
      const settle = (a: ClientOpsRecord | undefined, b: ClientOpsRecord) => void import('../../services/pitchFollow').then((m) => m.settleOfferFollow(depsRef.current.workspaceId?.() ?? b.workspaceId ?? null, a, b)).then((moved) => (moved ? depsRef.current.onJournal?.() : undefined)).catch(() => undefined)
      settle(before, saved)
      // D-1061 말로 이탈로 옮긴 곳의 남은 할 일 — 정리할지 한 번 묻는다
      if (before) void import('../../services/leftTodos').then((m) => (m.justLeft(before, saved) ? m.askLeftTodos(depsRef.current.workspaceId?.() ?? saved.workspaceId ?? null, saved.id, showToast, depsRef.current.onJournal) : undefined)).catch(() => undefined)
      const undo = async () => {
        const back = await saveClient(out.revert(latestOf(saved)))
        depsRef.current.onSaved?.(back)
        settle(saved, back)
      }
      setState({ q, result: out.result, busy: false, undo })
      rememberUndo(out.undoLabel, undo)
      speakResult(out.result.title)
    } catch (e) {
      const title = errorText(e, '바꾸지 못했어요 — 업체 화면에서 직접 고쳐 주세요')
      setState({ q, result: { kind: 'write', ok: false, title, heard: [], rows: [], links: [], aiText: '' }, busy: false })
      showToast(title)
    }
  }
  /** 맡았으면 true(그 업체 기록이 이 화면에 없으면 false) */
  const runStage = (raw: string, cmd: StageCommand): boolean => {
    const record = depsRef.current.records().find((r) => r.id === cmd.clientId)
    if (!record) return false
    void apply(raw.trim(), (m) => m.stageOutcome(cmd, record), cmd.ask ? { clientId: record.id, name: record.companyName, pick: (m, r) => m.stageOutcome(cmd, r) } : undefined)
    return true
  }
  /** D-1080 '○○ 정책자금 접수했어' — 준비 중인 정책자금 건이 있나(없으면 그 말의 다음 뜻 — 할 일 끝내기로) */
  const fundWaits = (cmd: ClientEditCommand): boolean => !!depsRef.current.records().find((r) => r.id === cmd.clientId)?.fundingApplications.some((a) => (a.status === 'watching' || a.status === 'preparing') && !isGrantApp(a))
  const runEdit = (raw: string, cmd: ClientEditCommand): boolean => {
    const record = depsRef.current.records().find((r) => r.id === cmd.clientId)
    if (!record) return false
    const basic = depsRef.current.basic?.() ?? false
    // D-1080 정책자금 신청 준비 · 접수 — 판정을 부르므로 말했을 때만 들여온다
    if (cmd.fund) {
      const fund = async (r: ClientOpsRecord) => (await import('../../services/command/fundAct')).fundOutcome(cmd, r, todayLocalDate())
      void apply(raw.trim(), () => fund(record), cmd.ask ? { clientId: record.id, name: record.companyName, pick: (_m, r) => fund(r) } : undefined)
      return true
    }
    void apply(raw.trim(), (m) => m.editOutcome(cmd, record, undefined, basic), cmd.ask ? { clientId: record.id, name: record.companyName, pick: (m, r) => m.editOutcome(cmd, r, undefined, basic) } : undefined)
    return true
  }

  /* ---------------- D-797 보냈어요 ---------------- */
  const noticesOf = (record: ClientOpsRecord, today: string): OutboundNotice[] => outboundNotices([record], today, depsRef.current.sender?.() ?? '', depsRef.current.records(), null, depsRef.current.bank?.() ?? '')

  const writeSent = async (q: string, cmd: SentTick, seen: OutboundNotice) => {
    const today = todayLocalDate()
    setState((s) => (s ? { ...s, busy: true } : s))
    try {
      let n = seen
      // 다시 연락은 업무 일기를 읽고 적는다 — 기록에 '마지막 연락 n일 전' 이 사실로 남게(못 읽으면 며칠인지 적지 않는다)
      if (seen.kind === 'again' && depsRef.current.workspaceId) {
        const record = depsRef.current.records().find((r) => r.id === seen.clientId)
        const { listJournalFor } = await import('../../services/journalService')
        const rows = await listJournalFor(depsRef.current.workspaceId() ?? null, seen.clientId).catch(() => null)
        n = (record && rows ? againNoticeNow(record, today, depsRef.current.sender?.() ?? '', rows) : null) ?? seen
      }
      const { markNoticeSent } = await import('../../services/noticeSend')
      const r = await markNoticeSent(n, { workspaceId: depsRef.current.workspaceId?.() ?? null, logOwner: depsRef.current.logOwner?.() ?? '', today, known: depsRef.current.records() })
      depsRef.current.onSaved?.(r.saved)
      pendingSent.current = null
      const undo = async () => {
        // onSaved 가 없는 화면(오늘 대화창)에서도 되돌리기는 꼭 돈다 — 되돌리기를 onSaved?.( … ) 괄호 안에서 부르면 받는 쪽이 없을 때 되돌리기까지 건너뛴다(test:saasusage K12b)
        const back = await r.undo()
        depsRef.current.onSaved?.(back)
      }
      const result = sentDoneResult(r.saved, n, cmd.heard, { closedRequest: r.closedRequest, todoDone: r.todoDone, left: noticesOf(r.saved, today).length })
      setState({ q, result, busy: false, undo })
      rememberUndo(`보낸 안내 — ${n.companyName} ${n.kindWord ?? NOTICE_KIND_WORD[n.kind] ?? '안내'}`, undo)
      speakResult(result.title)
    } catch (e) {
      const title = errorText(e, '보낸 것으로 적지 못했어요 — 오늘 [보낼 안내] 에서 눌러 주세요')
      setState((s) => (s ? { ...s, busy: false } : s))
      showToast(title)
    }
  }

  /** 맡았으면 true — 보냈다는 말인데 그 업체에 보낼 안내가 없으면 false(그 말의 다음 뜻으로) */
  const runSent = (raw: string, cmd: SentTick): boolean => {
    const q = raw.trim()
    const record = depsRef.current.records().find((r) => r.id === cmd.clientId)
    if (!record) return false
    // D-1023 소개 부탁은 창에서 보낸 것이라 보낼 안내에 없다 — 말로 '부탁했어' 도 같은 자리에 적는다
    const asked = cmd.kinds.includes('refer') && contractStageOf(record.status) !== 'pre' ? [referAskedNotice(record, todayLocalDate(), depsRef.current.sender?.() ?? '')] : cmd.kinds.includes('review') && contractStageOf(record.status) !== 'pre' ? [reviewAskedNotice(record, todayLocalDate(), depsRef.current.sender?.() ?? '')] : []
    // D-1026 다시 연락은 업무 일기까지 봐야 '보낼 안내' 에 뜬다 — 말로 '다시 연락했어' 는 바로 그 업체 것으로 적는다
    // (일기를 읽기 전이라 '며칠 전 · 연락 없음' 이라고 말하지 않는다 — 보낸 것으로 적을 때 읽는다)
    const againNow = () => againNoticeNow(record, todayLocalDate(), depsRef.current.sender?.() ?? '')
    const saidAgain = cmd.kinds.includes('again') ? againNow() : null
    const again = saidAgain ? [saidAgain] : []
    const others = noticesOf(record, todayLocalDate())
    // '○○ 안내 보냈어'(무슨 안내인지 안 말함) — 다른 안내가 없고 다시 연락할 때가 된 곳이면 그것
    if (!again.length && !cmd.kinds.length && !others.length) {
      const due = recontactOf(record, todayLocalDate()) ? againNow() : null
      if (due) again.push(due)
    }
    const choices = sentChoices(cmd, [...others, ...asked, ...again])
    if (!choices.length) {
      if (!cmd.sure) return false
      clearPending()
      setState({ q, result: sentNoneResult(cmd, record), busy: false })
      return true
    }
    clearPending()
    pendingSent.current = { cmd, clientId: record.id }
    if (choices.length === 1 && cmd.sure) {
      setState({ q, result: sentAskResult(cmd, record, choices[0]), busy: true })
      void writeSent(q, cmd, choices[0])
      return true
    }
    setState({ q, result: choices.length === 1 ? sentAskResult(cmd, record, choices[0]) : sentPickResult(cmd, record, choices), busy: false })
    return true
  }

  /* ---------------- D-798 서류 받음 ---------------- */
  const writeDoc = async (q: string, cmd: DocTick, record: ClientOpsRecord, targets: readonly DocTarget[]) => {
    const today = todayLocalDate()
    if (!targets.length) return
    setState((s) => (s ? { ...s, busy: true } : s))
    try {
      const { saveClient, withDocument } = await import('../../services/clientOpsService')
      const saved = await saveClient(applyDocTargets(record, targets, today, withDocument))
      depsRef.current.onSaved?.(saved)
      pendingDoc.current = null
      const undo = async () => {
        const back = await saveClient(revertDocTargets(latestOf(saved), targets, withDocument))
        depsRef.current.onSaved?.(back)
      }
      const result = docDoneResult(saved, targets, cmd.heard, today)
      setState({ q, result, busy: false, undo })
      rememberUndo(`서류 받음 — ${record.companyName} ${targets[0].label}${targets.length > 1 ? ` 외 ${targets.length - 1}가지` : ''}`, undo)
      speakResult(result.title)
    } catch (e) {
      const title = errorText(e, '받음으로 적지 못했어요 — 서류함에서 직접 눌러 주세요')
      setState((s) => (s ? { ...s, busy: false } : s))
      showToast(title)
    }
  }

  /** 맡았으면 true — 받았다는 말인데 어느 서류인지 못 찾으면 false(그 말의 다음 뜻으로) */
  const runDoc = (raw: string, cmd: DocTick): boolean => {
    const q = raw.trim()
    const record = depsRef.current.records().find((r) => r.id === cmd.clientId)
    if (!record) return false
    const m = docTargets(cmd, record, todayLocalDate())
    if (!m.targets.length) {
      if (!m.already.length && !cmd.sure) return false
      clearPending()
      setState({ q, result: m.already.length ? docAlreadyResult(cmd, record, m.already) : docNoneResult(cmd, record), busy: false })
      return true
    }
    clearPending()
    pendingDoc.current = { cmd, clientId: record.id, targets: m.targets }
    // 분명히 시킨 말이고 어느 서류인지 하나로 정해졌을 때(또는 '다 받았어')만 바로 — 아니면 한 번 누르게
    if (cmd.sure && !m.guessed && (m.targets.length === 1 || cmd.all)) {
      setState({ q, result: docAskResult(cmd, record, m.targets), busy: true })
      void writeDoc(q, cmd, record, m.targets)
      return true
    }
    setState({ q, result: docAskResult(cmd, record, m.targets), busy: false })
    return true
  }

  /* ---------------- D-891 서류 날짜 적기(발급일 · 유효기간) ---------------- */
  const writeDate = async (q: string, cmd: DocDate, record: ClientOpsRecord, target: { key: DocumentKey; label: string }) => {
    setState((s) => (s ? { ...s, busy: true } : s))
    try {
      const { saveClient, withDocument } = await import('../../services/clientOpsService')
      const prev = record.documents[target.key]
      const before = { issuedAt: prev?.issuedAt ?? '', validUntil: prev?.validUntil }
      const saved = await saveClient(applyDocDate(record, target.key, cmd, withDocument))
      depsRef.current.onSaved?.(saved)
      pendingDate.current = null
      const undo = async () => {
        const back = await saveClient(revertDocDate(latestOf(saved), target.key, before, withDocument))
        depsRef.current.onSaved?.(back)
      }
      const result = docDateDoneResult(saved, target, cmd, before)
      setState({ q, result, busy: false, undo })
      rememberUndo(`서류 날짜 — ${record.companyName} ${target.label} ${cmd.field === 'validUntil' ? '유효기간' : '발급일'}`, undo)
      speakResult(result.title)
    } catch (e) {
      const title = errorText(e, '서류 날짜를 적지 못했어요 — 서류함에서 직접 고쳐 주세요')
      setState((s) => (s ? { ...s, busy: false } : s))
      showToast(title)
    }
  }

  /** 늘 맡는다(할 일로 넘기지 않는다) — 칸을 못 찾으면 못 찾았다고 알려 준다 */
  const runDate = (raw: string, cmd: DocDate): boolean => {
    const q = raw.trim()
    const record = depsRef.current.records().find((r) => r.id === cmd.clientId)
    if (!record) return false
    const targets = docDateTargets(cmd, record)
    clearPending()
    if (!targets.length) {
      setState({ q, result: docDateNoneResult(cmd, record), busy: false })
      return true
    }
    pendingDate.current = { cmd, clientId: record.id }
    // 해까지 말했고 칸이 하나로 정해졌을 때만 바로 — 아니면 한 번 누르게
    if (cmd.sure && targets.length === 1) {
      setState({ q, result: docDateAskResult(cmd, record, targets), busy: true })
      void writeDate(q, cmd, record, targets[0])
      return true
    }
    setState({ q, result: docDateAskResult(cmd, record, targets), busy: false })
    return true
  }

  /** 결과 한 장의 단추 — 그 돈을 오늘 입금으로 · 그 안내를 보낸 것으로 · 그 서류를 받음으로 */
  const act = (id: string) => {
    const cur = state
    if (!cur || cur.busy) return
    if (id === APPLY_ACTION) {
      // D-904 [이렇게 바꾸기] — 누른 그때의 기록으로 다시 정해 저장한다(그 사이 다른 칸을 고쳤어도 그 판에 얹는다)
      const p = pendingApply.current
      const record = p ? depsRef.current.records().find((r) => r.id === p.clientId) : undefined
      if (p && record) void apply(cur.q, (m) => p.pick(m, record))
      return
    }
    if (id.startsWith('docdate:')) {
      const p = pendingDate.current
      const record = p ? depsRef.current.records().find((r) => r.id === p.clientId) : undefined
      const target = p && record ? docDateTargets(p.cmd, record).find((t) => `docdate:${t.key}` === id) : undefined
      if (p && record && target) void writeDate(cur.q, p.cmd, record, target)
      return
    }
    if (id.startsWith('sent:')) {
      const p = pendingSent.current
      const record = p ? depsRef.current.records().find((r) => r.id === p.clientId) : undefined
      const n = record ? noticesOf(record, todayLocalDate()).find((x) => sentActionId(x) === id) : undefined
      if (p && n) void writeSent(cur.q, p.cmd, n)
      return
    }
    if (id.startsWith('doc:')) {
      const p = pendingDoc.current
      const record = p ? depsRef.current.records().find((r) => r.id === p.clientId) : undefined
      if (p && record) void writeDoc(cur.q, p.cmd, record, id === DOC_ALL_ACTION ? p.targets : p.targets.filter((t) => t.id === id))
      return
    }
    const p = pending.current
    if (!p) return
    const record = depsRef.current.records().find((r) => r.id === p.clientId)
    if (!record) return
    if (id.startsWith(PART_ACTION)) void writePart(cur.q, p.cmd, record, id.slice(PART_ACTION.length))
    else void write(cur.q, p.cmd, record, id)
  }

  const undo = async () => {
    const cur = state
    if (!cur?.undo || cur.busy) return
    setState({ ...cur, busy: true })
    try {
      await cur.undo()
      forgetUndo(cur.undo)
      setState(null)
      showToast('되돌렸어요')
    } catch (e) {
      setState({ ...cur, busy: false })
      showToast(errorText(e, '되돌리지 못했어요 — 업체 화면에서 직접 고쳐 주세요'))
    }
  }

  return {
    state,
    runFee: run,
    runStage,
    runEdit,
    fundWaits,
    runSent,
    runDoc,
    runDate,
    act,
    undo: () => void undo(),
    close: () => {
      clearPending()
      setState(null)
    },
    fold: () => setState((s) => (s && !s.busy ? null : s)),
  }
}
