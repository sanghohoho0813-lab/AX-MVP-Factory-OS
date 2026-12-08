/**
 * D-769 말로 쓰기 — 메모 · 비용/매출 적기 · 방금 거 취소 · 설정 말. 오늘 대화창과 AI 비서가 같이 쓴다.
 * 묻지 않고 바로 하고(D-763 대표: "물어보지 말고 바로") 결과 한 장에 [되돌리기] 를 준다.
 * 되돌리는 법은 lastUndo 에도 남긴다 — "방금 거 취소해 줘" 가 그것을 부른다.
 */
import { useContext, useRef, useState } from 'react'
import { AppearanceContext } from '../ui/appearance'
import { CONTENT_WIDTH_LABEL, setContentWidth, useContentWidth } from '../../lib/contentWidth'
import { setGuideHoverOn } from '../../lib/guideHoverPref'
import { setNavSize, useNavSize } from '../../lib/navWidth'
import { UI_THEMES, themeMeta } from '../../lib/uiTheme'
import { AuthContext } from '../../auth/authContext'
import { todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { runNavAct } from '../../lib/navAct'
import { speakResult, stopSpeaking, writeSpeakMode } from '../../lib/speakPref'
import { TEXT_SCALES, TEXT_SCALE_META } from '../../lib/uiTextScale'
import { writeVoiceTodoMode } from '../../lib/voiceTodoPref'
import type { CommandPlan } from '../../services/command/router'
import { forgetUndo, rememberUndo, runLastUndo } from '../../services/command/lastUndo'
import { NAV_DONE } from '../../services/command/navCommand'
import type { CommandResult } from '../../services/command/types'
import { won } from '../../services/command/types'
import { useTextScale } from '../ui/textScale'
import { useToast } from '../ui/toastContext'

export type QuickPlan = Extract<CommandPlan, { kind: 'memo' | 'money-write' | 'undo' | 'setting' | 'refuse' | 'nav' }>
export const isQuickPlan = (p: CommandPlan | null): p is QuickPlan => !!p && (p.kind === 'memo' || p.kind === 'money-write' || p.kind === 'undo' || p.kind === 'setting' || p.kind === 'refuse' || p.kind === 'nav')

export interface QuickActState {
  q: string
  result: CommandResult | null
  busy: boolean
  /** 되돌릴 수 있으면 */
  undo?: () => Promise<void>
}

const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`

export function useQuickAct(deps: { clientName: (id: string) => string; onRecorded?: () => void }) {
  const auth = useContext(AuthContext)
  const { showToast } = useToast()
  const { scale, setScale } = useTextScale()
  // D-810 말로 바꾸는 보기 설정 — 테마 · 본문 폭 · 왼쪽 메뉴(설정 화면이 쓰는 그 함수들)
  const appearance = useContext(AppearanceContext)
  const contentWidth = useContentWidth()
  const navSize = useNavSize()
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

  const run = async (raw: string, plan: QuickPlan) => {
    const q = raw.trim()
    const today = todayLocalDate()
    pending.current = null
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
          ],
          actions: [{ id: 'write', label: c.kind === 'expense' ? '쓴 돈으로 적기' : '들어온 돈으로 적기', primary: true }],
          links: [{ label: '매출 · 비용 열기', path: '/money' }],
          aiText: '',
        },
      })
      return
    }
    if (plan.kind === 'undo') {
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
      const c = plan.cmd
      let title = ''
      let link = { label: '설정 열기', path: '/settings' }
      if (c.key === 'text-scale') {
        const i = TEXT_SCALES.indexOf(scale)
        const next = c.value === 'up' ? TEXT_SCALES[Math.min(TEXT_SCALES.length - 1, i + 1)] : c.value === 'down' ? TEXT_SCALES[Math.max(0, i - 1)] : c.value
        if (next === scale) title = `글자 크기는 이미 '${TEXT_SCALE_META[scale].label}' 이에요${c.value === 'up' ? ' — 가장 큰 크기예요' : c.value === 'down' ? ' — 가장 작은 크기예요' : ''}`
        else {
          setScale(next)
          title = `글자 크기를 '${TEXT_SCALE_META[next].label}' 로 바꿨어요`
        }
      } else if (c.key === 'voice-todo') {
        writeVoiceTodoMode(c.value)
        title = c.value === 'auto' ? "말로 할 일 넣기를 '바로' 로 바꿨어요" : "말로 할 일 넣기를 '확인 후' 로 바꿨어요"
      } else if (c.key === 'none') {
        // D-810 없는 설정 — 없다고 알려 주고 지금 고를 수 있는 것을 안내한다
        done(q, { kind: 'setting', ok: false, title: '어두운 화면(다크 모드)은 아직 없어요 — 화면 색은 테마 9가지 가운데 고를 수 있어요', heard: [c.heard], rows: [{ label: '테마', value: UI_THEMES.map((t) => t.label).join(' · ') }], notes: ["'테마 남색으로 바꿔 줘' 처럼 말해 보세요"], links: [link], aiText: '' })
        return
      } else if (c.key === 'theme') {
        if (!appearance) {
          done(q, { kind: 'setting', ok: false, title: '테마를 바꾸지 못했어요 — 설정에서 골라 주세요', heard: [c.heard], rows: [], links: [link], aiText: '' })
          return
        }
        const prev = appearance.theme
        const i = UI_THEMES.findIndex((t) => t.key === prev)
        const next = c.value === 'next' ? UI_THEMES[(i + 1) % UI_THEMES.length].key : c.value
        if (next === prev) {
          done(q, { kind: 'setting', ok: true, title: `화면 테마는 이미 '${themeMeta(prev).label}' 예요`, heard: [c.heard], rows: [], notes: ['설정 › 내 설정에서 아홉 가지를 볼 수 있어요'], links: [link], aiText: '' })
          return
        }
        appearance.setTheme(next)
        done(q, { kind: 'setting', ok: true, title: `화면 테마를 '${themeMeta(next).label}' 로 바꿨어요`, heard: [c.heard], rows: [{ label: '바꾸기 전', value: themeMeta(prev).label }], notes: ["다른 색은 '테마 초록으로' · '테마 바꿔 줘'(다음 것) 처럼 말해 보세요"], links: [link], aiText: '' }, async () => appearance.setTheme(prev), '화면 테마 바꾸기')
        return
      } else if (c.key === 'width') {
        const prev = contentWidth
        if (prev === c.value) title = `본문 폭은 이미 '${CONTENT_WIDTH_LABEL[prev]}' 예요`
        else {
          setContentWidth(c.value)
          done(q, { kind: 'setting', ok: true, title: `본문 폭을 '${CONTENT_WIDTH_LABEL[c.value]}' 로 바꿨어요`, heard: [c.heard], rows: [], notes: ['PC 화면에서 보이는 폭이에요(휴대폰은 늘 화면 폭)'], links: [link], aiText: '' }, async () => setContentWidth(prev), '본문 폭 바꾸기')
          return
        }
      } else if (c.key === 'guide-hover') {
        setGuideHoverOn(c.value === 'on')
        title = c.value === 'on' ? '마우스 안내 카드를 켰어요' : '마우스 안내 카드를 껐어요 — 사용법 안내 화면에서는 계속 볼 수 있어요'
      } else if (c.key === 'nav') {
        const prev = navSize
        const want = c.value === 'fold' ? 'icons' : 'full'
        if (prev.mode === want) title = c.value === 'fold' ? '왼쪽 메뉴는 이미 접혀 있어요' : '왼쪽 메뉴는 이미 펼쳐져 있어요'
        else {
          setNavSize({ mode: want, width: prev.width })
          done(q, { kind: 'setting', ok: true, title: c.value === 'fold' ? '왼쪽 메뉴를 접었어요(아이콘만)' : '왼쪽 메뉴를 펼쳤어요', heard: [c.heard], rows: [], notes: ['PC 화면의 왼쪽 메뉴예요(휴대폰은 아래 메뉴)'], links: [], aiText: '' }, async () => setNavSize(prev), '왼쪽 메뉴 접기 · 펼치기')
          return
        }
      } else {
        writeSpeakMode(c.value)
        // D-805 끄라는 말은 읽던 것도 그 자리에서 멈춘다('그만 읽어')
        if (c.value === 'off') stopSpeaking()
        title = c.value === 'on' ? '이제 시킨 일의 답을 소리로 읽어 드려요' : '답을 소리로 읽지 않아요'
        link = { label: '설정 열기', path: '/settings' }
      }
      done(q, { kind: 'setting', ok: true, title, heard: [c.heard], rows: [], notes: ['설정 › 계정 · 보기에서도 바꿀 수 있어요'], links: [link], aiText: '' })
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
