/** AI 답 한 장 → 복사 · 저장할 글 */
import type { AssistAnswer } from './client'

export function answerText(a: AssistAnswer | null, raw: string): string {
  if (!a) return raw
  const lines = [a.headline, '']
  a.items.forEach((it, i) => {
    lines.push(`${i + 1}. ${it.title}${it.tag ? ` [${it.tag}]` : ''}${it.amount ? ` · ${it.amount}` : ''}${it.when ? ` · ${it.when}` : ''}`)
    if (it.detail) lines.push(`   ${it.detail}`)
    for (const o of it.outline ?? []) lines.push(`   - ${o}`)
    if (it.body) lines.push('', it.body, '')
  })
  if (a.next?.length) lines.push('', '바로 할 일', ...a.next.map((n) => `- ${n}`))
  if (a.caution) lines.push('', `확인할 점: ${a.caution}`)
  return lines.join('\n').trim()
}
