/**
 * 법정 공휴일 표(D-139 · D-149) — 쉬는 날(`daysOff.ts`)과 날짜 말 읽기(`homeAsk/homeTalk.ts` D-844 '설날에 · 추석에')가 같이 쓴다.
 * 표만 있는 파일이다(저장 · 불러오기 코드 없음) — 날짜 말 읽기가 저장 쪽 코드를 끌고 가지 않게 따로 뒀다.
 */
import type { DayOffKind } from './daysOff'

/**
 * 법정 공휴일(대체공휴일 포함) — '올해 공휴일 넣기' 로만 들어간다.
 * 대체공휴일 규칙: 설 · 추석 연휴는 일요일과 겹칠 때, 국경일(3·1절 · 광복절 · 개천절 · 한글날) · 어린이날 · 부처님오신날 · 성탄절은
 * 토 · 일요일과 겹칠 때 다음 평일. 신정 · 현충일은 대체 없음. 선거일 · 임시공휴일은 발표 때 직접 넣는다.
 * D-1048 노동절(5/1) · 제헌절(7/17)은 2026년부터 공휴일(대체공휴일도 국경일처럼) — 관공서의 공휴일에 관한 규정 2026.4 개정 ·
 * 우주항공청 「2027년 월력요항」(2026.6.29): 5월 1~3일 · 7월 17~19일 연휴 · 2027년 관공서 공휴일 24일(일요일 52일 밖) = 이 표의 24줄.
 */
export const KR_PUBLIC_HOLIDAYS: Record<number, { date: string; name: string; kind: DayOffKind }[]> = {
  2026: [
    { date: '2026-01-01', name: '신정', kind: 'holiday' },
    { date: '2026-02-16', name: '설날 연휴', kind: 'festive' },
    { date: '2026-02-17', name: '설날', kind: 'festive' },
    { date: '2026-02-18', name: '설날 연휴', kind: 'festive' },
    { date: '2026-03-01', name: '삼일절', kind: 'holiday' },
    { date: '2026-03-02', name: '대체공휴일(삼일절)', kind: 'substitute' },
    { date: '2026-05-01', name: '노동절', kind: 'holiday' },
    { date: '2026-05-05', name: '어린이날', kind: 'holiday' },
    { date: '2026-05-24', name: '부처님오신날', kind: 'holiday' },
    { date: '2026-05-25', name: '대체공휴일(부처님오신날)', kind: 'substitute' },
    { date: '2026-06-03', name: '지방선거일', kind: 'holiday' },
    { date: '2026-06-06', name: '현충일', kind: 'holiday' },
    { date: '2026-07-17', name: '제헌절', kind: 'holiday' },
    { date: '2026-08-15', name: '광복절', kind: 'holiday' },
    { date: '2026-08-17', name: '대체공휴일(광복절)', kind: 'substitute' },
    { date: '2026-09-24', name: '추석 연휴', kind: 'festive' },
    { date: '2026-09-25', name: '추석', kind: 'festive' },
    { date: '2026-09-26', name: '추석 연휴', kind: 'festive' },
    { date: '2026-10-03', name: '개천절', kind: 'holiday' },
    { date: '2026-10-05', name: '대체공휴일(개천절)', kind: 'substitute' },
    { date: '2026-10-09', name: '한글날', kind: 'holiday' },
    { date: '2026-12-25', name: '성탄절', kind: 'holiday' },
  ],
  2027: [
    { date: '2027-01-01', name: '신정', kind: 'holiday' },
    // D-149: 2027 설날은 2월 7일(일) — 한국 시간 그믐 · 초하루 기준(중국 달력은 2월 6일이라 하루 앞당겨 적었었다). 일요일과 겹쳐 대체공휴일 2월 9일(화)
    { date: '2027-02-06', name: '설날 연휴', kind: 'festive' },
    { date: '2027-02-07', name: '설날', kind: 'festive' },
    { date: '2027-02-08', name: '설날 연휴', kind: 'festive' },
    { date: '2027-02-09', name: '대체공휴일(설날)', kind: 'substitute' },
    { date: '2027-03-01', name: '삼일절', kind: 'holiday' },
    { date: '2027-05-01', name: '노동절', kind: 'holiday' },
    { date: '2027-05-03', name: '대체공휴일(노동절)', kind: 'substitute' },
    { date: '2027-05-05', name: '어린이날', kind: 'holiday' },
    { date: '2027-05-13', name: '부처님오신날', kind: 'holiday' },
    { date: '2027-06-06', name: '현충일', kind: 'holiday' },
    { date: '2027-07-17', name: '제헌절', kind: 'holiday' },
    { date: '2027-07-19', name: '대체공휴일(제헌절)', kind: 'substitute' },
    { date: '2027-08-15', name: '광복절', kind: 'holiday' },
    { date: '2027-08-16', name: '대체공휴일(광복절)', kind: 'substitute' },
    { date: '2027-09-14', name: '추석 연휴', kind: 'festive' },
    { date: '2027-09-15', name: '추석', kind: 'festive' },
    { date: '2027-09-16', name: '추석 연휴', kind: 'festive' },
    { date: '2027-10-03', name: '개천절', kind: 'holiday' },
    { date: '2027-10-04', name: '대체공휴일(개천절)', kind: 'substitute' },
    { date: '2027-10-09', name: '한글날', kind: 'holiday' },
    { date: '2027-10-11', name: '대체공휴일(한글날)', kind: 'substitute' },
    { date: '2027-12-25', name: '성탄절', kind: 'holiday' },
    { date: '2027-12-27', name: '대체공휴일(성탄절)', kind: 'substitute' },
  ],
}
