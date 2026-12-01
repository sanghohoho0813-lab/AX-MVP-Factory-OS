/**
 * 중앙 성장관리 — 공식 확인 출처(G6 · L01~L20) + 미래AI랩 내부 경영관리 기준(M01 — 법령 아님).
 *
 * 여기 적힌 '확인' 은 2026-11-30 에 공식 페이지에서 그 법령 · 공고가 **있다는 것과 관련 내용**을 본 것이다.
 * 첨부 전문 · 모든 상품의 자격 조건을 검증했다는 뜻이 아니다(scope = 'existence'). 전문을 검증한 출처만 'full' 로 바꾼다.
 * 규칙(rules.ts)은 이 번호로 출처를 가리키고, 출처가 'full' 이 아니거나 다시 볼 날이 지나면 그 규칙은 저절로 발행되지 않는다(fail closed).
 */

export type SourceScope = 'existence' | 'partial' | 'full'
/** 출처 종류 — official(법령 · 고시 · 공고 · 기관 공식 자료) · internal(미래AI랩 내부 경영관리 기준 — 법령이 아니다) */
export type SourceKind = 'official' | 'internal'

export interface OfficialSource {
  id: string
  title: string
  url: string
  /** 무엇까지 확인했는가 — 'existence' 는 존재 · 관련 내용만 */
  scope: SourceScope
  /** 확인한 날(YYYY-MM-DD) */
  checkedAt: string
  /** 다시 볼 날 — 법령 월 1회 기본 · 공고는 매일 변경 확인 대상 */
  reviewDue: string
  /** 적용 범위와 한계(요지) */
  limits: string
  /** 없으면 official. internal 은 법정 의무 · 법령 · 공고 · 인증 · 금융 규칙의 근거가 될 수 없다(INTERNAL_SOURCE_CATEGORIES 만) */
  kind?: SourceKind
}

export const OFFICIAL_SOURCES: readonly OfficialSource[] = [
  { id: 'L01', title: '조세특례제한법 제6조제2항(창업벤처 세액감면)', url: 'https://www.law.go.kr/LSW/lsLinkProc.do?joLnkStr=%EC%A0%9C6%EC%A1%B0&lsNm=%EC%A1%B0%EC%84%B8%ED%8A%B9%EB%A1%80%EC%A0%9C%ED%95%9C%EB%B2%95&mode=11', scope: 'partial', checkedAt: '2026-12-01', reviewDue: '2026-12-31', limits: '시행 2026-09-18 법률 제21467호 원문 확인 — 제6조②: 창업 후 3년 이내 · 2027-12-31까지 벤처 확인 · 100분의 50 · 확인 취소 · 유효기간 만료(재확인 제외) 시 끝. 업종 제외 · 시행령 · 제1항 겹침은 세무사 확인.' },
  { id: 'L02', title: '국세기본법 제45조의2(경정 등의 청구)', url: 'https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=900034547', scope: 'partial', checkedAt: '2026-12-01', reviewDue: '2026-12-31', limits: '시행 2026-10-02 법률 제21987호 원문 확인 — ① 법정신고기한이 지난 후 5년 이내 · 처분을 안 날부터 3개월(5년 한정) ② 후발적 사유를 안 날부터 3개월. 세목 · 개별 예외는 세무사 확인.' },
  { id: 'L03', title: '이노비즈 운영규정', url: 'https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000280952&chrClsCd=010201', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '2026-06-22 시행 · 업력 3년 · 업종 요건. 제외 · 평가 세부 검증 필요.' },
  { id: 'L04', title: '메인비즈 운영규정', url: 'https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000280984', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '업력 3년 기본. 제외 및 업력 산정 예외 확인 필요.' },
  { id: 'L05', title: '연구소 · 전담부서 신규신고 요건', url: 'https://www.rnd.or.kr/user/newly/requirements.do', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '인적 · 물적 요건 및 대표 · 학력 예외. 연구조직 인정과 세액공제는 별도.' },
  { id: 'L06', title: '2026 중진공 정책자금 변경공고(기업마당)', url: 'https://bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=PBLN_000000000128114', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-07', limits: '공고 존재 및 자금 구분 확인. 첨부 세부 조건 미검증.' },
  { id: 'L07', title: '2026 소진공 정책자금 변경공고(기업마당)', url: 'https://www.bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=PBLN_000000000128098', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-07', limits: '변경공고 존재 확인. 자금별 세부 조건 미검증.' },
  { id: 'L08', title: '기업마당 공고 API', url: 'https://bizinfo.go.kr/apiList.do', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '공식 공고 API 제공 확인. 실제 키 · 응답 · 이용조건 · 쪽 나눔 한계는 운영 키로 검증 필요.' },
  { id: 'L09', title: '세무사법 제2조의2(소개 · 알선 대가 금지)', url: 'https://www.law.go.kr/lsInfoP.do?efYd=20260624&lsiSeq=280355', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '세무대리 소개 · 알선 대가 금지. 업무 · 수익모델 별도 검토.' },
  { id: 'L10', title: '금융소비자보호법 제12조(판매업자 등록)', url: 'https://law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1025059005', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '판매 · 대리 · 중개 · 자문업 등록. 정책자금별 적용 · 허용 업무 별도 검토.' },
  { id: 'L11', title: '소상공인기본법 제2조', url: 'https://law.go.kr/lsInfoP.do?ancYnChk=0&lsId=013671', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '소기업 및 근로자 요건. 특례와 시행일 별도.' },
  { id: 'L12', title: '소상공인기본법 시행령 제3조', url: 'https://law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lspttninfSeq=164825', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '업종별 10/5명 미만 및 상시근로자 산정. 매출액 표 · 예외 전체는 후속 검증.' },
  { id: 'L13', title: '중진공 융자제한기업', url: 'https://search.kosmes.or.kr/nsh/SH/SBI/SHSBI002M0.do', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-07', limits: '소상공인 제조업 · 혁신성장 · 초격차 · 신산업 등 예외 및 자금별 조건. 개별 공고별 세부 적용 필요.' },
  { id: 'L14', title: '중진공 정책자금 절차', url: 'https://hp.kosmes.or.kr/nsh/SH/SBI/SHSBI003M0.do', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '정책우선도 · 평가 · 융자 결정 · 사후관리. 자기 신고와 기관 결정 구분.' },
  { id: 'L15', title: '신보 공식 FAQ(전환보증)', url: 'https://www.kodit.or.kr/kodit/na/ntt/selectNttList.do?bbsId=77&mi=2611', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '기보 보증 해지 후 신보 전환보증 가능 안내. 상품별 제한 · 실제 조건 별도 확인.' },
  { id: 'L16', title: '중기부 2026-11-24 중진공 변경공고(제2026-639호)', url: 'https://www.mss.go.kr/site/smba/ex/bbs/View.do?bcIdx=1072735&cbIdx=310', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-07', limits: '변경 공고 존재 확인. 첨부 전체 조건 미검증.' },
  { id: 'L17', title: '중기부 공식 공고 목록(소상공인 정책자금 변경 제2026-616호)', url: 'https://www.mss.go.kr/site/smba/ex/bbs/List.do?cbIdx=310', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-07', limits: '변경 공고 확인. 개별 조건 미검증.' },
  { id: 'L18', title: '중기부 2026-10-01 중진공 변경공고(혁신성장 공동기준 7차)', url: 'https://mss.go.kr/site/smba/ex/bbs/View.do?bcIdx=1071549&cbIdx=310&parentSeq=1071549', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-07', limits: '혁신성장 공동기준 7차 개편 반영 확인. 분야 코드 · 최신 별표 확인 필요.' },
  { id: 'L19', title: '벤처기업확인요령(중기부 고시 제2025-28호 · 2025-04-01 시행)', url: 'https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000256932', scope: 'existence', checkedAt: '2026-12-01', reviewDue: '2026-12-31', limits: '머리(시행 2025-04-01 · 고시 제2025-28호 · 일부개정)만 확인 · 본문이 접혀 조문 미확인. 지금 재확인 기준(만료 2개월 전 ~ 만료 후 1개월)은 기존 기록 — 원문 대조 필요.' },
  { id: 'L20', title: '벤처기업확인요령 개정(중기부 고시 제2026-68호 · 2026-08-20 시행)', url: 'https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000284090', scope: 'existence', checkedAt: '2026-12-01', reviewDue: '2026-12-31', limits: '머리(시행 2026-08-20 · 일부개정) · 중기부 고시 공지(2026-08-20 · 붙임 hwpx · pdf) 확인. 본문 · 부칙 미확인 — 개정 제19조(재확인) 시행일(기존 기록 2027-02-21)은 원문 대조 필요.' },
  { id: 'M01', kind: 'internal', title: '미래AI랩 경영관리 기준 — 가결산 · 결산 준비 권장 일정', url: 'internal:mirae/management-calendar', scope: 'existence', checkedAt: '2026-12-01', reviewDue: '2026-12-31', limits: '법령 아님(내부 기준 · 법정 의무로 표시하지 않음). 12월 결산 법인 9월 중순 ~ 12월 중순 가결산 안내(10월 집중) — 일반 안내만 자동 추천 가능. 구체 절세 · 재무개선 전략은 담당자 승인.' },
]

export function sourceKind(s: OfficialSource): SourceKind {
  return s.kind ?? 'official'
}

/**
 * 내부 기준(internal) 출처를 근거로 쓸 수 있는 분류 — 미래AI랩이 권하는 경영 일정 · 관리 안내뿐.
 * 법령 · 고시 · 공고가 근거인 분류(정책금융 · 지원사업 · 인증 · 연구개발 · 지식재산 · 세무 · 보상 · 법인 · 노무 · 위험 · 지분)와 법정 의무 서비스는 막는다(DB 0039 트리거와 같은 목록).
 */
export const INTERNAL_SOURCE_CATEGORIES: readonly string[] = ['FIS', 'SALES', 'AX', 'SITE']

export function sourceById(id: string): OfficialSource | undefined {
  return OFFICIAL_SOURCES.find((s) => s.id === id)
}

/** 이 출처로 자동 발행을 받쳐 줄 수 있는가 — 전문 검증(full) · 다시 볼 날 안 지남 */
export function sourceSupportsLive(id: string, today: string): boolean {
  const s = sourceById(id)
  return !!s && s.scope === 'full' && s.reviewDue >= today
}
