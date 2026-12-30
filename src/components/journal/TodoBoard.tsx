/**
 * 오늘 할 일 — 대표가 직접 적은 것.
 *
 * 왜 맨 위인가
 *   규칙이 찾아 주는 경고(마감·서류·수금)는 "시스템이 아는 것" 이다. 그런데 하루를
 *   실제로 굴리는 것은 "내가 적어 둔 것" — 누구에게 전화할지, 어떤 서류를 요청할지다.
 *   전에는 규칙 경고가 화면 맨 위를 차지하고 내가 적은 것은 한참 아래에 있었다.
 *   순서를 뒤집었다.
 *
 * 어디에 저장되나
 *   업무 일기(ops_journal_entries)의 '할 일'(follow_up) 항목이다. 따로 만든 표가
 *   아니므로 일정 화면·일기 화면·업체 상세에서 같은 것이 보인다.
 */

import { shortDay } from '../../services/todoTrail'
import { useState, type LiHTMLAttributes } from 'react'
import { ClientPickerOptions } from '../ops/ClientPickerOptions'
import { ArrowRight, Check, ChevronDown, Pin, Plus, X } from 'lucide-react'
import type { JournalEntry } from '../../types/bridge'
import { readJournalEntry, TODO_PRESETS } from '../../services/journalService'
import { forgetDraft, keptDraft, useDraftState } from '../../lib/useSessionDraft'
import { dueText } from '../../services/clientOpsAlerts'
import { daysLeftFrom } from '../../services/clientOpsAlerts'
import { Button } from '../ui/Button'
import { DueDateField } from '../ops/opsControls'
import { todayLocalDate } from '../../lib/appClock'
import { BottomSheet } from '../ui/primitives'
import { useBrandProfile } from '../../services/brandProfile'
import { MARK_BG, MARK_COLORS, MARK_LABEL, markOf, setMark, useTodoMarks, type MarkColor } from '../../services/todoMarks'
import {
  COMPANY_TEXT,
  PERSONAL_TINT,
  TODO_KINDS,
  TODO_KIND_LABEL,
  dailyDoneOn,
  dailySince,
  isCompanyEntry,
  isDailyTodo,
  isPersonalEntry,
  kindKey,
  kindOfEntry,
  kindWithoutClient,
  parseKind,
  todoDoneOn,
  type TodoKind,
} from '../../services/journalKind'

/** D-763 말로 받아 적은 글이면 핵심만 — D-1053 그 읽기(말 길잡이)는 할 일을 적을 때 받는다 · 못 받으면 적은 글 그대로 */
const loadSpoken = () => import('../../services/homeAsk/todoCommand')
const spokenCore = (text: string): Promise<string> =>
  loadSpoken().then(
    (m) => m.spokenTodoCore(text),
    () => text,
  )

/** D-753 업체 고르기의 '내 회사' 값(고르면 종류가 내 회사 일) */
const MY_COMPANY = '__my_company'

/** '내 회사' 또는 '내 회사 · (내 정보의 회사 이름)' */
function useMyCompanyLabel(): string {
  const company = useBrandProfile().profile.company.trim()
  return company ? `내 회사 · ${company}` : '내 회사'
}

export interface TodoDraft {
  content: string
  dueDate: string
  clientId: string | null
  /** 2026-11-02 대표 지시 — 업무(기본) · 개인 일정 · D-752 내 회사 일 */
  kind?: TodoKind
  /** D-752 매일 고정 — 기한 없이 날마다 맨 위(dueDate 는 무시) */
  daily?: boolean
}

/**
 * 할 일 한 줄 적는 칸.
 *
 * 자주 쓰는 문구는 눌러서 앞부분을 채운다 — 매번 처음부터 치면 결국 안 적게 된다.
 * 업체를 고르는 것은 선택이다(고르면 그 업체 기록에서도 보인다).
 */
/** 적던 할 일이 남아 있나 — 업체만 골라 둔 것은 적던 것이 아니다(지워서 다음 할 일에 엉뚱한 업체가 붙지 않게) */
export function todoDraftKept(draftKey: string): boolean {
  const key = `axmvp.draft.todo.${draftKey}`
  if (keptDraft<{ text?: string }>(key)?.text?.trim()) return true
  forgetDraft(key)
  return false
}

const EMPTY_TODO_DRAFT = { text: '', clientId: '', kind: 'work' as string, daily: false }

export function TodoComposer({
  date,
  clients,
  onAdd,
  autoFocus = false,
  compact = false,
  kinds = true,
  draftKey,
}: {
  /** D-1048 적던 글을 이 탭에 남기는 열쇠 — 화면마다 · 업체마다 따로 */
  draftKey: string
  date: string
  clients: { id: string; companyName: string; businessNumber?: string; corporateNumber?: string }[]
  /** false 를 돌려주면(저장 실패) 적은 글을 비우지 않는다 — D-120 */
  onAdd: (draft: TodoDraft) => void | boolean | Promise<void | boolean>
  autoFocus?: boolean
  compact?: boolean
  /** 업무 · 개인 일정 고르기(업체 화면 안처럼 늘 업무인 곳은 false) */
  kinds?: boolean
}) {
  // D-1048 적다가 업체를 보러 다녀와도 그대로 — 넣으면 비운다
  const [kept] = useState(() => todoDraftKept(draftKey))
  const [d0, setD0, clearD0] = useDraftState(`axmvp.draft.todo.${draftKey}`, EMPTY_TODO_DRAFT)
  const { text, clientId, daily } = d0
  // 2026-11-02 대표 지시: 기본은 늘 '업무' — 개인 일정은 골랐을 때만(한 번 넣으면 다시 업무로)
  const kind = parseKind(d0.kind)
  const setText = (v: string) => setD0((x) => ({ ...x, text: v }))
  const setClientId = (v: string) => setD0((x) => ({ ...x, clientId: v }))
  const setKind = (v: TodoKind) => setD0((x) => ({ ...x, kind: v }))
  // D-752 매일 고정 — 골랐을 때만(한 번 넣으면 다시 꺼짐)
  const setDaily = (v: boolean) => setD0((x) => ({ ...x, daily: v }))
  const [open, setOpen] = useState(autoFocus || kept)
  // D-753 펼쳐보기(자주 쓰는 문구 · 매일 고정) — 처음엔 접힌 채
  const [more, setMore] = useState(false)
  const myCompanyLabel = useMyCompanyLabel()

  const [busy, setBusy] = useState(false)
  const submit = async () => {
    // D-763 말로 받아 적은 글('듣고 있어 저녁에 등록해 줘 … 저녁 운동 이렇게')이면 핵심만 — 손으로 쓴 글은 그대로
    if (text.trim() === '' || busy) return
    setBusy(true)
    // D-1053 그 읽기는 넣을 때 받는다(칸에 들어오면 미리) — 못 받았으면 적은 글 그대로
    const content = await spokenCore(text.trim())
    if (content === '') {
      setBusy(false)
      return
    }
    const k: TodoKind = kinds ? kind : 'work'
    // 업체 화면 안처럼 종류를 고르지 않는 곳(kinds false)은 매일 고정도 없다 — 그날 할 일 하나
    const d = kinds && daily
    const ok = await onAdd({ content, dueDate: d ? '' : date, clientId: kindWithoutClient(k) || clientId === '' ? null : clientId, kind: k, daily: d })
    setBusy(false)
    // 업체는 고른 채 둔다(같은 업체 할 일을 이어 적는 일이 많다)
    if (ok !== false) {
      clearD0()
      setClientId(clientId)
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-guide="fn-today-capture"
        className="tap flex w-full items-center gap-2 rounded-(--radius-control) border border-dashed border-slate-300 bg-white px-4 py-3 text-left text-slate-500 hover:border-brand-400 hover:text-brand-700"
      >
        <Plus aria-hidden="true" className="size-4 shrink-0" />
        <span className="t-body">할 일 적기</span>
      </button>
    )
  }

  return (
    <div className={`rounded-(--radius-control) border p-3 ${kinds && kind === 'personal' ? PERSONAL_TINT : 'border-brand-200 bg-white'}`} data-testid="todo-composer" data-kind={kinds ? kind : 'work'}>
      <div className="flex items-start gap-2">
        <input
          autoFocus={!kept}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => void loadSpoken().catch(() => undefined)}
          onKeyDown={(e) => {
            // D-210: 한글을 조합하는 중의 Enter 는 글자 확정이다(마지막 글자가 칸에 남거나 두 번 들어가지 않게)
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) submit()
            if (e.key === 'Escape') setOpen(false)
          }}
          placeholder={kinds && daily ? '매일 할 일' : kinds && kind !== 'work' ? TODO_KIND_LABEL[kind] : '할 일'}
          aria-label="할 일 내용"
          className="t-body min-w-0 flex-1 rounded-(--radius-control) border border-slate-300 px-3 py-2.5 focus:border-brand-500 focus:outline-none"
        />
        <button
          type="button"
          aria-label="닫기"
          onClick={() => setOpen(false)}
          className="tap shrink-0 rounded-(--radius-control) p-2 text-slate-400 hover:bg-slate-100"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>

      {/*
        D-753 대표: "분류(업무 · 내 회사 일 · 개인 일정) 하고 나서 바로 업체 · 자주 쓰는 문구와 매일 고정은 펼쳐보기 안에."
        한 줄: [종류] → [업체(맨 위에 '내 회사')] → [넣기]. 그 아래 접힌 [펼쳐보기] — 문구 칩 · [매일 고정].
      */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {kinds && (
          // 2026-11-02 대표 지시 — 종류(기본 업무) · D-752 '내 회사 일' 더함
          <select
            aria-label="할 일 종류"
            data-testid="todo-kind"
            value={kind}
            onChange={(e) => {
              const k = parseKind(e.target.value)
              setKind(k)
              if (k !== 'work') setClientId('')
            }}
            className="min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-2 py-2 text-[0.9375rem]"
          >
            {TODO_KINDS.map((k) => (
              <option key={k} value={k}>
                {TODO_KIND_LABEL[k]}
              </option>
            ))}
          </select>
        )}
        {/* 업체 — 개인 일정은 없음 · 맨 위 '내 회사'(고르면 종류도 내 회사 일) */}
        {!compact && (kinds ? kind !== 'personal' : clients.length > 0) && (
          <select
            aria-label="관련 업체"
            data-testid="todo-client"
            value={kinds && kind === 'company' ? MY_COMPANY : clientId}
            onChange={(e) => {
              const v = e.target.value
              if (kinds && v === MY_COMPANY) {
                setKind('company')
                setClientId('')
                return
              }
              if (kinds && kind === 'company') setKind('work')
              setClientId(v)
            }}
            className="min-w-0 flex-1 rounded-(--radius-control) border border-slate-300 bg-white px-2 py-2 text-[0.9375rem] sm:flex-none"
          >
            <option value="">업체 없음</option>
            {kinds && <option value={MY_COMPANY}>{myCompanyLabel}</option>}
            <ClientPickerOptions clients={clients} />
          </select>
        )}
        <Button variant="primary" size="sm" className="ml-auto" disabled={text.trim() === ''} onClick={submit}>
          <Plus aria-hidden="true" className="size-3.5" />
          넣기
        </Button>
      </div>

      {/* 펼쳐보기 — 자주 쓰는 문구(앞부분만 채우고 뒷말은 직접) · 매일 고정. 매일 고정이 켜져 있으면 접힌 줄에도 보인다 */}
      <button
        type="button"
        aria-expanded={more}
        onClick={() => setMore((v) => !v)}
        data-testid="todo-more"
        className="tap t-sub mt-2 inline-flex min-h-9 items-center gap-1 rounded-(--radius-control) px-1 font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      >
        <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${more ? 'rotate-180' : ''}`} />
        펼쳐보기
        {kinds && daily && <span className="ml-1 font-semibold text-brand-700">· 매일 고정 켜짐</span>}
      </button>
      {more && (
        <div className="mt-1 flex flex-wrap gap-1.5" data-testid="todo-more-panel">
          {/* D-122: 이미 적은 글이 있으면 앞에 붙인다(예전엔 아무 일도 안 일어났다) */}
          {TODO_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setText(text.trim() === '' ? p.text : text.startsWith(p.text) ? text : `${p.text}${text.trim()}`)}
              className="tap t-sub shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1.5 font-medium whitespace-nowrap text-slate-600 hover:border-brand-300 hover:text-brand-700"
            >
              {p.label}
            </button>
          ))}
          {/* D-752 매일 고정 — 날마다 맨 위에 남는다(기한 없음 · 지우고 다시 적지 않게) */}
          {kinds && (
            <button
              type="button"
              aria-pressed={daily}
              data-testid="todo-daily"
              onClick={() => setDaily(!daily)}
              className={`tap t-sub shrink-0 rounded-full border px-3 py-1.5 font-medium whitespace-nowrap ${daily ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-slate-300 bg-white text-slate-600 hover:border-brand-300'}`}
            >
              {daily ? '✓ 매일 고정' : '매일 고정'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * 할 일 한 줄.
 *
 * 줄을 누르면 무엇을 할 수 있는지(진행 중 · 완료 · 내일로 · 지우기) 시트로 펼친다.
 * 체크상자는 눌러 보기 전에는 완료인지 삭제인지 알 수 없었다 — 이름을 붙여 고르게 한다.
 * D-159: 왼쪽 동그라미도 뺐다 — 휴대폰 두 칸 그리드에 글이 들어갈 자리를 준다.
 */
export function TodoRow({
  entry,
  today,
  clientName,
  onPick,
  dragProps,
  number,
  movedFrom,
  docReq,
}: {
  /** D-512 이 할 일로 기다리는 서류 요청 — '서류 7/10 받음' · 다 오면 '요청한 서류 다 받음' */
  docReq?: { got: number; total: number; done: boolean }
  /** D-158: 그날 적은 순서 번호(일정 달력) — 눈에 잘 띄게 */
  number?: number
  /** D-486 이 할 일이 있다가 떠난 날들(미룬 흔적) — '11/1 에서 미룸' */
  movedFrom?: readonly string[]
  entry: JournalEntry
  today: string
  clientName?: string
  /** 상태 시트를 연다 — 업체로 가는 길도 그 안에 있다 */
  onPick: () => void
  /** D-157: 일정 달력(PC)에서 끌어 다른 날로 옮기기 */
  dragProps?: LiHTMLAttributes<HTMLLIElement>
}) {
  const daily = isDailyTodo(entry)
  // D-752 매일 고정은 '오늘 끝냈는가' 로 — 어제 끝낸 것은 오늘 다시 '아직'
  const done = todoDoneOn(entry, today)
  const left = entry.dueDate ? daysLeftFrom(today, entry.dueDate) : null
  const overdue = !daily && !entry.completed && left !== null && left < 0
  const personal = isPersonalEntry(entry)
  const company = isCompanyEntry(entry)
  // D-755 · D-756 중요 표시 — 칸 오른쪽 끝에 붙인 짧은 세로 꼬리표(책 옆에 붙이는 플래그처럼 · 박스는 칠하지 않는다)
  const mark = markOf(useTodoMarks(), entry.id)

  return (
    <li
      {...dragProps}
      data-kind={kindOfEntry(entry)}
      data-daily={daily ? '1' : undefined}
      data-done={done ? '1' : '0'}
      data-mark={mark ?? undefined}
      className={`relative flex min-w-0 items-start gap-2 rounded-(--radius-card) border px-3 py-3 sm:px-4 sm:py-3.5 ${dragProps?.draggable ? 'lg:cursor-grab ' : ''}${
        // 2026-11-02 대표 지시 — 개인 일정은 아주 연한 하늘색 칸. 업무 · 밀린 것은 흰 칸(D-370 '55일 지남' 빨간 글자로 알린다)
        // D-500 마우스를 올리면 칸 전체가 살짝 색칠(안쪽 단추만 네모로 칠해지지 않게 단추는 막을 뺀다)
        personal ? `${PERSONAL_TINT} hover:border-sky-300 hover:bg-sky-100` : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
      } transition-colors`}
    >
      <button
        type="button"
        data-no-veil
        onClick={onPick}
        aria-label={`${mark ? `중요(${MARK_LABEL[mark]}) · ` : ''}${entry.content} — ${done ? (daily ? '오늘 함' : '완료') : '진행 중'}. 눌러서 바꾸기`}
        className="tap min-w-0 flex-1 text-left"
      >
        {/* D-159: 번호는 글 앞에 붙여 흐르게 — 두 칸 그리드에서 번호 칸만큼 글 폭이 줄지 않게 */}
        <span className={`t-body block break-keep [overflow-wrap:anywhere] ${done ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
          {number !== undefined && (
            <span aria-hidden="true" data-testid="todo-number" className={`mr-1.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 align-[0.1em] text-[0.875rem] leading-none font-bold ${done ? 'bg-slate-100 text-slate-400' : 'bg-brand-600 text-white'}`}>
              {number}
            </span>
          )}
          {entry.content}
        </span>
        <span className="t-meta mt-0.5 flex flex-wrap items-center gap-x-2 text-slate-500">
          {/* D-752 매일 고정 — 미룬 횟수 대신 처음 적은 날만 */}
          {daily && (
            <span className="font-semibold text-brand-700" data-testid="todo-daily-tag">
              매일 · {dailySince(entry)}
            </span>
          )}
          {personal && <span className="font-semibold text-sky-800" data-testid="todo-personal">개인 일정</span>}
          {company && (
            <span className={`font-semibold ${COMPANY_TEXT}`} data-testid="todo-company">
              {TODO_KIND_LABEL.company}
            </span>
          )}
          {!daily && movedFrom && movedFrom.length > 0 && (
            <span className="font-semibold text-orange-700" data-testid="todo-moved" title={`처음 ${shortDay(movedFrom[0])}에 하려던 일 · ${movedFrom.map(shortDay).join(' → ')} 에서 미룸`}>
              {shortDay(movedFrom[0])}에서 미룸{movedFrom.length > 1 ? ` · ${movedFrom.length}번` : ''}
            </span>
          )}
          {overdue && <span className="font-semibold text-danger-700">{dueText(left)}</span>}
          {docReq && !entry.completed && (
            <span data-testid="todo-docreq" data-done={docReq.done ? '1' : '0'} className={`font-semibold ${docReq.done ? 'text-success-700' : 'text-slate-700'}`}>
              {docReq.done ? '요청한 서류 다 받음' : `서류 ${docReq.got}/${docReq.total} 받음`}
            </span>
          )}
          {done && <span className="text-success-700">{daily ? '오늘 함' : '완료'}</span>}
          {clientName && <span>{clientName}</span>}
        </span>
      </button>
      {/* D-758(대표 2026-12-07 "상단 고정된 거는 고정핀 모양을 오른쪽에") — 매일 고정 할 일은 칸 오른쪽에 핀 */}
      {daily && (
        <span role="img" aria-label="매일 고정" title="매일 고정" data-testid="todo-pin" className={`pointer-events-none mt-0.5 mr-1 inline-flex shrink-0 text-brand-600 ${done ? 'opacity-40' : ''}`}>
          <Pin aria-hidden="true" className="size-[1.125rem] rotate-45" />
        </span>
      )}
      {/*
        D-756(대표 2026-12-07): 구석 삼각형 대신 책 옆에 붙이는 플래그처럼 — 칸 오른쪽 끝에 짧은 세로 직사각형이
        칸 밖으로 살짝 나와 붙는다. 변 전체를 칠하는 한쪽 테두리(D-483 금지)가 아니라 따로 붙인 꼬리표 하나.
      */}
      {mark && (
        <span
          aria-hidden="true"
          data-testid="todo-mark"
          className={`pointer-events-none absolute top-2.5 -right-1.5 h-8 w-3 rounded-l-[2px] rounded-r-[4px] shadow-sm ${MARK_BG[mark]} ${done ? 'opacity-40' : ''}`}
        />
      )}
    </li>
  )
}

/**
 * 할 일 한 창 — 내용 · 기한 · 업체를 바로 고치고, 같은 창에서 진행 중 / 완료 / 내일로 / 지우기.
 *
 * D-201(대표 요청): 예전에는 [내용 고치기] 를 한 번 더 눌러 다른 창으로 들어가야 날짜 · 이름을 바꿀 수 있었다.
 * 이제 창을 열면 칸이 처음부터 열려 있다. 고친 뒤 [저장] 을 누르거나, 그냥 상태 단추(완료 등)를
 * 누르면 고친 내용까지 한 번에 저장된다. 고친 것이 있는데 닫으려 하면 한 번 묻는다(적은 것이 사라지지 않게).
 *
 * '내일로 미루기' 가 있는 이유: 오늘 못 한 일을 그냥 두면 다음 날에도 빨갛게
 * 남아 목록이 밀린 것으로 뒤덮인다. 미루는 것도 정직한 처리다.
 */
export type TodoAction = 'open' | 'done' | 'today' | 'tomorrow' | 'delete'

/** 창에서 고친 칸 — 상태 단추와 함께 한 번에 저장된다 */
/** D-1048 고친 칸만 담는다 — 다섯 칸을 늘 보내면, 휴대폰에서 기한만 고쳐도 PC 에서 고쳐 둔 글이 예전 글로 돌아갔다 */
export interface TodoEdits {
  content?: string
  dueDate?: string
  clientId?: string | null
  /** 업무(null) · 개인 일정('personal') · 내 회사 일('company') — 업무 일기 service_key 칸 */
  serviceKey?: string | null
  /** D-752 매일 고정(기한 '' 와 함께) — 업무 일기 pinned 칸 */
  pinned?: boolean
}

export function TodoActionSheet({
  entry,
  clientName,
  clients = [],
  onPick,
  onSave,
  onOpenClient,
  onReply,
  onClose,
}: {
  /** D-975 제안(진단서 · 맞는 공고) 확인 할 일일 때만 — 들은 반응을 남기는 창으로(없으면 단추를 그리지 않는다) */
  onReply?: () => void
  entry: JournalEntry
  clientName?: string
  /** 업체를 바꿀 수 있게 — 없으면 업체 칸을 숨긴다 */
  clients?: { id: string; companyName: string; businessNumber?: string; corporateNumber?: string }[]
  /** 상태 단추 — 고친 칸이 있으면 edits 로 함께 넘긴다(한 번에 저장) */
  onPick: (action: TodoAction, edits?: TodoEdits) => void
  /** [저장] — 적어 둔 내용 · 기한 · 업체만 고칠 때. false 를 돌려주면(실패) 창을 그대로 둔다 */
  onSave?: (patch: TodoEdits) => unknown
  /** 업체 화면 열기 — 창에서 지금 고른 업체로(업체를 바꾸면 바꾼 업체가 열린다) */
  onOpenClient?: (clientId: string) => void
  onClose: () => void
}) {
  /*
   * 적고 나서 고칠 수 있어야 한다.
   * 통화 중에 급히 적은 한 줄은 대개 나중에 다듬게 된다 — 고칠 수 없으면
   * 지우고 다시 적게 되고, 그러면 언제 적었는지가 사라진다.
   */
  const editable = !!onSave
  const [content, setContent] = useState(entry.content)
  const [dueDate, setDueDate] = useState(entry.dueDate)
  const today = todayLocalDate()
  const [clientId, setClientId] = useState(entry.clientId ?? '')
  const [kind, setKind] = useState<TodoKind>(kindOfEntry(entry))
  // D-752 매일 고정 켜고 끄기 — 끄면 기한이 없던 자리에 오늘을 넣는다(할 일은 기한이 있어야 오늘 · 달력에 보인다)
  const wasDaily = isDailyTodo(entry)
  const [daily, setDaily] = useState(wasDaily)
  const toggleDaily = () => {
    if (daily && dueDate === '') setDueDate(today)
    setDaily(!daily)
  }
  /*
   * 지금 붙어 있는 업체가 목록(보관·종료 제외)에 없어도 고르는 칸에서 사라지면 안 된다 —
   * 저장하는 순간 소리 없이 '업체 없음' 이 된다. 그래서 목록 맨 위에 그대로 남겨 둔다.
   */
  const clientOptions =
    entry.clientId && clientName && !clients.some((c) => c.id === entry.clientId)
      ? [{ id: entry.clientId, companyName: clientName }, ...clients]
      : clients

  // 개인 일정 · 내 회사 일은 업체 없이 · 업무로 되돌리면 service_key 를 비운다(다른 값이 있던 할 일은 그대로)
  // D-752 매일 고정이면 기한 '' + pinned · 풀면 pinned 를 끈다(예전에 업무 일기에서 고정해 둔 기한 있는 할 일은 그대로)
  const edits: Required<TodoEdits> = {
    content: content.trim(),
    dueDate: daily ? '' : dueDate,
    clientId: kindWithoutClient(kind) || clientId === '' ? null : clientId,
    serviceKey: kindKey(kind, entry.serviceKey ?? null),
    pinned: daily ? true : wasDaily ? false : entry.pinned,
  }
  const fieldsDirty =
    editable &&
    (edits.content !== entry.content.trim() ||
      edits.dueDate !== entry.dueDate ||
      edits.clientId !== (entry.clientId ?? null) ||
      edits.serviceKey !== (entry.serviceKey ?? null) ||
      edits.pinned !== entry.pinned)
  const changed: TodoEdits = {
    ...(edits.content !== entry.content.trim() ? { content: edits.content } : {}),
    ...(edits.dueDate !== entry.dueDate ? { dueDate: edits.dueDate } : {}),
    ...(edits.clientId !== (entry.clientId ?? null) ? { clientId: edits.clientId } : {}),
    ...(edits.serviceKey !== (entry.serviceKey ?? null) ? { serviceKey: edits.serviceKey } : {}),
    ...(edits.pinned !== entry.pinned ? { pinned: edits.pinned } : {}),
  }
  /*
   * D-756(대표 2026-12-07 "중요 표시는 매일 고정까지 같이 해야만 저장이 되네"): 예전에는 색을 누르면 그 자리에서 바로
   * 기억했지만 [저장] 은 꺼진 채라 저장이 안 된 것처럼 보였고, 매일 고정을 켜야 [저장] 이 켜졌다.
   * 이제 색도 다른 칸처럼 '고친 내용' — 고르면 [저장] 이 켜지고 누르면 붙는다(매일 고정 · 다른 칸과 상관없이).
   */
  const savedMark = markOf(useTodoMarks(), entry.id)
  const [markDraft, setMarkDraft] = useState<MarkColor | null>(savedMark)
  const markChanged = editable && markDraft !== savedMark
  const dirty = fieldsDirty || markChanged
  const emptyContent = edits.content === ''
  // D-210: 할 일은 기한이 있어야 오늘 · 달력에 보인다 — 비우면(기한 없애기) 전체 기록에만 남아 사라진 것처럼 됐다(매일 고정은 기한 없음이 맞다)
  const emptyDue = editable && !daily && edits.dueDate === '' && (entry.dueDate !== '' || wasDaily)
  const invalid = emptyContent || emptyDue

  const [saving, setSaving] = useState(false)
  /** D-1048 글을 고치는 사이 다른 기기에서 먼저 고친 글 — 덮기 전에 한 번 보여 준다(한 번 더 누르면 지금 적은 글로) */
  const [other, setOther] = useState<string | null>(null)
  const otherWrote = async (): Promise<boolean> => {
    if (changed.content === undefined) return false
    try {
      const now = await readJournalEntry(entry.workspaceId ?? null, entry.id)
      const text = now?.content.trim()
      if (!text || text === entry.content.trim() || text === edits.content || text === other) return false
      setOther(text)
      return true
    } catch {
      return false // 못 봤으면 예전처럼 저장한다(저장이 안 되면 그때 알린다)
    }
  }
  /** D-122: 저장이 된 뒤에만 닫는다 — false 가 오면(실패) 고치던 칸 그대로 */
  const save = async () => {
    if (!onSave || invalid || saving || !dirty) return false
    // 중요 표시만 바꿨으면 업무 일기는 그대로(쓰기 0) — 이 기기 · 내 클라우드 설정에만
    if (!fieldsDirty) {
      setMark(entry.id, markDraft)
      return true
    }
    setSaving(true)
    if (await otherWrote()) return void setSaving(false)
    const ok = await onSave(changed)
    setSaving(false)
    if (ok !== false && markChanged) setMark(entry.id, markDraft)
    return ok !== false
  }
  /** [저장] · Ctrl+Enter — 표시만 바꾼 저장은 부모가 창을 닫지 않으니 여기서 닫는다 */
  const saveAndClose = () => void save().then((ok) => ok && !fieldsDirty && onClose())
  /** 상태 단추 — 고친 칸이 있으면 같이 넘긴다(지우기는 고친 것과 상관없다) */
  const pick = async (action: TodoAction) => {
    if (action !== 'delete' && dirty && invalid) return
    if (action !== 'delete' && (await otherWrote())) return
    if (action !== 'delete' && markChanged) setMark(entry.id, markDraft)
    onPick(action, action !== 'delete' && fieldsDirty ? changed : undefined)
  }
  /** 삭제는 한 번 더 묻는다(D-122) */
  const [confirmDelete, setConfirmDelete] = useState(false)
  /** 고친 것이 있는데 닫으려 하면 한 번 묻는다 */
  const [confirmClose, setConfirmClose] = useState(false)
  /** D-210: 닫은 뒤 할 일 — '(업체) 열기' 도 고친 것이 있으면 먼저 묻는다(예전: 묻지 않고 업체로 넘어가 고친 것이 사라졌다) */
  const [afterClose, setAfterClose] = useState<{ run: () => void; label: string; what: string } | null>(null)
  const requestClose = (next?: { run: () => void; label: string; what: string }) => {
    if (!dirty) return (next?.run ?? onClose)()
    setAfterClose(next ?? null)
    setConfirmClose(true)
  }
  const leave = () => (afterClose?.run ?? onClose)()

  // D-240: '업체 열기' 는 지금 고른 업체 — 붙어 있던 업체가 목록에 없으면 받은 이름으로
  const openId = editable ? (kindWithoutClient(kind) ? '' : clientId) : (entry.clientId ?? '')
  const openName = openId === '' ? undefined : (clientOptions.find((c) => c.id === openId)?.companyName ?? (openId === entry.clientId ? clientName : undefined))
  // D-753 개인 일정만 업체 칸이 없다(내 회사 일은 업체 칸에 '내 회사' 로)
  const showClientPick = editable && kind !== 'personal'
  const myCompanyLabel = useMyCompanyLabel()

  // D-167: 밀린(빨간) 할 일은 맨 위에 '오늘 할 일로' — 기한을 오늘로 옮겨 밀린 것에서 뺀다(대표 요청)
  const overdue = !daily && !entry.completed && entry.dueDate !== '' && entry.dueDate < today
  /** 지금 끝난 상태 — 매일 고정이던 할 일은 오늘 끝냈는지 */
  const doneNow = wasDaily ? dailyDoneOn(entry, today) : entry.completed
  const statusBtn = (action: TodoAction, label: string, hint: string, active = false, tone?: 'danger') => (
    <button
      key={action}
      type="button"
      data-todo-action={action}
      aria-pressed={action === 'open' || action === 'done' ? active : undefined}
      disabled={action !== 'delete' && dirty && invalid}
      onClick={() => (action === 'delete' ? setConfirmDelete(true) : void pick(action))}
      className={`tap flex min-h-14 min-w-0 items-center gap-2 rounded-(--radius-control) border px-3 py-2.5 text-left disabled:opacity-50 ${
        active
          ? 'border-brand-500 bg-brand-50'
          : tone === 'danger'
            ? 'border-danger-200 bg-white hover:bg-danger-50'
            : 'border-slate-200 bg-white hover:bg-slate-50'
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className={`t-body block font-semibold break-keep ${tone === 'danger' ? 'text-danger-700' : active ? 'text-brand-800' : 'text-slate-900'}`}>{label}</span>
        <span className="t-meta block break-keep text-slate-500">{hint}</span>
      </span>
      {active && <Check aria-hidden="true" className="size-4 shrink-0 text-brand-600" />}
    </button>
  )

  return (
    <BottomSheet
      title="할 일"
      onClose={() => requestClose()}
      footer={
        confirmClose ? (
          <div role="alertdialog" aria-label="고친 내용 저장 확인" data-testid="todo-close-confirm" className="flex flex-col gap-2">
            <p className="t-body font-semibold break-keep text-slate-900">{afterClose ? `고친 내용이 있습니다. ${afterClose.what} 전에 저장할까요?` : '고친 내용이 있습니다. 저장할까요?'}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={() => setConfirmClose(false)}>계속 고치기</Button>
              <Button onClick={leave}>저장 안 하고 {afterClose?.label ?? '닫기'}</Button>
              <Button variant="primary" disabled={invalid || saving} onClick={() => void save().then((ok) => ok && leave())}>
                저장하고 {afterClose?.label ?? '닫기'}
              </Button>
            </div>
          </div>
        ) : editable ? (
          <div className="flex items-center justify-end gap-2">
            <span className={`t-meta mr-auto break-keep text-slate-500 ${dirty ? '' : 'hidden sm:inline'}`}>{dirty ? '고친 내용이 있습니다' : '칸을 눌러 바로 고칠 수 있습니다'}</span>
            <Button onClick={() => requestClose()}>닫기</Button>
            <Button variant="primary" data-testid="todo-save" disabled={!dirty || invalid || saving} onClick={saveAndClose}>
              {saving ? '저장 중…' : '저장'}
            </Button>
          </div>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3">
        {/*
         * D-240(대표 요청): 맨 위 한 줄에 '할 일' · 업체 고르기 · 그 업체 열기 → 내용 → 어떻게 할까요 → 언제까지.
         * 상태 단추를 기한보다 위에 — 창을 여는 까닭은 대개 '끝났다 · 미룬다' 이고, 기한은 가끔 고친다.
         */}
        <div className="flex min-w-0 flex-wrap items-center gap-2" data-testid="todo-head">
          <span className="t-sub shrink-0 font-medium text-slate-700">할 일</span>
          {/* 2026-11-02 업무 · 개인 일정 바꾸기 */}
          {editable && (
            <select
              aria-label="할 일 종류 바꾸기"
              data-testid="todo-edit-kind"
              value={kind}
              onChange={(e) => setKind(parseKind(e.target.value))}
              className="tap t-sub min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-2 py-1.5 text-slate-800"
            >
              {TODO_KINDS.map((k) => (
                <option key={k} value={k}>
                  {TODO_KIND_LABEL[k]}
                </option>
              ))}
            </select>
          )}
          {/* 업체를 잘못 붙였거나 안 붙였을 때 — 지우고 다시 적지 않아도 된다 */}
          {/* D-753 맨 위 '내 회사' — 고르면 종류도 내 회사 일 · 다른 업체를 고르면 업무로 */}
          {showClientPick && (
            <select
              aria-label="할 일 업체 고치기"
              data-testid="todo-edit-client"
              value={kind === 'company' ? MY_COMPANY : clientId}
              onChange={(e) => {
                const v = e.target.value
                if (v === MY_COMPANY) {
                  setKind('company')
                  setClientId('')
                  return
                }
                if (kind === 'company') setKind('work')
                setClientId(v)
              }}
              className="t-sub h-10 min-w-0 flex-1 basis-36 rounded-(--radius-control) border border-slate-300 bg-white px-2.5"
            >
              <option value="">업체 없음</option>
              <option value={MY_COMPANY}>{myCompanyLabel}</option>
              <ClientPickerOptions clients={clientOptions} />
            </select>
          )}
          {openName && onOpenClient && (
            <Button
              size="sm"
              className="ml-auto"
              aria-label={`${openName} 열기`}
              title={`${openName} 열기`}
              onClick={() => requestClose({ run: () => onOpenClient(openId), label: '열기', what: `${openName} 열기` })}
              data-testid="todo-open-client"
            >
              <ArrowRight aria-hidden="true" className="size-4" />
              업체 열기
            </Button>
          )}
        </div>
        {/* D-755 · D-756 중요 표시 — 고치는 창이면 다른 칸처럼 [저장] 으로 붙인다(보기만 하는 창은 누르면 바로) · 다시 누르거나 [없음] 이면 지움 */}
        <MarkPicker value={editable ? markDraft : savedMark} onChange={editable ? setMarkDraft : (c) => setMark(entry.id, c)} />
        {editable ? (
          <label className="block">
            <textarea
              aria-label="할 일 내용 고치기"
              value={content}
              rows={2}
              onChange={(e) => setContent(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveAndClose()
              }}
              className={`t-body w-full resize-y rounded-(--radius-control) border px-3 py-2.5 focus:border-brand-500 focus:outline-none ${emptyContent ? 'border-danger-300' : 'border-slate-300'}`}
            />
            {emptyContent && <span className="t-meta text-danger-700">할 일을 적어 주세요.</span>}
            {other !== null && (
              <span role="alert" className="t-sub mt-1.5 block break-keep [overflow-wrap:anywhere] text-warning-800" data-testid="todo-other">
                다른 기기에서 먼저 이렇게 고쳤어요 — ‘{other}’. 한 번 더 누르면 지금 적은 글로 바뀌어요.
              </span>
            )}
          </label>
        ) : (
          <p className="t-body break-keep [overflow-wrap:anywhere] text-slate-900">{entry.content}</p>
        )}

        <div className="flex flex-col gap-1.5" data-testid="todo-actions">
          <span className="t-sub font-medium text-slate-700">어떻게 할까요?{dirty ? ' (누르면 고친 내용도 함께 저장)' : ''}</span>
          {/* D-975 확인 할 일 — 끝내기 전에 들은 반응(관심 있음 · 보류 · 필요 없음 · 아직 전달 전)과 다음 할 일을 남기는 길 */}
          {onReply && !doneNow && (
            <button
              type="button"
              // 고친 칸이 있으면 다른 나가는 길처럼 먼저 묻는다(고친 기한 · 업체가 조용히 버려지지 않게)
              onClick={() => requestClose({ run: onReply, label: '반응 남기기', what: '반응 남기기' })}
              data-testid="todo-reply"
              data-guide="fn-pitch-reply"
              className="tap flex min-h-14 min-w-0 items-center gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2.5 text-left hover:bg-slate-50"
            >
              <span className="min-w-0 flex-1">
                <span className="t-body block font-semibold text-brand-700">반응 남기기</span>
                <span className="t-meta block break-keep text-slate-500">들은 반응 · 다음 할 일까지 적고 끝내요</span>
              </span>
            </button>
          )}
          {overdue && statusBtn('today', '오늘 할 일로 바꾸기', `기한을 오늘로 (지금 ${entry.dueDate})`)}
          {/* D-752 매일 고정은 '아직 · 오늘 함' — 내일 다시 나오니 미루기가 없다 */}
          <div className="grid grid-cols-2 gap-1.5">
            {daily ? statusBtn('open', '아직', '오늘 할 일로 남습니다', !doneNow) : statusBtn('open', '진행 중', '목록에 남습니다', !doneNow)}
            {daily ? statusBtn('done', '오늘 함', '내일 다시 맨 위에 나와요', doneNow) : statusBtn('done', '완료', '끝난 일로 접힙니다', doneNow)}
            {!daily && statusBtn('tomorrow', '내일로 미루기', '기한을 내일로')}
            {statusBtn('delete', '지우기', '되돌릴 수 없습니다', false, 'danger')}
          </div>
          {/* 지울지 묻는 칸은 [지우기] 바로 아래 — 기한 칸 밑으로 밀려나지 않게 */}
          {confirmDelete && (
            <div role="alertdialog" aria-label="할 일 삭제 확인" data-testid="todo-delete-confirm" className="mt-1 flex flex-col gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-3">
              <p className="t-body font-semibold break-keep text-danger-800">이 할 일을 지울까요? 되돌릴 수 없습니다.</p>
              <div className="flex gap-2">
                <Button variant="danger" onClick={() => onPick('delete')}>
                  네, 지웁니다
                </Button>
                <Button onClick={() => setConfirmDelete(false)}>취소</Button>
              </div>
            </div>
          )}
        </div>

        {editable && (
          <>
            {/* D-752 매일 고정 — 켜면 기한 없이 날마다 맨 위 · 끄면 오늘이 기한 */}
            <button
              type="button"
              role="switch"
              aria-checked={daily}
              onClick={toggleDaily}
              data-testid="todo-edit-daily"
              className="tap flex min-h-12 w-full items-center gap-3 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 text-left hover:bg-slate-50"
            >
              <span className="min-w-0 flex-1">
                <span className="t-body block font-semibold text-slate-900">매일 고정</span>
                <span className="t-meta block break-keep text-slate-500">{daily ? `날마다 맨 위에 남아요 · 처음 적은 날 ${dailySince(entry).replace('부터', '')}` : '켜면 날마다 맨 위에 남아요'}</span>
              </span>
              <span aria-hidden="true" className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${daily ? 'bg-brand-600' : 'bg-slate-300'}`}>
                <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${daily ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </span>
            </button>
            {/* D-126: 다른 곳과 같은 오늘 · 내일 · 1주 단추 */}
            {!daily && <DueDateField label="언제까지" ariaLabel="할 일 기한 고치기" value={dueDate} today={today} onChange={setDueDate} clearable={entry.dueDate === '' && !wasDaily} clearLabel="기한 없애기" />}
            {emptyDue && <span className="t-meta -mt-2 text-danger-700" data-testid="todo-due-required">언제까지 할지 날짜를 정해 주세요(날짜가 없으면 오늘 · 달력에 안 보여요).</span>}
          </>
        )}
      </div>
    </BottomSheet>
  )
}

/** D-755 중요 표시 고르기 — 없음 · 빨강 · 주황 · 파랑 · 초록(이 기기와 내 클라우드 설정에 기억) */
function MarkPicker({ value: mark, onChange }: { value: MarkColor | null; onChange: (c: MarkColor | null) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1" role="group" aria-label="중요 표시" data-testid="todo-mark-pick">
      <span className="t-sub mr-1 font-medium text-slate-700">중요 표시</span>
      <button
        type="button"
        aria-pressed={mark === null}
        onClick={() => onChange(null)}
        className={`tap t-sub inline-flex min-h-10 items-center rounded-full border px-3 font-medium ${mark === null ? 'border-slate-500 bg-slate-100 text-slate-900' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}
      >
        없음
      </button>
      {MARK_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={mark === c}
          aria-label={`중요 표시 ${MARK_LABEL[c]}`}
          title={MARK_LABEL[c]}
          data-mark={c}
          onClick={() => onChange(mark === c ? null : c)}
          className={`tap inline-flex size-10 items-center justify-center rounded-full border ${mark === c ? 'border-slate-700' : 'border-transparent hover:border-slate-300'}`}
        >
          <span aria-hidden="true" className={`size-6 rounded-full ${MARK_BG[c]}`} />
        </button>
      ))}
    </div>
  )
}
