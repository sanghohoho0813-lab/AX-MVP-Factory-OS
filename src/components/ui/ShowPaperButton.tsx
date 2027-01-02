/**
 * D-1137 [크게 보기] — 지금 열린 창의 인쇄 종이(body 바로 아래 .print-solo)를 그대로 화면 가득 크게.
 * 종이는 창마다 이미 고객용으로 다듬어져 있다(고친 것 · 뺀 줄까지) — 새로 만들지 않고 그 종이를 베껴 보여 준다.
 */
import { useState } from 'react'
import { MonitorUp } from 'lucide-react'
import { ShowScreen } from './ShowScreen'

/** 지금 찍힐 종이를 베낀 것 — 인쇄와 같은 자리에서(맨 나중에 열린 창의 것) */
function paperNow(): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>('body > .print-solo')
  const last = all[all.length - 1]
  return last && last.childElementCount > 0 ? (last.cloneNode(true) as HTMLElement) : null
}

export function PaperCopy({ from }: { from: HTMLElement }) {
  return (
    <div
      ref={(el) => {
        if (el && !el.childElementCount) el.append(...[...from.childNodes].map((n) => n.cloneNode(true)))
      }}
      className="[&_*]:break-inside-auto [&>*]:!p-0"
    />
  )
}

export function ShowPaperButton({ company, title, disabled }: { company: string; title: string; disabled?: boolean }) {
  const [paper, setPaper] = useState<HTMLElement | null>(null)
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setPaper(paperNow())}
        data-testid="show-paper"
        data-guide="fn-show-paper"
        title="고객과 같이 볼 때 — 이 종이만 화면 가득 보여요"
        className="tap t-sub flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-(--radius-control) px-2 font-semibold whitespace-nowrap text-slate-700 hover:bg-slate-100 disabled:cursor-default disabled:text-slate-400 disabled:hover:bg-transparent"
      >
        <MonitorUp aria-hidden="true" className="size-4" /> 크게 보기
      </button>
      {paper && <ShowScreen company={company} pages={[{ key: title, title, node: <PaperCopy from={paper} /> }]} onClose={() => setPaper(null)} />}
    </>
  )
}
