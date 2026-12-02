/**
 * D-711 AI 비서 — 답 · 문서의 짧은 서식만 그린다(제목 # ## ### · 목록 - * 1. · 표 | | · **굵게** · 문단).
 * HTML 을 넣지 않는다(dangerouslySetInnerHTML 0) — 글은 모두 React 글자로. 링크도 글자 그대로 둔다.
 */
import type { ReactNode } from 'react'

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /\*\*([^*]+)\*\*/g
  let last = 0
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push(
      <strong key={`${key}-b${i++}`} className="font-semibold text-slate-900">
        {m[1]}
      </strong>,
    )
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l)
const isDivider = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l)
const cells = (l: string) =>
  l
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim())

export function MiniMarkdown({ text, className = '', testId }: { text: string; className?: string; testId?: string }) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let i = 0
  let k = 0
  while (i < lines.length) {
    const line = lines[i]
    const t = line.trim()
    if (!t) {
      i++
      continue
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(t)
    if (h) {
      const level = h[1].length
      const cls = level === 1 ? 't-section mt-1' : level === 2 ? 't-card mt-1' : 't-body font-semibold'
      blocks.push(
        <p key={`h${k++}`} className={`${cls} break-keep text-slate-900`}>
          {inline(h[2], `h${k}`)}
        </p>,
      )
      i++
      continue
    }
    if (isTableRow(t) && i + 1 < lines.length && isDivider(lines[i + 1])) {
      const head = cells(t)
      const rows: string[][] = []
      i += 2
      while (i < lines.length && isTableRow(lines[i].trim())) {
        rows.push(cells(lines[i]))
        i++
      }
      blocks.push(
        <div key={`t${k++}`} className="max-w-full overflow-x-auto">
          <table className="t-sub w-full border-collapse text-left">
            <thead>
              <tr>
                {head.map((c, ci) => (
                  <th key={ci} className="border border-slate-200 bg-slate-50 px-2 py-1 font-semibold text-slate-800">
                    {inline(c, `th${k}-${ci}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {head.map((_, ci) => (
                    <td key={ci} className="border border-slate-200 px-2 py-1 align-top text-slate-800">
                      {inline(r[ci] ?? '', `td${k}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      )
      continue
    }
    if (/^([-*•]|\d+[.)])\s+/.test(t)) {
      const ordered = /^\d+[.)]\s+/.test(t)
      const items: string[] = []
      while (i < lines.length && /^([-*•]|\d+[.)])\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^([-*•]|\d+[.)])\s+/, ''))
        i++
      }
      const List = ordered ? 'ol' : 'ul'
      blocks.push(
        <List key={`l${k++}`} className={`flex flex-col gap-1 pl-5 ${ordered ? 'list-decimal' : 'list-disc'}`}>
          {items.map((it, ii) => (
            <li key={ii} className="break-keep [overflow-wrap:anywhere]">
              {inline(it, `li${k}-${ii}`)}
            </li>
          ))}
        </List>,
      )
      continue
    }
    // 문단 — 빈 줄 · 제목 · 목록 · 표가 나올 때까지 한 덩어리(줄바꿈은 그대로)
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !/^(#{1,3})\s+/.test(lines[i].trim()) && !/^([-*•]|\d+[.)])\s+/.test(lines[i].trim()) && !(isTableRow(lines[i].trim()) && i + 1 < lines.length && isDivider(lines[i + 1]))) {
      para.push(lines[i])
      i++
    }
    blocks.push(
      <p key={`p${k++}`} className="break-keep whitespace-pre-wrap [overflow-wrap:anywhere]">
        {inline(para.join('\n'), `p${k}`)}
      </p>,
    )
  }
  return (
    <div className={`t-body flex min-w-0 flex-col gap-2 text-slate-800 ${className}`} data-testid={testId}>
      {blocks}
    </div>
  )
}
