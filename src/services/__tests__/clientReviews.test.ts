/** D-1058 고객 후기 — 허락한 만큼만 · 이름 가림 · 문장 고르기만 · 제안서 · 부탁은 한 번에 하나 */
import { runTrack } from './trackCases'
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord, ClientReview } from '../../types/clientOps'
import { caseVoice, cleanReview, firstOff, hasMoney, pickVoices, reviewAskText, reviewAsked, reviewNotice, sentencesOf, voiceKey, voiceText, voiceWho, voicesOf, withReview, withoutReview } from '../clientReviews'
import { normalizeReviews } from '../reviewShape'
import { recentGood, referDue, referMoment } from '../referral'
import { normalizeNotices, withNoticeSent } from '../outbound'
import { buildOfferDoc, cleanOffer, offerKakao, savedOffer, withOfferSheet } from '../offerSheet'
import { mergeClientEdits } from '../clientMerge'
import { gatheredRecord } from '../clientGather'
import { planCommand } from '../command/router'
import { normalizeSpoken } from '../command/spoken'

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log('FAIL ', name, got === undefined ? '' : JSON.stringify(got).slice(0, 900))
  }
}
const T = '2026-12-28'
const svc = (over: object) => ({ status: 'in_progress', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: null, waitingSince: null, ...over })
const rec = (id: string, over: object = {}): ClientOpsRecord =>
  normalizeClientOps({ id, companyName: `${id}사`, representativeName: '', status: 'active', contract: { signedAt: '2026-03-02' }, createdAt: '2026-03-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', ...over } as never)
const SAID = '1. 대출이 막막했어요. 가람정밀 혼자서는 못 했을 거예요!\n2. 정책자금 1억 5천만원 받았어요\n3. 정가람 대표가 직접 추천합니다. 연락은 010-1111-2222'
const review = (over: Partial<ClientReview> = {}): ClientReview => ({ id: 'rv1', at: '2026-12-20', text: SAID, use: 'hidden', ...over })
const garam = (over: object = {}) =>
  rec('garam', {
    companyName: '가람정밀(주)', representativeName: '정가람', contactPhone: '010-1111-2222', businessAddress: '경기 안산시 단원구 1', industry: '제조업',
    services: { policyFund: svc({ status: 'done', completedAt: '2026-12-20T03:00:00.000Z' }) }, ...over,
  })

/* 문장 */
{
  const s = sentencesOf(SAID)
  check('문장으로 나눔 · 번호는 뺌', s.length === 5 && s[0] === '대출이 막막했어요.' && s[2] === '정책자금 1억 5천만원 받았어요', s)
  check('금액이 든 문장은 꺼 둔 채', firstOff(SAID).join() === '2', firstOff(SAID))
  check('금액 읽기', ['3천만원 받음', '매출 20% 늘었어요', '몇 억 받았어요', '이억 원'].every(hasMoney) && !['직원 3명 뽑았어요', '3개월 만에 끝났어요', '만족합니다', '원하던 대로', '백 번 추천'].some(hasMoney), ['3천만원 받음', '매출 20% 늘었어요', '몇 억 받았어요', '이억 원', '만족합니다', '백 번 추천'].map(hasMoney))
  check('주민등록번호 · 비밀번호는 저장하지 않는다', !/800101-1234567/.test(cleanReview('감사합니다 800101-1234567')) && !/dara!2345/.test(cleanReview('홈택스 dara01/dara!2345 감사')))
}
/* 밖에 쓰는 말 */
{
  const g = garam()
  const g0 = garam({ reviews: [review()] })
  const hidden = voiceText(g, review({ off: [2] }))
  check('이름 가림 — 회사 · 사람 · 번호 0', !/가람|1111|억/.test(hidden) && /막막했어요\./.test(hidden) && /추천합니다/.test(hidden), hidden)
  check('말한 분도 이름 없이', voiceWho(g, review()) === '경기 제조업 회사 대표님' && voiceWho(g, review({ hide: ['region'] })) === '제조업 회사 대표님' && voiceWho(g, review({ hide: ['region', 'industry'] })) === '함께한 회사 대표님', voiceWho(g, review()))
  check('본인 회사 이름은 저희 회사로(남의 회사처럼 읽히지 않게)', /저희 회사 혼자서는/.test(voicesOf([g0])[0].text), voicesOf([g0])[0].text)
  const named = voiceText(g, review({ use: 'name' }))
  check('회사 이름을 허락하면 회사 이름만 — 사람 이름 · 번호는 0', /가람정밀 혼자서는/.test(named) && !/정가람|1111/.test(named) && voiceWho(g, review({ use: 'name' })) === '가람정밀(주) 대표님', named)
  check('여쭙기 전이면 어디에도 안 나온다', voiceText(g, review({ use: 'no' })) === '' && voicesOf([garam({ reviews: [review({ use: 'no' })] })]).length === 0)
  check('담당자가 준 후기', voiceWho(rec('m', { contactName: '박과장', businessAddress: '', industry: '' }), review()) === '함께한 회사 담당자님')
  const other = rec('o', { companyName: '푸른식품' })
  const mix = garam({ reviews: [review({ text: '푸른식품 소개로 왔는데 좋았어요.' })] })
  check('다른 고객 이름도 가린다', !/푸른식품/.test(voicesOf([mix, other])[0].text), voicesOf([mix, other])[0].text)
}
/* 저장 */
{
  const a = withReview(garam(), 'rv1', { text: ` ${SAID} `, use: 'hidden', off: [2, 99], work: '정책자금' }, T, `${T}T01:00:00.000Z`)
  check('적기 — 받은 날 · 활동 기록 한 줄', a.reviews?.length === 1 && a.reviews[0].at === T && a.reviews[0].off?.join() === '2' && /고객 후기 받음/.test(a.activity[0].text), a.reviews)
  check('그대로 다시 저장하면 그대로', withReview(a, 'rv1', { text: SAID, use: 'hidden', off: [2], work: '정책자금' }, T) === a)
  const b = withReview(a, 'rv1', { text: SAID, use: 'name' }, '2026-12-30')
  check('고쳐도 받은 날은 그대로 · 한 벌', b.reviews?.length === 1 && b.reviews[0].at === T && b.reviews[0].use === 'name' && /고침/.test(b.activity[0].text))
  check('빈 글은 저장하지 않는다', withReview(garam(), 'x', { text: '  ', use: 'hidden' }, T).reviews === undefined)
  check('지우기', withoutReview(a, 'rv1').reviews?.length === 0 && normalizeClientOps(withoutReview(a, 'rv1')).reviews === undefined)
  check('저장했다 다시 읽어도 그대로', JSON.stringify(normalizeClientOps(JSON.parse(JSON.stringify(a)))?.reviews) === JSON.stringify(a.reviews))
  check('모르는 허락 값은 아직 안 여쭌 것으로', normalizeReviews([{ id: 'a', text: 'ㄱ', use: 'yes' }]).reviews?.[0].use === 'no' && normalizeReviews([{ id: 'a' }, 3, null]).reviews === undefined)
  // 두 기기에서 저마다 한 편씩
  const base = garam()
  const m = mergeClientEdits(base, withReview(base, 'p', { text: '피시', use: 'hidden' }, T), withReview(base, 'q', { text: '폰', use: 'no' }, T))
  check('두 기기에서 적은 후기가 둘 다 남는다', m.merged.reviews?.length === 2 || m.conflicts.length > 0, [m.merged.reviews, m.conflicts])
  check('두 기록을 모으면 따라온다', gatheredRecord(rec('keep'), a, `${T}T00:00:00Z`).reviews?.length === 1)
}
/* 부탁 */
{
  const g = garam()
  const text = reviewAskText(g, '한빛컨설팅 이민수', recentGood(g, T))
  check('부탁 글 — 부르는 말 · 맡은 일 · 물어볼 셋 · 써도 되는지', /^안녕하세요, 정가람 대표님\. 한빛컨설팅 이민수입니다\./.test(text) && /3\. /.test(text) && /써도 될지/.test(text) && !/을\(를\)|사례금|할인/.test(text), text)
  check('부탁하기 좋은 때는 소개와 같다', referMoment(g, T) !== null)
  const { record: sent } = withNoticeSent(g, reviewNotice(g, T, text), T)
  check('후기를 부탁하면 소개도 석 달 조용 — 부탁은 한 번에 하나', referMoment(sent, T) === null && referDue([sent], T).length === 0 && reviewAsked(sent) === T, sent.notices)
  check('열쇠가 저장 다듬기를 지난다', normalizeNotices(sent.notices).notices?.[`review:${T}`] === T)
  check('받으면 기다리는 표시가 없어진다', reviewAsked(withReview(sent, 'rv', { text: '좋았어요', use: 'hidden' }, T)) === '')
}
/* 제안서 */
{
  const g = garam({ reviews: [review({ off: [2], work: '정책자금' })] })
  const f = rec('food', { companyName: '푸른식품', industry: '식품', businessAddress: '서울 중구', reviews: [review({ id: 'z', at: '2026-12-27', text: '빠르고 정확했어요.', work: '벤처인증' })] })
  const lead = rec('lead', { status: 'waiting', contract: {}, companyName: '새손님', reviews: [review({ id: 'me', text: '내 말' })] })
  const all = [g, f, lead]
  const list = voicesOf(all, { except: 'lead', works: ['정책자금 신청 대행'] })
  check('비슷한 일을 한 분이 먼저 · 이 고객 말은 빼고', list.map((v) => v.key).join() === 'garam/rv1,food/z', list.map((v) => v.key))
  const input = { heard: [], lines: [{ name: '정책자금', scope: '', fee: 300 }], terms: '', voices: [voiceKey('garam', 'rv1'), voiceKey('garam', 'rv1')] }
  const saved = normalizeClientOps(JSON.parse(JSON.stringify(withOfferSheet(lead, input, `${T}T01:00:00.000Z`))))
  check('제안에 고른 후기가 남는다(글이 아니라 자리만)', savedOffer(saved)?.voices?.join() === 'garam/rv1' && !JSON.stringify(savedOffer(saved)).includes('막막'), savedOffer(saved))
  check('그대로 다시 저장하면 그대로', withOfferSheet(saved, input) === saved)
  check('후기만 바꿔도 저장된다', withOfferSheet(saved, { ...input, voices: [] }) !== saved)
  const doc = buildOfferDoc(saved, input, T, { line: '이민수', phone: '', intro: '' }, pickVoices(all, savedOffer(saved)?.voices, 'lead'))
  const talk = offerKakao(doc)
  check('종이 · 카톡 글에 이름 가린 후기', doc.voices.length === 1 && /■ 먼저 함께한 분의 말씀/.test(talk) && /경기 제조업 회사 대표님/.test(talk) && !/가람|억/.test(talk), talk)
  const off = [garam({ reviews: [review({ use: 'no' })] }), f, lead]
  check('허락을 거두면 저장된 제안서에서도 빠진다', pickVoices(off, savedOffer(saved)?.voices, 'lead').length === 0)
  check('안 고르면 예전 그대로', !('voices' in cleanOffer({ heard: [], lines: input.lines, terms: '' })) && !/함께한 분/.test(offerKakao(buildOfferDoc(lead, { ...input, voices: undefined }, T, { line: '', phone: '', intro: '' }))))
  check('보관한 업체의 후기는 내밀지 않는다', voicesOf([{ ...g, archivedAt: `${T}T00:00:00Z` }]).length === 0)
  check('글 쓰기 사례에는 늘 이름을 가린 채', !/가람/.test(caseVoice(garam({ reviews: [review({ use: 'name', off: [2] })] }))) && caseVoice(garam()) === '', caseVoice(garam({ reviews: [review({ use: 'name', off: [2] })] })))
}
/* 말 */
{
  const clients = [garam()]
  const go = (t: string) => {
    const p = planCommand(normalizeSpoken(t), { today: T, clients } as never) as { kind?: string; path?: string } | null
    return `${p?.kind ?? ''} ${p?.path ?? ''}`
  }
  for (const t of ['가람정밀 후기 받았어', '가람정밀 후기 적어 줘', '가람정밀 후기 왔어']) check(`말: ${t}`, /refer=got/.test(go(t)), go(t))
  for (const t of ['가람정밀 후기 부탁 글 써 줘', '가람정밀 후기 보여 줘', '가람정밀 후기 부탁해 줘']) check(`말: ${t}`, /refer=review/.test(go(t)), go(t))
  for (const t of ['가람정밀 후기 안 왔어', '가람정밀 후기 아직 못 받았어', '가람정밀 블로그 후기 글 써 줘', '가람정밀 소개 부탁 글 써 줘']) check(`말: ${t} — 후기 창이 아니다`, !/refer=(?:got|review)/.test(go(t)), go(t))
}
runTrack(check)

console.log(`후기: ${pass} 통과 · ${fail} 실패`)
if (fail) process.exit(1)
