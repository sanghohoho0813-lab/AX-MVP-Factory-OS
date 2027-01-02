/**
 * D-1135 큐알코드 — 이 기기에서만 그린다(바깥 서비스에 주소를 보내지 않는다).
 * 주소 한 줄이면 되므로 글자 그대로(바이트) · 오류 정정 M · 1 ~ 10판(213바이트)까지만 만든다. 더 길면 null.
 * 규격: ISO/IEC 18004. 고치면 qa 용 읽기 시험(test:introcard)으로 다시 읽어 본다.
 */

/** 판마다 [정정 글자 수, 묶음 1 개수, 묶음 1 자료 글자 수, 묶음 2 개수, 묶음 2 자료 글자 수] — 정정 수준 M */
const BLOCKS: readonly (readonly [number, number, number, number, number])[] = [
  [10, 1, 16, 0, 0],
  [16, 1, 28, 0, 0],
  [26, 1, 44, 0, 0],
  [18, 2, 32, 0, 0],
  [24, 2, 43, 0, 0],
  [16, 4, 27, 0, 0],
  [18, 4, 31, 0, 0],
  [22, 2, 38, 2, 39],
  [22, 3, 36, 2, 37],
  [26, 4, 43, 1, 44],
]
/** 맞춤 무늬 가운데 자리 */
const ALIGN: readonly (readonly number[])[] = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]

const EXP = new Uint8Array(512)
const LOG = new Uint8Array(256)
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x
  LOG[x] = i
  x <<= 1
  if (x & 256) x ^= 0x11d
}
for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255]
const mul = (a: number, b: number): number => (a && b ? EXP[LOG[a] + LOG[b]] : 0)

/** 정정 글자 만들기(리드 솔로몬) */
function correction(data: readonly number[], size: number): number[] {
  let gen = [1]
  for (let i = 0; i < size; i += 1) {
    const next = new Array<number>(gen.length + 1).fill(0)
    gen.forEach((g, j) => {
      next[j] ^= g
      next[j + 1] ^= mul(g, EXP[i])
    })
    gen = next
  }
  const rem = [...data, ...new Array<number>(size).fill(0)]
  for (let i = 0; i < data.length; i += 1) {
    const k = rem[i]
    if (k) gen.forEach((g, j) => (rem[i + j] ^= mul(g, k)))
  }
  return rem.slice(data.length)
}

/** 형식 · 판 정보에 붙는 나머지(BCH) */
function bch(value: number, poly: number, bits: number): number {
  let v = value << bits
  const top = 31 - Math.clz32(poly)
  for (let i = 31 - Math.clz32(v | 1); i >= top; i -= 1) if ((v >> i) & 1) v ^= poly << (i - top)
  return (value << bits) | v
}

const MASKS: readonly ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
]

/** 읽기 어려운 모양 점수 — 낮을수록 좋다 */
function penalty(m: readonly boolean[][]): number {
  const n = m.length
  let p = 0
  const line = (at: (i: number) => boolean) => {
    let run = 1
    for (let i = 1; i <= n; i += 1) {
      if (i < n && at(i) === at(i - 1)) run += 1
      else {
        if (run >= 5) p += run - 2
        run = 1
      }
    }
    for (let i = 0; i + 11 <= n; i += 1) {
      let s = ''
      for (let k = 0; k < 11; k += 1) s += at(i + k) ? '1' : '0'
      if (s === '10111010000' || s === '00001011101') p += 40
    }
  }
  for (let i = 0; i < n; i += 1) {
    line((k) => m[i][k])
    line((k) => m[k][i])
  }
  let dark = 0
  for (let r = 0; r < n; r += 1)
    for (let c = 0; c < n; c += 1) {
      if (m[r][c]) dark += 1
      if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) p += 3
    }
  return p + Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10
}

/** 글 → 검은 칸(true) 판. 너무 길면 null */
export function qrMatrix(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)]
  const version = BLOCKS.findIndex(([, a, da, b, db], i) => bytes.length + (i >= 9 ? 3 : 2) <= a * da + b * db) + 1
  if (!version || !bytes.length) return null
  const [ecc, n1, d1, n2, d2] = BLOCKS[version - 1]
  const room = n1 * d1 + n2 * d2

  // 자료 줄 — 바이트 방식(0100) · 길이 · 글 · 끝 · 채움
  let bits = '0100' + bytes.length.toString(2).padStart(version > 9 ? 16 : 8, '0') + bytes.map((b) => b.toString(2).padStart(8, '0')).join('')
  bits += '0'.repeat(Math.min(4, room * 8 - bits.length))
  bits += '0'.repeat((8 - (bits.length % 8)) % 8)
  const data: number[] = []
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8), 2))
  for (let i = 0; data.length < room; i += 1) data.push(i % 2 ? 0x11 : 0xec)

  // 묶음으로 나눠 정정 글자를 붙이고 번갈아 놓는다
  const blocks: number[][] = []
  for (let i = 0, at = 0; i < n1 + n2; i += 1) {
    const len = i < n1 ? d1 : d2
    blocks.push(data.slice(at, at + len))
    at += len
  }
  const fixes = blocks.map((b) => correction(b, ecc))
  const words: number[] = []
  for (let i = 0; i < Math.max(d1, d2); i += 1) for (const b of blocks) if (i < b.length) words.push(b[i])
  for (let i = 0; i < ecc; i += 1) for (const f of fixes) words.push(f[i])

  const n = version * 4 + 17
  const grid: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false))
  const fixed: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false))
  const put = (r: number, c: number, on: boolean) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return
    grid[r][c] = on
    fixed[r][c] = true
  }
  // 세 귀퉁이 · 줄 무늬 · 맞춤 무늬
  for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]])
    for (let r = -1; r <= 7; r += 1)
      for (let c = -1; c <= 7; c += 1) {
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3))
        put(r0 + r, c0 + c, ring !== 2 && ring <= 3)
      }
  for (let i = 8; i < n - 8; i += 1) {
    put(6, i, i % 2 === 0)
    put(i, 6, i % 2 === 0)
  }
  const spots = ALIGN[version - 1]
  for (const r of spots)
    for (const c of spots) {
      if ((r === 6 && c === 6) || (r === 6 && c === n - 7) || (r === n - 7 && c === 6)) continue
      for (let y = -2; y <= 2; y += 1) for (let x = -2; x <= 2; x += 1) put(r + y, c + x, Math.max(Math.abs(y), Math.abs(x)) !== 1)
    }
  // 형식 자리(값은 가림 무늬를 고른 뒤) · 판 정보
  const format = (on: (i: number) => boolean) => {
    for (let i = 0; i < 15; i += 1) {
      const v = on(i)
      // 왼쪽 위
      if (i < 6) put(i, 8, v)
      else if (i < 8) put(i + 1, 8, v)
      else if (i === 8) put(8, 7, v)
      else put(8, 14 - i, v)
      // 오른쪽 위 · 왼쪽 아래
      if (i < 8) put(8, n - 1 - i, v)
      else put(n - 15 + i, 8, v)
    }
    put(n - 8, 8, true)
  }
  format(() => false)
  if (version >= 7) {
    const info = bch(version, 0x1f25, 12)
    for (let i = 0; i < 18; i += 1) {
      const on = ((info >> i) & 1) === 1
      put(Math.floor(i / 3), (i % 3) + n - 11, on)
      put((i % 3) + n - 11, Math.floor(i / 3), on)
    }
  }
  // 자료 놓기 — 오른쪽 아래부터 두 칸씩 위아래로
  let k = 0
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right -= 1
    for (let j = 0; j < n; j += 1) {
      const r = up ? n - 1 - j : j
      for (const c of [right, right - 1]) {
        if (fixed[r][c]) continue
        grid[r][c] = k < words.length * 8 && ((words[k >> 3] >> (7 - (k & 7))) & 1) === 1
        k += 1
      }
    }
  }
  // 가림 무늬 여덟 가지 가운데 가장 읽기 좋은 것
  let best: boolean[][] | null = null
  let low = Infinity
  MASKS.forEach((mask, id) => {
    const info = bch(id, 0x537, 10) ^ 0x5412
    format((i) => ((info >> i) & 1) === 1)
    const out = grid.map((row, r) => row.map((v, c) => (fixed[r][c] ? v : v !== mask(r, c))))
    const p = penalty(out)
    if (p < low) {
      low = p
      best = out
    }
  })
  return best
}

/** 그림 글(SVG) 조각 — 검은 칸을 한 길로. 둘레 흰 자리(4칸)는 부르는 쪽이 비워 둔다 */
export function qrPath(text: string, x: number, y: number, size: number): string {
  const m = qrMatrix(text)
  if (!m) return ''
  const s = size / m.length
  const f = (v: number) => Number(v.toFixed(3))
  let d = ''
  m.forEach((row, r) => {
    for (let c = 0; c < row.length; c += 1) {
      if (!row[c]) continue
      let e = c
      while (e + 1 < row.length && row[e + 1]) e += 1
      d += `M${f(x + c * s)} ${f(y + r * s)}h${f((e - c + 1) * s)}v${f(s)}h${f(-(e - c + 1) * s)}z`
      c = e
    }
  })
  return d
}
