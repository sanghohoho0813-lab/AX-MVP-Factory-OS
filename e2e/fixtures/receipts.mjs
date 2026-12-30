/** 영수증 그림 — 진짜 글꼴 · 책상 위에 기울여 찍은 것처럼(qa:receipt · 가게 이름 · 번호는 지어낸 것) */
const row = (a, b, css = '') => `<div style="display:flex;justify-content:space-between;${css}"><span>${a}</span><span>${b}</span></div>`
const line = '<div style="border-top:2px dashed #333;margin:14px 0"></div>'
const big = 'font-size:34px;font-weight:800'
export const RECEIPTS = {
  // 편의점 — 합계 · 과세 · 부가세 · 신용카드 금액이 모두 있다
  mart: `<div style="text-align:center;${big}">한마음마트 역삼점</div><div>서울 강남구 논현로 123 · 대표 김하늘</div><div>사업자번호 120-81-47521 TEL 02-555-1234</div><div>[판매] 2026-12-14 12:31 POS:02-1187</div>${line}${row('삼다수 500ml', '2 &nbsp; 1,900')}${row('참치김밥', '1 &nbsp; 3,300')}${row('A4 복사용지', '1 &nbsp; 7,800')}${line}${row('과세물품가액', '11,818')}${row('부 가 세', '1,182')}${row('합 계', '13,000', big)}${line}${row('신용카드', '13,000')}<div>카드번호 5409-26**-****-1234</div><div>승인번호 30018827</div>`,
  // 식당 카드 전표
  slip: `<div style="text-align:center;${big}">신용카드 매출전표</div><div>가맹점명 : 정담한우 선릉점</div><div>대표자 : 박정담 &nbsp; 전화 02-501-7788</div><div>사업자번호 : 214-88-01234</div>${line}<div>카드종류 : 삼성카드</div><div>카드번호 : 9410-12**-****-5521</div><div>거래일시 : 2026/12/18 19:42:10</div><div>할부 : 일시불</div>${line}${row('공급가액', '78,182원')}${row('부가세', '7,818원')}${row('봉사료', '0원')}${row('합계', '86,000원', big)}${line}<div>승인번호 : 44120987</div><div>고객용</div>`,
  // 택시
  taxi: `<div style="text-align:center;${big}">영 수 증</div><div>차량번호 : 서울 32바 1234</div><div>한빛운수(주) 02-444-5678</div><div>사업자번호 : 206-81-11223</div>${line}<div>거래일시 : 2026.12.11 22:05</div><div>승하차시간 : 21:38 ~ 22:05</div><div>주행거리 : 12.4 km</div>${line}${row('승차요금', '15,800원')}${row('할증요금', '3,000원')}${row('합계요금', '18,800원', big)}<div>결제 : 신용카드</div>`,
  // 주유 — 단가 · 수량이 있다
  fuel: `<div style="text-align:center;${big}">대로주유소</div><div>경기 성남시 분당구 판교로 77</div><div>129-86-55667 &nbsp; 031-700-1122</div>${line}<div>2026년 12월 05일 08:12</div>${row('휘발유', '')}${row('단가', '1,652')}${row('수량', '30.27 L')}${row('금액', '50,000')}${line}${row('결제금액', '50,000 원', big)}<div>신용승인 88123001</div><div>누적포인트 3,250</div>`,
  // 주차 — 가게 이름은 맨 위 한 줄뿐
  park: `<div style="text-align:center;${big}">테헤란타워 주차장</div>${line}<div>차량번호 12가 3456</div><div>입차 2026-12-21 13:50</div><div>출차 2026-12-21 16:20</div><div>주차시간 2시간 30분</div>${line}${row('주차요금', '15,000')}${row('할인', '-9,000')}${row('결제금액', '6,000', big)}<div>카드결제 6,000원</div>`,
  // 할인 — 합계보다 낸 돈이 적다
  sale: `<div style="text-align:center;${big}">모모커피 강남대로점</div><div>2026-12-09 (수) 10:22</div>${line}${row('아메리카노(ICE) x3', '13,500')}${row('바닐라라떼', '5,500')}${line}${row('합계금액', '19,000')}${row('할인금액', '1,900')}${row('받을금액', '17,100', big)}${row('받은금액', '20,000')}${row('거스름돈', '2,900')}<div>현금영수증 010****5678</div>`,
  // 승인을 취소한 전표
  cancel: `<div style="text-align:center;${big}">카드매출 취소전표</div><div>가맹점명 : 정담한우 선릉점</div><div>거래일시 : 2026/12/19 12:10:01</div><div>원거래일 : 2026/12/18</div>${line}${row('취소금액', '-86,000원')}${row('합계', '-86,000원', big)}`,
  // 온라인 주문 화면을 캡처한 것
  web: `<div style="font-size:26px;color:#555">주문상세</div><div style="${big}">2026. 12. 3 주문</div><div>주문번호 31000123456789</div>${line}<div style="font-weight:700">오피스마켓</div><div>무선 프레젠터 리모컨 1개</div>${line}${row('총 상품가격', '35,900 원')}${row('할인금액', '- 3,000 원')}${row('배송비', '0 원')}${row('총 결제금액', '32,900 원', big + ';color:#c00')}<div>신한카드 / 일시불</div>`,
  // 카드 결제 문자를 캡처한 것
  sms: `<div style="background:#eee;border-radius:26px;padding:26px 30px;font-size:28px;line-height:1.6"><div>[Web발신]</div><div>신한카드(1234)승인 홍*동</div><div>24,500원(일시불)</div><div>12/16 13:07</div><div>서초국수집</div><div>누적1,203,400원</div></div>`,
  // 아래가 잘린 사진 — 합계가 없다
  cut: `<div style="text-align:center;${big}">바른식당</div><div>서울 마포구 양화로 45 &nbsp; 02-333-9090</div><div>2026-12-20 18:55</div>${line}${row('김치찌개', '2 &nbsp; 18,000')}${row('계란말이', '1 &nbsp; 9,000')}`,
  // 달러 영수증
  usd: `<div style="${big}">Receipt</div><div>Invoice number A1B2-0003</div><div>Date paid December 12, 2026</div>${line}<div>Example AI, Inc.</div>${row('Pro plan', '$20.00')}${row('Total', '$20.00')}${row('Amount paid', '$20.00', big)}`,
}
/** 책상 위에 놓고 비스듬히 찍은 사진(캡처 화면은 반듯하게) */
export async function drawReceipt(page, key, { flat = key === 'web' || key === 'sms' } = {}) {
  await page.evaluate(([html, flat]) => {
    const paper = `<div style="width:620px;padding:44px 40px;background:${flat ? '#fff' : '#fcfcfa'};color:#1b1b1b;font-family:'Noto Sans KR Variable',sans-serif;font-size:23px;line-height:1.55;${flat ? '' : 'transform:perspective(1700px) rotateX(7deg) rotateY(-5deg) rotate(-2.4deg);box-shadow:0 20px 50px #0008;filter:brightness(.88) contrast(.9) blur(.4px)'}">${html}</div>`
    document.body.innerHTML = `<div style="position:fixed;inset:0;background:${flat ? '#fff' : 'linear-gradient(140deg,#7b6350,#54402f)'};display:flex;align-items:center;justify-content:center">${paper}</div>`
  }, [RECEIPTS[key], flat])
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  return { name: `영수증-${key}.jpg`, mimeType: 'image/jpeg', buffer: await page.screenshot({ type: 'jpeg', quality: 80 }) }
}
