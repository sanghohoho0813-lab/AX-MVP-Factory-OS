/**
 * D-769 말로 쓰기 — 메모 · 비용/매출 적기 · 방금 거 취소 · 설정 말. 오늘 대화창과 AI 비서가 같이 쓴다.
 * 묻지 않고 바로 하고(D-763 대표: "물어보지 말고 바로") 결과 한 장에 [되돌리기] 를 준다.
 * 되돌리는 법은 lastUndo 에도 남긴다 — "방금 거 취소해 줘" 가 그것을 부른다.
 */
import { useContext, useRef, useState } from 'react'
import { AuthContext } from '../../auth/authContext'
import { todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { runNavAct } from '../../lib/navAct'
import { speakResult } from '../../lib/speakPref'
import type { CommandPlan } from '../../services/command/router'
import { forgetUndo, rememberUndo, runLastUndo, undoOther } from '../../services/command/lastUndo'
import { NAV_DONE } from '../../services/command/navCommand'
import type { CommandResult } from '../../services/command/types'
import { won } from '../../services/command/types'
import { useToast } from '../ui/toastContext'
import { useSettingAct } from './useSettingAct'

export type QuickPlan = Extract<CommandPlan, { kind: 'memo' | 'money-write' | 'undo' | 'setting' | 'refuse' | 'nav' | 'account' }>
export const isQuickPlan = (p: CommandPlan | null): p is QuickPlan => !!p && (p.kind === 'memo' || p.kind === 'money-write' || p.kind === 'undo' || p.kind === 'setting' || p.kind === 'refuse' || p.kind === 'nav' || p.kind === 'account')

export interface QuickActState {
  q: string
  result: CommandResult | null
  busy: boolean
  /** 되돌릴 수 있으면 */
  undo?: () => Promise<void>
}

const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`

export function useQuickAct(deps: { clientName: (id: string) => string; onRecorded?: () => void; /** D-819 등록된 업체가 있는가(인사 한 줄의 보기 말이 달라진다) */ hasClients?: () => boolean }) {
  const auth = useContext(AuthContext)
  const { showToast } = useToast()
  const settingAct = useSettingAct()
  const [state, setState] = useState<QuickActState | null>(null)
  const depsRef = useRef(deps)
  depsRef.current = deps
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
  const pendingAct = useRef<(() => Promise<void>) | null>(null)

  /** confirmed — D-904 한 번 누르는 판에서 누른 뒤(이어받은 메모) */
  const run = async (raw: string, plan: QuickPlan, confirmed = false): Promise<void> => {
    const q = raw.trim()
    const today = todayLocalDate()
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

  /** 비용 · 매출 적기 */
  const writeMoney = async (q: string, c: Extract<QuickPlan, { kind: 'money-write' }>['cmd'], today: string) => {
    try {
      const f = await import('../../services/finance/financeStore')
      const { COST_CATEGORY_LABEL, INCOME_CATEGORY_LABEL } = await import('../../services/finance/financeCore')
      const name = c.clientId ? depsRef.current.clientName(c.clientId) : ''
      let undo: () => Promise<void>
      let cat = ''
      if (c.kind === 'expense') {
        const saved = await f.saveExpense(ws, { date: c.date, name: c.name, category: c.category as keyof typeof COST_CATEGORY_LABEL, amount: c.amount, currency: 'KRW', payMethod: '', memo: '말로 적음', clientId: c.clientId ?? '' })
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

  /** D-778 결과 한 장의 단추 — 알아들은 그대로 적는다 */
  const act = () => {
    const c = pending.current
    const cur = state
    const other = pendingAct.current
    if (other && cur && !cur.busy) {
      pendingAct.current = null
      setState({ ...cur, busy: true })
      void other().catch((e) => fail(cur.q, e, '하지 못했어요 — 잠시 뒤 다시 해 주세요'))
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
