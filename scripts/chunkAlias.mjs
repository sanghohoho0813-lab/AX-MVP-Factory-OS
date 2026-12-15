/**
 * D-957 배포본 조각 이름 감추기 — 빌드가 만드는 JS 조각 파일 이름에 모듈 이름(taxCalc · grantMatch · SalesKitPage …)이 그대로 드러나
 * 어떤 계산 · 판정이 어디 있는지 남이 지도처럼 읽을 수 있었다. 조각 이름을 '소금 친 짧은 해시'로 바꾼다(같은 이름은 늘 같은 별명 — 캐시는 그대로).
 * 시험(e2e) · 받는 양 재기(qa:weight)는 이 함수로 같은 별명을 구해 조각을 찾는다. 소금은 저장소 안에만 있다(배포본에는 별명만).
 */
import { createHash } from 'node:crypto'

const SALT = 'mxl-os/chunk-alias/2026-12-15/v1'

/** 모듈(조각) 이름 → 배포본 파일 이름 앞부분(소문자 · 숫자 8자) */
export function chunkAlias(name) {
  return createHash('sha256').update(`${SALT}:${String(name ?? '')}`).digest('base64url').replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toLowerCase()
}

/** 배포본 파일 이름이 그 모듈 조각인가('CretopPage' → /assets/<별명>-<해시>.js) */
export function chunkPattern(name) {
  return new RegExp(`/assets/${chunkAlias(name)}-[^/]*\\.js$`)
}
