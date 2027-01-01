import { lazy, useState, type ComponentType } from 'react'
import { arrivedPage, type SoonKey } from './shellChunks'

/**
 * D-1085 미리 받아 둔 화면이면 바로 그린다.
 *
 * lazy 는 조각이 이미 와 있어도 첫 그림에서는 '불러오는 중' 을 한 번 그리고, React 는 그것을 바꿔 끼우기까지 0.3초를 둔다(깜빡임 방지).
 * 앱을 열 때 뼈대 · 첫 화면이 그렇게 두 번 늦어졌고, 자료를 읽기 시작하는 때도 그만큼 밀렸다. 안 와 있으면 예전 그대로 lazy.
 */
export function soonPage(key: SoonKey, load: () => Promise<{ default: ComponentType }>): ComponentType {
  const Later = lazy(load)
  return function SoonPage() {
    const [Now] = useState(() => arrivedPage(key))
    return Now ? <Now /> : <Later />
  }
}
