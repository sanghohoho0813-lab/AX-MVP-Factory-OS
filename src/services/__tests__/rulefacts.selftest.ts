/**
 * D-1114 AI 에 같이 보내는 확인한 기준 — 물음에 맞는 표를 고르나 · 숫자는 표에서만 · 구독 고객에게 닫힌 기준은 안 가나.
 * 질문을 고치거나 더할 때는 여기에 그 말을 먼저 적는다(낱말을 더해 맞히기 전에 뜻의 줄기로 읽히는지 본다).
 */
import { readFileSync } from 'node:fs'
import { CERT_RULES as RULES } from '../../certification/rules/officialRules'
import { CLAIM_RULES } from '../../tools/employment/lib/claimRules'
import { KOSME_FUNDS } from '../../tools/policyFunding/kosme/notice2027'
import { RULE_WORDS } from '../aiAssist/ruleWords'
import { KEEP_RULES, keepRuleText, type KeepKind } from '../keepRights'
import { factsAsked, ruleSources, RULE_FACTS_MAX, type RuleFact } from '../ruleFacts'
import { allStaffSteps } from '../staffSteps'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) passed += 1
  else {
    failed += 1
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`)
  }
}
const DAY = '2027-01-02'
const ask = (q: string, basic = false): RuleFact[] => factsAsked(q, DAY, { basic })
const text = (q: string, basic = false): string => ask(q, basic).map((f) => f.line).join('\n')

/** 물음 → 들어 있어야 할 글 */
const ROWS: readonly (readonly [string, RegExp])[] = [
  ['청년일자리도약장려금 언제까지 신청해야 해?', /3개월 안에 참여 신청/],
  ['직원 새로 뽑았는데 석 달 지났어 청년도약 신청 아직 돼?', /3개월 안에 참여 신청/],
  ['고용촉진장려금 금액이랑 조건 알려줘', /1년 6개월 안에 첫 신청/],
  ['만 62세 직원 재고용했는데 받을 수 있는 돈 있어?', /계속고용 장려금/],
  ['시니어 인턴십은 몇 살부터야?', /만60세/],
  ['경력단절여성 채용하면 받는 지원금 있어?', /새일여성인턴/],
  ['장애인 고용장려금 여자 중증이면 얼마?', /여90만/],
  ['계약직을 정직원으로 바꾸려는데 뭐부터 해야 해?', /참여 신청 · 승인 뒤 전환/],
  ['육아휴직 간 직원 있으면 회사가 받는 거 얼마야?', /월30만/],
  ['사장님이 육휴 대체로 사람 뽑는다는데 회사가 받는 돈은?', /대체인력 1명 월최대/],
  ['우리 고객이 권고사직 시킨 적 있는데 장려금 받을 수 있나', /감원 이력이 막는/],
  ['직원 7명인 회사인데 야근수당 꼭 줘야 해?', /통상임금의 50%/],
  ['5인 미만 사업장은 연차 안 줘도 돼?', /연차 15일/],
  ['열 명 넘어가면 취업규칙 신고 안 하면 큰일나?', /취업규칙을 만들어/],
  ['노사협의회 회의는 얼마나 자주 해?', /석 달마다/],
  ['장애인 의무고용은 몇 명부터야?', /3\.3%/],
  ['벤처기업확인서 갱신은 언제 신청해?', /140일 전까지/],
  ['벤처인증 3년 지나면 자동으로 이어져?', /유효기간 3년/],
  ['이노비즈 만료 얼마 전부터 연장돼?', /90일 전부터/],
  ['특허 등록하고 해마다 돈 내야 해?', /4년차 몫부터/],
  ['상표는 등록하면 평생 쓰는 거야?', /등록일부터 10년/],
  ['감사 임기는 어떻게 세?', /취임일 \+ 3년이 아니다/],
  ['대표이사 연임 등기 며칠 안에 해야 해?', /2주 안에 등기/],
  ['청년창업자금 금리 몇 프로야?', /연 2\.5%/],
  ['소상공인 신용취약자금 신용점수 몇 점이야?', /839점/],
  ['제조업 시설자금 얼마까지 빌려?', /60억 원까지/],
  ['정책자금 1월에 언제 신청해?', /1월 4일/],
  ['중기업은 연구전담요원 몇 명이야?', /중기업 5명/],
  ['연구소 세액공제 몇 프로야?', /일반 R&D 25%/],
  ['창업한 지 2년 된 부산 회사 법인세 감면 얼마나 돼?', /2026~ 수도권 밖/],
  ['사람 늘리면 세금 얼마 깎아줘?', /통합고용세액공제/],
  ['가지급금 이자 몇 퍼센트로 계산해?', /인정이자율/],
  ['아들한테 현금 주면 얼마까지 세금 없어?', /직계비속 5,000만원/],
  ['법인세율 몇 프로야?', /10 · 20 · 22 · 25%/],
  ['종합소득세 구간 알려줘', /1,400만 이하 6%/],
  ['7월에 부가세 내는 날 며칠이야?', /2027년 7월 26일/],
  ['종합소득세 신고 기한이 언제야', /2027년 5월 31일/],
  ['세금계산서 깜빡했는데 다음달에 해도 돼?', /다음 달 10일까지/],
  ['알바 시급 올해 얼마 줘야 해?', /10,700원/],
  ['외주 디자이너한테 돈 줄 때 몇 프로 떼?', /2\.2%/],
  ['창업도약패키지 몇 년차까지 돼?', /업력 3년 넘고 7년/],
  ['수출바우처 신청 기간이 언제야?', /1월 8일/],
]
for (const [q, want] of ROWS) {
  check(`물음 — ${q}`, want.test(text(q)), text(q).slice(0, 160))
  check(`문을 지난다 — ${q}`, RULE_WORDS.test(q))
}
/** 기준을 붙이지 않는 말 */
for (const q of ['스레드 글 하나 써줘', '오늘 뭐부터 하면 돼?', '고객이 비싸다고 하면 뭐라고 해?', '특허 아이디어 정리해줘', '벤처인증 상담할 때 뭐 물어봐?', '직원 30명인 업체 어디야', '미팅 때 대표님이 말이 없으면 어떻게 해?', '블로그 제목 좀 지어줘', '이번 주 일정 정리해줘', '계약서에 꼭 넣을 말 뭐야?', '미팅 끝나고 보낼 문자 써줘'])
  check(`안 붙임 — ${q}`, ask(q).length === 0, text(q).slice(0, 120))

/* 구독 고객 계정 — 닫힌 전문 모듈의 기준은 보내지 않는다 */
for (const q of ['고용촉진장려금 금액이랑 조건 알려줘', '제조업 시설자금 얼마까지 빌려?', '기업부설연구소 몇 명 있어야 해?', '연구소 세액공제 몇 프로야?', '통합고용세액공제 청년 한 명당 얼마야?', '수출바우처 신청 기간이 언제야?', '권고사직 시키면 장려금 못 받아?'])
  check(`구독 고객에는 없음 — ${q}`, ask(q, true).length === 0, text(q, true).slice(0, 120))
for (const q of ['취업규칙은 몇 명부터 신고해?', '특허 연차료 안 내면 어떻게 돼?', '감사 임기는 어떻게 세?', '법인세 신고 언제까지야?', '최저임금 올해 얼마야?']) check(`구독 고객에도 — ${q}`, ask(q, true).length > 0)

/* 모양 — 한 줄 300자 안(서버가 자른다) · 여덟 줄 안 · 출처가 있다 */
const all = ROWS.flatMap(([q]) => ask(q))
check('한 줄은 300자 안', all.every((f) => f.line.length <= 300), String(Math.max(...all.map((f) => f.line.length))))
check('여덟 줄 안', ROWS.every(([q]) => ask(q).length <= RULE_FACTS_MAX))
check('줄마다 출처', all.every((f) => f.source.trim().length > 3))
check('같은 문서는 한 번', ROWS.every(([q]) => { const s = ruleSources(ask(q)).map((x) => x.name); return new Set(s).size === s.length }))
check('확인한 날은 날짜 꼴이거나 비움', all.every((f) => f.on === '' || /^\d{4}-\d{2}-\d{2}$/.test(f.on)))
check('세무사 검토본에서 읽은 값에는 확인한 날을 지어내지 않는다', ask('종합소득세 구간 알려줘').every((f) => f.on === '' && /세무사 검토/.test(f.source)))
check('2027년 기준을 확인 못 한 지원금은 그렇다고', /2027년 기준은 공식 문서로 확인하지 못했다/.test(text('시니어 인턴십은 몇 살부터야?')))
check('낱말이 겹쳐도 연차료는 연차가 아니다', !/직원 5명부터/.test(text('특허 연차료 안 내면 어떻게 돼?')))

/* 숫자는 표에서만 — 표를 바꾸면 여기도 바뀐다 */
check('기한 글 = 기한 표', text('고용촉진장려금 금액이랑 조건 알려줘').includes(CLAIM_RULES.emp_promo.basis.slice(0, 40)))
check('한도 글 = 공고 표', text('청년창업자금 금리 몇 프로야?').includes(KOSME_FUNDS.youth.limit))
check('직원 수 글 = 문턱 표', text('취업규칙은 몇 명부터 신고해?').includes(allStaffSteps().find((x) => x.step.at === 10)!.step.duties[0].text))
for (const k of ['venture', 'innobiz', 'mainbiz'] as const) check(`유효기간 = 기업인증 기준표 — ${k}`, KEEP_RULES[k].valid === RULES[k].validYears)
for (const k of Object.keys(KEEP_RULES) as KeepKind[]) check(`갱신 글이 비지 않는다 — ${k}`, keepRuleText(k).length > 20 && !/undefined|NaN/.test(keepRuleText(k)), keepRuleText(k))
const src = readFileSync('src/services/ruleFacts.ts', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
check('이 파일에 금액 · 비율을 적지 않는다', !/\d[\d,.]*\s*(?:만\s*원|만원|억\s*원|%p)/.test(src), (src.match(/.{20}\d[\d,.]*\s*(?:만\s*원|만원|억\s*원|%p).{10}/) ?? [''])[0])

console.log(`rulefacts: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
