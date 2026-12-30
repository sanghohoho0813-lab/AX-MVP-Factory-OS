/**
 * L-9 · D-609 상담 신청 공개 화면 주소(/ask/<12자리>) 알아보기 — App.tsx 맨 처음 조각이 쓴다.
 * 아무것도 가져오지 않는 작은 파일이어야 한다(Supabase 같은 큰 조각이 로그인 화면 첫 조각에 섞이지 않게 — D-590).
 *
 * D-1062 문장 끝에 붙여 보낸 주소는 뒤에 '.' · ')' · 빈칸 · 한글('…로 신청하세요')이 딸려 오기도 한다 — 자릿수가 맞고 뒤에 다른 글자가 붙었으면 그 앞까지로 읽는다.
 */
const read = (pathname: string, re: RegExp): string => {
  let p = pathname
  try {
    p = decodeURIComponent(pathname)
  } catch {
    // 깨진 글자가 섞여 있으면 그대로 읽는다
  }
  return re.exec(p)?.[1].toLowerCase() ?? ''
}

export function slugFromPath(pathname: string): string {
  return read(pathname, /^\/ask\/([0-9A-Za-z]{12})\/?(?:$|[^0-9A-Za-z/])/)
}

/** L-41 · D-652 서류 올리기 공개 화면 주소(/up/<20자리>) 알아보기 — 같은 까닭으로 이 작은 파일에 */
export function uploadSlugFromPath(pathname: string): string {
  return read(pathname, /^\/up\/([0-9A-Za-z]{20})\/?(?:$|[^0-9A-Za-z/])/)
}

/** 고객이 여는 주소인데 자릿수가 안 맞는 것(잘린 주소) — OS 로그인 화면 대신 '주소가 잘린 것 같아요' 를 보인다 */
export const isBrokenPublicPath = (pathname: string): boolean => /^\/(?:ask|up)(?:\/|$)/.test(pathname) && !slugFromPath(pathname) && !uploadSlugFromPath(pathname)
