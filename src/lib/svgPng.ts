/** 그림 글(SVG) → PNG 파일 — 글꼴 조각을 그림 안에 담아(notoSvg) 어느 기기에서나 같은 글자로 */
import { notoSvg } from './notoFont'

export const svgSrc = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

export async function svgToPng(svg: string, width: number, height: number, name: string, scale = 2): Promise<File> {
  const img = new Image()
  const src = svgSrc(await notoSvg(svg))
  await new Promise<void>((ok, bad) => {
    img.onload = () => ok()
    img.onerror = () => bad(new Error('그림을 만들지 못했어요'))
    img.src = src
  })
  // 사파리는 처음 그릴 때 그림 안 글꼴을 아직 안 읽었을 수 있다 — 한 번 더 기다린다
  await img.decode?.().catch(() => undefined)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('그림을 만들지 못했어요')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'))
  if (!blob) throw new Error('그림을 만들지 못했어요')
  return new File([blob], name, { type: 'image/png' })
}
