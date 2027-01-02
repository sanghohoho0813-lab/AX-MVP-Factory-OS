/**
 * D-592 찾기에서 화면 · 기능 이름으로도 찾기.
 *
 * 찾기 안내 글은 '화면 이름을 한 칸에서 찾아요' 라고 하는데, 실제로는 업체와 전문 모듈만 찾았다 —
 * 전문 모듈이 닫힌 고객 계정은 '스레드' · '일정' · '프로필 소개' 를 쳐도 아무것도 안 나왔다.
 *
 *  - 재료는 사용법 안내와 같은 표(이 계정에 보이는 메뉴 + 화면 안 기능 안내). 그래서 닫힌 화면은 여기서도 안 나온다.
 *  - 이름이 맞으면 먼저, 설명 글에만 있으면 뒤에(설명만 맞은 것은 세 개까지).
 *  - 화면이면 그 화면으로, 화면 안 기능이면 그 기능이 있는 화면으로. 어느 화면에나 있는 위쪽 단추는 안내 글로.
 * 규칙 계산이다 — AI 가 아니다.
 */
import { menuGuide } from './menuGuide'
import { functionGuidesOf } from './functionGuide'

export interface ScreenSearchRow {
  key: string
  label: string
  path: string
  hint?: string
  /** 아직 없는 화면(준비 중) — 찾아 주지 않는다 */
  soon?: boolean
  /** 화면이 아니라 어느 화면에나 있는 단추 */
  noLink?: boolean
}

export interface ScreenSearchGroup {
  key: string
  title: string
  rows: ScreenSearchRow[]
}

export interface ScreenHit {
  key: string
  kind: 'screen' | 'function'
  label: string
  sublabel: string
  path: string
}

/** 띄어쓰기 · 가운뎃점 · 괄호를 빼고 견준다 — '프로필소개' 로 쳐도 '프로필 소개 글' 이 맞게 */
export function squashForSearch(s: string): string {
  return s.toLowerCase().replace(/[\s·.,/()[\]'"‘’“”›>~+-]+/g, '')
}

/**
 * D-799 부르는 다른 이름 — 메뉴 이름과 다르게 부르는 말로도 찾는다(말로 '상담신청함 열어 줘' · '도구함 열어 줘').
 * 열쇠는 메뉴 key — 그 메뉴가 이 계정에 보일 때만 쓰인다(닫힌 화면은 다른 이름으로도 안 나온다).
 */
export const SCREEN_ALIASES: Readonly<Record<string, readonly string[]>> = {
  today: ['홈', '첫 화면', '메인 화면', '대시보드'],
  inbox: ['상담신청함', '상담 신청', '문의함'],
  'client-ops': ['업체 목록', '고객 목록', '거래처', '고객사 목록'],
  calendar: ['캘린더', '스케줄'],
  sales: ['영업 보드', '파이프라인'],
  money: ['가계부', '수입 지출', '돈 관리'],
  tools: ['도구함', '전문 모듈', '모듈 목록'],
  settings: ['환경 설정'],
  help: ['사용법', '도움말', '사용 설명서', '매뉴얼'],
  decide: ['확인할 일', '결정할 것'],
  'mk-plan': ['콘텐츠 레이더', '레이더', '뜨는 주제', '이번 주 주제', '유튜브'],
  'mk-top': ['남의 인기 영상', '인기 영상'],
  'mk-make': ['내가 쓴 글', '쓴 글', '써 둔 글', '써 둔 대본', '지난번에 쓴 글', '만든 콘텐츠'],
  'mk-shorts': ['릴스', '틱톡', '쇼츠', '짧은 영상'],
  'mk-threads': ['쓰레드'],
  'mk-week': ['1주일치', '일주일치'],
  'mk-content': ['홍보 글', '블로그 글'],
}

/**
 * D-799 메뉴에는 없지만 이름으로 부르는 화면(메뉴 화면에 딸린 화면 · 탭) — 그 메뉴(parent)가 보이는 계정에만.
 * basicHidden = 구독 고객에게 닫힌 화면(D-617 영업 상품·제안 · 전략) · ownerOnly = 대표만(고객 화면 보기).
 * 설명 글은 고객 계정에도 보인다 — 모듈 · 판정 · 금액을 쓰지 않는다.
 */
export interface ExtraScreen {
  parent: string
  label: string
  aliases?: readonly string[]
  path: string
  what: string
  basicHidden?: boolean
  ownerOnly?: boolean
}
export const EXTRA_SCREENS: readonly ExtraScreen[] = [
  { parent: 'settings', label: '내 소개 한 장', aliases: ['내 소개', '내 소개서', '소개 한 장', '회사 소개서', '내 소개 그림'], path: '/me?intro=1', what: '처음 만나는 분께 보낼 소개 그림과 글을 만들어요.' },
  { parent: 'settings', label: '내 정보', aliases: ['내 회사 정보', '내 브랜드', '내 프로필'], path: '/me', what: '나 · 내 회사 · AI 에게 바라는 것을 적어 두는 곳이에요.' },
  { parent: 'settings', label: '백업 · 데이터', aliases: ['백업', '내보내기', '불러오기', '자료 내려받기'], path: '/settings?tab=data', what: '적어 둔 자료를 내려받고 불러와요.' },
  { parent: 'settings', label: '글자 크기 · 보기 설정', aliases: ['글자 크기', '글씨 크기', '글자 크기 설정', '보기 설정'], path: '/settings', what: '글자 크기와 화면 보기를 바꿔요.' },
  { parent: 'settings', label: '화면 테마', aliases: ['테마', '테마 설정', '화면 색', '색 바꾸기', '테마 바꾸기'], path: '/settings', what: '화면 색(테마)을 아홉 가지 가운데 골라요.' },
  { parent: 'settings', label: '알림 설정', aliases: ['먼저 알려 주기', '알림 켜기', '푸시 설정', '푸시 알림 설정'], path: '/settings?focus=notify', what: '아침 한 장 · 약속 전 알림을 이 기기로 받을지 정해요.' },
  { parent: 'settings', label: '시스템 설정', aliases: ['시스템', '연결 상태', '시스템 점검'], path: '/settings?tab=system', what: '저장 · 연결 상태를 확인해요.', basicHidden: true },
  { parent: 'settings', label: '작업공간 · 초대', aliases: ['작업공간 설정', '구성원 초대', '초대'], path: '/settings?tab=workspace', what: '작업공간 이름과 같이 쓰는 사람을 관리해요.', basicHidden: true },
  { parent: 'assistant', label: '기억 창고', aliases: ['AI 비서 기억', '기억한 것'], path: '/assistant?mem=', what: 'AI 비서가 기억해 둔 것을 보고 고쳐요.', basicHidden: true },
  { parent: 'grants', label: '지원사업 신청 준비', aliases: ['신청 준비'], path: '/grants?view=applying', what: '신청하려는 공고의 준비 서류를 챙겨요.', basicHidden: true },
  { parent: 'tool-tax', label: '절세 설계', path: '/tools/tax?m=plan', what: '원하는 결과에서 거꾸로 절세 방법을 짜요.', basicHidden: true },
  { parent: 'tool-policy-funding', label: '정책자금 올해 공고', aliases: ['중진공 공고', '중진공 올해 공고', '올해 중진공 공고', '중진공 2027년 공고', '정책자금 공고', '중진공 기준표', '중진공 자금 기준표'], path: '/tools/policy-funding/notice', what: '올해 중진공 · 소상공인 자금에 신청할 내 업체와 자금별 한도 · 금리를 봐요.', basicHidden: true },
  { parent: 'tool-policy-funding', label: '소상공인 자금 공고', aliases: ['소상공인 공고', '소진공 공고', '소상공인 정책자금 공고', '소진공 올해 공고', '소상공인 자금 기준표'], path: '/tools/policy-funding/notice?of=semas', what: '올해 소상공인 정책자금에 신청할 내 업체와 접수하는 날을 봐요.', basicHidden: true },
  { parent: 'money', label: '통장 내역으로 확인', aliases: ['통장 내역', '은행 거래내역', '입출금 내역', '거래 내역', '통장 맞춰 보기'], path: '/money?bank=1', what: '은행 거래내역을 넣으면 어느 업체에서 들어온 돈인지 짚어 줘요.' },
  { parent: 'money', label: '무슨 일로 벌었나', aliases: ['일마다 매출', '업무별 매출', '상품별 매출', '이어서 하신 일'], path: '/money?look=1', what: '받은 돈을 일마다 나눠 보고, 한 가지를 마친 고객이 이어서 무엇을 하셨는지 봐요.' },
  { parent: 'money', label: '영수증으로 적기', aliases: ['영수증 사진', '영수증 등록', '영수증 스캔', '영수증 찍기'], path: '/money?receipt=1', what: '영수증을 찍으면 금액 · 날짜 · 가게를 읽어 비용으로 적어요.' },
  { parent: 'help', label: '새로 생긴 기능', aliases: ['새로 생긴 것', '새 기능', '새로운 기능', '업데이트'], path: '/guide', what: '최근에 새로 생긴 기능을 한 줄씩 봐요.' },
  { parent: 'calendar', label: '업무 일기', aliases: ['일지', '전체 기록', '기록 보기'], path: '/journal', what: '그날그날 적은 기록을 한곳에서 봐요.' },
  { parent: 'sales', label: '영업 돌아보기', aliases: ['돌아보기', '계약 돌아보기', '이탈 까닭', '안 된 까닭'], path: '/sales/board?look=1', what: '새로 온 분이 어디까지 갔는지 · 어디서 왔고 왜 멈췄는지 한 장으로 봐요.' },
  { parent: 'sales', label: '명함으로 등록', aliases: ['명함 등록', '명함 사진', '명함 스캔', '명함 찍기'], path: '/sales/board?card=1', what: '받은 명함을 찍으면 이름 · 전화 · 회사를 읽어 잠재고객으로 등록해요.' },
  { parent: 'client-ops', label: '물으시면 하던 답', aliases: ['하던 답', '내 답', '적어 둔 답', '답 모음', '자주 받는 물음', '자주 받는 질문', '자주 묻는 질문 답'], path: '/?answers=1', what: '고객이 늘 물으시는 것에 내가 하던 답을 모아 두고 꺼내 써요.' },
  { parent: 'sales', label: '미팅 준비', path: '/sales/meeting', what: '미팅 전에 챙길 것을 한 화면에서 준비해요.' },
  { parent: 'sales', label: '상품 · 제안', aliases: ['상품 제안', '제안서 만들기'], path: '/sales/proposal', what: '고객에게 제안할 상품을 고르고 제안서를 만들어요.', basicHidden: true },
  { parent: 'sales', label: '영업 전략', path: '/sales/strategy', what: '영업 방향을 정리해요.', basicHidden: true },
  { parent: 'client-ops', label: '고객 화면 보기', aliases: ['고객 화면으로 보기'], path: '/customer-view', what: '고객이 보는 화면을 그대로 봐요.', basicHidden: true, ownerOnly: true },
]

const NAME_HIT = 20
const WHAT_ONLY_MAX = 3

/** 찾는 말 → 화면 · 기능(점수 높은 순). 두 글자부터 찾는다(한 글자는 너무 많이 걸린다) */
export function searchScreens(query: string, groups: ReadonlyArray<ScreenSearchGroup>, opts: { pilot?: boolean; basic?: boolean } = {}, limit = 6): ScreenHit[] {
  const q = squashForSearch(query)
  if ([...q].length < 2) return []
  const found: Array<ScreenHit & { score: number; order: number }> = []
  const seen = new Set<string>()
  let order = 0
  const push = (hit: ScreenHit, score: number) => {
    const id = `${hit.path}|${squashForSearch(hit.label)}`
    if (score <= 0 || seen.has(id)) return
    seen.add(id)
    found.push({ ...hit, score, order: order++ })
  }
  const nameScore = (label: string) => {
    const t = squashForSearch(label)
    if (!t.includes(q)) return 0
    return t === q ? 40 : t.startsWith(q) ? 30 : NAME_HIT
  }
  /** D-799 다른 이름 — 똑같이 부른 말만(짧은 말이 여러 화면에 걸리지 않게 부분 일치는 안 본다) */
  const aliasScore = (names: readonly string[] | undefined) => ((names ?? []).some((a) => squashForSearch(a) === q) ? 35 : 0)

  for (const g of groups) {
    for (const r of g.rows) {
      if (r.soon) continue
      const guide = menuGuide(r.key, { label: r.label, hint: r.hint, basic: opts.basic })
      if (r.noLink) {
        // 어느 화면에나 있는 위쪽 단추 — 갈 화면이 따로 없어 안내 글을 연다
        const s = nameScore(r.label) || (squashForSearch(guide.what).includes(q) ? 4 : 0)
        push({ key: r.key, kind: 'function', label: r.label, sublabel: `어느 화면에나 있는 단추 — ${guide.what}`, path: `/guide?m=${encodeURIComponent(r.key)}` }, s)
        continue
      }
      if (!r.path) continue
      // 메뉴 힌트는 대표 화면 기준으로 적혀 있다(닫힌 도구 이름이 섞여 있다) — 고객 계정은 이름과 안내 글로만 찾는다
      const hintHit = !opts.basic && r.hint && squashForSearch(r.hint).includes(q) ? 12 : 0
      const s = Math.max(nameScore(r.label), aliasScore(SCREEN_ALIASES[r.key])) + hintHit || (squashForSearch(guide.what).includes(q) ? 6 : 0)
      push({ key: r.key, kind: 'screen', label: r.label, sublabel: guide.what, path: r.path }, s ? s + 10 : 0)
      for (const { key, guide: fn } of functionGuidesOf(r.key, opts)) {
        const what = menuGuide(key, { basic: opts.basic }).what
        const fs = nameScore(fn.label) || (squashForSearch(what).includes(q) ? 5 : 0)
        push({ key, kind: 'function', label: fn.label, sublabel: `'${r.label}' 화면 안 — ${what}`, path: r.path }, fs)
      }
      // D-799 이 메뉴에 딸린 화면(메뉴에는 없지만 이름으로 부르는 곳) — 이름 · 다른 이름이 맞을 때만
      for (const x of EXTRA_SCREENS) {
        if (x.parent !== r.key || (opts.basic && x.basicHidden) || (opts.pilot && x.ownerOnly)) continue
        const xs = Math.max(nameScore(x.label), aliasScore(x.aliases))
        push({ key: `extra:${x.path}`, kind: 'screen', label: x.label, sublabel: x.what, path: x.path }, xs ? xs + 10 : 0)
      }
    }
  }

  found.sort((a, b) => b.score - a.score || a.order - b.order)
  const out: ScreenHit[] = []
  let whatOnly = 0
  for (const { score, order: _order, ...hit } of found) {
    if (out.length >= limit) break
    if (score < NAME_HIT) {
      if (whatOnly >= WHAT_ONLY_MAX) continue
      whatOnly++
    }
    out.push(hit)
  }
  return out
}
