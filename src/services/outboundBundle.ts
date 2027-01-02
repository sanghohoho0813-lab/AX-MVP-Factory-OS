/**
 * D-1070 한 고객에게 같은 날 보낼 안내가 둘이 넘으면 한 통으로 — 내일 약속 확인 · 아직 안 온 서류 · 받을 돈이 겹친 날에는
 * 카톡이 세 통 따로 나갔다(목록에서도 종류마다 떨어져 있어 같은 분에게 가는 줄 모른다).
 *
 * 묶는 것은 사람이 누를 때만(돈 이야기는 따로 하고 싶은 날도 있다 — 칸마다 뺄 수 있다). [보냈어요] 는 묶은 안내 모두에 적힌다(noticeSend markEachSent).
 * 글은 저마다의 안내가 만든 조각(piece) 그대로 — 여기서 새 사실을 짓지 않는다. 첫 인사 · 다시 연락 · 감사 인사 같은 글은 묶지 않는다(piece 가 없다).
 */
import type { NoticePiece, OutboundNotice } from './outbound'

/** 묶은 글 안의 차례 — 약속 먼저 · 돈은 맨 뒤 */
const HEAD_ORDER = ['일정', '입금 확인', '신청하는 날', '서류', '여쭤본 것', '마무리한 일', '미리 챙기실 것', '협약 마감', '회사 부담금', '사업기간 끝', '결과보고 · 정산', '이자 낮추기', '원금 갚기 시작', '입금']
const orderOf = (p: NoticePiece): number => {
  const i = HEAD_ORDER.indexOf(p.head)
  return i < 0 ? HEAD_ORDER.length : i
}

type Bundlable = OutboundNotice & { piece: NoticePiece }

/** 업체마다 묶을 수 있는 안내(둘 넘을 때만) — 목록 차례 그대로 */
export function bundleGroups(items: readonly OutboundNotice[]): ReadonlyMap<string, readonly OutboundNotice[]> {
  const map = new Map<string, OutboundNotice[]>()
  for (const n of items) if (n.piece) map.set(n.clientId, [...(map.get(n.clientId) ?? []), n])
  for (const [id, list] of map) if (list.length < 2) map.delete(id)
  return map
}

/** 칩 차례 = 글 차례 */
export const inLetterOrder = (list: readonly OutboundNotice[]): OutboundNotice[] => [...list].sort((a, b) => (a.piece ? orderOf(a.piece) : 99) - (b.piece ? orderOf(b.piece) : 99))

/** 고르는 칩 · 줄 제목에 쓰는 짧은 이름 — '일정' · '서류' · '입금' */
export const pieceName = (n: OutboundNotice): string => n.piece?.head ?? ''

/** 묶은 한 통 — 받는 분 · 첫 줄(인사)은 첫 안내의 것 그대로. 하나만 남으면 그 안내 그대로 */
export function bundleNotice(list: readonly OutboundNotice[]): OutboundNotice | null {
  const parts = list.filter((n): n is Bundlable => !!n.piece)
  if (!parts.length) return null
  if (parts.length === 1) return parts[0]
  const sorted = [...parts].sort((a, b) => orderOf(a.piece) - orderOf(b.piece))
  // 같은 머리말이 둘이면(서류 요청이 둘 · 받은 것과 남은 것) 한 칸에
  const heads: { head: string; blocks: string[] }[] = []
  for (const n of sorted) {
    const at = heads.find((h) => h.head === n.piece.head)
    const block = n.piece.lines.join('\n')
    if (!at) heads.push({ head: n.piece.head, blocks: [block] })
    else {
      // 올리기 주소 · '사진이나 PDF로 …' 처럼 앞에서 이미 한 말은 두 번 쓰지 않는다(서류 이름 줄은 그대로)
      const said = new Set(at.blocks.join('\n').split('\n'))
      const rest = n.piece.lines.join('\n').split('\n').filter((l) => !l.trim() || /^\d+\. /.test(l) || !said.has(l))
      const more = rest.join('\n').replace(/\n{3,}/g, '\n\n').trim()
      if (more) at.blocks.push(more)
    }
  }
  const first = parts[0]
  return {
    ...first,
    key: `${first.clientId}|bundle`,
    kindWord: '한 통으로',
    title: sorted.map((n) => n.piece.head).filter((h, i, all) => all.indexOf(h) === i).join(' · '),
    text: [first.text.split('\n')[0], `말씀드릴 것이 ${heads.length > 1 ? `${heads.length}가지 ` : ''}있어 한 번에 보내드립니다.`, ...heads.flatMap((h) => ['', `[${h.head}]`, h.blocks.join('\n\n')]), '', '감사합니다.'].join('\n'),
  }
}
