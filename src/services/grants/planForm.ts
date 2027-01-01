/**
 * D-1096 신청서 심사 항목 — 사업마다 공고에 적힌 '무엇으로 점수를 매기나' (2026 · 2027 공고 원문에서 확인).
 *
 * **신청서 · 사업계획서는 대표님이 직접 쓰고 직접 낸다.** 작년 재도전성공패키지 공고(제2026-87호)에는 '사업계획서 등을 타인이 대신 작성하여 제출하는 경우,
 * 작성자(대필자)와 신청자 등 관련자 전원이 … 처벌될 수 있습니다' 라고 적혀 있다. 그래서 여기서는 글을 대신 써 주지 않는다 —
 * 심사 항목대로 대표님께 여쭙고(`planKit`), 대표님이 쓴 글을 점검한다(`planCheck`).
 *
 *  - 항목 이름(title) · 보는 것(looks) · 배점(points)은 공고 글 그대로. 배점이 공고에 없으면 비운다(지어내지 않는다).
 *  - 올해 공고가 아직인 사업은 작년 공고의 항목이라고 밝힌다(`lastYear`).
 *  - 공고에 심사 항목이 없는 사업은 '흔히 여쭙는 것' 이라고 밝힌다(`common` · `fund`).
 * 계산 · 글자만(저장 · 외부 호출 0).
 */
import { josa } from '../../lib/josa'
import type { FundingApplication } from '../../types/clientOps'

/** 대표님께 여쭙는 말 — 대표님 말로 짧게 답할 수 있게. id 는 답을 저장하는 열쇠라 바꾸지 않는다 */
export interface PlanAsk {
  id: string
  q: string
}

export type PlanFactKey = 'company' | 'sales' | 'people' | 'cert' | 'customers' | 'money'

export interface PlanItem {
  id: string
  title: string
  /** 공고가 보는 것 */
  looks: string
  /** '서류 35점 · 발표 25점' — 공고에 적힌 것만 */
  points?: string
  /** 이 항목을 쓸 때 쓰는 우리 기록 */
  facts?: readonly PlanFactKey[]
  asks: readonly PlanAsk[]
  /** 글에 이 항목 이야기가 있는지 볼 낱말(점검) — 없으면 묻기만 */
  cue?: RegExp
}

export interface PlanForm {
  key: string
  /** 어디에서 확인했나 */
  doc: string
  /** 올해 공고가 아직이라 작년 공고의 항목 */
  lastYear?: boolean
  /** 공고에 심사 항목이 없어 흔히 여쭙는 것 */
  usual?: boolean
  items: readonly PlanItem[]
  /** 그 공고에만 있는 것 */
  note?: string
}

/** 남이 대신 쓰거나 내면 안 되는 까닭 — 공고에 적힌 글 */
export interface SelfRule {
  text: string
  doc: string
}

const WHY = /문제|불편|필요|배경|계기|어려움|부족|원인/
const HOW = /개발|제작|구체화|시제품|완성|출시|일정|단계|계획/
const GROW = /시장|고객|판매|매출|경쟁|차별|가격|수익|자금/
const TEAM = /대표|경력|경험|직원|인력|팀|기술자|자격|역량/

const TEAM_ASKS: readonly PlanAsk[] = [
  { id: 'team-ceo', q: '대표님이 이 일을 잘 아시는 까닭이 무엇인가요?(해 오신 일 · 자격 · 경력 몇 년)' },
  { id: 'team-staff', q: '같이 일하는 분들은 무엇을 맡고 있나요? 새로 뽑을 분도 있으면 적어 주세요.' },
]

const FORMS: readonly PlanForm[] = [
  {
    key: 'startup',
    doc: '2026년 초기창업패키지(제2026-38호) · 창업중심대학(제2026-135호) 공고의 평가지표',
    lastYear: true,
    note: '단계마다 60점이 안 되면 뽑는 수와 상관없이 떨어져요.',
    items: [
      {
        id: 'why',
        title: '문제인식',
        looks: '창업 아이템의 개발 배경 및 필요성',
        facts: ['company'],
        cue: WHY,
        asks: [
          { id: 'why-start', q: '이 제품(서비스)을 왜 만들게 되셨나요? 직접 겪으신 일이나 고객이 하신 말씀이 있으면 그대로 적어 주세요.' },
          { id: 'why-now', q: '지금 고객들은 그 불편을 어떻게 해결하고 있나요? 돈이나 시간이 얼마나 드는지도요.' },
        ],
      },
      {
        id: 'do',
        title: '실현가능성',
        looks: '창업 아이템의 사업기간 내 개발 또는 구체화 계획',
        facts: ['cert'],
        cue: HOW,
        asks: [
          { id: 'do-now', q: '지금 어디까지 만들어졌나요?(생각만 · 시제품 · 이미 판매 중)' },
          { id: 'do-plan', q: '지원금을 받으시면 언제까지 무엇을 만들거나 고치실 계획인가요?' },
        ],
      },
      {
        id: 'grow',
        title: '성장전략',
        looks: '창업 아이템의 사업화를 위한 차별성, 수익모델, 자금조달 방안',
        facts: ['sales', 'customers'],
        cue: GROW,
        asks: [
          { id: 'grow-diff', q: '비슷한 제품과 무엇이 다른가요? 값 · 속도 · 품질 가운데 숫자로 말할 수 있는 것이 있으면 적어 주세요.' },
          { id: 'grow-sell', q: '누구에게 얼마에 파시나요? 지금까지 판 곳과 금액도 적어 주세요.' },
          { id: 'grow-money', q: '지원금 말고 더 필요한 돈은 어떻게 마련하실 계획인가요?' },
        ],
      },
      { id: 'team', title: '팀(기업) 구성', looks: '대표자 및 고용(예정)인력이 보유한 기술 역량과 노하우', facts: ['people'], cue: TEAM, asks: TEAM_ASKS },
    ],
  },
  {
    key: 'jump',
    doc: '2026년 창업도약패키지 공고(제2026-39호)의 평가지표',
    lastYear: true,
    note: '단계마다 60점이 안 되면 뽑는 수와 상관없이 떨어져요.',
    items: [
      {
        id: 'why',
        title: '문제인식',
        looks: '창업아이템 개발 동기(필요성) 및 현황',
        facts: ['company'],
        cue: WHY,
        asks: [
          { id: 'why-start', q: '이 제품(서비스)을 왜 만들게 되셨나요? 고객이 겪던 불편을 적어 주세요.' },
          { id: 'why-fix', q: '지금 제품에서 더 고치거나 키우고 싶은 것은 무엇인가요?' },
        ],
      },
      {
        id: 'market',
        title: '실현가능성',
        looks: '창업아이템 목표시장(고객) 분석, 시장진입 현황',
        facts: ['sales', 'customers'],
        cue: GROW,
        asks: [
          { id: 'market-who', q: '가장 많이 사 가는 고객은 어떤 곳인가요? 몇 곳이고, 다시 사는 곳은 얼마나 되나요?' },
          { id: 'market-next', q: '앞으로 어떤 고객 · 지역으로 넓히고 싶으세요? 이미 이야기가 오가는 곳이 있으면 적어 주세요.' },
        ],
      },
      {
        id: 'grow',
        title: '성장전략',
        looks: '창업아이템 사업화 추진 전략 및 자금 운용 계획',
        facts: ['money'],
        cue: /전략|계획|자금|투자|매출|목표/,
        asks: [
          { id: 'grow-how', q: '올해와 내년에 매출을 어떻게 늘리실 계획인가요?(무엇을 · 언제 · 어디에)' },
          { id: 'grow-use', q: '지원금을 어디에 얼마씩 쓰실 계획인가요?(시제품 · 인증 · 마케팅 …)' },
        ],
      },
      {
        id: 'team',
        title: '팀(기업) 구성',
        looks: '기업 구성 및 보유 역량, 보유 인프라 활용 계획',
        facts: ['people', 'cert'],
        cue: TEAM,
        asks: [...TEAM_ASKS, { id: 'team-infra', q: '가지고 계신 공장 · 장비 · 연구실 · 특허 가운데 이번 사업에 쓸 것은 무엇인가요?' }],
      },
    ],
  },
  {
    key: 'again',
    doc: '2026년 재도전성공패키지 공고(제2026-87호)의 평가지표',
    lastYear: true,
    note: '단계마다 60점이 안 되면 뽑는 수와 상관없이 떨어져요.',
    items: [
      {
        id: 'why',
        title: '문제인식',
        looks: '폐업 원인 분석, 재창업 아이템 추진 배경 및 필요성',
        points: '서류 35점 · 발표 25점',
        facts: ['company'],
        cue: /폐업|원인|배경|필요|실패/,
        asks: [
          { id: 'why-closed', q: '예전 사업을 접게 된 까닭을 대표님 말씀으로 적어 주세요. 그때 무엇이 가장 아쉬우셨나요?' },
          { id: 'why-again', q: '이번 사업은 그때와 무엇이 다른가요? 왜 다시 시작하셨나요?' },
        ],
      },
      {
        id: 'do',
        title: '실현가능성',
        looks: '아이템 개발(개선)방법, 경쟁력 확보 방안',
        points: '서류 30점 · 발표 35점',
        facts: ['cert'],
        cue: HOW,
        asks: [
          { id: 'do-plan', q: '지원금으로 언제까지 무엇을 만들거나 고치실 계획인가요?' },
          { id: 'do-diff', q: '비슷한 제품보다 나은 점은 무엇인가요? 숫자로 말할 수 있으면 숫자로요.' },
        ],
      },
      {
        id: 'grow',
        title: '성장전략',
        looks: '창업아이템의 사업화 전략 및 계획의 구체성',
        points: '서류 25점 · 발표 30점',
        facts: ['sales', 'customers'],
        cue: GROW,
        asks: [
          { id: 'grow-sell', q: '누구에게 얼마에 파시나요? 지금까지 판 곳과 금액도 적어 주세요.' },
          { id: 'grow-how', q: '앞으로 1 ~ 2년 동안 어떻게 늘리실 계획인가요?' },
        ],
      },
      { id: 'team', title: '팀(기업) 구성', looks: '대표자 및 고용인력이 보유한 기술 역량과 노하우', points: '서류 10점 · 발표 10점', facts: ['people'], cue: TEAM, asks: TEAM_ASKS },
    ],
  },
  {
    key: 'youth',
    doc: '2026년 청년창업사관학교 공고(제2026-60호)의 평가항목',
    lastYear: true,
    note: '발표심사는 대표님 본인이 직접 해야 해요(빠지면 떨어져요).',
    items: [
      {
        id: 'tech',
        title: '기술성',
        looks: '사업모델에 대한 기술성',
        facts: ['cert'],
        cue: HOW,
        asks: [
          { id: 'tech-what', q: '무엇을 만드시나요? 지금 어디까지 만들어졌나요?' },
          { id: 'tech-diff', q: '남들이 쉽게 따라 하기 어려운 점은 무엇인가요?' },
        ],
      },
      {
        id: 'biz',
        title: '사업성 · 성장성',
        looks: '사업모델에 대한 사업성, 성장성',
        facts: ['sales', 'customers'],
        cue: GROW,
        asks: [
          { id: 'biz-who', q: '누가 왜 사나요? 지금까지 판 곳이나 사겠다고 한 곳이 있으면 적어 주세요.' },
          { id: 'biz-size', q: '1년 · 3년 뒤 매출을 얼마로 보시나요? 그렇게 보시는 까닭도요.' },
        ],
      },
      {
        id: 'ceo',
        title: '대표자',
        looks: '대표자의 기업가 정신, 사업화 역량',
        facts: ['people'],
        cue: TEAM,
        asks: [
          { id: 'ceo-did', q: '대표님이 해 오신 일 가운데 이번 사업과 이어지는 것은 무엇인가요?' },
          { id: 'ceo-hard', q: '어려움을 이겨 낸 일이 있으면 한 가지만 적어 주세요.' },
        ],
      },
      {
        id: 'plan',
        title: '추진 계획',
        looks: '사업화 추진을 위한 계획, 사업계획서의 적정성 · 실현 가능성',
        facts: ['money'],
        cue: /일정|월|계획|단계|예산/,
        asks: [
          { id: 'plan-when', q: '올해 달마다 무엇을 하실 계획인가요?' },
          { id: 'plan-use', q: '지원금을 어디에 얼마씩 쓰실 계획인가요?' },
        ],
      },
    ],
  },
  {
    key: 'automation',
    doc: '2027년 공정자동화 구축 지원사업 공고(제2026-677호)의 서면 평가지표',
    note: '사업추진력 10점은 재무제표로 매겨요 — 글로 바꿀 수 없어요.',
    items: [
      {
        id: 'fit',
        title: '설비적정성',
        looks: '생산성 향상 정도(20) · 공정 개선의 혁신성(20) · 작업환경 개선 가능성(20)',
        points: '60점',
        facts: ['company'],
        cue: /생산|공정|불량|작업|자동화|시간당|개\/일/,
        asks: [
          { id: 'fit-now', q: '자동화할 공정을 지금 몇 분이 하시나요? 하루에 몇 개를 만들고 불량은 얼마나 나오나요?' },
          { id: 'fit-after', q: '자동화하면 하루 몇 개까지 늘고, 불량 · 걸리는 시간은 얼마나 줄어들 것으로 보시나요?' },
          { id: 'fit-hard', q: '지금 그 일을 하면서 위험하거나 힘든 점은 무엇인가요?(무거움 · 더위 · 먼지 · 다친 적)' },
        ],
      },
      {
        id: 'plan',
        title: '계획구체성',
        looks: '사업목표의 명확성(10) · 인력‧시설 운용계획의 구체성(10)',
        points: '20점',
        facts: ['people'],
        cue: /목표|일정|설치|담당|운영|교육/,
        asks: [
          { id: 'plan-goal', q: '이번 자동화의 목표를 숫자 하나로 말하면 무엇인가요?(생산량 · 불량률 · 시간)' },
          { id: 'plan-place', q: '장비를 놓을 자리와 전기는 준비돼 있나요? 들어온 뒤에는 누가 맡아 돌리나요?' },
        ],
      },
      {
        id: 'spread',
        title: '보급‧확산 가능성',
        looks: '유사공정 보급‧확산 가능성',
        points: '10점',
        cue: /유사|다른\s*(?:회사|기업|공정)|확산|보급/,
        asks: [{ id: 'spread-who', q: '같은 일을 하는 다른 회사에도 쓸 수 있는 방식인가요? 그런 회사가 얼마나 있나요?' }],
      },
      { id: 'power', title: '사업추진력', looks: '투자능력, 경영안정성(재무제표 점수)', points: '10점', facts: ['sales', 'money'], asks: [{ id: 'power-own', q: '회사가 내야 하는 절반은 어떻게 마련하실 계획인가요?' }] },
    ],
  },
  {
    key: 'robot',
    doc: '2027년 로봇활용 제조혁신 지원사업 공고(제2026-662호)의 평가지표',
    items: [
      {
        id: 'goal',
        title: '사업목표 및 전략',
        looks: '사업 목표 수립의 적절성 · 인력난 해소, 근로환경 개선 등 로봇 도입의 효과성 · 추진 일정의 적절성 및 실현가능성',
        points: '30점',
        facts: ['people'],
        cue: /목표|인력|근로환경|일정|효과/,
        asks: [
          { id: 'goal-num', q: '로봇을 들여서 이루고 싶은 것을 숫자로 적어 주세요.(생산량 · 불량률 · 사람이 하는 시간)' },
          { id: 'goal-people', q: '그 일을 할 사람을 구하기 얼마나 어려우세요? 지금 몇 분이 하고 계신가요?' },
        ],
      },
      {
        id: 'build',
        title: '로봇자동화시스템 구축 능력',
        looks: '구현 기술의 난이도 · 설계의 구체성 · 도입기업 공정 분석 및 공급기업 자동화 구축 역량',
        points: '50점',
        cue: /공정|설계|로봇|공급기업|시스템/,
        asks: [
          { id: 'build-flow', q: '그 공정은 처음부터 끝까지 어떤 차례로 하나요? 어디가 가장 막히나요?' },
          { id: 'build-who', q: '같이 할 로봇 공급기업은 정하셨나요? 비슷한 공정을 해 본 곳인가요?' },
        ],
      },
      { id: 'cost', title: '사업비 산정', looks: '사업비 구성 및 산출의 타당성', points: '20점', facts: ['money'], cue: /사업비|견적|비용|원/, asks: [{ id: 'cost-quote', q: '견적은 받아 보셨나요? 다른 곳 견적과 견주어 보셨나요?' }] },
    ],
  },
  {
    key: 'micro-make',
    doc: '2026년 소공인 스마트제조지원 공고(제2026-313호)의 서류평가지표(안)',
    lastYear: true,
    note: '영상으로 낼 때는 대표님이나 담당 직원이 직접 말해야 해요 — 공급업체가 대신 설명하면 뽑힌 것이 취소될 수 있어요.',
    items: [
      {
        id: 'why',
        title: '현황분석 및 문제인식',
        looks: '현 공정의 흐름 · 문제점(병목구간, 불량구간, 위험성)을 구체적으로 알고 있는지',
        points: '25점',
        cue: /공정|불량|병목|위험|문제/,
        asks: [
          { id: 'why-flow', q: '제품을 처음부터 끝까지 어떤 차례로 만드시나요?' },
          { id: 'why-hard', q: '그 가운데 가장 막히거나 불량이 많이 나는 곳은 어디인가요? 얼마나 나오나요?' },
        ],
      },
      { id: 'fit', title: '도입장비의 적정성', looks: '들이려는 기기 · 소프트웨어가 그 문제를 푸는 데 맞는지', points: '30점', cue: /장비|기기|소프트웨어|도입/, asks: [{ id: 'fit-what', q: '어떤 장비를 들이고 싶으세요? 그 장비가 위의 문제를 어떻게 풀어 주나요?' }] },
      { id: 'ready', title: '실현 가능성 및 준비도', looks: '설치할 자리 · 기반시설이 있고 바로 쓸 수 있는지', points: '20점', cue: /설치|장소|전기|공간/, asks: [{ id: 'ready-place', q: '장비를 놓을 자리와 전기는 준비돼 있나요? 누가 쓰나요?' }] },
      { id: 'effect', title: '기대효과', looks: '생산성 향상, 원가절감 등 구체적인 변화', points: '15점', cue: /생산|원가|줄|늘/, asks: [{ id: 'effect-num', q: '들이고 나면 하루 생산량 · 불량 · 비용이 얼마나 달라질 것으로 보시나요?' }] },
      { id: 'will', title: '전달력 및 개선의지', looks: '대표자의 공정개선 추진 의지', points: '10점', asks: [{ id: 'will-why', q: '이번에 꼭 바꾸고 싶으신 까닭을 한두 줄로 적어 주세요.' }] },
    ],
  },
  {
    key: 'rnd',
    doc: '2027년 개방협력형 기술개발사업 공고(제2026-699호)의 서면평가 기준',
    items: [
      {
        id: 'tech',
        title: '기술성',
        looks: '목표의 혁신성·도전성(15) · 내용의 창의성·차별성(15) · 개발 방법 및 검증계획의 적정성(10)',
        points: '40점',
        facts: ['cert'],
        cue: /목표|혁신|차별|성능|검증|시험/,
        asks: [
          { id: 'tech-goal', q: '무엇을 개발하시나요? 지금 있는 제품보다 어떤 성능을 얼마나 높이려고 하시나요?(숫자로)' },
          { id: 'tech-how', q: '어떤 차례로 개발하고, 잘 됐는지는 어디서 어떻게 시험하시나요?' },
        ],
      },
      {
        id: 'biz',
        title: '사업성',
        looks: '사업화 목표 및 추진전략의 적정성(15) · 시장 경쟁력 및 사업화 기대효과(15)',
        points: '30점',
        facts: ['sales', 'customers'],
        cue: GROW,
        asks: [
          { id: 'biz-who', q: '개발이 끝나면 누가 사나요? 사겠다고 한 곳이 있으면 적어 주세요.' },
          { id: 'biz-num', q: '개발 뒤 1 ~ 3년 매출을 얼마로 보시나요? 그렇게 보시는 까닭도요.' },
        ],
      },
      {
        id: 'team',
        title: '기술개발역량',
        looks: '연구책임자, 참여연구원의 경험 및 역량(10) · 선행연구개발 결과 활용(10) · 부정사용 이력(5)',
        points: '25점',
        facts: ['people', 'cert'],
        cue: /연구책임자|연구원|선행|특허|논문/,
        asks: [
          { id: 'team-lead', q: '개발을 이끄실 분은 누구이고, 비슷한 개발을 해 보신 적이 있나요?' },
          { id: 'team-before', q: '지금까지 해 둔 개발 · 시험 · 특허가 있으면 적어 주세요.' },
        ],
      },
      { id: 'money', title: '자금집행계획', looks: '자금집행계획의 적정성', points: '5점', facts: ['money'], cue: /사업비|인건비|재료비|예산/, asks: [{ id: 'money-use', q: '개발비를 사람 · 재료 · 시험 · 외주에 얼마씩 쓰실 계획인가요?' }] },
    ],
  },
  {
    key: 'export',
    doc: '2027년 산업통상부 수출바우처 공고(산업패키지 · 제2026-757호)의 평가지표',
    note: '수출액 · 매출 증가율 · 고용 증가율은 정부 통계로 매겨요 — 글로 바꿀 수 없어요.',
    items: [
      {
        id: 'power',
        title: '수출 경쟁력',
        looks: '주력 제품·서비스의 수출 준비도 및 경쟁력, 수출 마케팅 및 네트워크 역량',
        facts: ['cert', 'customers'],
        cue: /제품|인증|바이어|네트워크|경쟁/,
        asks: [
          { id: 'power-what', q: '해외에 팔 제품은 무엇이고, 다른 나라 제품보다 나은 점은 무엇인가요?' },
          { id: 'power-did', q: '지금까지 해 본 해외 영업(전시회 · 샘플 · 바이어 상담)을 적어 주세요.' },
        ],
      },
      {
        id: 'goal',
        title: '수출 목표의 명확성',
        looks: '수출바우처 활용 계획, 목표시장 진출 계획',
        cue: /목표|국가|시장|바우처|계획/,
        asks: [
          { id: 'goal-where', q: '올해 어느 나라에 얼마나 팔고 싶으세요?' },
          { id: 'goal-use', q: '바우처를 어디에 쓰실 계획인가요?(인증 · 전시회 · 번역 · 광고 · 운송 …)' },
        ],
      },
      { id: 'base', title: '사업 수출 기반', looks: '매출액 증가율, 고용증가율, 재무건전성(부채비율)', facts: ['sales', 'people', 'money'], asks: [] },
      { id: 'done', title: '수출 성과', looks: '수출액, 수출증가율, 수출시장 확대', facts: ['sales'], asks: [{ id: 'done-num', q: '최근 3년 수출액과 판 나라를 해마다 적어 주세요.(통관을 거치지 않은 간접 수출도)' }] },
    ],
  },
  {
    key: 'export-star',
    doc: '2027년 K-수출스타 500 공고(제2026-790호)의 평가항목',
    note: '발표는 대표님이나 수출 담당 임원이 직접 해야 해요(10분 발표 · 5분 질의응답).',
    items: [
      {
        id: 'grow',
        title: '수출 성장전략',
        looks: '수출 1천만 달러 달성·추가 확대 전략의 구체성 및 실현 가능성',
        facts: ['sales', 'customers'],
        cue: /수출|천만|목표|전략/,
        asks: [
          { id: 'grow-how', q: '연간 수출 1천만 달러까지 어떤 나라 · 고객으로 늘리실 계획인가요?' },
          { id: 'grow-use', q: '이 사업으로 무엇을 가장 먼저 하고 싶으세요?' },
        ],
      },
      { id: 'will', title: '경영진 의지 및 실행역량', looks: '수출 확대 의지, 추진체계, 질의에 대한 답변 구체성', facts: ['people'], cue: TEAM, asks: [{ id: 'will-who', q: '수출을 맡은 분은 누구이고 몇 분인가요? 대표님은 어떤 일을 직접 하시나요?' }] },
      { id: 'power', title: '수출 제품·기술 경쟁력', looks: '제품 및 기술 경쟁력, 수출 희망 시장 경쟁력', facts: ['cert'], cue: /제품|기술|경쟁|인증/, asks: [{ id: 'power-diff', q: '해외 고객이 우리 제품을 고르는 까닭은 무엇인가요? 가진 해외 인증도 적어 주세요.' }] },
      { id: 'did', title: '해외진출 노력 및 성과', looks: '그간의 해외시장 개척 노력과 성과, 마케팅 및 네트워크 역량', facts: ['sales'], cue: /전시회|바이어|현지|개척/, asks: [{ id: 'did-what', q: '지금까지 한 해외 영업과 그 결과를 적어 주세요.(전시회 · 바이어 · 계약)' }] },
    ],
  },
  {
    key: 'region',
    doc: '2027년 5극3특 성장엔진 사업화 지원사업 수정공고(제2026-715호)의 선정평가 지표(안)',
    items: [
      { id: 'goal', title: '사업화 목표의 적정성', looks: '지역주력산업과의 부합성 · 목표의 구체성 및 타당성 · 연차별 목표 및 성과지표', facts: ['company'], cue: /목표|주력산업|성과지표/, asks: [{ id: 'goal-what', q: '함께 무엇을 만들어 언제까지 얼마나 파실 계획인가요?(해마다 목표)' }] },
      { id: 'work', title: '사업내용 및 사업비의 적정성', looks: '추진전략 및 세부 수행계획 · 추진일정의 실현 가능성 · 사업비 편성 및 배분', facts: ['money'], cue: /일정|사업비|추진/, asks: [{ id: 'work-how', q: '어떤 차례로 진행하고, 회사마다 얼마씩 쓰실 계획인가요?' }] },
      { id: 'power', title: '기업 및 참여기관의 수행역량', looks: '보유 기술·제품의 경쟁력 및 사업화 준비 수준 · 전문성 · 인력·시설·장비', facts: ['people', 'cert'], cue: TEAM, asks: [{ id: 'power-have', q: '우리 회사와 함께할 회사가 가진 기술 · 사람 · 장비를 적어 주세요.' }] },
      { id: 'team', title: '컨소시엄 협업의 필요성 및 적정성', looks: '공동 사업화의 필요성 · 역할분담 및 보유역량의 상호보완성 · 협업의 구체성 및 지속 가능성', cue: /협업|역할|컨소시엄|함께/, asks: [{ id: 'team-why', q: '왜 그 회사와 함께해야 하나요? 누가 무엇을 맡나요?' }] },
      { id: 'effect', title: '사업화 기대효과', looks: '시장진입 가능성 · 공급망 진입·확대 · 매출·고용 창출 및 지역산업 파급효과', facts: ['sales', 'customers'], cue: GROW, asks: [{ id: 'effect-who', q: '끝나면 누가 사나요? 매출과 새로 뽑을 사람은 얼마나 늘 것으로 보시나요?' }] },
    ],
  },
  {
    key: 'hundred',
    doc: '2026년 백년소상공인 모집 공고(제2026-75호)의 지정 평가 기준',
    lastYear: true,
    items: [
      {
        id: 'run',
        title: '경영 일반',
        looks: '사업지속성(45) · 경영역량(10)',
        points: '55점',
        facts: ['company', 'sales'],
        cue: /년|이어|물려|시작/,
        asks: [
          { id: 'run-since', q: '언제 누가 시작하셨나요? 지금까지 이어 오면서 가장 어려웠던 때와 이겨 내신 이야기를 적어 주세요.' },
          { id: 'run-next', q: '앞으로 누가 이어 갈 계획인가요?' },
        ],
      },
      { id: 'good', title: '제품·서비스 차별성·우수성', looks: '독창성, 시장성(15) · 신뢰성, 인지도(15)', points: '30점', facts: ['cert', 'customers'], cue: /비법|기술|손님|고객|방식/, asks: [{ id: 'good-only', q: '우리만의 방식이나 제품은 무엇인가요? 오래 찾아 주시는 손님 이야기도 적어 주세요.' }] },
      { id: 'local', title: '지역사회 기여도', looks: '근로자의 장기 고용(5) · 지역사회에 대한 공헌 활동(10)', points: '15점', facts: ['people'], cue: /지역|봉사|기부|직원/, asks: [{ id: 'local-did', q: '가장 오래 일한 직원은 몇 년 되셨나요? 동네를 위해 해 오신 일이 있으면 적어 주세요.' }] },
    ],
  },
]

/** 정책자금 — 공고에 심사표가 없다(기업평가 · 현장 확인). 상담에서 흔히 여쭙는 다섯 가지 */
const FUND_FORM: PlanForm = {
  key: 'fund',
  doc: '공고에 심사 항목표가 없어 신청 · 상담에서 흔히 여쭙는 것이에요',
  usual: true,
  items: [
    { id: 'what', title: '무슨 일을 하는 회사인지', looks: '제품 · 서비스 · 고객', facts: ['company', 'customers'], cue: /제품|서비스|고객/, asks: [{ id: 'what-sell', q: '무엇을 누구에게 파시나요? 가장 큰 거래처도 적어 주세요.' }] },
    { id: 'why', title: '돈이 필요한 까닭', looks: '왜 지금 필요한지', cue: WHY, asks: [{ id: 'why-now', q: '왜 지금 돈이 필요하신가요? 늦어지면 어떤 일이 생기나요?' }] },
    { id: 'use', title: '쓸 곳과 금액', looks: '무엇에 얼마를 쓰는지', facts: ['money'], cue: /원|견적|구입|재료/, asks: [{ id: 'use-what', q: '어디에 얼마씩 쓰실 계획인가요?(기계 · 재료 · 인건비 — 견적서가 있으면 그 금액으로)' }] },
    { id: 'after', title: '쓴 뒤 달라지는 것', looks: '매출 · 고용이 어떻게 바뀌는지', facts: ['sales', 'people'], cue: GROW, asks: [{ id: 'after-num', q: '그 돈을 쓰면 매출이 언제부터 얼마나 늘 것으로 보시나요? 그렇게 보시는 까닭도요.' }] },
    { id: 'pay', title: '갚을 계획', looks: '어떤 돈으로 갚는지', facts: ['money'], cue: /상환|갚/, asks: [{ id: 'pay-how', q: '지금 있는 대출과 달마다 갚는 돈은 얼마인가요? 새로 빌리면 무엇으로 갚으실 계획인가요?' }] },
  ],
}

const COMMON_FORM: PlanForm = {
  key: 'common',
  doc: '이 공고의 심사 항목은 아직 확인하지 못해 흔히 여쭙는 것이에요 — 공고 글의 평가 항목을 먼저 봐 주세요',
  usual: true,
  items: [
    { id: 'why', title: '왜 필요한지', looks: '지금 겪는 문제와 필요성', facts: ['company'], cue: WHY, asks: [{ id: 'why-now', q: '지금 가장 불편하거나 막히는 일은 무엇인가요? 얼마나 손해를 보고 계신가요?' }] },
    { id: 'do', title: '무엇을 할지', looks: '할 일 · 일정', cue: HOW, asks: [{ id: 'do-plan', q: '지원을 받으시면 언제까지 무엇을 하실 계획인가요?' }] },
    { id: 'use', title: '어디에 얼마를 쓸지', looks: '사업비', facts: ['money'], cue: /원|견적|비용/, asks: [{ id: 'use-what', q: '어디에 얼마씩 쓰실 계획인가요? 회사가 내는 몫은 어떻게 마련하시나요?' }] },
    { id: 'team', title: '누가 할지', looks: '대표자 · 담당자', facts: ['people'], cue: TEAM, asks: TEAM_ASKS },
    { id: 'effect', title: '끝나면 무엇이 달라지는지', looks: '매출 · 고용 · 비용', facts: ['sales', 'customers'], cue: GROW, asks: [{ id: 'effect-num', q: '끝나고 나면 매출 · 비용 · 직원 수가 얼마나 달라질 것으로 보시나요?' }] },
  ],
}

/** 사업 이름 → 심사표. 위에서부터(좁은 것 먼저) */
const MATCH: readonly [RegExp, string][] = [
  [/재도전성공패키지/, 'again'],
  [/창업도약패키지/, 'jump'],
  [/초기창업패키지|창업중심대학/, 'startup'],
  [/청년창업사관학교/, 'youth'],
  [/공정\s*자동화/, 'automation'],
  [/로봇\s*활용\s*제조/, 'robot'],
  [/소공인\s*스마트\s*제조|스마트\s*제조\s*지원|스마트\s*공방/, 'micro-make'],
  [/수출\s*스타\s*500/, 'export-star'],
  [/(?:산업\s*\(?패키지\)?|긴급대응)\s*바우처|산업통상부\s*수출\s*바우처/, 'export'],
  [/5극\s*3특/, 'region'],
  [/백년\s*(?:소상공인|소공인|가게)/, 'hundred'],
  [/기술\s*개발|연구\s*개발|R\s*&\s*D/i, 'rnd'],
]

const BY_KEY = new Map<string, PlanForm>([...FORMS, FUND_FORM, COMMON_FORM].map((f) => [f.key, f]))

export const planFormByKey = (key: string): PlanForm | null => BY_KEY.get(key) ?? null
export const ALL_PLAN_FORMS: readonly PlanForm[] = [...BY_KEY.values()]

export function planFormOf(app: Pick<FundingApplication, 'programName' | 'fund'>): PlanForm {
  if (app.fund) return FUND_FORM
  const hit = MATCH.find(([re]) => re.test(app.programName))
  return (hit && BY_KEY.get(hit[1])) || COMMON_FORM
}

/** 연구개발은 개별 공고마다 표가 조금씩 다르다 — 개방협력형 말고는 '같은 부처의 올해 기준' 이라고 밝힌다 */
export function formDocLine(form: PlanForm, app: Pick<FundingApplication, 'programName'>): string {
  if (form.usual) return form.doc
  if (form.key === 'own') return `${form.doc}이에요`
  if (form.key === 'rnd' && !/개방협력형/.test(app.programName)) return `${form.doc}이에요 — 이 사업의 공고가 나오면 그 표를 먼저 봐 주세요`
  return form.lastYear ? `${josa(form.doc, '이에요/예요')} — 올해 공고가 나오면 그 표를 먼저 봐 주세요` : `${form.doc}에서 확인했어요`
}

export function selfRuleOf(form: PlanForm): SelfRule {
  if (form.key === 'again') return { text: '사업계획서를 남이 대신 써서 내면 쓴 사람과 신청한 대표님 모두 처벌될 수 있어요. 신청도 대표님 본인이 해야 해요.', doc: '2026년 재도전성공패키지 공고(제2026-87호)' }
  if (form.key === 'startup' || form.key === 'jump') return { text: '대표님 본인이 신청해야 하고, 남이 신청하면 떨어져요. 평가에도 대표님이 직접 나와야 해요.', doc: form.key === 'jump' ? '2026년 창업도약패키지 공고(제2026-39호)' : '2026년 초기창업패키지 공고(제2026-38호)' }
  if (form.key === 'micro-make') return { text: '신청할 때 대표님 말고 다른 사람이 끼어드는 것을 엄격히 막아요.', doc: '2026년 소공인 스마트제조지원 공고(제2026-313호)' }
  return { text: '정부 지원사업은 본인이 신청하는 것이 원칙이에요. 남이 끼어 사실과 다른 서류를 내면 뽑힌 뒤에도 취소될 수 있어요.', doc: '2027년 소상공인 정책자금 공고(제2026-705호) 별표 4' }
}
