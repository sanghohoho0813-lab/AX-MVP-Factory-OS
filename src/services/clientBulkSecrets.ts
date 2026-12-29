/**
 * D-1017 고객 목록에서 넣지 않는 것 — 주민등록번호 · 비밀번호.
 *
 * 저장하지 않는다는 약속(CLAUDE.md '절대 하지 않는 것')이라 **칸을 읽기 전에 모든 칸**에 한 번 돌린다(메모뿐 아니라 이름 · 주소 · 업종 칸도).
 * 뺀 자리에는 무엇을 뺐는지 남기고, 비밀이 아닌 글(날짜 옆 금액 · 전화 · '비밀번호 변경 후 재무제표 요청')은 그대로 둔다. 규칙 코드다(AI 아님).
 */
import { corpNoChecksumOk } from './koreanDocParser'

const HIDDEN_RRN = '(주민등록번호는 넣지 않음)'
const HIDDEN_PW = '(비밀번호는 넣지 않음)'
const HIDDEN_LOGIN = '(계정 정보는 넣지 않음)'

/** 비밀번호를 가리키는 말 — 영어 줄임말은 다른 낱말의 일부가 아닐 때만 */
const PW_WORD = String.raw`비밀\s*번호|비\s*번(?!호|째)|패스워드|암호(?!화)|(?<![A-Za-z])(?:p\s*[/.]?\s*w|pwd|password|passwd|passcode)(?![A-Za-z])`
/** 'PASS 인증 · 1차 pass · OTP' 처럼 다른 뜻으로도 쓰는 말 — 바로 뒤에 암호 꼴(영문 · 숫자 네 자 넘게)이 이어질 때만 */
const MAYBE_PW = String.raw`(?<![A-Za-z])(?:pass|pin|otp)(?![A-Za-z])`
const PW_HEAD = new RegExp(`${PW_WORD}|^(?:pass|pin|otp)$`, 'i')
/** 로그인하는 곳 — 그 칸(또는 그 말 뒤)의 'gana01 / gana!2345' 는 비밀번호라고 안 적혀 있어도 계정이다 */
const SITE = String.raw`홈택스|위택스|이택스|국세청|4\s*대\s*보험|공단|건강보험|국민연금|고용보험|정부24|(?:공동|공인|금융)\s*인증서`
const LOGIN_HEAD = new RegExp(String.raw`${SITE}|로그인|접속|^\s*(?:사이트\s*)?(?:계정(?:\s*정보)?|아이디|id)\s*$`, 'i')

/** 전각 글자('ｐｗ　１２３４') → 보통 글자 — 거르기를 피해 가지 않게 */
const half = (v: string) => (/[！-～　]/.test(v) ? v.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/　/g, ' ') : v)

/** 제목이 비밀 칸인가 — 고르개로도 넣지 못한다('주민세' 는 아니다) */
export const isSecretHead = (head: string): boolean => /주민(?!세)|외국인\s*등록/.test(head) || PW_HEAD.test(half(head).trim())

/** 비밀번호 이야기가 든 말인가 — 카톡은 '비밀번호 알려 주세요' 다음 말에 암호만 따로 온다 */
export const saysSecret = (text: string): boolean => new RegExp(`${PW_WORD}|주민\\s*(?:등록)?\\s*번호`, 'i').test(half(text))
export const HIDDEN_SECRET = HIDDEN_PW

const thisYear = () => new Date().getFullYear()
/** (19)65-03-01 + 뒤 일곱 자리(가린 것도). 가운데는 줄표 · 점 · 빈칸 · 괄호 · 쌍점 무엇이든 */
const RRN = /(?<![0-9])(?<!\d[-.])(19|20)?([0-9]{2})([./-]?)([0-9]{2})([./-]?)([0-9]{2})([\s\-‐‑‒–—−~_./·:)]*)([1-8])([0-9*xX●○•＊]{6}|[0-9*]{3}[-\s][0-9*]{3})(?![0-9])/g

/** 글 속 주민등록번호를 뺀다 — '법인번호 …' 와 날짜 옆 금액('2026-11-30 3300000 입금')은 그대로 */
function withoutPersonNumber(text: string, put: string): string {
  if (!/[0-9]{2}/.test(text)) return text
  const named = /주민|외국인\s*등록/.test(text)
  return text.replace(RRN, (m: string, cent: string | undefined, yy: string, s1: string, mm: string, s2: string, dd: string, gap: string, g: string, tail: string, at: number) => {
    const before = text.slice(0, at)
    if (/법인[^,\n]*$/.test(before)) return m
    const masked = /[*xX●○•＊]/.test(tail)
    if (Number(mm) < 1 || Number(mm) > 12 || Number(dd) < 1 || Number(dd) > 31) return m
    if (named || masked) return put
    // 뒤 첫 자리가 가리키는 세기로 — 95살이 넘거나 아직 안 태어난 사람은 사람 번호가 아니다('250301-1234567' 은 1925년생)
    const born = ('1256'.includes(g) ? 1900 : 2000) + Number(yy)
    if (born < thisYear() - 95 || born > thisYear() || (cent && Number(cent) * 100 !== born - Number(yy))) return m
    // 법인등록번호는 등기소 번호(11 ~ 28 …)로 시작하고 끝자리 검사가 맞는다
    if (Number(yy) >= 11 && Number(yy) <= 28 && corpNoChecksumOk(m)) return m
    // 여섯 자리 바로 뒤에 줄표로 이어진 것(또는 붙여 쓴 열세 자리)이 보통 꼴이다
    const recent = Number(yy) >= 10 && Number(yy) <= thisYear() - 2000 + 3
    if (recent && /0{3}$/.test(tail)) return m
    const tight = !cent && !s1 && !s2 && (gap === '' || /[-‐‑‒–—−~_]/.test(gap))
    if (tight) return /[A-Za-z]-?$/.test(before) ? m : put
    // 띄어 쓴 것 — 앞이 요즘 날짜로 읽히거나 뒤가 돈('원' · 0 으로 끝남)이면 날짜와 금액이다
    const money = /^\s*(?:원|만)/.test(text.slice(at + m.length)) || /0{3}$/.test(tail)
    return money || recent || Number(yy) < 10 ? m : put
  })
}

const PHONE = /^\(?0\d{1,2}\)?[-.\s]?\d{3,4}[-.\s]?\d{4}/
const DATE = /^(?:\d{2}|\d{4})[./-]\d{1,2}(?:[./-]\d{1,2})?(?![\d])/
const EMAIL = /^[^\s@/]+@[^\s@/]+\.[A-Za-z]{2,}/

/** 비밀번호라는 말 뒤의 암호를 뺀다 — 한글 이야기 · 전화 · 날짜가 시작되면 거기서 멈춘다 */
function withoutPassword(text: string, put: string): string {
  const re = new RegExp(`(${PW_WORD})|(${MAYBE_PW})`, 'gi')
  if (!re.test(text)) return text
  return text
    .split('\n')
    .map((line) => {
      let out = ''
      let rest = line
      for (;;) {
        const hit = new RegExp(`(${PW_WORD})|(${MAYBE_PW})`, 'i').exec(rest)
        if (!hit) return (out + rest).replace(/\s{2,}/g, ' ').replace(/[\s,;|/·-]+$/, '')
        const sure = !!hit[1]
        const after = rest.slice(hit.index + hit[0].length)
        const lead = /^\s*[)\]]?\s*(?:[([][가-힣\s]{1,12}[)\]])?\s*(?:은|는|이|가|is\s)?\s*([:=]|→|->|=>)?\s*[([]?\s*/.exec(after)
        let i = lead?.[0].length ?? 0
        let took = 0
        while (i < after.length) {
          const tail = after.slice(i)
          if (PHONE.test(tail) || DATE.test(tail) || EMAIL.test(tail)) break
          const word = /^[^\s,;|]+/.exec(tail)?.[0] ?? ''
          if (!word) break
          const plain = /^[가-힣]+[).\]]*$/.test(word)
          // '비밀번호: 사과나무' 는 암호 · '비밀번호 변경 후' 는 이야기. 'pass' 는 암호 꼴이 이어질 때만
          if (plain && !(took === 0 && lead?.[1])) break
          if (!plain && (word.length < 3 || (!sure && took === 0 && !/^[\x21-\x7e]{4,}$/.test(word)))) break
          if (!plain && /^\d{1,3}(?:개|건|명|차|번|회|원)/.test(word)) break
          took++
          i += word.length
          // 이어지는 암호 조각('gana!2345 , 5678')까지 — 다음이 한글이면 멈춘다
          const gap = /^\s*[,;|/]?\s*/.exec(after.slice(i))?.[0] ?? ''
          if (!/^[\x21-\x7e]/.test(after.slice(i + gap.length))) break
          i += gap.length
        }
        if (!took) {
          out += rest.slice(0, hit.index + hit[0].length)
          rest = after
          continue
        }
        const head = rest.slice(0, hit.index).replace(/[\s([]+$/, '')
        out += `${head}${(out + head) && put ? ' ' : ''}${put}`
        rest = after.slice(i).replace(/^[)\]]/, '')
        if (rest && !/^[\s,;|/]/.test(rest)) rest = ` ${rest}`
      }
    })
    .join('\n')
}

const ID = String.raw`[A-Za-z][A-Za-z0-9._-]{3,}`
const PW = String.raw`(?=[\x21-\x7e]*[A-Za-z0-9])(?=[\x21-\x7e]*[\d!@#$%^&*?~])[\x21-\x2b\x2d\x2e\x30-\x7e]{4,}`
/** '홈택스 dara01/dara!2345' — 곳 이름 뒤의 아이디 / 비밀번호 */
const SITE_LOGIN = new RegExp(String.raw`(${SITE})(\s*[:：]?\s*)${ID}\s*[/,]\s*${PW}`, 'gi')
/** 곳 이름이 없어도 — 뒤가 기호 섞인 암호 꼴이면 */
const ANY_LOGIN = new RegExp(String.raw`(?<![\w/.@-])${ID}\s*/\s*(?=[\x21-\x7e]*[A-Za-z])(?=[\x21-\x7e]*\d)(?=[\x21-\x7e]*[!@#$%^&*?~])[\x21-\x2b\x2d\x2e\x30-\x7e]{6,}`, 'g')
const withoutLogin = (text: string): string => (text.includes('/') || text.includes(',') ? text.replace(SITE_LOGIN, `$1 ${HIDDEN_LOGIN}`).replace(ANY_LOGIN, HIDDEN_LOGIN) : text)

/** 메모로 갈 글 — 뺀 자리에 무엇을 뺐는지 남긴다 */
export const scrubSecrets = (text: string): string => withoutPassword(withoutLogin(withoutPersonNumber(half(text), HIDDEN_RRN).split(`(${HIDDEN_RRN})`).join(HIDDEN_RRN).split(`(${HIDDEN_RRN}`).join(HIDDEN_RRN)), HIDDEN_PW).trim()

/** 한 칸 — 제목까지 보고 거른다. 로그인 칸의 아이디 · 비밀번호는 통째로 */
export function scrubCell(raw: string, head = ''): string {
  if (!raw || isSecretHead(head)) return ''
  if (/법인/.test(head) && corpNoChecksumOk(raw)) return raw
  const text = half(raw)
  if (LOGIN_HEAD.test(head) && text.split(/[\s,/]+/).some((t) => /^[\x21-\x7e]{4,}$/.test(t) && /[A-Za-z]/.test(t) && /[\d!#$%^&*?]/.test(t) && !/@.+\.\w/.test(t))) return HIDDEN_LOGIN
  return scrubSecrets(text)
}
/** 그 칸에서 무엇을 뺐는가 — 화면에 몇 칸인지 알린다 */
export const isScrubbed = (text: string): boolean => [HIDDEN_RRN, HIDDEN_PW, HIDDEN_LOGIN].some((h) => text.includes(h))

/** 이름 · 주소처럼 한 가지를 적는 칸 — 뺀 자리에 글을 남기지 않는다 */
export const withoutMarks = (text: string): string =>
  [HIDDEN_RRN, HIDDEN_PW, HIDDEN_LOGIN]
    .reduce((t, h) => t.split(h).join(''), text)
    .replace(/[(（[]\s*[)）\]]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
