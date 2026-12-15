/**
 * D-815 말로 바꾸는 설정 — 실행은 여기 한 곳(오늘 대화창 · AI 비서의 결과 한 장 · 오른쪽 대화 판 · 모듈 대화창 · 찾기의 알림 한 줄이 같이 쓴다).
 * 무엇을 바꿀지는 길잡이(services/command/writeCommand settingCommand)가 읽는다 · 바꾸는 함수는 설정 화면이 쓰는 그 함수들.
 * 되돌릴 수 있는 것(테마 · 본문 폭 · 왼쪽 메뉴)은 되돌리는 법을 같이 준다.
 */
import { useContext } from 'react'
import { josa } from '../../lib/josa'
import { CONTENT_WIDTH_LABEL, setContentWidth, useContentWidth } from '../../lib/contentWidth'
import { setGuideHoverOn } from '../../lib/guideHoverPref'
import { setNavSize, useNavSize } from '../../lib/navWidth'
import { lastSpeech, speakResult, stopSpeaking, writeSpeakMode } from '../../lib/speakPref'
import { TEXT_SCALES, TEXT_SCALE_META } from '../../lib/uiTextScale'
import { UI_THEMES, themeMeta } from '../../lib/uiTheme'
import { writeVoiceTodoMode } from '../../lib/voiceTodoPref'
import { notifyPermission, readNotifyPref, writeNotifyPref } from '../../lib/notifyPref'
import { disableNotify, enableNotify } from '../../services/notify/notifyShow'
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
/** D-906 알림 설정 줄로 */
const NOTIFY_LINK = { label: '알림 설정 열기', path: '/settings?focus=notify' }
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
    if (c.key === 'notify') return notifyAct(c)
    if (c.key === 'notify-morning') return morningAct(c)
    if (c.key === 'notify-evening') return eveningAct(c)
    // D-943 '다시 말해 줘' — 방금 답 한 줄을 다시(꺼져 있어도 이번 한 번은 소리로 · 결과 한 장의 머리 글도 그 줄이라 다시 읽어도 같은 줄)
    if (c.value === 'again') {
      const last = lastSpeech()
      if (!last) return { result: { ...card(c, '아직 읽어 드린 답이 없어요 — 물어보거나 시키면 답을 다시 읽어 드릴 수 있어요'), ok: false } }
      speakResult(last, true)
      return { result: card(c, last, { notes: ['방금 답을 다시 읽었어요 — 늘 소리로 들으려면 "답은 소리로 읽어 줘"'] }) }
    }
    writeSpeakMode(c.value)
    // D-805 끄라는 말은 읽던 것도 그 자리에서 멈춘다('그만 읽어')
    if (c.value === 'off') stopSpeaking()
    return { result: card(c, c.value === 'on' ? '이제 시킨 일의 답을 소리로 읽어 드려요' : '답을 소리로 읽지 않아요') }
  }
}

/** D-942 아침 한 장 시각 — 설정 › 먼저 알려 주기의 '아침 한 장' 칸과 같은 값(writeNotifyPref) · 꺼져 있으면 켜는 길(notifyAct)로 이어서 · [되돌리기] */
function morningAct(c: Extract<SettingCommand, { key: 'notify-morning' }>): SettingDone {
  const prev = readNotifyPref()
  writeNotifyPref({ morning: c.value })
  const said = c.heard.replace(/^아침 한 장 /, '')
  const undo = async () => writeNotifyPref({ morning: prev.morning })
  if (!prev.on || notifyPermission() !== 'granted') {
    const on = notifyAct({ key: 'notify', value: 'on', heard: '먼저 알려 주기 켬' })
    return { ...on, result: { ...on.result, title: `아침 한 장을 ${josa(said, '으로/로')} 맞췄어요 · ${on.result.title}`, heard: [c.heard] }, undo: async () => { await undo(); await on.undo?.() }, undoLabel: '아침 한 장 시각' }
  }
  return { result: card(c, `아침 한 장을 ${josa(said, '으로/로')} 맞췄어요 — 매일 그 시각에 오늘 할 일 · 약속을 이 기기로 알려요`, { links: [NOTIFY_LINK] }), undo, undoLabel: '아침 한 장 시각' }
}

/** D-961 저녁 한 장 시각 — 설정 › 먼저 알려 주기의 '저녁 한 장' 칸과 같은 값 · 켜는 말이면 먼저 알려 주기도 켜는 길로 · [되돌리기] */
function eveningAct(c: Extract<SettingCommand, { key: 'notify-evening' }>): SettingDone {
  const prev = readNotifyPref()
  writeNotifyPref({ evening: c.value })
  const undo = async () => writeNotifyPref({ evening: prev.evening })
  if (!c.value) return { result: card(c, '저녁 한 장을 껐어요 — 아침 한 장 · 약속 알림은 그대로예요', { links: [NOTIFY_LINK] }), undo, undoLabel: '저녁 한 장 시각' }
  const said = c.heard.replace(/^저녁 한 장 /, '')
  if (!prev.on || notifyPermission() !== 'granted') {
    const on = notifyAct({ key: 'notify', value: 'on', heard: '먼저 알려 주기 켬' })
    return { ...on, result: { ...on.result, title: `저녁 한 장을 ${josa(said, '으로/로')} 맞췄어요 · ${on.result.title}`, heard: [c.heard] }, undo: async () => { await undo(); await on.undo?.() }, undoLabel: '저녁 한 장 시각' }
  }
  return { result: card(c, `저녁 한 장을 ${josa(said, '으로/로')} 맞췄어요 — 남은 할 일 · 늦은 것 · 안 보낸 안내가 있는 날만 그 시각에 이 기기로 알려요`, { links: [NOTIFY_LINK] }), undo, undoLabel: '저녁 한 장 시각' }
}

/**
 * D-906 먼저 알려 주기 — 말로 켜고 끈다. 켜는 말은 그 자리에서 브라우저 허락을 묻는다(말한 순간 · 처음 한 번).
 * 묻는 창을 못 띄운 브라우저 · 막아 둔 브라우저는 설정 줄로 데려간다(모자란 한 가지 — [켬] 한 번).
 */
function notifyAct(c: Extract<SettingCommand, { key: 'notify' }>): SettingDone {
  const pref = readNotifyPref()
  const perm = notifyPermission()
  const rows = [
    { label: '아침 한 장', value: pref.morning ? `아침 ${pref.morning.replace(/^0/, '')}` : '끔' },
    { label: '약속 · 시각 적은 할 일', value: pref.ahead ? `${pref.ahead}분 전` : '끔' },
    { label: '저녁 한 장', value: pref.evening ? `저녁 ${pref.evening.replace(/^0/, '')}` : '끔' },
  ]
  if (c.value === 'off') {
    if (!pref.on) return { result: card(c, '먼저 알려 주기는 이미 꺼져 있어요', { notes: undefined, links: [NOTIFY_LINK] }) }
    disableNotify()
    return { result: card(c, '먼저 알려 주기를 껐어요 — 이 기기로 알림이 가지 않아요', { notes: undefined, links: [NOTIFY_LINK] }), undo: async () => writeNotifyPref({ on: true }), undoLabel: '먼저 알려 주기 끄기' }
  }
  if (perm === 'unsupported') return { result: card(c, '이 브라우저는 알림을 받을 수 없어요', { ok: false, notes: ['안드로이드 크롬 · PC 크롬 · 엣지에서 돼요 — 아이폰은 아직 준비 중이에요'], links: [] }) }
  if (perm === 'denied') return { result: card(c, '이 브라우저에서 알림이 막혀 있어요', { ok: false, rows: [{ label: '푸는 곳', value: '주소창 왼쪽 자물쇠 › 알림 › 허용' }], notes: ['허용으로 바꾼 뒤 설정에서 [켬] 을 한 번 누르면 돼요'], links: [NOTIFY_LINK] }) }
  if (pref.on && perm === 'granted') return { result: card(c, '먼저 알려 주기는 이미 켜져 있어요', { rows, notes: ['시각은 설정에서 바꿀 수 있어요'], links: [NOTIFY_LINK] }) }
  void enableNotify().catch(() => undefined)
  if (perm === 'granted') {
    return {
      result: card(c, '이제 먼저 알려 드려요', { rows, notes: ['OS 를 열어 둔 동안 이 기기로 와요 · 앱 아이콘에 남은 할 일 수도 달아요'], links: [NOTIFY_LINK] }),
      undo: async () => disableNotify(),
      undoLabel: '먼저 알려 주기 켜기',
    }
  }
  return { result: card(c, '알림을 켜고 있어요 — 브라우저가 물으면 [허용] 을 눌러 주세요', { rows, notes: ['묻는 창이 안 뜨면 설정에서 [켬] 을 한 번 눌러 주세요'], links: [{ label: '설정에서 켜기', path: NOTIFY_LINK.path }] }) }
}
