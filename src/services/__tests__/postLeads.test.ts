/** D-1047 어느 글을 보고 상담 신청이 왔는지 — 글마다 다른 주소 → 신청 글 앞 표시 → 업체 기록 → 글마다 센 수 */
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

import type { ClientOpsRecord } from '../../types/clientOps'
import type { ThreadPost } from '../marketing/threads'
const T = await import('../../lib/postTag')
const L = await import('../marketing/postLeads')
const { packPostId } = await import('../marketing/packPost')
const E = await import('../marketing/endingUse')
const { introOf, messageMax, EMPTY_INTAKE_FORM } = await import('../intakeLink')
const { normalizeClientOps } = await import('../clientOpsService')

const { outboundNotices } = await import('../outbound')
const { EMPTY_STATS } = await import('../marketing/threads')
const { makePack, customSource } = await import('../marketing/contentPack')
const { DEFAULT_BRIEF } = await import('../marketing/radarStore')
const { loadPostIndex } = await import('../marketing/postIndexLoad')




let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log(`FAIL  ${name}`, got === undefined ? '' : JSON.stringify(got))
  }
}
const ASK = 'https://os.example.com/ask/ab12cd34ef56gh78jk90'
const ENDING = `상담 신청: ${ASK}`
const post = (o: Partial<ThreadPost> = {}): ThreadPost => ({ id: 'thr_1', savedAt: '2026-12-20T00:00:00Z', template: 'A', goal: 'reach', topic: '퇴직금 준비', tag: '', body: '퇴직금, 미리 준비하면 달라집니다\n두 번째 줄', selfComment: '', checks: [], status: 'posted', postedOn: '2026-12-20', stats: EMPTY_STATS, source: 'hand', ...o })

/* 1. 주소에 글 표시 */
const c1 = T.postCode('thr_1')
check('표시는 7자리 · 글마다 다르고 늘 같다', T.isPostCode(c1) && c1 === T.postCode('thr_1') && c1 !== T.postCode('thr_2'), c1)
check('본인 댓글 주소 = 스레드 + 이 글', E.ownReply('', ENDING, 'thr_1') === `상담 신청: ${ASK}?from=threads&p=${c1}`, E.ownReply('', ENDING, 'thr_1'))
check('글 id 를 안 넘기면 예전 그대로', E.ownReply('', ENDING) === `상담 신청: ${ASK}?from=threads`)
check('이미 표시가 있으면 바꾸지 않는다(올린 글의 주소)', T.withPost(`${ASK}?from=threads&p=${c1}`, 'thr_2') === `${ASK}?from=threads&p=${c1}`)
check('물음표 없는 주소에도', T.withPost(`여기 ${ASK} 로`, 'thr_1') === `여기 ${ASK}?p=${c1} 로`)
check('주소 뒤에 붙은 조사는 주소가 아니다', T.withPost(`${ASK}로 오세요`, 'thr_1') === `${ASK}?p=${c1}로 오세요`)
check('내가 쓴 본인 댓글은 그대로', E.ownReply('제가 쓴 댓글', ENDING, 'thr_1') === '제가 쓴 댓글')
check('[연락 받는 길 넣기] 도 이 글 주소로', E.addRoute('자료는 여기', ENDING, 'thr_1').endsWith(`?from=threads&p=${c1}`), E.addRoute('자료는 여기', ENDING, 'thr_1'))
check('글에서 표시 읽기', T.postCodesIn(`가 ${ASK}?from=threads&p=${c1} 나 ${ASK}?p=${T.postCode('b')}`).join() === [c1, T.postCode('b')].join())
check('다른 주소의 p= 는 아니다', T.postCodesIn('https://shop.example.com/?p=abcdefg').length === 0)
check('카카오톡 · 전화만 있는 끝인사는 그대로', !E.ownReply('', '문의 010-1111-2222', 'thr_1').includes('p='))

/* 2. 신청 화면 */
check('?p= 읽기 · 모양이 다르면 없음', T.postFromQuery(`?from=threads&p=${c1}`) === c1 && T.postFromQuery('?p=ABC') === '' && T.postFromQuery('') === '')
const f = { ...EMPTY_INTAKE_FORM, post: c1, source: '스레드', message: '퇴직금이 궁금합니다' }
check('신청 글 맨 앞에 실린다 · 적을 수 있는 칸은 그만큼 준다', introOf(f) === `(글 ${c1}) ` && messageMax(f) === 500 - introOf(f).length)
check('소개로 바꾸면 소개 표시가 먼저', introOf({ ...f, source: '소개', referrer: '김가람' }).startsWith('(소개'))
check('사람이 직접 적은 (글 …) 은 표시로 읽히지 않게', introOf({ ...EMPTY_INTAKE_FORM, message: `(글 ${c1}) 이라고 적음` }) !== '')

/* 3. 업체 기록 */
const lead = (over: Record<string, unknown> = {}, sales: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '가온정밀', contactName: '이가온', contactPhone: '010-2222-3333', status: 'waiting', createdAt: '2026-12-22T01:00:00.000Z', updatedAt: '2026-12-22T01:00:00.000Z', nextAction: '상담 신청 — 연락드리기', nextActionDueDate: '2026-12-22', sales: { stage: 'lead', source: '스레드', referrer: '', interests: [], concern: `(글 ${c1}) 퇴직금이 궁금합니다`, expectedFee: null, history: [], movedAt: '2026-12-22T01:00:00.000Z', ...sales }, ...over } as unknown as ClientOpsRecord)
const r = lead()
check('남긴 말에서 표시를 떼고 따로 둔다', r.sales?.postCode === c1 && r.sales?.concern === '퇴직금이 궁금합니다', r.sales)
const again = normalizeClientOps(JSON.parse(JSON.stringify(r)))
check('다시 저장해도 그대로', again.sales?.postCode === c1 && again.sales?.concern === '퇴직금이 궁금합니다')
const two = lead({}, { concern: `(글 ${c1}) 처음\n12/29 다시 신청: (글 ${T.postCode('thr_2')}) 또 궁금` })
check('다시 신청한 글에 실린 표시도 뗀다 · 처음 온 글이 남는다', two.sales?.postCode === c1 && !/\(글 /.test(two.sales?.concern ?? ''), two.sales)
check('유입 경로를 안 고른 신청(상담 링크)도', lead({}, { source: '상담 링크' }).sales?.postCode === c1)
check('표시 없는 신청은 그대로', !('postCode' in (lead({}, { concern: '그냥 문의' }).sales ?? {})) && lead({}, { concern: '그냥 문의' }).sales?.concern === '그냥 문의')
check('보통 괄호 글은 남는다', lead({}, { concern: '(글 보고) 문의드려요' }).sales?.concern === '(글 보고) 문의드려요')
const hello = outboundNotices([r], '2026-12-22').find((n) => n.kind === 'hello')
check('첫 인사 판에 어느 글인지 · 보낼 글에는 없다', !!hello && (hello.postCode === c1 && !hello.text.includes(c1) && !hello.text.includes('본 글')), hello)

/* 4. 글과 잇기 */
const own = E.ownReply('', ENDING, 'new:abc')
const seed = T.postCode('new:abc')
const posts = [post(), post({ id: 'thr_9', body: '새로 쓴 글', topic: '11/2(월) · 신뢰 — 가지급금 정리', selfComment: own, postedOn: '2026-12-21' }), post({ id: 'thr_10', body: '베낀 글', selfComment: own, postedOn: '2026-12-28' })]
const ix = L.postIndex(posts, [{ id: 'idea1', topic: '법인 전환, 언제가 좋을까', publishDate: '', savedAt: '2026-12-01' }])
check('글 id 표시 → 그 글', ix.get(c1)?.title === '퇴직금, 미리 준비하면 달라집니다' && ix.get(c1)?.href === '/marketing/threads?open=thr_1', ix.get(c1))
check('저장 전에 만든 표시 → 그 주소가 든 글(먼저 올린 글)', ix.get(seed)?.id === 'thr_9', ix.get(seed))
check('1주일치 글의 주제는 요일 · 목적을 뗀다', ix.get(seed)?.topic === '가지급금 정리', ix.get(seed)?.topic)
check('긴 글 · 영상은 주제로', ix.get(T.postCode(packPostId('blog', '법인 전환, 언제가 좋을까')))?.where === '블로그' && ix.get(T.postCode(packPostId('youtube', '법인전환,언제가좋을까')))?.where === '유튜브')
check('한 줄', L.postLine(ix.get(c1)!) === '스레드 12/20 ‘퇴직금, 미리 준비하면 달라집니다’', L.postLine(ix.get(c1)!))
check('긴 제목은 줄인다', L.postLine({ ...ix.get(c1)!, title: '가'.repeat(80) }).length < 60)

/* 5. 세기 */
const won = lead({ id: 'c2', companyName: '나래', status: 'active', contract: { signedAt: '2026-12-26', kind: 'service' } })
const old = lead({ id: 'c3', companyName: '다온', status: 'active', contract: { signedAt: '2025-01-02', kind: 'service' } })
const other = lead({ id: 'c4', companyName: '라움' }, { concern: `(글 ${seed}) 문의` })
const none = lead({ id: 'c5', companyName: '마루' }, { concern: '그냥' })
const all = [r, won, old, other, none]
const by = L.leadsByPost(all)
check('신청 3 · 계약 1(예전에 계약한 업체는 이 글로 계약한 것이 아니다)', by.get(c1)?.leads === 3 && by.get(c1)?.signed === 1, by.get(c1))
const best = L.bestPosts(all, ix)
check('고객을 데려온 글 — 계약 있는 글이 먼저', best[0]?.id === 'thr_1' && best[0].leads === 3 && best[1]?.id === 'thr_9' && best.length === 2, best)
check('글을 못 찾으면 말하지 않는다', L.bestPosts([lead({}, { concern: `(글 ${T.postCode('gone')}) 문의` })], ix).length === 0)
const auto = L.withAutoInquiries([post({ stats: { ...EMPTY_STATS, inquiries: 1 } }), post({ id: 'thr_2', stats: { ...EMPTY_STATS, inquiries: 5 } })], by)
check('문의 수 — 손으로 적은 것과 주소로 센 것 가운데 큰 쪽', auto[0].stats.inquiries === 3 && auto[1].stats.inquiries === 5, auto.map((p) => p.stats.inquiries))

/* 6. 콘텐츠 묶음 */
const pack = makePack(customSource('법인 전환, 언제가 좋을까')!, { ...DEFAULT_BRIEF, ending: ENDING })
const text = JSON.stringify(pack)
check('블로그 · 유튜브 묶음의 주소에도 그 글 표시', text.includes(`?from=blog&p=${T.postCode(packPostId('blog', '법인 전환, 언제가 좋을까'))}`) && text.includes(`?from=youtube&p=${T.postCode(packPostId('youtube', '법인 전환, 언제가 좋을까'))}`), text.match(/\/ask\/[^"\\ ]+/g))

/* 7. 저장해 둔 글을 연 채로 새 글을 썼을 때 — 예전 글을 덮지 않는다 */
const { savesAsNew } = await import('../../pages/marketing/openSaved')
const A = '퇴직금, 미리 준비하면 부담이 줄어요\n\n대표님들께 자주 드리는 말씀이에요. 한 번에 나가면 큰돈입니다.\n\n지금 몇 명이나 쌓여 있나요?'
const B = '가지급금, 그냥 두면 이자가 붙어요\n\n상담에서 많이 놓치는 것 하나.\n\n통장부터 확인해 보세요.'
check('올린 글을 연 채 다른 글을 썼으면 새 글', savesAsNew({ status: 'posted', topic: '퇴직금', text: A }, { topic: '가지급금', text: B }) && savesAsNew({ status: 'posted', topic: '퇴직금', text: A }, { topic: '퇴직금', text: B }))
check('올린 글의 오타 · 한 문단을 고친 것은 그 글', !savesAsNew({ status: 'posted', topic: '퇴직금', text: A }, { topic: '퇴직금', text: A.replace('지금 몇 명이나 쌓여 있나요?', '우리 회사는 얼마나 쌓였을까요?') }))
check('쓰다 둔 글 — 같은 주제로 다시 쓴 것은 그 글 · 주제까지 바꿨으면 새 글', !savesAsNew({ status: 'draft', topic: '퇴직금', text: A }, { topic: '퇴직금', text: B }) && savesAsNew({ status: 'draft', topic: '퇴직금', text: A }, { topic: '가지급금', text: B }))
check('열어 둔 글이 없거나 비었으면 예전처럼', !savesAsNew(undefined, { topic: 'x', text: B }) && !savesAsNew({ status: 'draft', topic: '', text: '' }, { topic: 'x', text: B }))

/* 말로 묻기 */
const { postedAsk, bestPostResult } = await import('../command/postedRun')
const { planCommand } = await import('../command/router')
for (const t of ['어떤 글이 고객 데려왔어', '어느 글 보고 상담 신청 왔어?', '어떤 글이 고객을 제일 많이 데려왔어', '고객 데려온 글 뭐야', '어느 글 보고 왔어', '어떤 글이 문의 제일 많이 왔어', '무슨 글 보고 신청이 들어왔어'])
  check(`말 — ${t}`, postedAsk(t)?.best === true && planCommand(t, { clients: [], today: '2026-12-30' } as never)?.kind === 'posted', { a: postedAsk(t), p: planCommand(t, { clients: [], today: '2026-12-30' } as never)?.kind })
for (const t of ['어떤 글이 좋아', '어떤 글 써야 고객이 많이 와', '어떤 글을 쓰면 문의가 올까', '고객 데려올 글 써 줘', '이번 주 몇 편 올렸어', '글 보고 온 고객 몇 명이야', '어떤 고객이 제일 커'])
  check(`받지 않는 말 — ${t}`, !postedAsk(t)?.best, postedAsk(t))
const res = bestPostResult(postedAsk('어떤 글이 고객 데려왔어')!, best, true)
check('한 장 — 글 · 곳 수 · 계약 · 비슷한 글 쓰기', res.title === '고객을 데려온 글 — ‘퇴직금, 미리 준비하면 달라집니다’ 3곳 · 계약 1곳' && res.rows.length === 2 && res.links[0].path === `/marketing/threads?topic=${encodeURIComponent('퇴직금 준비')}` && res.aiText === '', res)
check('아직 없으면 · 못 읽으면 그렇다고', bestPostResult(postedAsk('어떤 글이 고객 데려왔어')!, [], false).title.startsWith('아직') && bestPostResult(postedAsk('어떤 글이 고객 데려왔어')!, null, true).ok === false)

/* 8. 읽기 한 번 */
store.set('axmvp.module.marketing.threads', '[]')
const a = loadPostIndex(null)
check('1분 안에는 한 번만 읽는다', a === loadPostIndex(null) && (await a) instanceof Map)

console.log(`${pass} passed${fail ? ` · ${fail} FAILED` : ''}`)
if (fail) process.exit(1)
