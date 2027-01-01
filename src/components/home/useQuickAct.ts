/**
 * D-769 말로 쓰기 — 메모 · 비용/매출 적기 · 방금 거 취소 · 설정 말. 오늘 대화창과 AI 비서가 같이 쓴다.
 * 묻지 않고 바로 하고(D-763 대표: "물어보지 말고 바로") 결과 한 장에 [되돌리기] 를 준다.
 * 되돌리는 법은 lastUndo 에도 남긴다 — "방금 거 취소해 줘" 가 그것을 부른다.
 */
import { talkWord } from '../../services/hirePlanShape'
import { quoted } from '../../lib/josa'
import { useContext, useRef, useState } from 'react'
import { AuthContext } from '../../auth/authContext'
import { useViewingPilot } from '../../auth/osAccess'
import { todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { runNavAct } from '../../lib/navAct'
import { speakResult } from '../../lib/speakPref'
import { minutesNow } from '../../services/apptDue'
import type { CommandPlan } from '../../services/command/router'
import { forgetUndo, rememberUndo, runLastUndo, undoOther } from '../../services/command/lastUndo'
import { NAV_DONE } from '../../services/command/navCommand'
import type { CommandResult } from '../../services/command/types'
import { won } from '../../services/command/types'
import { useToast } from '../ui/toastContext'
import { useSettingAct } from './useSettingAct'
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'

export type QuickPlan = Extract<CommandPlan, { kind: 'memo' | 'money-write' | 'money-fix' | 'undo' | 'setting' | 'refuse' | 'nav' | 'account' | 'goal' | 'paste-note' | 'name-fix' | 'post-mark' | 'sub-end' }>
export const isQuickPlan = (p: CommandPlan | null): p is QuickPlan => !!p && (p.kind === 'memo' || p.kind === 'money-write' || p.kind === 'money-fix' || p.kind === 'undo' || p.kind === 'setting' || p.kind === 'refuse' || p.kind === 'nav' || p.kind === 'account' || p.kind === 'goal' || p.kind === 'paste-note' || p.kind === 'name-fix' || p.kind === 'post-mark' || p.kind === 'sub-end')

export interface QuickActState {
  q: string
  result: CommandResult | null
  busy: boolean
  /** 되돌릴 수 있으면 */
  undo?: () => Promise<void>
}

const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`
const addDaysIso = (iso: string, n: number): string => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function useQuickAct(deps: {
  clientName: (id: string) => string
  onRecorded?: () => void
  /** D-819 등록된 업체가 있는가(인사 한 줄의 보기 말이 달라진다) */
  hasClients?: () => boolean
  /** D-909 맡기기 — 업체 기록(어디까지 왔는지 그 화면의 값 그대로 계산) */
  records?: () => readonly ClientOpsRecord[]
  /** D-916 '혹시 ○○ 말씀이세요?' 를 누르면 고친 말을 그 대화창에 다시 넣는다 */
  rerun?: (text: string) => void
}) {
  const auth = useContext(AuthContext)
  const { showToast } = useToast()
  const settingAct = useSettingAct()
  const [state, setState] = useState<QuickActState | null>(null)
  const depsRef = useRef(deps)
  depsRef.current = deps
  /** 대표가 팀장 화면을 보는 중 — 약속 결과는 담당자 화면에서만 닫는다 */
  const viewingRef = useRef(false)
  viewingRef.current = useViewingPilot() !== null
  const ws = auth?.currentWorkspaceId ?? null
  const uid = auth?.session?.user.id ?? null

  const done = (q: string, result: CommandResult, undo?: () => Promise<void>, undoLabel = '') => {
    setState({ q, result, busy: false, ...(undo ? { undo } : {}) })
    if (undo) rememberUndo(undoLabel || result.title, undo)
    speakResult(result.title)
  }
  const fail = (q: string, e: unknown, fallback: string) => {
    const title = errorText(e, fallback)
    setState({ q, result: { kind: 'write', ok: false, title, heard: [], rows: [], links: [], aiText: '' }, busy: false })
    showToast(title)
  }

  /** D-778 한 번 누르면 적을 것('주유비 6만 원 썼어') */
  const pending = useRef<Extract<QuickPlan, { kind: 'money-write' }>['cmd'] | null>(null)
  /** D-819 한 번 누르면 할 것(로그아웃) */
  const pendingAct = useRef<((id?: string) => Promise<void>) | null>(null)

  /** confirmed — D-904 한 번 누르는 판에서 누른 뒤(이어받은 메모) */
  const run = async (raw: string, plan: QuickPlan, confirmed = false): Promise<void> => {
    const q = raw.trim()
    const today = todayLocalDate()
    // D-905 아직 안 적은 판(쓴 돈으로 적기 · 들어온 돈으로 적기)을 고쳐 말한 것이면 그 판을 고친다 — 지우기 전에 잡아 둔다
    const wasPending = plan.kind === 'money-fix' ? pending.current : null
    pending.current = null
    pendingAct.current = null
    if (plan.kind === 'account') {
      // D-819 계정 말 — 요금제 · 이용 기간은 설정 칸이 쓰는 함수 그대로 · 로그아웃은 한 번 누르게 · 인사는 AI 를 부르지 않는다
      const a = await import('../../services/command/accountCommand')
      if (plan.ask.kind === 'closed') {
        const result = a.closedResult(plan.ask.label ?? '')
        setState({ q, result, busy: false })
        speakResult(result.title)
        return
      }
      if (plan.ask.kind === 'hello' || plan.ask.kind === 'thanks' || plan.ask.kind === 'who') {
        setState({ q, result: a.helloResult(plan.ask.kind, depsRef.current.hasClients?.() ?? true), busy: false })
        return
      }
      if (plan.ask.kind === 'signout') {
        pendingAct.current = async () => {
          await auth?.signOut()
        }
        setState({ q, result: a.signoutResult(), busy: false })
        return
      }
      setState({ q, result: null, busy: true })
      try {
        const [{ loadBillingState }, { loadAiAccess }] = await Promise.all([import('../../services/billing'), import('../../services/aiAccess')])
        const [billing, access] = await Promise.all([loadBillingState().catch(() => null), loadAiAccess(uid).catch(() => null)])
        const result = a.planResult(billing, access)
        setState({ q, result, busy: false })
        speakResult(result.title)
      } catch (e) {
        fail(q, e, '지금은 읽지 못했어요 — 설정에서 볼 수 있어요')
      }
      return
    }
    if (plan.kind === 'nav') {
      // D-802 화면 손짓 — 판 없이 바로(뒤로 가면 이 화면이 없어진다) · 저장하는 것이 없어 되돌리기도 없다
      setState(null)
      runNavAct(plan.cmd.act)
      showToast(NAV_DONE[plan.cmd.act])
      return
    }
    if (plan.kind === 'refuse') {
      // D-777 지우기는 말로 하지 않는다 — 어디서 지우는지만
      const { refuseResult } = await import('../../services/command/writeCommand')
      const result = refuseResult(plan.cmd, plan.cmd.clientId ? depsRef.current.clientName(plan.cmd.clientId) : '')
      setState({ q, result, busy: false })
      speakResult(result.title)
      return
    }
    if (plan.kind === 'money-fix') {
      await fixMoney(q, plan.cmd, wasPending, today)
      return
    }
    if (plan.kind === 'money-write' && plan.cmd.ask) {
      // D-778 적으라는 말이 아니면 바로 적지 않는다 — 알아들은 것을 보여 주고 한 번 누르게
      const c = plan.cmd
      const { COST_CATEGORY_LABEL, INCOME_CATEGORY_LABEL } = await import('../../services/finance/financeCore')
      const cat = c.kind === 'expense' ? (COST_CATEGORY_LABEL[c.category as keyof typeof COST_CATEGORY_LABEL] ?? '기타') : (INCOME_CATEGORY_LABEL[c.category as keyof typeof INCOME_CATEGORY_LABEL] ?? '기타')
      pending.current = c
      setState({
        q,
        busy: false,
        result: {
          kind: 'money-write',
          ok: true,
          title: `${c.name} ${won(c.amount)} — ${c.kind === 'expense' ? '쓴 돈' : '들어온 돈'}으로 적을까요?`,
          heard: [c.kind === 'expense' ? '쓴 돈' : '들어온 돈'],
          rows: [
            { label: '이름', value: c.name },
            { label: '금액', value: won(c.amount), strong: true },
            { label: '날짜 · 분류', value: `${c.date === today ? '오늘' : md(c.date)} · ${cat}` },
            // D-904 가리키는 말로 이어받은 돈('그 업체 강의료 50만 원 매출로 적어 줘') — 어느 업체 것으로 적히는지 누르기 전에 보인다
            ...(c.clientId ? [{ label: '업체', value: depsRef.current.clientName(c.clientId) }] : []),
          ],
          actions: [{ id: 'write', label: c.kind === 'expense' ? '쓴 돈으로 적기' : '들어온 돈으로 적기', primary: true }],
          links: [{ label: '매출 · 비용 열기', path: '/money' }],
          aiText: '',
        },
      })
      return
    }
    if (plan.kind === 'undo') {
      // D-849 '방금 넣은 할 일 지워 줘' 라고 했는데 방금 한 일이 다른 종류(비용 적기 · 메모)면 그것을 되돌리지 않는다 — 무엇인지 알려 주고 묻는다
      const other = undoOther(plan.noun)
      if (other) {
        done(q, { kind: 'undo', ok: false, title: `방금 한 일은 '${other}' 예요 — 되돌리려면 "방금 거 취소해 줘" 라고 말해 주세요`, heard: ['방금 한 일 되돌리기'], rows: [], links: [], aiText: '' })
        return
      }
      setState({ q, result: null, busy: true })
      try {
        const label = await runLastUndo()
        depsRef.current.onRecorded?.()
        done(q, label ? { kind: 'undo', ok: true, title: `되돌렸어요 — ${label}`, heard: ['방금 한 일 되돌리기'], rows: [], links: [], aiText: '' } : { kind: 'undo', ok: false, title: '되돌릴 것이 없어요 — 말로 한 일은 5분 안에만 되돌릴 수 있어요', heard: ['방금 한 일 되돌리기'], rows: [], links: [], aiText: '' })
      } catch (e) {
        fail(q, e, '되돌리지 못했어요 — 그 화면에서 직접 고쳐 주세요')
      }
      return
    }
    if (plan.kind === 'setting') {
      // D-815 실행은 useSettingAct 한 곳(다른 대화창의 알림 한 줄과 같은 함수)
      const r = settingAct(plan.cmd)
      done(q, r.result, r.undo, r.undoLabel)
      return
    }
    if (plan.kind === 'memo' && plan.cmd.ask && plan.cmd.clientId && !confirmed) {
      // D-904 가리키는 말('그 업체 메모해 줘 …')로 이어받은 메모 — 어느 업체 업무 일기에 적히는지 보여 주고 한 번 누르게
      const name = depsRef.current.clientName(plan.cmd.clientId)
      pending.current = null
      pendingAct.current = () => run(q, plan, true)
      setState({
        q,
        busy: false,
        result: {
          kind: 'memo',
          ok: true,
          title: `${name} 업무 일기에 이 메모를 남길까요?`,
          heard: ['메모 남기기'],
          rows: [{ label: '업체', value: name }, { label: '메모', value: plan.cmd.content, strong: true }],
          notes: ['맞으면 아래 단추를 누르세요 — 누르기 전에는 적히지 않아요'],
          actions: [{ id: 'write', label: '메모 남기기', primary: true }],
          links: [],
          aiText: '',
        },
      })
      return
    }
    if (plan.kind === 'goal') {
      await setGoal(q, plan, today, confirmed)
      return
    }
    if (plan.kind === 'paste-note') {
      await pasteNote(q, plan, today, confirmed)
      return
    }
    // D-959 남긴 일 끝내기 — 글 보관함 [올렸어요] · 정기 결제 해지(늘 한 번 누르게 · [되돌리기])
    if (plan.kind === 'post-mark') {
      await markPosted(q, plan, today, confirmed)
      return
    }
    if (plan.kind === 'sub-end') {
      await endSub(q, plan, today, confirmed)
      return
    }
    // D-916 업체 이름이 조금 틀리게 들어온 말 — 고친 말을 보여 주고 한 번 누르면 그 말로 다시(말없이 바꿔 쓰지 않는다)
    if (plan.kind === 'name-fix') {
      const f = plan.cmd
      pendingAct.current = async () => {
        setState(null)
        depsRef.current.rerun?.(f.fixed)
      }
      setState({
        q,
        result: {
          kind: 'name-fix',
          ok: true,
          title: `혹시 '${f.name}' 말씀이세요?`,
          heard: ['업체 이름 확인'],
          rows: [
            { label: '들은 말', value: f.heard },
            { label: '이렇게 할게요', value: f.fixed, strong: true },
          ],
          notes: ['받아 적기에서 업체 이름이 조금 다르게 들어온 것 같아요 — 맞으면 아래 단추(또는 "응")'],
          actions: [{ id: 'write', label: `'${f.name}' 로 하기`, primary: true }],
          links: [],
          aiText: '',
        },
        busy: false,
      })
      return
    }
    setState({ q, result: null, busy: true })
    if (plan.kind === 'memo') {
      try {
        const { createJournalEntry, deleteJournalEntry } = await import('../../services/journalService')
        const entry = await createJournalEntry(ws, uid, { entryType: 'note', entryDate: today, content: plan.cmd.content, clientId: plan.cmd.clientId })
        depsRef.current.onRecorded?.()
        const name = plan.cmd.clientId ? depsRef.current.clientName(plan.cmd.clientId) : ''
        const undo = async () => {
          await deleteJournalEntry(entry)
          depsRef.current.onRecorded?.()
        }
        done(
          q,
          {
            kind: 'memo',
            ok: true,
            title: name ? `${name} 업무 일기에 메모를 남겼어요` : '업무 일기에 메모를 남겼어요',
            heard: ['메모 남기기'],
            rows: [...(name ? [{ label: '업체', value: name }] : []), { label: '메모', value: plan.cmd.content, strong: true }],
            links: [plan.cmd.clientId ? { label: '업체 업무 일기 열기', path: `/ops/clients/${encodeURIComponent(plan.cmd.clientId)}?tab=journal` } : { label: '오늘 열기', path: '/' }],
            aiText: '',
          },
          undo,
          `메모 — ${plan.cmd.content.slice(0, 24)}`,
        )
      } catch (e) {
        fail(q, e, '메모를 남기지 못했어요 — 잠시 뒤 다시 말해 주세요')
      }
      return
    }
    await writeMoney(q, plan.cmd, today)
  }

  /**
   * D-910 붙여 넣은 글 → 그 업체 기록 — 원문은 업무 일기 메모 · 말한 숫자 · 사정 · 다음 약속은 대화창 '들은 말' 과 같은 talkFound/applyTalk.
   * 늘 한 번 누르게(붙여 넣은 글은 시킨 말이 아니다) · 누른 뒤 [되돌리기](메모 지움 · 바뀐 칸은 그 전 값으로).
   */
  const pasteNote = async (q: string, plan: Extract<QuickPlan, { kind: 'paste-note' }>, today: string, confirmed: boolean, memoOnly = false) => {
    const cmd = plan.cmd
    const record = depsRef.current.records?.().find((r) => r.id === cmd.clientId)
    if (!record) {
      setState({ q, result: { kind: 'paste-note', ok: false, title: '그 업체 기록을 읽지 못했어요 — 고객 관리에서 열어 주세요', heard: [cmd.heard ?? '붙여 넣은 글 → 업체 기록'], rows: [], links: [{ label: '고객 관리 열기', path: '/ops/clients' }], aiText: '' }, busy: false })
      return
    }
    setState({ q, result: null, busy: true })
    try {
      const [{ talkFound, applyTalk, hasTalk }, { TALK_NUMBER_LABEL }] = await Promise.all([import('../../services/homeAsk/talkApply'), import('../../services/homeAsk/homeTalk')])
      const name = record.companyName
      // D-1007 '방문했는데 …' 가 적어 둔 약속 이야기면 그 약속도 같이 닫는다 — 약속 결과 창과 같은 저장 길(한 번에 · 되돌리기도 한 번에)
      //   (팀장 화면을 보는 동안에는 약속을 건드리지 않는다 — 약속 결과 창과 같게)
      const appt = cmd.met && !memoOnly && !viewingRef.current ? (await import('../../services/command/apptCommand')).apptInMemo(cmd.memo, record, today, minutesNow(new Date())) : null
      const ar = appt ? await import('../../services/apptResult') : null
      const heardAll = ar ? ar.apptHeard(cmd.memo, record, today) : talkFound(cmd.memo, record, today)
      // '기록만' 은 적어 둔 약속을 그대로 둔다 — 들은 다음 약속으로 덮지 않는다
      const found = memoOnly ? { ...heardAll, next: null } : heardAll
      const stage = ar ? ar.apptStageOf(record, record.nextAction) : null
      // D-1014 만날 날을 잡았으면 보드도 '1차 미팅 예정' 으로 — 약속 결과 창과 같은 규칙(팀장 화면 보기에서는 건드리지 않는다)
      const toM1 = !!found.next && !viewingRef.current && (await import('../../services/apptKind')).suggestsFirstMeeting(record, found.next.text, found.next.date)
      const lines = cmd.memo.split('\n').filter((l) => l.trim())
      // D-1063 '계약하기로 했어' — 아직 계약 전인 업체면 계약 완료 창으로 바로(들은 금액을 들고 간다 · 저절로 계약으로 바꾸지 않는다)
      const { contractClosePath, contractSaid, contractSaidText } = await import('../../services/contractSaid')
      const { contractReachable } = await import('../../services/salesPipeline')
      const deal = !viewingRef.current && contractReachable(record) ? contractSaid(cmd.memo) : null
      const rows = [
        { label: '업체', value: name },
        ...(ar && appt ? [{ label: '지난 약속', value: `${ar.apptMd(appt.doneOn)} ${ar.apptName(record.nextAction)} — 했어요`, strong: true }] : []),
        ...(stage?.sure && stage.canMove ? [{ label: '영업 단계', value: stage.label, strong: true }] : []),
        ...(toM1 ? [{ label: '영업 단계', value: '1차 미팅 예정', strong: true }] : []),
        { label: stage?.sure ? '미팅 기록' : '메모(업무 일기)', value: `${lines[0].slice(0, 60)}${lines.length > 1 ? ` 외 ${lines.length - 1}줄` : ''}` },
        ...found.numbers.map((n) => ({ label: TALK_NUMBER_LABEL[n.key] ?? n.label, value: `${n.was ? `${n.was} → ` : ''}${n.display}${n.asOf ? ` (${n.asOf}년)` : ''}`, strong: true })),
        ...found.answers.map((a) => ({ label: a.label, value: talkWord(a), strong: true })),
        ...(found.next ? [{ label: '다음 약속', value: `${md(found.next.date)} ${found.next.text}`, strong: true }] : []),
        ...(deal ? [{ label: '계약', value: ['하기로 하심', contractSaidText(deal)].filter(Boolean).join(' · '), strong: true }] : []),
      ]
      const dealLinks = deal ? [{ label: '계약 완료 창 열기', path: contractClosePath(record.id, deal) }] : []
      const heard = [cmd.heard ?? '붙여 넣은 글 → 업체 기록']
      const links = [...dealLinks, { label: '업체 업무 일기 열기', path: `/ops/clients/${encodeURIComponent(record.id)}?tab=journal` }]
      if (!confirmed) {
        pendingAct.current = (id) => (id === 'memo' ? pasteNote(q, plan, today, true, true) : run(q, plan, true))
        return setState({
          q,
          result: {
            kind: 'paste-note',
            ok: true,
            title: `${name} 기록에 남길까요?`,
            heard,
            rows,
            notes: [stage?.sure ? '원문은 미팅 기록으로 · 숫자 · 사정 · 다음 약속은 업체 기록 칸에 들어가요' : hasTalk(found) ? '원문은 업무 일기 메모로 · 숫자 · 사정 · 다음 약속은 업체 기록 칸에 들어가요' : '원문을 업무 일기 메모로 남겨요', '맞으면 아래 단추를 누르세요 — 누르기 전에는 아무것도 바뀌지 않아요'],
            actions: [{ id: 'write', label: '기록에 남기기', primary: true }, ...(appt ? [{ id: 'memo', label: '기록만 (약속은 그대로)' }] : [])],
            links: [],
            aiText: '',
          },
          busy: false,
        })
      }
      if (ar && appt) {
        const res = await ar.saveApptResult({
          workspaceId: ws,
          userId: uid,
          clientId: record.id,
          seen: ar.apptOf(record),
          input: { outcome: 'done', memo: cmd.memo, doneOn: appt.doneOn, next: found.next, heard: true, replace: true, move: stage?.sure ?? false, toM1 },
          today,
          at: new Date().toISOString(),
        })
        if (res.kind !== 'saved') return setState({ q, result: { kind: 'paste-note', ok: false, title: `${name} 약속이 그사이 바뀌었어요 — 다시 말해 주세요`, heard, rows: [], links, aiText: '' }, busy: false })
        depsRef.current.onRecorded?.()
        return done(
          q,
          { kind: 'paste-note', ok: true, title: `${name} 기록에 남겼어요 — 지난 약속도 했다고 적었어요`, heard, rows, links, aiText: '' },
          async () => {
            const back = await res.undo()
            depsRef.current.onRecorded?.()
            if (back.journalLeft) showToast('약속은 되돌렸어요 — 업무 일기의 \'했어요\' 줄은 남아 있어요. 필요 없으면 업무 일기에서 지워 주세요')
          },
          `업체 기록 — ${name}`,
        )
      }
      const [{ createJournalEntry, deleteJournalEntry }, { saveClient }] = await Promise.all([import('../../services/journalService'), import('../../services/clientOpsService')])
      let saved: ClientOpsRecord | null = null
      let changed: string[] = []
      if (hasTalk(found)) {
        const at = new Date().toISOString()
        const heardIn = applyTalk(record, found, at)
        const after = toM1 ? (await import('../../services/salesPipeline')).withSalesStage(heardIn, 'm1sched', at) : heardIn
        const a = after as unknown as Record<string, unknown>
        const b = record as unknown as Record<string, unknown>
        changed = Object.keys(a).filter((k) => k !== 'updatedAt' && a[k] !== b[k])
        saved = await saveClient(after)
      }
      // D-1025 업체 칸을 먼저 · 메모를 나중에 — 메모만 남고 '남기지 못했어요' 라고 해서 다시 하면 같은 메모가 두 번 남았다
      let entry: JournalEntry
      try {
        entry = await createJournalEntry(ws, uid, { entryType: 'note', entryDate: today, content: cmd.memo, clientId: record.id })
      } catch (e) {
        if (!saved) throw e
        depsRef.current.onRecorded?.()
        fail(q, null, `${name} 업체 칸에는 적었는데 업무 일기에는 못 남겼어요 — 잠시 뒤 다시 해 주세요`)
        return
      }
      depsRef.current.onRecorded?.()
      done(
        q,
        { kind: 'paste-note', ok: true, title: `${name} 기록에 남겼어요`, heard, rows, links, aiText: '' },
        async () => {
          await deleteJournalEntry(entry)
          if (saved && changed.length) {
            const cur = depsRef.current.records?.().find((r) => r.id === record.id)
            const base = cur && (cur.updatedAt ?? '') >= (saved.updatedAt ?? '') ? cur : saved
            const back = { ...base } as unknown as Record<string, unknown>
            const was = record as unknown as Record<string, unknown>
            for (const k of changed) back[k] = was[k]
            await saveClient(back as unknown as ClientOpsRecord)
          }
          depsRef.current.onRecorded?.()
        },
        `업체 기록 — ${name}`,
      )
    } catch (e) {
      fail(q, e, '기록에 남기지 못했어요 — 잠시 뒤 다시 해 주세요')
    }
  }

  /**
   * D-909 맡기기 — '○○ 서류 다 받을 때까지 챙겨 줘'. 맡긴 일 한 줄(업무 일기 할 일 · service_key 'goal:…')을 넣고 지금 어디까지 왔는지 한 장.
   * 이미 다 됐거나 · 챙길 것이 적혀 있지 않거나 · 이미 맡겨 둔 것이면 넣지 않는다. 가리켜 이어받은 말은 한 번 누르게(D-903).
   */
  const setGoal = async (q: string, plan: Extract<QuickPlan, { kind: 'goal' }>, today: string, confirmed: boolean) => {
    const cmd = plan.cmd
    const record = depsRef.current.records?.().find((r) => r.id === cmd.clientId)
    if (!record) {
      setState({ q, result: { kind: 'goal', ok: false, title: '그 업체 기록을 읽지 못했어요 — 고객 관리에서 열어 주세요', heard: [cmd.heard], rows: [], links: [{ label: '고객 관리 열기', path: '/ops/clients' }], aiText: '' }, busy: false })
      return
    }
    setState({ q, result: null, busy: true })
    try {
      const [{ goalState, goalLabel, goalKey, goalDoneText, goalTab, GOAL_CONTENT_HEAD }, { listJournal, createJournalEntry, deleteJournalEntry }, { readNotifyPref, notifyPermission }] = await Promise.all([
        import('../../services/goalProgress'),
        import('../../services/journalService'),
        import('../../lib/notifyPref'),
      ])
      const name = record.companyName
      const label = goalLabel(cmd)
      const st = goalState(cmd, record, today)
      const rows = [{ label: '업체', value: name }, { label: '지금', value: st.line, strong: true }, ...(st.left.length ? [{ label: '남은 것', value: st.left.slice(0, 4).join(' · ') }] : [])]
      const links = [{ label: '업체 화면에서 보기', path: `/ops/clients/${encodeURIComponent(record.id)}?tab=${goalTab(cmd)}` }]
      const base = { kind: 'goal', heard: [cmd.heard], links, aiText: '' }
      if (st.done) return setState({ q, result: { ...base, ok: true, title: `${name} — 이미 ${goalDoneText(cmd)} · 맡길 것이 없어요`, rows }, busy: false })
      if (st.empty) return setState({ q, result: { ...base, ok: false, title: `${name} — ${st.line}`, rows: [], notes: ['그 칸을 먼저 적으면 맡길 수 있어요'] }, busy: false })
      // D-1022 못 읽었으면 '맡긴 적 없음' 이 아니다 — 같은 일을 두 줄로 만들지 않게 멈춘다
      const entries = await listJournal(ws)
      const dup = entries.find((e) => e.entryType === 'follow_up' && !e.completed && e.clientId === record.id && e.serviceKey === goalKey(cmd))
      if (dup) return setState({ q, result: { ...base, ok: true, title: `${name} ${label} — 이미 맡겨 두셨어요`, rows, notes: ["어디까지 왔는지는 '맡긴 일 어떻게 돼 가' 로 물어보세요"] }, busy: false })
      if (cmd.ask && !confirmed) {
        pendingAct.current = () => run(q, plan, true)
        return setState({ q, result: { ...base, ok: true, title: `${name} ${label} — 맡길까요?`, rows, notes: ['맞으면 아래 단추를 누르세요 — 누르기 전에는 아무것도 넣지 않아요'], actions: [{ id: 'write', label: '맡기기', primary: true }] }, busy: false })
      }
      const due = cmd.due || addDaysIso(today, 14)
      const entry = await createJournalEntry(ws, uid, { entryType: 'follow_up', entryDate: today, content: `${GOAL_CONTENT_HEAD}${name} ${label}`, clientId: record.id, serviceKey: goalKey(cmd), dueDate: due })
      depsRef.current.onRecorded?.()
      const pref = readNotifyPref()
      const alertOn = pref.on && notifyPermission() === 'granted'
      done(
        q,
        {
          ...base,
          ok: true,
          title: `맡았어요 — ${name} ${label}`,
          rows: [...rows, { label: '기한', value: `${md(due)}${cmd.due ? '' : ' (2주 뒤 — 할 일에서 바꿔요)'}` }],
          notes: [alertOn ? '다 되면 이 기기에 먼저 알려 드려요' : "다 되면 '맡긴 일 어떻게 돼 가' 한 장 맨 위에 보여요 — 설정에서 '먼저 알려 주기' 를 켜면 이 기기에 알림도 와요", '맡긴 일은 할 일에도 한 줄로 보여요'],
          links: [...links, { label: '일정에서 보기', path: '/ops/calendar' }],
        },
        async () => {
          await deleteJournalEntry(entry)
          depsRef.current.onRecorded?.()
        },
        `맡긴 일 — ${name} ${label}`,
      )
    } catch (e) {
      fail(q, e, '맡기지 못했어요 — 잠시 뒤 다시 말해 주세요')
    }
  }

  /**
   * D-905 방금 적은 돈 고치기 — '아니 3만 원 · 그거 어제 쓴 거야 · 그거 식비로 바꿔 줘'(이어 묻기가 '방금 적은 돈 …으로 고쳐 줘' 로 넘긴다).
   * 아직 안 적은 판이 떠 있으면 그 판을 고쳐 다시 띄운다(아무것도 적지 않는다).
   * 적은 뒤면 하루 안에 적은 가장 최근 돈 한 줄(가리켜 이어받은 것은 10분 안)을 같은 id 로 고쳐 저장하고 [되돌리기] — 이어받은 말은 '전 → 후' 를 보여 주고 한 번 누르게.
   * 매출 · 비용 화면의 저장 함수 그대로(saveExpense · saveIncome — 새 저장 길을 만들지 않는다).
   */
  const fixMoney = async (q: string, f: Extract<QuickPlan, { kind: 'money-fix' }>['cmd'], was: Extract<QuickPlan, { kind: 'money-write' }>['cmd'] | null, today: string) => {
    const { moneyFixCategory } = await import('../../services/command/writeCommand')
    const { COST_CATEGORY_LABEL, INCOME_CATEGORY_LABEL } = await import('../../services/finance/financeCore')
    const catLabel = (kind: 'expense' | 'income', c: string) => (kind === 'expense' ? COST_CATEGORY_LABEL[c as keyof typeof COST_CATEGORY_LABEL] : INCOME_CATEGORY_LABEL[c as keyof typeof INCOME_CATEGORY_LABEL]) ?? '기타'
    const what = (kind: 'expense' | 'income') => (kind === 'expense' ? '쓴 돈' : '들어온 돈')
    const fail0 = (title: string, notes: string[] = []) => setState({ q, busy: false, result: { kind: 'money-fix', ok: false, title, heard: [f.heard], rows: [], ...(notes.length ? { notes } : {}), links: [{ label: '매출 · 비용 열기', path: '/money' }], aiText: '' } })
    if (was && (!f.noun || f.noun === was.kind)) {
      // 아직 안 적은 판 — 그 판을 고쳐 다시 띄운다
      const category = f.catWord ? moneyFixCategory(f.catWord, was.kind) : null
      if (f.catWord && !f.name && !category) return fail0(`'${f.catWord}' 는 ${what(was.kind)}의 분류에 없어요 — 매출 · 비용 화면에서 골라 주세요`)
      const c = { ...was, amount: f.amount ?? was.amount, date: f.date ?? was.date, name: f.name ?? was.name, category: category ?? was.category, ask: true }
      pending.current = c
      setState({
        q,
        busy: false,
        result: {
          kind: 'money-write',
          ok: true,
          title: `${c.name} ${won(c.amount)} — ${what(c.kind)}으로 적을까요?`,
          heard: ['고쳐 말한 것으로 다시'],
          rows: [
            { label: '이름', value: c.name },
            { label: '금액', value: won(c.amount), strong: true },
            { label: '날짜 · 분류', value: `${c.date === today ? '오늘' : md(c.date)} · ${catLabel(c.kind, c.category)}` },
            ...(c.clientId ? [{ label: '업체', value: depsRef.current.clientName(c.clientId) }] : []),
          ],
          actions: [{ id: 'write', label: c.kind === 'expense' ? '쓴 돈으로 적기' : '들어온 돈으로 적기', primary: true }],
          links: [{ label: '매출 · 비용 열기', path: '/money' }],
          aiText: '',
        },
      })
      return
    }
    setState({ q, result: null, busy: true })
    try {
      const store = await import('../../services/finance/financeStore')
      const [expenses, incomes] = await Promise.all([f.noun === 'income' ? Promise.resolve([]) : store.listExpenses(ws), f.noun === 'expense' ? Promise.resolve([]) : store.listIncomes(ws)])
      const now = Date.now()
      // 가리켜 이어받은 것은 방금(10분 안) 적은 것만 · 분명히 '방금 적은 돈' 이라고 한 말은 하루 안
      const within = f.ask ? 10 * 60_000 : 86_400_000
      const rows = [...expenses.map((e) => ({ kind: 'expense' as const, e })), ...incomes.map((e) => ({ kind: 'income' as const, e }))]
        .filter((r) => {
          // 앞날로 적힌 만든 때(다른 기기 시계)는 '방금' 이 아니다
          const age = now - Date.parse(r.e.createdAt)
          return age >= -60_000 && age <= within
        })
        .sort((a, b) => b.e.createdAt.localeCompare(a.e.createdAt))
      const hit = rows[0]
      if (!hit) return fail0(`고칠 돈을 찾지 못했어요 — ${f.ask ? '10분' : '하루'} 안에 적은 ${f.noun === 'income' ? '들어온 돈' : f.noun === 'expense' ? '쓴 돈' : '쓴 돈 · 들어온 돈'}이 없어요`, ['매출 · 비용 화면에서 그 줄을 눌러 고칠 수 있어요'])
      const before = hit.e
      if (f.amount !== undefined && hit.kind === 'expense' && (before as { currency?: string }).currency && (before as { currency?: string }).currency !== 'KRW') return fail0('달러로 적은 비용은 매출 · 비용 화면에서 고쳐 주세요')
      const category = f.catWord ? moneyFixCategory(f.catWord, hit.kind) : null
      if (f.catWord && !f.name && !category) return fail0(`'${f.catWord}' 는 ${what(hit.kind)}의 분류에 없어요 — 매출 · 비용 화면에서 골라 주세요`)
      const after = { ...before, amount: f.amount ?? before.amount, date: f.date ?? before.date, name: f.name ?? before.name, category: category ?? before.category } as typeof before
      const diff: { label: string; value: string; strong?: boolean }[] = []
      if (after.name !== before.name) diff.push({ label: '이름', value: `${before.name} → ${after.name}` })
      if (after.amount !== before.amount) diff.push({ label: '금액', value: `${won(before.amount)} → ${won(after.amount)}`, strong: true })
      if (after.date !== before.date) diff.push({ label: '날짜', value: `${before.date === today ? '오늘' : md(before.date)} → ${after.date === today ? '오늘' : md(after.date)}` })
      if (after.category !== before.category) diff.push({ label: '분류', value: `${catLabel(hit.kind, before.category)} → ${catLabel(hit.kind, after.category)}` })
      const head = [{ label: '고칠 줄', value: `${before.name} ${won(before.amount)} · ${before.date === today ? '오늘' : md(before.date)}` }]
      if (!diff.length) {
        setState({ q, busy: false, result: { kind: 'money-fix', ok: true, title: `${before.name} — 이미 그렇게 적혀 있어요`, heard: [f.heard], rows: head, links: [{ label: '매출 · 비용 열기', path: '/money' }], aiText: '' } })
        return
      }
      const save = (row: typeof before) => (hit.kind === 'expense' ? store.saveExpense(ws, row as typeof expenses[number]) : store.saveIncome(ws, row as typeof incomes[number]))
      const apply = async () => {
        setState((s) => (s ? { ...s, busy: true } : s))
        try {
          await save(after)
          depsRef.current.onRecorded?.()
          const undo = async () => {
            await save(before)
            depsRef.current.onRecorded?.()
          }
          done(
            q,
            { kind: 'money-fix', ok: true, title: `${what(hit.kind)}을 고쳤어요 — ${after.name} ${won(after.amount)}`, heard: [f.heard], rows: diff, notes: ['매출 · 비용 화면의 그 줄이 바뀌었어요'], links: [{ label: '매출 · 비용 열기', path: '/money' }], aiText: '' },
            undo,
            `${hit.kind === 'expense' ? '비용' : '매출'} 고치기 — ${after.name}`,
          )
        } catch (e) {
          fail(q, e, '고치지 못했어요 — 매출 · 비용 화면에서 고쳐 주세요')
        }
      }
      if (f.ask) {
        // 가리켜 이어받은 것 — 무엇이 어떻게 바뀌는지 보여 주고 한 번 누르게(누르기 전에는 바뀌지 않는다)
        pendingAct.current = apply
        setState({
          q,
          busy: false,
          result: { kind: 'money-fix', ok: true, title: `${before.name} — 이렇게 고칠까요?`, heard: [f.heard], rows: [...head, ...diff], notes: ['맞으면 아래 단추를 누르세요 — 누르기 전에는 바뀌지 않아요'], actions: [{ id: 'write', label: '이렇게 고치기', primary: true }], links: [], aiText: '' },
        })
        return
      }
      await apply()
    } catch (e) {
      fail(q, e, '방금 적은 돈을 읽지 못했어요 — 매출 · 비용 화면에서 고쳐 주세요')
    }
  }

  /** 비용 · 매출 적기 */
  const writeMoney = async (q: string, c: Extract<QuickPlan, { kind: 'money-write' }>['cmd'], today: string) => {
    try {
      const f = await import('../../services/finance/financeStore')
      const { COST_CATEGORY_LABEL, INCOME_CATEGORY_LABEL, PAY_METHOD_LABEL } = await import('../../services/finance/financeCore')
      const name = c.clientId ? depsRef.current.clientName(c.clientId) : ''
      let undo: () => Promise<void>
      let cat = ''
      if (c.kind === 'expense') {
        const saved = await f.saveExpense(ws, { date: c.date, name: c.name, category: c.category as keyof typeof COST_CATEGORY_LABEL, amount: c.amount, currency: 'KRW', payMethod: c.payMethod ?? '', memo: '말로 적음', clientId: c.clientId ?? '' })
        undo = () => f.removeExpense(ws, saved.id)
        cat = COST_CATEGORY_LABEL[c.category as keyof typeof COST_CATEGORY_LABEL] ?? '기타'
      } else {
        const saved = await f.saveIncome(ws, { date: c.date, name: c.name, category: c.category as keyof typeof INCOME_CATEGORY_LABEL, amount: c.amount, received: true, clientId: c.clientId ?? '', memo: '말로 적음' })
        undo = () => f.removeIncome(ws, saved.id)
        cat = INCOME_CATEGORY_LABEL[c.category as keyof typeof INCOME_CATEGORY_LABEL] ?? '기타'
      }
      const what = c.kind === 'expense' ? '쓴 돈' : '들어온 돈'
      done(
        q,
        {
          kind: 'money-write',
          ok: true,
          title: `${what}으로 적었어요 — ${c.name} ${won(c.amount)}`,
          heard: [c.kind === 'expense' ? '비용 적기' : '매출 적기'],
          rows: [
            { label: '이름', value: c.name },
            { label: '금액', value: won(c.amount), strong: true },
            { label: '날짜 · 분류', value: `${c.date === today ? '오늘' : md(c.date)} · ${cat}` },
            ...(c.kind === 'expense' && c.payMethod ? [{ label: '결제 수단', value: PAY_METHOD_LABEL[c.payMethod] }] : []),
            ...(name ? [{ label: '업체', value: name }] : []),
          ],
          notes: ['분류 · 결제 수단은 매출 · 비용 화면에서 고칠 수 있어요'],
          links: [{ label: '매출 · 비용 열기', path: '/money' }],
          aiText: '',
        },
        undo,
        `${c.kind === 'expense' ? '비용' : '매출'} 적기 — ${c.name}`,
      )
    } catch (e) {
      fail(q, e, '적지 못했어요 — 잠시 뒤 다시 말해 주세요')
    }
  }

  /**
   * D-959 '스레드 올렸어 · 릴스 올렸어' — 글 보관함에서 가장 최근에 쓰다 둔 글 하나에 [올렸어요](스레드 · 릴스 화면의 [올렸어요] 와 같은 칸 status · postedOn).
   * 늘 한 번 누르게 · 누른 뒤 [되돌리기](쓰다 둠으로). 쓰다 둔 글이 없으면 적지 않고 그 화면을 알려 준다.
   */
  const markPosted = async (q: string, plan: Extract<QuickPlan, { kind: 'post-mark' }>, today: string, confirmed: boolean) => {
    const heard = [plan.cmd.heard]
    const link = (ch: 'threads' | 'shorts') => ({ label: ch === 'threads' ? '스레드 글 보관함 열기' : '릴스 · 틱톡 대본 보관함 열기', path: ch === 'threads' ? '/marketing/threads' : '/marketing/shorts' })
    setState({ q, result: null, busy: true })
    try {
      const [th, sh] = await Promise.all([
        plan.cmd.channel === 'shorts' ? Promise.resolve([]) : import('../../services/marketing/threads').then((m) => m.listThreadPosts(ws)),
        plan.cmd.channel === 'threads' ? Promise.resolve([]) : import('../../services/marketing/shorts').then((m) => m.listShortPosts(ws)),
      ])
      const drafts = [
        ...th.filter((p) => p.status !== 'posted').map((p) => ({ ch: 'threads' as const, id: p.id, at: p.savedAt, head: (p.body.split('\n').find((l) => l.trim()) ?? '').trim() })),
        ...sh.filter((p) => p.status !== 'posted').map((p) => ({ ch: 'shorts' as const, id: p.id, at: p.savedAt, head: (p.topic || p.script.split('\n').find((l) => l.trim()) || '').trim() })),
      ].sort((a, b) => b.at.localeCompare(a.at))
      // 누른 뒤에는 미리 보여 준 그 글만(그사이 다른 기기에서 올렸으면 다른 글을 고르지 않는다 — 독립 검토)
      const top = plan.cmd.pinId ? drafts.find((d) => d.id === plan.cmd.pinId) : drafts[0]
      if (!top && plan.cmd.pinId) return done(q, { kind: 'post-mark', ok: false, title: '그 글은 이미 올렸거나 지워졌어요 — 글 보관함에서 확인해 주세요', heard, rows: [], links: [link(plan.cmd.channel === 'shorts' ? 'shorts' : 'threads')], aiText: '' })
      if (!top) {
        const ch = plan.cmd.channel === 'shorts' ? 'shorts' : 'threads'
        return done(q, { kind: 'post-mark', ok: false, title: '쓰다 둔 글이 없어요 — 올린 글은 그 화면에서 [올렸어요] 를 눌러 주세요', heard, rows: [], links: [link(ch)], aiText: '' })
      }
      const where = top.ch === 'threads' ? '스레드' : '릴스 · 틱톡'
      const head = top.head.slice(0, 40) || '(제목 없음)'
      if (!confirmed) {
        pendingAct.current = () => run(q, { ...plan, cmd: { ...plan.cmd, pinId: top.id } }, true)
        return setState({
          q,
          busy: false,
          result: {
            kind: 'post-mark',
            ok: true,
            title: `'${head}' — 올렸어요로 적을까요?`,
            heard,
            rows: [
              { label: '어디', value: where },
              { label: '글', value: head, strong: true },
              { label: '올린 날', value: `오늘(${today.slice(5).replace('-', '/')})` },
              ...(drafts.length > 1 ? [{ label: '쓰다 둔 글', value: `${drafts.length}개 가운데 가장 최근 것` }] : []),
            ],
            notes: ['다른 글이면 그 화면 글 보관함에서 [올렸어요] 를 눌러 주세요', "'이번 주 몇 편 올렸어' · 마케팅 첫 화면 '이번 주 n편' 이 이 표시로 세요"],
            actions: [{ id: 'write', label: '올렸어요로 적기', primary: true }],
            links: [link(top.ch)],
            aiText: '',
          },
        })
      }
      const setPosted = async (posted: boolean) => {
        if (top.ch === 'threads') {
          const m = await import('../../services/marketing/threads')
          const cur = (await m.listThreadPosts(ws)).find((p) => p.id === top.id)
          if (!cur) throw new Error('그 글을 찾지 못했어요 — 지워졌을 수 있어요')
          await m.saveThreadPost(ws, { ...cur, status: posted ? 'posted' : 'draft', postedOn: posted ? today : '' })
        } else {
          const m = await import('../../services/marketing/shorts')
          const cur = (await m.listShortPosts(ws)).find((p) => p.id === top.id)
          if (!cur) throw new Error('그 대본을 찾지 못했어요 — 지워졌을 수 있어요')
          await m.saveShortPost(ws, { ...cur, status: posted ? 'posted' : 'draft', postedOn: posted ? today : '' })
        }
      }
      await setPosted(true)
      done(
        q,
        { kind: 'post-mark', ok: true, title: `${where} 글을 올렸어요로 적었어요`, heard, rows: [{ label: '글', value: head, strong: true }, { label: '올린 날', value: `오늘(${today.slice(5).replace('-', '/')})` }], notes: ['반응(조회 · 좋아요)은 그 화면 글 보관함에서 적을 수 있어요'], links: [link(top.ch)], aiText: '' },
        () => setPosted(false),
        `${where} 글 올렸어요 표시`,
      )
    } catch (e) {
      fail(q, e, '글 보관함을 읽지 못했어요 — 잠시 뒤 다시 말해 주세요')
    }
  }

  /**
   * D-959 '넷플릭스 해지했어' — 매출 · 비용의 정기 결제를 오늘 해지로(그 화면 [해지] 와 같은 칸 endDate · saveSubscription).
   * 실제 서비스 해지는 하지 않는다(그 앱에서) · 늘 한 번 누르게 · [되돌리기] 는 해지 전 날짜로.
   */
  const endSub = async (q: string, plan: Extract<QuickPlan, { kind: 'sub-end' }>, today: string, confirmed: boolean) => {
    const heard = [plan.cmd.heard]
    const link = { label: '매출 · 비용 열기', path: '/money' }
    setState({ q, result: null, busy: true })
    try {
      const [{ listSubscriptions, saveSubscription }, { isActiveSub, moneyText, nextCharge }, { matchSubs }] = await Promise.all([
        import('../../services/finance/financeStore'),
        import('../../services/finance/financeCore'),
        import('../../services/command/finishCommand'),
      ])
      const active = (await listSubscriptions(ws)).filter((x) => isActiveSub(x, today))
      const hits = plan.cmd.pinId ? active.filter((x) => x.id === plan.cmd.pinId) : matchSubs(active, plan.cmd.name)
      if (hits.length !== 1) {
        return done(q, {
          kind: 'sub-end',
          ok: false,
          title: hits.length ? `'${plan.cmd.name}' 정기 결제가 ${hits.length}개예요 — 이름을 정확히 말해 주세요` : `지금 쓰는 정기 결제에 ${quoted(plan.cmd.name, '이/가')} 없어요`,
          heard,
          rows: (hits.length ? hits : active).slice(0, 5).map((x) => ({ label: x.name.slice(0, 40), value: `${moneyText(x.amount, x.currency)} · ${x.cycle === 'yearly' ? '해마다' : '매달'}` })),
          links: [link],
          aiText: '',
        })
      }
      const sub = hits[0]
      const md = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '')
      const next = nextCharge(sub, today)
      if (!confirmed) {
        pendingAct.current = () => run(q, { ...plan, cmd: { ...plan.cmd, pinId: sub.id } }, true)
        return setState({
          q,
          busy: false,
          result: {
            kind: 'sub-end',
            ok: true,
            title: `${sub.name} 정기 결제를 오늘 해지로 적을까요?`,
            heard,
            rows: [
              { label: '정기 결제', value: sub.name, strong: true },
              { label: '금액', value: `${moneyText(sub.amount, sub.currency)} · ${sub.cycle === 'yearly' ? '해마다' : '매달'}` },
              ...(next ? [{ label: '다음 결제였던 날', value: md(next) }] : []),
              { label: '해지 날', value: `오늘(${md(today)})` },
            ],
            notes: ['매출 · 비용 장부에만 적어요 — 실제 해지는 그 서비스에서 해 주세요', '적으면 앞으로 나갈 돈 · 정기 결제 목록에서 빠져요'],
            actions: [{ id: 'write', label: '해지로 적기', primary: true }],
            links: [link],
            aiText: '',
          },
        })
      }
      const before = sub.endDate
      await saveSubscription(ws, { ...sub, endDate: today })
      done(
        q,
        { kind: 'sub-end', ok: true, title: `${sub.name} 정기 결제를 해지로 적었어요`, heard, rows: [{ label: '정기 결제', value: sub.name, strong: true }, { label: '해지 날', value: `오늘(${md(today)})` }], notes: ['실제 해지는 그 서비스에서 해 주세요'], links: [link], aiText: '' },
        async () => {
          // 되돌릴 때는 지금 것을 다시 읽어 해지 날만 그 전으로(그사이 고친 금액 · 메모를 덮지 않게)
          const latest = (await listSubscriptions(ws)).find((x) => x.id === sub.id) ?? sub
          await saveSubscription(ws, { ...latest, endDate: before })
        },
        `정기 결제 해지 — ${sub.name}`,
      )
    } catch (e) {
      fail(q, e, '정기 결제를 읽지 못했어요 — 잠시 뒤 다시 말해 주세요')
    }
  }

  /** D-778 결과 한 장의 단추 — 알아들은 그대로 적는다 */
  const act = (id?: string) => {
    const c = pending.current
    const cur = state
    const other = pendingAct.current
    if (other && cur && !cur.busy) {
      pendingAct.current = null
      setState({ ...cur, busy: true })
      void other(id).catch((e) => fail(cur.q, e, '하지 못했어요 — 잠시 뒤 다시 해 주세요'))
      return
    }
    if (!c || !cur || cur.busy) return
    pending.current = null
    setState({ ...cur, busy: true })
    void writeMoney(cur.q, c, todayLocalDate())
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
      showToast(errorText(e, '되돌리지 못했어요 — 그 화면에서 직접 고쳐 주세요'))
    }
  }

  return {
    state,
    run: (q: string, plan: QuickPlan) => void run(q, plan),
    act,
    undo: () => void undo(),
    close: () => setState(null),
    fold: () => setState((s) => (s && !s.busy ? null : s)),
  }
}
