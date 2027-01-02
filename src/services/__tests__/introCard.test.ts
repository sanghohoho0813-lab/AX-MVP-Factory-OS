/** D-1135 내 소개 한 장 — 적힌 것만 · 이름 · 계좌가 새지 않게 · 큐알은 읽히게 */
const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
} as Storage
;(globalThis as unknown as { window: unknown }).window = { localStorage: globalThis.localStorage, location: { search: '', href: 'http://localhost/', pathname: '/', origin: 'https://os.example.com' }, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true }

import { createHash } from 'node:crypto'
import type { ClientOpsRecord } from '../../types/clientOps'
const { emptyBrand } = await import('../brandProfile')
const { INTRO_W, buildIntro, introDoubts, introFrom, introReady, introSvg, introText, loadIntro, normalizeIntro, saveIntro, splitItems } = await import('../introCard')
const { qrMatrix, qrPath } = await import('../../lib/qr')
const { svgSrc } = await import('../../lib/svgPng')
const { normalizeClientOps } = await import('../clientOpsService')
const { pickTrack, trackItems } = await import('../trackRecord')
const { pickVoices, voiceKey } = await import('../clientReviews')
const { customerWho } = await import('../customerWho')

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log(`FAIL  ${name}`, got === undefined ? '' : JSON.stringify(got))
  }
}

/* ---- 큐알 — 바깥 만들개가 그린 것과 한 칸까지 같고(견본 다섯), 길면 만들지 않는다 ---- */
const sha = (t: string) => createHash('sha1').update((qrMatrix(t) ?? []).flat().map((v) => (v ? '1' : '0')).join('')).digest('hex').slice(0, 16)
const gold: [string, string][] = [
  ['https://os.example.com/ask/abcdefghij0123456789', '5718daa545d9cc4f'],
  ['https://os.example.com/ask/abcdefghij0123456789?by=ab12cd3', 'c28ca36efc228015'],
  ['가나다라마바사 '.repeat(6) + '끝', '29820a16f6788ccd'],
  ['A'.repeat(150), '791ba1cfa5fa6eb8'],
  ['B'.repeat(213), 'aa90d70266cf5bfe'],
]
for (const [t, want] of gold) check(`IC1 큐알 ${t.slice(0, 30)}…`, sha(t) === want, sha(t))
check('IC1b 너무 길거나 비면 만들지 않는다', qrMatrix('C'.repeat(214)) === null && qrMatrix('') === null && qrPath('', 0, 0, 100) === '')

/* ---- 내 정보에서 옮겨 오기 ---- */
const brand = { ...emptyBrand(), name: '박성훈', company: '성훈경영컨설팅', specialties: '정책자금(중진공, 신보) · 고용지원금 · 기업부설연구소 등', audience: '직원 10명 안팎 제조업 대표님', intro: '서류부터 사후관리까지 한 사람이 챙깁니다. 늘 직접 찾아뵙습니다.', facts: '은행 기업대출 15년 · 상담 120곳\n2026년 12월까지 기록 기준 — 벤처인증 3곳', phone: '010-1234-5678', bank: '국민 123-45-678901 박성훈', bizNo: '123-45-67890', address: '서울시 강남구 테헤란로 1', remember: '수수료는 말하지 않기' }
check('IC2 괄호 안은 나누지 않는다 · 끝의 등은 뺀다', JSON.stringify(splitItems(brand.specialties)) === JSON.stringify(['정책자금(중진공, 신보)', '고용지원금', '기업부설연구소']), splitItems(brand.specialties))
const d = introFrom(brand)
check('IC3 한 줄 · 하는 일 · 경력은 적힌 것만 · 기록에서 센 줄은 두 번 안 적음', d.line === '서류부터 사후관리까지 한 사람이 챙깁니다' && d.does.length === 3 && JSON.stringify(d.career) === JSON.stringify(['은행 기업대출 15년', '상담 120곳']) && d.track.length === 0 && d.voices.length === 0, d)
check('IC3b 아무것도 안 적은 분 — 지어내지 않고 아직 못 보낸다', !introReady(buildIntro(introFrom(emptyBrand()), { name: '박성훈', company: '', phone: '', link: '' }, { track: [], voices: [] })))
check('IC3c 긴 한 줄은 자르지 않고 비운다', introFrom({ ...emptyBrand(), intro: '가'.repeat(61) }).line === '')
check('IC3d 전문분야가 없으면 업종으로', introFrom({ ...emptyBrand(), industry: '정책자금 컨설팅' }).does.join() === '정책자금 컨설팅')

/* ---- 업체 기록에서 — 고른 것만 · 이름은 안 나간다 ---- */
const at = '2026-12-20T03:00:00.000Z'
const client = (o: Record<string, unknown>): ClientOpsRecord => normalizeClientOps({ id: 'c1', companyName: '새봄푸드', representativeName: '박은영', contactPhone: '010-1111-2222', status: 'completed', industry: '식품 제조', businessAddress: '충북 청주시 흥덕구', createdAt: at, updatedAt: at, services: { venture: { status: 'done', dueDate: '', nextStep: '', note: '', startedAt: at, completedAt: at, waitingSince: null, updatedAt: at } }, ...o }) as ClientOpsRecord
const list = [client({ reviews: [{ id: 'rv1', at: '2026-12-21', text: '덕분에 벤처인증을 수월하게 받았습니다.', use: 'hidden', work: '벤처인증' }, { id: 'rv2', at: '2026-12-22', text: '아직 여쭤보지 않은 글', use: 'no' }] })]
const items = trackItems(list)
const picked = { ...d, track: items.map((x) => x.key), voices: [voiceKey('c1', 'rv1'), voiceKey('c1', 'rv2')] }
const doc = buildIntro(picked, { name: brand.name, company: brand.company, phone: brand.phone, link: 'https://os.example.com/ask/abcdefghij0123456789' }, { track: pickTrack(items, picked.track).map((x) => x.text), voices: pickVoices(list, picked.voices) })
const text = introText(doc, { to: customerWho(list[0]), sender: '박성훈' })
const { svg, height } = introSvg(doc)
check('IC4 글 — 받는 분 · 하는 일 · 결과 · 후기 · 연락처', text.startsWith('안녕하세요, 박은영 대표님. 박성훈입니다.\n제가 하는 일을 한 장으로 정리해 보내 드립니다.') && text.includes('[도와드리는 일]\n· 정책자금(중진공, 신보)') && /\[함께한 결과\]\n· .*벤처/.test(text) && text.includes('덕분에 벤처인증을') && text.endsWith('전화 010-1234-5678\n상담 신청 https://os.example.com/ask/abcdefghij0123456789'), text)
for (const [what, body] of [['글', introText(doc, { sender: '박성훈' })], ['그림', svg]] as const) check(`IC5 ${what}에 회사 · 대표 이름 · 계좌 · 등록번호 · 주소 · 허락 안 받은 후기 0`, !/새봄푸드|박은영|1111|678901|67890|테헤란로|흥덕|수수료|여쭤보지/.test(body), body.match(/새봄푸드|박은영|1111|678901|67890|테헤란로|흥덕|수수료|여쭤보지/)?.[0])
check('IC6 첫 인사 뒤에는 인사를 되풀이하지 않는다', introText(doc, { to: '박은영 대표님', sender: '박성훈', after: true }).startsWith('제가 하는 일을'))
check('IC7 그림 — 폭 그대로 · 큐알이 있고 · 줄이 종이 안에', svg.includes(`width="${INTRO_W}" height="${height}"`) && /<path d="M/.test(svg) && [...svg.matchAll(/<text x="[\d.]+" y="([\d.]+)"/g)].every((m) => Number(m[1]) < height - 20), { height })
const bare = introSvg(buildIntro({ ...d, phone: false, link: false, career: [], who: '', line: '' }, { name: '박성훈', company: '', phone: '010', link: 'x' }, { track: [], voices: [] }))
check('IC8 끈 것 · 비운 칸은 그림에 없다', !/편하게 연락|<path|지나온 길|이런 분께|010/.test(bare.svg) && bare.height < height)
const nasty = introSvg(buildIntro({ ...d, does: ['<script>alert(1)</script> & "따옴표"'] }, { name: '박<b>', company: '', phone: '', link: '' }, { track: [], voices: [] }))
check('IC9 꺾쇠 · 따옴표가 그림을 깨지 않는다', !/<script|<b>/.test(nasty.svg) && nasty.svg.includes('&lt;script&gt;'))
check('IC10 결과를 약속하거나 대신 해 준다는 말은 알린다', introDoubts({ ...d, does: ['정책자금 신청 대행', '고용지원금 확인'], line: '승인율 98%' }).length === 2 && introDoubts(d).length === 0, introDoubts({ ...d, does: ['정책자금 신청 대행'], line: '승인율 98%' }))

/* ---- 기억하기 — 고친 글 그대로 · 다른 작업공간에서는 안 보인다 ---- */
check('IC11 처음에는 없다', (await loadIntro(null)) === null)
await saveIntro(null, picked)
check('IC12 다시 읽으면 그대로', JSON.stringify(await loadIntro(null)) === JSON.stringify(normalizeIntro(picked)), await loadIntro(null))
check('IC13 이상한 값은 다듬는다', JSON.stringify(normalizeIntro({ line: 3, does: ['가', '가', ' 나  다 ', 5], phone: false })) === JSON.stringify({ line: '', does: ['가', '나 다'], who: '', career: [], track: [], voices: [], phone: false, link: true }), normalizeIntro({ line: 3, does: ['가', '가', ' 나  다 ', 5], phone: false }))

/* 독립 검토에서 나온 것 */
{
  const d = (line: string) => ({ line, does: [], who: '', career: [], track: [], voices: [], phone: true, link: true })
  for (const x of ['승인율 95%', '고용지원금 대행', '고용지원금 신청해 드립니다', '정책자금 받게 해 드립니다', '사업계획서 작성 대행', '사업계획서 대신 씁니다', '사업계획서 써 드립니다', '특허 출원 대행', '승인 확정', '전액 환급', '안 되면 환불', '거절된 회사도 가능', '대출 중개', '업계 최고', '반드시 됩니다', '100% 승인', '세금 신고 대행'])
    check(`IR1 약속 · 대행으로 읽히는 말을 알린다(${x})`, introDoubts(d(x)).length === 1)
  for (const x of ['보장성 보험 정리', '퇴직금 보장 설계', '산재 보장 상담', '무조건 친절하게', '만족도 100%', '결과를 보장하지 않습니다', '신청 대행은 하지 않습니다', '정책자금 신청 준비를 돕습니다', '직원 뽑을 때 받는 지원금 확인', '서류부터 사후관리까지 한 사람이 챙깁니다', '벤처기업 확인 준비'])
    check(`IR2 괜찮은 말은 알리지 않는다(${x})`, introDoubts(d(x)).length === 0)
  const long = '정말 큰 도움이 됐어요 😊 '.repeat(30)
  const doc = buildIntro({ ...d(long.slice(0, 200)), does: ['😊'.repeat(60)] }, { name: '김하늘', company: '', phone: '', link: '' }, { track: [], voices: [{ text: long, who: '충북 식품 제조 회사 대표님' }] })
  let bad = ''
  for (let n = 100; n < 260; n += 1) {
    try {
      svgSrc(introSvg({ ...doc, voices: [{ text: long.slice(0, n), who: '대표님' }] }).svg)
    } catch (e) {
      bad = `${n} ${String(e)}`
    }
  }
  // 세 번째 독립 검토에서 놓친 말 · 잘못 짚은 말
  const bads =
    '정책자금 신청 대행|정부지원사업 대행|정부지원사업 신청 대리|사업계획서 작성 대행|사업계획서 대행|경정청구 대행|경정청구 해 드립니다|벤처인증 대행|벤처기업 인증 대행|연구소 설립 대행|육아휴직 지원금 청구 대행|지원금 신청 대리|신청부터 입금까지 모두 해 드립니다|5억 확보해 드립니다|3억 받아 드립니다|지원금을 받아 드립니다|확실하게 받아 드립니다|못 받으면 환불|안 되면 비용이 없습니다|못 받으시면 수수료를 받지 않습니다|세금 50% 절감|매출 2배 보장|거절된 업체도 가능|부결된 기업도 가능합니다|떨어진 적 없습니다|실패한 적이 없습니다|착수금 없습니다 · 승인율 100%|결과 보장은 하지 않습니다, 승인율 99%|업계 1위|국내 유일|특허 출원 대리|신고까지 맡아 드립니다'.split('|')
  const quiet =
    '꼭 받아야 할 지원금 확인|국내 최대 회계법인 근무|전국 최대 로펌 출신|정책자금 상담|정책자금 신청 준비를 함께 합니다|신청 대행은 하지 않습니다|결과를 보장하지 않습니다|착수금 없습니다|벤처인증 준비 도움|경정청구가 되는지 세무사와 함께 확인|사업계획서 점검|지원사업 알림|고용지원금 확인|대리점 창업 상담|원가관리사|내부감사 10년|창업 50% 감면 대상 확인|매출 30억 회사 재무팀 근무|자금 계획 세우기|은행 기업대출 15년|연구소 설립 안내|광고 대행|급여 관리|직접 찾아뵙고 말씀드립니다|사업계획서는 대표님이 직접 쓰시고 저는 점검합니다'.split('|')
  const missed = bads.filter((x) => introDoubts(d(x)).length !== 1)
  const wrong = quiet.filter((x) => introDoubts(d(x)).length !== 0)
  check(`IR2b 약속 · 대행으로 읽히는 말 ${bads.length}가지`, missed.length === 0, missed)
  check(`IR2c 평범한 소개 ${quiet.length}가지는 그대로`, wrong.length === 0, wrong)
  const jobs = introFrom({ ...emptyBrand(), facts: '원가관리사 자격\n내부감사 10년\n원가는 말하지 말 것\n내부 단가표 있음' } as never).career
  check('IR2d 원가관리사 · 내부감사는 경력이다', jobs.join() === '원가관리사 자격,내부감사 10년', jobs)
  check('IR3 그림 문자가 줄임 자리에 걸려도 그림이 나온다', bad === '', bad)
  const from = introFrom({ ...emptyBrand(), intro: '안녕하세요. 제조업 대표님을 돕습니다', specialties: '정책자금', industry: '', audience: '', facts: '은행 기업대출 15년\n상담 120곳(대외비)\n수수료 5%는 말하지 말 것' } as Parameters<typeof introFrom>[0])
  check('IR4 나만 볼 것 · 인사말은 옮기지 않는다', from.career.join() === '은행 기업대출 15년' && from.line === '제조업 대표님을 돕습니다', from)
}

console.log(`test:introcard — ${pass} pass · ${fail} fail`)
if (fail) process.exit(1)
