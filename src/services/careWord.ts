/**
 * 일정표의 날 → '챙겨 드릴 일' 로 읽히는 글 — 제안서(D-1113)와 재계약 제안서(D-1105)가 같이 쓴다.
 * 세금 신고는 세무사님이, 정책자금 · 지원사업 신청은 대표님이 하신다 —
 * 날짜만 옮겨 적으면 우리가 신고 · 신청해 드린다는 약속이 된다. 이름만 있는 글('창업감면')에는 무엇을 하는지를 붙인다.
 * 가벼운 파일 — 아무것도 들여오지 않는다.
 */
const DOES = /(?:확인|준비|검토|진단|점검|정하기)$/

export function careWord(title: string): string {
  const t = title.trim()
  // 이미 '무엇을 한다' 로 끝나는 글 — '마감 확인 · 서류 준비'. 신고 · 신청을 끼고 있어도 하는 일은 확인 · 준비다
  if (DOES.test(t)) return t
  // '결산 전 점검 — 부채 · 이익 · 연구개발비' · '정기주주총회 — 배당 · 임원 보수' — 하는 일은 앞에, 풀이는 뒤에 그대로
  const cut = t.indexOf(' — ')
  if (cut > 0) {
    const head = t.slice(0, cut)
    if (DOES.test(head)) return t
    if (/총회$/.test(head)) return `${head} 준비${t.slice(cut)}`
  }
  if (/상담$/.test(t)) return `${t} — 필요할 때 같이 봐 드리기`
  if (/공고/.test(t)) return `${t} — 나오면 확인`
  if (/신고|납부|예납/.test(t)) return `${t} 전에 빠진 것 확인`
  if (/첫 신청\(/.test(t)) return `${t} — 미리 준비`
  if (/(?:신청|접수|제출|보고|정산|등기|협약|넣기|청구)(?:\s*(?:마감|기한))?$/.test(t)) return `${t} 전에 미리 준비`
  if (/신청|접수|제출|보고/.test(t)) return `${t} — 미리 준비`
  if (/총회/.test(t)) return `${t} 준비`
  if (/만료$/.test(t)) return `${t} — 새로 받을 때 확인`
  if (/발표$/.test(t)) return `${t} 확인`
  if (/(?:시작|끝|마감|기한)$/.test(t)) return `${t} 챙기기`
  return `${t} — 같이 확인`
}
