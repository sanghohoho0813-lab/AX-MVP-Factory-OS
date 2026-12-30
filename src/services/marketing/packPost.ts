/** D-1047 긴 글 · 영상의 글 id 자리 — 묶음은 저장 전에도 상담 신청 주소가 들어가야 해서 주제로 셈한다 */
export const packPostId = (kind: 'blog' | 'youtube', topic: string): string => `${kind}:${topic.replace(/\s+/g, '')}`
