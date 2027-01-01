/**
 * 근로소득 간이세액표 — 소득세법 시행령 별표 2(2026.2.27 개정)를 그대로 낸다(D-1091).
 *
 * 표는 식으로 만들어져 있다(별표 2 제1호의 계산식 · 월급여 구간의 가운데 값 · 10원 미만 버림 · 1,000원 미만은 0원).
 * 그래서 7,106칸을 옮겨 적지 않고 같은 식으로 센다 — 77만 ~ 1,000만 원 646줄 × 가족 1~11명이 표와 원 단위로 같은지 확인했다(2027-01-01 · 시험에 칸마다의 합과 표본이 있다).
 *  - 표 안의 연금보험료공제는 지금 요율이 아니라 표를 만든 값(4.5% · 상한 449만 원)이다 — 실제로 떼는 국민연금과 다르다.
 *  - 근로소득세액공제 한도도 표를 만든 값(66만 · 63만 · 50만 원 사이)이다. 연말정산 때 정확히 다시 정산한다.
 * 표가 다시 개정되면 이 파일만 고친다.
 */

const TABLE_PENSION_RATE = 0.045
const TABLE_PENSION_CAP = 4490000
/** 월 1,000만 원까지가 표 · 넘으면 별표 2 아래쪽 식 */
const TABLE_TOP = 10000000

function earnedDeduction(a: number): number {
  if (a <= 5000000) return a * 0.7
  if (a <= 15000000) return 3500000 + (a - 5000000) * 0.4
  if (a <= 45000000) return 7500000 + (a - 15000000) * 0.15
  if (a <= 100000000) return 12000000 + (a - 45000000) * 0.05
  return Math.min(20000000, 14750000 + (a - 100000000) * 0.02)
}

/** 별표 2 제1호 '특별소득공제 및 특별세액공제 중 일부' — 가족 1명 · 2명 · 3명 이상 */
function specialDeduction(a: number, family: number): number {
  const i = Math.min(family, 3) - 1
  const base = [3100000, 3600000, 5000000][i]
  const [low, mid, high] = [
    [0.04, 0.015, 0.005],
    [0.04, 0.02, 0.01],
    [0.07, 0.05, 0.03],
  ][i]
  let v = a <= 30000000 ? base + a * low : a <= 45000000 ? base + a * low - (a - 30000000) * 0.05 : a <= 70000000 ? base + a * mid : base + a * high
  if (family >= 3 && a > 40000000) v += (a - 40000000) * 0.04
  return v
}

function rateTax(b: number): number {
  if (b <= 14000000) return Math.max(0, b) * 0.06
  if (b <= 50000000) return b * 0.15 - 1260000
  if (b <= 88000000) return b * 0.24 - 5760000
  return b * 0.35 - 15440000
}

function taxCredit(tax: number, a: number): number {
  const raw = tax <= 500000 ? tax * 0.55 : 275000 + (tax - 500000) * 0.3
  const cap = a <= 55000000 ? 660000 : a <= 70000000 ? Math.max(630000, 660000 - (a - 55000000) * 0.5) : Math.max(500000, 630000 - (a - 70000000) * 0.5)
  return Math.min(raw, cap)
}

/** 소수 셈의 아주 작은 오차(120,820원이 120,819.999…로 읽히지 않게) */
const EPS = 1e-7

/** 월급여 한 점에서 식 그대로(10원 미만 버림 → 1,000원 미만 0원) */
function cell(month: number, family: number): number {
  const a = month * 12
  // 기준소득월액은 천 원 미만을, 보험료는 10원 미만을 버린다 — 표가 그렇게 센다
  const pension = Math.floor((Math.min(Math.floor(month / 1000) * 1000, TABLE_PENSION_CAP) * TABLE_PENSION_RATE) / 10 + EPS) * 10 * 12
  const tax = rateTax(a - earnedDeduction(a) - 1500000 * family - pension - specialDeduction(a, family))
  const won = Math.floor(Math.max(0, (tax - taxCredit(tax, a)) / 12) / 10 + EPS) * 10
  return won < 1000 ? 0 : won
}

/** 표의 그 구간 가운데 값 — 150만까지 5천 원 · 300만까지 1만 원 · 1,000만까지 2만 원 칸 */
function bracketMid(month: number): number {
  const step = month < 1500000 ? 5000 : month < 3000000 ? 10000 : 20000
  return Math.floor(month / step) * step + step / 2
}

/** 1,000만 원을 넘는 몫(별표 2 아래쪽) — 비과세를 뺀 월급여 */
function overTop(month: number): number {
  const over = (from: number, rate: number, cut = 1) => (month - from) * cut * rate
  if (month <= 14000000) return over(10000000, 0.35, 0.98) + 25000
  if (month <= 28000000) return 1397000 + over(14000000, 0.38, 0.98)
  if (month <= 30000000) return 6610600 + over(28000000, 0.4, 0.98)
  if (month <= 45000000) return 7394600 + over(30000000, 0.4)
  if (month <= 87000000) return 13394600 + over(45000000, 0.42)
  return 31034600 + over(87000000, 0.45)
}

/**
 * 매달 떼는 소득세(원천징수 100%) — 월급여(비과세 빼고) · 공제대상가족 수(본인 포함).
 * 8세 ~ 20세 자녀 공제(1명 20,830원 · 2명 45,830원 …)는 자녀 나이를 몰라 넣지 않는다 — 있으면 실제로는 그만큼 덜 뗀다.
 */
export function withholdingTax(monthly: number, family: number): number {
  const month = Number.isFinite(monthly) && monthly > 0 ? monthly : 0
  if (month < 770000) return 0
  const n = Math.max(1, Math.floor(Number(family)) || 1)
  const at = (k: number) => {
    if (month < TABLE_TOP) return cell(bracketMid(month), k)
    const top = cell(TABLE_TOP, k)
    return month > TABLE_TOP ? Math.floor((top + overTop(month)) / 10) * 10 : top
  }
  if (n <= 11) return at(n)
  return Math.max(0, at(11) - (at(10) - at(11)) * (n - 11))
}
