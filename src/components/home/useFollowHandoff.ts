/**
 * D-815 길잡이가 넘긴 것 따라가기 — 오른쪽 대화 판 · 모듈 대화창 · 찾기가 같이 쓴다.
 *   화면 열기 · AI 비서로 넘기기 · 화면 손짓은 예전 그대로(lib/navAct), 설정 말 · '방금 거 취소' 는 그 자리에서 하고 알림 한 줄로 알려 준다.
 * 예전에는 설정 말 · 취소가 오늘 대화창 · AI 비서에서만 됐다(다른 대화창에서는 보통 물음으로 흘렀다).
 */
import { errorText } from '../../lib/errorText'
import { followHandoff } from '../../lib/navAct'
import { speakResult } from '../../lib/speakPref'
import { rememberSaid } from '../../services/command/followUp'
import type { Handoff } from '../../services/command/handoff'
import { rememberUndo, runLastUndo, undoOther } from '../../services/command/lastUndo'
import { useToast } from '../ui/toastContext'
import { useSettingAct } from './useSettingAct'

export function useFollowHandoff(navigate: (path: string) => void): (hand: Handoff, opts?: { quiet?: boolean }) => void {
  const settingAct = useSettingAct()
  const { showToast } = useToast()
  return (hand, opts) => {
    if (hand.setting) {
      const r = settingAct(hand.setting)
      if (r.undo) rememberUndo(r.undoLabel || r.result.title, r.undo)
      showToast(r.undo ? `${r.result.title} — '방금 거 취소해 줘' 로 되돌려요` : r.result.title)
      speakResult(r.result.title)
      return
    }
    if (hand.undo) {
      // D-849 말한 종류('할 일')와 방금 한 일이 다르면 되돌리지 않는다
      const other = undoOther(hand.undoNoun)
      if (other) {
        showToast(`방금 한 일은 '${other}' 예요 — 되돌리려면 "방금 거 취소해 줘" 라고 말해 주세요`)
        return
      }
      void runLastUndo().then(
        (label) => showToast(label ? `되돌렸어요 — ${label}` : '되돌릴 것이 없어요 — 말로 한 일은 5분 안에만 되돌릴 수 있어요'),
        (e) => showToast(errorText(e, '되돌리지 못했어요 — 그 화면에서 직접 고쳐 주세요')),
      )
      return
    }
    // D-869 넘긴 말을 앞 말로 기억 — 다음에 어느 대화창에서 '내일은? · 아니 릴스' 라고 해도 이어받게
    if (hand.said) rememberSaid(hand.said)
    followHandoff(hand, navigate)
    if (!opts?.quiet && hand.toast) showToast(hand.toast)
  }
}
