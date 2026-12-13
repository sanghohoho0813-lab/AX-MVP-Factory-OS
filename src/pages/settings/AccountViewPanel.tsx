/**
 * D-290 설정 › 계정 · 보기 — 예전 왼쪽 아래(사이드바 · 휴대폰 서랍)에 줄줄이 있던 것을 한 칸에.
 *
 * 대표: "목차들 좀 정리하자. 왼쪽 아래엔 김상호 대표, 로그아웃만 두고 나머지는 다 설정 안에."
 *  - 보는 화면(대표 ↔ 팀장 — 대표만) · 보기 방식(PC · Mobile · PC+Mobile) · 고객 플랫폼 열기(팀장에게는 없음 — D-162)
 *  - 클라우드에서는 계정 바꾸기 · 피드백 줄을 children 으로 받는다 — 로컬 모드 화면이 클라우드 코드를 끌어오지 않게
 *    여기서는 피드백 · 계정 부품을 import 하지 않는다.
 * D-296 대표 "머리줄이 지저분 — 대표/팀장 · 안내 영상 · 고객 플랫폼은 설정 안에서만": 보는 화면 · 고객 플랫폼 · 안내 영상은 이제 여기(와 사용자 메뉴)에만.
 *   머리줄에는 보기 방식 단추 하나(눌러서 고르기)만 남았다.
 */
import { useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, PlayCircle } from 'lucide-react'
import { Panel } from '../../components/ui/Panel'
import { HintTip } from '../../components/ui/fold'
import { ViewAsSwitch, useHasViewChoices } from '../../components/layout/ViewAsSwitch'
import { DeviceSwitch } from '../../components/layout/DeviceView'
import { useDeviceView } from '../../lib/deviceView'
import { brand } from '../../brand/brand.config'
import { useTutorial } from '../../components/tutorial/tutorialContext'
import { setGuideHoverOn, useGuideHoverOn } from '../../lib/guideHoverPref'
import { useVoiceTodoMode, writeVoiceTodoMode, type VoiceTodoMode } from '../../lib/voiceTodoPref'
import { canSpeak, speakResult, useSpeakMode, writeSpeakMode, type SpeakMode } from '../../lib/speakPref'
import { useViewingPilot } from '../../auth/osAccess'
import { NotifyRow } from './NotifyRow'

/** D-692(토스처럼 ⑥) 보기 방식 이름 — 줄 오른쪽 '지금 값' */
const DEVICE_LABEL: Record<string, string> = { pc: 'PC', mobile: '휴대폰', dual: 'PC + 휴대폰' }

/**
 * 한 줄 — 왼쪽 이름 · 설명, 오른쪽 단추(좁으면 위아래로).
 * D-692(토스처럼 ⑥) value 를 주면 '이름 … 지금 값 ⌄' 한 줄 — 누르면 그 자리에서 고르개가 펼쳐진다(아래 '글자 크기' · '오른쪽 대화창' 줄과 같은 모양).
 * 고르개는 접혀도 DOM 에 남는다(숨김) — 화면만 접고 하는 일 · 이름표는 그대로.
 */
export function AccountViewRow({ label, hint, children, testId, value }: { label: string; hint?: string; children: ReactNode; testId?: string; value?: string }) {
  const [open, setOpen] = useState(false)
  if (value !== undefined) {
    return (
      <div data-testid={testId} data-open={open ? '1' : '0'} className="border-b border-slate-100 last:border-0">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          data-testid={testId ? `${testId}-toggle` : undefined}
          title={hint}
          className="tap -mx-2 flex min-h-13 w-[calc(100%+1rem)] items-center gap-3 rounded-(--radius-control) px-2 text-left hover:bg-slate-50"
        >
          <span className="min-w-0 flex-1 text-[0.9375rem] font-semibold break-keep text-slate-800">{label}</span>
          <span className="t-sub shrink-0 text-slate-500" data-testid={testId ? `${testId}-value` : undefined}>
            {value}
          </span>
          <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <div className={open ? 'pb-3.5' : 'hidden'}>{children}</div>
      </div>
    )
  }
  return (
    <div data-testid={testId} className="flex flex-col gap-2 border-b border-slate-100 py-3.5 last:border-0 md:flex-row md:items-center md:justify-between md:gap-4">
      {/* D-627 설명 한 줄은 ⓘ(마우스 · 누르면) — 처음엔 이름 · 단추만 */}
      <div className="min-w-0">
        {hint ? (
          <HintTip tip={hint} label={label}>
            <p className="text-[0.9375rem] font-semibold break-keep text-slate-800">{label}</p>
          </HintTip>
        ) : (
          <p className="text-[0.9375rem] font-semibold break-keep text-slate-800">{label}</p>
        )}
      </div>
      <div className="w-full min-w-0 md:w-[min(24rem,55%)] md:shrink-0">{children}</div>
    </div>
  )
}

export function AccountViewPanel({ children, portal = true }: { children?: ReactNode; portal?: boolean }) {
  const views = useHasViewChoices()
  const device = useDeviceView()
  const tutorial = useTutorial()
  const guideHover = useGuideHoverOn()
  const voiceTodo = useVoiceTodoMode()
  const speak = useSpeakMode()
  const viewing = useViewingPilot()
  return (
    <Panel title="계정 · 보기">
      <div data-testid="settings-account-view" className="flex flex-col">
        {views && (
          <AccountViewRow label="보는 화면" hint="다시 로그인하지 않고 팀장 화면 · 고객 화면(My MIRAE)을 그대로 봅니다." testId="settings-view-as" value={viewing ? '팀장 화면' : brand.ownerTitle}>
            <ViewAsSwitch stacked />
          </AccountViewRow>
        )}
        {device.available && (
          <AccountViewRow label="보기 방식" hint="PC 화면 · 휴대폰 화면 · 둘을 나란히. 이 기기에만 기억합니다." testId="settings-device" value={DEVICE_LABEL[device.mode] ?? device.mode}>
            <DeviceSwitch stacked />
          </AccountViewRow>
        )}
        {/* D-296 안내 영상 — 머리줄 단추를 뺀 대신 여기서(사용자 메뉴 · 휴대폰 '더보기' 판에도) */}
        {tutorial && (
          // D-692 줄 전체가 단추 — 예전에는 이름 줄 아래 큰 단추가 한 줄 더
          <div data-testid="settings-tutorial" className="border-b border-slate-100 last:border-0">
            <button
              type="button"
              onClick={() => tutorial.open()}
              data-testid="settings-tutorial-open"
              title="처음 쓰는 법을 영상으로 다시 봅니다."
              className="tap -mx-2 flex min-h-13 w-[calc(100%+1rem)] items-center gap-3 rounded-(--radius-control) px-2 text-left hover:bg-slate-50"
            >
              <span className="min-w-0 flex-1 text-[0.9375rem] font-semibold break-keep text-slate-800">안내 영상 보기</span>
              <PlayCircle aria-hidden="true" className="size-4 shrink-0 text-brand-600" />
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
            </button>
          </div>
        )}
        {/* D-580 마우스 안내 카드 — 기본은 켬. 익숙해진 사람은 끌 수 있다(사용법 안내 화면에는 그대로) */}
        {/* D-692 켜고 끄기는 같은 줄 오른쪽 작은 고르개(예전에는 이름 줄 아래 큰 칸이 한 줄 더) */}
        {/* D-703 큰 글자(130%)에서는 고르개 폭도 커져 이름이 짜부라졌다 — 자리가 모자라면 고르개가 다음 줄로 */}
        <div data-testid="settings-guide-hover" className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-100 py-1.5 last:border-0">
          <HintTip tip="메뉴 · 단추에 마우스를 올리면 뜨는 설명이에요. 꺼도 사용법 안내 화면에서 볼 수 있어요." label="마우스 안내 카드">
            <p className="min-w-0 text-[0.9375rem] font-semibold break-keep text-slate-800">마우스 안내 카드</p>
          </HintTip>
          {/* D-631 '보기 방식' · '보는 화면' 고르개와 같은 모양 — D-702 회색 판 + 흰 칸(토스처럼) */}
          <div role="radiogroup" aria-label="마우스 안내 카드" className="ml-auto grid h-11 w-32 shrink-0 grid-cols-2 items-center rounded-(--radius-control) bg-slate-100 p-1 max-sm:h-12">
            {(
              [
                [true, '켜기'],
                [false, '끄기'],
              ] as const
            ).map(([v, l]) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={guideHover === v}
                onClick={() => setGuideHoverOn(v)}
                data-testid="settings-guide-hover-option"
                data-value={v ? 'on' : 'off'}
                className={`h-full rounded-[calc(var(--radius-control)-2px)] px-3 text-[0.875rem] font-semibold ${guideHover === v ? 'bg-white text-slate-900 shadow-(--shadow-card)' : 'text-slate-500 hover:text-slate-800'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        {/* D-763 말로 할 일 넣기 — 기본은 바로 넣기(넣은 판에 [되돌리기]) · 확인하고 넣기는 예전 '이렇게 넣을게요' 판 */}
        <div data-testid="settings-voice-todo" className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-100 py-1.5 last:border-0">
          <HintTip tip="'일정에 … 넣어 줘' 라고 말하면 바로 넣을지, '이렇게 넣을게요' 판에서 보고 넣을지 골라요. 바로 넣어도 [되돌리기] 가 있어요." label="말로 할 일 넣기">
            <p className="min-w-0 text-[0.9375rem] font-semibold break-keep text-slate-800">말로 할 일 넣기</p>
          </HintTip>
          <div role="radiogroup" aria-label="말로 할 일 넣기" className="ml-auto grid h-11 w-36 shrink-0 grid-cols-2 items-center rounded-(--radius-control) bg-slate-100 p-1 max-sm:h-12">
            {(
              [
                ['auto', '바로'],
                ['confirm', '확인 후'],
              ] as const satisfies readonly (readonly [VoiceTodoMode, string])[]
            ).map(([v, l]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={voiceTodo === v}
                onClick={() => writeVoiceTodoMode(v)}
                data-testid="settings-voice-todo-option"
                data-value={v}
                className={`h-full rounded-[calc(var(--radius-control)-2px)] px-3 text-[0.875rem] font-semibold whitespace-nowrap ${voiceTodo === v ? 'bg-white text-slate-900 shadow-(--shadow-card)' : 'text-slate-500 hover:text-slate-800'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        {/* D-770 말로 시킨 답 소리로 듣기 — 기본 끔(밖에서 갑자기 소리가 나지 않게) · 읽을 수 없는 브라우저에는 칸 없음 */}
        {canSpeak() && (
          <div data-testid="settings-speak" className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-100 py-1.5 last:border-0">
            <HintTip tip="켜 두면 말 · 글로 시킨 일의 결과 한 줄을 소리로 읽어 드려요. 이 기기에서만 읽고 밖으로 보내지 않아요. '답은 소리로 읽어 줘' 라고 말해도 켜져요." label="답 소리로 듣기">
              <p className="min-w-0 text-[0.9375rem] font-semibold break-keep text-slate-800">답 소리로 듣기</p>
            </HintTip>
            <div role="radiogroup" aria-label="답 소리로 듣기" className="ml-auto grid h-11 w-36 shrink-0 grid-cols-2 items-center rounded-(--radius-control) bg-slate-100 p-1 max-sm:h-12">
              {(
                [
                  ['off', '끔'],
                  ['on', '켬'],
                ] as const satisfies readonly (readonly [SpeakMode, string])[]
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={speak === v}
                  onClick={() => {
                    writeSpeakMode(v)
                    if (v === 'on') speakResult('이제 시킨 일의 답을 소리로 읽어 드려요', true)
                  }}
                  data-testid="settings-speak-option"
                  data-value={v}
                  className={`h-full rounded-[calc(var(--radius-control)-2px)] px-3 text-[0.875rem] font-semibold whitespace-nowrap ${speak === v ? 'bg-white text-slate-900 shadow-(--shadow-card)' : 'text-slate-500 hover:text-slate-800'}`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
        )}
        {/* D-906 먼저 알려 주기 — 아침 한 장 · 약속 전 · 앱 아이콘 숫자(이 기기 · 기본 끔) */}
        <NotifyRow />
        {children}
        {/* D-162 팀장에게는 고객 플랫폼 문이 없다(대표 고객 플랫폼) */}
        {portal && (
          <div data-testid="settings-portal" className="border-b border-slate-100 last:border-0">
            <a
              href={brand.customerPlatformUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="settings-portal-link"
              title="고객이 보는 화면을 새 창으로 엽니다."
              className="tap -mx-2 flex min-h-13 w-[calc(100%+1rem)] items-center gap-3 rounded-(--radius-control) px-2 text-left hover:bg-slate-50"
            >
              <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold text-slate-800">{brand.customerPlatformLabel} 열기</span>
              <ExternalLink aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
            </a>
          </div>
        )}
      </div>
    </Panel>
  )
}
