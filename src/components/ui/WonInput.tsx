/**
 * 금액 칸 하나 (D-1064) — 적는 동안에는 적은 그대로 두고, 읽은 값만 넘긴다.
 *
 * 예전에는 한 글자 칠 때마다 숫자로 바꿔 다시 그려서 '1.5억' 이 15억, '1억 5천' 이 1조 500만으로 적혔다
 * ('1억' 이 100,000,000 으로 바뀐 뒤에 ' 5천' 이 붙었기 때문). 숫자만 칠 때는 예전처럼 자리점을 찍어 준다.
 *
 * `settle` — 저장이 바로 되는 칸(신청 금액 · 실제 입금액)은 다 적고 잠깐 멈추거나 칸을 떠날 때 한 번만 넘긴다.
 * 그 사이의 '1' 이 저장되어 '받을 때가 됐어요' 같은 알림이 먼저 뜨지 않게.
 */
import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react'
import { formatKrw, wonOf } from '../../lib/format'

const shownOf = (won: number | null) => (won !== null && won > 0 ? won.toLocaleString('ko-KR') : '')
/** 읽은 값 — 빈 칸 · 0 · 못 읽음은 모두 null */
const readOf = (text: string): number | null => {
  const n = wonOf(text)
  return n !== null && Number.isFinite(n) && n > 0 ? n : null
}
/** 단위가 이어질 수도 있는 작은 숫자('1' · '3,000')는 멈춰 있어도 아직 저장하지 않는다 */
const looksDone = (text: string, won: number | null) => won !== null && (won >= 10_000 || /[억만]/.test(text))

export function WonInput({
  value,
  onValue,
  settle = false,
  showRead = false,
  onMinus,
  onBlur,
  onKeyDown,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: number | null
  onValue: (won: number | null) => void
  settle?: boolean
  /** 단위로 적은 금액을 어떻게 읽었는지 칸 아래에 */
  showRead?: boolean
  /** '-220만' 처럼 적었을 때 — 값은 넘기지 않는다 */
  onMinus?: (minus: boolean) => void
}) {
  /** null = 적는 중이 아님(저장된 값을 그린다) */
  const [text, setText] = useState<string | null>(null)
  /** 읽은 금액 줄은 칸을 떠난 뒤 잠깐 더 둔다 — 줄이 사라지며 아래 단추가 밀려 누른 것이 빗나가지 않게 */
  const [read, setRead] = useState<number | null>(null)
  const hide = useRef(0)
  const wait = useRef<{ timer: number; text: string } | null>(null)
  const give = useRef(onValue)
  useEffect(() => {
    give.current = onValue
  })

  const flush = () => {
    const w = wait.current
    if (!w) return
    window.clearTimeout(w.timer)
    wait.current = null
    const won = readOf(w.text)
    // 글자는 있는데 못 읽었으면 있던 금액을 지우지 않는다
    if (won === null && w.text.trim() !== '' && !/^[\s,0]*$/.test(w.text)) return
    give.current(won)
  }
  useEffect(
    () => () => {
      flush()
      window.clearTimeout(hide.current)
    },
    [],
  )

  return (
    <>
      <input
        inputMode="numeric"
        {...rest}
        value={text ?? shownOf(value)}
        onChange={(e) => {
          const raw = e.target.value
          if (onMinus) {
            const minus = /^\s*[-−–]/.test(raw)
            onMinus(minus)
            if (minus) return
          }
          const won = readOf(raw)
          // 숫자만이면 자리점 · 엑셀 · 통장에서 붙여 온 '3,300,000.00' 은 원 단위로 정리해서 보인다('1.5' 는 '1.5억' 을 적는 중일 수 있다)
          const next = /^[\d,]*$/.test(raw) || /^\s*\d[\d,]{3,}\.\d+\s*$/.test(raw) ? shownOf(won) : raw
          setText(next)
          if (showRead) setRead(/[억만천백십.]/.test(raw) ? won : null)
          if (!settle) return onValue(won)
          if (wait.current) window.clearTimeout(wait.current.timer)
          wait.current = { text: raw, timer: window.setTimeout(() => looksDone(raw, won) && flush(), 500) }
        }}
        onBlur={(e) => {
          flush()
          setText(null)
          if (read !== null) hide.current = window.setTimeout(() => setRead(null), 600)
          onBlur?.(e)
        }}
        onKeyDown={(e) => {
          if (settle && e.key === 'Enter') e.currentTarget.blur()
          onKeyDown?.(e)
        }}
      />
      {showRead && read !== null && (
        <span className="mt-0.5 block text-[0.875rem] text-slate-500" data-testid="won-read">
          {formatKrw(read)}
        </span>
      )}
    </>
  )
}
