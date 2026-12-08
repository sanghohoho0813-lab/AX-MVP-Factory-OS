/**
 * D-815 말로 바꾸는 설정 — 실행은 여기 한 곳(오늘 대화창 · AI 비서의 결과 한 장 · 오른쪽 대화 판 · 모듈 대화창 · 찾기의 알림 한 줄이 같이 쓴다).
 * 무엇을 바꿀지는 길잡이(services/command/writeCommand settingCommand)가 읽는다 · 바꾸는 함수는 설정 화면이 쓰는 그 함수들.
 * 되돌릴 수 있는 것(테마 · 본문 폭 · 왼쪽 메뉴)은 되돌리는 법을 같이 준다.
 */
import { useContext } from 'react'
import { CONTENT_WIDTH_LABEL, setContentWidth, useContentWidth } from '../../lib/contentWidth'
import { setGuideHoverOn } from '../../lib/guideHoverPref'
import { setNavSize, useNavSize } from '../../lib/navWidth'
import { stopSpeaking, writeSpeakMode } from '../../lib/speakPref'
import { TEXT_SCALES, TEXT_SCALE_META } from '../../lib/uiTextScale'
import { UI_THEMES, themeMeta } from '../../lib/uiTheme'
import { writeVoiceTodoMode } from '../../lib/voiceTodoPref'
import type { CommandResult } from '../../services/command/types'
import type { SettingCommand } from '../../services/command/writeCommand'
import { AppearanceContext } from '../ui/appearance'
import { useTextScale } from '../ui/textScale'

export interface SettingDone {
  result: CommandResult
  undo?: () => Promise<void>
  undoLabel?: string
}

const LINK = { label: '설정 열기', path: '/settings' }
const card = (c: SettingCommand, title: string, extra: Partial<CommandResult> = {}): CommandResult => ({ kind: 'setting', ok: true, title, heard: [c.heard], rows: [], notes: ['설정 › 계정 · 보기에서도 바꿀 수 있어요'], links: [LINK], aiText: '', ...extra })

export function useSettingAct(): (c: SettingCommand) => SettingDone {
  const { scale, setScale } = useTextScale()
  const appearance = useContext(AppearanceContext)
  const contentWidth = useContentWidth()
  const navSize = useNavSize()
  return (c) => {
    if (c.key === 'text-scale') {
      const i = TEXT_SCALES.indexOf(scale)
      const next = c.value === 'up' ? TEXT_SCALES[Math.min(TEXT_SCALES.length - 1, i + 1)] : c.value === 'down' ? TEXT_SCALES[Math.max(0, i - 1)] : c.value
      if (next === scale) return { result: card(c, `글자 크기는 이미 '${TEXT_SCALE_META[scale].label}' 이에요${c.value === 'up' ? ' — 가장 큰 크기예요' : c.value === 'down' ? ' — 가장 작은 크기예요' : ''}`) }
      setScale(next)
      return { result: card(c, `글자 크기를 '${TEXT_SCALE_META[next].label}' 로 바꿨어요`) }
    }
    if (c.key === 'voice-todo') {
      writeVoiceTodoMode(c.value)
      return { result: card(c, c.value === 'auto' ? "말로 할 일 넣기를 '바로' 로 바꿨어요" : "말로 할 일 넣기를 '확인 후' 로 바꿨어요") }
    }
    if (c.key === 'none') {
      // D-810 없는 설정 — 없다고 알려 주고 지금 고를 수 있는 것을 안내한다
      return { result: card(c, '어두운 화면(다크 모드)은 아직 없어요 — 화면 색은 테마 9가지 가운데 고를 수 있어요', { ok: false, rows: [{ label: '테마', value: UI_THEMES.map((t) => t.label).join(' · ') }], notes: ["'테마 남색으로 바꿔 줘' 처럼 말해 보세요"] }) }
    }
    if (c.key === 'theme') {
      if (!appearance) return { result: card(c, '테마를 바꾸지 못했어요 — 설정에서 골라 주세요', { ok: false, notes: undefined }) }
      const prev = appearance.theme
      const i = UI_THEMES.findIndex((t) => t.key === prev)
      const next = c.value === 'next' ? UI_THEMES[(i + 1) % UI_THEMES.length].key : c.value
      if (next === prev) return { result: card(c, `화면 테마는 이미 '${themeMeta(prev).label}' 예요`, { notes: ['설정 › 내 설정에서 아홉 가지를 볼 수 있어요'] }) }
      appearance.setTheme(next)
      return {
        result: card(c, `화면 테마를 '${themeMeta(next).label}' 로 바꿨어요`, { rows: [{ label: '바꾸기 전', value: themeMeta(prev).label }], notes: ["다른 색은 '테마 초록으로' · '테마 바꿔 줘'(다음 것) 처럼 말해 보세요"] }),
        undo: async () => appearance.setTheme(prev),
        undoLabel: '화면 테마 바꾸기',
      }
    }
    if (c.key === 'width') {
      const prev = contentWidth
      if (prev === c.value) return { result: card(c, `본문 폭은 이미 '${CONTENT_WIDTH_LABEL[prev]}' 예요`) }
      setContentWidth(c.value)
      return { result: card(c, `본문 폭을 '${CONTENT_WIDTH_LABEL[c.value]}' 로 바꿨어요`, { notes: ['PC 화면에서 보이는 폭이에요(휴대폰은 늘 화면 폭)'] }), undo: async () => setContentWidth(prev), undoLabel: '본문 폭 바꾸기' }
    }
    if (c.key === 'guide-hover') {
      setGuideHoverOn(c.value === 'on')
      return { result: card(c, c.value === 'on' ? '마우스 안내 카드를 켰어요' : '마우스 안내 카드를 껐어요 — 사용법 안내 화면에서는 계속 볼 수 있어요') }
    }
    if (c.key === 'nav') {
      const prev = navSize
      const want = c.value === 'fold' ? 'icons' : 'full'
      if (prev.mode === want) return { result: card(c, c.value === 'fold' ? '왼쪽 메뉴는 이미 접혀 있어요' : '왼쪽 메뉴는 이미 펼쳐져 있어요') }
      setNavSize({ mode: want, width: prev.width })
      return { result: card(c, c.value === 'fold' ? '왼쪽 메뉴를 접었어요(아이콘만)' : '왼쪽 메뉴를 펼쳤어요', { notes: ['PC 화면의 왼쪽 메뉴예요(휴대폰은 아래 메뉴)'], links: [] }), undo: async () => setNavSize(prev), undoLabel: '왼쪽 메뉴 접기 · 펼치기' }
    }
    writeSpeakMode(c.value)
    // D-805 끄라는 말은 읽던 것도 그 자리에서 멈춘다('그만 읽어')
    if (c.value === 'off') stopSpeaking()
    return { result: card(c, c.value === 'on' ? '이제 시킨 일의 답을 소리로 읽어 드려요' : '답을 소리로 읽지 않아요') }
  }
}
