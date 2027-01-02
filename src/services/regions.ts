/**
 * D-1121 시 · 군 · 구 표 — 주소 · 말 · 사례 글에서 지역을 읽는 곳이 모두 이 표로 읽는다(낱말 꼴로 짐작하지 않는다).
 * 표에 없는 이름은 지역이 아니다. 여러 파일이 쓰므로 아무것도 들여오지 않는다.
 */
/** 시 · 도 — 적는 꼴 → 짧은 이름 · 광역시 · 특별시인가 */
const WIDE_FORMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^서울(?:특별시|직할시|시)?$/, '서울'],
  [/^부산(?:광역시|직할시|시)?$/, '부산'],
  [/^대구(?:광역시|시)?$/, '대구'],
  [/^인천(?:광역시|시)?$/, '인천'],
  [/^대전(?:광역시|시)?$/, '대전'],
  [/^울산(?:광역시|시)?$/, '울산'],
  [/^세종(?:특별자치시|특별시|자치시|시)?$/, '세종'],
  [/^광주광역시$/, '광주'],
  [/^경기(?:도)?$/, '경기'],
  [/^강원(?:특별자치도|자치도|도)?$/, '강원'],
  [/^충(?:청)?북(?:도)?$/, '충북'],
  [/^충(?:청)?남(?:도)?$/, '충남'],
  [/^전(?:라)?북(?:특별자치도|자치도|도)?$/, '전북'],
  [/^전(?:라)?남(?:도)?$/, '전남'],
  [/^경(?:상)?북(?:도)?$/, '경북'],
  [/^경(?:상)?남(?:도)?$/, '경남'],
  [/^제주(?:특별자치도|도)?$/, '제주'],
]
const METRO = new Set(['서울', '부산', '대구', '인천', '대전', '울산', '광주', '세종'])
/** 통합특별시 — 뒤에 오는 구 · 시로 어느 쪽인지 안다 */
const MERGED = /^(?:전남광주|광주전남)통합특별시$/

const SI: Readonly<Record<string, string>> = {
  경기: '수원 성남 의정부 안양 부천 광명 평택 동두천 안산 고양 과천 구리 남양주 오산 시흥 군포 의왕 하남 용인 파주 이천 안성 김포 화성 광주 양주 포천 여주',
  강원: '춘천 원주 강릉 동해 태백 속초 삼척',
  충북: '청주 충주 제천',
  충남: '천안 공주 보령 아산 서산 논산 계룡 당진',
  전북: '전주 군산 익산 정읍 남원 김제',
  전남: '목포 여수 순천 나주 광양',
  경북: '포항 경주 김천 안동 구미 영주 영천 상주 문경 경산',
  경남: '창원 진주 통영 사천 김해 밀양 거제 양산',
  제주: '제주 서귀포',
}
const GUN: Readonly<Record<string, string>> = {
  경기: '연천 가평 양평',
  강원: '홍천 횡성 영월 평창 정선 철원 화천 양구 인제 고성 양양',
  충북: '보은 옥천 영동 증평 진천 괴산 음성 단양',
  충남: '금산 부여 서천 청양 홍성 예산 태안',
  전북: '완주 진안 무주 장수 임실 순창 고창 부안',
  전남: '담양 곡성 구례 고흥 보성 화순 장흥 강진 해남 영암 무안 함평 영광 장성 완도 진도 신안',
  경북: '의성 청송 영양 영덕 청도 고령 성주 칠곡 예천 봉화 울진 울릉',
  경남: '의령 함안 창녕 고성 남해 하동 산청 함양 거창 합천',
}
/** 구 — 광역시 · 특별시는 그 이름, 나머지는 그 시 */
const GU: Readonly<Record<string, string>> = {
  서울: '종로 중 용산 성동 광진 동대문 중랑 성북 강북 도봉 노원 은평 서대문 마포 양천 강서 구로 금천 영등포 동작 관악 서초 강남 송파 강동',
  부산: '중 서 동 영도 부산진 동래 남 북 해운대 사하 금정 강서 연제 수영 사상',
  대구: '중 동 서 남 북 수성 달서',
  인천: '중 동 미추홀 연수 남동 부평 계양 서 제물포 영종 검단',
  광주: '동 서 남 북 광산',
  대전: '동 중 서 유성 대덕',
  울산: '중 남 동 북',
  수원: '장안 권선 팔달 영통',
  성남: '수정 중원 분당',
  안양: '만안 동안',
  부천: '원미 소사 오정',
  안산: '상록 단원',
  고양: '덕양 일산동 일산서',
  용인: '처인 기흥 수지',
  화성: '만세 효행 병점 동탄',
  청주: '상당 서원 흥덕 청원',
  천안: '동남 서북',
  전주: '완산 덕진',
  포항: '남 북',
  창원: '의창 성산 마산합포 마산회원 진해',
}
/** 광역시 안의 군 */
const METRO_GUN: Readonly<Record<string, string>> = { 부산: '기장', 대구: '달성 군위', 인천: '강화 옹진', 울산: '울주' }

/** 이름 → 그 이름의 시 · 군(같은 이름이 둘이면 둘 다) */
const CITIES = new Map<string, { wide: string; kind: '시' | '군' }[]>()
for (const [table, kind] of [[SI, '시'], [GUN, '군']] as const)
  for (const [wide, names] of Object.entries(table)) for (const n of names.split(' ')) CITIES.set(n, [...(CITIES.get(n) ?? []), { wide, kind }])
/** 구 이름('흥덕구') → 그 구가 있는 시('청주') */
const GUS = new Map<string, string[]>()
for (const [city, names] of Object.entries(GU)) for (const n of names.split(' ')) GUS.set(`${n}구`, [...(GUS.get(`${n}구`) ?? []), city])
const GUNS = new Map<string, string>()
for (const [city, names] of Object.entries(METRO_GUN)) for (const n of names.split(' ')) GUNS.set(`${n}군`, city)

export interface Area {
  /** 시 · 도 — 모르면 '' */
  wide: string
  /** 시 · 군(광역시 · 특별시는 그 이름) — '청주' · '진천' · 시 · 도만 알면 '' */
  city: string
  /** 구 · 광역시 안의 군 — 없거나 안 적었으면 '' */
  gu: string
}

export const wideOf = (w: string): string => WIDE_FORMS.find(([re]) => re.test(w))?.[1] ?? ''
export const isMetro = (name: string): boolean => METRO.has(name)
/** 구로 나뉜 곳인가 — 구를 안 적었으면 같은 구라고 말할 수 없다 */
export const hasGu = (city: string): boolean => city in GU
/** 그 도시의 구 이름으로 — '강남구 · 강남(두 글자부터) · 기장군' → '강남구'. 아니면 '' */
const guIn = (w: string, city: string): string => {
  const name = OLD_GU[`${city} ${w}`] ? OLD_GU[`${city} ${w}`] : /(?:구|군)$/.test(w) && (GUS.has(w) || GUNS.has(w)) ? w : w.length >= 2 && GUS.has(`${w}구`) ? `${w}구` : ''
  return (GUS.get(name) ?? []).includes(city) || GUNS.get(name) === city ? name : ''
}
/** 이름이 바뀐 구 */
const OLD_GU: Readonly<Record<string, string>> = { '인천 남구': '미추홀구' }
const cityNamed = (w: string): { name: string; kinds: { wide: string; kind: '시' | '군' }[]; full: boolean } | null => {
  const m = /^([가-힣]{2,3}?)(특례시|시|군)?$/.exec(w)
  const hits = m ? (CITIES.get(m[1]) ?? []).filter((c) => !m[2] || (m[2] === '군' ? c.kind === '군' : c.kind === '시')) : []
  return m && hits.length ? { name: m[1], kinds: hits, full: !!m[2] } : null
}

/**
 * 나뉜 낱말의 앞쪽에서 시 · 군 · 구까지 — { area, used: 지역으로 읽은 낱말 수 }. 지역으로 시작하지 않으면 null.
 * 이름만으로 어느 곳인지 모르면(고성 · 시를 안 적은 광주) null — 틀리게 잇느니 모른다고 한다.
 */
export function readArea(words: readonly string[]): { area: Area; used: number } | null {
  let i = 0
  let wide = ''
  const head = words[0] ?? ''
  if (MERGED.test(head)) {
    const gu = words[1] ?? ''
    if (guIn(gu, '광주')) return { area: { wide: '광주', city: '광주', gu: guIn(gu, '광주') }, used: 2 }
    wide = '전남'
    i = 1
  } else if (/^(?:충청|전라|경상)도$/.test(head)) {
    i = 1
    // '전라도 광주 · 경상도 고성' — 같은 이름의 다른 곳이 아니다
    const twin = /^(광주|고성)(?:시|군)?$/.exec(words[1] ?? '')?.[1]
    if (head === '전라도' && twin === '광주') wide = '광주'
    else if (head === '경상도' && twin === '고성') wide = '경남'
    if (wide === '광주') i = 2
  }
  else {
    wide = wideOf(head)
    // '광주 북구 · 광주시 북구' 는 광주광역시(경기 광주시에는 구가 없다) · 그냥 '광주' 는 어느 쪽인지 모른다
    if (!wide && /^광주시?$/.test(head) && guIn(words[1] ?? '', '광주')) wide = '광주'
    // 광주광역시에는 읍 · 면이 없다
    else if (!wide && /^광주시?$/.test(head) && /^[가-힣]{1,4}(?:읍|면)$/.test(words[1] ?? '')) return { area: { wide: '경기', city: '광주', gu: '' }, used: 1 }
    if (wide) i = 1
  }
  // '전남 광주 · 충남 대전 · 경북 대구' — 옛 도 이름을 붙여 말한 광역시(그 도에 같은 이름의 시가 있으면 그 시 — 경기 광주)
  const big = /^([가-힣]{2})(?:광역시|특별시|시)?$/.exec(words[i] ?? '')?.[1] ?? ''
  if (wide && !METRO.has(wide) && METRO.has(big) && !(CITIES.get(big) ?? []).some((c) => c.wide === wide)) {
    wide = big
    i += 1
  }
  const word = words[i] ?? ''
  // '경기 분당 · 서울 강남' — 시 · 도를 적었으면 '구' 를 빼고 적어도
  const at = wide && !GUS.has(word) && !cityNamed(word) && word.length >= 2 && GUS.has(`${word}구`) ? `${word}구` : word
  if (METRO.has(wide)) {
    const gu = guIn(at, wide)
    return { area: { wide, city: wide, gu }, used: i + (gu ? 1 : 0) }
  }
  // 군위군은 대구로 옮겼다(2023)
  if (wide === '경북' && at === '군위군') return { area: { wide: '대구', city: '대구', gu: at }, used: i + 1 }
  // '분당구 · 강남구' — 그 이름의 구가 한 곳뿐이면
  const only = (GUS.get(at) ?? []).filter((c) => !wide || (CITIES.get(c) ?? []).some((x) => x.wide === wide))
  if (only.length === 1) {
    const city = only[0]
    return { area: { wide: METRO.has(city) ? city : (CITIES.get(city)?.[0].wide ?? ''), city, gu: at }, used: i + 1 }
  }
  if (!wide && GUNS.has(at)) return { area: { wide: GUNS.get(at) as string, city: GUNS.get(at) as string, gu: at }, used: i + 1 }
  const named = cityNamed(at)
  const kinds = named ? named.kinds.filter((k) => !wide || k.wide === wide) : []
  if (!named || kinds.length !== 1 || (!wide && named.name === '광주')) return wide ? { area: { wide, city: '', gu: '' }, used: i } : null
  const next = words[i + 1] ?? ''
  const gu = kinds[0].kind === '시' ? guIn(next, named.name) : ''
  return { area: { wide: kinds[0].wide, city: named.name, gu }, used: i + 1 + (gu ? 1 : 0) }
}

/** 같은 이름이 두 곳이라 시 · 도를 같이 불러야 하는 곳 */
const TWIN = (a: Area): boolean => (CITIES.get(a.city)?.length ?? 0) > 1 || (a.city === '광주' && a.wide === '경기')
/** '청주 흥덕구' · '진천' · '서울 강남구' · '경남 고성' · 시 · 도만이면 '충북' */
export const areaLabel = (a: Area): string => [TWIN(a) && a.wide ? a.wide : '', a.city || a.wide, a.gu].filter(Boolean).join(' ')

/** 그 낱말이 지역 이름 그대로인가 — '청주시 · 흥덕구 · 충북' 은 맞고 '대구탕 · 제주감귤' 은 아니다 */
export const isRegionWord = (w: string): boolean => !!wideOf(w) || !!cityNamed(w)?.full || /^광주시?$/.test(w) || GUS.has(w) || GUNS.has(w)

/** 구 이름과 같은 보통 낱말 — 말 속에서는 구로 읽지 않는다('가는 동안에 · 수정해서') */
const GU_WORD = /^(?:동안|수정|상당|만세|사상|단원|연제|중원|성산|광산|금정)$/
/** 말 속의 지역 — '내일 부산 내려가는 김에' → 부산. 지역 이름이 낱말로 서 있을 때만(뒤에는 조사 · '쪽 · 근처' 만) */
const AFTER = /(?:역|쪽|근처|주변)?(?:에서|에는|에도|에|으로|로|까지|인데|이야|야|은|는|도|가|이|을|를|의|이랑|랑)?$/
const CITY_WORDS = [...CITIES.keys(), ...METRO]
export interface RegionSaid {
  area: Area
  /** 구만 말했는데 여러 시에 있다 */
  cities?: string[]
}
export function regionSaid(text: string): RegionSaid | null {
  const words = text.replace(/[?.!~,]/g, ' ').split(/\s+/).filter(Boolean)
  // '전라도 광주 · 경상도 고성' — 같은 이름의 다른 곳이 아니다
  for (let i = 0; i < words.length - 1; i += 1) {
    if (/^전라도$/.test(words[i]) && /^광주/.test(words[i + 1])) words[i] = '전남'
    else if (/^경상도$/.test(words[i]) && /^고성/.test(words[i + 1])) words[i] = '경남'
  }
  // '광주 상무지구 · 광주 송정역' 은 광주광역시
  for (let i = 0; i < words.length - 1; i += 1) if (/^광주(?:시|에|로)?$/.test(words[i]) && /^(?:상무|송정|수완|첨단|봉선|풍암|일곡|충장로|금남로|양림|동명동)/.test(words[i + 1])) words[i] = '광주광역시'
  // 가는 말 바로 앞의 지역이 가는 곳이다('예산 얘기하러 대전 가는데 · 청주 말고 대전 가는데 · 서울 갔다가 청주 가는데')
  const spans = spansOf(words)
  if (spans.length > 1) {
    const go = words.reduce((at, w, i) => (GO_WORD.test(w) || (GLUED_GO.test(w) && !!plainRegion(w)) ? i : at), -1)
    const ok = spans.filter((x) => !LEFT_BEHIND.test(words[x.end + 1] ?? '') && !/에서$/.test(words[x.end]))
    const near = ok.filter((x) => go >= 0 && x.end <= go).pop() ?? (go >= 0 ? undefined : ok[0])
    if (near) return near.said
  }
  // '서울에서 청주 가는 김에' — 떠나는 곳이 아니라 가는 곳
  const from = words.findIndex((w) => /에서$/.test(w) && !!plainRegion(w))
  return (from >= 0 ? firstRegion(words.filter((_, i) => i !== from)) : null) ?? firstRegion(words)
}
/** 가는 말 — '가는 · 가면 · 갈 · 내려 · 올라 · 들를 · 방문 · 출장'(갔다 · 가고 는 지나온 곳) */
const GO_WORD = /^(?:가는|가면|가려|가기|갈|간다|가요|가야|가|내려가|내려갈|내려|올라가|올라갈|올라|들르|들를|들러|방문|출장|미팅)/
const GLUED_GO = /(?:가는|가면|갈|내려|올라)/
/** 바로 뒤에 오면 그곳은 가는 곳이 아니다 */
const LEFT_BEHIND = /^(?:말고|대신|아니고|아니라|빼고|갔다|갔다가|지나|지나서|거쳐|들렀다|가고|얘기|이야기|보러|끝나고|단가)/
/** 지역으로 읽은 낱말 묶음 모두 */
function spansOf(words: readonly string[]): { said: RegionSaid; end: number }[] {
  const out: { said: RegionSaid; end: number }[] = []
  for (let i = 0; i < words.length; i += 1) {
    const hit = regionAt(words, i)
    if (!hit) continue
    out.push({ said: hit.said, end: i + hit.used - 1 })
    i += hit.used - 1
  }
  return out
}
function firstRegion(words: readonly string[]): RegionSaid | null {
  for (let i = 0; i < words.length; i += 1) {
    const hit = regionAt(words, i)
    if (hit) return hit.said
  }
  return null
}
function regionAt(words: readonly string[], i: number): { said: RegionSaid; used: number } | null {
  const bare = [words[i], words[i + 1], words[i + 2]].map((w) => plainRegion(w ?? ''))
  if (!bare[0]) return null
  const hit = readArea(bare.filter(Boolean))
  if (hit && hit.used > 0) return { said: { area: hit.area }, used: hit.used }
  const cities = GUS.get(bare[0])
  if (cities && cities.length > 1) return { said: { area: { wide: '', city: '', gu: bare[0] }, cities }, used: 1 }
  // '광주 · 고성' 처럼 어느 곳인지 모르는 이름 — 시 · 도를 비워 둔다
  const name = /^(광주|고성)(?:시|군)?$/.exec(bare[0])?.[1]
  if (name) return { said: { area: { wide: '', city: name, gu: '' } }, used: 1 }
  return null
}
/** '부산인데 · 청주까지 · 강남에' → '부산 · 청주 · 강남구'. 지역 이름이 아니면 '' */
function plainRegion(w: string): string {
  // '강남 · 해운대' — 한 도시에만 있는 구는 '구' 를 떼고 말해도
  const read = (x: string): string => (isRegionWord(x) || CITY_WORDS.includes(x) ? x : x.length >= 2 && !GU_WORD.test(x) && GUS.get(`${x}구`)?.length === 1 ? `${x}구` : '')
  if (read(w)) return read(w)
  const cut = w.replace(AFTER, '')
  if (cut !== w && read(cut)) return read(cut)
  // 붙여 쓴 '청주가는데'
  const glued = w.replace(/(?:으로|로|에)?(?:가는|가면|갈|간|내려|올라).*$/, '')
  return glued !== w ? read(glued) : ''
}
