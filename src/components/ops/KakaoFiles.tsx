/**
 * D-1036 카톡으로 받은 파일 → 서류함. 대화를 적은 바로 뒤 이어지는 한 걸음.
 *
 * 예전에는 '카톡에서 내려받아 서류함에 올려 주세요' 라는 글로 끝났다 — 무엇을 받았는지 외워서 업체 화면을 찾아가 다시 올려야 했다.
 *  - 대화에 있던 파일 이름을 보여 주고, 고른 파일을 그 업체 '서류 올리기' 로 넘긴다(칸 나누기 · 저장 · 확인은 늘 쓰던 그 창)
 *  - 대화에 파일 이름이 있다고 받은 것으로 적지 않는다 — 서류함에 저장된 것만 받은 것이다
 *  - 나중에 하면 할 일 한 줄(내일) — 잊지 않게
 */
import { useRef, useState } from 'react'
import { Button } from '../ui/Button'

/** 파일 이름 다섯까지 · 사진은 장 수로 */
export function KakaoFiles({ files, busy, onPick, onLater }: { files: readonly string[]; busy: boolean; onPick: (files: File[]) => void; onLater: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const named = files.filter((f) => f !== '사진')
  const photos = files.length - named.length
  const rows = [...named.slice(0, 5), ...(named.length > 5 ? [`그 밖에 ${named.length - 5}개`] : []), ...(photos ? [photos > 1 ? `사진 · 동영상 ${photos}번` : '사진 · 동영상'] : [])]
  const take = (list: FileList | null) => {
    const got = [...(list ?? [])]
    if (got.length && !busy) onPick(got)
  }
  return (
    <div
      className={`flex flex-col gap-3 rounded-(--radius-panel) ${over ? 'outline-2 outline-offset-4 outline-brand-500' : ''}`}
      data-testid="kakao-files-step"
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        take(e.dataTransfer.files)
      }}
    >
      <p className="t-body break-keep text-slate-800">대화는 적어 뒀어요. 카톡으로 받은 파일도 이 업체 서류함에 넣을까요?</p>
      <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200 px-3" data-testid="kakao-files-list">
        {rows.map((r, i) => (
          <li key={`${r}-${i}`} className="t-sub py-2 text-slate-800 [overflow-wrap:anywhere]">
            {r}
          </li>
        ))}
      </ul>
      <p className="t-sub break-keep text-slate-600">
        <span className="hidden md:inline">PC 카톡에서 받은 파일은 보통 [문서 › 카카오톡 받은 파일] 폴더에 있어요. 이 창에 끌어다 놓아도 돼요.</span>
        <span className="md:hidden">카톡에서 먼저 저장한 파일 · 사진을 골라 주세요. 어느 칸인지는 알아서 나눠 드려요.</span>
      </p>
      <input ref={input} type="file" multiple className="sr-only" aria-label="카톡으로 받은 파일 고르기" data-testid="kakao-files-input" onChange={(e) => { take(e.target.files); e.target.value = '' }} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" disabled={busy} onClick={onLater} data-testid="kakao-files-later" className="tap t-sub mr-auto min-h-10 font-semibold text-slate-600 hover:text-brand-700 hover:underline">
          나중에 — 내일 할 일로
        </button>
        <Button variant="primary" disabled={busy} onClick={() => input.current?.click()} data-testid="kakao-files-pick">
          파일 고르기
        </Button>
      </div>
    </div>
  )
}
