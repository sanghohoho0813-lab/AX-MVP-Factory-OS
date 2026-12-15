/**
 * D-906 설정 › 내 설정 '먼저 알려 주기' 한 줄 — 끔 · 켬(켜면 브라우저가 한 번 허락을 묻는다) · 아침 한 장 시각 · 몇 분 전 · [시험 알림].
 * 이 기기에서만 · OS 가 열려 있는 동안만. 밖으로 보내는 발송 0.
 * '알림 켜 줘' 라고 말하면 설정 칸 대신 그 자리에서 켠다(useSettingAct) — 말이 묻는 창을 못 띄운 브라우저는 이 줄로 데려온다(?focus=notify).
 */
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { HintTip } from '../../components/ui/fold'
import { AHEAD_CHOICES, MORNING_CHOICES, EVENING_CHOICES, canNotify, notifyPermission, useNotifyPref, writeNotifyPref } from '../../lib/notifyPref'
import { disableNotify, enableNotify, sayHello } from '../../services/notify/notifyShow'

const HINT =
  "켜 두면 OS 를 열어 둔 동안 아침에 오늘 한 장, 시각을 적은 할 일 · 업체 약속 전에 이 기기로 먼저 알려 드려요. 앱 아이콘에 남은 할 일 수도 달아요. 잠금 화면에도 할 일 글이 보여요(가리려면 휴대폰 설정의 '내용 숨기기'). 브라우저를 완전히 닫으면 오지 않아요."

const SELECT = 'tap t-sub min-h-10 w-auto shrink-0 rounded-full border border-slate-300 bg-white py-1 pr-7 pl-2.5 font-semibold text-slate-800'

export function NotifyRow() {
  const pref = useNotifyPref()
  const [perm, setPerm] = useState(notifyPermission)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const [params] = useSearchParams()
  const focus = params.get('focus') === 'notify'
  useEffect(() => {
    if (focus) ref.current?.scrollIntoView({ block: 'center' })
  }, [focus])
  const on = pref.on && perm === 'granted'

  if (!canNotify()) {
    return (
      <div data-testid="settings-notify" data-state="unsupported" className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-100 py-1.5 last:border-0">
        <HintTip tip="안드로이드 크롬 · PC 크롬 · 엣지에서 돼요. 아이폰은 홈 화면 앱 방식이 달라 아직 준비 중이에요." label="먼저 알려 주기">
          <p className="min-w-0 text-[0.9375rem] font-semibold break-keep text-slate-800">먼저 알려 주기</p>
        </HintTip>
        <span className="t-sub ml-auto text-slate-500">이 기기는 아직 안 돼요</span>
      </div>
    )
  }

  const turn = async (v: 'on' | 'off') => {
    setNote('')
    if (v === 'off') {
      disableNotify()
      return
    }
    setBusy(true)
    const r = await enableNotify().catch(() => 'default' as const)
    setBusy(false)
    setPerm(notifyPermission())
    if (r === 'denied') setNote('브라우저에서 알림이 막혀 있어요 — 주소창 왼쪽 자물쇠 › 알림 › 허용으로 바꿔 주세요')
    else if (r === 'default') setNote('허락하지 않아서 켜지 않았어요')
    else if (r === 'unsupported') setNote('이 브라우저는 알림을 받을 수 없어요')
  }

  return (
    <div ref={ref} data-testid="settings-notify" data-guide="fn-notify" data-state={on ? 'on' : 'off'} className="border-b border-slate-100 py-1.5 last:border-0">
      <div className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-2">
        <HintTip tip={HINT} label="먼저 알려 주기">
          <p className="min-w-0 text-[0.9375rem] font-semibold break-keep text-slate-800">먼저 알려 주기</p>
        </HintTip>
        <div role="radiogroup" aria-label="먼저 알려 주기" className="ml-auto grid h-11 w-36 shrink-0 grid-cols-2 items-center rounded-(--radius-control) bg-slate-100 p-1 max-sm:h-12">
          {(
            [
              ['off', '끔'],
              ['on', '켬'],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={(v === 'on') === on}
              disabled={busy}
              onClick={() => void turn(v)}
              data-testid="settings-notify-option"
              data-value={v}
              className={`h-full rounded-[calc(var(--radius-control)-2px)] px-3 text-[0.875rem] font-semibold whitespace-nowrap ${(v === 'on') === on ? 'bg-white text-slate-900 shadow-(--shadow-card)' : 'text-slate-500 hover:text-slate-800'}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      {note && (
        <p data-testid="settings-notify-note" role="status" className="t-sub pb-2 break-keep text-red-700">
          {note}
        </p>
      )}
      {on && (
        <div data-testid="settings-notify-more" className="flex flex-wrap items-center gap-2 pb-2">
          <select aria-label="아침 한 장" value={pref.morning} onChange={(e) => writeNotifyPref({ morning: e.target.value })} className={SELECT} data-testid="settings-notify-morning">
            {/* D-942 말로 맞춘 시각('아침 알림 6시 45분으로')이 고르기 칸에 없으면 그 시각도 한 줄로 */}
            {[...MORNING_CHOICES, ...(pref.morning && !MORNING_CHOICES.includes(pref.morning) ? [pref.morning] : [])].sort().map((m) => (
              <option key={m} value={m}>
                아침 {m.replace(/^0/, '')}
              </option>
            ))}
            <option value="">아침 한 장 끔</option>
          </select>
          <select aria-label="저녁 한 장" value={pref.evening} onChange={(e) => writeNotifyPref({ evening: e.target.value })} className={SELECT} data-testid="settings-notify-evening">
            {/* D-961 말로 맞춘 시각이 고르기 칸에 없으면 그 시각도 한 줄로 */}
            {[...EVENING_CHOICES, ...(pref.evening && !EVENING_CHOICES.includes(pref.evening) ? [pref.evening] : [])].sort().map((m) => (
              <option key={m} value={m}>
                저녁 {Number(m.slice(0, 2)) > 12 ? Number(m.slice(0, 2)) - 12 : Number(m.slice(0, 2))}:{m.slice(3)}
              </option>
            ))}
            <option value="">저녁 한 장 끔</option>
          </select>
          <select aria-label="약속 몇 분 전" value={pref.ahead} onChange={(e) => writeNotifyPref({ ahead: Number(e.target.value) })} className={SELECT} data-testid="settings-notify-ahead">
            {AHEAD_CHOICES.map((m) => (
              <option key={m} value={m}>
                약속 {m}분 전
              </option>
            ))}
            <option value={0}>약속 알림 끔</option>
          </select>
          <button type="button" onClick={() => void sayHello()} className="tap t-sub min-h-10 rounded-full px-3 font-semibold text-brand-700 hover:bg-slate-50" data-testid="settings-notify-test">
            시험 알림
          </button>
        </div>
      )}
    </div>
  )
}
