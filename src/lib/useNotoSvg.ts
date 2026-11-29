/**
 * D-693 <img> 로 보여 주는 SVG 그림에 노토 산스를 담는다 — 그림 안은 바깥 글꼴을 못 읽어서(notoFont.notoSvg).
 * 담기 전(처음 한 번 · 조각 받는 동안)에는 원래 그림을 그대로 보여 준다 — 그림이 비는 순간은 없다.
 */
import { useEffect, useState } from 'react'
import { notoSvg } from './notoFont'

export function useNotoSvg(svg: string): string {
  const [done, setDone] = useState<{ from: string; to: string } | null>(null)
  useEffect(() => {
    let live = true
    void notoSvg(svg).then((to) => {
      if (live) setDone({ from: svg, to })
    })
    return () => {
      live = false
    }
  }, [svg])
  return done && done.from === svg ? done.to : svg
}
