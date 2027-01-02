/**
 * D-1123 대표님 말씀을 적어 두는 칸 이름 — 여쭙는 쪽(askFacts)과 읽는 쪽(policyEvidence)이 같이 쓴다. 아무것도 들여오지 않는다.
 */
export const ARREARS_LABEL = '밀린 세금 · 보험료'
export const LOAN_LABEL = '쓰고 있는 정책자금 · 대출'

/* ── 밀린 세금 · 보험료 이야기 읽기 ── 마디마다 '무엇이 · 밀렸나 냈나' 로. 마디 전체가 아는 꼴일 때만 뜻을 붙인다(하나라도 모르면 모른다). */
const TAX_WORD = '국세|지방세|부가가치세|부가세|소득세|종합소득세|종소세|법인세|원천세|재산세|세금|세무서'
const INS_WORD = '사대보험료|사대보험|4대보험료|4대보험|국민연금|건강보험료|건강보험|고용보험료|고용보험|산재보험료|산재보험|건보료|건보|연금|보험료|보험|공단'
const NAME = `(?:${TAX_WORD}|${INS_WORD})`
const JOIN = '(?:은|는|이|가|을|를|도|만|랑|이랑|와|과|및|이든|든|둘다|모두|전부|다)?'
const LEAD = '(?:네|예|넵|넹|아니요|아뇨|아니오|음|저희는|저희|저흰|우리는|우리|현재는|현재|지금은|지금|아직은|아직까지는|아직까지|아직|따로|딱히|다행히|솔직히|그런거|그런것|그런건|자동이체라서?|자동이체로|해당)*'
const OWED = '(?:밀린|연체된|체납된|미납된|미납|연체|체납|안낸|못낸)'
const THING = '(?:적|거|것|건|게|금액|세금|돈|내역|부분|사실|이력|기록|사항)?'
const END = '(?:상태)?(?:습니당|어용|아용|슴|다|습니다만|습니다|어요|아요|음|네요|구요|고요|고|는데요|는데|은데|지만요|지만|죠|니다|입니다|이에요|예요|이고요|이고|인데요|인데|이지만|이구요|임|이요|요)?'
const AMOUNT = '(?:조금|좀|약간|많이|약|한|정도|쯤|치|분|씩|[0-9][0-9,.]*(?:천만|백만|억|만|천|백)?원?|[0-9]+(?:개월|달|건|분기)|한달|두달|세달|석달|네달|넉달|몇달|반년|한두달|(?:천만|백만|만)원|에|이)*'
const PAID = '(?:냈|납부했|완납했|완납|완납이|정상|정상납부|납부완료|완납증명서?(?:도)?(?:다)?(?:나오|나와|나옵))'
const WELL = '(?:제때|제때제때|꼬박꼬박|잘|정상적으로|정상|다|모두|전부|빠짐없이|성실히|성실하게|밀리지않고|안밀리고|연체없이|체납없이|밀린거없이|밀린것없이)'
const re = (s: string) => new RegExp(`^${LEAD}((?:${NAME}${JOIN})*)${s}$`)
const CLEAR = re(`(?:(?:(?:${OWED}(?:${NAME}${JOIN})*${THING}|사항|${THING})${JOIN})?(?:아무것도|전혀|하나도|한번도|한건도|조금도|따로|둘다|모두|다)*(?:없)|(?:한번도|전혀|하나도)*(?:안밀렸|안밀려있|안밀림|밀리지않았|밀리지않|밀린적없|연체안했)|(?:모두|전부|다|이미)*${PAID}|(?:매달|매월)*${WELL}+(?:매달|매월)*(?:납부|내고있|냈|납부하고있|납부중|내는중))${END}`)
const OWES = re(`${AMOUNT}(?:(?:다|아직|아직다)?(?:밀렸|밀려있|밀려|밀림|못냈|못내고있|못내|못냄|안냈|안냄)|${OWED}${NAME}?${THING}${JOIN}${AMOUNT}(?:있|남았|남아있)|(?:연체|체납|미납)(?:가|이|금이|금)?${AMOUNT}(?:중|있|됐|되어있|돼있|했|남았)|(?:연체|체납|미납)(?:가|이|금이|금)?|(?:분납|분할납부|분할)(?:하는)?(?:중|하고있)|나눠서?(?:내고있|내는중|납부중|납부하고있)|${AMOUNT}(?:남았|남아있|있))${AMOUNT}${END}`)
/** '보험료 빼고 다 냈어요' — 앞뒤가 거꾸로인 것 */
/** '종소세 500 정도' — 밀린 것이 있냐는 물음에 이름과 금액만 적었다 */
const BARE = new RegExp(`^${LEAD}(?:${NAME}${JOIN})+(?=[^0-9]*[0-9])${AMOUNT}${END}$`)
const EXCEPT = re('(?:빼고|빼고는|빼면|말고|말고는|제외하고|제외하면|제외)')

export interface ArrearsClause {
  tax: boolean
  ins: boolean
  /** owe 밀림 · clear 밀린 것 없음 · except '빼고' · '' 모름 */
  state: 'owe' | 'clear' | 'except' | ''
  text: string
}
/** 인사 · 부르는 말뿐인 조각 */
const POLITE = /^(?:감사합니다|고맙습니다|수고하세요|대표님|선생님|[ㅎㅋㅠㅜ^~]*)$/
const ONLY_NAME = new RegExp(`^${LEAD}(?:${NAME}${JOIN})+$`)
export function arrearsClauses(text: string): ArrearsClause[] {
  const s = text
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/[4사]\s*대\s*보험/g, '4대보험')
    .replace(/([가-힣])고\s+있/g, '$1고있')
    .replace(new RegExp(`(${NAME})\\s*(?:하고|이랑|랑|와|과|및|[·,/])\\s*(?=${NAME})`, 'g'), '$1랑 ')
    .replace(/(않|밀리|없)(고|이)\s+(?=(?:다|잘|제때|꼬박|모두|전부|정상)\s)/g, '$1$2')
  const parts = s
    .replace(/([가-힣])(고요?|구요?|는데요?|은데요?|인데요?|지만요?|으며|이며)\s+/g, '$1$2,')
    .replace(/(습니다|[어아]요|예요|이에요)\s+/g, '$1,')
    .replace(new RegExp(`(없음|있음|완납|정상|미납|체납|연체)\\s+(?=${NAME})`, 'g'), '$1,')
    .split(/[,./·;:!?~()\n]+/)
    .map((c) => c.trim())
    .filter((c) => c.replace(/\s/g, '') && !POLITE.test(c) && !new RegExp(`^${LEAD}$`).test(c.replace(/\s/g, '')))
  // '국세, 지방세, 4대보험 전부 없음' — 이름만 적은 조각은 다음 조각의 것이다
  const joined: string[] = []
  let held = ''
  for (const c of parts) {
    if (ONLY_NAME.test(c.replace(/\s+/g, ''))) held += `${c} `
    else {
      joined.push(held + c)
      held = ''
    }
  }
  if (held) joined.push(held.trim())
  return joined.map((c) => {
    const k = c.replace(/\s+/g, '').replace(/[ㅎㅋㅠㅜ^]+/g, '')
    const ins = new RegExp(INS_WORD).test(k)
    // '밀린 적 있어요' 는 예전 이야기 · '4대보험 있어요 · 보험 3건 · 보험료 한 달 200만원' 은 밀렸다는 말이 아니다(내는 보험료 이야기)
    const old = new RegExp(`${OWED}적(?:이|은|도)?(?:한번|몇번)?있`).test(k)
    const mere = ins && !/밀|못|안냈|안냄|연체|체납|미납|분납|분할|나눠/.test(k) && (/원|건|[0-9]명|(?:^|[^0-9가-힣])[0-9]{2,}만/.test(k) || !/조금|좀|약간|많이|[0-9]+(?:개월|달)|[한두세네석넉몇]달|반년/.test(k))
    const state = CLEAR.test(k) ? 'clear' : EXCEPT.test(k) ? 'except' : (OWES.test(k) || BARE.test(k)) && !old && !mere ? 'owe' : ''
    return { tax: new RegExp(TAX_WORD).test(k), ins, state, text: c }
  })
}
/** 밀렸다고 한 뒤에 '지금은 다 냈어요 · 완납했습니다' — 무엇을 냈는지 따로 말하지 않았으면 그 밀린 것이 끝난 것이다 */
const settledAfter = (list: readonly ArrearsClause[], i: number): boolean =>
  list.slice(i + 1).some((c) => c.state === 'clear' && !/나머지|그\s*외|다른/.test(c.text) && ((!c.tax && !c.ins) || (c.tax && list[i].tax) || (c.ins && list[i].ins)))
/** 물음에 그대로 '아니요 · 0원 · 무 · X · 해당 없음' */
const PLAIN_NO = /^(?:네|예|음)?[\s,.]*(?:아니요|아뇨|아니오|아니에요|아닙니다|무|[xX×]|0\s*원?|해당\s*(?:사항)?\s*(?:없음|없습니다|없어요|무))[\s.!~]*$/
/** 통째로 아는 말인가 — 밀림 / 없음 / 모름('' — 마디 하나라도 모르거나, 한쪽만 말했다) */
export function arrearsSaid(text: string): { state: 'owe' | 'clear' | ''; /** 세금 · 보험료 가운데 말하지 않은 쪽 */ half: '' | '세금' | '보험료' } {
  if (PLAIN_NO.test(text.trim())) return { state: 'clear', half: '' }
  const list = arrearsClauses(text)
  if (!list.length || list.some((c) => !c.state || c.state === 'except')) return { state: '', half: '' }
  if (list.some((c, i) => c.state === 'owe' && settledAfter(list, i))) return { state: '', half: '' }
  if (list.some((c) => c.state === 'owe')) return { state: 'owe', half: '' }
  const named = list.filter((c) => c.tax || c.ins)
  const tax = named.some((c) => c.tax)
  const ins = named.some((c) => c.ins)
  // '밀린 세금 없어요' 는 여쭌 말 그대로의 답이다 — '국세는 없습니다 · 세금은 다 냈어요' 는 보험료 이야기가 빠졌다
  const whole = !named.length || (tax && ins) || named.length < list.length || (tax && named.every((c) => /(?:밀린|안\s*낸|못\s*낸|연체된|체납된)\s*세금(?!\s*[은는])/.test(c.text)))
  return whole ? { state: 'clear', half: '' } : { state: '', half: tax ? '보험료' : '세금' }
}

/** 칸의 글 → 무엇이 밀렸나. 어느 것인지 안 적었으면 both 로 보지 않고 '어느 것인지 모름'(unknown) */
export function saidArrears(text: string): { kind: 'none' | 'tax' | 'insurance' | 'both' | 'unknown' } | null {
  const t = text.trim()
  if (/^없다고/.test(t)) return { kind: 'none' }
  if (!/^있다고/.test(t)) return null
  const list = arrearsClauses(t.replace(/^있다고 하심(?:\([^)]*\))?\s*[—-]?\s*/, ''))
  let tax = false
  let ins = false
  list.forEach((c, i) => {
    if (c.state === 'clear' || (c.state === 'owe' && settledAfter(list, i))) return
    if (c.state === 'except') {
      // '보험료 빼고 다 냈어요' 는 보험료가 밀린 것 · '세금 빼고 보험료만 밀렸어요' 는 세금이 밀린 것이 아니다
      if (list[i + 1]?.state !== 'clear') return
    } else if (!c.state && /없|안\s*밀|밀리지\s*않|잘\s*내|다\s*(?:냈|내)|완납|정상|냈|빼고|말고/.test(c.text) && !/못\s*(?:냈|내)|안\s*냈|거의|반만|일부/.test(c.text)) return
    tax ||= c.tax
    ins ||= c.ins
  })
  return { kind: tax && ins ? 'both' : tax ? 'tax' : ins ? 'insurance' : 'unknown' }
}

/** 그렇게 말씀하신 날 — '(1/5)' 에는 해가 없어 오늘에서 가장 가까운 지난 그날로 */
export function saidArrearsOn(text: string, today: string): string {
  const m = /하심\((\d{1,2})\/(\d{1,2})\)/.exec(text)
  if (!m) return ''
  const tail = `-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
  const here = `${today.slice(0, 4)}${tail}`
  return here <= today ? here : `${Number(today.slice(0, 4)) - 1}${tail}`
}
