/**
 * D-1134 만난 뒤 한 통 — 약속 결과를 '했어요' 로 남기면, 그 자리에서 고객께 드릴 글이 나온다.
 *
 * 만나고 나서 바로 보내는 '오늘 감사했습니다 · 보내 주실 서류 · 다음에 뵐 날' 이 한 통이면 서류도 약속도 서로 다르게 기억하지 않는다.
 * 예전에는 말하기 대본을 쓰는 계정에만 정리 문자가 있었고, 구독 고객이 결과를 남긴 자리에서는 저장하고 끝이었다 — 부탁한 서류는 사흘 뒤 재촉으로 처음 글이 되었다.
 *
 *  - 기록에 있는 것만: 만난 날 · 그 만남에서 보내 주시기로 한 서류(주시기로 한 날과 함께) · 다음에 뵐 날. 들은 말은 싣지 않는다('접으셨다' 는 계획을 '적어 두었습니다' 라고 보낼 수 있다).
 *  - 금액 · 판정 · 반응 · 내 메모 0. 세무사 · 은행과 만난 것, 혼자 한 일에는 내지 않는다.
 *  - 통화는 남길 것(서류 · 다음 약속)이 있을 때만. 만난 날부터 사흘까지.
 * 순수 함수 · 규칙(AI 아님) · 보내는 것은 사람이다.
 */
import { localDateOf } from '../lib/appClock'
import type { ClientOpsRecord, DocRequest } from '../types/clientOps'
import { apptName, isCallAppt, isMeetingAppt, typedPlaceOf } from './apptKind'
import { friendlyDate, splitNextTime } from './clientOpsNextAction'
import { openRequests, requestProgress } from './docRequests'
import { metThem } from './metDays'
import { apptSayName, sayName } from './sayName'
import { uploadHintLines } from './uploadHint'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const gap = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
const dayOf = (v: string | null | undefined): string => (!v ? '' : DAY.test(v) ? v : localDateOf(v))
/** 며칠까지 내밀까 — 금요일에 만나고 월요일에 보내는 것까지 */
export const MET_DAYS = 3
/** 통화 뒤에 드린 글의 표시 — 같은 날 만나면 만난 뒤 글은 따로 */
const CALL_KEY = '@call'
/** 그 만남에서 보내 주시기로 한 서류의 요청 이름(promisedDocs 가 붙인다) */
const PROMISED = /보내 주시기로 한 서류$/
/** 한 글에 이름으로 적는 서류 — 넘으면 '외 n가지' */
const SHOWN = 8
/** 서류 이름 — 괄호 안은 서류를 가리키는 말만 남긴다('통장 사본(법인)' · '재무제표(최근 3년)'). '(잔액 부족) · (경리한테 받기)' 같은 내 메모는 뺀다 */
const DOC_PAREN = /^[\s\d년월분기개부~.,·-]*$|^(?:최근\s*\d+\s*(?:년|개년|개월)(?:분|치)?|법인|개인|대표자?|국문|영문|사본|원본|전체|앞뒤|양면|확정|표준|부속명세서?\s*(?:포함)?|말소\s*사항\s*포함|제출용|발급용|국세|지방세|고용|산재|건강|연금|4대\s*보험|[A-Za-z\s]{1,12})$/
export const docSay = (label: string): string => (sayName(label) || label).replace(/\s*\(([^)]*)\)/g, (all, inside: string) => (DOC_PAREN.test(inside.trim()) ? all : '')).replace(/\s+/g, ' ').trim() || label

/**
 * 대표님과의 약속이라고 볼 수 있는 이름인가 — 아는 말을 모두 떼고 남는 것이 없을 때만.
 * '농협 방문 · 노무법인 미팅 · 주간 회의 · 조문 방문' 처럼 모르는 말이 남으면 고객께 감사 글을 내지 않는다
 * (상대를 하나씩 막는 낱말 목록으로는 새는 것이 끝이 없었다 — 놓치는 것이 엉뚱한 분께 내는 것보다 낫다).
 */
const TIME = /(?:오전|오후|아침|저녁|낮|밤)\s*\d{1,2}\s*시(?:\s*(?:반|\d{1,2}\s*분))?|\d{1,2}\s*[:시]\s*(?:\d{1,2}\s*분?|반)?|시간\s*(?:확인\s*중|미정|조율\s*중)|(?:오전|오후|저녁|아침)(?:에)?/g
/** 만나는 꼴 · 자리 — 고객 글의 '다음에 뵐 날' 에 그대로 적어도 되는 말 */
const PLAIN =
  /\d+\s*차|1\s*:\s*1|일대일|첫|최초|초도|초기|신규|두\s*번째|세\s*번째|마지막|최종|(?:\d{1,2}월|\d분기|월간|월례|분기|반기|상반기|하반기|연간|연말|연초|신년|새해|명절|정기)|본사|제?\s*\d?\s*공장|신축|사무실|사업장|현장|매장|회사|온라인|화상|비대면|줌|zoom|구글\s*미트|영상|대면|내방|재방문|대표(?:이사)?(?:님|자님)?(?:이|께서)?|사장님(?:이|께서)?|조찬|오찬|점심|차담|커피|카페|스타벅스|식사|티타임|잠깐|중간|점검|착수|시작|킥오프|결과|완료|진행|상황|보고(?:서|회)?|설명|안내|맞춤|예약|받으러|견적서?|재계약|계약서?|체결|서명|날인|(?:재)?협의|서류|자료|전달|수령|검토|확인|보완|공유|신청|진단|협약|발표|미팅|방문|상담|면담|만남|마무리|찾아\s*뵙기|뵙기|(?:저희|우리)(?=\s*(?:사무실|회사))|예정|약속|일정|하기|관련|논의|및|겸|(?:에서|에|의|과|와|으?로)(?=\s|$)/gi
/** 고객과의 자리를 이르는 말 — 글에는 적지 않는다(우리끼리 부르는 말) */
const OURS = /제안서?|자문|PT|프레젠테이션|추가|클로징|후속|사후\s*관리|안부|감사\s*인사|인사(?!과)차?|성과|계획|목표|갱신|도입|변경|정비|기업|경영|업무|실무|무료|유료|결산|가결산|재무제표|현황/gi
/** 일의 이름 — 글에는 '미팅 · 방문' 까지만 적는다(승계 · 가지급금 · 대출 같은 말이 남의 눈에 띄지 않게) */
const WORKS =
  /(?:정책|운전|시설)?\s*자금(?:\s*조달)?|고용\s*지원금|지원금|청년\s*도약|육아\s*휴직|지원\s*사업(?!장)|사업\s*계획서|사업(?!장)|공고|과제|R\s*&\s*D|세무|노무|재무(?!제표)|세금|법인세|부가세|종소세|종합\s*소득세|경정\s*청구|대출|직원\s*채용|채용|급여|퇴직금|배당|주식\s*이동|가업\s*승계|승계|가지급금|보험|4대\s*보험|취업\s*규칙|근로\s*계약서?|절세|벤처(?:\s*(?:기업\s*)?(?:인증|확인))?|인증|ISO|(?:기업\s*부설\s*)?연구소|설립|특허|출원|직무\s*발명|이노비즈|메인비즈|정관|주주\s*(?:명부|총회)|법인\s*(?:전환|설립)|창업\s*감면|세액\s*공제|컨설팅|스마트\s*공장|홈페이지|마케팅|브랜딩|AX|AI/gi
/** 통화로 쓰는 말 — '견적서 통화 · 서류 전화 · 계약 전화' 는 내 할 일일 수 있어 뺀다 */
const KNOWN_CALL = /\d+\s*차|첫|대표(?:이사)?(?:님|자님)?|사장님|상담|면담|미팅|정기|월간|점검|안부|인사(?!과)|예정|약속|하기|(?:정책\s*자금|고용\s*지원금|지원금|벤처\s*인증|연구소)(?=\s*(?:전화|통화)?\s*상담)|(?:으?로)(?=\s|$)/g
const rest = (name: string, drop: RegExp, known: readonly RegExp[] = [WORKS, OURS, PLAIN]): string => known.reduce((t, re) => t.replace(re, ' '), name.replace(/\([^)]*\)/g, ' ').replace(TIME, ' ').replace(drop, ' ')).replace(/[\s·,/()~\-–—]+/g, '')
type Who = Pick<ClientOpsRecord, 'companyName' | 'representativeName'> & Partial<Pick<ClientOpsRecord, 'businessAddress'>>
/** 상호 앞부분이 이런 말이면 그 회사를 줄여 부른 것이 아닐 수 있다(신한테크 '신한 방문' · 우리산업 '우리 회의' · 온라인마켓 '온라인 회의') — 그런 회사는 이름 전체 · 대표님 · 차수가 있어야 한다 */
const COMMON2 = new RegExp(
  `^(?:${[
    '신한 하나 우리 국민 기업 농협 수협 산업 신용 기술 보증 직원 가족 거래 협력 고객 대표 사장 회사 공장 사업 세무 노무 법무 특허 회계 은행 보험 금융 투자 관리 경영 교육 학교 병원 정부 국제 대한 한국 중앙 현대 삼성 미래 동양 동아 동부 서부 남부 북부 제일 신규 본사 전국 종합',
    '월간 주간 연간 정기 온라 영상 화상 아침 점심 저녁 오전 오후 물류 광고 부동 디자 인쇄 포장 건설 건축 설비 유통 식품 개발 소프 컴퓨 청년 경리 노동 변호 인사 총무 생산 영업 품질 연구 실험 환경 에너 전기 전자 기계 금속 화학 섬유 의류 가구 농업 수산 축산 무역 수출 수입 운송 택배 창고 시설 안전 위생 청소 경비 여행 관광 숙박 호텔 음식 카페 커피 식당 외식 급식 마트 매장 상가 시장 쇼핑 홍보 마케 브랜 콘텐 방송 출판 사진 음악 미술 체육 운동 건강 의료 약국 치과 한의 요양 복지 보육 어린 학원 과외 취업 창업 벤처 혁신 스마 디지 데이 인공 로봇 자동 모바 게임 문화 예술 공예 플라 반도 배터 친환 태양 조선 항공 철강 목재 석재 유리 고무 종이 팀장 팀원 외주 하청 원청 공공 민간 지역 마을 협동 조합 협회 재단 센터 평생 국내 해외 글로 세계 아시 유럽 미국 중국 일본',
    '서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주 강남 강동 강북 강서 송파 서초 마포 용산 종로 성동 성북 광진 동작 영등 구로 금천 관악 양천 수원 성남 용인 고양 부천 안산 안양 평택 화성 김포 파주 시흥 군포 의왕 하남 이천 안성 오산 포천 양주 여주 청주 충주 제천 천안 아산 서산 당진 전주 익산 군산 목포 여수 순천 광양 포항 구미 경주 김천 안동 김해 창원 진주 양산 거제 통영 원주 춘천 강릉 속초 분당 일산 판교 송도 동탄 광교',
  ]
    .join(' ')
    .split(' ')
    .join('|')})$`,
)
/** 회사 · 대표님 이름('박 대표님' 도) · 그 회사 주소의 지명은 적혀 있어도 그 고객이다. names: 지명은 빼고 이름만 */
const own = (record: Who, names_ = false): RegExp => {
  const company = (record.companyName ?? '').replace(/주식\s*회사|유한\s*회사|\((?:주|유)\)|㈜/g, '').trim()
  const rep = (record.representativeName ?? '').trim()
  // '(주)한빛정밀' 을 '한빛' 이라고만 적는다 — 앞 두 글자까지
  const names = [company, ...(company.length > 3 && /^[가-힣]+$/.test(company) ? [company.slice(0, 3), company.slice(0, 2)].filter((x) => !COMMON2.test(x.slice(0, 2))) : []), rep].filter((x) => x.length >= 2)
  // '평택 사업장 · 평택점' 은 그 회사 자리지만 '평택시 미팅 · 경기도 협의' 는 시청 · 도청과의 자리다
  const places = names_
    ? []
    : (record.businessAddress ?? '').split(/[\s,()]+/).flatMap((w) => {
        const stem = w.replace(/(?:특별시|광역시|특별자치[시도]|시|군|구|도|읍|면|동)$/, '')
        return /(?:시|군|구|도)$/.test(w) ? [stem] : [w, stem]
      }).filter((w) => /^[가-힣]{2,}$/.test(w))
  const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const spot = (w: string): string => `${esc(w)}(?:(?:시|군|구)(?=\\s*(?:본사|공장|사업장|사무실|매장|현장))|점(?=\\s))?`
  const words = [...[...new Set([...names, ...places])].sort((a, b) => b.length - a.length).map((w) => (names.includes(w) ? esc(w) : spot(w))), ...(rep.length >= 2 && /^[가-힣]/.test(rep) ? [`${rep[0]}\\s*(?=대표)`] : [])]
  return words.length ? new RegExp(words.join('|'), 'g') : /$^/g
}
/** '대표님 · 사장님' 앞에 와도 이 고객인 말 — 그 밖의 말이 붙으면('신규 대표님 · 홈페이지 대표님 · 카페 사장님 · 김 대표님') 다른 분이다 */
const BEFORE_WHO = /\d+\s*차|첫|정기|월간|월례|분기|반기|상반기|하반기|연간|연말|연초|신년|새해|명절|\d{1,2}월|마지막|최종|우리|재방문|방문|미팅|상담|면담|점심|오찬|조찬|식사|차담|안부|인사(?!과)차?|\S+에서|(?:에|및|겸)(?=\s|$)/g
const THEM = /대표(?:이사)?(?:님|자님)|사장님/g
const noParen = (name: string): string => name.replace(/\([^)]*\)/g, ' ')
const headOk = (head: string, r: Who): boolean => `${head.replace(TIME, ' ')}대표`.replace(own(r), ' ').replace(/대표$/, ' ').replace(BEFORE_WHO, ' ').replace(/[\s·,/~\-–—]+/g, '') === ''
/** 이름에 적힌 대표님 · 사장님이 모두 이 고객인가(한 번도 없으면 그렇다) */
const sameThem = (name: string, r: Who): boolean => [...noParen(name).matchAll(THEM)].every((m) => headOk(noParen(name).slice(0, m.index), r))
/**
 * 괄호 메모에 다른 분이 적혀 있나 — '상담(신한 지점장) · 방문 (다른 고객)'.
 * 대표님 · 회사 이름 · 차수가 있는 이름이면 사람 · 곳을 이르는 말만 막고('2차 미팅 (예산 없음)'), 그냥 '미팅 (…)' 이면 아는 말로만 된 것만 받는다. 같이 오신 분('세무사 동석')은 괜찮다.
 */
const PAREN_OTHER = /사장|점장|부장|과장|차장|팀장|실장|소장|국장|이사|담당|대리|주임|설계사|컨설턴트|임대|건물주|업체|제작|납품|거래처|고객|회사|상사|은행|세무|노무|법무|변리|회계|기관|공단|재단|센터|협회|시청|구청|소개|지인|친구|다른|타사|원청|하청|외주|협력/
/** 사람 · 곳이 아니라 내 메모로 읽히는 끝말('잔소리 심함 · 예산 없음 · 2층') */
const PAREN_MEMO = /(?:[함음됨임]|예정|필요|부족|준비|요망|가능|주의|금지|까지|부터|받기|하기|것|\d\s*[층호])$/
const parenOther = (name: string, r: Who): boolean =>
  [...name.matchAll(/\(([^)]*)\)/g)].some((m) => {
    const t = m[1].trim()
    if (!t || /(?:동석|동행|참석|같이|함께)$/.test(t)) return false
    if (rest(t.replace(/[()]/g, ' '), own(r)) === '' && !/대표|사장/.test(t)) return false
    return sayWho(noParen(name), r) || PAREN_MEMO.test(t) ? PAREN_OTHER.test(t.replace(own(r), ' ').replace(/^\s*(?:우리\s*)?(?:대표(?:이사)?님|사장님)/, ' ')) : !(/^(?:대표(?:이사)?님|사장님)?$/.test(t.replace(own(r), '').trim()))
  })
/** 대표님과 같이 간 자리('대표님 모시고 신보 방문') — 우리 대표님인지 모르는 말('다른 대표님 · 소개받은 대표님')이 앞에 있으면 아니다 */
const AGENCY = /신보|기보|신용\s*보증\s*(?:기금|재단)|기술\s*보증\s*기금|보증\s*재단|중진공|소진공|공단|진흥원|은행|세무서|구청|시청|군청|도청|노동부|고용\s*센터|기관/g
const withRep = (name: string, r: Who): boolean => {
  const m = /^(?:우리\s*)?(.{0,12}?)대표(?:님|자님)(?:(?:과|와|이랑|을|를)|\s*모시고)?\s*(?:함께|같이|모시고)?\s+(.+)$/.exec(name.trim())
  return !!m && headOk(m[1], r) && rest(m[2].replace(AGENCY, ' '), own(r)) === ''
}
/** 이 고객의 이름이 적혀 있다 — 대표님 · 회사 이름 */
const named = (name: string, r: Who): boolean => (/대표(?:이사)?(?:님|자님)|사장님/.test(noParen(name)) && sameThem(name, r)) || own(r, true).test(noParen(name))
/** 이 고객과의 자리라고 적혀 있다 — 이름 · 차수 */
const sayWho = (name: string, r: Who): boolean => named(name, r) || /\d\s*차/.test(name)
/** 자리를 이르는 말 앞에 와도 그 고객의 자리인 것('정기 회사 방문 · 대표님 사무실 · 제2 공장') — 그 밖의 말이 붙으면('세무 사무실 · 홈페이지 회사 · 신규 기업') 다른 곳이다 */
const BEFORE_PLACE = /^$|(?:대표(?:이사)?(?:님|자님)(?:이|께서)?|사장님|저희|우리|본사|신축|제?\s*\d+|\d\s*차|첫|정기|월간|월례|분기|반기|상반기|하반기|연간|연말|연초|신년|새해|명절|\d{1,2}월|마지막|최종|마무리|재방문|방문|미팅|상담|점심|오찬|조찬|식사|차담|안부|인사차?|[·,/]|에서|에|및|겸)$/
const PLACE = /회사|사무실|사업장|공장|매장|현장|기업(?!\s*(?:인증|확인|부설))/g
const otherPlace = (name: string, r: Who): boolean => {
  const t = name.replace(/\([^)]*\)/g, ' ').replace(TIME, ' ')
  return [...t.matchAll(PLACE)].some((m) => {
    const head = t.slice(0, m.index).trim()
    if (m[0] === '기업' && /신축$|\d$/.test(head)) return true
    return !(BEFORE_PLACE.test(head) || BEFORE_PLACE.test(head.replace(own(r, true), ' ').trim()) || (m[0] !== '기업' && BEFORE_PLACE.test(head.replace(own(r), ' ').trim().replace(/^[시군구]$/, ''))))
  })
}
/**
 * 누구와의 자리인지 이름만으로는 모르는 것 — 대표님 · 회사 이름 · 차수가 없으면 내지 않고 묻는다.
 * 사람을 뽑고 급여를 이야기하는 면담은 직원과 · 일을 맡긴 곳과의 미팅('홈페이지 · 세무 · 특허 미팅')은 그곳과 · '회의' 는 우리끼리 · 발표는 기관에서일 수 있다
 */
const UNSURE: readonly RegExp[] = [
  /회의/,
  /(?:채용|급여|육아\s*휴직|퇴직금|근로\s*계약|취업\s*규칙|청년).*(?:면담|미팅|만남|방문)/,
  /(?:세무|노무|재무|회계|특허|출원|보험|스마트\s*공장|홈페이지|마케팅|브랜딩|AX|AI|ISO)\s*(?:관련|업무|도입|점검|검토|진행|협의|논의|결과|보고)?\s*(?:미팅|방문|면담|만남|협의|점검)/i,
  /(?:과제|공고|사업|R\s*&\s*D|협약).*(?:발표|PT|프레젠테이션|평가)/i,
  /주주\s*총회\s*(?:방문|참석|미팅)/,
  /업무\s*협약/,
]
const plainMeet = (name: string, r: Who): boolean =>
  isMeetingAppt(name) &&
  !isCallAppt(name) &&
  !otherPlace(name, r) &&
  sameThem(name, r) &&
  !parenOther(name, r) &&
  // 차수만으로는 모른다('1차 채용 면담 · 2차 홈페이지 미팅') — 이름이 적힌 것만 헷갈리는 일 이름을 이긴다
  (withRep(name, r) || (metThem(name) && !/업무\s*협약/.test(name) && (named(name, r) || (/\d\s*차/.test(name) && rest(name.replace(/회의/g, ' '), own(r), [PLAIN]) === '') || !UNSURE.some((re) => re.test(name))) && rest(name.replace(/회의/g, ' ').replace(/(대표(?:이사)?님)\s*[·,]\s*(?:이사|상무|전무|부장|실장|과장|사모)님/g, '$1'), own(r)) === ''))
/** '다음에 뵐 날' 로 적어도 되나 — 이 고객과 뵙는 날인 것이 또렷할 때만(일 이름만 적힌 '벤처인증 미팅' · '업무 미팅 · 신규 상담 · 평택 미팅' 은 다른 곳과의 약속일 수 있다) */
const VAGUE = /신규|기업|업무|실무|경영/
const sureNext = (name: string, r: Who): boolean => plainMeet(name, r) && (sayWho(name, r) || (!VAGUE.test(name) && (/상담/.test(name) || rest(name, own(r, true), [OURS, PLAIN]) === '')))
/** 통화로 하는 상담인가 — '미수금 전화 · 다시 전화 · 경리 통화' 는 내 할 일이다 */
const plainCall = (name: string, r: Who): boolean => isCallAppt(name) && metThem(name) && rest(name.replace(/통화|전화/g, (w, at: number, all: string) => (/^\s*상담/.test(all.slice(at + w.length)) ? w : ' ')).replace(/(?:통화|전화)(?=\s*상담)/g, ' '), own(r), [KNOWN_CALL]) === ''
/** 이 약속 이름이면 만난 뒤 글을 저절로 내나 — 아니면 결과 창이 '그래도 보기' 를 묻는다 */
export const metSure = (name: string, r: Who): boolean => plainMeet(name, r) || plainCall(name, r)

/** 고객께 말하는 약속 이름 — 이름 · 괄호 메모 · 우리끼리 부르는 말은 떼고, 꼴과 자리를 이르는 말로만 된 것이 아니면 '미팅 · 방문' 까지만 */
const visitSay = (name: string, r: Who): string => {
  const short = /방문|찾아/.test(name) ? '방문' : '미팅'
  const s = name
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s*·?\s*시간\s*(?:확인\s*중|미정|조율\s*중)/g, '')
    .replace(own(r), ' ')
    .replace(/대표(?:이사)?(?:님|자님)?|사장님|클로징|(?:제안|추가|안부|후속|사후\s*관리)(?!서)(?:\s*겸)?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return rest(s, /$^/, [PLAIN]) === '' ? apptSayName(s) || short : short
}

export interface MetLetter {
  id: string
  title: string
  /** 인사 · 끝인사를 뺀 줄 */
  lines: string[]
  /** 이 글이 같이 말한 다른 안내의 열쇠(내일 약속 안내) */
  told: string[]
}

export interface LastMet {
  on: string
  /** 통화로 한 것인가 */
  call: boolean
  /** 적은 때 — 그 전에 보낸 글은 이 만남을 말한 것이 아니다 */
  at: string
}

/** '했어요' 로 닫은 약속(만남 · 통화) — 최근 것부터. 다른 분과의 약속 · 혼자 한 일은 아니다. any: 사람이 '그래도 이 고객께' 라고 한 바로 그 저장 */
export function metList(record: Pick<ClientOpsRecord, 'sales' | 'activity' | 'companyName' | 'representativeName' | 'businessAddress'>, today: string, any = false): LastMet[] {
  const all: LastMet[] = []
  const callOf = (name: string): boolean | null => (/^첫 통화$/.test(name) || plainCall(name, record) ? true : plainMeet(name, record) ? false : any ? isCallAppt(name) : null)
  for (const a of (record.activity ?? []).slice(0, 60)) {
    const m = a.kind === 'appt' ? /^약속 · (\d{1,2})\/(\d{1,2}) (.+) — 했어요$/.exec(a.text) : null
    const at = m ? dayOf(a.at) : ''
    const call = m && at ? callOf(m[3]) : null
    if (!m || call === null) continue
    const day = `${at.slice(0, 4)}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
    all.push({ on: day > at ? `${Number(at.slice(0, 4)) - 1}${day.slice(4)}` : day, call, at: a.at })
  }
  for (const m of (record.sales?.meetings ?? []).slice(0, 3)) {
    const on = dayOf(m.at)
    if (!DAY.test(on)) continue
    if (m.name) {
      // 결과 창에서 닫은 약속 — 이름으로 누구와의 만남인지 본다
      const call = callOf(m.name)
      if (call !== null) all.push({ on, call, at: m.at })
      continue
    }
    // 미팅 준비 화면에 적은 미팅 — 같은 만남을 결과 창에서 먼저 닫고 그날 · 다음 날 메모만 적은 것이면 새 만남이 아니다
    if (!all.some((x) => (x.call ? x.on === on : x.on <= on && gap(x.on, on) <= 1))) all.push({ on, call: false, at: m.at })
  }
  // 같은 날 통화하고 만났으면 만남이 먼저
  return all.filter((x) => DAY.test(x.on) && x.on <= today).sort((a, b) => b.on.localeCompare(a.on) || Number(a.call) - Number(b.call))
}
export const lastMet = (record: Parameters<typeof metList>[0], today: string): LastMet | null => metList(record, today)[0] ?? null

/** 지금 글을 드릴 만남 — 아직 안 드린 만남이 있으면 그 뒤의 통화보다 먼저(통화 한 번에 만남의 감사 인사 · 약속한 서류가 사라지지 않게) */
export function metToTell(record: ClientOpsRecord, today: string, any = false): LastMet | null {
  const near = metList(record, today, any).filter((x) => gap(x.on, today) <= MET_DAYS)
  const told = Object.entries(record.notices ?? {}).flatMap(([k, v]) => (k.startsWith('met:') ? [{ on: k.slice(4, 14), call: k.endsWith(CALL_KEY), sent: dayOf(v) }] : []))
  // 아침 통화에 드린 글은 오후에 뵌 것을 말하지 않았다 — 그날 만남 글을 드렸으면 같은 날 통화는 따로 내지 않는다
  const left = near.filter((x) => !told.some((t) => t.on === x.on && (!t.call || x.call)))
  const meet = left.find((x) => !x.call)
  // 그 만남보다 뒤의 만남 글을 이미 드렸으면 지난 것은 꺼내지 않는다
  const pick = meet ?? left[0]
  return pick && !told.some((t) => t.on > pick.on) ? pick : null
}

/** 그 만남에서 보내 주시기로 한 서류 요청 — 이 글이 처음 말하는 서류라, 이 글이 나가기 전에는 재촉하지 않는다. 전에 부탁한 서류의 날을 그 자리에서 말씀하신 것도 */
export const promisedAt = (record: ClientOpsRecord, on: string): DocRequest[] =>
  openRequests(record).filter((r) => !r.resentAt && ((PROMISED.test(r.title) && r.sentAt >= on) || (!!r.dueOn && !!r.dueSaidOn && r.dueSaidOn >= on)))

/** 장소에 덧붙인 메모('스타벅스(사모님 모르게)')는 빼고 — 층 · 호 · 지점은 둔다 */
const placeSay = (v: string): string => v.replace(/\s*[([]([^()[\]]*)[)\]]/g, (all, inside: string) => (/^[\s0-9A-Za-z가-힣-]{0,12}(?:층|호|동|관|점|역|출구|입구|본사|지점|로|길)\s*$/.test(inside) ? all : '')).trim()

/** 이 글에 같이 담는 것 */
export interface MetWith {
  /** 전에 부탁했는데 아직 안 온 서류(오늘 다시 부탁할 때가 된 요청) — 감사 인사와 재촉이 같은 날 두 통으로 나가지 않게 */
  older?: readonly string[]
  /** 이미 올리셨는데 우리가 아직 안 넣은 서류가 있다 — 또 보내 달라고 하지 않는다 */
  uploaded?: boolean
  /** '보내 주신 서류 잘 받았습니다 …' 글의 몸 — 받은 것 · 남은 것이 다 들어 있다 */
  got?: readonly string[]
  /** 약속 이름만으로는 누구와의 만남인지 모르지만 사람이 이 고객께 드리겠다고 했다(결과 창에서 켠 그때만) */
  any?: boolean
}

/** 만난 뒤 드릴 글 — 낼 것이 없으면 null */
export function metLetter(record: ClientOpsRecord, today: string, o: MetWith = {}): MetLetter | null {
  const met = metToTell(record, today, o.any)
  if (!met) return null
  const id = `met:${met.on}${met.call ? CALL_KEY : ''}`
  // 그날 만난 뒤에 서류 요청 글을 보냈으면(말하기 대본의 정리 문자 · 요청 문구) 또 내지 않는다 — 만나기 전 아침에 보낸 요청은 상관없다
  const sameDay = dayOf(met.at) === met.on
  if ((record.activity ?? []).slice(0, 60).some((a) => a.kind === 'notice' && /^서류 요청 보냄/.test(a.text) && dayOf(a.at) === met.on && !(sameDay && a.at < met.at))) return null

  const got = o.got ?? []
  const docs = (o.uploaded || got.length ? [] : promisedAt(record, met.on)).flatMap((r) => {
    const p = requestProgress(record, r, today)
    return p.pending.map((x) => ({ name: docSay(x.item.label), where: x.item.where, due: p.due }))
  })
  const waiting = got.length ? [] : (o.older ?? []).filter((n) => !docs.some((d) => d.name === n))
  const at = record.nextActionDueDate
  const name = apptName(record.nextAction ?? '')
  const ahead = DAY.test(at ?? '') && at >= today && !!(record.nextAction ?? '').trim()
  const visit = ahead && sureNext(name, record)
  const call = ahead && !visit && plainCall(name, record)
  const next = visit || call ? { ...splitNextTime(record.nextAction), date: at } : null
  // 통화는 새로 정한 것이 있을 때만 — 팩스 번호 하나 여쭤본 통화에 예전부터 적혀 있던 약속을 들어 글을 내지 않는다
  const setNow = !!next && (record.activity ?? []).slice(0, 60).some((a) => a.at >= met.at && /^다음 할 일 · /.test(a.text) && a.text.includes(next.date))
  if (met.call && !o.any && !docs.length && !waiting.length && !got.length && (!setNow || Object.entries(record.notices ?? {}).some(([k, v]) => k.startsWith('met:') && gap(dayOf(v), today) <= MET_DAYS))) return null

  const ago = gap(met.on, today)
  const when = ago === 0 ? '오늘' : ago === 1 ? '어제' : `${friendlyDate(met.on)}에`
  const lines = [met.call ? `${when} 통화로 말씀 나눠 주셔서 감사합니다.` : `${when} 시간 내어 말씀 나눠 주셔서 감사합니다.`]
  if (got.length) lines.push('', ...got)
  const rows = <T,>(list: readonly T[], say: (x: T, i: number) => string): string[] => [...list.slice(0, SHOWN).map(say), ...(list.length > SHOWN ? [`외 ${list.length - SHOWN}가지`] : [])]
  if (docs.length) lines.push('', '[보내 주시기로 하신 서류]', ...rows(docs, (d, i) => `${i + 1}. ${d.name}${d.due ? ` (${friendlyDate(d.due)}까지)` : ''}${d.where ? ` — ${d.where}` : ''}`))
  if (waiting.length) lines.push('', '[앞서 부탁드린 서류]', ...rows(waiting, (n, i) => `${i + 1}. ${n}`), '준비되는 것부터 보내 주시면 됩니다.')
  if (docs.length || waiting.length) lines.push(...uploadHintLines(record, today))
  const soon = !!next && gap(today, next.date) <= 1
  if (next) {
    const place = visit ? placeSay(typedPlaceOf(record)) : ''
    lines.push('', visit ? '[다음에 뵐 날]' : '[다음 통화]', `${friendlyDate(next.date)}${next.time ? ` ${next.time}` : ''}${visit ? ` · ${visitSay(next.base || name, record)}` : ''}`, ...(place ? [`장소: ${place}`] : []))
  }
  const count = docs.length + waiting.length
  const bits = [count ? `서류 ${count}가지` : got.length ? '받은 서류' : '', next ? `${visit ? '다음' : '다음 통화'} ${Number(next.date.slice(5, 7))}/${Number(next.date.slice(8, 10))}` : ''].filter(Boolean)
  return {
    id,
    title: `${ago === 0 ? '오늘' : ago === 1 ? '어제' : friendlyDate(met.on)} ${met.call ? '통화' : '만남'} · 감사 인사${bits.length ? ` · ${bits.join(' · ')}` : ''}`,
    lines,
    told: visit && soon && next ? [`meet:${next.date}`] : [],
  }
}
