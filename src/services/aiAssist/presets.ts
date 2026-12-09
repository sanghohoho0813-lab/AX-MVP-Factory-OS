/**
 * AI 도우미 — 화면마다 미리 만든 질문 단추의 이름표(D-239).
 * 지시문은 서버(api/_ai/assists.js)에만 있다. 여기는 id · page · label · kind 가 서버와 같아야 한다(단위 시험이 맞춘다).
 */
import { brandShortName, isMarketingCustomer, mkText } from '../marketing/persona'
import { josa } from '../../lib/josa'

export type AssistPage = 'today' | 'sales' | 'clients' | 'inbox' | 'agents' | 'money' | 'calendar' | 'grants' | 'client' | 'module' | 'radar' | 'content' | 'threads' | 'shorts' | 'site' | 'venture' | 'patent' | 'cert' | 'side'

export interface AssistPreset {
  id: string
  page: AssistPage
  label: string
  kind: 'list' | 'write'
  /** 단추 아래 한 줄 — 누르면 무엇을 받는지 */
  hint: string
}

export const ASSIST_PRESETS: readonly AssistPreset[] = [
  { id: 'today.top3', page: 'today', label: '오늘 제일 중요한 것 3개만', kind: 'list', hint: '놓치면 안 되는 것부터 이유와 함께' },
  { id: 'today.deadline', page: 'today', label: '놓치면 끝나는 것만', kind: 'list', hint: '기한 있는 일만 급한 순서로' },
  { id: 'today.order', page: 'today', label: '오늘 순서 짜기 (오전 · 오후)', kind: 'list', hint: '시간대별로 묶어서' },
  { id: 'today.calls', page: 'today', label: '오늘 연락할 곳 + 첫마디', kind: 'list', hint: '전화 첫마디까지' },
  { id: 'sales.brief', page: 'sales', label: '건마다 특징 한 번에 정리', kind: 'list', hint: '단계 · 핵심 · 다음 한 걸음' },
  { id: 'sales.push', page: 'sales', label: '이번 주 밀어붙일 건 3개', kind: 'list', hint: '계약에 가장 가까운 건' },
  { id: 'sales.stuck', page: 'sales', label: '멈춘 건 · 살릴 방법', kind: 'list', hint: '왜 멈췄는지 · 보낼 첫 줄' },
  { id: 'sales.money', page: 'sales', label: '계약 가능 금액 정리', kind: 'list', hint: '단계별 예상 수수료' },
  { id: 'clients.quiet', page: 'clients', label: '여러 달 연락 안 된 곳 + 그때 메모', kind: 'list', hint: '마지막 메모 · 다시 연락할 이유' },
  { id: 'clients.convert', page: 'clients', label: '계약 가능성 높은 순', kind: 'list', hint: '잠재고객을 근거와 함께' },
  { id: 'clients.reco', page: 'clients', label: '추천 많은 업체부터 이번 주 제안', kind: 'list', hint: '업체마다 제안할 모듈 · 한 문장' },
  { id: 'clients.care', page: 'clients', label: '손 안 댄 계약 고객 · 안부 문구', kind: 'list', hint: '보낼 안부 카톡까지' },
  { id: 'inbox.rank', page: 'inbox', label: '전환 가능성 높은 순 정리', kind: 'list', hint: '문의 내용 · 기다린 날 근거' },
  { id: 'inbox.first', page: 'inbox', label: '먼저 연락할 곳 + 첫마디', kind: 'list', hint: '오늘 먼저 전화할 3곳' },
  { id: 'inbox.waiting', page: 'inbox', label: '오래 기다린 신청', kind: 'list', hint: '사흘 넘은 것부터' },
  { id: 'agents.soon', page: 'agents', label: '곧 줘야 할 정산', kind: 'list', hint: '지금 줄 돈 · 곧 생길 돈' },
  { id: 'agents.year', page: 'agents', label: '올해 총 지급 예상', kind: 'list', hint: '준 돈 + 줄 돈 + 예정' },
  { id: 'agents.by', page: 'agents', label: '영업자별 정리', kind: 'list', hint: '줄 돈 · 준 돈 · 맡은 업체' },
  { id: 'money.top', page: 'money', label: '가장 큰 비용 TOP5', kind: 'list', hint: '정기 결제는 1년치도' },
  { id: 'money.year', page: 'money', label: '1년 예상 지출', kind: 'list', hint: '분류별 · 계산식까지' },
  { id: 'money.cut', page: 'money', label: '줄일 수 있는 비용', kind: 'list', hint: '겹치는 구독 · 연 결제' },
  { id: 'money.in', page: 'money', label: '이번 달 · 다음 달 들어올 돈', kind: 'list', hint: '밀린 돈부터' },
  { id: 'calendar.week', page: 'calendar', label: '이번 주 일정 한눈에', kind: 'list', hint: '날짜별로 묶어서' },
  { id: 'calendar.busy', page: 'calendar', label: '빡빡한 날 · 겹치는 날', kind: 'list', hint: '옮길 만한 것 제안' },
  { id: 'calendar.month', page: 'calendar', label: '이번 달 꼭 지킬 마감', kind: 'list', hint: '되돌릴 수 없는 것만' },
  { id: 'grants.best', page: 'grants', label: '우리 고객에게 맞는 공고 TOP5', kind: 'list', hint: '맞는 업체 · 마감' },
  { id: 'grants.client', page: 'grants', label: '업체별 도전할 공고', kind: 'list', hint: '업체마다 1~2개' },
  { id: 'grants.soon', page: 'grants', label: '마감 임박 · 도전 체크한 것', kind: 'list', hint: '남은 준비 한 가지' },
  { id: 'client.brief', page: 'client', label: '이 업체 한 장 요약', kind: 'list', hint: '처음 보는 사람도 알게' },
  { id: 'client.next', page: 'client', label: '다음에 할 일 3가지', kind: 'list', hint: '기한 · 서류 · 제안' },
  { id: 'client.meeting', page: 'client', label: '미팅 전 물어볼 질문 10개', kind: 'list', hint: '모자란 자료부터' },
  { id: 'client.pitch', page: 'client', label: '제안할 모듈과 말할 순서', kind: 'list', hint: '첫 문장 · 받을 서류' },
  { id: 'module.all', page: 'module', label: '고객 전체에서 받을 수 있는 것 정리', kind: 'list', hint: '업체별 · 금액 · 할 일' },
  { id: 'module.first', page: 'module', label: '먼저 연락할 업체 3곳', kind: 'list', hint: '가장 빨리 돈이 되는 곳' },
  { id: 'module.missing', page: 'module', label: '서류만 받으면 되는 업체', kind: 'list', hint: '받을 서류 이름까지' },
  { id: 'radar.top5', page: 'radar', label: '미래AI랩 맞춤 이번 주 기획', kind: 'write', hint: '잘 될 것만 · 주제 · 구성 · 첫 15초 대본' },
  { id: 'radar.view', page: 'radar', label: '지금 순위로 "이렇게 말해요" 새로 쓰기', kind: 'write', hint: '순위가 바뀌면 관점도 새로' },
  { id: 'bench.why', page: 'radar', label: '잘 나가는 채널 · 영상 왜 잘 됐나', kind: 'list', hint: '제목 틀 · 길이 · 주제 · 때' },
  { id: 'bench.copy', page: 'radar', label: '미래AI랩이 따라 할 틀', kind: 'write', hint: '잘 된 영상의 틀 · 우리 주제로 바꾼 예시' },
  { id: 'rising.ref', page: 'radar', label: '인기 급상승 — 미래AI랩이 참고할 것', kind: 'list', hint: '우리 고객과 이어지는 것만' },
  { id: 'rising.shorts', page: 'radar', label: '급상승 키워드로 쇼츠 아이디어', kind: 'write', hint: '제목 · 3컷 · 첫 3초' },
  { id: 'mine.detail', page: 'radar', label: '내 콘텐츠 — 만든 것 자세히 정리', kind: 'list', hint: '다룬 것 · 단계 · 메모 · 숫자' },
  { id: 'mine.next', page: 'radar', label: '잘 된 것 기준 다음에 찍을 것', kind: 'write', hint: '공통점에서 다음 3개' },
  // D-241 기획 답의 [대본 끝까지] 로만 부른다(띠 · 판 단추 목록에는 넣지 않는다)
  { id: 'radar.script', page: 'radar', label: '대본 끝까지 쓰기', kind: 'write', hint: '구간별 대사 · 화면 글 · 제목 · 썸네일 · 설명란' },
  { id: 'content.blog', page: 'content', label: '블로그 글 한 번에 (규칙집 반영)', kind: 'write', hint: '제목 각도 · 구성 · 본문 전체' },
  { id: 'content.place', page: 'content', label: '플레이스 소개글 한 번에', kind: 'write', hint: '한 줄 소개 · 소개글 · 소식 아이디어' },
  { id: 'content.titles', page: 'content', label: '제목 후보 5개 (각도 다르게)', kind: 'list', hint: '검색 의도가 다르게' },
  { id: 'content.keywords', page: 'content', label: '키워드 · 해시태그 정리', kind: 'list', hint: '키워드 10 · 해시태그 15' },
  // D-300 홈페이지 만들기 — 답마다 [이 블록에 넣기]
  { id: 'site.copy', page: 'site', label: '홈페이지 문구 다시 쓰기', kind: 'write', hint: '첫 화면 · 회사 소개 · 하는 일 · 연락 권유' },
  { id: 'site.faq', page: 'site', label: '자주 묻는 질문 5개', kind: 'write', hint: '손님이 연락 전에 궁금한 것 · 답' },
  { id: 'site.seo', page: 'site', label: '검색 제목 · 설명 3가지', kind: 'list', hint: '검색 결과에 보일 글 · 각도 다르게' },
  // D-246 벤처 사업계획서 — 기업인증 › 벤처 › 사업계획서 쓰기의 [AI 초안] 이 차례로 부른다(띠 · 판 단추에는 없음)
  { id: 'venture.p1', page: 'venture', label: '벤처 사업계획서 — 개발 배경 · 경쟁력', kind: 'write', hint: '[1] 1 · 2' },
  { id: 'venture.p2', page: 'venture', label: '벤처 사업계획서 — 기술개발 경과 · 3년 계획', kind: 'write', hint: '[1] 3-1 · 3-2' },
  { id: 'venture.g1', page: 'venture', label: '벤처 사업계획서 — 목표시장 · 경쟁사', kind: 'write', hint: '[2] 1 · 2' },
  { id: 'venture.g2', page: 'venture', label: '벤처 사업계획서 — 시장진입 경과 · 3년 계획', kind: 'write', hint: '[2] 3' },
  { id: 'venture.x', page: 'venture', label: '벤처 사업계획서 — 기업가정신 · 자금운용', kind: 'write', hint: '[1] 4 · [2] 5' },
  { id: 'venture.sum', page: 'venture', label: '벤처 사업계획서 — 요약 · 핵심 요약', kind: 'write', hint: '기술명 · 요약 · 핵심 요약 7칸' },
  { id: 'venture.market', page: 'venture', label: '벤처 사업계획서 — 시장조사(TAM · SAM · SOM)', kind: 'list', hint: '요약 전에 반드시 — 전체 · 유효 · 3년 확보 시장' },
  { id: 'venture.talk', page: 'venture', label: '벤처 사업계획서 — 기획 대화', kind: 'list', hint: '회사 이해 · 흔한 줄거리 의견 · 질문 하나(누를 답)' },
  { id: 'venture.plan', page: 'venture', label: '벤처 사업계획서 — 기획 방향 내줘', kind: 'write', hint: '재료로 사업계획서 기획 방향 5개 · 순위 · 이유' },
  { id: 'venture.planRank', page: 'venture', label: '벤처 사업계획서 — 이 중 제일 좋은 방향', kind: 'list', hint: '방향을 자체점검 기준으로 견줘 점수 · 순위' },
  { id: 'venture.planMore', page: 'venture', label: '벤처 사업계획서 — 자체점검으로 방향 더 짜내기', kind: 'write', hint: '방향의 약점을 공격하고 새 방향 2개' },
  { id: 'venture.judge', page: 'venture', label: '벤처 사업계획서 — 자체점검', kind: 'write', hint: '요약 뒤 · 본문 뒤 — 점수 · P0 · 직접 고침' },
  // D-252 AI 가 다 쓰는 명세서 — 명세서 작업판의 칸 단추가 부른다(띠 · 판 단추에는 없음 · 서버가 내부 기준 문서 기준 문서를 붙임)
  { id: 'spec.talk', page: 'patent', label: '명세서 — 기획 대화', kind: 'list', hint: '회사 이해 · 흔한 방향 의견 · 질문 하나(누를 답)' },
  { id: 'spec.idea', page: 'patent', label: '명세서 — 아이디어 내줘', kind: 'write', hint: '회사 기록 · 재료로 아이디어 5개 · 순위 · 이유' },
  { id: 'spec.ideaRank', page: 'patent', label: '명세서 — 이 중 제일 좋은 게 뭐야', kind: 'list', hint: '후보를 자체점검 기준으로 견줘 점수 · 순위' },
  { id: 'spec.ideaMore', page: 'patent', label: '명세서 — 자체점검으로 더 짜내기', kind: 'write', hint: '후보의 약점을 공격하고 새 아이디어 2개' },
  { id: 'spec.research', page: 'patent', label: '명세서 — 선행기술 조사해줘', kind: 'list', hint: '검색어 · 비슷한 기술 · 차별화' },
  { id: 'spec.parts', page: 'patent', label: '명세서 — 권리축 · 구성 · 단계 써줘', kind: 'write', hint: '권리축 7줄 · 구성요소 · 단계 · 종속항' },
  { id: 'spec.fix', page: 'patent', label: '명세서 — 점검대로 고쳐줘', kind: 'write', hint: '걸린 칸만 다시' },
  { id: 'spec.judge', page: 'patent', label: '명세서 — 자체점검', kind: 'write', hint: '구성 뒤 · 청구항 뒤 — 점수 · P0 · 직접 고침' },
  // D-247 특허 명세서 — 특허·MVP › 명세서 쓰기의 [AI 초안] 이 차례로 부른다(띠 · 판 단추에는 없음)
  { id: 'spec.a', page: 'patent', label: '명세서 — 기술분야 · 배경 · 과제 · 효과', kind: 'write', hint: '앞부분 네 칸' },
  { id: 'spec.b', page: 'patent', label: '명세서 — 과제의 해결 수단 · 요약', kind: 'write', hint: '해결 수단 · 요약 400자' },
  { id: 'spec.c', page: 'patent', label: '명세서 — 구체적인 내용 ① 구성', kind: 'write', hint: '도 1 · 구성요소마다' },
  { id: 'spec.d', page: 'patent', label: '명세서 — 구체적인 내용 ② 흐름 · 도면', kind: 'write', hint: '도 2 이후 · 단계 · 변형예' },
  { id: 'spec.e', page: 'patent', label: '명세서 — 청구항', kind: 'write', hint: '시스템 · 종속 · 방법' },
  // D-288 직접 질문 — AI 도우미 판의 '직접 물어보기'(단추에 묶지 않고 이 화면 자료로 그 질문에만 답 · 띠 · 판 단추 목록에는 없음)
  { id: 'today.ask', page: 'today', label: '오늘 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  { id: 'sales.ask', page: 'sales', label: '영업 관리 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  { id: 'clients.ask', page: 'clients', label: '고객 관리 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  { id: 'inbox.ask', page: 'inbox', label: '상담신청 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  { id: 'agents.ask', page: 'agents', label: '영업자 정산 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  { id: 'money.ask', page: 'money', label: '매출 · 비용 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  { id: 'calendar.ask', page: 'calendar', label: '일정 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  { id: 'grants.ask', page: 'grants', label: '지원사업 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  { id: 'client.ask', page: 'client', label: '업체 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  { id: 'module.ask', page: 'module', label: '모듈 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  { id: 'radar.ask', page: 'radar', label: '마케팅 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  { id: 'content.ask', page: 'content', label: '홍보 글 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  // D-299 스레드 · 릴스/틱톡 화면에도 AI 도우미 판 — 직접 묻기(그 플랫폼 공식으로 답)
  { id: 'threads.ask', page: 'threads', label: '스레드 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  { id: 'shorts.ask', page: 'shorts', label: '릴스 · 틱톡 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  { id: 'site.ask', page: 'site', label: '홈페이지 — 직접 물어본 것에 답', kind: 'list', hint: '이 화면 자료로 — 단추에 없는 질문' },
  // D-250 대화창 — 질문창에 직접 쓴 말에 답(띠 · 판 단추에는 없음)
  // D-251 마케팅 첫 화면 키워드 묶음 — 묶음 화면이 세 갈래를 동시에 부른다(띠에는 없음)
  { id: 'radar.pack.video', page: 'radar', label: '키워드 묶음 — 유튜브 대본 · 제목', kind: 'write', hint: '이번 주 키워드 하나로 · 규칙집대로' },
  { id: 'radar.pack.short', page: 'radar', label: '키워드 묶음 — 릴스 · 카드뉴스 · 올릴 때 글', kind: 'write', hint: '이번 주 키워드 하나로 · 규칙집대로' },
  { id: 'radar.pack.blog', page: 'radar', label: '키워드 묶음 — 블로그 글', kind: 'write', hint: '이번 주 키워드 하나로 · 규칙집대로' },
  // D-351 이번 주 찍을 것 카드의 [AI로 내 채널에 맞게 추천](띠에는 없음)
  { id: 'radar.kit', page: 'radar', label: '이번 주 이렇게 찍으세요 — 내 채널에 맞게', kind: 'write', hint: '후보 하나를 채널 설계 기준의 본업으로 잇기' },
  { id: 'radar.transcript', page: 'radar', label: '영상 대본 받아 적기', kind: 'write', hint: '벤치마킹 영상 창에서만 — Gemini 가 영상을 보고 10분씩' },
  { id: 'radar.adapt', page: 'radar', label: '이 영상 → 우리 회사 버전 만들기', kind: 'write', hint: '벤치마킹 영상 창에서만 — 틀만 가져오고 제목 · 대사는 새로' },
  // D-273 스레드 화면의 [AI로 글 3개 쓰기] · 릴스 · 틱톡 화면의 [AI로 대본 2개 쓰기] 가 부른다(띠 · 판 단추에는 없음)
  { id: 'threads.write', page: 'threads', label: '스레드 글 3개 쓰기', kind: 'write', hint: '고른 목표 · 틀 · 소재로 — 500자 안 · 본문에서 팔지 않기' },
  { id: 'shorts.write', page: 'shorts', label: '릴스 · 틱톡 대본 2개 쓰기', kind: 'write', hint: '고른 플랫폼 · 목적 · 형식 · 소재로 — 첫마디 10자 · 영상 · 캡션에서 팔지 않기' },
  // D-546 스레드 · 릴스 화면 '첫마디 10개' 판의 [AI로 10개 새로 쓰기](띠 · 판 단추에는 없음)
  { id: 'threads.hooks', page: 'threads', label: '첫마디 10개 쓰기 (주제 · 누구에게 · 방향)', kind: 'write', hint: '26가지 방법 가운데 서로 다른 10개 — 숫자는 대괄호로 비움' },
  { id: 'shorts.hooks', page: 'shorts', label: '첫마디 10개 쓰기 (주제 · 누구에게 · 방향)', kind: 'write', hint: '26가지 방법 가운데 서로 다른 10개 — 10자 안팎 · 숫자는 대괄호로 비움' },
  { id: 'pv.chat', page: 'patent', label: '특허 · 벤처 — 물어본 것에 답', kind: 'list', hint: '이 회사 명세서 · 사업계획서 기록으로' },
  { id: 'cert.chat', page: 'cert', label: '기업인증 — 물어본 것에 답', kind: 'list', hint: '이 회사 인증 판정 · 빠진 서류로' },
  { id: 'side.chat', page: 'side', label: 'AI 대화 — 무엇이든 물어보기', kind: 'list', hint: 'OS 안 오른쪽 판에서 — 어느 화면에서나' },
  // D-497 오늘 맨 위 대화창(띠 · 판 단추에는 없음)
  { id: 'home.chat', page: 'today', label: '오늘 대화창 — 무엇이든 물어보기', kind: 'list', hint: '업체 이름과 함께 물으면 그 업체 판정 · 서류까지' },
  // D-252 기업인증 타자 없이 — 준비 화면의 [AI로 나눠 넣기] · [AI로 말할 답 쓰기] 가 부른다(띠 · 판 단추에는 없음)
  { id: 'cert.reply', page: 'cert', label: '기업인증 — 대표님 답장 질문마다 나누기', kind: 'list', hint: '카톡 답장 통째로 → 질문마다' },
  { id: 'cert.say', page: 'cert', label: '기업인증 — 실사 예상 질문 말할 답 쓰기', kind: 'write', hint: '확인된 사실 · 대표 답만으로' },
  // D-654 미팅 메모 탭의 [녹음해서 적기] 가 부른다(대표만 · 띠 · 판 단추에는 없음)
  { id: 'meeting.transcribe', page: 'client', label: '미팅 녹음 받아 적기', kind: 'list', hint: '미팅 메모 탭에서만 — 녹음을 2분씩 들려주고 받아 적기' },
  { id: 'meeting.summary', page: 'client', label: '미팅 녹음 정리', kind: 'list', hint: '받아 적은 글 → 사정 · 숫자 · 약속 · 할 일 메모' },
  // D-711 AI 비서(/assistant) 한 대화창이 부른다(띠 · 판 단추에는 없음) — 무게는 적은 말로(자동 모델)
  { id: 'assistant.chat', page: 'today', label: 'AI 비서 — 대화', kind: 'list', hint: 'AI 비서 화면에서만 — 기억 · 앞선 대화 · 업체 자료로 이어서 답' },
  // D-717 AI 비서 [파일 넣기] 에 녹음 파일을 넣으면 부른다(대표만 · 띠 · 판 단추에는 없음)
  { id: 'assistant.transcribe', page: 'today', label: 'AI 비서 — 녹음 파일 받아 적기', kind: 'list', hint: 'AI 비서 [파일 넣기] 에서만 — 녹음 파일을 80초씩 들려주고 받아 적기' },
]

const MARKETING_PAGES: readonly AssistPage[] = ['radar', 'content', 'threads', 'shorts']

/**
 * SAAS-2 고객 계정의 마케팅 단추 이름 — 서버 customerLabel 과 같은 말(카드뉴스 없이). 대표 계정은 그대로.
 * D-638 대표(2026-11-19) "다른 팀장 · 고객이 쓸 때는 미래AI랩 얘기가 없어야 — 그 사람 이름(회사명)으로 'OO가 따라 할 틀'".
 *   설정 › 내 브랜드의 회사 이름 → 이름 → 비었으면 '내 채널 맞춤' · '내가 따라 할'.
 */
export function customerPreset(p: AssistPreset): AssistPreset {
  if (!isMarketingCustomer() || !MARKETING_PAGES.includes(p.page)) return p
  const who = brandShortName()
  const fix = (s: string) => mkText(customerLabelText(s, who))
  return { ...p, label: fix(p.label), hint: fix(p.hint) }
}

/** 단추 이름 속 대표 회사 이름 → 이 사람 이름(서버 api/_ai/customerMarketing.js customerLabel 과 같은 규칙) */
export function customerLabelText(s: string, who: string): string {
  const name = who.trim()
  return s
    .replace(/카드뉴스 · /g, '')
    .replace(/미래AI랩 맞춤/g, name ? `${name} 맞춤` : '내 채널 맞춤')
    .replace(/미래AI랩이 (따라 할|참고할)/g, (_m, verb: string) => `${name ? josa(name, '이/가') : '내가'} ${verb}`)
}

export function presetOf(id: string): AssistPreset | undefined {
  const p = ASSIST_PRESETS.find((x) => x.id === id)
  return p ? customerPreset(p) : undefined
}

/** D-288 이 화면의 '직접 물어본 것에 답' 단추(없는 화면이면 undefined) */
export function askPresetOf(page: AssistPage): AssistPreset | undefined {
  return presetOf(`${page}.ask`)
}

export function presetsFor(ids: readonly string[]): AssistPreset[] {
  return ids.map((id) => presetOf(id)).filter((p): p is AssistPreset => !!p)
}

/**
 * D-823 외부 구독 고객 계정에는 내지 않는 단추 — 모듈 판정 · 모듈 추천이 있어야 뜻이 있는 것.
 * 그 계정에는 전문 모듈이 닫혀 있어(D-562) 단추 이름('제안할 모듈과 말할 순서')부터 없는 것을 약속한다.
 */
export const BASIC_HIDDEN_PRESETS: ReadonlySet<string> = new Set(['client.pitch', 'clients.reco'])

/** 화면에 늘어놓을 단추 — 구독 고객(basic)에게는 위 단추를 뺀다. 이름을 찾는 일(지난 기록)은 `presetsFor` 그대로 */
export function presetsShown(ids: readonly string[], basic: boolean): AssistPreset[] {
  return presetsFor(basic ? ids.filter((id) => !BASIC_HIDDEN_PRESETS.has(id)) : ids)
}
