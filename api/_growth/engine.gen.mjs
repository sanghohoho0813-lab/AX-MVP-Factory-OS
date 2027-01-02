// 자동 생성 파일 — 고치지 말 것. node scripts/build-growth-engine.mjs 로 다시 만든다(--check 로 원본과 같은지 확인).
// 중앙 엔진 서버 실행 묶음: src/services/growth/serverEngine.ts(화면과 같은 판정 함수 · 저장 0 · AI 호출 0).
//#region src/services/sayName.ts
var e = /%|퍼센트|→|->|\?|수수료|커미션|리베이트|영업(?!신고|허가|등록|장|소재|일)|소개(?!서|자료)|배분|나눔|나누기|떼\s*(?:줌|주|어)|깎|네고|할인|협의|합의|한도|선에서|까지\s*$|\d\s*(?:천|백)?\s*만|\d\s*억|\d{3,}\s*원|연결|동행|세무사|회계사|노무사|변리사|법무사|변호사|담당자?(?!\s*확인서)|대표(?:님)?(?:이|가|은|는|께|한테)|내부|비밀|대외비|메모|주의|까다|깐깐|예민|애매|보류|의견|어려|힘들|불가|가능성|부실|반려|거절|탈락|재도전|의심|몰래|미루|미룸|급하|급함|뒤로|먼저\s*받|못\s*(?:받|냄|함|해)|안\s*(?:됨|돼|될|냄|줌|낸|줘)|미수|체납|연체|압류|소송|분쟁|이혼/, t = /가지급금|가수금|승계|상속|증여|지분|주식|배당|퇴직|정관|차명|명의|세무\s*조사|경정|체납|압류|소송|분쟁|회생|파산|구조\s*조정|해고|이혼/, n = /^(?:제?\s*\d+\s*(?:차|기|회|분기)|\S{1,8}형|(?:19|20)\d{2}년?\S{0,6})$/;
function r(r) {
	let i = (r ?? "").replace(/\s+/g, " ").trim();
	for (let n = 0; n < 4; n += 1) {
		let n = i.replace(/\s*[([]([^()[\]]*)[)\]]/g, (n, r) => /\s[—–-]\s|—/.test(r) || e.test(r) || t.test(r) ? "" : n);
		if (n === i) break;
		i = n;
	}
	let a = /^(.*?)\s+[—–-]{1,2}\s+(.+)$/.exec(i) ?? /^(.*?)\s*[—–]\s*(.+)$/.exec(i);
	a && (i = n.test(a[2].trim()) ? i : a[1]), i = i.replace(/\s*[([]([^()[\]]*)$/, (t, n) => e.test(n) ? "" : t);
	let o = i.split(/\s+[·/]\s+|,\s+/);
	if (o.length > 1) {
		let t = o.findIndex((t, n) => n > 0 && e.test(t));
		t > 0 && (i = i.slice(0, i.indexOf(o[t], o[0].length)).replace(/[\s·/,]+$/, ""));
	}
	return i.replace(/\s{2,}/g, " ").trim();
}
var i = "미팅|상담|방문|만남|브리핑|설명회|회의|면담|실사|제안";
RegExp(`(?:내부|사내|자체|우리\\s*팀|팀|직원|세무사|회계사|노무사|변리사|법무사|변호사|관세사|감정평가사|영업자|파트너|협력사|협력\\s*업체)(?:님|들)?\\s*(?:와|과|이?랑|하고|방문\\s*)?\\s*(?:${i}|통화)`), RegExp(`^(.*(?:${i})(?:\\s*\\d+\\s*차)?(?:\\s*[([][^()[\\]]*[)\\]])?)`);
//#endregion
//#region src/types/clientOps.ts
function a(e) {
	return e.startsWith("custom_");
}
var o = Object.freeze({
	status: "not_started",
	dueDate: "",
	nextStep: "",
	note: "",
	startedAt: null,
	completedAt: null,
	waitingSince: null
});
function s(e, t) {
	return e[t] ?? o;
}
function c(e) {
	return e.startsWith("customdoc_");
}
var l = [
	"on_contract",
	"date",
	"funding_executed",
	"funding_50m",
	"funding_100m",
	"project_done",
	"custom"
];
function u(e) {
	return !e.fund && (!!e.noticeId || !!e.docs);
}
function d() {
	return {
		signedAt: "",
		kind: "",
		cashAmount: null,
		policies: [],
		note: "",
		endsAt: "",
		termFrom: ""
	};
}
var f = [
	"identity",
	"people",
	"contact",
	"credential"
];
function p(e) {
	return typeof e == "string" && f.includes(e);
}
var m = [
	"lead",
	"m1sched",
	"m1done",
	"m2",
	"closing",
	"contracted",
	"hold",
	"lost"
];
function h(e) {
	return typeof e == "string" && m.includes(e);
}
var g = [
	"cash",
	"insurance",
	"total",
	"step"
];
function _(e) {
	return typeof e == "string" && g.includes(e);
}
//#endregion
//#region src/content/clientOpsCatalog.ts
var v = [
	{
		key: "incorporation",
		label: "법인설립",
		shortLabel: "법인설립",
		description: "개인사업자이거나 법인이 없는 경우에만 진행합니다. 이미 법인이면 \"해당 없음\"으로 두세요.",
		requiredDocuments: ["representativeId"],
		requiredFacts: ["businessAddress"],
		recurring: !1,
		order: 1,
		accent: "neutral"
	},
	{
		key: "businessScope",
		label: "업종 추가 · 목적사항 추가",
		shortLabel: "업종·목적",
		description: "사업자등록증에 업종을 추가하고, 법인등기부등본 목적사항에 해당 사업을 넣습니다. 특허·벤처인증·정책자금의 사전 요건이 되는 경우가 많습니다.",
		requiredDocuments: [
			"businessRegistration",
			"corporateRegistry",
			"jointCertificate"
		],
		recurring: !1,
		order: 2,
		accent: "doc"
	},
	{
		key: "patent",
		label: "특허 출원",
		shortLabel: "특허",
		description: "발명 내용을 정리하고 선행기술을 검토한 뒤 출원합니다. 벤처인증 혁신성장유형의 근거가 됩니다.",
		requiredDocuments: ["businessRegistration", "representativeId"],
		recurring: !1,
		order: 3,
		accent: "plan"
	},
	{
		key: "venture",
		label: "벤처인증 (혁신성장유형)",
		shortLabel: "벤처인증",
		description: "기술의 혁신성·사업성 평가를 거쳐 벤처기업 확인을 받습니다. 정책자금 조건이 크게 좋아집니다.",
		requiredDocuments: [
			"businessRegistration",
			"corporateRegistry",
			"smeCertificate",
			"representativeId"
		],
		recurring: !1,
		order: 4,
		accent: "money"
	},
	{
		key: "ax",
		label: "AX 기획 및 개발",
		shortLabel: "AX 개발",
		description: "기업 진단 → 먼저 만들 업무 선택 → 기능·화면 설계 → 결과자료까지 진행합니다. 결과물이 정책자금 신청의 사업계획 근거가 됩니다.",
		requiredDocuments: ["businessRegistration"],
		recurring: !1,
		order: 5,
		accent: "client"
	},
	{
		key: "policyFund",
		label: "정책자금 · 정부지원금",
		shortLabel: "정책자금",
		description: "앞 단계 결과물을 근거로 주기적으로 신청합니다. 공고 시기마다 반복되므로 마감일을 계속 갱신하며 관리하세요.",
		requiredDocuments: [
			"businessRegistration",
			"corporateRegistry",
			"smeCertificate",
			"healthInsurance",
			"jointCertificate"
		],
		requiredFacts: ["corporateNumber"],
		recurring: !0,
		order: 6,
		accent: "fund"
	}
], y = [...v];
y.map((e) => e.key);
function b(e) {
	return e ? !!(e.dueDate?.trim() || e.nextStep?.trim() || e.note?.trim()) || e.status !== void 0 && e.status !== "not_started" && e.status !== "not_applicable" : !1;
}
function x() {
	let e = v.filter((e) => !y.some((t) => t.key === e.key));
	return [...y, ...e];
}
function S(e) {
	switch (e) {
		case "preparing":
		case "submitted": return "in_progress";
		case "not_started":
		case "in_progress":
		case "waiting_client":
		case "done":
		case "on_hold":
		case "not_applicable": return e;
		default: return "not_started";
	}
}
var C = [
	{
		key: "businessRegistration",
		label: "사업자등록증",
		validMonths: null,
		needsFile: !0,
		sensitive: !1,
		hint: "업종 추가 등으로 내용이 바뀌면 새로 받아 두세요."
	},
	{
		key: "corporateRegistry",
		label: "법인등기부등본",
		validMonths: 3,
		needsFile: !0,
		sensitive: !1,
		hint: "대부분의 기관이 3개월 이내 발급본을 요구합니다."
	},
	{
		key: "representativeId",
		label: "대표자 신분증 사본",
		validMonths: null,
		needsFile: !0,
		sensitive: !0,
		hint: "주민등록번호 뒷자리는 가린 사본을 받아 두세요."
	},
	{
		key: "representativePhone",
		label: "대표자 휴대폰번호",
		validMonths: null,
		needsFile: !1,
		sensitive: !1,
		hint: "본인인증·서류 발급 때 계속 필요합니다."
	},
	{
		key: "businessNumber",
		label: "사업자등록번호",
		validMonths: null,
		needsFile: !1,
		sensitive: !1,
		hint: "000-00-00000 형식으로 적어 두세요."
	},
	{
		key: "corporateNumber",
		label: "법인번호",
		validMonths: null,
		needsFile: !1,
		sensitive: !1,
		hint: "법인등기부등본 상단에서 확인할 수 있습니다."
	},
	{
		key: "jointCertificate",
		label: "공동인증서 전달",
		validMonths: 12,
		needsFile: !1,
		sensitive: !0,
		hint: "비밀번호는 이 시스템에 저장하지 마세요. 보관 위치만 메모에 적습니다."
	},
	{
		key: "businessAddress",
		label: "사업장 주소",
		validMonths: null,
		needsFile: !1,
		sensitive: !1,
		hint: "등기부상 주소와 실제 사업장이 다르면 함께 적어 두세요."
	},
	{
		key: "smeCertificate",
		label: "중소기업 확인서",
		validMonths: 12,
		needsFile: !0,
		sensitive: !1,
		hint: "매년 갱신됩니다. 만료되면 벤처인증·정책자금 신청이 막힙니다."
	},
	{
		key: "healthInsurance",
		label: "대표자 건강보험 득실확인서",
		validMonths: 3,
		needsFile: !0,
		sensitive: !0,
		hint: "정책자금 신청 시 최근 발급본을 요구하는 경우가 많습니다."
	},
	{
		key: "payrollRoster",
		label: "4대보험 가입자 명부",
		validMonths: 3,
		needsFile: !0,
		sensitive: !0,
		hint: "직원 수를 읽어 회사 정보에 채웁니다. 엑셀·PDF·CSV 모두 읽습니다. 주민등록번호는 생년월일·성별만 뽑고 원본은 저장하지 않습니다."
	},
	{
		key: "cretopReport",
		label: "크레탑 기업종합보고서",
		validMonths: 6,
		needsFile: !0,
		sensitive: !1,
		hint: "PDF 를 올려 두면 회사 정보와 숫자를 읽어 채웁니다."
	},
	{
		key: "financialStatements",
		label: "최근 3개년 재무제표",
		validMonths: 12,
		needsFile: !0,
		sensitive: !1,
		hint: "매출·이익·부채를 읽어 회사 정보에 채웁니다. 표준재무제표증명 또는 결산보고서."
	}
], w = [
	"businessNumber",
	"corporateNumber",
	"businessAddress",
	"representativePhone"
], T = C.filter((e) => !w.includes(e.key));
T.map((e) => e.key);
function E(e) {
	return C.find((t) => t.key === e) ?? T[0];
}
var D = {
	deposit: "계약금",
	interim: "중도금",
	success: "성공보수"
}, O = /^\d{4}-\d{2}-\d{2}$/;
function k(e) {
	return Array.isArray(e) ? e.flatMap((e) => {
		let t = e && typeof e == "object" ? e : {};
		return typeof t.id != "string" || !t.id || typeof t.on != "string" || !O.test(t.on) || typeof t.amount != "number" || !Number.isFinite(t.amount) || t.amount <= 0 ? [] : [{
			id: t.id.slice(0, 80),
			on: t.on,
			amount: Math.round(t.amount),
			...typeof t.invoiceAt == "string" && /^(?:\d{4}-\d{2}-\d{2}|none)$/.test(t.invoiceAt) ? { invoiceAt: t.invoiceAt } : {}
		}];
	}) : [];
}
//#endregion
//#region src/storage/localStore.ts
var A = "axmvp", j = "v1";
`${A}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}${j}`, `${A}`;
function ee() {
	try {
		let e = `${A}.__probe__`;
		return window.localStorage.setItem(e, "1"), window.localStorage.removeItem(e), !0;
	} catch {
		return !1;
	}
}
typeof window < "u" && ee();
function te() {
	return typeof crypto < "u" && typeof crypto.randomUUID == "function" ? crypto.randomUUID() : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
function ne() {
	return /* @__PURE__ */ new Date();
}
function re() {
	return ne().toISOString();
}
function M(e = ne()) {
	return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-${String(e.getDate()).padStart(2, "0")}`;
}
function ie(e) {
	if (!e) return "";
	if (/^\d{4}-\d{2}-\d{2}$/.test(e)) return e;
	let t = new Date(e);
	return Number.isNaN(t.getTime()) ? e.slice(0, 10) : M(t);
}
//#endregion
//#region src/lib/format.ts
function ae(e) {
	if (e === null || !Number.isFinite(e) || e <= 0) return "";
	if (e >= 1e8) {
		let t = e / 1e8, n = Math.round(t * 10) / 10;
		return `${Number.isInteger(n) ? n : n.toFixed(1)}억원`;
	}
	if (e >= 1e4) {
		let t = Math.round(e / 1e4);
		return t >= 1e4 ? "1억원" : `${t.toLocaleString("ko-KR")}만원`;
	}
	return `${e.toLocaleString("ko-KR")}원`;
}
//#endregion
//#region src/services/clientOpsDocuments.ts
function oe() {
	let e = Math.random().toString(36).slice(2, 8);
	return `customdoc_${Date.now().toString(36)}${e}`;
}
function se(e) {
	return {
		key: e.key,
		label: e.label,
		validMonths: e.validMonths,
		needsFile: !0,
		sensitive: e.sensitive,
		hint: e.validMonths === null ? "직접 만든 칸입니다." : `직접 만든 칸입니다. 유효 ${e.validMonths}개월.`
	};
}
function ce(e) {
	return [...T, ...e.customDocuments.map(se)];
}
//#endregion
//#region src/lib/referTag.ts
var le = /^[2-9a-hj-km-z]{7}$/, ue = /^\(소개(?: ([2-9a-hj-km-z]{7})|:\s*([^()]{1,30}))?\)\s*/;
function de(e) {
	let t = ue.exec(e);
	return t ? {
		text: e.slice(t[0].length),
		referred: !0,
		code: t[1] ?? "",
		name: (t[2] ?? "").trim()
	} : {
		text: e,
		referred: !1,
		code: "",
		name: ""
	};
}
var fe = (e) => typeof e == "string" && le.test(e), pe = fe;
function me(e) {
	let t = "", n = e.replace(/\(글 ([2-9a-hj-km-z]{7})\)\s*/g, (e, n) => (t ||= n, ""));
	return {
		text: t ? n : e,
		code: t
	};
}
//#endregion
//#region src/lib/askPicks.ts
var he = "잘 모르겠어요", ge = [
	"사업 자금 · 대출",
	"정부 지원사업",
	"직원 채용 지원금",
	"세금",
	"인증 · 특허",
	he
], _e = [
	"법인",
	"개인사업자",
	"창업 준비 중"
], ve = [
	"직원 없음",
	"직원 1~4명",
	"직원 5~9명",
	"직원 10~29명",
	"직원 30명 이상"
], ye = "문자 먼저", be = [
	"오전",
	"점심때",
	"오후",
	"저녁",
	ye
], xe = {
	topics: [],
	biz: "",
	staff: "",
	call: ""
}, Se = (e, t) => e.includes(t), Ce = (e, t) => typeof t == "string" && e.includes(t) ? t : "", we = (e) => e && e !== ye ? `전화는 ${e}` : e;
function Te(e) {
	if (!e || typeof e != "object") return null;
	let t = e, n = Array.isArray(t.topics) ? ge.filter((e) => t.topics.includes(e)) : [], r = Ce(_e, t.biz), i = {
		topics: n.length > 1 ? n.filter((e) => e !== he) : n,
		biz: r,
		staff: r === "법인" || r === "개인사업자" ? Ce(ve, t.staff) : "",
		call: Ce(be, t.call)
	};
	return i.topics.length || i.biz || i.call ? i : null;
}
function Ee(e, t) {
	if (!e || !t) return t ?? e ?? null;
	let n = t.biz || e.biz;
	return Te({
		topics: [...e.topics, ...t.topics],
		biz: n,
		staff: t.staff || (n === e.biz ? e.staff : ""),
		call: t.call || e.call
	});
}
function De(e) {
	let t = { ...xe };
	for (let n of e.split(" / ")) {
		let e = n.replace(/^전화는 /, "");
		if (Se(_e, n)) t.biz = n;
		else if (Se(ve, n)) t.staff = n;
		else if (Se(be, e) && we(e) === n) t.call = e;
		else if (n.split(", ").every((e) => Se(ge, e))) t.topics = n.split(", ");
		else return null;
	}
	return Te(t);
}
function Oe(e) {
	let t = null, n = e.replace(/\(눌러 주신 답: ([^()]{1,160})\)\s*/g, (e, n) => {
		let r = De(n);
		return r ? (t = Ee(t, r), "") : e;
	});
	return {
		text: t ? n.replace(/(?:^\s*(?:·\s*)?|\s+·\s+)\d{1,2}\/\d{1,2} 다시 보낸 글:\s*(?=\s·\s+\d{1,2}\/\d{1,2} 다시 보낸 글:|$)/g, "").replace(/^\s*·\s*(?=\d{1,2}\/\d{1,2} 다시 보낸 글:)/, "").trim() : e,
		picks: t
	};
}
//#endregion
//#region src/services/feeEvery.ts
var ke = (e) => e.monthly ? e.every === 3 || e.every === 6 || e.every === 12 ? e.every : 1 : 0, Ae = (e) => e === 0 ? {} : e === 1 ? { monthly: !0 } : {
	monthly: !0,
	every: e
}, je = /^\d{4}-\d{2}-\d{2}$/, Me = /^\d{4}-\d{2}$/, Ne = [
	{
		key: "rh:news",
		on: "매달",
		text: "한 일과 앞으로 할 일을 한 장으로 알려 드리기"
	},
	{
		key: "rh:meet",
		on: "석 달마다",
		text: "만나 뵙고 달라진 것 함께 확인하기"
	},
	{
		key: "rh:rule",
		on: "바뀔 때마다",
		text: "새로 바뀐 제도 가운데 해당되는 것 알려 드리기"
	}
], Pe = new Set(Ne.map((e) => e.on)), Fe = (e) => e.key.startsWith("rh:");
function Ie(e) {
	if (!Array.isArray(e)) return [];
	let t = [];
	for (let n of e) {
		if (!n || typeof n != "object") continue;
		let { key: e, on: r, text: i, care: a } = n;
		typeof e != "string" || typeof r != "string" || typeof i != "string" || !e || !i.trim() || !je.test(r) && !Me.test(r) && !Pe.has(r) || t.some((t) => t.key === e) || t.push({
			key: e,
			on: r,
			text: i.trim().slice(0, 120),
			...typeof a == "string" && a.trim() ? { care: a.trim().slice(0, 140) } : {}
		});
	}
	return Le(t).slice(0, 10);
}
var Le = (e) => {
	let t = (e) => Fe(e) ? `0${Ne.findIndex((t) => t.key === e.key)}` : Me.test(e.on) ? `${e.on}-00` : e.on;
	return [...e].sort((e, n) => t(e).localeCompare(t(n)));
}, Re = [
	{
		key: "cost",
		label: "비용이 부담된대요",
		short: "비용 부담"
	},
	{
		key: "later",
		label: "지금은 때가 아니래요",
		short: "때가 아님"
	},
	{
		key: "inside",
		label: "세무사 · 직원이 한대요",
		short: "세무사 · 직원이 함"
	},
	{
		key: "other",
		label: "다른 곳과 하기로 했대요",
		short: "다른 곳과 함"
	},
	{
		key: "need",
		label: "필요를 못 느끼신대요",
		short: "필요를 못 느낌"
	},
	{
		key: "family",
		label: "혼자 못 정하신대요",
		short: "혼자 못 정함"
	},
	{
		key: "quiet",
		label: "연락이 끊겼어요",
		short: "연락 끊김"
	},
	{
		key: "fit",
		label: "맡을 일이 아니었어요",
		short: "맡을 일이 아님"
	}
], ze = new Set(Re.map((e) => e.key));
function Be(e) {
	if (!e || typeof e != "object") return;
	let t = e, n = Re.map((e) => e.key).filter((e) => Array.isArray(t.picks) && t.picks.includes(e) && ze.has(e)), r = typeof t.note == "string" ? t.note.trim().slice(0, 300) : "";
	return n.length || r ? {
		picks: n,
		note: r,
		at: typeof t.at == "string" ? t.at : ""
	} : void 0;
}
//#endregion
//#region src/services/salesPipeline.ts
var Ve = {
	lead: "lead",
	contacted: "lead",
	meeting_proposed: "lead",
	meeting1_scheduled: "m1sched",
	meeting1_done: "m1done",
	docs_requested: "m1done",
	docs_received: "m1done",
	proposal_sent: "m2",
	meeting2_scheduled: "m2",
	meeting2_done: "m2",
	closing_scheduled: "closing",
	decision_pending: "closing",
	contracted: "contracted",
	hold: "hold",
	lost: "lost"
};
function He(e) {
	return h(e) ? e : typeof e == "string" && e in Ve ? Ve[e] : null;
}
var N = (e) => typeof e == "string" ? e : "", Ue = (e) => Array.isArray(e) ? e.filter((e) => typeof e == "string") : [], We = 30;
function Ge(e) {
	return Array.isArray(e) ? e.filter((e) => !!e && typeof e == "object" && N(e.name).trim() !== "").map((e) => ({
		name: N(e.name).trim(),
		scope: N(e.scope).trim(),
		fee: typeof e.fee == "number" && Number.isFinite(e.fee) && e.fee > 0 ? e.fee : null,
		...Ae(ke({
			monthly: e.monthly === !0,
			every: Number(e.every)
		})),
		...N(e.span).trim() && e.monthly !== !0 ? { span: N(e.span).trim().slice(0, 20) } : {},
		...e.opt === !0 ? { opt: !0 } : {}
	})).slice(0, 12) : [];
}
function Ke(e) {
	let t = (e, t) => typeof e == "number" && Number.isFinite(e) && e >= 0 ? e : t, n = e.monthly && typeof e.monthly == "object" ? e.monthly : null, r = Ge(e.lines), i = Ue(e.heard), a = Ue(e.voices).slice(0, 2), o = [...new Set(Ue(e.results))].slice(0, 5), s = Ie(e.year);
	return {
		packages: [...new Set(Ue(e.packages))],
		feeManwon: t(e.feeManwon, 0),
		status: N(e.status) || "제안 전",
		at: N(e.at),
		monthly: n && t(n.premium, 0) > 0 ? {
			premium: t(n.premium, 0),
			months: t(n.months, 84) || 84,
			rate: t(n.rate, 100),
			netIncome: typeof n.netIncome == "number" && n.netIncome > 0 ? n.netIncome : null
		} : null,
		...r.length ? { lines: r } : {},
		...N(e.terms).trim() ? { terms: N(e.terms).trim() } : {},
		...i.length ? { heard: i } : {},
		...a.length ? { voices: a } : {},
		...o.length ? { results: o } : {},
		...s.length ? { year: s } : {},
		...s.length && /^\d{4}-\d{2}-\d{2}$/.test(N(e.yearFrom)) ? {
			yearFrom: N(e.yearFrom),
			...Array.isArray(e.yearOn) && e.yearOn.length ? { yearOn: Ue(e.yearOn) } : {}
		} : {}
	};
}
function qe(e) {
	let t = [];
	for (let n of e) {
		if (!n || typeof n != "object") continue;
		let e = n;
		if (typeof e.id != "string" || typeof e.at != "string") continue;
		let r = e.round === 2 || e.round === 3 ? e.round : 1, i = r === 3 && typeof e.roundNo == "number" && e.roundNo >= 4 && e.roundNo <= 5 ? Math.floor(e.roundNo) : void 0;
		t.push({
			id: e.id,
			at: e.at,
			round: r,
			...i ? { roundNo: i } : {},
			...typeof e.name == "string" && e.name.trim() ? { name: e.name.trim().slice(0, 80) } : {},
			text: N(e.text),
			reaction: N(e.reaction),
			issues: Ue(e.issues),
			hesitant: Ue(e.hesitant),
			nextDocs: Ue(e.nextDocs)
		});
	}
	return t.slice(0, We);
}
function Je(e) {
	if (!Array.isArray(e)) return [];
	let t = [];
	for (let n of e) {
		if (!n || typeof n != "object") continue;
		let e = n, r = He(e.to);
		!r || typeof e.at != "string" || t.push({
			at: e.at,
			from: He(e.from),
			to: r
		});
	}
	return t.slice(-60);
}
function Ye(e) {
	if (!e || typeof e != "object") return null;
	let t = e, n = He(t.stage);
	if (!n) return null;
	let r = typeof t.expectedFee == "number" && Number.isFinite(t.expectedFee) && t.expectedFee >= 0 ? t.expectedFee : null, i = Je(t.history), a = N(t.source).trim() === "상담 링크" ? de(N(t.concern)) : {
		text: N(t.concern),
		referred: !1,
		code: "",
		name: ""
	}, o = a.code || (fe(t.referCode) ? t.referCode : ""), s = me(a.text), c = pe(t.postCode) ? t.postCode : s.code, l = Oe(s.text), u = Ee(Te(t.asked), l.picks), d = Be(t.stopWhy), f = N(t.referrer).trim() || a.name, p = a.name || N(t.referSaid).trim(), m = t.referIn && typeof t.referIn == "object" ? t.referIn : null, h = {
		stage: n,
		source: a.referred ? "소개" : N(t.source).trim(),
		referrer: f,
		...o ? { referCode: o } : {},
		...p && p === f ? { referSaid: p } : {},
		...m && typeof m.at == "string" && fe(m.lead) ? { referIn: {
			at: m.at,
			lead: m.lead
		} } : {},
		interests: Array.isArray(t.interests) ? [...new Set(t.interests.filter((e) => typeof e == "string" && e.trim() !== "").map((e) => e.trim()))] : [],
		...c ? { postCode: c } : {},
		...u ? { asked: u } : {},
		...d ? { stopWhy: d } : {},
		concern: l.text,
		expectedFee: r,
		history: i,
		movedAt: N(t.movedAt) || i[i.length - 1]?.at || ""
	};
	t.imported && typeof t.imported == "object" && !Array.isArray(t.imported) && (h.imported = t.imported);
	let g = (e) => typeof e == "number" && Number.isFinite(e) && e > 0 ? e : null;
	if (t.ceoAge !== void 0 && (h.ceoAge = g(t.ceoAge)), t.revenueM !== void 0 && (h.revenueM = g(t.revenueM)), t.flags && typeof t.flags == "object" && !Array.isArray(t.flags) && (h.flags = Object.fromEntries(Object.entries(t.flags).filter(([, e]) => e === !0).map(([e]) => [e, !0]))), typeof t.memo == "string" && (h.memo = t.memo), typeof t.closingRound == "number" && t.closingRound >= 3 && t.closingRound <= 5 && (h.closingRound = Math.floor(t.closingRound)), typeof t.grantQuery == "string" && t.grantQuery.trim() && (h.grantQuery = t.grantQuery.trim().slice(0, 500)), Array.isArray(t.meetings) && (h.meetings = qe(t.meetings)), t.proposal && typeof t.proposal == "object" && (h.proposal = Ke(t.proposal)), Array.isArray(t.pastProposals) && (h.pastProposals = t.pastProposals.filter((e) => !!e && typeof e == "object").map((e) => Ke(e)).slice(0, 10)), Array.isArray(t.contractPrep) && (h.contractPrep = [...new Set(Ue(t.contractPrep))]), _(t.path) && (h.path = t.path), Array.isArray(t.picks)) {
		let e = [...new Set(t.picks.filter((e) => typeof e == "string" && e.trim() !== "").map((e) => e.trim()))].slice(0, 26);
		e.length > 0 && (h.picks = e);
	}
	return h;
}
//#endregion
//#region src/services/docOwner.ts
var Xe = /다른 회사 이름\((.+?)\)이 적혀 있어요/, Ze = /다른 회사 서류 같아요 — 사업자등록번호 (\d{3}-\d{2}-\d{5})(?:\(([^()]*(?:\([^()]*\))?[^()]*)\))?/;
function Qe(e) {
	let t = Xe.exec(e);
	if (t) return {
		name: t[1],
		no: "",
		sure: !1
	};
	let n = Ze.exec(e);
	return n ? {
		name: n[2] ?? "",
		no: n[1],
		sure: !0
	} : null;
}
var $e = (e) => !!e && Qe(e) !== null, et = "상담 신청 링크로 직접 신청", tt = (e) => (e.nextAction ?? "").trim() === "상담 신청 — 연락드리기" || (e.activity ?? []).some((e) => e.text.startsWith(et)), nt = "(?:대표(?:이사|자)?|부대표|사장|부사장|회장|이사|상무|전무|본부장|부장|차장|과장|계장|팀장|실장|소장|원장|점장|공장장|대리|주임|사원|총무|매니[저져]|사모|여사|담당자?|이사장|부회장|센터장|지사장|지점장|국장|감사|고문|교수|박사|간사|세무사|회계사|노무사|법무사|변호사|변리사|관세사|책임(?:연구원)?|선임(?:연구원)?|수석(?:연구원)?|연구원|연구소장|프로|비서|기사|반장|직장|조장|파트장|그룹장|지배인|디자이너|개발자|간호사|선생|C[EFTOM]O)", rt = `(?:(?:경리|총무|회계|재무|인사|관리|영업|구매|생산|물류|행정|기획|경영(?:지원)?|지원|사업|개발|연구|마케팅|홍보|품질|기술|전략|해외|공무|전무|상무)\\s*)?${nt}`, it = RegExp(`${nt}$`), at = RegExp(`^(${rt})\\s+([가-힣]{2,4})$`), ot = /^(경리|총무|회계|재무|인사|관리|영업|구매|생산|물류|행정|기획|경영(?:지원)?|지원|사업|개발|연구|마케팅|홍보|품질|자재|무역|해외|공무|시설|고객)\s*(팀|부|과|실|본부)?\s*(?:담당자?)?$/, st = /^([가-힣A-Za-z]{2,8}(?:팀|본부|부서|사업부))\s*(?:담당자?)?$/, ct = "(?:경리|총무|회계|재무|인사|관리|영업|구매|생산|물류|행정|기획|경영지원|지원|개발|연구|마케팅|홍보|품질|자재|무역|공무|시설|담당자?|실무자?|직원)(?:\\s*(?:팀|부|과|실|본부|담당자?))?", lt = RegExp(`^(?:${ct}\\s+([가-힣]{2,4})|([가-힣]{2,4})\\s+${ct})$`), ut = /^(?:[-–—.?·\s]+|없음|미상|모름|미정|미확인|확인\s*(?:필요|중|예정|요)|입력\s*(?:필요|중|예정|전)|파악\s*중|추후|나중에|해당\s*없음|미기재|미입력|미등록|비공개|공란|[ㅇoO○●0xX*]{2,})$/, dt = /^(?:대표(?:이사|자)?|사장)$/, ft = (e) => {
	let t = (e ?? "").replace(/\S+@\S+|\+?\d[\d\s().-]{5,}\d/g, " ").replace(/\([^)]*\)|\[[^\]]*\]/g, " ").split(/[,/·&;]|\s(?:및|겸)\s|\s*외\s*(?:\d+|[한두세])\s*(?:명|인|분)?/)[0].replace(/\s+/g, " ").trim().replace(/([가-힣])\s+\d{2,4}\s*(?:년생?|세)?$/, "$1").replace(/\s*님$/, "").replace(/\s*CEO$/i, " 대표").trim();
	if (ut.test(t)) return "";
	let n = t.split(" ");
	if (n.length > 1 && n.every((e) => /^[가-힣]{1,4}$/.test(e)) && !ht.test(t) && !it.test(t) && !at.test(t) && !lt.test(t) && !pt.test(t)) {
		if (n[0].length === 1 && n.join("").length <= 4) return n.join("");
		if (n.every((e) => e.length >= 2)) return n[0];
	}
	return t;
}, pt = /^([가-힣]{2,4})\s+(?:배우자|아내|부인|남편|아들|딸|사위|며느리|가족|동생|형|누나|오빠|언니|지인|친구|팀원|소개자?)$/, mt = (e) => (/[([]\s*([^)\]]{1,10}?)\s*[)\]]/.exec(e ?? "")?.[1] ?? "").replace(/\s*님$/, ""), ht = /^(?:(?:공동|각자|단독)\s*)?(?:대표(?:이사|자)?|사장)님?(?:\s*[:：]\s*|\s+)(?=\S)/, gt = /(?:부사장|이사장|부대표|부회장|회장|원장|소장|교장|총장|관장|센터장|세무사|회계사|노무사|법무사|변호사|변리사|관세사)$|(?:(?:^|[^표]|(?:^|[^대])표)\s|^[가-힣]{1,3})(?:이사|상무|전무|본부장|부장|차장|과장|실장|팀장|감사|고문|교수|박사|선생)$/, _t = /^(?:[가-힣]{2,5}|[A-Za-z][A-Za-z .'-]*)$/;
function vt(e, t = "대표님") {
	let n = (e) => {
		let t = ft(e).replace(ht, "");
		return ut.test(t) ? "" : t;
	}, r = n(e.representativeName).replace(/([가-힣]{2})\s*씨$/, "$1"), i = at.exec(r);
	if (i && !dt.test(i[1])) return `${i[2]} ${i[1]}님`;
	if (gt.test(r)) return `${r}님`;
	let a = r.replace(/\s*(?:(?:공동|각자|단독)\s*)?(?:대표(?:이사|자)?|사장)$/, "");
	if (a) return a.length > 1 || a === r ? `${a} 대표님` : `${r}님`;
	let o = n(e.contactName);
	if (!o) return t;
	let s = at.exec(o);
	if (s) return dt.test(s[1]) ? `${s[2]} 대표님` : `${s[2]} ${s[1]}님`;
	let c = lt.exec(o);
	if (c) return `${c[1] ?? c[2]}님`;
	let l = pt.exec(o);
	if (l) return `${l[1]}님`;
	let u = ot.exec(o);
	if (u) return `${u[1]}${u[2] ?? ""} 담당자님`;
	let d = /^([가-힣]{2,4})\s*씨$/.exec(o)?.[1];
	if (d) return `${d}님`;
	if (dt.test(o)) return "대표님";
	if (it.test(o)) return `${o}님`;
	let f = st.exec(o);
	if (f) return `${f[1]} 담당자님`;
	let p = ft(e.contactTitle) || mt(e.contactName);
	return dt.test(p) ? `${o} 대표님` : p ? it.test(p) ? `${o} ${p}님` : `${o}님` : tt(e) || !_t.test(o) ? `${o}님` : `${o} 대표님`;
}
//#endregion
//#region src/services/uploadHint.ts
var yt = /^\d{4}-\d{2}-\d{2}T/, bt = (e) => {
	if (!e || typeof e != "object") return;
	let t = Object.entries(e).filter((e) => typeof e[1] == "string" && yt.test(e[1]));
	return t.length ? Object.fromEntries(t.slice(0, 30)) : void 0;
}, xt = /^[0-9A-Za-z]{20}$/, St = /^\d{4}-\d{2}-\d{2}$/;
function Ct(e) {
	if (!e || typeof e != "object") return {};
	let t = e, n = typeof t.slug == "string" ? t.slug.trim() : "", r = typeof t.until == "string" ? t.until.trim() : "", i = bt(t.again);
	return xt.test(n) && St.test(r) ? { uploadHint: {
		slug: n,
		until: r,
		...i ? { again: i } : {}
	} } : {};
}
//#endregion
//#region src/services/grants/deposits.ts
var wt = /^\d{4}-\d{2}-\d{2}$/, Tt = (e) => wt.test(String(e ?? "").slice(0, 10)) ? String(e).slice(0, 10) : "", Et = (e) => !!e && typeof e.amount == "number" && Number.isFinite(e.amount) && e.amount > 0 && wt.test(e.on);
function Dt(e) {
	let t = /* @__PURE__ */ new Set(["first"]);
	return e.map((e) => {
		let n = typeof e.id == "string" ? e.id.slice(0, 60) : "";
		for (let e = 2; !n || t.has(n); e += 1) n = `d${e}`;
		return t.add(n), {
			id: n,
			on: e.on,
			amount: e.amount
		};
	});
}
function Ot(e) {
	return Array.isArray(e) ? Dt(e.filter(Et).slice(0, 12)) : [];
}
function kt(e) {
	let t = e.executedAmount ?? 0;
	if (!Number.isFinite(t) || t <= 0) return [];
	let n = Ot(e.moreDeposits), r = n.reduce((e, t) => e + t.amount, 0), i = {
		id: "first",
		on: Tt(e.executedAt)
	};
	return !n.length || r >= t ? [{
		...i,
		amount: t
	}] : [{
		...i,
		amount: t - r
	}, ...n].sort((e, t) => e.on.localeCompare(t.on));
}
new Intl.Collator("ko").compare;
var At = /^\d{4}-\d{2}-\d{2}$/;
function jt(e) {
	if (!Array.isArray(e)) return [];
	let t = /* @__PURE__ */ new Set(), n = [];
	for (let r of e) {
		if (!r || typeof r != "object" || typeof r.id != "string" || !r.id || t.has(r.id)) continue;
		let e = String(r.text ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
		e && (t.add(r.id), n.push({
			id: r.id,
			text: e,
			...typeof r.doneOn == "string" && At.test(r.doneOn) ? { doneOn: r.doneOn } : {},
			...typeof r.due == "string" && At.test(r.due) ? { due: r.due } : {}
		}));
	}
	return n;
}
function Mt(e) {
	return e?.find((e) => !e.doneOn) ?? null;
}
function Nt(e) {
	return Mt(e)?.text ?? "";
}
//#endregion
//#region src/services/clientOpsAlerts.ts
function Pt(e) {
	let t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e.trim());
	return t ? Date.UTC(Number(t[1]), Number(t[2]) - 1, Number(t[3])) : null;
}
function Ft(e, t) {
	let n = Pt(e), r = Pt(t);
	return n === null || r === null ? null : Math.round((r - n) / 864e5);
}
function It(e, t) {
	return Ft(e, t);
}
function Lt(e, t) {
	if (t === null) return null;
	let n = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e.trim());
	if (!n) return null;
	let r = Number(n[1]), i = Number(n[2]) - 1, a = Number(n[3]), o = new Date(Date.UTC(r, i + t, 1)), s = new Date(Date.UTC(o.getUTCFullYear(), o.getUTCMonth() + 1, 0)).getUTCDate();
	return o.setUTCDate(Math.min(a, s)), `${o.getUTCFullYear()}-${String(o.getUTCMonth() + 1).padStart(2, "0")}-${String(o.getUTCDate()).padStart(2, "0")}`;
}
var Rt = /재무제표|재무상태표|손익계산서|결산(?:서|보고서)/, zt = (e, t, n) => n !== null && Rt.test(e) && /-12-31$/.test(t.trim()) ? Math.max(n, 17) : n;
function Bt(e, t, n, r) {
	let i = r ?? E(e), a = typeof t.validUntil == "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.validUntil) ? t.validUntil : null, o = t.received ? a ?? Lt(t.issuedAt, zt(i.label, t.issuedAt, i.validMonths)) : null, s = o ? It(n, o) : null, c = s !== null && s < 0, l = s !== null && s >= 0 && s <= 30;
	return {
		key: e,
		label: i.label,
		received: t.received,
		expiresOn: o,
		daysLeft: s,
		expired: c,
		expiringSoon: l,
		usable: t.received && !c && !$e(t.note)
	};
}
var Vt = 500, Ht = 30, Ut = [
	[/사업자\s*등록증/, /사업자\s*등록증/],
	[/법인\s*등기|등기사항\s*전부|법인등기부/, /법인\s*등기|법인등기부|^등기사항\s*전부/],
	[/부동산\s*등기|건물\s*등기/, /부동산\s*등기|건물/],
	[/신분증/, /신분증/],
	[/중소기업\s*확인서/, /중소기업\s*확인서/],
	[/득실/, /득실/],
	[/가입자\s*명부|피보험자/, /가입자\s*명부|피보험자/],
	[/재무제표/, /재무제표/],
	[/과세표준/, /과세표준/],
	[/^국세 납세증명서$/, /^(?:국세\s*)?납세증명서/],
	[/지방세/, /지방세/],
	[/완납증명/, /완납증명/],
	[/주주명부/, /주주명부/],
	[/원천징수\s*영수증/, /원천징수\s*영수증/],
	[/원천징수\s*이행/, /원천징수\s*이행/],
	[/소득금액증명/, /소득금액증명/],
	[/사업장현황/, /사업장현황/],
	[/부가(?:가치)?세\s*신고서/, /부가(?:가치)?세\s*신고서/],
	[/연구소|전담부서/, /연구소|전담부서/],
	[/특허/, /특허/],
	[/보유\s*인증서|인증서\s*사본|벤처|이노비즈|메인비즈|여성기업/, /벤처|이노비즈|메인비즈|여성기업|인증서/],
	[/임대차/, /임대차/],
	[/정관/, /정관/],
	[/퇴직금/, /퇴직금/],
	[/취업규칙/, /취업규칙/],
	[/급여대장/, /급여대장/],
	[/크레탑|기업종합보고서/, /크레탑|기업종합보고서/],
	[/신용점수/, /신용점수/],
	[/통장/, /통장/],
	[/견적서/, /견적/],
	[/거래처\s*계약서|발주서/, /거래처|발주/],
	[/노란우산/, /노란우산/],
	[/수출실적/, /수출/]
], Wt = (e) => e.replace(/\s*\(\d+\)\s*$/, "").replace(/\([^)]*\)/g, "").replace(/[\s·・,]/g, "");
function Gt(e, t) {
	let n = ce(e), r = Ut.filter(([e]) => e.test(t)).map(([, e]) => e);
	if (r.length) return n.filter((e) => r.some((t) => t.test(e.label))).map((e) => e.key);
	let i = Wt(t);
	return i.length < 3 ? [] : n.filter((e) => Wt(e.label) === i).map((e) => e.key);
}
function Kt(e, t, n) {
	let r = ce(e);
	return Gt(e, t).some((t) => {
		let i = e.documents[t];
		return !!i && Bt(t, i, n, r.find((e) => e.key === t)).usable;
	});
}
function qt(e) {
	let t = 0;
	return e.filter((e) => e.closedAt ? (t += 1, t <= 30) : !0);
}
var Jt = /^\d{4}-\d{2}-\d{2}$/;
function Yt(e) {
	if (!Array.isArray(e)) return {};
	let t = (e, t) => typeof e == "string" ? e.slice(0, t) : "", n = [];
	for (let r of e.slice(0, Vt)) {
		if (!r || typeof r != "object") continue;
		let e = r;
		if (typeof e.id != "string" || typeof e.sentAt != "string" || !Jt.test(e.sentAt)) continue;
		let i = Array.isArray(e.items) ? e.items.filter((e) => !!e && typeof e == "object" && typeof e.label == "string").slice(0, Ht).map((e) => ({
			label: t(e.label, 80),
			where: t(e.where, 160),
			...e.had === !0 ? { had: !0 } : {},
			...typeof e.doneAt == "string" && Jt.test(e.doneAt) ? { doneAt: e.doneAt } : {},
			...typeof e.offAt == "string" && Jt.test(e.offAt) ? {
				offAt: e.offAt,
				off: e.off === "self" ? "self" : "skip"
			} : {}
		})).filter((e) => e.label) : [];
		i.length && n.push({
			id: e.id.slice(0, 60),
			sentAt: e.sentAt,
			sentAtIso: t(e.sentAtIso, 40) || `${e.sentAt}T00:00:00.000Z`,
			title: t(e.title, 60),
			items: i,
			...typeof e.todoId == "string" && e.todoId ? { todoId: e.todoId.slice(0, 80) } : {},
			...typeof e.resentAt == "string" && Jt.test(e.resentAt) ? { resentAt: e.resentAt } : {},
			...typeof e.again == "number" && Number.isInteger(e.again) && e.again >= 0 ? { again: Math.min(99, e.again) } : {},
			...typeof e.closedAt == "string" && Jt.test(e.closedAt) ? { closedAt: e.closedAt } : {},
			...typeof e.dueOn == "string" && Jt.test(e.dueOn) ? { dueOn: e.dueOn } : {},
			...typeof e.dueSaidOn == "string" && Jt.test(e.dueSaidOn) ? { dueSaidOn: e.dueSaidOn } : {}
		});
	}
	return n.length ? { docRequests: qt(n) } : {};
}
//#endregion
//#region src/services/noticeShape.ts
var Xt = /^\d{4}-\d{2}-\d{2}$/, Zt = (e) => Array.isArray(e) ? e.filter((e) => Array.isArray(e) && typeof e[0] == "string" && !!e[0] && typeof e[1] == "string").map((e) => [e[0], e[1]]) : [];
function Qt(e) {
	let t = e && typeof e == "object" ? e : null;
	if (!t || typeof t.on != "string" || !Xt.test(t.on)) return {};
	let n = (e) => Array.isArray(e) ? e.filter((e) => typeof e == "string" && !!e) : [], r = t.next;
	return { sent: {
		on: t.on,
		...Zt(t.notices).length ? { notices: Zt(t.notices) } : {},
		...Zt(t.resent).length ? { resent: Zt(t.resent) } : {},
		...n(t.closed).length ? { closed: n(t.closed) } : {},
		...r && typeof r.text == "string" && typeof r.date == "string" ? { next: {
			text: r.text,
			date: r.date
		} } : {},
		...n(t.todos).length ? { todos: n(t.todos) } : {}
	} };
}
function $t(e) {
	if (!e || typeof e != "object" || Array.isArray(e)) return {};
	let t = {};
	for (let [n, r] of Object.entries(e).slice(-300)) !/^(meet|fee|hello|got|done|reply|news|refer|thanks|again|start|greet|review|apply|fin|renew|hire|staff|officer|keep|facts|late|met|slots|paid):[^\s]{1,120}$/.test(n) || typeof r != "string" || !Xt.test(r) || (t[n] = r);
	return Object.keys(t).length ? { notices: t } : {};
}
//#endregion
//#region src/services/apptGo.ts
var en = /^\d{4}-\d{2}-\d{2}$/, tn = /^\d{4}-\d{2}-\d{2}T/, nn = (e, t) => typeof e == "string" ? e.replace(/\s+/g, " ").trim().slice(0, t) : "";
function rn(e) {
	if (!e || typeof e != "object") return {};
	let t = e, n = nn(t.date, 10);
	if (!en.test(n)) return {};
	let r = nn(t.place, 80), i = nn(t.kind, 10), a = t.cal ?? null, o = a && en.test(nn(a.date, 10)) && tn.test(nn(a.at, 40)) ? {
		date: nn(a.date, 10),
		text: nn(a.text, 200),
		at: nn(a.at, 40)
	} : null;
	return r || o ? { apptGo: {
		date: n,
		...r ? {
			place: r,
			...i ? { kind: i } : {}
		} : {},
		...o ? { cal: o } : {}
	} } : {};
}
//#endregion
//#region src/services/reviewShape.ts
var an = 1500;
function on(e) {
	if (!Array.isArray(e)) return {};
	let t = /* @__PURE__ */ new Set(), n = [];
	for (let r of e) {
		if (!r || typeof r != "object") continue;
		let e = r;
		if (typeof e.id != "string" || !e.id || t.has(e.id) || typeof e.text != "string" || !e.text.trim()) continue;
		t.add(e.id);
		let i = Array.isArray(e.off) ? [...new Set(e.off.filter((e) => Number.isInteger(e) && e >= 0 && e < 200))].sort((e, t) => e - t) : [], a = Array.isArray(e.hide) ? ["region", "industry"].filter((t) => e.hide.includes(t)) : [];
		n.push({
			id: e.id.slice(0, 80),
			at: typeof e.at == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.at) ? e.at : "",
			text: e.text.slice(0, an),
			use: e.use === "name" || e.use === "hidden" ? e.use : "no",
			...i.length ? { off: i } : {},
			...a.length ? { hide: a } : {},
			...typeof e.work == "string" && e.work.trim() ? { work: e.work.trim().slice(0, 60) } : {}
		});
	}
	return n.length ? { reviews: n.slice(0, 20) } : {};
}
//#endregion
//#region src/services/hirePlanShape.ts
var sn = [
	"youth",
	"senior",
	"woman",
	"disabled",
	"hire",
	"convert",
	"leave"
], cn = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/, ln = /^\d{4}-(?:0[1-9]|1[0-2])$/, un = (e) => typeof e == "string" && (e === "" || ln.test(e) || cn.test(e)), dn = (e) => typeof e == "string" && cn.test(e), fn = (e) => typeof e == "number" && Number.isInteger(e) && e >= 1 && e <= 99 ? e : null, pn = (e) => e.length <= 24 ? [...e] : [...e.filter((e) => e.status === "planned"), ...e.filter((e) => e.status !== "planned").sort((e, t) => t.updatedAt.localeCompare(e.updatedAt))].slice(0, Math.max(24, e.filter((e) => e.status === "planned").length));
function mn(e) {
	if (!Array.isArray(e)) return {};
	let t = /* @__PURE__ */ new Set(), n = [];
	for (let r of e) {
		if (!r || typeof r != "object") continue;
		let e = r;
		if (typeof e.id != "string" || !e.id || t.has(e.id) || !sn.includes(e.kind)) continue;
		t.add(e.id);
		let i = e.status === "done" || e.status === "off" ? e.status : "planned";
		n.push({
			id: e.id.slice(0, 80),
			kind: e.kind,
			count: fn(e.count),
			when: un(e.when) ? e.when : "",
			status: i,
			...i === "done" && dn(e.doneOn) ? { doneOn: e.doneOn } : {},
			...dn(e.appliedOn) ? { appliedOn: e.appliedOn } : {},
			...i === "planned" && dn(e.toldDoneOn) ? { toldDoneOn: e.toldDoneOn } : {},
			...i === "planned" && e.recheck && typeof e.recheck == "object" && dn(e.recheck.on) ? { recheck: {
				on: e.recheck.on,
				said: String(e.recheck.said ?? "").slice(0, 80),
				...e.recheck.maybe === !0 ? { maybe: !0 } : {}
			} } : {},
			...typeof e.said == "string" && e.said.trim() ? { said: e.said.trim().slice(0, 80) } : {},
			at: typeof e.at == "string" ? e.at : "",
			updatedAt: typeof e.updatedAt == "string" ? e.updatedAt : typeof e.at == "string" ? e.at : ""
		});
	}
	let r = (e, t) => e.status === "planned" && !!e.said && n.some((n, r) => r !== t && n.status === "planned" && n.said === e.said && n.kind === e.kind && n.when === e.when && n.count === e.count && (n.at < e.at || n.at === e.at && r < t)), i = n.filter((e, t) => !r(e, t));
	return i.length ? { hirePlans: pn(i) } : {};
}
var hn = {
	hireYouth: "youth",
	hireSenior: "senior",
	hireWoman: "woman",
	hireDisabled: "disabled",
	hireAny: "hire",
	contract: "convert",
	childcare: "leave"
}, gn = (e) => hn[e] ?? null;
function _n(e, t) {
	if (!e) return "";
	let n = Number(e.slice(0, 4)) - Number(t.slice(0, 4));
	return `${n === 0 ? "" : n === 1 ? "내년 " : n === -1 ? "지난해 " : `${e.slice(0, 4)}년 `}${Number(e.slice(5, 7))}월${e.length > 7 ? ` ${Number(e.slice(8, 10))}일` : ""}`;
}
var vn = (e, t) => [_n(e.when, t), e.count ? `${e.count}명` : ""].filter(Boolean).join(" · "), yn = [
	"tax",
	"labor",
	"patent",
	"law",
	"etc"
], bn = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/, xn = (e) => typeof e == "string" && bn.test(e) && (/* @__PURE__ */ new Date(`${e}T00:00:00Z`)).toISOString().slice(0, 10) === e, Sn = (e, t) => typeof e == "string" ? e.replace(/\s+/g, " ").trim().slice(0, t) : "";
function Cn(e) {
	if (e.length <= 40) return [...e];
	let t = e.filter((e) => e.status === "open"), n = e.filter((e) => e.status !== "open").sort((e, t) => t.updatedAt.localeCompare(e.updatedAt)), r = new Set([...t, ...n.slice(0, Math.max(0, 40 - t.length))].map((e) => e.id));
	return e.filter((e) => r.has(e.id));
}
function wn(e) {
	if (!Array.isArray(e)) return {};
	let t = /* @__PURE__ */ new Set(), n = [];
	for (let r of e) {
		if (!r || typeof r != "object") continue;
		let e = r, i = Sn(e.what, 60);
		if (typeof e.id != "string" || !e.id || t.has(e.id) || !i || !xn(e.on)) continue;
		t.add(e.id);
		let a = e.status === "done" || e.status === "off" ? e.status : "open", o = Array.isArray(e.asked) ? [...new Set(e.asked.filter(xn))].sort().slice(-12) : [], s = (Array.isArray(e.news) ? e.news : []).map((e, t) => {
			let n = e && typeof e == "object" ? e : {};
			return {
				id: typeof n.id == "string" && n.id ? n.id.slice(0, 80) : `n${t}`,
				on: n.on,
				text: Sn(n.text, 300),
				...xn(n.due) ? { due: n.due } : {},
				...xn(n.got) ? { got: n.got } : {}
			};
		}).filter((e) => xn(e.on) && !!e.text).sort((e, t) => t.on.localeCompare(e.on)).slice(0, 12), c = Sn(e.phone, 30);
		n.push({
			id: e.id.slice(0, 80),
			role: yn.includes(e.role) ? e.role : "etc",
			name: Sn(e.name, 40),
			...c ? { phone: c } : {},
			what: i,
			...typeof e.workKey == "string" && e.workKey ? { workKey: e.workKey.slice(0, 80) } : {},
			on: e.on,
			...xn(e.due) ? { due: e.due } : {},
			...xn(e.okOn) ? { okOn: e.okOn } : {},
			...o.length ? { asked: o } : {},
			...s.length ? { news: s } : {},
			status: a,
			...a === "done" && xn(e.doneOn) ? { doneOn: e.doneOn } : {},
			at: typeof e.at == "string" ? e.at : "",
			updatedAt: typeof e.updatedAt == "string" ? e.updatedAt : typeof e.at == "string" ? e.at : ""
		});
	}
	return n.length ? { handed: Cn(n) } : {};
}
//#endregion
//#region src/services/yearGoalShape.ts
var Tn = [
	"sales",
	"staff",
	"cert",
	"fund",
	"etc"
], En = 24, Dn = 12, On = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/, kn = (e) => typeof e == "string" && On.test(e), An = (e, t) => typeof e == "string" ? e.replace(/\s+/g, " ").trim().slice(0, t) : "", jn = (e) => typeof e == "number" && Number.isFinite(e) && e >= 0 ? e : void 0, Mn = (e) => `${e.year}|${e.kind}|${e.kind === "cert" ? e.cert ?? "" : e.kind === "etc" ? e.text.replace(/\s+/g, "") : e.target ?? ""}`;
function Nn(e) {
	let t = /* @__PURE__ */ new Map(), n = [];
	for (let r of e) {
		let e = Mn(r), i = r.status === "off" ? void 0 : t.get(e);
		if (i === void 0) {
			r.status !== "off" && t.set(e, n.length), n.push(r);
			continue;
		}
		let a = n[i], o = [...a.checks ?? [], ...(r.checks ?? []).filter((e) => !(a.checks ?? []).some((t) => t.id === e.id))].sort((e, t) => t.on.localeCompare(e.on)).slice(0, Dn), s = a.status === "done" ? a : r.status === "done" ? r : null;
		n[i] = {
			...a,
			...a.how ? {} : r.how ? { how: r.how } : {},
			...o.length ? { checks: o } : {},
			...s ? {
				status: "done",
				...s.doneOn ? { doneOn: s.doneOn } : {}
			} : {}
		};
	}
	return n;
}
function Pn(e) {
	if (!Array.isArray(e)) return {};
	let t = /* @__PURE__ */ new Set(), n = [];
	for (let r of e) {
		if (!r || typeof r != "object") continue;
		let e = r, i = Tn.includes(e.kind) ? e.kind : "etc", a = typeof e.year == "number" && e.year >= 2020 && e.year <= 2100 ? Math.trunc(e.year) : 0, o = An(e.text, 60), s = jn(e.target), c = An(e.cert, 20);
		if (typeof e.id != "string" || !e.id || t.has(e.id) || !a || (i === "etc" ? !o : i === "cert" ? !c : !s)) continue;
		t.add(e.id);
		let l = e.status === "done" || e.status === "off" ? e.status : "open", u = jn(e.base), d = An(e.how, 120), f = (Array.isArray(e.checks) ? e.checks : []).map((e, t) => {
			let n = e && typeof e == "object" ? e : {};
			return {
				id: typeof n.id == "string" && n.id ? n.id.slice(0, 80) : `c${t}`,
				on: n.on,
				text: An(n.text, 300)
			};
		}).filter((e) => kn(e.on) && !!e.text).sort((e, t) => t.on.localeCompare(e.on)).slice(0, Dn);
		n.push({
			id: e.id.slice(0, 80),
			year: a,
			kind: i,
			text: i === "etc" ? o : "",
			...s !== void 0 && i !== "etc" && i !== "cert" ? { target: s } : {},
			...u === void 0 ? {} : { base: u },
			...An(e.baseOf, 30) ? { baseOf: An(e.baseOf, 30) } : {},
			...i === "cert" ? { cert: c } : {},
			...d ? { how: d } : {},
			...f.length ? { checks: f } : {},
			status: l,
			...l === "done" && kn(e.doneOn) ? { doneOn: e.doneOn } : {},
			at: typeof e.at == "string" ? e.at : "",
			updatedAt: typeof e.updatedAt == "string" ? e.updatedAt : typeof e.at == "string" ? e.at : ""
		});
	}
	let r = Nn(n);
	return r.length ? { yearGoals: r.length > En ? [...r].sort((e, t) => t.year - e.year).slice(0, En) : r } : {};
}
//#endregion
//#region src/services/regions.ts
var Fn = /* @__PURE__ */ new Set([
	"서울",
	"부산",
	"대구",
	"인천",
	"대전",
	"울산",
	"광주",
	"세종"
]), In = {
	경기: "수원 성남 의정부 안양 부천 광명 평택 동두천 안산 고양 과천 구리 남양주 오산 시흥 군포 의왕 하남 용인 파주 이천 안성 김포 화성 광주 양주 포천 여주",
	강원: "춘천 원주 강릉 동해 태백 속초 삼척",
	충북: "청주 충주 제천",
	충남: "천안 공주 보령 아산 서산 논산 계룡 당진",
	전북: "전주 군산 익산 정읍 남원 김제",
	전남: "목포 여수 순천 나주 광양",
	경북: "포항 경주 김천 안동 구미 영주 영천 상주 문경 경산",
	경남: "창원 진주 통영 사천 김해 밀양 거제 양산",
	제주: "제주 서귀포"
}, Ln = {
	경기: "연천 가평 양평",
	강원: "홍천 횡성 영월 평창 정선 철원 화천 양구 인제 고성 양양",
	충북: "보은 옥천 영동 증평 진천 괴산 음성 단양",
	충남: "금산 부여 서천 청양 홍성 예산 태안",
	전북: "완주 진안 무주 장수 임실 순창 고창 부안",
	전남: "담양 곡성 구례 고흥 보성 화순 장흥 강진 해남 영암 무안 함평 영광 장성 완도 진도 신안",
	경북: "의성 청송 영양 영덕 청도 고령 성주 칠곡 예천 봉화 울진 울릉",
	경남: "의령 함안 창녕 고성 남해 하동 산청 함양 거창 합천"
}, Rn = {
	서울: "종로 중 용산 성동 광진 동대문 중랑 성북 강북 도봉 노원 은평 서대문 마포 양천 강서 구로 금천 영등포 동작 관악 서초 강남 송파 강동",
	부산: "중 서 동 영도 부산진 동래 남 북 해운대 사하 금정 강서 연제 수영 사상",
	대구: "중 동 서 남 북 수성 달서",
	인천: "중 동 미추홀 연수 남동 부평 계양 서 제물포 영종 검단",
	광주: "동 서 남 북 광산",
	대전: "동 중 서 유성 대덕",
	울산: "중 남 동 북",
	수원: "장안 권선 팔달 영통",
	성남: "수정 중원 분당",
	안양: "만안 동안",
	부천: "원미 소사 오정",
	안산: "상록 단원",
	고양: "덕양 일산동 일산서",
	용인: "처인 기흥 수지",
	화성: "만세 효행 병점 동탄",
	청주: "상당 서원 흥덕 청원",
	천안: "동남 서북",
	전주: "완산 덕진",
	포항: "남 북",
	창원: "의창 성산 마산합포 마산회원 진해"
}, zn = {
	부산: "기장",
	대구: "달성 군위",
	인천: "강화 옹진",
	울산: "울주"
}, Bn = /* @__PURE__ */ new Map();
for (let [e, t] of [[In, "시"], [Ln, "군"]]) for (let [n, r] of Object.entries(e)) for (let e of r.split(" ")) Bn.set(e, [...Bn.get(e) ?? [], {
	wide: n,
	kind: t
}]);
var Vn = /* @__PURE__ */ new Map();
for (let [e, t] of Object.entries(Rn)) for (let n of t.split(" ")) Vn.set(`${n}구`, [...Vn.get(`${n}구`) ?? [], e]);
var Hn = /* @__PURE__ */ new Map();
for (let [e, t] of Object.entries(zn)) for (let n of t.split(" ")) Hn.set(`${n}군`, e);
[...Bn.keys(), ...Fn];
//#endregion
//#region src/services/marketing/clientCase.ts
var Un = /^\d{4}-\d{2}-\d{2}$/;
function Wn(e) {
	if (!e || typeof e != "object") return {};
	let t = e.at;
	return typeof t == "string" && Un.test(t.trim()) ? { caseConsent: { at: t.trim() } } : {};
}
//#endregion
//#region src/services/sentMark.ts
var Gn = /^\d{4}-\d{2}-\d{2}$/, Kn = [
	"agreeBy",
	"agreedOn",
	"ownBy",
	"ownOn",
	"endOn",
	"reportBy",
	"closedOn",
	"repayFrom"
];
function qn(e) {
	if (!e || typeof e != "object" || Array.isArray(e)) return {};
	let t = e, n = {};
	for (let e of Kn) typeof t[e] == "string" && Gn.test(t[e]) && (n[e] = t[e]);
	return t.ownNone === !0 && (n.ownNone = !0), typeof t.loan == "boolean" && (n.loan = t.loan), Object.keys(n).length ? { after: n } : {};
}
//#endregion
//#region src/services/clientOpsService.ts
function Jn(e, t, n) {
	let r = 5381, i = JSON.stringify(n) ?? "";
	for (let e = 0; e < i.length; e += 1) r = (r * 33 ^ i.charCodeAt(e)) >>> 0;
	return `old-${e}-${t}-${r.toString(36)}`;
}
function Yn() {
	return {
		status: "not_started",
		dueDate: "",
		nextStep: "",
		note: "",
		startedAt: null,
		completedAt: null,
		waitingSince: null
	};
}
function Xn() {
	return Object.fromEntries(x().map((e) => [e.key, Yn()]));
}
function Zn() {
	return {
		received: !1,
		issuedAt: "",
		fileName: "",
		fileSize: 0,
		storagePath: "",
		note: "",
		updatedAt: null
	};
}
function Qn() {
	return Object.fromEntries(T.map((e) => [e.key, Zn()]));
}
function $n(e) {
	let t = Xn();
	if (e.services && typeof e.services == "object") {
		let n = e.services, r = /* @__PURE__ */ new Set([...x().map((e) => e.key), ...Object.keys(n).filter(a)]);
		for (let e of r) {
			let r = n[e];
			if (t[e] ??= Yn(), !r) continue;
			let { steps: i, ...a } = r, o = jt(i);
			t[e] = {
				...t[e],
				...a,
				status: S(r.status),
				...o.length ? {
					steps: o,
					nextStep: Nt(o)
				} : {}
			};
		}
		return t;
	}
	if (e.tasks && typeof e.tasks == "object") for (let n of x()) {
		let r = e.tasks[n.key];
		r && (t[n.key] = {
			...t[n.key],
			status: r.completed ? "done" : "not_started",
			dueDate: typeof r.dueDate == "string" ? r.dueDate : "",
			note: typeof r.note == "string" ? r.note : "",
			completedAt: null
		});
	}
	let n = [e.fundingStatus, e.fundingNote].filter(Boolean).join(" / ").trim();
	return n && (t.policyFund = {
		...t.policyFund,
		status: t.policyFund.status === "not_started" ? "in_progress" : t.policyFund.status,
		note: [t.policyFund.note, n].filter(Boolean).join("\n")
	}), t;
}
function er(e) {
	if (typeof e != "object" || !e) return d();
	let t = e, n = t.kind === "cash" || t.kind === "insurance" || t.kind === "mixed" ? t.kind : "";
	return {
		signedAt: typeof t.signedAt == "string" ? t.signedAt : "",
		kind: n,
		cashAmount: typeof t.cashAmount == "number" && Number.isFinite(t.cashAmount) ? t.cashAmount : null,
		policies: Array.isArray(t.policies) ? t.policies.map((e, t) => ({
			id: typeof e?.id == "string" && e.id !== "" ? e.id : Jn("policy", t, e),
			insurer: typeof e?.insurer == "string" ? e.insurer : "",
			productName: typeof e?.productName == "string" ? e.productName : "",
			monthlyPremium: typeof e?.monthlyPremium == "number" && Number.isFinite(e.monthlyPremium) ? e.monthlyPremium : null,
			startedAt: typeof e?.startedAt == "string" ? e.startedAt : "",
			payTerm: typeof e?.payTerm == "string" ? e.payTerm : "",
			note: typeof e?.note == "string" ? e.note : ""
		})) : [],
		note: typeof t.note == "string" ? t.note : "",
		endsAt: typeof t.endsAt == "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.endsAt) ? t.endsAt : "",
		termFrom: typeof t.termFrom == "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.termFrom) ? t.termFrom : "",
		...nr(t.start),
		...tr(t.renewal)
	};
}
function tr(e) {
	if (typeof e != "object" || !e) return {};
	let t = e, n = (e) => typeof e == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e) ? e : "", r = (e, t) => typeof e == "string" ? e.slice(0, t) : "", i = (e) => Array.isArray(e) ? e.filter((e) => typeof e == "string" && e.trim() !== "").map((e) => e.slice(0, 160)).slice(0, 12) : [], a = (e) => typeof e == "number" && Number.isFinite(e) && e > 0 ? Math.round(e) : null, o = (e) => (Array.isArray(e) ? e : []).filter((e) => e && typeof e == "object" && typeof e.id == "string" && e.id !== "" && typeof e.name == "string" && e.name.trim() !== "").map((e) => ({
		id: e.id,
		name: e.name.slice(0, 40),
		amount: a(e.amount)
	})), s = n(t.from), c = n(t.end);
	return !s || !c || c < s ? {} : { renewal: {
		at: n(t.at),
		from: s,
		end: c,
		monthly: o(t.monthly).map((e) => ({
			...e,
			amount: e.amount ?? 0
		})).slice(0, 12),
		once: o(t.once).slice(0, 6),
		terms: r(t.terms, 120),
		words: r(t.words, 300),
		done: i(t.done),
		next: i(t.next)
	} };
}
function nr(e) {
	if (typeof e != "object" || !e) return {};
	let t = e, n = (e) => Array.isArray(e) ? e.filter((e) => typeof e == "string" && e !== "").slice(0, 60) : [];
	return typeof t.id != "string" || !/^[\w-]{3,80}$/.test(t.id) || typeof t.on != "string" || !/^\d{4}-\d{2}-\d{2}$/.test(t.on) ? {} : { start: {
		id: t.id,
		on: t.on,
		fees: n(t.fees),
		monthly: n(t.monthly),
		works: n(t.works),
		...t.more === !0 ? { more: !0 } : {},
		...t.offer === !0 ? { offer: !0 } : {}
	} };
}
var rr = [
	"manual",
	"businessRegistration",
	"corporateRegistry",
	"cretop",
	"financialStatements",
	"payrollRoster",
	"meeting",
	"certificate",
	"vatCertificate",
	"workRules",
	"incomeCertificate",
	"taxReturn",
	"creditReport",
	"articles",
	"idCard",
	"withholding",
	"vatReturn",
	"siteReport"
], ir = (e) => typeof e == "string" && rr.includes(e), ar = (e) => typeof e == "string" ? e : "", or = (e) => !!e && typeof e == "object" && typeof e.value == "string" && /^\d{4}-\d{2}-\d{2}$/.test(String(e.on));
function sr(e) {
	if (!e || typeof e != "object" || Array.isArray(e)) return {};
	let t = {};
	for (let [n, r] of Object.entries(e)) {
		if (!r || typeof r != "object") continue;
		let e = r.status === "confirmed" || r.status === "estimated" ? r.status : "entered";
		t[n] = {
			source: ir(r.source) ? r.source : "manual",
			status: e,
			asOf: ar(r.asOf),
			confirmedAt: ar(r.confirmedAt),
			updatedAt: ar(r.updatedAt),
			...Array.isArray(r.dismissed) ? { dismissed: r.dismissed.filter((e) => typeof e == "string") } : {},
			...r.byPerson === !0 ? { byPerson: !0 } : {},
			...or(r.was) ? { was: {
				value: r.was.value,
				on: r.was.on
			} } : {}
		};
	}
	return t;
}
function cr(e) {
	if (!e || typeof e != "object" || Array.isArray(e)) return {};
	let t = {};
	for (let [n, r] of Object.entries(e)) typeof r == "string" && r.trim() !== "" && (t[n] = r);
	return t;
}
var lr = [
	"ceo",
	"spouse",
	"child",
	"minor_child",
	"parent",
	"executive",
	"relative",
	"corp",
	"other"
];
function ur(e) {
	return Array.isArray(e) ? e.filter((e) => e && typeof e == "object").map((e, t) => {
		let n = (e) => {
			let t = typeof e == "number" ? e : Number(String(e ?? "").replace(/,/g, ""));
			return Number.isFinite(t) && t > 0 ? t : 0;
		};
		return {
			id: ar(e.id) || Jn("holder", t, e),
			name: ar(e.name),
			relation: lr.includes(e.relation) ? e.relation : "other",
			shares: Math.floor(n(e.shares)),
			acquirePrice: n(e.acquirePrice)
		};
	}) : [];
}
function dr(e) {
	return Array.isArray(e) ? e.filter((e) => e && typeof e == "object" && typeof e.key == "string" && typeof e.value == "string" && e.value.trim() !== "").map((e, t) => ({
		id: ar(e.id) || Jn("fact", t, e),
		key: e.key,
		value: e.value,
		source: ir(e.source) ? e.source : "manual",
		asOf: ar(e.asOf),
		ref: ar(e.ref),
		foundAt: ar(e.foundAt),
		...typeof e.label == "string" && e.label.trim() !== "" ? { label: e.label.trim() } : {},
		...p(e.group) ? { group: e.group } : {},
		...typeof e.note == "string" && e.note.trim() !== "" ? { note: e.note.trim().slice(0, 80) } : {}
	})) : [];
}
function fr(e) {
	return Array.isArray(e) ? e.map((e, t) => ({
		id: typeof e?.id == "string" && e.id !== "" ? e.id : Jn("field", t, e),
		group: p(e?.group) ? e.group : "identity",
		label: typeof e?.label == "string" ? e.label : "",
		value: typeof e?.value == "string" ? e.value : "",
		...typeof e?.auto == "string" && e.auto !== "" ? { auto: e.auto } : {},
		...Array.isArray(e?.autoFrom) && e.autoFrom.some((e) => typeof e == "string") ? { autoFrom: e.autoFrom.filter((e) => typeof e == "string" && e !== "") } : {}
	})).filter((e) => e.label.trim() !== "") : [];
}
function pr(e) {
	return Array.isArray(e) ? e.map((e, t) => ({
		id: typeof e?.id == "string" && e.id !== "" ? e.id : Jn("doc", t, e),
		key: typeof e?.key == "string" && e.key !== "" ? e.key : oe(),
		label: typeof e?.label == "string" ? e.label.trim() : "",
		validMonths: typeof e?.validMonths == "number" && Number.isFinite(e.validMonths) && e.validMonths > 0 ? Math.round(e.validMonths) : null,
		sensitive: e?.sensitive === !0
	})).filter((e) => e.label !== "") : [];
}
var mr = (e) => typeof e == "string" && l.includes(e);
function hr(e) {
	let t = e.conditionKind;
	return (t === "funding_executed" || t === "funding_50m" || t === "funding_100m" || t === "project_done" || t === "custom") && e.dueDate ? {
		...e,
		dueDate: ""
	} : e;
}
function gr(e) {
	if (Array.isArray(e.fees)) return e.fees.map((e, t) => hr({
		id: e.id || Jn("fee", t, e),
		serviceKey: e.serviceKey ?? null,
		kind: e.kind ?? "deposit",
		label: e.label ?? D[e.kind ?? "deposit"],
		amount: typeof e.amount == "number" ? e.amount : null,
		agentFee: typeof e.agentFee == "number" && Number.isFinite(e.agentFee) ? e.agentFee : null,
		agentName: typeof e.agentName == "string" ? e.agentName : "",
		agentPaidAt: typeof e.agentPaidAt == "string" ? e.agentPaidAt : null,
		dueDate: typeof e.dueDate == "string" ? e.dueDate : "",
		receivedAt: typeof e.receivedAt == "string" ? e.receivedAt : null,
		note: e.note ?? "",
		...mr(e.conditionKind) ? { conditionKind: e.conditionKind } : {},
		...typeof e.conditionText == "string" && e.conditionText.trim() !== "" ? { conditionText: e.conditionText.slice(0, 80) } : {},
		...typeof e.conditionMetAt == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.conditionMetAt) ? { conditionMetAt: e.conditionMetAt } : {},
		...typeof e.conditionFrom == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.conditionFrom) ? { conditionFrom: e.conditionFrom } : {},
		...typeof e.monthly == "string" && e.monthly !== "" ? { monthly: e.monthly.slice(0, 60) } : {},
		...typeof e.invoiceAt == "string" && /^(?:\d{4}-\d{2}-\d{2}|none)$/.test(e.invoiceAt) ? { invoiceAt: e.invoiceAt } : {},
		...e.invoiceVat === "excl" || e.invoiceVat === "incl" ? { invoiceVat: e.invoiceVat } : {},
		...typeof e.partOf == "string" && e.partOf !== "" ? { partOf: e.partOf.slice(0, 80) } : {},
		...typeof e.addedAt == "string" && /^\d{4}-\d{2}-\d{2}T/.test(e.addedAt) ? { addedAt: e.addedAt } : {},
		...((e) => e.length ? { refunds: e } : {})(k(e.refunds))
	}));
	let t = [], n = M();
	return (e.contractDepositAmount != null || e.contractDepositReceived) && t.push({
		id: "legacy-deposit",
		serviceKey: null,
		kind: "deposit",
		label: "계약금",
		amount: e.contractDepositAmount ?? null,
		agentFee: null,
		agentName: "",
		agentPaidAt: null,
		dueDate: "",
		receivedAt: e.contractDepositReceived ? n : null,
		note: ""
	}), (e.successFeeAmount != null || e.successFeeReceived) && t.push({
		id: "legacy-success",
		serviceKey: null,
		kind: "success",
		label: "성공보수",
		amount: e.successFeeAmount ?? null,
		agentFee: null,
		agentName: "",
		agentPaidAt: null,
		dueDate: "",
		receivedAt: e.successFeeReceived ? n : null,
		note: ""
	}), t;
}
function _r(e) {
	let t = (e?.note ?? "").trim(), n = /0\d{1,2}[\s.-]?\d{3,4}[\s.-]?\d{4}/.exec(t);
	return n ? n[0] : "";
}
function vr(e) {
	if (!e || typeof e != "object") return {};
	let t = {};
	for (let [n, r] of Object.entries(e).slice(-300)) {
		let e = r;
		!n || n.length > 400 || !e || e.a !== "yes" && e.a !== "no" || typeof e.at != "string" || (t[n] = {
			a: e.a,
			at: e.at
		});
	}
	return Object.keys(t).length ? { decided: t } : {};
}
function yr(e) {
	if (!e || typeof e != "object") return {};
	let t = e;
	return typeof t.value != "string" || t.value === "" ? {} : { was: {
		value: t.value.slice(0, 300),
		...ir(t.source) ? { source: t.source } : {},
		...t.status === "entered" || t.status === "confirmed" || t.status === "estimated" ? { status: t.status } : {},
		...typeof t.asOf == "string" ? { asOf: t.asOf.slice(0, 20) } : {}
	} };
}
function br(e) {
	if (!Array.isArray(e)) return {};
	let t = (e, t = 200) => typeof e == "string" ? e.slice(0, t) : "", n = (e, t, n) => Array.isArray(e) ? e.filter((e) => e && typeof e == "object").slice(0, t).map((e) => n(e)).filter((e) => e !== null) : [], r = [];
	for (let i of e.slice(0, 5)) {
		if (!i || typeof i != "object") continue;
		let e = i;
		if (typeof e.id != "string" || typeof e.at != "string") continue;
		let a = e.cretop && typeof e.cretop == "object" ? e.cretop : null, o = e.roster && typeof e.roster == "object" ? e.roster : null, s = (e) => typeof e == "number" && Number.isFinite(e) ? e : 0;
		r.push({
			id: e.id,
			at: e.at,
			files: s(e.files),
			placed: n(e.placed, 60, (e) => typeof e.fileName == "string" ? {
				fileName: t(e.fileName),
				label: t(e.label),
				other: e.other === !0,
				numbered: e.numbered === !0,
				...e.same === !0 ? { same: !0 } : {},
				...typeof e.key == "string" && e.key ? { key: t(e.key) } : {}
			} : null),
			entered: n(e.entered, 40, (e) => typeof e.key == "string" ? {
				key: t(e.key, 80),
				label: t(e.label, 80),
				display: t(e.display),
				...typeof e.value == "string" ? { value: t(e.value, 300) } : {},
				...yr(e.was),
				fileName: t(e.fileName)
			} : null),
			flagged: n(e.flagged, 40, (e) => typeof e.key == "string" ? {
				key: t(e.key, 80),
				label: t(e.label, 80),
				display: t(e.display),
				fileName: t(e.fileName),
				note: t(e.note)
			} : null),
			...a && typeof a.fileName == "string" ? { cretop: {
				fileName: t(a.fileName),
				filled: Array.isArray(a.filled) ? a.filled.filter((e) => typeof e == "string").slice(0, 20) : []
			} } : {},
			...o && typeof o.fileName == "string" ? { roster: {
				fileName: t(o.fileName),
				employees: s(o.employees),
				active: s(o.active),
				candidates: s(o.candidates),
				youthDeadlines: s(o.youthDeadlines)
			} } : {},
			warnings: Array.isArray(e.warnings) ? e.warnings.filter((e) => typeof e == "string").slice(0, 5).map((e) => e.slice(0, 300)) : [],
			...(() => {
				let r = n(e.failed, 30, (e) => typeof e.fileName == "string" ? {
					fileName: t(e.fileName),
					reason: t(e.reason, 120)
				} : null);
				return r.length ? { failed: r } : {};
			})()
		});
	}
	return r.length ? { docUploads: r } : {};
}
function xr(e) {
	if (!Array.isArray(e)) return {};
	let t = (e, t = 80) => typeof e == "string" ? e.slice(0, t) : "", n = [];
	for (let r of e.slice(0, 5)) {
		if (!r || typeof r != "object") continue;
		let e = r;
		if (typeof e.id != "string" || typeof e.at != "string") continue;
		let i = Array.isArray(e.lines) ? e.lines.filter((e) => !!e && typeof e == "object" && typeof e.key == "string").slice(0, 30).map((e) => ({
			key: t(e.key),
			label: t(e.label),
			tone: t(e.tone, 10),
			pick: e.pick === !0
		})) : [], a = Array.isArray(e.requests) ? e.requests.filter((e) => typeof e == "string").slice(0, 30).map((e) => e.slice(0, 80)) : [];
		n.push({
			id: e.id,
			at: e.at,
			how: e.how === "kakao" ? "kakao" : "print",
			lines: i,
			requests: a
		});
	}
	return n.length ? { diagnosisGiven: n } : {};
}
function Sr(e) {
	if (!e || typeof e != "object") return {};
	let t = e, n = (e) => typeof e == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e) ? e : "", r = {};
	n(t.lastContactAt) && (r.lastContactAt = n(t.lastContactAt)), n(t.snoozeUntil) && (r.snoozeUntil = n(t.snoozeUntil));
	let i = Object.entries(t.said && typeof t.said == "object" ? t.said : {}).filter(([e, t]) => e.length <= 120 && n(t)).slice(-40);
	return i.length && (r.said = Object.fromEntries(i)), Object.keys(r).length ? { care: r } : {};
}
function Cr(e) {
	if (!e || typeof e != "object") return {};
	let t = e;
	if (typeof t.at != "string" || !t.at) return {};
	let n = typeof t.requestedBy == "string" ? t.requestedBy.trim().slice(0, 40) : "";
	return { provisional: {
		at: t.at,
		from: "marketing",
		...n ? { requestedBy: n } : {}
	} };
}
function wr(e) {
	let t = re(), n = pr(e.customDocuments), r = Qn();
	if (e.documents && typeof e.documents == "object") {
		let t = e.documents, i = /* @__PURE__ */ new Set([
			...T.map((e) => e.key),
			...Object.keys(t).filter((e) => w.includes(e)),
			...n.map((e) => e.key),
			...Object.keys(t).filter(c)
		]);
		for (let e of i) {
			let n = t[e];
			r[e] ??= Zn(), n && (r[e] = {
				...r[e],
				...n
			}, r[e].fileName && !r[e].received && (r[e] = {
				...r[e],
				received: !0
			}));
		}
	} else for (let e of n) r[e.key] ??= Zn();
	let i = e.createdAt || t;
	return {
		id: e.id ?? te(),
		workspaceId: e.workspaceId ?? null,
		companyName: e.companyName ?? "",
		contactName: e.contactName ?? "",
		contactPhone: e.contactPhone || (e.legacyPhoneMoved ? "" : _r(r.representativePhone)),
		legacyPhoneMoved: !0,
		contactEmail: e.contactEmail ?? "",
		businessNumber: e.businessNumber ?? "",
		corporateNumber: e.corporateNumber ?? "",
		businessAddress: e.businessAddress ?? "",
		industry: e.industry ?? "",
		representativeName: e.representativeName ?? "",
		representativeBirth: e.representativeBirth ?? "",
		representativeGender: e.representativeGender === "male" || e.representativeGender === "female" ? e.representativeGender : "",
		employeeCount: e.employeeCount ?? "",
		shareholders: e.shareholders ?? "",
		establishedAt: e.establishedAt ?? "",
		businessCategory: e.businessCategory ?? "",
		businessItem: e.businessItem ?? "",
		businessItemsExtra: e.businessItemsExtra ?? "",
		contactTitle: e.contactTitle ?? "",
		companyPhone: e.companyPhone ?? "",
		homepage: e.homepage ?? "",
		status: e.status ?? "active",
		nextAction: e.nextAction ?? "",
		nextActionDueDate: e.nextActionDueDate ?? "",
		notes: e.notes ?? "",
		services: $n(e),
		documents: r,
		contract: er(e.contract),
		customFields: fr(e.customFields),
		factMeta: sr(e.factMeta),
		factValues: cr(e.factValues),
		factInbox: dr(e.factInbox),
		shareholderRegister: ur(e.shareholderRegister),
		taxProfile: cr(e.taxProfile),
		customDocuments: n,
		fees: gr(e),
		notes_list: Array.isArray(e.notes_list) ? e.notes_list.map((e, t) => ({
			id: e.id || Jn("note", t, e),
			text: typeof e.text == "string" ? e.text : "",
			pinned: e.pinned === !0,
			createdAt: e.createdAt ?? i,
			updatedAt: e.updatedAt ?? i
		})) : [],
		fundingApplications: Array.isArray(e.fundingApplications) ? e.fundingApplications.map((e, t) => ({
			id: e.id || Jn("apply", t, e),
			programName: e.programName ?? "",
			institution: e.institution ?? "",
			status: e.status ?? "watching",
			applyDueDate: e.applyDueDate ?? "",
			submittedAt: e.submittedAt ?? null,
			resultAt: e.resultAt ?? null,
			requestedAmount: typeof e.requestedAmount == "number" ? e.requestedAmount : null,
			approvedAmount: typeof e.approvedAmount == "number" ? e.approvedAmount : null,
			...typeof e.executedAmount == "number" && Number.isFinite(e.executedAmount) && e.executedAmount > 0 ? { executedAmount: e.executedAmount } : {},
			...typeof e.executedAt == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.executedAt) ? { executedAt: e.executedAt } : {},
			...Ot(e.moreDeposits).length ? { moreDeposits: Ot(e.moreDeposits) } : {},
			...typeof e.noticeId == "string" && e.noticeId ? { noticeId: e.noticeId.slice(0, 80) } : {},
			...typeof e.noticeUrl == "string" && /^https?:\/\//.test(e.noticeUrl) ? { noticeUrl: e.noticeUrl.slice(0, 500) } : {},
			...e.fund && (e.fund.org === "kosme" || e.fund.org === "semas") && typeof e.fund.key == "string" && Number.isInteger(e.fund.year) ? { fund: {
				org: e.fund.org,
				key: e.fund.key.slice(0, 40),
				year: e.fund.year
			} } : {},
			...typeof e.applyOpenDate == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.applyOpenDate) ? { applyOpenDate: e.applyOpenDate } : {},
			...qn(e.after),
			...typeof e.applyDueTime == "string" && /^\d{2}:\d{2}$/.test(e.applyDueTime) ? { applyDueTime: e.applyDueTime } : {},
			...typeof e.resultDueDate == "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.resultDueDate) ? { resultDueDate: e.resultDueDate } : {},
			...typeof e.successFeeId == "string" && e.successFeeId ? { successFeeId: e.successFeeId } : {},
			...Array.isArray(e.newsPosted) ? { newsPosted: e.newsPosted.filter((e) => e === "submitted" || e === "selected" || e === "rejected") } : {},
			...Array.isArray(e.rejectReasons) && e.rejectReasons.some((e) => e === "score" || e === "eligibility" || e === "plan" || e === "docs") ? { rejectReasons: [...new Set(e.rejectReasons.filter((e) => e === "score" || e === "eligibility" || e === "plan" || e === "docs"))] } : {},
			...typeof e.rejectNote == "string" && e.rejectNote.trim() ? { rejectNote: e.rejectNote.trim().slice(0, 200) } : {},
			...e.retryPlan === "retry" || e.retryPlan === "skip" ? { retryPlan: e.retryPlan } : {},
			...typeof e.retryOf == "string" && e.retryOf ? { retryOf: e.retryOf.slice(0, 80) } : {},
			...Array.isArray(e.docs) ? { docs: e.docs.filter((e) => e && typeof e.label == "string" && e.label.trim()).slice(0, 30).map((e) => ({
				label: e.label.trim().slice(0, 60),
				done: e.done === !0
			})) } : {},
			note: e.note ?? "",
			createdAt: e.createdAt ?? i,
			updatedAt: e.updatedAt ?? i
		})) : [],
		toolResults: Er(e.toolResults),
		sales: Ye(e.sales),
		activity: Array.isArray(e.activity) ? e.activity.filter((e) => e && typeof e.text == "string" && typeof e.at == "string").map((e, t) => ({
			id: e.id || Jn("act", t, e),
			kind: e.kind ?? "profile",
			text: e.text,
			serviceKey: e.serviceKey ?? null,
			at: e.at,
			...Qt(e.sent)
		})).slice(0, 200) : [],
		...Sr(e.care),
		...vr(e.decided),
		...br(e.docUploads),
		...xr(e.diagnosisGiven),
		...Yt(e.docRequests),
		...$t(e.notices),
		...Ct(e.uploadHint),
		...Array.isArray(e.docNames) && e.docNames.some((e) => typeof e == "string" && e.trim()) ? { docNames: e.docNames.filter((e) => typeof e == "string" && e.trim() !== "").slice(0, 10).map((e) => e.slice(0, 60)) } : {},
		...rn(e.apptGo),
		...Wn(e.caseConsent),
		...on(e.reviews),
		...mn(e.hirePlans),
		...wn(e.handed),
		...Pn(e.yearGoals),
		...typeof e.peerCode == "string" && /^(?:ALL|[A-Z]\d{0,2}(?:-\d{2})?)$/.test(e.peerCode) ? { peerCode: e.peerCode } : {},
		...e.portalInvite && typeof e.portalInvite == "object" && /^\d{4}-\d{2}-\d{2}$/.test(String(e.portalInvite.at ?? "")) ? { portalInvite: { at: String(e.portalInvite.at) } } : {},
		...e.clientType === "consultant" ? { clientType: "consultant" } : {},
		...Cr(e.provisional),
		archivedAt: typeof e.archivedAt == "string" ? e.archivedAt : null,
		createdAt: e.createdAt ?? t,
		updatedAt: e.updatedAt ?? t
	};
}
function Tr(e) {
	if (!Array.isArray(e)) return [];
	let t = [];
	for (let n of e) {
		if (!n || typeof n != "object") continue;
		let e = n;
		typeof e.date != "string" || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || t.push({
			date: e.date,
			title: typeof e.title == "string" && e.title ? e.title : "기한",
			note: typeof e.note == "string" ? e.note : "",
			...e.todo === !0 ? { todo: !0 } : {},
			...e.hard === !0 ? { hard: !0 } : {},
			...e.done === !0 ? { done: !0 } : {}
		});
	}
	return t.slice(0, 24);
}
function Er(e) {
	if (!Array.isArray(e)) return [];
	let t = [];
	for (let n of e) {
		if (!n || typeof n != "object") continue;
		let e = n;
		typeof e.toolKey != "string" || !e.toolKey || t.push({
			id: typeof e.id == "string" && e.id ? e.id : Jn("tool", t.length, e),
			toolKey: e.toolKey,
			title: typeof e.title == "string" ? e.title : e.toolKey,
			verdict: typeof e.verdict == "string" ? e.verdict : null,
			verdictLabel: typeof e.verdictLabel == "string" ? e.verdictLabel : "",
			summary: typeof e.summary == "string" ? e.summary : "",
			data: e.data ?? null,
			deadlines: Tr(e.deadlines),
			createdAt: typeof e.createdAt == "string" ? e.createdAt : re(),
			publishedUpdateId: typeof e.publishedUpdateId == "string" ? e.publishedUpdateId : null,
			...Dr(e.openPath) ? { openPath: Dr(e.openPath) } : {}
		});
	}
	return t;
}
function Dr(e) {
	return typeof e == "string" && /^\/(tools\/[\w\-/]*|assistant)(\?[\w\-=&%.]*)?$/.test(e) ? e : "";
}
//#endregion
//#region src/services/duruRule.ts
var Or = [{
	year: 2026,
	pension: 80,
	employ: 80,
	wageUnder: 27e5,
	doc: "2026년 두루누리 사회보험료 지원 공고"
}, {
	year: 2027,
	pension: 60,
	employ: null,
	wageUnder: 27e5,
	doc: "국민연금공단 공지 — 2027년 두루누리 지원제도 변경 안내(2026.12.22)"
}];
function kr(e) {
	let t = Number(String(e || "").slice(0, 4)) || 0, n = Or[0];
	for (let e of Or) e.year <= t && (n = e);
	return n;
}
//#endregion
//#region src/lib/josa.ts
var Ar = {
	0: !0,
	1: !0,
	2: !1,
	3: !0,
	4: !1,
	5: !1,
	6: !0,
	7: !0,
	8: !0,
	9: !1
}, jr = /* @__PURE__ */ new Set([
	"l",
	"m",
	"n",
	"r"
]);
function Mr(e) {
	let t = e.trimEnd();
	for (let e = ""; e !== t;) e = t, t = t.replace(/[\s\]}'"’”·.,!?]+$/u, "").replace(/(?<=\S)\s*\([^()]{2,}\)$/u, "");
	t = t.replace(/[\s)\]}'"’”·.,!?]+$/u, "");
	let n = t.slice(-1);
	if (!n) return null;
	let r = n.charCodeAt(0);
	if (r >= 44032 && r <= 55203) {
		let e = (r - 44032) % 28;
		return e === 0 ? "none" : e === 8 ? "rieul" : "some";
	}
	return n in Ar ? n === "1" || n === "7" || n === "8" ? "rieul" : Ar[n] ? "some" : "none" : /[a-z]/i.test(n) ? jr.has(n.toLowerCase()) ? n.toLowerCase() === "l" || n.toLowerCase() === "r" ? "rieul" : "some" : "none" : null;
}
function Nr(e, t) {
	let [n, r] = t.split("/"), i = Mr(e);
	return t === "으로/로" ? i === "some" ? n : r : i === "some" || i === "rieul" ? n : r;
}
function P(e, t) {
	return `${e}${Nr(e, t)}`;
}
//#endregion
//#region src/services/keepRead.ts
var Pr = (e, t, n) => {
	let r = new Date(Date.UTC(e, t - 1, n));
	return r.getUTCFullYear() === e && r.getUTCMonth() === t - 1 && r.getUTCDate() === n ? r.toISOString().slice(0, 10) : "";
}, Fr = /(^|[^\d.-])((?:19|20)\d{2}|[1-4]\d(?=\s*[./년]))\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})(?!\d)(?:\s*일(?!반)|\.(?!\d))?/g, Ir = /^\s*\)?\s*(?:[~∼～〜–—→-]|부터|에서|to)\s*\(?\s*['’]?$/i, Lr = "(?:서류|접수|제출|신청|준비|보완|심사|심의|내기|납부|받기로|받을|완료|작성|회신|연락)", Rr = RegExp(`^\\s*\\(?\\s*(?:까지(?!\\s*${Lr})|에?\\s*만료(?!\\s*(?:일|전|되기))|에\\s*끝)`), zr = RegExp(`^\\s*까지\\s*${Lr}`), Br = "\\s*(?:은|는|이|:|：|=|\\(|\\s)?\\s*$", Vr = [
	["until", /(?:expir(?:y|es?|ation)|valid\s*(?:until|to|thru))(?:\s*date)?\s*[:：]?\s*$/i],
	["issued", /(?:issued?|initial|approval)(?:\s*(?:date|approval|certification))?\s*[:：]?\s*$/i],
	["until", RegExp(`(?:만\\s*료\\s*(?:예\\s*정\\s*)?일?\\s*자?|유\\s*효(?:\\s*(?:기\\s*간|기\\s*한))?|종\\s*료\\s*일|끝나는\\s*날)${Br}`)],
	["filed", /출원\s*번호\s*\(\s*일자\s*\)[^가-힣]*$/],
	["reg", /등록\s*번호\s*\(\s*일자\s*\)[^가-힣]*$/],
	["reg", RegExp(`등\\s*록\\s*(?:연월)?\\s*일?\\s*자?${Br}`)],
	["filed", RegExp(`출\\s*원\\s*(?:연월)?\\s*일?\\s*자?${Br}`)],
	["issued", RegExp(`(?:발급|확인|인증|발행|교부|취득|심사|인정|지정|갱신)\\s*(?:연월)?\\s*일?\\s*자?${Br}`)]
], Hr = /(?:사업자|공장|법인|이전|변경|연구소)\s*등\s*록\s*(?:연월)?\s*일?\s*자?[\s:：]*$/, Ur = [
	["reg", /^\s*[()]?\s*(?:에\s*)?(?:설정\s*)?등록(?!\s*(?:증|번호|원부|만료|예정|신청|료|일|결정|연월일|공고))/],
	["filed", /^\s*[()]?\s*(?:에\s*)?출원(?!\s*(?:번호|예정|인|일|공고))/],
	["issued", /^\s*\)?\s*(?:에\s*)?(?:발급|취득|인증|확인|받음|교부)/]
], Wr = /(출\s*원|등\s*록|만\s*료|발\s*급|확\s*인)\s*(?:연월)?\s*일\s*자?/g, Gr = {
	출원: "filed",
	등록: "reg",
	만료: "until",
	발급: "issued",
	확인: "issued"
};
function Kr(e) {
	let t = e.replace(/([./년월]\s?\d{1,2}[.일]?)-(?=(?:19|20)\d{2}\s*[./년])/g, "$1~"), n = [];
	for (let e of t.matchAll(Fr)) {
		let t = Pr(Number(e[2]) + (e[2].length === 2 ? 2e3 : 0), Number(e[3]), Number(e[4]));
		t && n.push({
			date: t,
			from: e.index + e[1].length,
			to: e.index + e[0].length,
			role: ""
		});
	}
	let r = (e) => t.slice(e ? n[e - 1].to : 0, n[e].from), i = (e) => t.slice(n[e].to, n[e + 1]?.from);
	for (let e = 0; e < n.length; e += 1) {
		let t = n[e];
		if (t.role) continue;
		let a = r(e), o = i(e), s = [...a.matchAll(Wr)], c = s[s.length - 1], l = s[s.length - 2];
		if (c && l && /^\s*$/.test(a.slice(c.index + c[0].length)) && /^[\s|·/]*$/.test(a.slice(l.index + l[0].length, c.index))) {
			n[e + 1] && /^[\s|·/]*$/.test(o) && (t.role = Gr[l[1].replace(/\s/g, "")], n[e + 1].role = Gr[c[1].replace(/\s/g, "")]);
			continue;
		}
		if (n[e + 1] && Ir.test(o)) {
			t.role = "start", n[e + 1].role = zr.test(i(e + 1)) ? "" : "until";
			continue;
		}
		/연차료[^\d]{0,6}$/.test(a) && /^\s*(?:분\s*)?까지/.test(o) ? t.role = "paid" : /^\s*(?:부터|[~∼～〜])/.test(o) ? t.role = "start" : /(?:^|[\s(:：])[~∼～〜]\s*$/.test(a) || Rr.test(o) ? t.role = "until" : zr.test(o) ? t.role = "" : /(?:10|20|30|40|41|45)-\d{7}(?:-\d{4})?\s*(?:호\s*)?\(\s*$/.test(a) && /^\s*\.?\s*(?:\)|$)/.test(o) ? t.role = "reg" : Hr.test(a) ? t.role = "" : t.role = Vr.find(([, e]) => e.test(a))?.[0] ?? Ur.find(([, e]) => e.test(o))?.[0] ?? "";
	}
	return n;
}
var qr = /(^|[^\d-])((?:10|20|30|40|41|45)-\d{7})(?:-\d{4}|(?:-\d{2}){1,3})?(?![\d-])/g, Jr = (e) => e.replace(/[‐‑‒–—－]/g, (t, n) => /\d/.test(e.slice(0, n).trimEnd().slice(-1)) && /\d/.test(e.slice(n + 1).trimStart()[0] ?? "") ? "-" : t).replace(/(^|[^\d-])(\d{2})\s*-\s*(?=\d{7}(?!\d))/g, "$1$2-").replace(/(^|[^\d-])(\d{2})\s*-\s*(\d{4})\s*-\s*(?=\d{7}(?!\d))/g, "$1$2-$3-").replace(Yr, "$1$2-$3").replace(/(^|[^\d-])(10|20|30|40|41|45)((?!19\d\d|20[0-3]\d)\d{7})0000(?!\d)/g, "$1$2-$3"), Yr = /((?:등록|특허|상표|디자인)\s*번호\s*(?:\(\s*일자\s*\))?\s*[:：]?\s*(?:제\s*)?)(10|20|30|40|41|45)(\d{7})(?:\d{4}|\d{6})?(?!\d)/g;
function Xr(e) {
	let t = [];
	for (let n of e.matchAll(qr)) t.some((e) => e.no === n[2]) || t.push({
		no: n[2],
		from: n.index + n[1].length,
		to: n.index + n[0].length
	});
	return t;
}
var Zr = /둘\s*다|셋\s*다|모두|전부|공통|통합|(?:^|[\s(])각각?(?=\s|$)/;
function Qr(e) {
	let t = Xr(e);
	if (t.length < 2) return [{
		no: t[0]?.no ?? "",
		text: e
	}];
	let n = Kr(e), r = (e) => /^(?:\s|[,·/;]|제|호|-\d{2,4})*$/.test(e), i = (t) => t.every((n, i) => i === 0 || r(e.slice(t[i - 1].to, n.from)));
	if (n.length === 1 && n[0].role === "reg" && Zr.test(e)) return t.map((e) => ({
		no: e.no,
		text: `등록번호 ${e.no} · 등록일 ${n[0].date}`
	}));
	if (n.length === t.length && i(t) && i(n) && n[0].role === "reg") return t.map((e, t) => ({
		no: e.no,
		text: `등록번호 ${e.no} · 등록일 ${n[t].date}`
	}));
	let a = [], o = 0, s = 0;
	for (let t = 0; t < e.length; t += 1) {
		let n = e[t];
		n === "(" ? s += 1 : n === ")" ? s = Math.max(0, s - 1) : !s && (",;\n".includes(n) || n === "/" && e[t - 1] === " " && e[t + 1] === " ") && (a.push({
			from: o,
			to: t
		}), o = t + 1);
	}
	a.push({
		from: o,
		to: e.length
	});
	let c = (e) => t.filter((t) => t.from >= e.from && t.from < e.to);
	if (a.length > 1 && a.every((e) => c(e).length <= 1)) {
		let t = [];
		for (let n of a) {
			let r = c(n)[0]?.no;
			r ? t.push({
				no: r,
				text: e.slice(n.from, n.to)
			}) : t.length && (t[t.length - 1].text += `,${e.slice(n.from, n.to)}`);
		}
		return t;
	}
	let l = n.length > 0 && n[0].from < t[0].from;
	return t.map((n, r) => ({
		no: n.no,
		text: l ? e.slice(r ? t[r - 1].to : 0, n.to) : e.slice(r ? n.from : 0, t[r + 1]?.from ?? e.length)
	}));
}
var $r = (e) => e.split("※")[0];
function ei(e, t = Kr(e)) {
	let n = [];
	for (let r = 0; r < e.length; r += 1) {
		let i = e[r];
		!"·,;\n()|[]/".includes(i) || t.some((e) => r >= e.from && r < e.to) || i === "/" && /\d/.test(e[r - 1] ?? "") && /\d/.test(e[r + 1] ?? "") || n.push(r);
	}
	let r = [], i = 0;
	for (let a of [...n, e.length]) {
		let n = t.filter((e) => e.from >= i && e.from < a), o = "", s = i;
		for (let t of n) o += `${e.slice(s, t.from)} `, s = t.to;
		o += e.slice(Math.min(s, a), a), (o.trim() || n.length) && r.push({
			from: i,
			to: a,
			text: e.slice(i, a),
			dates: n,
			words: o
		}), i = a + 1;
	}
	return r;
}
var ti = "(?:과장|부장|대리|팀장|이사|차장|실장|대표|주임|사원|변리사|님)", ni = new RegExp([
	"유\\s*효\\s*(?:기\\s*간|기\\s*한|함)?",
	"만\\s*료\\s*(?:예\\s*정\\s*)?(?:일\\s*자?)?",
	"까지",
	"부터",
	"에서",
	"기간",
	"기한",
	"종료\\s*일?",
	"존속",
	"끝나는\\s*날",
	"(?:확인|인증|발급|지정|인정)\\s*(?:일\\s*자?|번호|기관|서)?",
	"취득\\s*일?",
	"(?:설정\\s*)?등록\\s*(?:연월일|일\\s*자?|번호|증|원부|권)?",
	"출원\\s*(?:연월일|일\\s*자?|번호)",
	"(?:갱신|연장|재\\s*확인|재\\s*인증)\\s*(?:완료|함|했음|됨|일|받음|본)",
	"완료",
	"받(?:음|았음|았어요|았습니다)",
	"(?:보유|유지|사용)\\s*중?",
	"있(?:음|어요|습니다|다)",
	"둘\\s*다",
	"셋\\s*다",
	"모두",
	"전부",
	"공통",
	"통합",
	"각각?",
	"최초",
	"이전",
	"새",
	"짜리",
	"(?:갱신|연장|재\\s*확인|재\\s*인증)\\s*등록",
	"KS\\s*Q",
	"(?:certificate|cert|registration)\\.?",
	"\\bno\\b\\.?",
	"(?:initial|first|current|original|approval|issued?|expiry|expires?|expiration|valid(?:ity)?|effective)",
	"\\b(?:date|until|from|to|of)\\b",
	"현재",
	"지금",
	"기준",
	"최신",
	"정상",
	"등급",
	"혁신\\s*성장",
	"연구\\s*개발",
	"벤처\\s*투자",
	"투자",
	"예비",
	"일반",
	"유형",
	"기술",
	"경영",
	"혁신",
	"품질",
	"환경",
	"안전\\s*보건",
	"시스템",
	"중소\\s*기업",
	"기업",
	"증명서?",
	"증서",
	"공고\\s*일",
	"공개\\s*(?:일|번호)",
	"특허권자?",
	"상표권자?",
	"발명",
	`담당자?\\s*[:：]?\\s*(?:[가-힣]{2,4}\\s*${ti}|[가-힣]{1,2}${ti}|[가-힣]{2,3}(?=\\s|$))`,
	"기술보증기금",
	"기보",
	"벤처기업협회",
	"협회",
	"D-?day",
	"(?:^|\\s)[A-Ca-c]{1,3}(?=\\s|$|등급)",
	"[제호년월일건총형서증]"
].join("|"), "gi"), ri = /(^|\s)(?:은|는|이|가|에|도|만|의|로|부로|으로|을|를|임|됨|함|및|와|과|요|간|분|유|예|네|o|v)(?=\s|$)/gi, ii = (e, t) => !/[가-힣A-Za-z]/.test(t(e).replace(ni, " ").replace(ri, " ").replace(ri, " ")), ai = /않|반납|해지|상실|준비|예정|계획|검토|희망|관심|신청|접수|심사|진행\s*중|출원\s*(?:중|만|함|했|한|서)|포기|양도|매각|소멸|말소|취소|무효|거절|반려|탈락|떨어|불합격|실패|미\s*(?:보유|취득|인증|등록)|없|아니|(?:^|[^\d])0\s*건|^\s*[xX×-]\s*$|만료|끝|안\s*(?:함|받)|컨설팅/, oi = /있|보유|등록|인증|확인|취득|유효|받|유지|등급|유형|혁신\s*성장|연구\s*개발|투자|예비|^\s*(?:유|예|네|o|O|○|✓|v|V)\s*$|(?:^|[^\d])[1-9]\d{0,2}\s*건|^\s*[A-C]{1,3}\s*$/, si = /있[음다어고으는]|보유|유지|만\s*료|끝|갱신|취득|받았|까지/, ci = /(?:^|[^발])명의|아님|아니|실시권|실시\s*계약|외주/, li = /심사|교육|사업|과제|계약|컨설팅|접수|신청|모집|협약|지원|수행|용역|감면|보험|보증|대출|할인/, ui = (e, t) => Date.parse(t) - Date.parse(e) >= 300 * 864e5, di = /(?:19|20)?\d{2}\s*[년./-]\s*\d{1,2}\s*월?\s*(?:까지|말|만료)/, fi = (e, t) => {
	let n = /* @__PURE__ */ new Date(`${Number(e.slice(0, 4)) + t}${e.slice(4)}T00:00:00Z`);
	return Number.isNaN(n.getTime()) ? "" : (/* @__PURE__ */ new Date(n.getTime() - 864e5)).toISOString().slice(0, 10);
};
function pi(e, t, n = !1, r = "") {
	let i = $r(e), a = Kr(i), o = [], s = [], c = [], l = !1, u = !1, d = "";
	for (let e of ei(i, a)) {
		let r = ii(e.words, t), a = ai.test(t(e.words).replace(/만\s*료\s*(?:예\s*정\s*)?일?|유\s*효\s*기\s*간|심사\s*일/g, (t) => e.dates.length ? "" : t));
		for (let t of e.dates) {
			let n = t.role === "start" ? /^\s*(?:부터)?\s*(\d)\s*년(?:간|동안)?/.exec(i.slice(t.to)) : null, d = t.role === "until" ? e.dates.find((e) => e.role === "start" && e.to <= t.from) : void 0;
			n && r ? o.push(fi(t.date, Number(n[1]))) : t.role === "until" && !u && r ? o.push(t.date) : t.role === "until" && !u && d && ui(d.date, t.date) && !li.test(e.words) && !a ? s.push({
				from: d.date,
				to: t.date
			}) : (t.role === "until" || !t.role && r) && (l = !0, !t.role && !u && !/발급|취득|심사|등록|출원/.test(e.words) && c.push(t.date));
		}
		di.test(e.words) && !e.dates.length && (l = !0), a && /만\s*료|끝|종\s*료|지\s*남/.test(e.words) && (e.dates.length || /\d/.test(t(e.words))) && (l = !0), d || (r && (oi.test(e.words) || n && !e.dates.length || e.dates.some((e) => e.role === "issued" || e.role === "start")) && !(/만\s*료|끝/.test(e.words) && !e.dates.length) ? d = "held" : a && !e.dates.some((e) => e.role === "until") && (d = "not")), a && !r && (u = !0);
	}
	let f = r ? [...new Set(c)].filter((e) => e > r) : [], p = [...s].sort((e, t) => e.to.localeCompare(t.to)), m = p.every((e, t) => t === 0 || e.to === p[t - 1].to && e.from === p[t - 1].from || e.from >= p[t - 1].to), h = a.length === 1 && !["until", "start"].includes(a[0].role) ? /(발급|확인|인증|취득|그\s*날)\s*일?\s*로?\s*부터\s*(\d)\s*년/.exec(i) : null;
	h && (/그/.test(h[1]) || i.indexOf(h[1]) < h.index) && o.push(fi(a[0].date, Number(h[2])));
	let g = [...o.filter(Boolean), ...p.length && m ? [p[p.length - 1].to] : []].sort().pop() ?? (!p.length && f.length === 1 ? f[0] : "");
	if (g) return {
		until: g,
		held: !0,
		ask: !1
	};
	if (l || p.length) return {
		until: "",
		held: !0,
		ask: !0
	};
	if (d === "held") return {
		until: "",
		held: !0,
		ask: !1
	};
	let _ = d === "not" && /있음|있다|유지|보유\s*중/.test(i) && !/않|없/.test(i) || d === "" && (a.length > 0 || /(?:19|20)\d{2}/.test(i) || si.test(i));
	return {
		until: "",
		held: _,
		ask: _
	};
}
var mi = /(?:소멸|포기|말소|반납)\s*(?:됨|함|했음|했다|되었음|됐음|됐다고?\s*함?)\s*$|^(?:은|는)?\s*(?:권리\s*)?(?:연차료\s*(?:미납|안\s*냄)(?:으로)?\s*)?(?:권리\s*)?(?:소멸|포기|말소|무효|취소|양도|매각|거절|반려)\s*(?:됨|함|했음|되었음|결정|확정|완료|등록)?$|(?:에게|한테)\s*(?:양도|매각|이전|넘)/;
function hi(e, t, n, r = !1, i = "", a = !1) {
	let o = $r(e), s = Kr(o), c = (e) => [...new Set(s.filter((t) => t.role === e).map((e) => e.date))].sort(), l = ei(o, s), u = {
		reg: "",
		filed: "",
		paid: "",
		until: "",
		held: !1,
		ask: !1
	};
	if (l.some((e) => mi.test(e.words.replace(/[\d-]/g, "").replace(/\s+/g, " ").trim()))) return u;
	let d = c("reg"), f = [...new Set(l.filter((e) => ii(e.words, n)).flatMap((e) => e.dates.filter((e) => e.role === "until").map((e) => e.date)))].sort().pop() ?? "", p = {
		filed: c("filed")[0] ?? "",
		paid: c("paid").pop() ?? "",
		until: f
	};
	if (ci.test(o) && (d.length || f || t)) return {
		...p,
		reg: "",
		until: "",
		held: !0,
		ask: !0
	};
	if (d.length === 1) return {
		...p,
		reg: d[0],
		held: !0,
		ask: !1
	};
	if (d.length > 1) return {
		...p,
		reg: "",
		held: !0,
		ask: !0
	};
	if (f) return {
		...p,
		reg: "",
		held: !0,
		ask: !1
	};
	let m = a && i && s.length === 1 && !s[0].role && s[0].date > i && l.every((e) => ii(e.words, n)) ? s[0].date : "";
	if (m) return {
		...p,
		reg: "",
		until: m,
		held: !0,
		ask: !1
	};
	if (t) return {
		...p,
		reg: "",
		held: !0,
		ask: !1
	};
	for (let e of l) {
		if (ii(e.words, n) && (r || oi.test(e.words)) && !/(?:^|[^\d])0\s*건/.test(e.words) && !e.dates.length) return {
			...p,
			reg: "",
			held: !0,
			ask: !1
		};
		if (ai.test(e.words)) return u;
	}
	return !p.filed && (s.some((e) => e.role === "until" || !e.role && l.every((e) => ii(e.words, n))) || si.test(o)) ? {
		...p,
		reg: "",
		held: !0,
		ask: !0
	} : u;
}
//#endregion
//#region src/services/customerFacts.ts
var gi = [
	{
		key: "companyName",
		label: "회사명",
		group: "company",
		kind: "text",
		field: "companyName",
		hard: !0
	},
	{
		key: "businessNumber",
		label: "사업자등록번호",
		group: "company",
		kind: "text",
		field: "businessNumber",
		hard: !0
	},
	{
		key: "corporateNumber",
		label: "법인등록번호",
		group: "company",
		kind: "text",
		field: "corporateNumber",
		hard: !0
	},
	{
		key: "representativeName",
		label: "대표자",
		group: "company",
		kind: "text",
		field: "representativeName",
		hard: !0
	},
	{
		key: "representativeBirth",
		label: "대표 생년월일",
		group: "company",
		kind: "date",
		field: "representativeBirth"
	},
	{
		key: "establishedAt",
		label: "설립일",
		group: "company",
		kind: "date",
		field: "establishedAt",
		hard: !0
	},
	{
		key: "businessAddress",
		label: "주소",
		group: "company",
		kind: "text",
		field: "businessAddress",
		hard: !0
	},
	{
		key: "businessCategory",
		label: "업태",
		group: "company",
		kind: "text",
		field: "businessCategory"
	},
	{
		key: "businessItem",
		label: "종목",
		group: "company",
		kind: "text",
		field: "businessItem"
	},
	{
		key: "employeeCount",
		label: "직원 수",
		group: "company",
		kind: "count",
		field: "employeeCount",
		hard: !0
	},
	{
		key: "revenue",
		label: "매출",
		group: "finance",
		kind: "won",
		hard: !0
	},
	{
		key: "operatingProfit",
		label: "영업이익",
		group: "finance",
		kind: "won"
	},
	{
		key: "netIncome",
		label: "순이익",
		group: "finance",
		kind: "won"
	},
	{
		key: "totalAssets",
		label: "자산",
		group: "finance",
		kind: "won"
	},
	{
		key: "totalLiabilities",
		label: "부채",
		group: "finance",
		kind: "won"
	},
	{
		key: "expectedRevenue",
		label: "올해 예상 매출",
		group: "finance",
		kind: "won",
		defaultStatus: "estimated"
	},
	{
		key: "mainCustomers",
		label: "주요 거래처",
		group: "growth",
		kind: "text"
	},
	{
		key: "certifications",
		label: "보유 인증",
		group: "growth",
		kind: "text"
	},
	{
		key: "patents",
		label: "특허",
		group: "growth",
		kind: "text"
	},
	{
		key: "researchLab",
		label: "연구소",
		group: "growth",
		kind: "text"
	}
];
function _i(e) {
	return gi.find((t) => t.key === e);
}
var vi = {
	manual: "직접 적음",
	businessRegistration: "사업자등록증",
	corporateRegistry: "법인등기부등본",
	cretop: "크레탑 보고서",
	financialStatements: "재무제표",
	payrollRoster: "4대보험 명부",
	meeting: "상담 메모",
	certificate: "인증서 · 확인서",
	vatCertificate: "부가세 과세표준증명",
	workRules: "취업규칙",
	incomeCertificate: "소득금액증명",
	taxReturn: "세무조정계산서",
	creditReport: "신용점수 조회서",
	articles: "정관",
	idCard: "대표 신분증",
	withholding: "원천세 신고서",
	vatReturn: "부가세 신고서",
	siteReport: "사업장현황신고서"
}, yi = {
	confirmed: "확인됨",
	entered: "적어 둠",
	estimated: "예상값"
};
function bi(e) {
	let t = Number(String(e).replace(/[,\s원]/g, ""));
	return Number.isFinite(t) && String(e).trim() !== "" ? t : null;
}
function xi(e) {
	let t = e < 0 ? "-" : "", n = Math.abs(Math.round(e));
	if (n < 1e4) return `${t}${n.toLocaleString("ko-KR")}원`;
	let r = Math.round(n / 1e4), i = Math.floor(r / 1e4), a = r % 1e4;
	return i > 0 && a > 0 ? `${t}${i.toLocaleString("ko-KR")}억 ${a.toLocaleString("ko-KR")}만원` : i > 0 ? `${t}${i.toLocaleString("ko-KR")}억원` : a > 0 ? `${t}${a.toLocaleString("ko-KR")}만원` : `${t}${n.toLocaleString("ko-KR")}원`;
}
function Si(e, t) {
	if (!t) return "";
	if (e?.kind === "won") {
		let e = bi(t);
		return e === null ? t : xi(e);
	}
	return e?.kind === "count" && /^\d+$/.test(t.trim()) ? `${t.trim()}명` : t;
}
function Ci(e, t) {
	return t.field ? (e[t.field] ?? "").trim() : (e.factValues?.[t.key] ?? "").trim();
}
function wi(e, t) {
	let n = _i(t);
	if (!n) return null;
	let r = Ci(e, n), i = e.factMeta?.[t], a = r ? i?.status ?? "entered" : "missing", o = r ? i?.source ?? "manual" : null, s = r ? [vi[o] + (i?.asOf ? ` ${i.asOf}` : ""), yi[a]].join(" · ") : "";
	return {
		key: t,
		label: n.label,
		group: n.group,
		value: r,
		display: Si(n, r),
		status: a,
		source: o,
		sourceLabel: s,
		asOf: i?.asOf ?? "",
		confirmedAt: i?.confirmedAt ?? "",
		updatedAt: i?.updatedAt ?? "",
		hard: !!n.hard
	};
}
function Ti(e) {
	let t = /(\d[\d,]*)/.exec(e ?? "");
	if (!t) return null;
	let n = Number(t[1].replace(/,/g, ""));
	return Number.isFinite(n) ? n : null;
}
function F(e, t) {
	let n = wi(e, t);
	return n && n.status !== "missing" ? n.value : "";
}
function Ei(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e.customFields ?? []) n.label.trim() && n.value.trim() && t.set(`cf:${n.label.trim()}`, n.value.trim());
	for (let [n, r] of Object.entries(e.factValues ?? {})) n.startsWith("cf:") && String(r).trim() && !t.has(n) && t.set(n, String(r).trim());
	return [...t];
}
function I(e, t) {
	let n = t.replace(/\s/g, "");
	return Ei(e).find(([e]) => e.slice(3).replace(/\s/g, "").startsWith(n))?.[1] ?? "";
}
function Di(e) {
	let t = I(e, "연구개발비"), n = /^(?:(20\d{2})년\s*)?([^(]+?)\s*(?:\(|$)/.exec(t), r = n ? Fi(n[2]) : null;
	return n && r !== null && r > 0 ? {
		won: r,
		year: n[1] ?? "",
		text: t
	} : null;
}
var Oi = /취소|반납|철회|폐쇄|폐지|해산|만료|탈락|반려|불인정|미인정/, ki = /없(?!었)|아니|안\s|못|미보유|미설립|관심|검토|목표|예정|계획|추진|희망|고려|필요|준비|하려|받을|받고\s*싶|만들고\s*싶/, Ai = /신청|접수|심사|대기|진행/, ji = /20\d{2}\s*[-.년/]?[^,]*인정|인정\s*(?:일|번호|받음|받았|받아|완료)/, Mi = /있|보유|운영|인정|설립|유$|^[oO○]$|^예$|^네$|20\d{2}/, Ni = (e) => {
	if (Oi.test(e)) return !1;
	let t = e.split(/[,(·;\n]/).map((e) => e.trim()).filter(Boolean), n = t[0] ?? "";
	return /^(?:-|무|x|X|해당\s*무)$/.test(n) || ki.test(n) ? !1 : Ai.test(n) ? ji.test(e) : Mi.test(n) || !t.slice(1).some((e) => ki.test(e) || Ai.test(e));
};
function Pi(e) {
	let t = F(e, "researchLab").trim();
	if (t && Ni(t)) return t;
	let n = Ei(e).find(([e]) => /^cf:(기업부설연구소|연구개발전담부서)/.test(e));
	return n && Ni(n[1]) ? `${n[0].slice(3).replace(/\s*\(\d+\)$/, "")}(${n[1]})` : "";
}
function Fi(e) {
	let t = e.replace(/[\s,원]/g, "");
	if (!t) return null;
	let n = /^(-?)(?:(\d+(?:\.\d+)?)억)?(?:(\d+(?:\.\d+)?)천만)?(?:(\d+(?:\.\d+)?)만)?(\d+)?$/.exec(t);
	if (!n) return null;
	let [, r, i, a, o, s] = n;
	if (!i && !a && !o && !s) return null;
	let c = Number(i ?? 0) * 1e8 + Number(a ?? 0) * 1e7 + Number(o ?? 0) * 1e4 + Number(s ?? 0);
	return Math.round(r ? -c : c);
}
//#endregion
//#region src/services/clientOrder.ts
var Ii = /\(주\)|㈜|주식회사|\(유\)|유한회사|유한책임회사|합자회사|합명회사|회사법인|\(사\)|사단법인|재단법인/;
function Li(e) {
	if ((e.corporateNumber ?? "").trim() !== "") return "corporation";
	let t = (e.businessNumber ?? "").replace(/\D/g, "");
	if (t.length === 10) {
		let e = Number(t.slice(3, 5));
		if ([
			81,
			82,
			84,
			85,
			86,
			87,
			88
		].includes(e)) return "corporation";
		if (e >= 1 && e <= 79 || e >= 90 && e <= 99) return "individual";
	}
	return Ii.test(e.companyName) ? "corporation" : "individual";
}
function Ri(e) {
	if (Li({
		companyName: e.companyName ?? "",
		businessNumber: e.businessNumber,
		corporateNumber: e.corporateNumber
	}) === "corporation" || (e.shareholderRegister ?? []).length > 0) return "corporation";
	let t = (e.businessNumber ?? "").replace(/\D/g, ""), n = t.length === 10 ? Number(t.slice(3, 5)) : null;
	return n !== null && (n >= 1 && n <= 79 || n >= 90 && n <= 99) ? "individual" : "";
}
//#endregion
//#region src/services/scenarioAnswers.ts
var zi = (e) => `scn.${e}`;
function Bi(e, t) {
	return e.decided?.[zi(t)]?.a ?? null;
}
function Vi(e) {
	return Bi(e, "acquired") === "yes" ? "acquisition" : Bi(e, "reopened") === "yes" ? "reopen_same" : Bi(e, "conversion") === "yes" ? "conversion" : "";
}
//#endregion
//#region src/services/bizKind.ts
var Hi = /전자\s*상거래|SNS\s*마켓|통신\s*판매|온라인\s*(?:쇼핑|판매|몰)|인터넷\s*(?:쇼핑|판매)|쇼핑몰|스마트\s*스토어|오픈\s*마켓|구매\s*대행|해외\s*직구/, Ui = { test: (e) => Hi.test(e.replace(/(?:이동|정보|무선)\s*통신/g, "")) }, Wi = /커피\s*(?:전문|숍|샵)|카페(?!테리아)|다방|찻집|음료점|호프|주점|생맥주|이자카야|포차|맥주|와인\s*바|칵테일/, Gi = /커피|음료|주류|(?:^|[^기예미])술|막걸리|소주|포장\s*마차|라운지|살롱|나이트|클럽|펍|와인|위스키|하이볼|(?:^|[\s드])바(?:$|[\s(])|주스|쥬스|버블티|밀크티|스무디|(?:^|\s)차(?:$|[\s(])/, Ki = /(?:키즈|스터디|만화|보드게임|룸|코인|애견|펫)\s*카페/, qi = /변호사|법률\s*(?:사무소|자문|상담)|특허\s*(?:법률)?\s*(?:사무소|법인)|법무\s*법인|법무\s*관련|세무\s*(?:법인|회계|대리|기장)|회계\s*(?:법인|사무소)|변리사|법무사|회계사|세무사|행정사|건축사|건축\s*설계|수의(?:사|업|과(?![가-힣]))|동물\s*병원/, Ji = /부동산|분양|공유\s*오피스|공인\s*중개/, Yi = /부동산|건물|상가|주택|토지|사무실|사무\s*공간|오피스|점포|공장|빌딩|공연장|스튜디오|장소|공간|매장|회의실|숙소|원룸|아파트/, Xi = /필라테스|요가|(?:애견|애완|반려|펫)\S*\s*미용|(?:애견|펫|키즈|스터디|만화|보드게임|룸)\s*카페|주택\s*신축\s*판매|치과\s*기공|교육\s*프로그램|시설물\s*유지|^스포츠\s*(?:서비스)?$|뉴스|언론|(?:프랜차이즈|가맹)\s*(?:본사|본부|사업)|예술가|예술인|만화방|서핑/, Zi = /한식|중식|일식|양식|분식|치킨|제과|제빵|빵집|베이커리|피자|햄버거|고기|식당|국밥|족발|보쌈|돈까스|도시락|급식|뷔페|브런치|김밥|갈비|삼겹|구이|찌개|전골|볶음|국수|냉면|우동|라멘|파스타|초밥|횟집|생선회|해장국|설렁탕|곰탕|순대|떡볶이|만두|백반|밥집|샐러드|샌드위치|토스트|곱창|낙지|장어|해물|중화\s*요리/, Qi = /(?:용품|용구|재료|기구|기기|기계|장비|부품|제품|식품|식료품|자재|소재|소품|가구|의류|의복|잡화|화장품|원단|원두|비품|완구|도서|서적|악기|약품|의약품|골동품|예술품|미술품|공예품|생필품|단말기|농산물|수산물|축산물|과일|채소|정육|담배|가방|신발|귀금속|구조물|충전기)$/, $i = /소프트\s*웨어|챗\s*봇|(?:^|[^a-z])s\/?w(?![a-z])|프로그램|프로그래밍|플랫폼|앱|어플|솔루션|시스템|콘텐츠|컨텐츠|웹|게임|데이터|홈페이지|사이트|쇼핑몰|영상|방송|영화|애니메이션|드라마|음반|음원|인공지능|(?:^|[^a-z])(?:it|ai|ict|iot|saas)(?![a-z])/i, ea = /산업|공작|기계|중장비|선박|항공|철도|설비|플랜트|전동기|건설\s*장비/, ta = /자동차|차량|오토바이|이륜차|모터사이클|트럭/, na = [
	[/복권|경마|경륜|사행|인형\s*뽑기|수상\s*(?:레저|오락|레포츠)/, () => "game_room"],
	[/(?:학원|어린이집|유치원|통학|통근)\s*(?:버스|차량|셔틀)/, () => "passenger"],
	[/태양광[^·,]*(?:설치|시공|공사)/, () => "construction"],
	[/(?:골프|수영|테니스|스포츠|축구|농구|야구|배드민턴|탁구|댄스|무용|음악|피아노|보컬|미술|체육)\S*\s*(?:레슨|강습|강사|교습|교실|아카데미)/, () => "hagwon"],
	[/(?:중고\S*|자동차|차량)\s*(?:매매|딜러|거래)/, () => "wholesale_retail"],
	[/투자\s*자문|자산\s*운용|대출\s*(?:중개|상담|모집)|보험\s*(?:대리|설계|중개|모집)/, () => "finance_insurance"],
	[/(?:부동산|분양|상가|토지|건물)\s*(?:컨설팅|자문|상담|투자|대행|중개|개발|임대)/, () => "real_estate"],
	[/pc\s*방|피시방|피씨방|노래\s*(?:방|연습|주점)|오락\s*(?:실|장)|게임\s*(?:장|방|제공)/i, () => "game_room"],
	[/렌(?:터|트)\s*카|(?:자동차|차량)\s*대여/, () => "rental"],
	[/창고\s*임대/, () => "logistics"],
	[/(?:임대|대여|렌탈|렌털|렌트|(?:금융|운용|차량|장비|자동차)\s*리스)\s*(?:사업|서비스)?\s*업?$/, (e) => Yi.test(e) || /^임대\s*업?$/.test(e) ? "real_estate" : "rental"],
	[/(?:판매|도매|소매|유통|무역|납품|수입|수출|수출입|상품\s*(?:종합\s*)?중개)\s*(?:사업|대행)?\s*(?:업|점)?$/, (e) => Ui.test(e) ? "online_sales" : "wholesale_retail"],
	[/(?:광고물|간판|현수막|판촉물)\s*(?:제작|제조|인쇄|설치)?\s*업?$/, () => "manufacturing"],
	[RegExp(`(?:${ta.source})[^·,]*(?:판금|도장|도색|광택|튜닝|썬팅|세차|정비|수리)`), () => "repair"],
	[/(?:공연|연극|무용|뮤지컬|콘서트)\S*\s*(?:제작|기획)\s*업?$/, () => "sports_arts"],
	[/(?:플랫폼|앱|어플|애플리케이션|홈페이지|웹\s*사이트)\s*(?:운영|서비스)\s*업?$/, () => "ict"],
	[/(?:개발|공급|구축|제작|유지\s*보수|솔루션|플랫폼|소프트\s*웨어|앱|어플|애플리케이션|프로그램|프로그래밍|시스템|홈페이지|웹\s*디자인)\s*(?:및\s*공급|사업|서비스|대행)?\s*업?$/, (e) => $i.test(e) && !/설비|공사|창호|방송\s*장비/.test(e) ? "ict" : void 0],
	[/(?:공사|시공|인테리어|실내\s*건축|리모델링|철거|방수|미장|도배)\s*(?:사업|서비스)?\s*업?$/, () => "construction"],
	[/(?:마케팅|광고|홍보|컨설팅|경영\s*(?:자문|지도|상담)|디자인|번역|통역|촬영|사진|연구|연구\s*개발|감리|측량|시장\s*조사|여론\s*조사|리서치|엔지니어링|기술\s*(?:자문|지도|용역)|설계|브랜딩)\s*(?:대행|서비스|사업|용역|기획|제작)?\s*업?$/, (e) => qi.test(e) ? "licensed_pro" : "consulting"],
	[/(?:청소|방역|소독|방제|시설\s*관리|건물\s*(?:위생\s*)?관리|위생\s*관리|경비|경호|인력\s*(?:공급|파견|대행)|파견|아웃\s*소싱|콜\s*센터|행사\s*(?:대행|기획)|이벤트|여행사?)\s*(?:용역|서비스|대행|기획|사업)?\s*업?$/, () => "facility"],
	[/(?:수리|수선|정비)\s*(?:서비스)?\s*(?:업|소|센터|공장)?$/, (e) => ta.test(e) ? "repair" : ea.test(e) ? "manufacturing" : void 0],
	[/(?:종자|종묘|묘목|버섯|농산물|화초)\s*(?:및\s*\S+\s*)?생산\s*업?$/, () => "farming"],
	[/(?:제조|제작|가공|생산|양조|로스팅|주조|도금|사출|사출\s*성형|금형|인쇄|조립)\s*(?:설치|사업|서비스)?\s*업?$/, () => "manufacturing"],
	[/(?:음식점|식당|레스토랑|뷔페)\s*(?:운영)?\s*업?$/, (e) => Wi.test(e) ? "cafe_bar" : "restaurant"]
], ra = [
	["real_estate", Ji],
	["finance_insurance", /보험|대부업?|암호화?\s*(?:자산|화폐)|가상\s*(?:자산|화폐)|금융|신탁|여신|환전/],
	["licensed_pro", qi],
	["medical", /병원|의원|(?:내|외|안|치|소아|이비인후|산부인|비뇨(?:기|의학)?|정신(?:건강의학)?|피부|재활의학|마취통증의학|영상의학)과(?![가-힣])|한의원|치과|약국|의료업|산후\s*조리/],
	["welfare", /요양|재가|주(?:야)?간\s*보호|데이\s*케어|복지|어린이집|보육|장애인\s*활동|노인\s*보호/],
	["voc_school", /직업\s*(?:훈련|능력|교육|전문)|국비\s*지원|(?:컴퓨터|(?:^|[^a-z])it|아이티|프로그래밍|소프트\s*웨어|미용|요리|조리|간호|코딩|디자인|용접|운전|중장비|지게차|제과|제빵|바리스타|커피|기술|뷰티|네일|메이크업|자격증|드론|취업)\S*\s*(?:학원|교육|아카데미|훈련|스쿨)|자동차\S*\s*학원/i],
	["hagwon", /학원|교습|과외|교육\s*(?:서비스|사업|센터|기관|원|시설)?\s*업?$|유치원|태권도|합기도|유도관|유도장|검도|무술|무도장|주짓수|도장\s*운영/],
	["game_room", /오락|낚시|사행|복권|카지노/],
	["ict", /소프트\s*웨어|프로그래밍|프로그램\s*(?:개발|공급)|앱\s*(?:개발|서비스)|어플|애플리케이션|플랫폼|웹\s*(?:개발|호스팅|사이트|디자인)|홈페이지|호스팅|데이터\s*(?:베이스|처리|분석)|정보\s*(?:통신|제공|처리|서비스)|시스템\s*(?:통합|개발|구축)|게임|인공지능|클라우드|영상|콘텐츠|컨텐츠|유튜브|미디어|방송|출판|웹툰|전산|(?:^|[^a-z])(?:it|ai|saas)(?![a-z])/i],
	["personal", /세탁|빨래방|예식|결혼식|웨딩홀|장례|장묘|상조|목욕|사우나|찜질|마사지|안마|(?:애견|애완|반려|펫)\S*\s*(?:호텔|돌봄|위탁|보호)|결혼\s*(?:중개|상담)|점술/],
	["beauty", /미용|헤어|네일|피부|이용원|이용업|이발|왁싱|속눈썹|두피|메이크업/],
	["sports_arts", /헬스(?!\s*케어)|체력\s*단련|피트니스|골프|당구|볼링|독서실|수영장|스포츠|체육|테니스|탁구장|배드민턴장|풋살|스키장|경기장|스쿼시|(?:^|[^a-z])pt\s*(?:샵|숍)|퍼스널\s*트레이닝|클라이밍|공연|전시\s*기획|연극|예술|박물관|미술관|도서관|식물원|동물원|자연\s*공원|사적지|테마\s*파크|유원지/i],
	["logistics", /화물|용달|택배|퀵\s*서비스|배달|배송|물류|창고|보관업|하역|포장\s*(?:대행|업|및)|운송\s*주선|이사(?:짐|업|\s*화물|\s*서비스|$)/],
	["passenger", /택시|버스|여객|대리\s*운전/],
	["construction", /인테리어(?!\s*(?:디자인|소품|자재|필름|용품|가구))|실내\s*건축|시공|공사|건설(?!\s*(?:기계|장비|자재))|토목|방수|철거/],
	["waste", /폐기물|재활용|(?:^|[^광중])고물|고철|수처리|정화조|하수/],
	["rental", /임대|대여|렌탈|렌트/],
	["facility", /청소|방역|소독|시설\s*관리|건물\s*관리|경비|보안|인력|파견|도급|아웃\s*소싱|고용\s*알선|직업\s*소개|여행사|여행\s*(?:업|알선|대행)|콜\s*센터|텔레마케팅|행사\s*(?:대행|기획)|이벤트|조경(?!\s*수)|사무\s*(?:지원|대행)/],
	["repair", /(?:가전|휴대폰|핸드폰|컴퓨터|시계|가구|신발|구두|의류|옷|가방|악기|생활용품)[^·,]{0,6}(?:수리|수선)|공업사|카센[터타]|세차|정비(?:업|소|공장)/],
	["cafe_bar", Wi],
	["restaurant", /음식|식당|요식|외식|한식|중식|일식|양식(?!\s*(?:업|장|어업))|분식|치킨|제과|빵집|베이커리|급식|도시락|피자|고깃?집|김밥|족발|보쌈|구내식당|케이터링|출장\s*뷔페/],
	["tour_lodging", /관광\s*(?:호텔|숙박)|호텔|리조트|콘도/],
	["lodging", /숙박|모텔|펜션|민박|게스트\s*하우스|여관|여인숙|무인텔|풀\s*빌라|에어\s*비앤비|고시원/],
	["online_sales", Ui],
	["wholesale_retail", /도매|소매|도소매|유통|판매|무역|상사|납품|편의점|슈퍼|(?:^|[^스])마트/],
	["consulting", /컨설팅|경영\s*(?:자문|상담|지도)|광고|마케팅|홍보|디자인|연구|엔지니어링|설계|번역|통역|사진|촬영|시험|검사|분석|측량|리서치|시장\s*조사|기술\s*(?:자문|용역)|감리/],
	["energy", /(?:^|[\s력광])발전(?:업|소|사업)?$|태양광\s*(?:에너지|사업)?\s*업?$/],
	["farming", /(?:^|\s)농업|재배|축산|양돈|양계|한우\s*(?:사육|농장)|사육|낙농|(?:^|\s)(?:연근해|연안|원양|내수면|해면)?\s*어업|양식(?:업|장)|(?:^|\s)임업|영농|버섯|화훼|임산물/],
	["mining", /(?:^|[\s탄])광업|채굴|채석|채취업/],
	["manufacturing", /제조|생산|가공|공장|인쇄|금형|사출|주조|도금/]
];
function ia(e) {
	let t = e.trim();
	if (!t || Xi.test(t)) return null;
	for (let [e, n] of na) {
		if (!e.test(t)) continue;
		let r = n(t);
		if (r !== void 0) return r;
	}
	if (Qi.test(t)) return null;
	let n = ra.find(([e, n]) => n.test(t) && !(e === "cafe_bar" && Ki.test(t)));
	return n ? n[0] : null;
}
var aa = "제조|제작|가공|생산|개발|구축|시공|설치|수리|정비|기획|공급|판매|유통|도매|소매|도소매|납품|임대|대여|렌탈|운영|관리|유지\\s*보수|서비스", oa = RegExp(`^(?:${aa})\\s*업?$`), sa = RegExp(`\\s*(?:${aa})\\s*업?$`);
function ca(e) {
	let t = e.trim(), n = /^(.+?)\s+및\s+(.+)$/.exec(t), r = n && (na.some(([e]) => e.test(n[1])) || /(?:업|점|장|실|소|방|원|숍|샵|세차|미용|네일)$/.test(n[1])) ? ia(n[1]) : null;
	if (n && r) {
		let e = n[1].replace(sa, "").trim(), t = ca(oa.test(n[2]) && e ? `${e} ${n[2]}` : n[2]);
		return [.../* @__PURE__ */ new Set([r, ...t])];
	}
	let i = ia(t);
	return i === "cafe_bar" && Zi.test(t) ? ["cafe_bar", "restaurant"] : i ? [i] : [];
}
var la = [
	["make", /^제조\s*(?:가공)?\s*업?$/],
	["build", /^(?:전문|종합)?\s*(?:건설|건축)\s*업?$/],
	["trade", /^(?:도매|소매|도소매|도산매|판매|유통|무역|상품\s*중개)\s*업?$/],
	["foodlodge", /^숙박음식점업$/],
	["food", /^(?:음식|음식점|휴게\s*음식점|요식|외식)\s*업?$/],
	["lodge", /^숙박\s*업?$/],
	["estate", /^부동산\s*업?$/],
	["rent", /^임대\s*업?$/],
	["move", /^(?:운수|운송|창고|물류|육상\s*운송|화물\s*운송|운수\s*창고)\s*업?$/],
	["ict", /^(?:정보\s*통신\s*업?|정보\s*서비스\s*업?|(?:출판|방송|통신)\s*업)$/],
	["finance", /^(?:금융|보험|금융\s*보험)\s*업?$/],
	["farm", /^(?:농업|임업|어업|축산업?|농축산업?|농림어업|영농업?)$/],
	["mine", /^광업$/],
	["waste", /^폐기물처리업$/],
	["energy", /^전기가스업$/],
	["pro", /^(?:전문|기술|전문\s*기술|과학\s*기술|전문\s*과학\s*기술)\s*(?:서비스)?\s*업?$/],
	["support", /^사업\s*(?:지원|시설\s*관리)\s*(?:서비스)?\s*업?$/],
	["healthcare", /^보건복지업$/],
	["health", /^(?:보건|보건\s*의료|의료)\s*업?$/],
	["care", /^사회\s*복지\s*(?:서비스)?\s*업?$/],
	["edu", /^교육\s*(?:서비스)?\s*업?$/],
	["leisure", /^여가업$/],
	["personal", /^(?:기타개인서비스업|개인\s*서비스\s*업?)$/],
	["service", /^(?:기타\s*)?서비스\s*업?$/]
], ua = (e) => la.find(([, t]) => t.test(e))?.[0] ?? null, da = [
	[/도\s*[·ㆍ/]\s*소매/g, "도소매"],
	[/도매\s*(?:및|,|·|ㆍ|\/)\s*(?:소매|상품\s*중개)\s*업?/g, "도소매업"],
	[/(?:숙박\s*업?\s*(?:및|,|·|\/)?\s*음식점?|음식점?\s*업?\s*(?:및|,|·|\/)?\s*숙박)\s*업/g, "숙박음식점업"],
	[/사업\s*시설\s*관리\s*,?\s*(?:및\s*)?사업\s*지원\s*(?:및\s*임대\s*)?서비스\s*업?/g, "사업지원업"],
	[/예술\s*,?\s*스포츠\s*(?:및\s*)?여가\s*(?:관련)?\s*서비스\s*업?|스포츠\s*(?:및)?\s*오락\s*관련\s*서비스\s*업?/g, "여가업"],
	[/협회\s*(?:및)?\s*단체\s*,?\s*수리\s*(?:및)?\s*기타\s*개인\s*서비스\s*업?|수리\s*(?:및|,)?\s*기타\s*개인\s*서비스\s*업?/g, "기타개인서비스업"],
	[/전문\s*,?\s*과학\s*(?:및|,)?\s*기술\s*서비스\s*업?/g, "전문기술업"],
	[/보건\s*업?\s*(?:및|,)?\s*사회\s*복지\s*(?:서비스|사)?\s*업?/g, "보건복지업"],
	[/운수\s*업?\s*(?:및|,)?\s*창고\s*업?/g, "운수업"],
	[/농업\s*,?\s*임업\s*(?:및|,)?\s*어업/g, "농림어업"],
	[/수도\s*,?\s*하수\s*(?:및|,)?\s*폐기물\s*처리\s*,?\s*원료\s*재생\s*업?|하수\s*[,·]?\s*폐기물\s*처리\s*,?\s*원료\s*재생\s*(?:및\s*환경\s*복원)?\s*업?/g, "폐기물처리업"],
	[/전기\s*,?\s*가스\s*,?\s*(?:증기)?\s*(?:및)?\s*(?:공기\s*조절|수도)?\s*(?:공급)?\s*(?:사업|업)/g, "전기가스업"],
	[/금융\s*업?\s*(?:및|,)?\s*보험\s*업/g, "금융업"],
	[/부동산\s*업?\s*(?:및|,)\s*임대\s*업/g, "부동산업"]
], fa = /(제조|제작|가공|생산|개발|시공|수리|수선|정비)\s*[·,/]?\s*(판매|유통|도매|소매|도소매|납품|임대|대여|렌탈)(?=\s*업?\s*(?:$|[·,/]))/g, pa = /^((?:제조|도매|소매|도소매|건설|음식점?|숙박|운수|부동산|임대|정보통신|서비스)업)\s+(?!및(?:\s|$))(.+)$/;
function ma(e) {
	let t = da.reduce((e, [t, n]) => e.replace(t, n), e.replace(/（/g, "(").replace(/）/g, ")").replace(/s\s*\/\s*w/gi, "소프트웨어").replace(/[ㆍ\u2022\u2219\u2027\u30FB\uFF65\u3001]|\.(?!\d)/g, " · ").replace(/[\n\r\t|;／]/g, " , ")).replace(fa, "$1 및 $2"), n = [], r = t.replace(/([^·,/()]*)\(([^()]*)\)/g, (e, t, n) => ua(t.trim()) ? `${t} , ${n} , ` : `${t} ${n} `);
	for (let e of r.split(/[·,/]/)) {
		let t = e.replace(/\s+/g, " ").trim();
		/^(?:[가-힣] )+[가-힣]$/.test(t) && (t = t.replace(/ /g, ""));
		for (let e = pa.exec(t); e; e = pa.exec(t)) n.push(e[1]), t = e[2];
		if (!t) continue;
		let r = /^(\S+)\s*및\s+?(.+)$/.exec(t), i = r ? ua(r[1]) : null;
		r && i && (ua(r[2]) || i !== "build" && i !== "ict" && i !== "finance" && i !== "farm" && i !== "move" || i === "build" && ia(r[2]) === "construction") ? n.push(r[1], r[2]) : n.push(t);
	}
	return n;
}
function ha(e, t, n) {
	let r = (e) => t.some((t) => e.test(t.text)), i = (...e) => [...new Set(t.map((e) => e.kind).filter((t) => !!t && e.includes(t)))], a = (e, ...t) => e.length ? e : t, o = t.length > 0 && t.every((e) => Xi.test(e.text) || Ki.test(e.text));
	switch (e) {
		case "make": return ["manufacturing"];
		case "build": return r(/신축\s*판매|분양|임대|대여/) && !i("construction").length ? [] : ["construction"];
		case "trade": return r(Ui) ? ["online_sales"] : ["wholesale_retail"];
		case "estate": return ["real_estate"];
		case "rent": return t.length && !r(Yi) ? ["rental"] : ["real_estate"];
		case "finance": return ["finance_insurance"];
		case "farm": return ["farming"];
		case "mine": return ["mining"];
		case "waste": return ["waste"];
		case "energy": return ["energy"];
		case "move": {
			let e = i("logistics", "passenger", "rental");
			return e.includes("logistics") ? ["logistics"] : a(e, "logistics");
		}
		case "ict": return o || r(/뉴스|신문|언론|비디오\s*(?:방|물\s*감상)/) ? [] : r(/암호화?\s*(?:자산|화폐)|가상\s*(?:자산|화폐)/) ? ["finance_insurance"] : ["ict"];
		case "food":
		case "foodlodge": {
			let r = [];
			for (let i of t) e === "foodlodge" && (i.kind === "lodging" || i.kind === "tour_lodging") ? r.push(i.kind) : !Ki.test(i.text) && (Wi.test(i.text) || Gi.test(i.text)) ? r.push("cafe_bar", ...Zi.test(i.text) ? ["restaurant"] : []) : (i.kind === "restaurant" || Zi.test(i.text) || n && e === "food" && !Xi.test(i.text) && (i.kind === null || i.kind === "logistics")) && r.push("restaurant");
			return a([...new Set(r)], ...e === "food" && !o ? ["restaurant"] : []);
		}
		case "lodge": return a(i("tour_lodging"), "lodging");
		case "pro": return a(i("licensed_pro", "consulting", "ict"), "professional");
		case "support": return a(i("rental"), "facility");
		case "healthcare": return i("medical", "welfare");
		case "health": return o ? [] : a(i("medical", "welfare"), "medical");
		case "care": return a(i("medical", "welfare"), "welfare");
		case "edu": return r(/독서실/) ? ["sports_arts"] : a(i("voc_school"), "hagwon");
		case "leisure": return a(i("game_room", "hagwon", "rental", "sports_arts"), ...t.length ? [] : ["sports_arts"]);
		case "personal": return i("personal", "beauty", "repair");
		case "service": return [];
	}
}
var ga = /* @__PURE__ */ new Set([
	"make",
	"build",
	"trade",
	"estate",
	"rent",
	"finance",
	"farm",
	"mine",
	"waste",
	"energy",
	"move",
	"ict",
	"food",
	"lodge",
	"foodlodge"
]);
function _a(...e) {
	let t = ma(e.filter(Boolean).join(" · ")), n = [], r = [];
	t.forEach((e, t) => {
		let i = ua(e);
		if (i && n.push({
			at: t,
			sec: i
		}), !i || /^(?:전문|종합)\s*건설/.test(e)) {
			let n = ca(e);
			for (let i of n.length ? n : [null]) r.push({
				at: t,
				text: e,
				kind: i
			});
		}
	});
	let i = n.filter((e) => e.sec !== "service"), a = [], o = (e, t) => {
		a.some((e) => e.kind === t) || a.push({
			at: e,
			kind: t
		});
	}, s = i.some((e) => e.sec === "build" && !ha("build", r, !1).length);
	for (let e of i) if (!(s && e.sec === "estate")) for (let t of ha(e.sec, r, i.length === 1)) o(e.at, t);
	if (!i.length || i.length < n.length || i.every((e) => !ga.has(e.sec))) for (let e of r) e.kind && (i.length && (e.kind === "wholesale_retail" || e.kind === "manufacturing") || o(e.at, e.kind));
	return a.sort((e, t) => e.at - t.at).map((e) => e.kind);
}
var va = /* @__PURE__ */ new Set([
	"manufacturing",
	"construction",
	"logistics",
	"passenger",
	"mining"
]);
function ya(...e) {
	let t = _a(...e);
	if (!t.length) return !/서비스/.test(e.join(" ")) && null;
	let n = t.filter((e) => va.has(e)).length;
	return n === t.length || n !== 0 && null;
}
//#endregion
//#region src/tools/startupTax/lib/industries.ts
var ba = [
	{
		value: "manufacturing",
		label: "제조업",
		cls: "eligible",
		first: !0,
		local: "yes",
		note: "제조업은 조특법 제6조 제3항 제2호의 대상 업종입니다."
	},
	{
		value: "construction",
		label: "건설 · 인테리어",
		cls: "eligible",
		first: !0,
		local: "yes",
		note: "건설업(실내건축 · 전기 · 설비 공사 포함)은 조특법 제6조 제3항 제4호의 대상 업종입니다."
	},
	{
		value: "ict",
		label: "정보통신업",
		cls: "eligible",
		first: !0,
		local: "yes",
		note: "정보통신업은 제8호의 대상 업종입니다 — 비디오물 감상실 · 뉴스제공 · 가상자산 매매는 빠집니다."
	},
	{
		value: "restaurant",
		label: "음식점업",
		cls: "eligible",
		first: !0,
		note: "음식점업은 제7호의 대상 업종입니다 — 커피전문점과 주점은 음식점업에 들지 않고, 음식을 직접 조리해 그 매출이 더 커야 합니다."
	},
	{
		value: "wholesale_retail",
		label: "도소매업",
		cls: "partial",
		first: !0,
		note: "도소매업은 통신판매업만 감면 대상입니다. 일반 도매·소매는 대상이 아니어서 세부 업종 확인이 필요합니다.",
		ask: "도소매업은 통신판매업(온라인 판매)만 감면 대상입니다. 일반 도매·소매는 대상이 아닙니다 — ★확인"
	},
	{
		value: "consulting",
		label: "컨설팅 · 디자인",
		cls: "eligible",
		first: !0,
		local: "some",
		note: "전문 · 과학 · 기술 서비스업은 제10호의 대상 업종입니다 — 변호사 · 세무사 · 건축사사무소 등 여덟 가지만 빠집니다."
	},
	{
		value: "beauty",
		label: "미용실 · 네일",
		cls: "eligible",
		first: !0,
		note: "이용 및 미용업은 제14호의 대상 업종입니다."
	},
	{
		value: "logistics",
		label: "화물 · 물류",
		cls: "eligible",
		first: !0,
		local: "yes",
		note: "물류산업은 제6호의 대상 업종입니다(시행령에 적힌 화물운송 · 보관 · 포장 등)."
	},
	{
		value: "online_sales",
		label: "온라인 판매",
		cls: "eligible",
		note: "통신판매업은 제5호의 대상 업종입니다 — 매장 판매가 더 크면 도소매업으로 봅니다.",
		ask: "온라인으로 파는 통신판매업이 주된 업종이어야 합니다 — 매장 · 도매 매출이 더 크면 대상이 아닙니다 — ★확인"
	},
	{
		value: "facility",
		label: "청소 · 시설관리",
		cls: "eligible",
		local: "some",
		note: "사업시설 관리 · 조경 · 사업 지원 서비스업은 제11호의 대상 업종입니다(장비 · 차량 임대는 아님)."
	},
	{
		value: "sports_arts",
		label: "운동시설 · 공연",
		cls: "eligible",
		local: "some",
		note: "예술 · 스포츠 · 여가 서비스업은 제13호의 대상 업종입니다(헬스장 · 골프연습장 · 당구장 · 볼링장 · 공연장) — 자영예술가 · 오락장 · 수상오락 · 사행시설 · 그 밖의 오락은 빠집니다.",
		ask: "운동을 가르치는 곳(태권도장 · 교습)은 교육 서비스업이라 대상이 아닙니다 — 시설을 운영하는 곳인지 ★확인"
	},
	{
		value: "welfare",
		label: "요양 · 어린이집",
		cls: "eligible",
		note: "사회복지 서비스업은 제12호 · 노인복지시설은 제17호의 대상 업종입니다."
	},
	{
		value: "repair",
		label: "수리 · 자동차정비",
		cls: "eligible",
		note: "개인 및 소비용품 수리업은 제14호의 대상 업종입니다(가전 · 휴대폰 · 컴퓨터 수리 · 자동차 정비)."
	},
	{
		value: "waste",
		label: "폐기물 · 재활용",
		cls: "eligible",
		local: "yes",
		note: "수도 · 하수 · 폐기물 처리 · 원료 재생업은 제3호의 대상 업종입니다."
	},
	{
		value: "mining",
		label: "광업",
		cls: "eligible",
		local: "yes",
		note: "광업은 제1호의 대상 업종입니다."
	},
	{
		value: "professional",
		label: "그 밖의 전문서비스",
		cls: "partial",
		local: "some",
		note: "전문서비스업은 세부 업종에 따라 대상/제외가 나뉩니다. 변호사·변리사·법무사·회계사·세무사·수의사·행정사·건축설계 등은 제외되므로 세부 업종 확인이 필요합니다.",
		ask: "전문서비스업 중 변호사·변리사·법무사·회계사·세무사·수의사·행정사·건축설계 등은 감면 대상이 아닙니다 — ★확인"
	},
	{
		value: "voc_school",
		label: "직업 · 기술 학원",
		cls: "partial",
		local: "some",
		note: "학원은 직업기술 분야를 가르치는 학원과 직업능력개발훈련시설만 대상입니다(제15호).",
		ask: "학원은 직업기술 분야를 가르치는 학원 · 직업훈련기관만 감면 대상입니다 — 등록증의 교습 분야 ★확인"
	},
	{
		value: "tour_lodging",
		label: "관광호텔",
		cls: "partial",
		local: "some",
		note: "숙박은 관광진흥법의 관광숙박업으로 등록한 곳만 대상입니다(제16호).",
		ask: "숙박은 관광숙박업으로 등록한 곳만 감면 대상입니다 — 관광사업 등록증 ★확인"
	},
	{
		value: "cafe_bar",
		label: "카페 · 주점",
		cls: "excluded",
		note: "커피전문점 · 주점은 음식점업이 아니라 주점 및 비알코올 음료점업이라 대상 업종이 아닙니다.",
		ask: "커피전문점 · 주점은 창업감면의 음식점업에 들지 않습니다 — 음식을 만들어 파는 것이 더 크면 업종코드부터 ★확인"
	},
	{
		value: "licensed_pro",
		label: "변호사 · 세무사 등",
		cls: "excluded",
		note: "변호사 · 변리사 · 법무사 · 회계사 · 세무사 · 수의 · 행정사 · 건축사사무소는 제10호에서 빠진다고 적혀 있습니다."
	},
	{
		value: "medical",
		label: "병의원 · 약국",
		cls: "excluded",
		note: "병의원(보건업) · 약국은 대상 업종 목록에 없습니다."
	},
	{
		value: "hagwon",
		label: "학원 · 태권도장",
		cls: "excluded",
		note: "직업기술 분야가 아닌 학원 · 태권도장 · 온라인 교육은 교육 서비스업이라 대상 업종 목록에 없습니다."
	},
	{
		value: "lodging",
		label: "모텔 · 펜션",
		cls: "excluded",
		note: "관광숙박업이 아닌 숙박업은 대상 업종 목록에 없습니다."
	},
	{
		value: "rental",
		label: "장비 · 차량 임대",
		cls: "excluded",
		note: "임대업은 제11호(사업시설 관리 · 사업 지원)에 들지 않습니다."
	},
	{
		value: "personal",
		label: "세탁 · 예식 · 마사지",
		cls: "excluded",
		note: "세탁 · 예식 · 장례 · 목욕 · 마사지는 대상 업종 목록에 없습니다."
	},
	{
		value: "game_room",
		label: "PC방 · 노래방",
		cls: "excluded",
		note: "오락장 운영업과 그 밖의 오락 서비스업은 제13호에서 빠진다고 적혀 있습니다."
	},
	{
		value: "passenger",
		label: "택시 · 버스",
		cls: "partial",
		local: "some",
		note: "물류산업에는 육상 운송업이 들어갑니다(시행령 제5조 제7항) — 사람을 태우는 운송도 되는지는 세무사 확인이 필요합니다.",
		ask: "사람을 태우는 운송업이 물류산업에 드는지는 해석을 확인하지 못했습니다 — ★확인"
	},
	{
		value: "farming",
		label: "농업 · 축산",
		cls: "excluded",
		note: "농업 · 축산 · 어업은 대상 업종 목록에 없습니다."
	},
	{
		value: "energy",
		label: "발전(태양광)",
		cls: "excluded",
		note: "전기 · 가스 공급업(발전)은 대상 업종 목록에 없습니다."
	},
	{
		value: "real_estate",
		label: "부동산업",
		cls: "excluded",
		note: "부동산업은 대상 업종 목록에 없습니다."
	},
	{
		value: "finance_insurance",
		label: "금융/보험업",
		cls: "excluded",
		note: "금융·보험업은 정보통신을 활용한 금융서비스 일부만 대상입니다(제9호).",
		ask: "금융·보험업은 감면 대상이 아닌 것이 원칙입니다. 정보통신을 활용한 금융서비스 일부만 예외라 ★확인"
	},
	{
		value: "etc",
		label: "기타",
		cls: "unknown",
		note: "업종코드에 따라 대상 여부가 달라지므로 주업종 코드 확인이 필요합니다."
	}
], xa = new Map(ba.map((e) => [e.value, e])), Sa = (e) => xa.get(e) ?? null, Ca = (e) => xa.get(e)?.cls ?? "unknown", wa = (e) => {
	let t = xa.get(e);
	return !t || t.cls === "unknown" ? "unknown" : t.local ?? "no";
};
ba.map(({ value: e, label: t }) => ({
	value: e,
	label: t
}));
function Ta(e) {
	let t = xa.get(e);
	return !t || t.cls === "unknown" ? "업종 확인 필요 — 주업종 코드가 감면 대상 업종(조특법 §6③)에 있는지 ★확인" : t.ask ?? null;
}
var Ea = {
	manufacturing: "manufacturing",
	mining: "mining",
	construction: "construction",
	waste: "waste",
	energy: "energy",
	farming: "farming",
	wholesale_retail: "wholesale_retail",
	online_sales: "online_sales",
	logistics: "logistics",
	passenger: "passenger",
	restaurant: "restaurant",
	cafe_bar: "cafe_bar",
	lodging: "lodging",
	tour_lodging: "tour_lodging",
	ict: "ict",
	finance_insurance: "finance_insurance",
	real_estate: "real_estate",
	consulting: "consulting",
	licensed_pro: "licensed_pro",
	professional: "professional",
	facility: "facility",
	rental: "rental",
	welfare: "welfare",
	medical: "medical",
	voc_school: "voc_school",
	hagwon: "hagwon",
	sports_arts: "sports_arts",
	game_room: "game_room",
	repair: "repair",
	beauty: "beauty",
	personal: "personal"
};
function Da(...e) {
	let t = _a(...e).map((e) => Ea[e]);
	if (!t.length) return "";
	let n = (e) => t.filter((t) => Ca(t) === e), r = n("eligible"), i = n("excluded"), a = n("partial");
	return r.length ? i.length ? "" : r[0] : a[0] ?? i[0] ?? "";
}
var Oa = [
	["real_estate", [
		"부동산",
		"건물임대",
		"주택임대",
		"상가임대",
		"토지임대",
		"분양"
	]],
	["finance_insurance", [
		"금융",
		"보험",
		"대부",
		"투자자문",
		"신탁"
	]],
	["manufacturing", [
		"제조",
		"생산",
		"가공",
		"공장"
	]],
	["ict", [
		"정보통신",
		"IT",
		"소프트웨어",
		"SW",
		"플랫폼",
		"앱",
		"시스템",
		"개발"
	]],
	["professional", [
		"전문",
		"컨설팅",
		"엔지니어링",
		"설계",
		"연구"
	]],
	["wholesale_retail", [
		"도소매",
		"도매",
		"소매",
		"유통",
		"판매",
		"무역"
	]],
	["restaurant", [
		"음식",
		"식당",
		"외식",
		"카페"
	]]
], ka = (e) => {
	let t = (e ?? "").replace(/\s/g, "");
	return t && Oa.find(([, e]) => e.some((e) => t.includes(e)))?.[0] || "";
}, Aa = (e) => ka(e.industry) || ka(e.businessItem) || ka(e.businessCategory), ja = {
	restaurant: ["cafe_bar"],
	professional: ["consulting", "licensed_pro"],
	wholesale_retail: ["online_sales"]
};
function Ma(e, t, n) {
	if (!t || e === t) return null;
	let r = ja[e]?.includes(t) ?? !1;
	return e === "etc" || r || e && e === n ? t : null;
}
//#endregion
//#region src/tools/shared/clientPrefill.ts
var Na = (e) => Da(e);
function Pa(e) {
	let t = String(e ?? "").replace(/(?:19|20)\d{2}\s*년(?:\s*\d{1,2}\s*월)?(?:\s*\d{1,2}\s*일)?|(?:19|20)\d{2}[-./]\d{1,2}(?:[-./]\d{1,2})?/g, " "), n = /(\d{1,3}(?:,\d{3})+|\d+)/.exec(t);
	if (!n) return null;
	let r = Number(n[1].replace(/,/g, ""));
	return Number.isFinite(r) ? r : null;
}
function Fa(e, t) {
	let n = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e ?? "");
	if (!n) return null;
	let r = Number(n[1]), i = Number(n[2]), a = Number(n[3]), o = new Date(r, i - 1, a);
	if (o.getFullYear() !== r || o.getMonth() !== i - 1 || o.getDate() !== a) return null;
	let s = (t.getFullYear() - r) * 12 + (t.getMonth() - (i - 1));
	return t.getDate() < a && --s, s < 0 ? null : s;
}
function Ia(e, t) {
	let n = Fa(e, t);
	return n === null ? null : Math.floor(n / 12);
}
function La(e, t) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(e ?? "")) return null;
	let n = /* @__PURE__ */ new Date(`${e}T00:00:00`);
	if (Number.isNaN(n.getTime())) return null;
	let r = t.getFullYear() - n.getFullYear(), i = t.getMonth() - n.getMonth();
	return (i < 0 || i === 0 && t.getDate() < n.getDate()) && --r, r < 0 ? null : r;
}
var Ra = /(\d{4}-\d{2}-\d{2})\s*까지/;
function za(e, t) {
	let n = Ei(e).filter(([e]) => /^cf:중소기업\s*확인/.test(e)).map(([, e]) => e).filter((e) => !((Ra.exec(e)?.[1] ?? "9999") < t));
	return n.some((e) => /중기업/.test(e)) ? "중기업" : n.some((e) => /소기업|소상공인/.test(e)) ? "소기업" : "";
}
function Ba(e, t) {
	return Ei(e).some(([e, n]) => /^cf:벤처기업/.test(e) && !((Ra.exec(n)?.[1] ?? "9999") < t));
}
function Va(e) {
	return Ei(e).filter(([e]) => /^cf:벤처기업/.test(e)).map(([, e]) => /확인일\s*(\d{4}-\d{2}-\d{2})/.exec(e)?.[1] ?? "").filter(Boolean).sort()[0] ?? "";
}
function Ha(e, t) {
	let n = wi(e, t);
	if (!n || n.status === "missing") return null;
	let r = bi(n.value);
	return r === null ? null : {
		won: r,
		asOf: n.asOf,
		estimated: n.status === "estimated"
	};
}
var Ua = (e) => `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-${String(e.getDate()).padStart(2, "0")}`;
function Wa(e, t) {
	let n = F(e, "establishedAt"), r = F(e, "representativeBirth");
	return {
		companyName: F(e, "companyName"),
		businessType: Ri(e),
		representativeBirth: r,
		establishedAt: n,
		industryWas: Aa(e),
		industry: Na([
			e.businessCategory,
			e.businessItem,
			e.industry
		].map((e) => (e ?? "").trim()).filter(Boolean).join(" · ")),
		industryText: (e.industry ?? "").trim() || [e.businessCategory, e.businessItem].map((e) => (e ?? "").trim()).filter(Boolean).join(" · "),
		employeeCount: Pa(F(e, "employeeCount")),
		years: Ia(n, t),
		months: Fa(n, t),
		representativeAge: La(r, t),
		representativeName: F(e, "representativeName"),
		businessNumber: F(e, "businessNumber"),
		corporateNumber: F(e, "corporateNumber"),
		address: F(e, "businessAddress"),
		revenue: Ha(e, "revenue"),
		operatingProfit: Ha(e, "operatingProfit"),
		netIncome: Ha(e, "netIncome"),
		totalAssets: Ha(e, "totalAssets"),
		totalLiabilities: Ha(e, "totalLiabilities"),
		ventureConfirmedAt: Va(e),
		ventureValidNow: Ba(e, Ua(t)),
		smeSize: za(e, Ua(t)),
		startupSaid: Vi(e)
	};
}
//#endregion
//#region src/tools/shared/toolStorage.ts
var Ga = null;
function Ka(e, t = Ga) {
	if (!t) return e;
	let n = `${e}@ws.${t}`;
	try {
		if (localStorage.getItem(n) === null) {
			let t = localStorage.getItem(e);
			t !== null && (localStorage.setItem(n, t), localStorage.removeItem(e));
		}
	} catch {}
	return n;
}
//#endregion
//#region src/tools/labcare/lib/assessmentOptions.ts
function qa(e) {
	return /유흥|카지노|사행|도박|가상자산|블록체인.?매매/.test(e ?? "");
}
//#endregion
//#region src/tools/labcare/lib/feasibility.ts
function Ja(e) {
	return e.withinStartup3y === !0 ? "within" : e.withinStartup3y === !1 ? "over" : e.withinStartup3y === null ? "unknown" : e.businessMonths <= 36 ? "within" : "over";
}
function Ya(e) {
	return e.sizeConfirmed !== !1 && e.companySize === "소기업" && Ja(e) === "within";
}
function Xa(e) {
	let t = Ja(e);
	return t === "over" ? !1 : e.sizeConfirmed === !1 || e.companySize === "소기업" && t === "unknown";
}
function Za(e) {
	if (e.isOverseasLab) return 5;
	if (e.isVenture || e.isResearcherFounded) return 2;
	switch (e.companySize) {
		case "소기업": return Ya(e) ? 2 : 3;
		case "중기업": return e.becameMediumWithinYear ? 3 : 5;
		case "중견기업": return 7;
		case "대기업": return 10;
	}
}
var Qa = [
	"인정 가능",
	"추가 확인 필요",
	"인정 어려움"
];
function $a(e, t) {
	let n = eo(e, t);
	return n.relaxed && n.rank === 0 && t.sizeConfirmed === !1 ? {
		rank: 1,
		note: `${n.note} — ★ 기업 규모를 골라야 중소기업 완화 기준을 쓸 수 있습니다`
	} : {
		rank: n.rank,
		note: n.note
	};
}
function eo(e, t) {
	let n = t.companySize === "소기업" || t.companySize === "중기업", r = e.major !== "비이공계", i = e.education === "박사" || e.education === "석사" || e.education === "학사", a = t.industryField === "산업디자인 분야" || t.industryField === "서비스 분야";
	if (r && i) return {
		rank: 0,
		note: "자연계 분야 학사 이상 — 자격 기준에 해당합니다"
	};
	if (e.cert === "기사 이상") return {
		rank: 0,
		note: n ? "기사 이상 국가기술자격 보유 — 자격 기준에 해당합니다" : "기사 이상 국가기술자격 보유 — 자격 기준에 해당합니다 (★ 중견·대기업도 같은 기준인지 확인 필요)"
	};
	if (n) {
		if (r && e.education === "전문학사(3년제)") return e.researchYears >= 1 ? {
			rank: 0,
			relaxed: !0,
			note: "자연계 3년제 전문학사 + 경력 1년 이상 — 중소기업 완화 기준에 해당합니다"
		} : {
			rank: 1,
			note: "자연계 3년제 전문학사 — 연구개발 경력 1년 이상 확인 필요"
		};
		if (r && e.education === "전문학사(2년제)") return e.researchYears >= 2 ? {
			rank: 0,
			relaxed: !0,
			note: "자연계 전문학사 + 경력 2년 이상 — 중소기업 완화 기준에 해당합니다"
		} : {
			rank: 1,
			note: "자연계 전문학사 — 연구개발 경력 2년 이상 확인 필요"
		};
		if (e.cert === "산업기사") return e.researchYears >= 2 ? {
			rank: 0,
			relaxed: !0,
			note: "산업기사 + 경력 2년 이상 — 중소기업 완화 기준에 해당합니다"
		} : {
			rank: 1,
			note: "산업기사 — 연구개발 경력 2년 이상 확인 필요"
		};
		if (e.education === "마이스터고·특성화고 졸업" || e.cert === "기능사") {
			let t = e.cert === "기능사" && e.education !== "마이스터고·특성화고 졸업" ? " (★ 기능사 + 4년 기준 확인 필요)" : "";
			return e.researchYears >= 4 ? {
				rank: 0,
				relaxed: !0,
				note: `마이스터고·특성화고 졸업 또는 기능사 + 경력 4년 이상 — 중소기업 완화 기준에 해당합니다${t}`
			} : {
				rank: 1,
				note: `마이스터고·특성화고/기능사 — 연구개발 경력 4년 이상 확인 필요${t}`
			};
		}
	}
	return !r && i && a ? {
		rank: 1,
		note: `${t.industryField} 주업종 — 비자연계 학사도 인정 가능성이 있으나 주업종·담당업무 연관성 확인 필요`
	} : {
		rank: 2,
		note: "현재 입력 기준 학력·자격·경력 요건이 확인되지 않습니다"
	};
}
function to(e, t) {
	let n = [], r = $a(e, t), i = r.rank;
	n.push(r.note);
	let a = (e) => {
		i = Math.max(i, e);
	};
	return e.fullTime || (a(2), n.push("비상근 — 연구전담요원은 상시 근무가 필요합니다 (상근 전환 전 인정 어려움)")), e.insured || (a(1), n.push("4대보험 가입(예정) 확인 필요 — 미가입 상태로는 등록이 어렵습니다")), e.isCeo ? Ya(t) && i === 0 ? (a(1), n.push("대표자 — 창업 3년 이내 소기업 예외 가능성 있음 (대표자 카드 참고, 전담성 확인 필요 · ★ 예외 세부 요건 확인)")) : i === 0 && Xa(t) ? (a(1), n.push("대표자 — 설립일·기업 규모를 확인해야 창업 3년 이내 소기업 예외를 볼 수 있습니다 (지금은 예외를 적용하지 않음)")) : (a(2), n.push("대표자 — 창업 3년 이내 소기업 외에는 연구전담요원 인정이 어렵습니다")) : (e.researchDedicated || (a(2), n.push("연구업무 전담이 아님 — 연구전담요원은 연구개발 업무만 전담해야 합니다")), e.hasOtherDuties && (a(2), n.push("생산·판매·관리 등 다른 업무 겸직 — 겸직 해소 전 인정이 어렵습니다")), e.isRegisteredExec && (a(1), n.push("등기임원 — 업무영역·전담성에 따라 인정이 제한될 수 있어 확인 필요"))), e.daytimeGradSchool && (a(1), n.push("주간 일반대학원 재학 — 원칙적으로 등록 불가하나, 국가연구개발사업 참여 석사과정 등 예외 해당 여부 확인 필요")), e.dutyDescription.trim() || (a(1), n.push("실제 담당할 연구업무 내용 입력 필요")), {
		candidate: e,
		verdict: Qa[i],
		notes: n
	};
}
var no = "창업 3년 경과 시 대표자는 연구전담요원에서 제외되므로, 사전에 변경신고 또는 연구전담요원 교체(충원)를 검토해야 합니다.";
function ro(e) {
	let t = e.candidates.find((e) => e.isCeo);
	if (!t) return {
		applicable: !1,
		verdict: "해당 없음",
		basis: "대표자를 연구전담요원 후보로 입력하지 않았습니다.",
		cautions: ["대표자 겸직을 검토하려면 후보자에 대표자를 추가해 주세요."],
		threeYearNote: ""
	};
	let n = Ya(e), r = Ja(e), i = $a(t, e), a = [];
	if (!n && Xa(e)) {
		let t = e.sizeConfirmed === !1;
		return {
			applicable: !0,
			verdict: "추가 확인 필요",
			basis: t ? "기업 규모를 아직 고르지 않아 대표자 예외(창업 3년 이내 소기업)를 적용하지 않았습니다." : "설립일을 몰라 창업 3년 이내인지 알 수 없습니다 — 대표자 예외(창업 3년 이내 소기업)를 적용하지 않았습니다.",
			cautions: [
				...t ? ["기업 규모를 골라 주세요."] : [],
				...r === "unknown" ? ["설립일을 적어야 창업 3년 이내 특례를 봅니다."] : [],
				"대표자는 기업경영 업무를 수행하므로 원칙적으로 연구전담요원이 될 수 없습니다."
			],
			threeYearNote: no
		};
	}
	return n ? i.rank >= 2 ? {
		applicable: !0,
		verdict: "인정 어려움",
		basis: "창업 3년 이내 소기업이지만, 현재 입력 기준 대표자의 학력·자격·경력 요건이 확인되지 않습니다.",
		cautions: [i.note],
		threeYearNote: no
	} : (a.push("대표자가 실제로 연구개발 업무를 수행하는지(전담성)에 대한 소명이 필요합니다."), a.push("★ 대표자 예외의 세부 요건은 편람으로 다시 확인하세요."), t.insured || a.push("대표자의 4대보험 가입 확인이 필요합니다."), t.dutyDescription.trim() || a.push("대표자가 담당할 연구업무 내용을 구체적으로 정리해 두세요."), i.rank === 1 ? {
		applicable: !0,
		verdict: "추가 확인 필요",
		basis: "창업 3년 이내 소기업 대표자로 예외 가능성은 있으나, 자격 요건(학력·경력 등)에 추가 확인이 필요합니다.",
		cautions: [i.note, ...a],
		threeYearNote: no
	} : {
		applicable: !0,
		verdict: "가능성 있음",
		basis: "창업 3년 이내 소기업의 대표자로서 자격 요건을 충족하는 것으로 보입니다. 연구업무 수행을 전제로 연구전담요원 포함 가능성이 있습니다 (현재 입력 기준).",
		cautions: a,
		threeYearNote: no
	}) : {
		applicable: !0,
		verdict: "인정 어려움",
		basis: `현재 입력 기준 ${e.companySize === "소기업" ? "창업일로부터 3년이 경과한 소기업" : `${e.companySize}${r === "within" ? " (창업 3년 이내라도 소기업이 아님)" : ""}`}으로, 대표자의 연구전담요원 겸직 예외(창업 3년 이내 소기업)에 해당하지 않습니다.`,
		cautions: ["대표자는 기업경영 업무를 수행하므로 원칙적으로 연구전담요원이 될 수 없습니다.", "벤처기업 여부와 관계없이, 예외는 '창업 3년 이내 소기업'에만 적용됩니다."],
		threeYearNote: no
	};
}
function io(e) {
	let t = [], n = "신고대상으로 보임", r = (e) => {
		let t = [
			"신고대상으로 보임",
			"추가 확인 필요",
			"신고대상 부적합 가능성"
		];
		t.indexOf(e) > t.indexOf(n) && (n = e);
	};
	return e.isExcludedIndustry && (r("신고대상 부적합 가능성"), t.push("제외 업종에 해당 — 신고대상이 아닐 가능성이 높습니다. 업종 분류 재확인이 필요합니다.")), e.isForProfit || (r("추가 확인 필요"), t.push("영리기업 여부 확인 필요 — 신고대상은 영리활동을 하는 기업이 원칙입니다.")), e.rndOnlyCompany ? (r("신고대상 부적합 가능성"), t.push("연구개발활동만 수행하는 회사 — 생산·판매·관리 등 기업경영 조직이 없으면 신고대상이 되지 않습니다.")) : e.hasBusinessOps || (r("추가 확인 필요"), t.push("기업경영 활동 인력(생산·판매·관리) 확인 필요 — 연구원 외 대표이사만 있는 회사는 인정이 어렵습니다. 외주 생산 기업도 상시종업원 1인 이상이 필요합니다.")), e.isSubUnit || (r("추가 확인 필요"), t.push("연구소/전담부서는 기업 조직도상 하부조직이어야 합니다 — 조직 구조 확인 필요.")), t.length === 0 && t.push("현재 입력 기준 신고대상 요건에 특이사항이 없습니다."), {
		verdict: n,
		notes: t
	};
}
function ao(e) {
	let t = [], n = e.negativeActivities, r = n.includes("수익 목적의 위탁연구 중심"), i;
	return e.activityNature === "해당 없음" ? (i = "부적합 가능성", t.push("새로운 개발·기술적 개선에 해당하는 활동이 확인되지 않습니다.")) : r ? (i = "부적합 가능성", t.push("수익창출 목적의 위탁연구가 주된 활동이면 연구개발활동으로 인정받기 어렵습니다. (공동연구·국책과제 수행을 위한 일부 위탁은 인정 가능)")) : e.activityNature === "애매함" ? (i = "보완 필요", t.push("연구개발 과제의 신규성·목표를 구체화하면 인정 가능성을 높일 수 있습니다.")) : n.length >= 3 ? (i = "부적합 가능성", t.push(`제외활동 성격(${n.slice(0, 3).join(", ")} 등)이 다수 확인됩니다 — 과제 재설계 검토가 필요합니다.`)) : n.length >= 1 ? (i = "보완 필요", t.push(`일부 활동(${n.join(", ")})은 연구개발 범위에서 제외됩니다 — 신고용 과제에서는 분리·보완이 필요합니다.`)) : (i = "연구개발활동 적합", t.push(e.activityNature === "새로운 제품·공정·서비스 개발" ? "사업화 이전 단계의 새로운 개발 활동으로 인정 가능성이 있습니다 (현재 입력 기준)." : "기존 제품·서비스의 기술적 개선 활동으로 인정 가능성이 있습니다 (현재 입력 기준).")), !e.preCommercial && i === "연구개발활동 적합" && (i = "보완 필요", t.push("사업화 이전 단계인지 확인 필요 — 이미 양산·판매 중인 기술의 단순 운영은 제외됩니다.")), {
		verdict: i,
		notes: t
	};
}
function oo(e) {
	let t = [];
	if (!e.hasSpace) return {
		verdict: "진행 어려움",
		notes: ["연구공간이 아직 없습니다 — 공간 확보 후 진행해야 합니다.", "독립공간(고정벽체+별도 출입문)이 원칙이며, 중소·벤처기업 등은 50㎡ 이하 칸막이 구분 예외가 있습니다."]
	};
	let n = e.sizeConfirmed !== !1 && (e.companySize === "소기업" || e.companySize === "중기업") || e.isVenture || e.isResearcherFounded || e.isInfoServiceOrSW && e.desiredType === "연구개발전담부서", r = "물적요건 충족", i = (e) => {
		let t = [
			"물적요건 충족",
			"추가 확인 필요",
			"보완 필요",
			"진행 어려움"
		];
		t.indexOf(e) > t.indexOf(r) && (r = e);
	};
	return e.independentSpace && e.fixedWallsAndDoor ? t.push("독립공간(고정벽체+별도 출입문) — 물적요건 원칙에 부합합니다.") : e.independentSpace && e.movableWallPossible ? (i("추가 확인 필요"), t.push("분리·이동 가능한 벽체(2m 이상)로 구분 — 신법상 인정 가능성이 있으나 전용공간 식별·관계법령 적합 여부 확인 필요.")) : e.spaceUnder50 && n ? (i("추가 확인 필요"), t.push("50㎡ 이하 + 파티션 구분(분리구역) — 중소·벤처·연구원창업 기업(또는 정보서비스/SW 전담부서) 예외 적용 가능성이 있습니다. 면적·구분 상태 확인 필요. ★ 50㎡ 예외 요건 확인 필요.")) : (!e.independentSpace || !e.fixedWallsAndDoor) && (i("보완 필요"), t.push("고정벽체와 별도 출입문이 확인되지 않습니다 — 독립공간 구성(또는 50㎡ 이하 예외 해당 여부) 보완이 필요합니다.")), e.adequateArea || (i("보완 필요"), t.push("연구전담요원이 상시 근무하기에 면적이 부족해 보입니다 — 좌석·기자재 배치 기준으로 재검토 필요.")), e.equipmentInSpace || (i("보완 필요"), t.push("연구기자재는 연구공간 안에 위치해야 합니다 — 기자재 배치 정리가 필요합니다.")), {
		verdict: r,
		notes: t
	};
}
var so = {
	"기업부설연구소 가능": "현재 입력 기준, 기업부설연구소 설립 요건을 충족하는 것으로 보입니다. 설립 전 증빙자료 확인이 필요합니다.",
	"연구개발전담부서 우선 추천": "현재 입력 기준, 연구개발전담부서부터 진행하는 것이 현실적입니다. 인력 보강 후 연구소 전환을 검토할 수 있습니다.",
	"보완 후 가능": "방향은 적합합니다. 보완 항목을 정리한 뒤 진행하는 것을 권장합니다 (보완 후 진행 권장).",
	"현재 진행 비추천": "현재 입력 기준으로는 인정이 어려워 보입니다. 선결 과제를 해결한 뒤 재검토를 권장합니다.",
	"추가 확인 필요": "현재 입력만으로는 판단이 어렵습니다. 표시된 확인 항목을 점검한 뒤 다시 판정해 주세요."
};
function co(e) {
	let t = e.candidates.map((t) => to(t, e)), n = t.filter((e) => e.verdict === "인정 가능").length, r = t.filter((e) => e.verdict === "추가 확인 필요").length, i = ro(e), a = io(e), o = ao(e), s = oo(e), c = Za(e), l = a.verdict === "신고대상 부적합 가능성" || o.verdict === "부적합 가능성", u = s.verdict === "보완 필요" || s.verdict === "진행 어려움" || o.verdict === "보완 필요", d = e.sizeConfirmed === !1, f = a.verdict === "추가 확인 필요" || s.verdict === "추가 확인 필요" || d, p = n >= c, m = n >= 1, h = e.desiredType === "연구개발전담부서", g, _;
	l || n === 0 && r === 0 ? (g = "현재 진행 비추천", _ = "추가 검토") : n === 0 ? (g = "추가 확인 필요", _ = "추가 검토") : h ? u ? (g = "보완 후 가능", _ = "연구개발전담부서") : f ? (g = "추가 확인 필요", _ = "연구개발전담부서") : (g = "연구개발전담부서 우선 추천", _ = "연구개발전담부서") : p ? u ? (g = "보완 후 가능", _ = "기업부설연구소") : f ? (g = "추가 확인 필요", _ = "기업부설연구소") : (g = "기업부설연구소 가능", _ = "기업부설연구소") : m ? u ? (g = "보완 후 가능", _ = "전담부서 선설립 후 연구소 전환") : f ? (g = "추가 확인 필요", _ = "전담부서 선설립 후 연구소 전환") : (g = "연구개발전담부서 우선 추천", _ = "전담부서 선설립 후 연구소 전환") : (g = "추가 확인 필요", _ = "추가 검토");
	let v = _ === "기업부설연구소" ? c : _ === "추가 검토" ? h ? 1 : c : 1, y = Math.max(0, v - n), b = [];
	d && b.push("★ 기업 규모를 골라 주세요 — 규모마다 연구소 인원 기준이 다릅니다 (소기업 3명·창업 3년 이내 2명 / 중기업 5명 / 중견기업 7명 / 대기업 10명)."), !d && e.companySize === "소기업" && Ja(e) === "unknown" && b.push("설립일을 적어야 창업 3년 이내 특례(연구원 2명 · 대표자 예외)를 봅니다 — 지금은 특례 없이 봤습니다."), !d && e.companySize === "중기업" && e.becameMediumWithinYear && b.push("★ 소기업→중기업 전환 1년 이내 3명 기준은 확인 필요 — 아니면 5명입니다."), a.verdict !== "신고대상으로 보임" && b.push(...a.notes.filter((e) => !e.includes("특이사항이 없습니다"))), o.verdict !== "연구개발활동 적합" && b.push(...o.notes), s.verdict !== "물적요건 충족" && b.push(...s.notes.filter((e) => !e.includes("부합합니다"))), y > 0 && b.push(`자격을 갖춘 연구전담요원 ${y}명 추가 확보가 필요합니다.`), r > 0 && b.push(`'추가 확인 필요' 후보 ${r}명의 자격(경력·전담성·4대보험 등) 증빙을 확인하세요.`), e.candidates.some((e) => !e.fullTime) && b.push("비상근 후보의 상근 전환이 필요합니다."), i.applicable && i.verdict !== "인정 어려움" && i.verdict !== "해당 없음" && b.push("대표자의 연구업무 전담성 소명 자료(업무분장 등)를 준비하세요.");
	let x = [];
	switch (g) {
		case "기업부설연구소 가능":
			x.push("현재 입력 기준 기업부설연구소 설립 추진이 가능해 보입니다."), x.push("연구원 자격 증빙(학위·경력·4대보험), 독립 연구공간 자료(도면·사진·현판), 연구개발활동 개요서를 준비하세요.");
			break;
		case "연구개발전담부서 우선 추천":
			h ? x.push("연구개발전담부서(전담요원 1명 이상) 설립 진행이 가능해 보입니다.") : (x.push(`기업부설연구소 인원 기준(${c}명) 대비 인정 가능 인원이 ${n}명입니다 — 전담부서부터 진행하는 것이 현실적입니다.`), x.push("연구개발전담부서로 먼저 설립한 뒤, 인력을 확충해 기업부설연구소로 전환하는 경로를 권장합니다."));
			break;
		case "보완 후 가능":
			x.push("방향은 적합합니다. 위 보완 항목을 해결한 뒤 진행을 권장합니다."), _ === "전담부서 선설립 후 연구소 전환" && x.push("보완과 함께 전담부서 선설립 → 연구소 전환 경로를 검토하세요.");
			break;
		case "현재 진행 비추천":
			x.push("현재 입력 기준으로는 설립 진행을 권장하지 않습니다."), x.push(l ? "신고대상 요건 또는 연구개발활동 적합성의 선결 과제를 먼저 해결한 뒤 재검토하세요." : "자격을 갖춘 연구전담요원 확보가 우선입니다.");
			break;
		case "추가 확인 필요":
			x.push("표시된 확인 항목(후보 자격·물적요건 등)을 점검한 뒤 다시 판정해 주세요."), x.push("설립 전 증빙자료(학위·경력증명·도면 등) 확인이 필요합니다.");
			break;
	}
	return {
		verdict: g,
		recommendedType: _,
		requiredResearchers: v,
		requiredForLab: c,
		eligibleCount: n,
		reviewCount: r,
		shortage: y,
		ceo: i,
		candidates: t,
		eligibility: a,
		activity: o,
		facility: s,
		improvements: b,
		strategy: x,
		summary: so[g]
	};
}
//#endregion
//#region src/tools/labcare/lib/deadlines.ts
var lo = /^(\d{4})-(\d{2})-(\d{2})$/;
function uo(e) {
	let t = lo.exec(e ?? "");
	if (!t) return null;
	let n = Number(t[1]), r = Number(t[2]) - 1, i = Number(t[3]), a = new Date(n, r, i);
	return a.getFullYear() !== n || a.getMonth() !== r || a.getDate() !== i ? null : a;
}
function fo(e, t) {
	let n = new Date(e.getFullYear(), e.getMonth() + t, 1), r = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
	return new Date(n.getFullYear(), n.getMonth(), Math.min(e.getDate(), r));
}
//#endregion
//#region src/tools/labcare/lib/startup.ts
function po(e, t, n = 3) {
	let r = uo(e);
	if (!r) return null;
	let i = new Date(t.getFullYear(), t.getMonth(), t.getDate());
	if (r.getTime() > i.getTime()) return null;
	let a = fo(r, n * 12);
	return i.getTime() <= a.getTime();
}
function mo(e, t) {
	let n = Fa(e, t);
	if (n === null) return "";
	let r = Math.floor(n / 12), i = n % 12;
	return r === 0 ? `${i}개월` : i === 0 ? `${r}년` : `${r}년 ${i}개월`;
}
function ho(e, t = 3) {
	let n = uo(e);
	if (!n) return "";
	let r = fo(n, t * 12);
	return `${r.getFullYear()}-${String(r.getMonth() + 1).padStart(2, "0")}-${String(r.getDate()).padStart(2, "0")}`;
}
//#endregion
//#region src/tools/shared/dayLabel.ts
function go(e, t) {
	let n = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e);
	if (!n) return e;
	let r = `${Number(n[2])}/${Number(n[3])}`;
	return t.slice(0, 4) === n[1] ? r : `${n[1]}.${Number(n[2])}.${Number(n[3])}`;
}
function _o(e) {
	let t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e);
	return t ? `${t[1]}.${Number(t[2])}.${Number(t[3])}` : e;
}
//#endregion
//#region src/tools/labcare/lib/assessForm.ts
var vo = 0;
function yo() {
	return vo += 1, {
		id: `cand-${Date.now()}-${vo}`,
		name: "",
		isCeo: !1,
		isRegisteredExec: !1,
		fullTime: !0,
		insured: !0,
		researchDedicated: !0,
		hasOtherDuties: !1,
		daytimeGradSchool: !1,
		education: "학사",
		major: "공학계열",
		cert: "없음",
		researchYears: 0,
		dutyDescription: ""
	};
}
function bo() {
	return {
		desiredType: "아직 모름",
		companyName: "",
		industry: "",
		customIndustry: !1,
		industryField: "과학기술 분야",
		isExcludedIndustry: !1,
		companySize: "소기업",
		sizeConfirmed: !1,
		isVenture: !1,
		isResearcherFounded: !1,
		establishedAt: "",
		becameMediumWithinYear: !1,
		employeeCount: "",
		isOverseasLab: !1,
		isForProfit: !0,
		hasBusinessOps: !0,
		rndOnlyCompany: !1,
		isSubUnit: !0,
		projectName: "",
		preCommercial: !0,
		activityNature: "새로운 제품·공정·서비스 개발",
		negativeActivities: [],
		hasSpace: !0,
		independentSpace: !0,
		fixedWallsAndDoor: !0,
		movableWallPossible: !1,
		spaceUnder50: !1,
		adequateArea: !0,
		equipmentInSpace: !0,
		isInfoServiceOrSW: !1,
		pick: 1,
		candidates: [yo()]
	};
}
var xo = "axmvp.tools.labcare.assessForm", So = (e) => e ? `${xo}.${e}` : Ka(xo), Co = "_savedAt";
function wo(e) {
	try {
		if (typeof localStorage > "u") return {};
		let t = localStorage.getItem(So(e)), n = t ? JSON.parse(t) : null;
		return n && typeof n == "object" ? n : {};
	} catch {
		return {};
	}
}
function To(e) {
	let t = bo();
	if (!e) return t;
	let n = t;
	for (let t of Object.keys(n)) {
		let r = e[t], i = n[t];
		r != null && (Array.isArray(i) ? Array.isArray(r) && (n[t] = r) : typeof r == typeof i && (n[t] = r));
	}
	return n;
}
function Eo(e, t) {
	let n = {}, r = [];
	return t.companyName && !e.companyName.trim() && (n.companyName = t.companyName, r.push("회사명")), t.industryText && !e.industry.trim() && (n.industry = t.industryText, n.customIndustry = !0, n.isExcludedIndustry = qa(t.industryText), r.push("업종")), t.establishedAt && !e.establishedAt && (n.establishedAt = t.establishedAt, r.push("설립일")), t.employeeCount !== null && e.employeeCount === "" && (n.employeeCount = String(t.employeeCount)), t.smeSize && !e.sizeConfirmed && (n.companySize = t.smeSize, n.sizeConfirmed = !0, r.push(`중소기업 확인서의 기업 규모(${t.smeSize})`)), t.ventureValidNow && !e.isVenture && (n.isVenture = !0, r.push("벤처기업 확인")), {
		patch: n,
		filled: r
	};
}
function Do(e, t) {
	let n = Fa(e.establishedAt, t);
	return {
		desiredType: e.desiredType,
		companyName: e.companyName,
		industry: e.industry,
		industryField: e.industryField,
		isExcludedIndustry: e.isExcludedIndustry,
		companySize: e.companySize,
		sizeConfirmed: e.sizeConfirmed,
		isVenture: e.isVenture,
		isResearcherFounded: e.isResearcherFounded,
		businessMonths: n ?? 999,
		withinStartup3y: po(e.establishedAt, t),
		becameMediumWithinYear: e.companySize === "중기업" && e.becameMediumWithinYear,
		employeeCount: Number(e.employeeCount) || 0,
		isOverseasLab: e.isOverseasLab,
		isForProfit: e.isForProfit,
		hasBusinessOps: e.hasBusinessOps,
		rndOnlyCompany: e.rndOnlyCompany,
		isSubUnit: e.isSubUnit,
		projectName: e.projectName,
		preCommercial: e.preCommercial,
		activityNature: e.activityNature,
		negativeActivities: e.negativeActivities,
		hasSpace: e.hasSpace,
		independentSpace: e.independentSpace,
		fixedWallsAndDoor: e.fixedWallsAndDoor,
		movableWallPossible: e.movableWallPossible,
		spaceUnder50: e.spaceUnder50,
		adequateArea: e.adequateArea,
		equipmentInSpace: e.equipmentInSpace,
		isInfoServiceOrSW: e.isInfoServiceOrSW,
		candidates: e.candidates
	};
}
function Oo(e) {
	return e.candidates.every((e) => !e.name.trim() && !e.dutyDescription.trim() && !e.researchYears && !e.isCeo && e.education === "학사" && e.cert === "없음");
}
var ko = (e) => `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-${String(e.getDate()).padStart(2, "0")}`;
function Ao(e, t, n, r, i) {
	if (t.withinStartup3y !== !0) return null;
	let a = ho(e.establishedAt);
	if (!a) return null;
	let o = ko(n), s = Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${o}T00:00:00Z`)) / 864e5);
	if (s < 0 || s + 1 > 180) return null;
	let c = r ? t : {
		...t,
		companySize: "소기업",
		sizeConfirmed: !0
	}, l = Za(c), u = Za({
		...c,
		withinStartup3y: !1,
		businessMonths: Math.max(c.businessMonths, 37)
	});
	if (u <= l) return null;
	let d = go(a, o), f = i !== null && i >= l && i < u ? ` — 지금 인정 ${i}명으로는 모자라요` : "";
	return {
		on: new Date(Date.parse(`${a}T00:00:00Z`) + 864e5).toISOString().slice(0, 10),
		end: a,
		before: l,
		after: u,
		card: `${d}까지 창업 3년 — 그 뒤엔 ${r ? "" : "소기업이면 "}연구전담요원 ${u}명(지금 ${l}명)${f}`,
		why: `${d}까지 창업 3년 — ${r ? "" : "소기업이면 "}그 전에 연구소 볼 때`,
		customer: r && s >= 1 ? `창업 3년 특례가 ${_o(a)}에 끝나기 전에` : ""
	};
}
var jo = {
	"기업부설연구소 가능": "good",
	"연구개발전담부서 우선 추천": "good",
	"보완 후 가능": "maybe",
	"현재 진행 비추천": "no",
	"추가 확인 필요": "need"
};
function Mo(e, t, n) {
	let r = Do(e, n), i = r.withinStartup3y, a = mo(e.establishedAt, n), o = [];
	!e.sizeConfirmed && !e.isVenture && !e.isResearcherFounded && !e.isOverseasLab && o.push("기업 규모(소기업 · 중기업)");
	let s = Oo(e);
	s && o.push("연구전담요원 후보(학위 · 전공 · 경력)"), e.establishedAt || o.push("설립일");
	let c = Za(r), l = Za({
		...r,
		companySize: "소기업",
		sizeConfirmed: !0
	}), u = o[0] !== "기업 규모(소기업 · 중기업)", d = [i === !0 ? `창업 3년 이내${a ? `(${a})` : ""}` : i === !1 && a ? `업력 ${a}` : "", u ? `기업부설연구소는 연구전담요원 ${c}명 · 연구개발전담부서는 1명이 필요해요` : `소기업이면 기업부설연구소는 연구전담요원 ${l}명 · 연구개발전담부서는 1명부터(중기업 5명)`].filter(Boolean).join(" — "), f = s || jo[t.verdict] !== "no" ? Ao(e, r, n, u, s ? null : t.eligibleCount) : null, p = f ? { soon: {
		on: f.on,
		why: f.why,
		card: f.card,
		customer: f.customer
	} } : {};
	if (s) return {
		tone: "need",
		verdict: t.verdict,
		headline: `연구소 설립 — ${o.slice(0, 2).join(" · ")}만 넣으면 바로 판정돼요`,
		detail: [d, f?.card ?? ""].filter(Boolean).join(" · "),
		needs: o,
		...p
	};
	let m = `인정 가능 ${t.eligibleCount}명 · 추가 확인 ${t.reviewCount}명 · 필요 ${t.requiredResearchers}명`, h = t.improvements[0] ?? "";
	return {
		tone: jo[t.verdict],
		verdict: t.verdict,
		headline: `${t.verdict} — ${t.recommendedType} · ${m}`,
		detail: [
			h,
			d,
			f?.card ?? ""
		].filter(Boolean).join(" · "),
		needs: o,
		...p
	};
}
function No(e) {
	return !!e && typeof e == "object" && !Array.isArray(e);
}
function Po(e) {
	let t = e.candidates;
	if (t !== void 0 && !(Array.isArray(t) && t.length > 0 && t.every((e) => No(e) && typeof e.id == "string"))) return !1;
	let n = e.negativeActivities;
	return !(n !== void 0 && !(Array.isArray(n) && n.every((e) => typeof e == "string")));
}
function Fo(e) {
	let t = null;
	for (let n of e?.toolResults ?? []) {
		if (n.toolKey !== "labcare") continue;
		let e = n.data;
		e?.kind !== "assess" || !No(e.form) || !Po(e.form) || (!t || Date.parse(n.createdAt) > Date.parse(t.at)) && (t = {
			form: e.form,
			at: n.createdAt
		});
	}
	return t;
}
function Io(e, t) {
	let n = e[Co], r = typeof n == "string" ? n : "", i = Object.keys(e).some((e) => e !== Co);
	return t ? i && r && Date.parse(r) >= Date.parse(t.at) ? {
		saved: e,
		from: "local",
		at: r
	} : {
		saved: t.form,
		from: "record",
		at: t.at
	} : {
		saved: e,
		from: i ? "local" : "none",
		at: r
	};
}
function Lo(e) {
	return Io(wo(e.id), Fo(e));
}
function Ro(e, t, n = Lo(e).saved) {
	let r = To(n), i = {
		...r,
		...Eo(r, Wa(e, t)).patch
	}, a = co(Do(i, t));
	return {
		form: i,
		result: a,
		line: Mo(i, a, t)
	};
}
//#endregion
//#region src/services/withholdingReport.ts
function zo(e) {
	let t = [...String(e || "").matchAll(/(20\d{2}-\d{2})\s*(\d{1,4})명/g)].map((e) => ({
		ym: e[1],
		n: Number(e[2])
	})).sort((e, t) => e.ym.localeCompare(t.ym)), n = t[t.length - 1];
	if (!n) return null;
	let r = `${Number(n.ym.slice(0, 4)) - 1}${n.ym.slice(4)}`, i = t.find((e) => e.ym === r);
	return i ? {
		now: n,
		before: i
	} : null;
}
//#endregion
//#region src/tools/employment/lib/dates.ts
function Bo(e, t) {
	return new Date(e, t, 0).getDate();
}
function Vo(e, t, n) {
	return !Number.isInteger(e) || !Number.isInteger(t) || !Number.isInteger(n) || e < 1800 || e > 2200 || t < 1 || t > 12 || n < 1 || n > Bo(e, t) ? null : {
		y: e,
		m: t,
		d: n
	};
}
function Ho(e) {
	if (e == null || e === "") return null;
	if (e instanceof Date) return Number.isNaN(e.getTime()) ? null : {
		y: e.getFullYear(),
		m: e.getMonth() + 1,
		d: e.getDate()
	};
	let t = String(e).trim();
	if (!t) return null;
	if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(t)) {
		let e = new Date(t);
		return Number.isNaN(e.getTime()) ? null : {
			y: e.getFullYear(),
			m: e.getMonth() + 1,
			d: e.getDate()
		};
	}
	let n = t.match(/^(\d{4})(\d{2})(\d{2})$/);
	if (n) return Vo(Number(n[1]), Number(n[2]), Number(n[3]));
	let r = t.match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*[.일]?$/);
	return r ? Vo(Number(r[1]), Number(r[2]), Number(r[3])) : null;
}
var Uo = (e) => e < 10 ? "0" + e : String(e);
function Wo(e) {
	return e.y + "-" + Uo(e.m) + "-" + Uo(e.d);
}
function Go(e) {
	let t = Ho(e);
	return t ? Wo(t) : "";
}
function Ko(e, t) {
	let n = Ho(e), r = Number(t);
	if (!n || !Number.isFinite(r)) return "";
	let i = n.y * 12 + (n.m - 1) + Math.trunc(r), a = Math.floor(i / 12), o = i - a * 12 + 1, s = Vo(a, o, Math.min(n.d, Bo(a, o)));
	return s ? Wo(s) : "";
}
function qo(e) {
	let t = Number(e);
	return !Number.isFinite(t) || t <= 0 ? 0 : Math.min(Math.floor(t), 72);
}
function Jo(e, t) {
	if (e == null || !Number.isFinite(e)) return null;
	if (e < 15 || e > 39) return "fail";
	let n = qo(t), r = e * 12 - n;
	return e * 12 + 11 - n < 420 ? "ok" : r >= 420 ? "fail" : "border";
}
//#endregion
//#region src/tools/employment/lib/claimRules.ts
var Yo = "2027-01-01", Xo = {
	kind: "unverified",
	window: ""
}, Zo = "2026-07-01", Qo = {
	doc: "고용창출장려금 · 고용안정장려금의 신청 및 지급에 관한 규정(고용노동부 고시 제2026-126호)",
	url: "https://www.moel.go.kr/info/lawinfo/instruction/view.do?bbs_seq=20261201922",
	effective: "2027.1.1 시행",
	checkedOn: Yo
}, $o = {
	doc: "고용보험법 시행령 제29조 · 시행규칙 제51조",
	url: "https://www.law.go.kr/법령/고용보험법시행규칙",
	effective: "2026.9.18 시행 · 2027.1.1 개정에도 그대로",
	checkedOn: Yo
}, es = {
	youth_jump: {
		programId: "youth_jump",
		baseLabel: "채용일",
		baseIsHire: !0,
		participate: {
			kind: "within",
			months: 3
		},
		claim: [{
			from: "2025-01-01",
			to: "2026-01-01",
			months: 2,
			count: "monthAfter",
			rounds: "each",
			finalMonth: 12,
			text: "2025년 채용분도 같음 — 6 · 9 · 12개월이 되는 날이 속한 달의 다음 달부터 2개월 안 · 채용 1년이 되는 달의 다음 달부터 2개월이 지나면 지원 제외",
			source: {
				doc: "2025년 청년일자리도약장려금 사업운영 지침 일부 개정안(2025.1)",
				url: "https://www.moel.go.kr/news/notice/noticeView.do?bbs_seq=20250100907",
				effective: "2025.1.1 ~ 12.31 채용분",
				checkedOn: "2026-12-22"
			}
		}, {
			from: "2026-01-01",
			to: "2027-01-01",
			months: 2,
			count: "monthAfter",
			rounds: "each",
			finalMonth: 12,
			text: "6 · 9 · 12개월이 되는 날이 속한 달의 다음 달부터 2개월 안 — 채용 1년이 되는 달의 다음 달부터 2개월이 지나면 지원 제외"
		}],
		layoff: {
			kind: "restricted",
			window: "채용 3개월 전 ~ 채용 후 1년 · 전체 근로자의 고용조정 이직(권고사직 포함)"
		},
		basis: "참여 신청 승인 뒤 채용이 원칙 — 먼저 채용했으면 채용일부터 3개월 안에 참여 신청",
		verified: !0,
		source: {
			doc: "2026년 청년일자리도약장려금 사업운영 지침(2026.10 개정)",
			url: "https://www.moel.go.kr/news/notice/noticeView.do?bbs_seq=20261000802",
			effective: "2026.1.1 ~ 12.31 채용분",
			checkedOn: Yo
		}
	},
	emp_promo: {
		programId: "emp_promo",
		baseLabel: "고용한 날",
		baseIsHire: !0,
		participate: { kind: "none" },
		claim: [{
			to: Zo,
			months: 12,
			count: "fromBase",
			rounds: "first",
			text: "고용한 날부터 12개월 안에 첫 신청(2026.6.30 까지 고용한 근로자) — 지나면 지원 제외"
		}, {
			from: Zo,
			months: 18,
			count: "fromBase",
			rounds: "first",
			text: "고용한 날부터 1년 6개월 안에 첫 신청(2026.7.1 부터 고용한 근로자) — 지나면 지원 제외"
		}],
		layoff: {
			kind: "restricted",
			window: "고용 3개월 전 ~ 고용 후 1년 · 고용조정 이직(그 근로자보다 나중에 고용한 사람은 제외)"
		},
		basis: "고용한 달의 다음 달부터 6개월마다 신청 · 6개월 이상 고용을 유지해야 지급 · 2회차 이후 회차의 신청기한은 고시에 따로 적혀 있지 않음",
		verified: !0,
		source: {
			...Qo,
			doc: "고용보험법 시행규칙 제45조 · " + Qo.doc + " 제19조"
		}
	},
	senior_continue: {
		programId: "senior_continue",
		baseLabel: "계속고용 시작일",
		baseIsHire: !1,
		participate: { kind: "none" },
		claim: [{
			months: 12,
			count: "quarterYear",
			rounds: "each",
			span: 3,
			text: "분기 마지막 날의 다음 날부터 1년 안 — 지나면 그 분기분은 신청할 수 없음"
		}],
		layoff: {
			kind: "none",
			window: "고시 · 가이드북에 감원 제한 조항 없음"
		},
		basis: "분기마다 신청 · 분기가 끝난 다음 날부터 1년 안",
		verified: !0,
		source: {
			doc: "고령자 고용안정지원금 지급 규정(고용노동부 고시 제2026-36호) 제12조 · 2026년 고령자 계속고용장려금 가이드북",
			url: "https://www.moel.go.kr/info/lawinfo/instruction/view.do?bbs_seq=20260501132",
			effective: "2026.6.1 시행",
			checkedOn: Yo
		}
	},
	parental_leave: {
		programId: "parental_leave",
		baseLabel: "육아휴직 종료일",
		baseIsHire: !1,
		participate: { kind: "none" },
		claim: [],
		layoff: {
			kind: "none",
			window: "시행령 제29조에 감원 제한 요건 없음"
		},
		basis: "휴직 시작 다음 달부터 3개월마다 50% · 나머지 50%는 끝난 뒤 6개월 계속 고용 후(직원이 스스로 그만둔 경우도 포함) — 종료일부터 12개월 안(나머지는 6개월이 지난 날 · 그 전에 그만뒀으면 이직한 다음 날부터 12개월 안)",
		endWindow: {
			months: 12,
			restAfter: 6
		},
		verified: !0,
		source: $o
	},
	parental_reduce: {
		programId: "parental_reduce",
		baseLabel: "근로시간 단축 종료일",
		baseIsHire: !1,
		participate: { kind: "none" },
		claim: [],
		layoff: {
			kind: "none",
			window: "시행령 제29조에 감원 제한 요건 없음"
		},
		basis: "단축 시작 다음 달부터 3개월마다 50% · 나머지 50%는 끝난 뒤 6개월 계속 고용 후(직원이 스스로 그만둔 경우도 포함) — 종료일부터 12개월 안(나머지는 6개월이 지난 날 · 그 전에 그만뒀으면 이직한 다음 날부터 12개월 안)",
		endWindow: {
			months: 12,
			restAfter: 6
		},
		verified: !0,
		source: $o
	},
	replace_worker: {
		programId: "replace_worker",
		baseLabel: "휴가 · 휴직 종료일",
		baseIsHire: !1,
		participate: { kind: "none" },
		claim: [],
		layoff: {
			kind: "restricted",
			window: "대체인력 사용 3개월 전 ~ 사용 후 1년 · 다른 근로자의 고용조정 이직(대체인력보다 나중에 고용한 사람은 제외) — 어기면 반환"
		},
		basis: "휴가 · 휴직 시작 다음 달부터 3개월마다 — 종료일부터 12개월 안(복직 뒤 1개월분은 그 1개월이 지난 날 · 대체인력이 그 전에 그만뒀으면 이직한 다음 날부터 12개월 안)",
		endWindow: {
			months: 12,
			restAfter: 1
		},
		verified: !0,
		source: $o
	},
	work_share: {
		programId: "work_share",
		baseLabel: "육아휴직 · 단축 종료일",
		baseIsHire: !1,
		participate: { kind: "none" },
		claim: [],
		layoff: {
			kind: "none",
			window: "시행령 제29조에 감원 제한 요건 없음"
		},
		basis: "업무분담 시작 다음 달부터 3개월마다 — 종료일부터 12개월 안",
		endWindow: { months: 12 },
		verified: !0,
		source: $o
	},
	disabled_emp: {
		programId: "disabled_emp",
		baseLabel: "장려금이 생긴 달",
		baseIsHire: !1,
		participate: { kind: "none" },
		claim: [],
		layoff: {
			kind: "none",
			window: "지급기준 고시에 감원 제한 조항 없음"
		},
		basis: "매월분을 다음 달 1일부터 신청(분기 · 반기 · 연 단위도 가능) · 3년이 지나면 소멸",
		verified: !0,
		source: {
			doc: "장애인고용촉진 및 직업재활법 제40조 · 장애인고용장려금 지급기준(고용노동부 고시 제2025-32호)",
			url: "https://www.kead.or.kr/edhowapply/cntntsPage.do?menuId=MENU0686",
			effective: "2025.6.11 시행",
			checkedOn: Yo
		}
	},
	regular_convert: {
		programId: "regular_convert",
		baseLabel: "정규직 전환일",
		baseIsHire: !1,
		participate: { kind: "before" },
		claim: [{
			months: 12,
			count: "baseNextMonth",
			rounds: "first",
			text: "전환한 달의 다음 달부터 12개월 안에 첫 신청 — 지나면 지원 제외"
		}],
		layoff: {
			kind: "none",
			window: "고시에 감원 제한 조항 없음"
		},
		basis: "참여 신청 · 승인 뒤 전환 — 전환한 달의 다음 달부터 12개월 안에 신청(3개월마다)",
		verified: !0,
		source: {
			...Qo,
			doc: Qo.doc + " 제19조"
		}
	},
	worklife45: {
		programId: "worklife45",
		baseLabel: "제도 시행일",
		baseIsHire: !1,
		participate: { kind: "before" },
		claim: [{
			months: 12,
			count: "baseNextMonth",
			rounds: "first",
			text: "시행한 달의 다음 달부터 12개월 안에 첫 신청 — 지나면 지원 제외"
		}],
		layoff: {
			kind: "none",
			window: "고시에 감원 제한 조항 없음"
		},
		basis: "근로조건을 바꾼 달의 다음 달부터 12개월 안에 신청(3개월마다)",
		verified: !0,
		source: {
			...Qo,
			doc: Qo.doc + " 제19조"
		}
	}
};
function ts(e) {
	return es[e]?.layoff ?? Xo;
}
function ns(e) {
	let t = es[e]?.source;
	return t ? `${t.doc}${t.effective ? `(${t.effective})` : ""} · ${t.checkedOn} 확인` : "";
}
//#endregion
//#region src/tools/employment/lib/constants.ts
var rs = 124e4, is = 126e4, as = (e) => Number(String(e || "").slice(0, 4)) || 0;
function os(e) {
	return as(e) >= 2027 ? is : rs;
}
function ss(e, t, n) {
	return e === "senior_continue" ? rs : os(e === "emp_promo" && t ? t : n);
}
//#endregion
//#region src/tools/employment/lib/hireWindow.ts
var cs = {
	min: 15,
	max: 34
};
//#endregion
//#region src/tools/employment/lib/programs.ts
function ls(e, t, n) {
	let r = [];
	for (let n = 0; n < t; n += 3) {
		let i = Math.min(3, t - n);
		r.push({
			month: n + i,
			amount: Math.round(e * i * .5),
			label: `${r.length + 1}차(${n + i}개월 · 절반)`
		});
	}
	return r.push({
		month: t + 6,
		amount: Math.round(e * t * .5),
		label: n
	}), r;
}
function us(e) {
	return Array.from({ length: 12 }, (t, n) => ({
		month: (n + 1) * 3,
		amount: e,
		label: `${Math.floor(n / 4) + 1}년 차 ${n % 4 + 1}분기`
	}));
}
var ds = {
	youth_jump: {
		id: "youth_jump",
		name: "청년일자리도약장려금",
		year: 2026,
		group: "신규채용",
		color: "#1D4ED8",
		totalAmount: 72e5,
		rounds: [
			{
				month: 6,
				amount: 36e5,
				label: "1차(6개월)"
			},
			{
				month: 9,
				amount: 18e5,
				label: "2차(9개월)"
			},
			{
				month: 12,
				amount: 18e5,
				label: "3차(12개월)"
			}
		],
		companyDocs: [
			"사업자등록증",
			"사업참여신청서",
			"사업주확인서",
			"협약서",
			"기업통장사본",
			"4대보험가입자명부",
			"개인정보동의서(사업주)",
			"고용보험취득확인서"
		],
		employeeDocs: [
			"근로계약서",
			"임금대장(6개월)",
			"급여이체확인서류",
			"개인정보동의서(근로자)",
			"최종학력확인서(졸업증명서)",
			"사실증명확인서"
		],
		hasEligibility: !0,
		isCustom: !1,
		isBuiltIn: !0,
		note: "수도권: 기업 720만(취업애로요건 필수). 비수도권(강화·옹진·가평·연천 포함): 기업 720만+청년 근속인센티브 480~720만(2026년 채용분). 사전신청 후 채용(예외: 입사일 기준 3개월 내). 6개월 유지 후 1차 지급. 평균 월급 450만 이하. 2027년 채용분은 1/25부터 — 수도권도 직무역량 프로그램 수료 청년이면 중소 · 중견 모두 대상 · 청년 몫 수도권 480만 · 비수도권 1,440~1,800만(고용노동부 발표) · 회차 · 기한은 새 지침으로 확인.",
		applyUrl: "고용24(work24.go.kr)",
		match: {
			cats: ["청년"],
			ageMin: 15,
			ageMax: 34,
			milExtend: !0,
			gender: "any",
			empTypes: ["정규직"],
			preApply: !0,
			companyMax: null,
			regionSensitive: !0,
			bosuFloor: !0
		}
	},
	work_exp: {
		id: "work_exp",
		name: "미래내일 일경험",
		year: 2026,
		group: "신규채용",
		color: "#2563EB",
		totalAmount: 14e5,
		rounds: [
			{
				month: 1,
				amount: 2e5,
				label: "1개월"
			},
			{
				month: 2,
				amount: 2e5,
				label: "2개월"
			},
			{
				month: 3,
				amount: 2e5,
				label: "3개월"
			},
			{
				month: 4,
				amount: 2e5,
				label: "4개월"
			}
		],
		companyDocs: [
			"사업자등록증",
			"사업참여신청서",
			"운영계획서",
			"협약서",
			"개인정보동의서"
		],
		employeeDocs: [
			"참여신청서",
			"동의서및서약서",
			"출근부",
			"수당지급확인서"
		],
		isCustom: !1,
		isBuiltIn: !0,
		note: "인턴형 기준 기업 월20만+멘토수당 별도. 청년 주35만 수당. 기업 고용보험 10인↑(예외 벤처/이노/메인). 청년 미취업·사업자등록 불가.",
		applyUrl: "고용24 / 1811-8447",
		match: {
			cats: ["청년"],
			ageMin: 15,
			ageMax: 34,
			milExtend: !0,
			gender: "any",
			empTypes: ["인턴"],
			preApply: !0,
			companyMax: null,
			regionSensitive: !1,
			bosuFloor: !1
		}
	},
	saeil_women: {
		id: "saeil_women",
		name: "새일여성인턴제",
		year: 2026,
		group: "신규채용",
		color: "#2563EB",
		totalAmount: 4e6,
		rounds: [
			{
				month: 1,
				amount: 8e5,
				label: "인턴1개월"
			},
			{
				month: 2,
				amount: 8e5,
				label: "인턴2개월"
			},
			{
				month: 3,
				amount: 8e5,
				label: "인턴3개월"
			},
			{
				month: 9,
				amount: 8e5,
				label: "고용유지1차"
			},
			{
				month: 15,
				amount: 8e5,
				label: "고용유지2차"
			}
		],
		companyDocs: [
			"사업자등록증",
			"사업참여신청서",
			"인턴약정서",
			"협약서",
			"기업통장사본"
		],
		employeeDocs: [
			"구직등록확인서",
			"근로계약서",
			"임금대장",
			"급여이체확인서류"
		],
		isCustom: !1,
		isBuiltIn: !0,
		note: "기업 최대 400만. 새일센터 연계·인턴약정 먼저. 고용보험 5인↑~1000인미만. 가족채용 영구배제.",
		applyUrl: "여성새로일하기센터(saeil.mogef.go.kr)",
		match: {
			cats: ["여성"],
			ageMin: null,
			ageMax: null,
			gender: "female",
			empTypes: ["인턴", "정규직"],
			preApply: !0,
			companyMax: 1e3,
			regionSensitive: !1,
			bosuFloor: !1,
			special: ["경력단절"]
		}
	},
	emp_promo: {
		id: "emp_promo",
		name: "고용촉진장려금",
		year: 2026,
		group: "신규채용",
		color: "#0284C7",
		totalAmount: 72e5,
		rounds: [{
			month: 6,
			amount: 36e5,
			label: "1회차(6개월)"
		}, {
			month: 12,
			amount: 36e5,
			label: "2회차(12개월)"
		}],
		companyDocs: [
			"사업자등록증",
			"고용촉진장려금 지급신청서",
			"근로계약서",
			"고용보험확인서"
		],
		employeeDocs: [
			"근로계약서",
			"월별급여대장",
			"급여이체증빙",
			"취업지원프로그램 이수증"
		],
		isCustom: !1,
		isBuiltIn: !0,
		note: "우선지원/중견 연 720만. 취업지원프로그램 이수자·중증장애인·여성가장 정규직(계약직은 1년 이상 계약 · 고시 별표 2 대상만). 월 보수 126만↑(2026년까지 고용한 사람은 124만↑). 고용한 날부터 12개월 안 첫 신청(2026.7.1 부터 고용한 근로자는 1년 6개월).",
		applyUrl: "고용24(work24.go.kr)",
		match: {
			cats: ["취약계층"],
			ageMin: null,
			ageMax: null,
			gender: "any",
			empTypes: ["정규직", "계약직"],
			preApply: !1,
			companyMax: null,
			regionSensitive: !1,
			bosuFloor: !0,
			special: ["프로그램이수"]
		}
	},
	senior_intern: {
		id: "senior_intern",
		name: "시니어 인턴십",
		year: 2026,
		group: "신규채용",
		color: "#2563EB",
		totalAmount: 55e5,
		rounds: [
			{
				month: 3,
				amount: 12e5,
				label: "1단계(3개월)"
			},
			{
				month: 9,
				amount: 15e5,
				label: "2단계(6개월)"
			},
			{
				month: 18,
				amount: 9e5,
				label: "3단계(18개월)"
			},
			{
				month: 24,
				amount: 9e5,
				label: "3단계(24개월)"
			},
			{
				month: 36,
				amount: 1e6,
				label: "3단계(36개월)"
			}
		],
		companyDocs: [
			"사업자등록증",
			"사업참여신청서",
			"협약서",
			"4대보험가입자명부"
		],
		employeeDocs: [
			"근로계약서",
			"사전교육 이수증",
			"월별급여대장"
		],
		isCustom: !1,
		isBuiltIn: !0,
		note: "일반형 최대 550만. 만60세↑. 한국노인인력개발원 사전승인 필수. 요양보호사·경비·청소 등 단순노무 제외.",
		applyUrl: "한국노인인력개발원 / seniorro.or.kr",
		match: {
			cats: ["고령자"],
			ageMin: 60,
			ageMax: null,
			gender: "any",
			empTypes: ["정규직", "인턴"],
			preApply: !0,
			companyMax: null,
			regionSensitive: !1,
			bosuFloor: !1
		}
	},
	disabled_emp: {
		id: "disabled_emp",
		name: "장애인 고용장려금",
		year: 2026,
		group: "신규채용",
		color: "#1E3A5F",
		totalAmount: 54e5,
		rounds: [{
			month: 1,
			amount: 45e4,
			label: "월(예시·중증여)"
		}],
		companyDocs: [
			"고용장려금 지급신청서",
			"장애인 근로자 명부",
			"근로계약서"
		],
		employeeDocs: [
			"장애인증명서",
			"근로계약서",
			"월별임금대장"
		],
		isCustom: !1,
		isBuiltIn: !0,
		note: "경증 남35/여50, 중증 남70/여90만 매월. 고용보험 가입+최저임금↑ 필수.",
		applyUrl: "한국장애인고용공단 e-신고(esingo.or.kr)",
		match: {
			cats: ["장애인"],
			ageMin: null,
			ageMax: null,
			gender: "any",
			empTypes: ["정규직", "계약직"],
			preApply: !1,
			companyMax: null,
			regionSensitive: !1,
			bosuFloor: !1,
			special: ["장애"]
		}
	},
	regular_convert: {
		id: "regular_convert",
		name: "정규직 전환 지원금",
		year: 2026,
		group: "재직자유지",
		color: "#475569",
		totalAmount: 72e5,
		rounds: [
			{
				month: 3,
				amount: 18e5,
				label: "1차(3개월)"
			},
			{
				month: 6,
				amount: 18e5,
				label: "2차(6개월)"
			},
			{
				month: 9,
				amount: 18e5,
				label: "3차(9개월)"
			},
			{
				month: 12,
				amount: 18e5,
				label: "4차(12개월)"
			}
		],
		companyDocs: [
			"사업참여신청서",
			"정규직전환 근로계약서",
			"사업자등록증",
			"취업규칙"
		],
		employeeDocs: [
			"전환 전 근로계약서",
			"전환 후 근로계약서",
			"월별임금대장"
		],
		isCustom: !1,
		isBuiltIn: !0,
		note: "기본 월40만+임금 20만원↑ 오르면 월20만 더=연720. 피보험자 5인↑ 30인미만 · 2027년 참여신청부터 30인↑ 우선지원대상 · 중견도 비정규직 청년(만 15~34세)을 바꾸면. 참여신청 · 승인 먼저(예산 한정). 6개월↑ 기간제→정규직. 먼저 전환하면 0원.",
		applyUrl: "고용24(work24.go.kr)",
		match: {
			cats: ["재직"],
			ageMin: null,
			ageMax: null,
			gender: "any",
			empTypes: ["계약직"],
			preApply: !0,
			companyMax: 30,
			regionSensitive: !1,
			bosuFloor: !0,
			special: ["정규직전환"]
		}
	},
	senior_continue: {
		id: "senior_continue",
		name: "고령자 계속고용 장려금",
		year: 2026,
		group: "재직자유지",
		color: "#475569",
		totalAmount: 108e5,
		rounds: us(9e5),
		companyDocs: [
			"지급신청서",
			"취업규칙(정년 명문화)",
			"재고용 근로계약서"
		],
		employeeDocs: ["근로계약서", "월별임금대장"],
		isCustom: !1,
		isBuiltIn: !0,
		note: "수도권 월30만(분기90만) 최대3년 1,080만. 비수도권 월40만(분기120만) 최대3년 1,440만(2026). 정년연장·폐지·재고용(1년 이상 계약) 취업규칙 필수 · 월 보수 124만↑. 우선지원대상·중견기업 · 60세 이상 피보험자 30% 이하 · 피보험자 30%(최대 30명)까지.",
		applyUrl: "고용24(work24.go.kr)",
		match: {
			cats: ["고령자", "재직"],
			ageMin: 55,
			ageMax: null,
			gender: "any",
			empTypes: ["정규직", "계약직"],
			preApply: !1,
			companyMax: null,
			regionSensitive: !0,
			bosuFloor: !0,
			special: ["정년도달"]
		}
	},
	worklife45: {
		id: "worklife45",
		name: "워라밸+4.5 프로젝트",
		year: 2026,
		group: "재직자유지",
		color: "#475569",
		totalAmount: 72e5,
		rounds: [
			{
				month: 3,
				amount: 18e5,
				label: "1분기"
			},
			{
				month: 6,
				amount: 18e5,
				label: "2분기"
			},
			{
				month: 9,
				amount: 18e5,
				label: "3분기"
			},
			{
				month: 12,
				amount: 18e5,
				label: "4분기"
			}
		],
		companyDocs: [
			"노사합의서",
			"사업참여신청서(재단)",
			"근태관리 증빙",
			"취업규칙"
		],
		employeeDocs: ["변경 근로계약서"],
		isCustom: !1,
		isBuiltIn: !0,
		note: "기존직원 1명당 — 20~50인미만 부분 월30만 · 전면 월50만 / 50인↑ 부분 월20만 · 전면 월40만(비수도권 등 월10만 더) · 1년. 2027년 참여신청부터 부분 = 주 2시간↑ 4시간미만 · 전면 = 주 4시간↑ 줄일 때(2시간 미만은 지원 없음) · 야간근로 줄이기도. 신규채용 1명당 월60~80만 더. 20인↑ 우선지원대상. 노사발전재단(nosa.or.kr) 사전신청.",
		applyUrl: "노사발전재단(nosa.or.kr)",
		match: {
			cats: ["재직"],
			ageMin: null,
			ageMax: null,
			gender: "any",
			empTypes: ["정규직", "계약직"],
			preApply: !0,
			companyMin: 20,
			companyMax: null,
			regionSensitive: !1,
			bosuFloor: !0,
			special: ["주4.5일제"]
		}
	},
	parental_leave: {
		id: "parental_leave",
		name: "육아휴직 지원금(사업주)",
		year: 2026,
		group: "육아",
		color: "#059669",
		totalAmount: 36e5,
		rounds: ls(3e5, 12, "나머지 절반(복직 6개월 뒤)"),
		companyDocs: [
			"육아휴직 확인서",
			"사업자등록증",
			"근로계약서"
		],
		employeeDocs: [
			"육아휴직 신청서",
			"가족관계증명서",
			"휴직 발령 증빙"
		],
		isCustom: !1,
		isBuiltIn: !0,
		note: "사업주 월30만(우선지원대상 · 30일↑ 허용 · 최대 1년 6개월). 휴직 중 3개월마다 절반 · 나머지 절반은 복직 뒤 6개월 계속 고용하면(그 전에 직원이 스스로 그만둬도 받음 — 퇴사 다음 날부터 12개월 안 신청). 남성 육아휴직 첫~세 번째 월20만 추가(2026년 기간은 월10만). 만12개월 이내 자녀 특례(첫3개월 월100만)는 2026년까지 시작한 휴직만. 회차는 12개월 휴직 예시.",
		roundBase: "휴직 시작일",
		applyUrl: "고용24(work24.go.kr)",
		match: {
			cats: ["육아"],
			ageMin: null,
			ageMax: null,
			gender: "any",
			empTypes: ["정규직", "계약직"],
			preApply: !1,
			companyMax: null,
			regionSensitive: !1,
			bosuFloor: !0,
			special: ["육아휴직"]
		}
	},
	parental_reduce: {
		id: "parental_reduce",
		name: "육아기 근로시간 단축(사업주)",
		year: 2026,
		group: "육아",
		color: "#059669",
		totalAmount: 36e5,
		rounds: ls(3e5, 12, "나머지 절반(단축 끝 6개월 뒤)"),
		companyDocs: [
			"근로시간 단축 확인서",
			"사업자등록증",
			"변경 근로계약서"
		],
		employeeDocs: [
			"단축 신청서",
			"가족관계증명서",
			"변경 근로계약서"
		],
		isCustom: !1,
		isBuiltIn: !0,
		note: "사업주 월30만(만12세↓ 자녀 · 1년, 육아휴직 안 쓴 기간 2배 더해 최대 3년). 단축 중 3개월마다 절반 · 나머지 절반은 단축 끝난 뒤 6개월 계속 고용하면(그 전에 직원이 스스로 그만둬도 받음 — 퇴사 다음 날부터 12개월 안 신청). 처음 허용한 사업장 월10만 추가는 2026년까지 시작한 단축만. 근로자 단축급여는 직원 본인 신청(회사 몫 아님). 회차는 12개월 예시.",
		roundBase: "단축 시작일",
		applyUrl: "고용24(work24.go.kr)",
		match: {
			cats: ["육아"],
			ageMin: null,
			ageMax: null,
			gender: "any",
			empTypes: ["정규직", "계약직"],
			preApply: !1,
			companyMax: null,
			regionSensitive: !1,
			bosuFloor: !0,
			special: ["근로시간단축"]
		}
	},
	replace_worker: {
		id: "replace_worker",
		name: "대체인력 지원금",
		year: 2026,
		group: "육아",
		color: "#047857",
		totalAmount: 21e6,
		rounds: [{
			month: 1,
			amount: 14e5,
			label: "월(예시·30인미만)"
		}],
		companyDocs: [
			"대체인력 채용 증빙",
			"육아휴직 확인서",
			"사업자등록증"
		],
		employeeDocs: [
			"대체인력 근로계약서",
			"월별임금대장",
			"급여이체증빙"
		],
		isCustom: !1,
		isBuiltIn: !0,
		note: "대체인력 1명 월최대 — 30인미만 140만 · 30인이상 130만(단축 대체 120만 · 시간 비례). 준 임금의 80%까지. 인수인계(시작 전 2개월 · 육아휴직 복직 뒤 1개월)도 같은 단가. 2026년부터 쓰는 동안 3개월마다 전액(2025년 이전에 뽑은 대체인력은 ★ 고용센터 확인). 총액은 30인미만 · 휴직 12개월 + 인수인계 3개월 예시. 업무분담 · 특례 육아휴직 지원금(2026년까지 시작한 휴직)과 중복 불가. 사용 3개월 전~1년 뒤 감원 시 반환.",
		roundBase: "대체인력 사용 시작일",
		applyUrl: "고용24 + 인재채움뱅크",
		match: {
			cats: ["육아"],
			ageMin: null,
			ageMax: null,
			gender: "any",
			empTypes: ["계약직", "정규직"],
			preApply: !1,
			companyMax: null,
			regionSensitive: !1,
			bosuFloor: !0,
			special: ["대체인력"]
		}
	},
	work_share: {
		id: "work_share",
		name: "동료 업무분담 지원금",
		year: 2026,
		group: "육아",
		color: "#059669",
		totalAmount: 6e5,
		rounds: [{
			month: 1,
			amount: 6e5,
			label: "월(예시·30인미만)"
		}],
		companyDocs: ["업무분담수당 지급 증빙", "육아휴직 확인서"],
		employeeDocs: ["임금명세서(업무분담수당 명시)"],
		isCustom: !1,
		isBuiltIn: !0,
		note: "동료에게 실제로 준 업무분담 수당만큼(임금명세서에 따로) — 육아휴직 월최대 30인미만 60만 · 30인이상 40만 · 단축 20만 · 배우자 출산휴가 1명당 60만/40만 한 번. 같은 휴직에 대체인력과 중복 불가. 회차 · 총액은 한 달(30인미만) 예시.",
		roundBase: "업무분담 시작일",
		applyUrl: "고용24(work24.go.kr)",
		match: {
			cats: ["육아"],
			ageMin: null,
			ageMax: null,
			gender: "any",
			empTypes: ["정규직", "계약직"],
			preApply: !1,
			companyMax: null,
			regionSensitive: !1,
			bosuFloor: !0,
			special: ["업무분담"]
		}
	},
	emp_retention: {
		id: "emp_retention",
		name: "고용유지지원금",
		year: 2026,
		group: "재직자유지",
		color: "#475569",
		totalAmount: 6e6,
		rounds: [
			{
				month: 1,
				amount: 15e5,
				label: "1개월"
			},
			{
				month: 2,
				amount: 15e5,
				label: "2개월"
			},
			{
				month: 3,
				amount: 15e5,
				label: "3개월"
			},
			{
				month: 4,
				amount: 15e5,
				label: "4개월"
			}
		],
		companyDocs: [
			"고용유지조치계획서",
			"사업자등록증",
			"임금대장",
			"고용보험 피보험자 명부",
			"휴업·단축 협약서"
		],
		employeeDocs: [
			"고용유지조치 동의서",
			"월별임금대장",
			"출근부(단축 확인)"
		],
		isCustom: !1,
		isBuiltIn: !0,
		note: "경영 위기 시 해고 대신 휴업·단축 선택 기업 지원. 우선지원 2/3, 대규모 1/2 보전. 연간 최대 180일(고용위기지역 등 특례). 사전 계획 신청 필수.",
		applyUrl: "고용24(work24.go.kr)",
		match: {
			cats: ["재직"],
			ageMin: null,
			ageMax: null,
			gender: "any",
			empTypes: ["정규직", "계약직"],
			preApply: !0,
			companyMax: null,
			regionSensitive: !1,
			bosuFloor: !1
		}
	},
	job_sharing: {
		id: "job_sharing",
		name: "일자리함께하기 지원금",
		year: 2026,
		group: "재직자유지",
		color: "#475569",
		totalAmount: 72e5,
		rounds: [
			{
				month: 3,
				amount: 18e5,
				label: "1분기"
			},
			{
				month: 6,
				amount: 18e5,
				label: "2분기"
			},
			{
				month: 9,
				amount: 18e5,
				label: "3분기"
			},
			{
				month: 12,
				amount: 18e5,
				label: "4분기"
			}
		],
		companyDocs: [
			"사업참여신청서",
			"노사합의서(단축협약)",
			"취업규칙",
			"4대보험 피보험자 명부",
			"근태관리 증빙"
		],
		employeeDocs: ["변경 근로계약서", "월별임금대장"],
		isCustom: !1,
		isBuiltIn: !0,
		note: "새로 신청을 받지 않아요(2024년 1월부터 신규 지원 종료 — 고용노동부 고시). 그 전에 승인받은 회사의 남은 회차만.",
		applyUrl: "고용24(work24.go.kr)",
		match: {
			cats: ["재직"],
			ageMin: null,
			ageMax: null,
			gender: "any",
			empTypes: ["정규직"],
			preApply: !0,
			companyMin: null,
			companyMax: null,
			regionSensitive: !1,
			bosuFloor: !1,
			special: ["일자리나누기"]
		}
	}
}, fs = { senior_continue: {
	totalAmount: 144e5,
	rounds: us(12e5)
} };
function ps(e, t) {
	let n = fs[e.id], r = ds[e.id];
	return !n || !r || t !== "비수도권" || e.totalAmount !== r.totalAmount ? e : {
		...e,
		totalAmount: n.totalAmount,
		rounds: n.rounds.map((e) => ({ ...e }))
	};
}
var ms = [
	"youth_jump",
	"emp_promo",
	"senior_continue",
	"senior_intern",
	"saeil_women"
];
function hs(e, t) {
	let n = 0;
	for (let r of e || []) {
		let e = ds[r.key];
		!e || !ms.includes(r.key) || (n += (Number(r.candidateCount) || 0) * Math.round(ps(e, t).totalAmount / 1e4) * 1e4);
	}
	return n;
}
Object.values(ds);
//#endregion
//#region src/services/workRules.ts
function gs(e) {
	return e.trim() ? /조항 없음/.test(e) ? "no" : /조항 있음|정년 폐지|계속고용 제도 있음/.test(e) ? "yes" : null : null;
}
function _s(e) {
	let t = String(e || "");
	if (/정\s*년\s*(?:없음|폐지)(?!\s*(?:을|를)?\s*(?:검토|예정|계획|추진|고려))/.test(t)) return {
		age: null,
		abolished: !0
	};
	let n = /정\s*년\s*(?:나이)?\s*(?:은|는|:)?\s*(?:만\s*)?(\d{2})\s*세/.exec(t) ?? /(?:만\s*)?(\d{2})\s*세\s*(?:로\s*)?정\s*년/.exec(t), r = n ? Number(n[1]) : NaN;
	return {
		age: r >= 55 && r <= 75 ? r : null,
		abolished: !1
	};
}
function vs(e) {
	let t = String(e || "");
	return t.trim() ? _s(t).abolished ? "abolish" : /조항\s*없음/.test(t) ? "none" : /재\s*고\s*용/.test(t) && /있음|조항/.test(t) ? "rehire" : /연\s*장/.test(t) && !/연\s*장\s*(?:을|를)?\s*(?:검토|예정|계획|추진|고려)/.test(t) ? "extend" : null : null;
}
function ys(e) {
	let t = String(e ?? ""), n = _s(t), r = vs(t), i = !!t.trim();
	return n.abolished || r === "abolish" ? {
		basis: "abolished",
		age: 60,
		written: null,
		type: "abolish",
		filled: i
	} : r === "extend" ? {
		basis: "extended",
		age: 60,
		written: n.age,
		type: r,
		filled: i
	} : n.age === null ? {
		basis: "legalMin",
		age: 60,
		written: null,
		type: r,
		filled: i
	} : {
		basis: "rule",
		age: Math.max(60, n.age),
		written: n.age,
		type: r,
		filled: i
	};
}
var bs = (e) => e ? `${e.slice(0, 4)}년 ${e.slice(5)}분기` : "", xs = (e) => `${e.slice(0, 4)}-${String((Number(e.slice(5)) - 1) * 3 + 1).padStart(2, "0")}-01`, Ss = (e) => {
	let t = Ho(Ko(xs(e), 3));
	return t ? (/* @__PURE__ */ new Date(Date.UTC(t.y, t.m - 1, t.d) - 864e5)).toISOString().slice(0, 10) : "";
};
es.senior_continue?.claim[0]?.text, ns("senior_continue").replace(/\s*제\d+조/, "");
function Cs(e, t, n) {
	let r = e;
	if (!r || typeof r.soon != "number" || typeof r.later != "number" || r.soon + r.later <= 0) return "";
	let i = r.soon + r.later, a = typeof r.asOf == "string" && /^\d{4}-\d{2}$/.test(r.asOf) ? `${Number(r.asOf.slice(0, 4))}년 ${Number(r.asOf.slice(5, 7))}월 진단` : "", o = t ? Go(t) : "";
	if (n != null) {
		let e = ys(n);
		if (e.basis !== r.basis || e.age !== r.age || (e.type ?? null) !== (r.type ?? null)) return `정년 도래 예정 ${i}명${a ? `(${a})` : ""} — 그 뒤 정년 · 계속고용 칸이 바뀌었어요 · 명부를 다시 진단해 주세요`;
	}
	let s = typeof r.firstQ == "string" && /^\d{4}-[1-4]$/.test(r.firstQ) ? r.firstQ : "";
	if (s && o && Ss(s) < o) return `정년 도래 예정${a ? `(${a})` : ""} — 진단 뒤 정년에 이른 직원이 있어요 · 명부를 다시 진단해 주세요`;
	let c = `5년 안 ${i}명${r.soon > 0 ? `(1년 안 ${r.soon}명)` : ""}`, l = r.basis === "rule" && typeof r.age == "number" ? `회사 정년 ${r.age}세 기준` : r.basis === "extended" ? "정년을 늘린 회사 · 늘리기 전 정년 확인 전" : r.basis === "abolished" ? "정년 폐지 회사 · 없애기 전 정년 확인 전" : "정년 규정 확인 전 · 만 60세 기준 참고", u = r.type === "rehire" ? "계속고용 대상 확인 상담" : r.type === "extend" || r.type === "abolish" ? "시행일 · 종전 정년 확인 상담" : r.type === "none" ? "계속고용제도 준비 상담" : "정년 · 계속고용 조항 확인 상담";
	return `정년 도래 예정 ${c}${s ? ` · 첫 도래 ${bs(s)}` : ""}(${l}${a ? ` · ${a}` : ""}) — ${u}`;
}
//#endregion
//#region src/tools/employment/lib/unclaimed.ts
function ws(e, t) {
	let n = e;
	if (!n || typeof n.open != "number" || n.open <= 0) return "";
	let r = t ? Go(t) : "", i = typeof n.nearest == "string" && /^\d{4}-\d{2}-\d{2}$/.test(n.nearest) && (!r || n.nearest >= r) ? n.nearest : "", a = i && typeof n.urgent == "number" && n.urgent > 0 ? `임박 ${n.urgent}건 포함 ` : "", o = i ? ` · 가장 가까운 기한 ${Number(i.slice(5, 7))}/${Number(i.slice(8, 10))}` : "";
	return `미청구 지원금 확인할 것 ${a}${n.open}건${o}`;
}
//#endregion
//#region src/services/toolResultGroups.ts
function Ts(e, t) {
	return e.toolResults.find((e) => e.toolKey === t) ?? null;
}
function Es(e) {
	return e.toolResults.find((e) => e.toolKey === "employment" && e.data?.tab === "roster") ?? null;
}
//#endregion
//#region src/certification/rules/renewalRules.ts
var Ds = {
	noticeDays: 120,
	todoDays: 90,
	graceDaysAfter: 30,
	openDays: 90,
	byDays: 35,
	why: "운영규정 제15조① — 만료 90일 전부터 만료 후 30일까지 연장 신청(만료 전 확정은 35일 전까지 신청)"
}, Os = {
	noticeDays: 120,
	todoDays: 90,
	graceDaysAfter: 0,
	why: "인증기관 갱신심사 일정(3년) — 인증기관과 심사 날짜를 먼저 잡기"
}, ks = {
	noticeDays: 120,
	todoDays: 60,
	graceDaysAfter: 30,
	byDays: 140,
	why: "확인요령 제19조(고시 제2025-28호) — 만료 2개월 전 ~ 만료 후 1개월 안에 재확인 신청하면 만료 다음 날부터 이어짐"
}, As = {
	innobiz: { rule: Ds },
	mainbiz: { rule: Ds },
	venture: {
		rule: ks,
		dated: [{
			until: "2027-02-20",
			...ks
		}, {
			from: "2027-02-21",
			noticeDays: 180,
			todoDays: 150,
			graceDaysAfter: 0,
			openDays: 180,
			byDays: 140,
			why: "확인요령 제19조(고시 제2026-68호, 2027-02-21 시행) — 만료 140일 전까지 요청 · 만료 전에 확인을 받아야 이어짐(6개월 전 안내)"
		}]
	},
	iso9001: { rule: Os },
	iso14001: { rule: Os },
	iso45001: { rule: Os }
}, js = "2026-10-07", Ms = "이노비즈넷 혜택 안내(innobiz.net, 2026-02 갱신) — 2026-10-07 확인 · 기관 규정 원문 대조 전", Ns = "중소벤처24 메인비즈 혜택 안내(smes.go.kr/mainbiz) — 2026-10-07 확인 · 기관 규정 원문 대조 전", Ps = {
	key: "innobiz",
	label: "이노비즈",
	summary: "기술혁신형 중소기업 — 기술 경쟁력과 혁신 시스템을 갖춘 중소기업 확인",
	law: "중소기업 기술혁신 촉진법 제15조",
	sources: [
		{
			name: "기술혁신형 중소기업(Inno-Biz) 제도 운영규정",
			version: "중소벤처기업부고시 제2026-44호",
			effective: "2026-06-22",
			url: "https://www.law.go.kr/LSW/admRulLsInfoR.do?admRulSeq=2100000280952"
		},
		{
			name: "이노비즈넷 인증 안내",
			version: "공식 누리집",
			effective: "2026-02-01",
			url: "https://www.innobiz.net/authen/authen2_1.asp"
		},
		{
			name: "운영규정 별표1 바이오산업 및 환경산업 해당 산업분류표(산업분류 + 기술분류)",
			version: "고시 제2026-44호 별표1",
			effective: "2026-06-22",
			url: "https://www.law.go.kr/LSW/flDownload.do?flSeq=166082013"
		}
	],
	checkedAt: js,
	unverified: ["기술보증기금 개별기술수준 평가표의 항목별 배점(이노비즈넷 한글 파일 — 4영역 · 약 34항목 · 14등급까지만 확인)", "혜택 숫자(보증료 · 조달 가점 · 세무조사 유예 기간)는 이노비즈넷 안내 기준 — 기보 · 조달청 · 국세청 규정 원문 대조 전"],
	validYears: 3,
	renewalNote: "확인서 발급일부터 3년(제12조④). 만료 90일 전부터 만료 후 30일까지 연장 신청(제15조①) — 만료 전에 확정되려면 만료 35일 전까지 신청. 연장은 기술 · 경영진단 60점 이상(별표4). 만료 후 30일이 지나면 신규로. 연장되면 번호 앞에 R.",
	prepareDaysBefore: 90,
	renewal: As.innobiz.rule,
	officialScores: [
		{
			label: "온라인 자가진단",
			value: "1,000점 중 650점 이상이어야 현장평가 신청"
		},
		{
			label: "현장평가(기술보증기금)",
			value: "기술혁신시스템 700점 이상 그리고 기술평가등급 B등급 이상"
		},
		{
			label: "확인서 등급",
			value: "700~799점 A · 800~899점 AA · 900점 이상 AAA"
		},
		{
			label: "기술혁신시스템 평가표(별표3, 제조업)",
			value: "기술혁신능력 300 · 기술사업화능력 300 · 기술혁신경영능력 200 · 기술혁신성과 200(업종마다 배점 다름)"
		},
		{
			label: "연장(별표4 기술 · 경영진단)",
			value: "100점 중 60점 이상"
		},
		{
			label: "신청 제외(제3조②)",
			value: "체납정보 등록 · 어음 거래정지 · 파산 · 회생(정상 이행 중 예외) · 별표2 제외 업종 · 최근 3년 안: 체불사업주 명단 공개 · 산업재해 발생건수 등 공표 · 공정거래 법령 위반 시정명령 · 보조금법 위반 참여제한(2026-06-22 신설)"
		}
	],
	procedure: [
		"이노비즈넷 가입 · 재무 입력",
		"온라인 자가진단(650점 이상)",
		"기술사업계획서 작성",
		"수수료 납부(신규 77만원)",
		"기술보증기금 현장평가",
		"지방중소벤처기업청 확인서 발급"
	],
	fee: "신규 77만원 · 연장 44만원(부가세 포함 · 운영규정 제18조 70만 · 40만원 + 부가세). 벤처(연구개발기업 유형) 확인 6개월 안이면 신규 55만 · 연장 33만원",
	benefits: [
		{
			id: "kibo",
			title: "기술보증 우대",
			detail: "기술보증기금 보증에서 우대받을 수 있음(한도 · 보증료 — 기보 심사로 정해짐)",
			tags: ["guarantee", "funding"],
			conditional: !0,
			figure: "한도 30억→50억(최대 70억) · 보증료 0.2%p 감면",
			source: Ms,
			target: "기보 보증을 쓰는 업체 · 심사 결과에 따라"
		},
		{
			id: "procurement",
			title: "조달 · 공공 입찰 가점",
			detail: "조달청 적격심사 신인도 가점을 받을 수 있음 — 공고별 확인",
			tags: ["procurement", "trust"],
			conditional: !0,
			figure: "물품 2.0~2.5점 · 일반용역 1.5점",
			source: Ms,
			target: "조달 입찰에 참여하는 업체"
		},
		{
			id: "tax_audit",
			title: "정기 세무조사 유예",
			detail: "국세청 정기 세무조사 선정에서 유예될 수 있음",
			tags: ["tax_audit"],
			conditional: !0,
			figure: "수도권 2년 · 지방 3년 · 관세조사 1년",
			source: Ms,
			target: "국세청 요건에 맞는 업체"
		},
		{
			id: "patent_fast",
			title: "특허 우선심사",
			detail: "특허 출원 우선심사를 신청할 수 있음",
			tags: ["ip"],
			conditional: !0,
			source: Ms,
			target: "특허를 출원하는 업체"
		},
		{
			id: "rnd",
			title: "정부 R&D 우대",
			detail: "중기부 R&D 과제에서 우대되는 사업이 있음 — 공고별 확인",
			tags: ["rnd"],
			conditional: !0,
			source: Ms
		},
		{
			id: "military",
			title: "병역지정업체 가점",
			detail: "산업기능요원 · 전문연구요원 지정에 가점이 있음",
			tags: ["hiring"],
			conditional: !0,
			figure: "산업기능요원 4점 · 전문연구요원 5점",
			source: Ms,
			target: "병역지정업체를 신청하는 업체"
		},
		{
			id: "escrow",
			title: "기술임치 수수료 감면",
			detail: "기술임치 수수료를 감면받을 수 있음",
			tags: ["ip"],
			conditional: !0,
			figure: "1/3 감면",
			source: Ms
		}
	],
	evidence: [
		{
			id: "fin3",
			label: "최근 3년 재무제표",
			why: "이노비즈넷 재무 입력 · 현장평가 재무 지표"
		},
		{
			id: "biz_reg",
			label: "사업자등록증",
			why: "기본 확인"
		},
		{
			id: "lab_cert",
			label: "기업부설연구소 · 전담부서 인정서",
			why: "기술개발 체제(연구조직) 증빙"
		},
		{
			id: "patent",
			label: "특허 · 지식재산권 등록증",
			why: "기술 혁신 성과 증빙"
		},
		{
			id: "rnd_records",
			label: "연구개발 과제 · 연구노트 기록",
			why: "기술개발 활동 증빙"
		},
		{
			id: "org_chart",
			label: "조직도 · 인력 현황",
			why: "기술 인력 · 조직 체계"
		},
		{
			id: "biz_plan",
			label: "기술사업계획서",
			why: "현장평가 제출 자료"
		},
		{
			id: "quality",
			label: "품질 · 인증 현황(ISO 등)",
			why: "기술사업화 · 품질 관리 증빙"
		}
	]
}, Fs = {
	key: "mainbiz",
	label: "메인비즈",
	summary: "경영혁신형 중소기업 — 경영 혁신 활동으로 경쟁력을 높인 중소기업 확인",
	law: "중소기업 기술혁신 촉진법 제15조의3",
	sources: [
		{
			name: "경영혁신형 중소기업(Main-Biz) 제도 운영규정",
			version: "중소벤처기업부고시 제2026-45호",
			effective: "2026-06-22",
			url: "https://www.law.go.kr/LSW/admRulLsInfoR.do?admRulSeq=2100000280984"
		},
		{
			name: "중소벤처24 메인비즈 안내",
			version: "공식 누리집",
			effective: "2026-06-22",
			url: "https://www.smes.go.kr/mainbiz"
		},
		{
			name: "중소벤처24 메인비즈 절차 및 방법(현장평가 준비서류)",
			version: "공식 누리집",
			effective: "2026-10-07",
			url: "https://www.smes.go.kr/mainbiz/usr/mainbizInfo/mainbizGuide.do"
		},
		{
			name: "메인비즈 평가지표 개편 안내 · 시행일 2026-06-22",
			version: "메인비즈넷 공지(2026-05-26 · 2026-06-05)",
			effective: "2026-06-22",
			url: "https://www.smes.go.kr/mainbiz/usr/board/comNotice.do"
		},
		{
			name: "경영혁신형 중소기업 평가지표 [별표 1] <개정 2026. 06. 22.> — 업종별 5종(신규 · 연장)",
			version: "메인비즈넷 자료실 2026-06-26(운영규정 제6조① \"메인비즈넷을 통하여 고시한 별표 1\") · 국가법령정보센터 첨부 별표1은 아직 2022판",
			effective: "2026-06-22",
			url: "https://www.smes.go.kr/mainbiz/usr/comDataView.do?seq_no=5043"
		},
		{
			name: "메인비즈 제도안내(제외 업종 · 사업자 구분)",
			version: "공식 누리집 — 운영규정 제3조① 본문 표와 같음",
			effective: "2026-06-22",
			url: "https://www.smes.go.kr/mainbiz/usr/mainbizInfo/descriptMainbiz.do"
		}
	],
	checkedAt: js,
	unverified: ["혜택 숫자(보증료 · 조달 가점 · 세무조사 유예 기간)는 중소벤처24 안내 기준 — 기관 규정 원문 대조 전", "제외 업종 'I55~56' 중 음식점업(KSIC 561) · 비알콜 음료점(5622)도 제외인지 — 표 이름은 '숙박업 및 주점업'뿐(메인비즈 고객센터 확인 필요)"],
	validYears: 3,
	renewalNote: "확인서 발급일부터 3년(제12조③). 만료 90일 전부터 만료 후 30일까지 연장 신청(제15조①) — 만료 전에 확정되려면 만료 35일 전까지 신청. 연장은 경영혁신 진단 700점 이상(별표2). 연장되면 번호 앞에 R.",
	prepareDaysBefore: 90,
	renewal: As.mainbiz.rule,
	officialScores: [
		{
			label: "자가진단",
			value: "600점 이상"
		},
		{
			label: "현장평가(신용보증기금 · 기술보증기금 · 한국생산성본부 중 선택)",
			value: "1,000점 중 700점 이상"
		},
		{
			label: "다른 길",
			value: "생산성경영시스템(PMS) 3등급 이상 · 인증 후 1년 이내면 자가진단 없이 신청"
		},
		{
			label: "평가 영역(별표1, 2026-06-22 개편)",
			value: "경영혁신 인프라 350 · 경영혁신 활동 400 · 경영혁신 성과 250 = 1,000점(가족친화기업 가점 20) — 자가진단 · 현장평가 같은 지표, 기준점수만 다름"
		},
		{
			label: "신청 제외(제3조②)",
			value: "체납정보 등록 · 어음 거래정지 · 파산 · 회생 · 부채비율 1,000% 이상 · 완전자본잠식 · 최근 3년 안: 체불사업주 명단 공개 · 산업재해 발생건수 등 공표 · 공정거래 법령 위반 시정명령 · 보조금법 위반 참여제한(2026-06-22 신설)"
		}
	],
	officialStructure: {
		title: "메인비즈 공식 평가지표(2026-06-22 개편 · 신규 선정)",
		note: "메인비즈넷 고시 별표1 — 업종별 지표 수가 다르고 영역 배점은 같다. 연장(재선정)은 업종마다 31개 지표. MIRAE 사전진단은 이 지표를 그대로 옮긴 것이 아니다.",
		rows: [
			{
				label: "제조업",
				value: "45개 지표 · 인프라 350(리더십 140 · 혁신전략 130 · 경영자원 50 · 경쟁전략 30) · 활동 400 · 성과 250(비재무 80 · 재무 170)"
			},
			{
				label: "건설업",
				value: "45개 지표 · 인프라 350(리더십 150 · 혁신전략 120 · 경영자원 50 · 경쟁전략 30) · 활동 400 · 성과 250"
			},
			{
				label: "도소매업",
				value: "44개 지표 · 인프라 350(130 · 120 · 60 · 40) · 활동 400 · 성과 250"
			},
			{
				label: "지식서비스업",
				value: "44개 지표 · 인프라 350(130 · 110 · 70 · 40) · 활동 400 · 성과 250"
			},
			{
				label: "일반서비스업",
				value: "43개 지표 · 인프라 350(130 · 120 · 60 · 40) · 활동 400 · 성과 250"
			},
			{
				label: "새로 들어온 지표",
				value: "ESG 경영 · 사회공헌 활동 · 안전보건 관리체계(전 업종) · 경쟁전략(시장 경쟁 · 디지털 전환 · 글로벌화) · 공급망 협업"
			}
		]
	},
	procedure: [
		"중소벤처24 기업 등록",
		"자가진단(600점 이상)",
		"현장평가 신청 · 평가기관 선택",
		"현장평가(700점 이상)",
		"지방중소벤처기업청 선정",
		"중소벤처24에서 확인서 발급"
	],
	fee: "신규 55만원 · 연장 44만원(부가세 포함 · 운영규정 제18조 50만 · 40만원 + 부가세)",
	benefits: [
		{
			id: "tax_audit",
			title: "정기 세무조사 유예",
			detail: "국세청 정기 세무조사에서 유예될 수 있음",
			tags: ["tax_audit"],
			conditional: !0,
			figure: "수도권 최대 2년 · 지방 최대 3년 · 관세조사 1년",
			source: Ns,
			target: "처음 받은 확인서 유효기간(3년) 안에서만"
		},
		{
			id: "guarantee",
			title: "보증료 감면",
			detail: "신용보증기금 · 기술보증기금 보증료를 감면받을 수 있음",
			tags: ["guarantee", "funding"],
			conditional: !0,
			figure: "신보 0.1%p(협회 정회원 0.2%p) · 기보 0.1%p",
			source: Ns,
			target: "보증을 쓰는 업체"
		},
		{
			id: "procurement",
			title: "조달 적격심사 가점",
			detail: "조달청 적격심사 신인도 가점을 받을 수 있음 — 공고별 확인",
			tags: ["procurement", "trust"],
			conditional: !0,
			figure: "물품 2점(제조기업 자기 제품 2.5점) · 일반용역 1.5점",
			source: Ns,
			target: "조달 입찰에 참여하는 업체"
		},
		{
			id: "rnd",
			title: "중기부 R&D · 수출 사업 가점",
			detail: "중기부 R&D · 수출 지원사업에서 가점이 있는 사업이 있음 — 공고별 확인",
			tags: ["rnd"],
			conditional: !0,
			figure: "가점 1점(사업별)",
			source: Ns
		},
		{
			id: "military",
			title: "병역지정업체 가점",
			detail: "산업기능요원 지정에 가점이 있음",
			tags: ["hiring"],
			conditional: !0,
			figure: "산업기능요원 4점",
			source: Ns,
			target: "병역지정업체를 신청하는 업체"
		}
	],
	evidence: [
		{
			id: "fin3",
			label: "최근 3년 재무제표",
			why: "부채비율 · 자본잠식 확인 · 경영 성과"
		},
		{
			id: "biz_reg",
			label: "사업자등록증",
			why: "기본 확인"
		},
		{
			id: "vision",
			label: "경영 목표 · 사업계획(연간)",
			why: "전략 기획 증빙"
		},
		{
			id: "kpi",
			label: "성과 관리 기록(목표 · 실적 회의록)",
			why: "성과 관리 증빙"
		},
		{
			id: "hr_rules",
			label: "취업규칙 · 인사 · 교육 기록",
			why: "조직 · 인적자원 증빙"
		},
		{
			id: "org_chart",
			label: "조직도 · 인력 현황",
			why: "조직 체계"
		},
		{
			id: "esg",
			label: "사회공헌 · 윤리 · 안전 활동 기록",
			why: "사회적 신뢰(ESG) 증빙"
		},
		{
			id: "customer",
			label: "고객 만족 · 품질 개선 기록",
			why: "경영 혁신 활동 증빙"
		}
	]
}, Is = {
	key: "venture",
	label: "벤처기업",
	summary: "벤처기업확인 — 투자 · 연구개발 · 혁신성장 유형 중 하나로 확인",
	law: "벤처기업육성에 관한 특별법 제2조의2",
	sources: [
		{
			name: "벤처기업육성에 관한 특별법 · 시행령",
			version: "법률 제21447호 · 대통령령 제36480호",
			effective: "2026-07-01",
			url: "https://www.law.go.kr"
		},
		{
			name: "벤처기업확인요령",
			version: "중소벤처기업부고시 제2026-68호",
			effective: "2026-08-20",
			url: "https://www.law.go.kr/LSW/admRulLsInfoR.do?admRulSeq=2100000284090"
		},
		{
			name: "벤처기업확인제도 가이드북(별표1 업종 코드)",
			version: "2023 · 벤처확인종합관리시스템",
			effective: "2023-01-01",
			url: "https://www.smes.go.kr/venturein"
		},
		{
			name: "벤처확인종합관리시스템 공지 — 벤처기업확인서 유효기간 산정기준 변경 안내",
			version: "공지 2026-09-28",
			effective: "2026-09-28",
			url: "https://www.smes.go.kr/venturein/board/viewNotiBoard?menuId=4060000&bbsSvcDvsnCd=&bbsSn=6087"
		}
	],
	checkedAt: js,
	unverified: [
		"벤처기업확인서 발급번호 형식(고시에 형식 없음 — 서식은 \"제 호\" 뿐)",
		"별표1 '인터넷산업' 줄의 업종 코드(가이드북에도 코드 없음 — 기타 산업과 같은 5%)",
		"2026-09-28 ~ 2027-02-20 사이 확인기관이 어느 기준으로 확인일을 정하는지(공식 자료로 정해지지 않음) — 두 기준 모두에 맞으려면 만료 140일 전 신청"
	],
	conflicts: ["재확인 기준 — 고시 부칙은 새 제19조를 2027-02-21부터 시행하지만, 벤처확인종합관리시스템 공지(2026-09-28)는 \"만료 6개월 전부터 신청 · 만료 전에 승인을 끝내야 함\" 을 이미 시스템에 적용했다고 안내(FAQ 는 아직 예전 기준). 안전하게 만료 140일 전에 신청"],
	validYears: 3,
	renewalNote: "확인일부터 3년(시행령 제18조의4). 지금(2027-02-20까지) 고시 기준: 만료 2개월 전 ~ 만료 후 1개월 안에 재확인을 신청하면 만료 다음 날부터 이어짐(확인요령 제19조, 고시 제2025-28호). 2027-02-21부터: 만료 6개월 안에 신청해 만료 전에 확인을 받아야 이어지고, 만료 140일 전까지 요청(고시 제2026-68호 제19조 — 부칙 \"고시 후 6개월이 경과한 날\", 민법 기간 계산으로 2027-02-21). 처리기간 연구개발 · 혁신성장유형 45일.",
	prepareDaysBefore: 150,
	renewal: As.venture.rule,
	renewalRules: As.venture.dated,
	procedure: [
		"유형 고르기(투자 · 연구개발 · 혁신성장 · 예비벤처)",
		"벤처확인종합관리시스템 신청",
		"확인기관 평가",
		"벤처기업확인위원회 심의",
		"확인서 발급"
	],
	benefits: [
		{
			id: "tax_credit",
			title: "세제 혜택 검토",
			detail: "창업벤처 세액감면 등 — 요건 · 시기 확인 필요",
			tags: ["tax_credit"],
			conditional: !0
		},
		{
			id: "funding",
			title: "정책자금 · 보증 연계",
			detail: "정책자금 · 보증 심사에서 우대될 수 있음",
			tags: ["funding", "guarantee"],
			conditional: !0
		},
		{
			id: "trust",
			title: "대외 신뢰",
			detail: "투자 유치 · 거래처 신뢰",
			tags: ["trust"],
			conditional: !1
		},
		{
			id: "hiring",
			title: "병역지정업체 · 인력",
			detail: "산업기능요원 등 가점",
			tags: ["hiring"],
			conditional: !0
		}
	],
	evidence: [
		{
			id: "biz_reg",
			label: "사업자등록증",
			why: "기본 확인"
		},
		{
			id: "fin3",
			label: "최근 재무제표",
			why: "매출 대비 연구개발비 · 성장성"
		},
		{
			id: "lab_cert",
			label: "기업부설연구소 · 전담부서 인정서",
			why: "연구개발유형 필수"
		},
		{
			id: "patent",
			label: "특허 · 지식재산권",
			why: "혁신성 증빙"
		},
		{
			id: "biz_plan",
			label: "사업계획서",
			why: "혁신성장유형 평가"
		}
	]
}, Ls = {
	key: "lab",
	label: "기업부설연구소",
	summary: "기업부설연구소 · 연구개발전담부서 인정",
	law: "기업부설연구소등의 연구개발 지원에 관한 법률(2026-02-01 시행)",
	sources: [{
		name: "기업부설연구소등의 연구개발 지원에 관한 법률 · 시행령",
		version: "법률 제21309호 · 대통령령 제36055호",
		effective: "2026-02-01",
		url: "https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=282553"
	}, {
		name: "같은 법 시행규칙(연구공간 · 연구전담요원 자격)",
		version: "과학기술정보통신부령 제163호",
		effective: "2026-02-01",
		url: "https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=283223"
	}],
	checkedAt: js,
	unverified: [],
	validYears: null,
	renewalNote: "유효기간은 없음. 연구전담요원 수 · 독립 공간을 계속 지키고, 회사(이름 · 소재지 · 대표자 · 업종) · 연구소(연구소장 · 연구개발인력 · 연구공간)가 바뀌면 30일 안에 변경 신고(시행령 제7조④ · 시행규칙 제5조①) — 1년 넘게 안 하면 인정이 취소될 수 있음(법 제8조①).",
	prepareDaysBefore: 0,
	procedure: [
		"연구전담요원 · 공간 갖추기",
		"KOITA 신청",
		"서류 · 현장 확인",
		"인정서 발급",
		"변경 신고 · 요건 유지"
	],
	benefits: [
		{
			id: "tax_credit",
			title: "연구개발 세액공제",
			detail: "연구 · 인력개발비 세액공제를 검토할 수 있음 — 요건 · 금액은 세무사 확인",
			tags: ["tax_credit", "rnd"],
			conditional: !0,
			figure: "일반 연구 · 인력개발비 당기분 중소기업 25%",
			source: "조세특례제한법 제10조(2026-09-18 시행) — 2026-10-07 확인 · 인건비 인정 범위(시행령 별표6)는 확인 전",
			target: "연구소 · 전담부서 인력의 연구개발비"
		},
		{
			id: "venture_path",
			title: "벤처 연구개발유형 · 이노비즈 기반",
			detail: "연구조직이 벤처 · 이노비즈 평가의 핵심 증빙",
			tags: ["rnd", "trust"],
			conditional: !1
		},
		{
			id: "hiring",
			title: "전문연구요원",
			detail: "병역특례 전문연구요원 신청 기반",
			tags: ["hiring"],
			conditional: !0
		}
	],
	officialScores: [
		{
			label: "연구전담요원(시행령 제6조①)",
			value: "소기업 3명(창업 3년 안 2명) · 중기업 5명(소기업에서 커진 뒤 1년은 3명) · 연구원 · 교원 창업 · 벤처 2명 · 중견 7명 · 그 밖 10명 · 전담부서 1명"
		},
		{
			label: "연구공간(시행규칙 제2조②)",
			value: "고정 벽 · 별도 출입문. 중소 · 벤처 · SW 기업이 50㎡ 넘게 확보할 수 없으면 칸막이로 구분 가능"
		},
		{
			label: "연구전담요원 자격(시행규칙 제2조④)",
			value: "자연계 학사 이상 · 기사 이상(중소기업은 전문학사 + 경력 2년 · 산업기사 + 2년 등도)"
		}
	],
	evidence: [
		{
			id: "researchers",
			label: "연구전담요원 학력 · 경력 자료",
			why: "인원 요건"
		},
		{
			id: "lab_space",
			label: "연구공간 도면 · 사진",
			why: "독립 공간 요건"
		},
		{
			id: "org_chart",
			label: "조직도",
			why: "연구조직 확인"
		}
	]
}, Rs = {
	checkedAt: js,
	prepareDaysBefore: 90,
	renewal: As.iso9001.rule,
	renewalNote: "인증 후 매년 사후심사 · 3년마다 갱신심사(인증기관 일정).",
	validYears: 3,
	procedure: [
		"필요한 표준 고르기",
		"인증기관(KAB 인정) 선택 · 견적",
		"문서 · 절차 갖추기(매뉴얼 · 기록)",
		"내부심사 · 경영검토",
		"인증심사(1 · 2단계)",
		"인증서 · 매년 사후심사"
	]
}, zs = {
	venture: Is,
	lab: Ls,
	innobiz: Ps,
	mainbiz: Fs,
	iso9001: {
		...Rs,
		key: "iso9001",
		label: "ISO 9001",
		summary: "품질경영시스템 — B2B 납품 · 품질 관리 체계가 중요한 업체에서 검토",
		law: "국제표준(인증은 KAB 인정 인증기관)",
		sources: [
			{
				name: "ISO 9001:2026 (제6판)",
				version: "2026-09-16 발행",
				effective: "2026-09-16",
				url: "https://committee.iso.org/sites/tc176/home/news/content-left-area/news-and-updates/news.html"
			},
			{
				name: "Global ACI 전환 요건(ISO 9001:2026)",
				version: "Global ACI-TECH-3-TR 2029-09-30 (M)",
				effective: "2026-09-16",
				url: "https://global-aci.org/en/news/global-aci-publishes-transition-requirements-for-iso-90012026/"
			},
			{
				name: "한국인정평가원 ISO 9001:2026 전환지침 공고",
				version: "KAB-TR-QMS/26-6",
				effective: "2026-10-07",
				url: "https://kab.or.kr/kor/bbs/B0000092/view.do?nttId=8233&menuNo=400014"
			},
			{
				name: "한국인정평가원(KAB) 인증기관 현황",
				version: "공식 누리집",
				effective: "2026-10-07",
				url: "https://kab.or.kr/kor/kcn/kcn/list.do?pSiteId=kor&schParent=1&menuNo=400010"
			}
		],
		unverified: [],
		renewalNote: "2028-03-31 부터 신규 인증은 2026판으로만. 2015판 인증은 2029-09-30 까지 2026판으로 전환. 매년 사후심사 · 3년 갱신.",
		benefits: [
			{
				id: "trust",
				title: "거래처 · 납품 신뢰",
				detail: "대기업 · 공공 납품에서 품질 체계 증빙",
				tags: ["trust", "procurement"],
				conditional: !1
			},
			{
				id: "procurement",
				title: "입찰 · 조달 평가",
				detail: "입찰에서 가점 · 참가 자격이 되는 경우가 있음",
				tags: ["procurement"],
				conditional: !0
			},
			{
				id: "export",
				title: "수출 · 해외 거래",
				detail: "해외 바이어 요구",
				tags: ["export"],
				conditional: !0
			}
		],
		evidence: [
			{
				id: "org_chart",
				label: "조직도",
				why: "책임 · 권한"
			},
			{
				id: "quality",
				label: "품질 관리 현황 · 공정도",
				why: "품질 체계 출발점"
			},
			{
				id: "biz_reg",
				label: "사업자등록증",
				why: "기본 확인"
			}
		]
	},
	iso14001: {
		...Rs,
		key: "iso14001",
		label: "ISO 14001",
		summary: "환경경영시스템 — 환경 관리 요구가 있는 업종(제조 · 건설 · 화학 등)에서 검토",
		law: "국제표준(인증은 KAB 인정 인증기관)",
		sources: [
			{
				name: "ISO 14001:2026 (제4판)",
				version: "2026-04-15 발행",
				effective: "2026-04-15",
				url: "https://www.iso.org/news/2026/04/iso-14001-2026-published"
			},
			{
				name: "Global ACI 전환 요건(ISO 14001:2026)",
				version: "Global ACI-TECH-3-TR 2029-04-30 (M)",
				effective: "2026-09-14",
				url: "https://global-aci.org/en/news/global-aci-publishes-transition-requirements-for-iso-140012026/"
			},
			{
				name: "한국인정평가원 ISO 14001:2026 전환지침 공고",
				version: "KAB-TR-EMS 26-5",
				effective: "2026-10-07",
				url: "https://kab.or.kr/kor/bbs/B0000092/view.do?nttId=8232&menuNo=400014"
			}
		],
		unverified: [],
		renewalNote: "2027-10-31 부터 신규 인증은 2026판으로만. 2015판 인증은 2029-04-30 까지 2026판으로 전환(Global ACI — IAF 를 이은 국제인정협력기구). 매년 사후심사 · 3년 갱신.",
		benefits: [{
			id: "trust",
			title: "거래처 환경 요구 대응",
			detail: "대기업 협력사 · 해외 바이어 환경 요구",
			tags: ["trust", "export"],
			conditional: !1
		}, {
			id: "procurement",
			title: "입찰 · 녹색 조달",
			detail: "공공 입찰 평가에 쓰이는 경우가 있음",
			tags: ["procurement"],
			conditional: !0
		}],
		evidence: [{
			id: "org_chart",
			label: "조직도",
			why: "책임 · 권한"
		}, {
			id: "env",
			label: "환경 관련 인허가 · 배출 관리 현황",
			why: "환경 측면 파악"
		}]
	},
	iso45001: {
		...Rs,
		key: "iso45001",
		label: "ISO 45001",
		summary: "안전보건경영시스템 — 현장 · 제조 · 건설처럼 안전보건 관리가 중요한 사업장에서 검토",
		law: "국제표준(인증은 KAB 인정 인증기관)",
		sources: [{
			name: "ISO 45001:2018 + Amd 1:2024",
			version: "현재 유효판",
			effective: "2024-02-01",
			url: "https://www.iso.org/standard/88428.html"
		}, {
			name: "ISO/TC 283 개정 소식",
			version: "개정판 준비 중(ISO 안내: 2027년 상반기 예상)",
			effective: "2026-06-18",
			url: "https://committee.iso.org/sites/tc283/home/news/content-left-area/news-and-updates/news.html"
		}],
		unverified: ["개정판 발행 시점 — ISO 는 2027년 상반기 예상으로만 안내(확정 발표 없음) · 발행 전까지 지금 판으로 인증"],
		benefits: [{
			id: "trust",
			title: "안전보건 체계 증빙",
			detail: "원청 · 발주처 안전보건 요구 대응",
			tags: ["trust", "procurement"],
			conditional: !1
		}, {
			id: "procurement",
			title: "입찰 · 협력사 평가",
			detail: "협력사 평가 · 입찰에서 쓰이는 경우가 있음",
			tags: ["procurement"],
			conditional: !0
		}],
		evidence: [{
			id: "org_chart",
			label: "조직도",
			why: "책임 · 권한"
		}, {
			id: "safety",
			label: "안전보건 관리 기록 · 위험성평가",
			why: "안전보건 체계 출발점"
		}]
	}
}, Bs = {
	venture: 2,
	small: 3,
	smallStartup: 2,
	medium: 5,
	mediumFromSmallFirstYear: 3,
	midLarge: 7,
	large: 10,
	dept: 1
}, Vs = {
	minExpenseWon: 5e7,
	minRatio: .05
}, Hs = [
	{
		row: "의약품",
		ksic: ["21"],
		pct: [
			6,
			6,
			6
		]
	},
	{
		row: "사무용기계 및 장비",
		ksic: ["2918"],
		pct: [
			6,
			6,
			5
		]
	},
	{
		row: "기계 및 장비 제조(사무용기계 제외)",
		ksic: ["29"],
		pct: [
			7,
			5,
			5
		]
	},
	{
		row: "컴퓨터 및 주변장치",
		ksic: ["263"],
		pct: [
			6,
			6,
			5
		]
	},
	{
		row: "반도체 및 전자부품",
		ksic: ["261", "262"],
		pct: [
			6,
			5,
			5
		]
	},
	{
		row: "전기장비",
		ksic: ["28"],
		pct: [
			6,
			5,
			5
		]
	},
	{
		row: "의료 · 정밀 · 광학기기 및 시계",
		ksic: ["27"],
		pct: [
			8,
			7,
			6
		]
	},
	{
		row: "도매 및 소매업",
		ksic: [
			"45",
			"46",
			"47"
		],
		pct: [
			5,
			5,
			5
		]
	},
	{
		row: "통신업",
		ksic: ["61"],
		pct: [
			7,
			5,
			5
		]
	},
	{
		row: "소프트웨어 개발 · 공급업",
		ksic: ["582"],
		pct: [
			10,
			8,
			8
		]
	},
	{
		row: "컴퓨터 프로그래밍 · 시스템 통합 관리업",
		ksic: ["62"],
		pct: [
			10,
			8,
			8
		]
	},
	{
		row: "정보서비스업",
		ksic: ["63"],
		pct: [
			10,
			8,
			8
		]
	}
], Us = {
	row: "기타 제조업",
	pct: [
		5,
		5,
		5
	]
}, Ws = {
	row: "기타 산업",
	pct: [
		5,
		5,
		5
	]
};
function Gs(e, t) {
	if (!e || !/^\d{2,5}$/.test(e)) return null;
	let n = t === null || t < 5e9 ? 0 : t < 1e10 ? 1 : 2, r = null;
	for (let t of Hs) for (let n of t.ksic) e.startsWith(n) && (!r || n.length > r.p.length) && (r = {
		p: n,
		line: t
	});
	let i = Hs.filter((t) => t.ksic.some((t) => t.length > e.length && t.startsWith(e))), a = r ? r.line : null, o = Number(e.slice(0, 2)) >= 10 && Number(e.slice(0, 2)) <= 34, s = a ?? (o ? Us : Ws);
	return i.some((e) => e.pct.join() !== s.pct.join()) ? null : {
		ratio: s.pct[n] / 100,
		row: s.row
	};
}
var Ks = "이노비즈넷 신규신청 · 현장평가 제출서류 표(innobiz.net/authen/authen2_1.asp, 2026-10-07 확인)", qs = "중소벤처24 메인비즈 절차 및 방법 · 현장평가 준비서류 표(smes.go.kr/mainbiz/usr/mainbizInfo/mainbizGuide.do, 2026-10-07 확인)";
`${Ks}`, `${Ks}`, `${Ks}`, `${Ks}`, `${Ks}`, `${Ks}`, `${qs}`, `${qs}`, `${qs}`, `${qs}`, `${qs}`;
//#endregion
//#region src/certification/rules/industryMap.ts
function Js(e) {
	let t = e.replace(/\s+/g, " "), n = /(?:KSIC|업종\s*코드|산업\s*분류(?:\s*코드)?|표준산업분류)\s*[:：(]?\s*[A-U]?\s*(\d{2,5})/i.exec(t);
	if (n) return n[1];
	let r = /[(（]\s*[A-U]\s*(\d{5})\s*[)）]/.exec(t);
	return r ? r[1] : null;
}
function Ys(e) {
	let t = Number(e.slice(0, 2));
	return t <= 3 ? "A" : t <= 8 ? "B" : t <= 34 ? "C" : t === 35 ? "D" : t <= 39 ? "E" : t <= 42 ? "F" : t <= 47 ? "G" : t <= 52 ? "H" : t <= 56 ? "I" : t <= 63 ? "J" : t <= 66 ? "K" : t === 68 ? "L" : t <= 73 ? "M" : t <= 76 ? "N" : t === 84 ? "O" : t === 85 ? "P" : t <= 87 ? "Q" : t <= 91 ? "R" : t <= 96 ? "S" : t <= 98 ? "T" : "U";
}
var Xs = {
	manufacturing: "제조업",
	construction: "건설업",
	agriculture: "농업",
	non_manufacturing: "비제조업",
	software: "소프트웨어업",
	bio: "바이오업",
	environment: "환경업",
	design: "전문디자인업"
}, Zs = /* @__PURE__ */ "55112.55113.55119.55909.56111.56112.56113.56114.56119.56120.56131.56132.56191.56192.56193.56194.56199.56211.56212.56219.56220.68111.68112.68119.68121.68122.68129.68221.91121.91223.91291.91249.96111.96112.96113.96119.96121.96122.96129.96912.96913.96921.96922.96991.96992.96993.96999".split("."), Qs = /숙박|모텔|여관|음식점|식당|한식|카페|커피|제과점|주점|호프|부동산\s*(임대|중개|개발|공급)|임대업|골프장|노래\s*연습|노래방|무도장|갬블|이용업|미용|네일|피부\s*관리|세탁|목욕|사우나|마사지|결혼\s*상담|예식장|점술/, $s = [
	"58211",
	"58212",
	"58219",
	"58221",
	"58222",
	"62010",
	"62021"
], ec = [
	"01",
	"02",
	"03",
	"10",
	"11",
	"20",
	"21",
	"27",
	"582",
	"62",
	"63",
	"70",
	"71",
	"72",
	"73",
	"39",
	"86"
], tc = [
	"20",
	"21",
	"29",
	"41",
	"70",
	"71",
	"72",
	"73",
	"39",
	"37",
	"38"
];
function nc(e) {
	if (e.startsWith("732")) return "design";
	let t = Ys(e);
	return t === "C" ? "manufacturing" : t === "F" ? "construction" : e.startsWith("01") ? "agriculture" : "non_manufacturing";
}
function rc(e) {
	let t = nc(e);
	if (e.length === 5 && $s.includes(e)) return {
		sector: "software",
		candidates: []
	};
	if (e.startsWith("732")) return {
		sector: "design",
		candidates: []
	};
	let n = e.length < 5 && $s.some((t) => t.startsWith(e)), r = ec.some((t) => e.startsWith(t) || e.length < t.length && t.startsWith(e)), i = tc.some((t) => e.startsWith(t) || e.length < t.length && t.startsWith(e)), a = [
		...n ? ["software"] : [],
		...r ? ["bio"] : [],
		...i ? ["environment"] : []
	];
	return a.length ? {
		sector: null,
		candidates: [...a, t]
	} : {
		sector: t,
		candidates: []
	};
}
function ic(e) {
	switch (e) {
		case "manufacturing":
		case "food": return "manufacturing";
		case "construction": return "construction";
		case "software": return "software";
		case "bio": return "bio";
		case "environment": return "environment";
		case "design": return "design";
		case "agriculture": return "agriculture";
		case "retail":
		case "service":
		case "other": return "non_manufacturing";
		default: return null;
	}
}
function ac(e, t, n) {
	if (e && e.length === 5 && Zs.includes(e)) return {
		weight: "must",
		state: "no",
		text: `이노비즈 제외 업종(별표2 · KSIC ${e})`
	};
	if (e) {
		let t = rc(e), n = e.length < 5 ? Zs.filter((t) => t.startsWith(e)) : [];
		if (n.length) return {
			weight: "core",
			state: "warn",
			text: `세세분류 확인 필요 — KSIC ${e} 아래에 이노비즈 제외 업종(별표2 · ${n.slice(0, 3).join(" · ")}${n.length > 3 ? ` 외 ${n.length - 3}개` : ""})이 있음 · 5자리 코드로 확인`
		};
		let r = e.length < 5 ? " · 세세분류로 제외 업종 최종 확인" : "";
		return t.sector ? {
			weight: "core",
			state: "ok",
			text: `신청 가능한 업종 — ${Xs[t.sector]} 평가표(KSIC ${e}${r})`
		} : {
			weight: "core",
			state: "ok",
			text: `신청 가능한 업종(KSIC ${e}) — 업종 평가표 추가 확인 필요: ${t.candidates.map((e) => Xs[e]).join(" · ")} 중(바이오 · 환경은 신청 기술 분야로 정함)${r}`
		};
	}
	if (!t && !n) return {
		weight: "core",
		state: "unknown",
		text: "업종 — 확인 필요"
	};
	if (Qs.test(n.replace(/\s+/g, ""))) return {
		weight: "note",
		state: "warn",
		text: "세부 업종 확인 필요 — 업종 이름이 제외 업종(별표2 숙박 · 음식 · 부동산 · 개인서비스 등)과 비슷함 · KSIC 코드로 확인"
	};
	let r = ic(t);
	return {
		weight: "note",
		state: "unknown",
		text: `세부 업종 확인 필요 — ${r ? `${Xs[r]} 평가표로 보임 · ` : ""}제외 업종(별표2) 여부는 KSIC 코드로 확인`
	};
}
var oc = [
	["5621", "주점업"],
	["46331", "주류 도매업"],
	["46333", "담배 도매업"]
], sc = "주점 · 주류/담배 도매 · 숙박(관광숙박 제외), 불건전 게임 · 오락용품은 일부", cc = [
	["33402", "불건전 영상게임기 제조만"],
	["33409", "도박게임장비 등 불건전 오락용품 제조만"],
	["46102", "담배 중개만"],
	["5821", "불건전 게임 소프트웨어만"],
	["55", "숙박업(관광진흥법상 관광숙박업은 신청 가능)"],
	["561", "음식점업(표 코드 I55~56 에 들지만 표 이름은 '숙박업 및 주점업' — 고객센터 확인)"],
	["5622", "비알콜 음료점(표 이름에 없음 — 고객센터 확인)"]
], lc = /도박|사행|카지노|경마|복권|유흥|주점|게임장|성인|담배|주류\s*도매|숙박|모텔/;
function uc(e, t) {
	if (e) {
		let t = oc.find(([t]) => e.startsWith(t));
		if (t) return {
			weight: "must",
			state: "no",
			text: `메인비즈 제외 업종(운영규정 제3조① — KSIC ${e} ${t[1]})`
		};
		let n = cc.find(([t]) => e.startsWith(t));
		if (n) return {
			weight: "note",
			state: "warn",
			text: `세부 사업내용 확인 필요 — KSIC ${e}: ${n[1]} 제외 · 실제 사업 내용으로 확인`
		};
		let r = [...oc, ...cc].filter(([t]) => t.startsWith(e) && t !== e);
		return r.length ? {
			weight: "note",
			state: "warn",
			text: `세세분류 확인 필요 — KSIC ${e} 아래에 제외 업종(${r.map(([e, t]) => `${e} ${t}`).join(" · ")})이 있음 · 더 긴 코드 · 실제 사업 내용으로 확인`
		} : {
			weight: "must",
			state: "ok",
			text: `제외 업종 아님(KSIC ${e})`
		};
	}
	return t ? lc.test(t) ? {
		weight: "note",
		state: "warn",
		text: `세부 업종 확인 필요 — 업종 이름에 제외 업종(${sc})과 비슷한 말이 있음 · KSIC 코드 · 실제 사업 내용으로 확인`
	} : {
		weight: "note",
		state: "unknown",
		text: `세부 업종 확인 필요 — 제외 업종(${sc}) 여부는 KSIC 코드로 확인`
	} : {
		weight: "must",
		state: "unknown",
		text: "업종 — 확인 필요"
	};
}
//#endregion
//#region src/certification/core/renewal.ts
var dc = 864e5, fc = (e, t) => Math.round((Date.parse(`${t}T00:00:00Z`) - Date.parse(`${e}T00:00:00Z`)) / dc), pc = (e, t) => {
	let n = /* @__PURE__ */ new Date(`${e}T00:00:00Z`);
	return n.setUTCDate(n.getUTCDate() + t), n.toISOString().slice(0, 10);
}, mc = {
	ok: "유효",
	notice: "갱신 준비 시기",
	todo: "갱신 서류 준비",
	grace: "만료 — 연장 신청 가능 기간",
	expired: "만료"
}, hc = (e, t) => (!e.from || t >= e.from) && (!e.until || t <= e.until), gc = /^\d{4}-\d{2}-\d{2}$/;
function _c(e, t, n = "") {
	let r = As[e], i = r?.dated ?? [], a = i.find((e) => hc(e, t));
	if (!a) return r?.rule ?? null;
	let o = a.until ? i.find((e) => e.from && e.from > a.until) : void 0;
	if (!o || !gc.test(n)) return a;
	let s = o.from, c = pc(n, -a.todoDays);
	return c >= s ? {
		...o,
		why: `${o.why} · 신청할 때(${c} 무렵)는 이미 이 기준이 시행 중`
	} : pc(n, a.graceDaysAfter) > a.until ? {
		...a,
		ruleEndsOn: a.until,
		why: `${a.why} · ${s}부터는 새 기준(${o.why.split(" — ")[1] ?? o.why}) — ${a.until}까지 신청해야 지금 기준으로 이어짐`
	} : a;
}
function vc(e, t, n) {
	let r = _c(e, n, t);
	if (!r || !gc.test(t) || !Number.isFinite(Date.parse(`${t}T00:00:00Z`))) return null;
	let i = fc(n, t), a = pc(t, -r.noticeDays), o = pc(t, -r.todoDays), s = r.graceDaysAfter > 0 ? pc(t, r.graceDaysAfter) : "";
	s && r.ruleEndsOn && s > r.ruleEndsOn && (s = r.ruleEndsOn > t ? r.ruleEndsOn : "");
	let c = r.ruleEndsOn && r.ruleEndsOn < t ? r.ruleEndsOn : "";
	return {
		cert: e,
		validUntil: t,
		daysLeft: i,
		phase: i < 0 ? s && n <= s ? "grace" : "expired" : n >= o ? "todo" : n >= a ? "notice" : "ok",
		noticeOn: a,
		todoOn: o,
		graceUntil: s,
		why: r.why,
		...c ? { ruleEndsOn: c } : {}
	};
}
//#endregion
//#region src/certification/core/types.ts
var yc = {
	held: "보유 중",
	now: "지금 추천",
	possible: "진행 가능",
	after_fix: "보완 후 추천",
	too_early: "아직 이르다",
	low_priority: "우선순위 낮음",
	not_needed: "지금은 굳이 필요 없음",
	ineligible: "지금은 신청할 수 없음",
	need_info: "추가 확인 필요"
}, bc = {
	none: "없음",
	under_50m: "5천만원 미만",
	"50m_100m": "5천만~1억원",
	over_100m: "1억원 이상",
	unknown: "모름"
}, xc = (e) => Math.abs(e) >= 1e8 ? `${Math.round(e / 1e7) / 10}억원` : `${Math.round(e / 1e4).toLocaleString()}만원`;
function Sc(e) {
	return e.rndExpense === null ? !e.rndRange || e.rndRange === "unknown" ? null : e.rndRange !== "none" : e.rndExpense > 0;
}
function Cc(e) {
	return e.rndExpense === null ? e.rndRange && e.rndRange !== "unknown" ? `${bc[e.rndRange]}(범위)` : "" : xc(e.rndExpense);
}
function wc(e) {
	return e.rndExpense === null && (e.rndRange === "50m_100m" || e.rndRange === "over_100m");
}
//#endregion
//#region src/certification/core/benefits.ts
var Tc = {
	funding: (e) => e.policyFundPlan ? "정책자금 계획이 있어 자금 · 보증 심사에 활용할 가능성이 높습니다." : null,
	guarantee: (e) => e.policyFundPlan ? "보증을 끼고 자금을 쓰실 계획이라 보증 우대를 활용할 수 있습니다." : null,
	procurement: (e) => e.procurement ? "공공 조달 · 입찰 계획이 있어 가점이 직접 도움이 됩니다." : e.b2b ? "B2B 납품이 많아 대외 평가에서 쓰일 수 있습니다." : null,
	rnd: (e) => e.rndPlan ? "정부 R&D 과제 계획이 있어 우대 · 가점이 도움이 됩니다." : e.researchUnit === "lab" || e.researchUnit === "dept" ? "연구조직이 있어 R&D 과제와 이어 쓰기 좋습니다." : null,
	tax_audit: (e) => e.revenue !== null && e.revenue >= 5e9 ? "매출 규모가 커서 세무조사 유예의 실익이 있을 수 있습니다." : null,
	tax_credit: (e) => Sc(e) ? "연구개발비가 있어 세액공제 · 감면을 함께 검토할 만합니다." : null,
	trust: (e) => e.b2b ? "거래처 · 납품처에 내미는 신뢰 자료가 됩니다." : null,
	hiring: (e) => e.employees !== null && e.employees >= 10 ? "직원이 늘어나는 중이라 인력 지원 가점을 쓸 수 있습니다." : null,
	ip: (e) => e.patents !== null && e.patents > 0 ? "특허가 있어 지식재산 우대를 바로 쓸 수 있습니다." : null,
	export: (e) => e.exportPlan ? "수출 · 해외 거래 계획이 있어 바이어 요구에 대응됩니다." : null
};
function Ec(e, t, n = 4) {
	let r = [];
	for (let n of e) {
		let e = n.tags.map((e) => Tc[e](t)).find((e) => e !== null);
		e && r.push({
			id: n.id,
			title: n.title,
			why: e,
			conditional: n.conditional
		});
	}
	return r.slice(0, n);
}
//#endregion
//#region src/certification/core/readiness.ts
function Dc(e) {
	let t = e.filter((e) => e.weight === "must");
	if (t.some((e) => e.state === "no")) return "very_low";
	if (t.some((e) => e.state === "unknown")) return "unknown";
	let n = e.filter((e) => e.weight === "core");
	if (n.length === 0) return t.length ? "high" : "unknown";
	if (n.filter((e) => e.state === "unknown").length * 2 > n.length) return "unknown";
	let r = n.filter((e) => e.state !== "unknown"), i = r.reduce((e, t) => e + (t.state === "ok" ? 2 : +(t.state === "warn")), 0) / (r.length * 2);
	return i >= .85 ? "very_high" : i >= .65 ? "high" : i >= .45 ? "medium" : i >= .25 ? "low" : "very_low";
}
function Oc(e) {
	let t = {
		ok: 0,
		warn: 1,
		unknown: 2,
		no: 3
	};
	return [...e].sort((e, n) => t[e.state] - t[n.state]).map((e) => ({
		state: e.state,
		text: e.text
	}));
}
var kc = {
	very_high: 5,
	high: 4,
	medium: 3,
	low: 2,
	very_low: 1,
	unknown: 0
}, Ac = {
	iso9001: (e) => {
		let t = [];
		t.push(e.b2b === null ? {
			weight: "core",
			state: "unknown",
			text: "B2B 납품 · 거래처 인증 요구 — 확인 필요"
		} : e.b2b ? {
			weight: "core",
			state: "ok",
			text: "B2B 납품 — 거래처가 품질 체계를 볼 수 있음"
		} : {
			weight: "core",
			state: "warn",
			text: "주로 소비자 대상 — 필요성 낮음"
		}), (e.industryGroup === "manufacturing" || e.industryGroup === "construction") && t.push({
			weight: "core",
			state: "ok",
			text: "제조 · 건설 — 품질 관리 체계가 중요한 업종"
		}), e.procurement && t.push({
			weight: "core",
			state: "ok",
			text: "조달 · 입찰 계획 — 평가에 쓰일 수 있음"
		});
		let n = e.industryGroup === "manufacturing" || e.industryGroup === "construction", r = e.procurement === !0 || e.b2b === !0 && n, i = r ? "possible" : e.b2b === null && (e.industryGroup === "" || n) ? "need_info" : "low_priority";
		return {
			rec: i,
			line: r ? e.procurement ? "조달 · 입찰과 납품 거래처에 품질 체계를 보여 줄 때 — 검토 추천" : "제조 납품 거래처가 품질 체계를 보는 업체 — 검토 추천" : i === "need_info" ? "납품 거래처가 ISO 를 요구하는지 확인 필요" : e.b2b ? "거래처가 ISO 를 요구하면 그때 검토" : "지금은 우선순위 낮음 — 거래처 요구가 생기면",
			checks: t
		};
	},
	iso14001: (e) => {
		let t = e.industryGroup === "environment" || /화학|도금|폐기물|소재|금속|플라스틱|도장|염색|주물|폐수/.test(e.industryText), n = [t ? {
			weight: "core",
			state: "ok",
			text: "환경 영향이 큰 공정 · 업종"
		} : e.industryGroup === "" ? {
			weight: "core",
			state: "unknown",
			text: "업종 — 확인 필요"
		} : {
			weight: "core",
			state: "warn",
			text: "환경 영향이 큰 업종은 아님"
		}];
		e.exportPlan && n.push({
			weight: "core",
			state: "ok",
			text: "수출 — 해외 바이어 환경 요구"
		});
		let r = t || e.exportPlan === !0, i = e.industryGroup === "" && !e.industryText ? "need_info" : r ? "possible" : e.industryGroup === "manufacturing" || e.industryGroup === "construction" ? "low_priority" : "not_needed";
		return {
			rec: i,
			line: i === "need_info" ? "업종을 확인한 뒤 판단" : t ? "환경 영향이 큰 공정 · 업종 — 검토" : r ? "수출 바이어 환경 요구에 대비 — 검토" : i === "low_priority" ? "거래처 · 수출 바이어가 요구하면 그때 검토" : "지금은 굳이 필요 없음",
			checks: n
		};
	},
	iso45001: (e) => {
		let t = e.industryGroup === "construction" || /물류|운송|설비|현장|공사/.test(e.industryText), n = e.industryGroup === "manufacturing" && e.employees !== null && e.employees >= 50, r = [t || e.industryGroup === "manufacturing" ? {
			weight: "core",
			state: "ok",
			text: "현장 · 제조 — 안전보건 관리가 중요한 사업장"
		} : e.industryGroup === "" ? {
			weight: "core",
			state: "unknown",
			text: "업종 — 확인 필요"
		} : {
			weight: "core",
			state: "warn",
			text: "사무 중심 사업장"
		}];
		e.employees !== null && e.employees >= 50 && r.push({
			weight: "core",
			state: "ok",
			text: `직원 ${e.employees}명 — 안전보건 체계 필요성 큼`
		});
		let i = t || n, a = e.industryGroup === "" && !e.industryText ? "need_info" : i ? "possible" : e.industryGroup === "manufacturing" ? "low_priority" : "not_needed";
		return {
			rec: a,
			line: a === "need_info" ? "업종을 확인한 뒤 판단" : i ? "안전보건 관리가 중요한 사업장 — 검토" : a === "low_priority" ? "직원이 늘거나 거래처가 요구하면 검토" : "지금은 굳이 필요 없음",
			checks: r
		};
	}
};
function jc(e) {
	return [
		"iso9001",
		"iso14001",
		"iso45001"
	].map((t) => {
		let n = zs[t], r = e.held.find((e) => e.key === t), i = r?.validUntil ? vc(t, r.validUntil, e.today) : null, a = !!r && i?.phase === "expired", o = a ? void 0 : r, s = Ac[t](e), c = o ? [{
			weight: "must",
			state: "ok",
			text: `${n.label} 보유${o.note ? ` · ${o.note}` : ""}`
		}] : a ? [{
			weight: "core",
			state: "no",
			text: `이전 ${n.label} 만료 ${r.validUntil}(${-i.daysLeft}일 지남) — 다시 인증 받아야 함`
		}, ...s.checks] : s.checks, l = n.evidence.filter((t) => e.evidence.some((e) => e.id === t.id && e.have)).map((e) => e.label), u = n.evidence.length ? l.length / n.evidence.length : 1, d = Dc(c), f = d === "unknown" ? d : u < 1 / 3 && kc[d] > 3 ? "medium" : u < .75 && kc[d] > 4 ? "high" : d;
		return {
			key: t,
			label: n.label,
			readiness: o ? "very_high" : (s.rec === "not_needed" || s.rec === "low_priority") && kc[f] > 2 ? "low" : f,
			recommendation: o ? "held" : s.rec,
			oneLine: o ? i && (i.phase === "notice" || i.phase === "todo") ? `${mc[i.phase]} — ${i.validUntil} 만료(${i.daysLeft}일 남음) · 인증기관과 갱신심사 날짜 잡기` : `이미 보유 중 — 매년 사후심사 · 3년 갱신${i ? `(${i.validUntil}까지)` : ""}` : a ? `이전 인증 만료(${r.validUntil}) — 다시 인증 · ${s.line}` : s.line,
			reasons: Oc(c),
			missingFacts: c.filter((e) => e.state === "unknown").map((e) => e.text.split(" — ")[0]),
			missingEvidence: n.evidence.filter((e) => !l.includes(e.label)).map((e) => e.label),
			haveEvidence: l,
			benefits: Ec(n.benefits, e),
			timing: o ? "사후심사 일정 관리" : s.rec === "possible" ? "거래처 · 입찰 일정에 맞춰 검토" : "필요가 생기면",
			nextAction: {
				label: "상담 요청",
				kind: "consult"
			},
			...i && r ? { renewal: {
				validUntil: r.validUntil,
				daysLeft: i.daysLeft,
				prepareFrom: i.noticeOn,
				note: n.renewalNote,
				phase: i.phase,
				graceUntil: i.graceUntil
			} } : {},
			...a ? { expired: !0 } : {}
		};
	});
}
var Mc = "확인서 서류함에 넣기", Nc = /^\d{4}-\d{2}-\d{2}$/, Pc = (e, t) => Math.round((Date.parse(`${t}T00:00:00Z`) - Date.parse(`${e}T00:00:00Z`)) / 864e5), Fc = (e, t) => {
	let n = /* @__PURE__ */ new Date(`${e}T00:00:00Z`);
	return n.setUTCDate(n.getUTCDate() + t), n.toISOString().slice(0, 10);
};
function Ic(e, t, n) {
	let r = {
		on: "",
		renewal: !1
	};
	return !Nc.test(e) || e > t || Pc(e, t) > 1095 ? r : n ? !Nc.test(n.validUntil) || n.validUntil >= Fc(e, 365) ? r : {
		on: e,
		renewal: !0
	} : {
		on: e,
		renewal: !1
	};
}
function Lc(e, t, n) {
	if (!e || e.status !== "done" || !e.completedAt) return "";
	let r = n(e.completedAt);
	return !Nc.test(r) || r > t ? "" : Pc(r, t) <= 1095 ? r : "";
}
//#endregion
//#region src/certification/core/assess.ts
var Rc = 864e5;
function zc(e, t) {
	return Math.round((Date.parse(`${t}T00:00:00Z`) - Date.parse(`${e}T00:00:00Z`)) / Rc);
}
function Bc(e, t) {
	let n = /* @__PURE__ */ new Date(`${e}T00:00:00Z`);
	return n.setUTCDate(n.getUTCDate() + t), n.toISOString().slice(0, 10);
}
function Vc(e, t) {
	if (e.months === null) return "";
	let n = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e.establishedAt ?? "");
	if (n) {
		let r = Number(n[1]) + t, i = Number(n[2]), a = new Date(Date.UTC(r, i, 0)).getUTCDate(), o = `${r}-${n[2]}-${String(Math.min(Number(n[3]), a)).padStart(2, "0")}`;
		return o <= e.today ? e.today : o;
	}
	let r = t * 12 - e.months;
	if (r <= 0) return e.today;
	let i = /* @__PURE__ */ new Date(`${e.today.slice(0, 7)}-01T00:00:00Z`);
	return i.setUTCMonth(i.getUTCMonth() + r), i.toISOString().slice(0, 7);
}
var Hc = (e) => Math.abs(e) >= 1e8 ? `${Math.round(e / 1e7) / 10}억원` : `${Math.round(e / 1e4).toLocaleString()}만원`;
function Uc(e, t) {
	return e.held.find((e) => e.key === t) ?? null;
}
function Wc(e, t) {
	let n = Uc(e, t);
	if (!n || !n.validUntil) return null;
	let r = vc(t, n.validUntil, e.today);
	return r && (r.phase === "expired" || r.phase === "grace") ? {
		h: n,
		plan: r
	} : null;
}
function Gc(e, t) {
	let n = Uc(e, t);
	if (!n) return null;
	let r = Wc(e, t);
	return r && r.plan.phase === "expired" ? null : n;
}
function Kc(e) {
	return Ic(e.ventureWorkDoneOn ?? "", e.today, Uc(e, "venture"));
}
var qc = "받은 확인서를 서류함에 넣거나(글을 읽으면) 회사 정보 '보유 인증' 칸에 적으면 '보유 중' 으로 봐요";
function Jc(e, t) {
	let n = Wc(t, e.key);
	if (!n || n.plan.phase !== "expired") return e;
	let r = -n.plan.daysLeft, i = e.key === "venture" ? Kc(t).on : "";
	return i ? {
		...e,
		oneLine: `이전 인증 만료(${n.h.validUntil}) · ${e.oneLine}`,
		reasons: [{
			state: "warn",
			text: `이전 ${e.label} 만료 ${n.h.validUntil}(${r}일 지남) — 그 뒤 벤처인증 업무 완료(${i}) · 새 확인서를 서류함에`
		}, ...e.reasons],
		renewal: {
			validUntil: n.h.validUntil,
			daysLeft: n.plan.daysLeft,
			prepareFrom: n.plan.todoOn,
			note: zs[e.key].renewalNote,
			phase: "expired",
			graceUntil: n.plan.graceUntil
		},
		expired: !0
	} : {
		...e,
		oneLine: `이전 인증 만료(${n.h.validUntil}, ${r}일 지남) — 다시 신청해야 합니다 · ${e.oneLine}`,
		reasons: [{
			state: "no",
			text: `이전 ${e.label} 만료 ${n.h.validUntil}(${r}일 지남)${n.plan.graceUntil ? ` · 연장 신청 기간(${n.plan.graceUntil}까지)도 지남` : ""} — 신규로 신청`
		}, ...e.reasons],
		renewal: {
			validUntil: n.h.validUntil,
			daysLeft: n.plan.daysLeft,
			prepareFrom: n.plan.todoOn,
			note: zs[e.key].renewalNote,
			phase: "expired",
			graceUntil: n.plan.graceUntil
		},
		expired: !0
	};
}
function Yc(e, t) {
	let n = [], r = [];
	for (let i of e.evidence) {
		let e = t.evidence.find((e) => e.id === i.id);
		e?.have && !e.stale ? n.push(i.label) : r.push(i.label);
	}
	return {
		have: n,
		missing: r
	};
}
function Xc(e) {
	return e.size === "mid_large" || e.size === "large" ? {
		weight: "must",
		state: "no",
		text: "중소기업이 아님(중견 · 대기업)"
	} : e.smeDoc ? {
		weight: "must",
		state: "ok",
		text: "중소기업(중소기업확인서 있음)"
	} : e.size === "small" || e.size === "medium" ? {
		weight: "must",
		state: "ok",
		text: `${e.size === "small" ? "소기업" : "중기업"}(중소기업확인서 기준으로 확인함)`
	} : {
		weight: "must",
		state: "unknown",
		text: `중소기업 여부 · 확인 필요${e.employees !== null && e.employees < 50 && (e.revenue === null || e.revenue < 4e10) ? ` — 직원 ${e.employees}명으로 중소기업으로 보이지만 확정 아님` : ""}(중소기업확인서로 확인)`
	};
}
function Zc(e) {
	return e.filter((e) => e.state === "unknown").map((e) => e.text.split(" — ")[0].replace(/\s*·?\s*확인 필요.*$/, "").replace(/\(.*\)$/, "").trim());
}
function Qc(e, t) {
	if (e.years === null) return {
		weight: "must",
		state: "unknown",
		text: `업력 ${t}년 이상 — 설립일 확인 필요`
	};
	if (e.years >= t) return {
		weight: "must",
		state: "ok",
		text: `업력 ${t}년 이상 충족(${e.years}년)`
	};
	let n = Vc(e, t);
	return {
		weight: "must",
		state: "no",
		text: `업력 ${e.years}년 — ${t}년 이상 필요${n ? `(${n} 부터 가능)` : ""}`
	};
}
function $c(e) {
	return e.exclusionFlags.length ? {
		weight: "must",
		state: "no",
		text: `제외 사유: ${e.exclusionFlags.join(" · ")}`
	} : e.basis && !e.basis.some((e) => e.field === "exclusion" && e.state !== "missing") ? {
		weight: "note",
		state: "unknown",
		text: e.arrearsClear ? "회생 · 어음 거래정지 · 체불 명단 같은 제외 사유 — 신청 전 확인 필요(체납은 납세 · 완납증명서로 없음)" : "체납 · 회생 같은 제외 사유 — 신청 전 확인 필요"
	} : {
		weight: "must",
		state: "ok",
		text: "체납 · 회생 같은 제외 사유 확인된 것 없음(신청 전 최종 확인)"
	};
}
var el = {
	very_high: 5,
	high: 4,
	medium: 3,
	low: 2,
	very_low: 1,
	unknown: 0
};
function tl(e, t) {
	return e !== "unknown" && el[e] > el[t] ? t : e;
}
function nl(e, t) {
	if (t === 0) return "very_high";
	let n = e / t;
	return n < 1 / 3 ? "medium" : n < .75 ? "high" : "very_high";
}
function rl(e, t, n, r, i, a, o, s, c) {
	let l = Yc(e, t), u = Uc(t, e.key), d;
	if (u && u.validUntil) {
		let n = vc(e.key, u.validUntil, t.today), r = zc(t.today, u.validUntil);
		d = {
			validUntil: u.validUntil,
			daysLeft: r,
			prepareFrom: n ? n.noticeOn : Bc(u.validUntil, -e.prepareDaysBefore),
			note: e.renewalNote,
			...n ? {
				phase: n.phase,
				graceUntil: n.graceUntil
			} : {}
		};
	}
	let f = c ?? Dc(n), p = r === "held" ? f : tl(f, nl(l.have.length, l.have.length + l.missing.length)), m = Oc(n);
	return p !== f && m.push({
		state: "warn",
		text: `제출 자료 ${l.have.length}/${l.have.length + l.missing.length} 준비 — 자료가 더 모이면 준비도가 올라갑니다`
	}), {
		key: e.key,
		label: e.label,
		readiness: p,
		recommendation: r,
		oneLine: i,
		reasons: m,
		missingFacts: s,
		missingEvidence: l.missing,
		haveEvidence: l.have,
		benefits: Ec(e.benefits, t),
		timing: a,
		nextAction: o,
		...d ? { renewal: d } : {}
	};
}
function il(e, t) {
	let n = Uc(t, e.key), r = [{
		weight: "must",
		state: "ok",
		text: `${e.label} 보유${n.note ? ` · ${n.note}` : ""}`
	}];
	!n.validUntil && e.validYears && r.push({
		weight: "core",
		state: "unknown",
		text: "유효기간 — 확인서로 확인 필요"
	});
	let i = n.validUntil ? vc(e.key, n.validUntil, t.today) : null, a, o = "이미 보유 중입니다", s = "held", c = {
		label: "보유 인증 관리",
		kind: "wait"
	};
	return i ? i.phase === "grace" ? (a = `만료 ${-i.daysLeft}일 지남 — ${i.graceUntil}까지 연장 신청 가능`, o = `유효기간이 지났지만 ${i.graceUntil}까지 연장 신청할 수 있습니다`, s = "now", c = {
		label: "지금 연장 신청",
		kind: "renew"
	}, r.push({
		weight: "core",
		state: "warn",
		text: `유효기간 ${i.validUntil} 지남 · 연장 신청 마지막 날 ${i.graceUntil}`
	})) : i.phase === "todo" || i.phase === "notice" ? (a = `${mc[i.phase]} — 만료까지 ${i.daysLeft}일(${i.validUntil})`, o = i.phase === "todo" ? "갱신 서류를 준비할 때입니다" : "갱신 준비 시기가 다가왔습니다", c = {
		label: "갱신 준비 시작",
		kind: "renew"
	}) : a = `유효 · ${i.validUntil} 까지(갱신 준비 ${i.noticeOn} 부터)` : a = e.validYears ? "유효기간을 적어 두면 갱신 준비일을 알려 드립니다" : "요건 유지 · 변경 신고 관리", rl(e, t, r, s, o, a, c, n.validUntil || !e.validYears ? [] : ["유효기간"], "very_high");
}
function al(e) {
	let t = e.researchUnit === "lab" || e.researchUnit === "dept", n = (e.patents ?? 0) > 0, r = Sc(e) === !0 || e.rndPlan === !0;
	return {
		lab: t,
		patents: n,
		rnd: r,
		count: [
			t,
			n,
			r
		].filter(Boolean).length
	};
}
function ol(e) {
	let t = zs.innobiz;
	if (Gc(e, "innobiz")) return il(t, e);
	let n = al(e), r = [
		Xc(e),
		Qc(e, 3),
		$c(e)
	];
	r.push(ac(e.ksic, e.industryGroup, e.industryText)), r.push(e.researchUnit === null ? {
		weight: "core",
		state: "unknown",
		text: "연구조직(연구소 · 전담부서) — 확인 필요"
	} : n.lab ? {
		weight: "core",
		state: "ok",
		text: e.researchUnit === "lab" ? "기업부설연구소 보유" : "연구개발전담부서 보유"
	} : {
		weight: "core",
		state: "warn",
		text: "연구조직 없음 — 연구소 · 전담부서가 있으면 크게 유리"
	}), r.push(e.patents === null ? {
		weight: "core",
		state: "unknown",
		text: "특허 · 지식재산 — 확인 필요"
	} : e.patents > 0 ? {
		weight: "core",
		state: "ok",
		text: `특허 ${e.patents}건 보유`
	} : {
		weight: "core",
		state: "warn",
		text: "특허 없음 — 기술 성과 증빙 보강 필요"
	}), r.push(Sc(e) === null && e.rndPlan === null ? {
		weight: "core",
		state: "unknown",
		text: "연구개발 활동 · 비용 — 확인 필요"
	} : n.rnd ? {
		weight: "core",
		state: "ok",
		text: Sc(e) ? `연구개발비 ${Cc(e)}` : "연구개발 계획 있음"
	} : {
		weight: "core",
		state: "warn",
		text: "연구개발 활동 기록이 약함"
	}), r.push(e.revenue === null ? {
		weight: "core",
		state: "unknown",
		text: "매출 · 재무 — 재무제표 필요"
	} : e.operatingProfit !== null && e.operatingProfit < 0 ? {
		weight: "core",
		state: "warn",
		text: "영업손실 — 재무 지표 보강 필요"
	} : {
		weight: "core",
		state: "ok",
		text: `매출 ${Hc(e.revenue)}`
	});
	let i = e.researchUnit !== null && e.patents !== null && (Sc(e) !== null || e.rndPlan !== null), a = Dc(r), o = i && n.count === 0 ? tl(a, "low") : n.count === 1 ? tl(a, "medium") : a, s = Zc(r), c = e.years !== null && e.years < 3, l = r.some((e) => e.weight === "must" && e.state === "no"), u, d, f, p;
	if (c) {
		let t = Vc(e, 3);
		u = "too_early", d = `업력 3년 이상부터 신청 가능${t ? ` — ${t} 부터` : ""}`, f = n.lab ? "그 사이 연구소 · 특허를 쌓아 두면 바로 신청" : "먼저 연구소 · 벤처로 기반을 만들고 3년 차에", p = {
			label: "업력 되는 날 알림",
			kind: "wait"
		};
	} else l ? (u = "ineligible", d = r.find((e) => e.weight === "must" && e.state === "no").text, f = "제외 사유 해소 전에는 신청 불가", p = {
		label: "제외 사유 확인",
		kind: "confirm_facts"
	}) : o === "unknown" ? (u = "need_info", d = `${s.slice(0, 2).join(", ")} 확인이 먼저 필요`, f = "정보를 채우면 바로 다시 판정", p = {
		label: "모자란 정보 채우기",
		kind: "confirm_facts"
	}) : n.count === 0 && i ? (u = "low_priority", d = "연구조직 · 특허 · 연구개발이 아직 없어 이노비즈는 나중에 — 메인비즈가 더 맞을 수 있음", f = "기술 기반(연구조직 · 특허 · 연구개발)이 생기면 다시 검토", p = {
		label: "메인비즈 살펴보기",
		kind: "self_check"
	}) : o === "very_high" || o === "high" ? (u = "now", d = `업력 요건 충족${n.lab ? " · 연구조직 보유" : ""}${n.patents ? " · 특허 보유" : ""} — 사전진단부터`, f = e.policyFundPlan ? "정책자금 신청 전에 준비 추천" : "지금 진행 추천", p = {
		label: "사전진단 시작",
		kind: "self_check"
	}) : o === "medium" ? (u = "possible", d = `진행 가능 · ${r.filter((e) => e.state === "warn").map((e) => e.text.split(" — ")[0]).slice(0, 2).join(" · ") || "증빙"} 보강 권장`, f = "3개월 안에 증빙을 갖추고 검토", p = {
		label: "사전진단 시작",
		kind: "self_check"
	}) : (u = "after_fix", d = "연구조직 · 특허 · R&D 기록을 먼저 보강", f = n.lab ? "특허 · 연구 기록 보강 후" : "연구소(또는 전담부서) 먼저 추천", p = {
		label: "보강할 것 보기",
		kind: "collect_docs"
	});
	return rl(t, e, r, u, d, f, p, s, o);
}
function sl(e, t) {
	let n = zs.mainbiz;
	if (Gc(e, "mainbiz")) return il(n, e);
	let r = [
		Xc(e),
		Qc(e, 3),
		$c(e)
	];
	if (r.push(uc(e.ksic, e.industryText)), e.totalAssets !== null && e.totalLiabilities !== null) {
		let t = e.totalAssets - e.totalLiabilities;
		if (t <= 0) r.push({
			weight: "must",
			state: "no",
			text: "완전자본잠식 — 신청 제외"
		});
		else {
			let n = e.totalLiabilities / t;
			r.push(n >= 10 ? {
				weight: "must",
				state: "no",
				text: `부채비율 ${Math.round(n * 100)}% — 1,000% 이상은 제외`
			} : {
				weight: "core",
				state: n <= 2 ? "ok" : "warn",
				text: `부채비율 ${Math.round(n * 100)}%`
			});
		}
	} else r.push({
		weight: "core",
		state: "unknown",
		text: "부채비율 · 자본잠식 — 재무제표 필요"
	});
	r.push(e.operatingProfit === null ? {
		weight: "core",
		state: "unknown",
		text: "영업이익 — 재무제표 필요"
	} : e.operatingProfit > 0 ? {
		weight: "core",
		state: "ok",
		text: `영업이익 ${Hc(e.operatingProfit)}`
	} : {
		weight: "core",
		state: "warn",
		text: "영업손실 — 경영 성과 보강 필요"
	}), r.push(e.employees === null ? {
		weight: "core",
		state: "unknown",
		text: "직원 수 — 확인 필요"
	} : e.employees >= 5 ? {
		weight: "core",
		state: "ok",
		text: `직원 ${e.employees}명 — 조직 · 인사 체계 평가 가능`
	} : {
		weight: "core",
		state: "warn",
		text: `직원 ${e.employees}명 — 조직 · 인사 체계 증빙이 약할 수 있음`
	});
	let i = e.evidence.find((e) => e.id === "hr_rules");
	r.push(i?.have ? {
		weight: "core",
		state: "ok",
		text: "취업규칙 · 인사 기록 있음"
	} : {
		weight: "core",
		state: "warn",
		text: "취업규칙 · 인사 · 교육 기록 보강"
	});
	let a = Dc(r), o = Zc(r), s = r.find((e) => e.weight === "must" && e.state === "no"), c = e.years !== null && e.years < 3, l = al(e), u, d, f, p;
	if (c) {
		let t = Vc(e, 3);
		u = "too_early", d = `업력 3년 이상부터${t ? ` — ${t} 부터` : ""}`, f = "그 사이 사업계획 · 성과 관리 기록을 쌓아 두기", p = {
			label: "업력 되는 날 알림",
			kind: "wait"
		};
	} else s ? (u = "ineligible", d = s.text, f = "제외 사유 해소 전에는 신청 불가", p = {
		label: "제외 사유 확인",
		kind: "confirm_facts"
	}) : a === "unknown" ? (u = "need_info", d = `${o.slice(0, 2).join(", ")} 확인이 먼저 필요`, f = "재무제표 · 직원 수를 채우면 바로 다시 판정", p = {
		label: "모자란 정보 채우기",
		kind: "confirm_facts"
	}) : t && (t.recommendation === "now" || t.recommendation === "held") && l.count >= 2 ? (u = "low_priority", d = "진행 가능하나 기술 기반이 강해 이노비즈가 먼저", f = "이노비즈 뒤에 필요하면", p = {
		label: "살펴보기",
		kind: "self_check"
	}) : a === "very_high" || a === "high" ? (u = "now", d = "업력 · 재무 요건 충족 — 경영 혁신 증빙만 갖추면 진행", f = e.policyFundPlan || e.procurement ? "정책자금 · 조달 전에 준비 추천" : "지금 진행 추천", p = {
		label: "사전진단 시작",
		kind: "self_check"
	}) : a === "medium" ? (u = "possible", d = "진행 가능 · 경영 기록(계획 · 성과 · 인사) 보강 권장", f = "3개월 안에 검토", p = {
		label: "사전진단 시작",
		kind: "self_check"
	}) : (u = "after_fix", d = "재무 · 조직 기록을 먼저 보강", f = "재무 개선 · 기록 정비 후", p = {
		label: "보강할 것 보기",
		kind: "collect_docs"
	});
	return rl(n, e, r, u, d, f, p, o, a);
}
function cl(e) {
	let t = zs.venture, n = Kc(e);
	if (Gc(e, "venture")) {
		let r = il(t, e);
		return n.on ? {
			...r,
			recommendation: "held",
			oneLine: "재확인 업무를 끝냈어요 — 새 확인서를 서류함에 넣어 주세요",
			reasons: [{
				state: "warn",
				text: `새 벤처기업확인서 — 벤처인증 업무 완료(${n.on}) · ${qc}`
			}, ...r.reasons],
			timing: "새 확인서를 넣은 뒤",
			nextAction: {
				label: Mc,
				kind: "collect_docs"
			},
			renewal: void 0
		} : r;
	}
	if (n.on) return {
		...rl(t, e, [{
			weight: "must",
			state: "unknown",
			text: `벤처기업확인서 — 벤처인증 업무 완료(${n.on}) · ${qc}`
		}], "need_info", "벤처인증 업무를 끝냈어요 — 받은 확인서를 서류함에 넣어 주세요", "확인서를 서류함에 넣은 뒤", {
			label: Mc,
			kind: "collect_docs"
		}, ["벤처기업확인서"]),
		missingEvidence: ["벤처기업확인서"],
		haveEvidence: []
	};
	let r = e.researchUnit === "lab" || e.researchUnit === "dept", i = [];
	i.push(e.researchUnit === null ? {
		weight: "core",
		state: "unknown",
		text: "연구조직 — 확인 필요"
	} : r ? {
		weight: "core",
		state: "ok",
		text: "연구조직 보유 — 연구개발유형 가능성"
	} : {
		weight: "core",
		state: "warn",
		text: "연구조직 없음 — 연구개발유형은 연구소 · 전담부서 필요"
	});
	let a = Hc(Vs.minExpenseWon);
	e.rndExpense === null ? e.rndRange === "none" || e.rndRange === "under_50m" ? i.push({
		weight: "core",
		state: "warn",
		text: `연구개발비 ${Cc(e)} — ${a} 미만이면 연구개발유형 기준 미달`
	}) : wc(e) ? i.push({
		weight: "core",
		state: "unknown",
		text: `정확한 연구개발비 확인 필요 — 고른 범위(${bc[e.rndRange]})로는 공식 판단 불가(${a} 이상 · 매출 대비 비율)`
	}) : i.push({
		weight: "core",
		state: "unknown",
		text: `연구개발비 — ${a} 이상인지 확인 필요`
	}) : i.push(e.rndExpense >= Vs.minExpenseWon ? {
		weight: "core",
		state: "ok",
		text: `연구개발비 ${Hc(e.rndExpense)}(${a} 이상)`
	} : {
		weight: "core",
		state: "warn",
		text: `연구개발비 ${Hc(e.rndExpense)} — ${a} 미만`
	});
	let o = e.years !== null && e.years < 3, s = o || e.revenue === 0 ? !0 : null;
	if (o) i.push({
		weight: "core",
		state: "ok",
		text: "창업 3년 미만 — 매출 대비 비율 미적용(법 제2조의2 단서 · 5천만원 이상은 그대로)"
	});
	else if (e.rndExpense !== null && e.revenue !== null && e.revenue > 0) {
		let t = e.rndExpense / e.revenue, n = (e) => `${Math.round(e * 1e3) / 10}%`, r = Gs(e.ksic, e.revenue);
		r ? s = t >= r.ratio : t < Vs.minRatio && (s = !1), r ? i.push(t >= r.ratio ? {
			weight: "core",
			state: "ok",
			text: `매출 대비 연구개발비 ${n(t)}(기준 ${n(r.ratio)} 이상 · 별표1 '${r.row}')`
		} : {
			weight: "core",
			state: "warn",
			text: `매출 대비 연구개발비 ${n(t)} — 기준 ${n(r.ratio)} 미만(별표1 '${r.row}')`
		}) : i.push({
			weight: "core",
			state: "unknown",
			text: `세부 업종 확인 필요 — 매출 대비 연구개발비 ${n(t)} · 기준 비율은 세부 업종(KSIC)과 매출 구간으로 정해짐(5~10%)`
		});
	}
	let c = e.legacyVenture?.patentStatus === "filed" && !(e.patents ?? 0) ? `특허 출원 중${e.legacyVenture.applicationNumber ? `(${e.legacyVenture.applicationNumber})` : ""}` : "";
	i.push(c && e.patents === null ? {
		weight: "core",
		state: "unknown",
		text: `특허 등록 여부 — ${c} · 등록 확인 필요(출원도 기술성 자료)`
	} : e.patents === null ? {
		weight: "core",
		state: "unknown",
		text: "특허 — 확인 필요"
	} : e.patents > 0 ? {
		weight: "core",
		state: "ok",
		text: `특허 ${e.patents}건 — 혁신성 증빙`
	} : {
		weight: "core",
		state: "warn",
		text: c ? `등록 특허 없음 · ${c} — 혁신성장유형은 사업계획 · 기술성으로 평가` : "특허 없음 — 혁신성장유형은 사업계획 · 기술성으로 평가"
	});
	let l = Dc(i), u = Zc(i), d = r && (e.rndExpense ?? 0) >= Vs.minExpenseWon, f = d && s !== !1, p = r && wc(e), m, h, g;
	l === "unknown" ? (m = "need_info", h = `${u.slice(0, 2).join(", ")} 확인이 먼저 필요`, g = "정보를 채우면 유형을 골라 드립니다") : f ? (m = "now", h = "연구개발유형 요건에 가까움 — 연구소 · 연구개발비 증빙으로", g = e.policyFundPlan ? "정책자금 신청 전에 준비 추천" : "지금 진행 추천") : d && s === !1 ? (m = "possible", h = "연구개발비 금액은 넘지만 매출 대비 비율이 기준 미만 — 비율을 맞추거나 혁신성장유형으로 검토", g = "연구개발비 비율을 맞춘 뒤(또는 혁신성장유형)") : p ? (m = "possible", h = "연구개발유형 가능성 — 정확한 연구개발비 확인 필요", g = "재무제표로 정확한 연구개발비를 확인한 뒤") : (e.patents ?? 0) > 0 || e.rndPlan ? (m = "possible", h = "혁신성장유형 검토 추천 — 기술성 · 성장성 평가", g = "사업계획서를 갖추고 검토") : !r && e.rndPlan === !1 && Sc(e) !== !0 ? (m = "low_priority", h = "연구개발 · 특허 · 혁신 제품 계획이 생기면 검토 — 지금은 우선순위 낮음", g = "기술 · 혁신 계획이 생기면") : r ? (m = "possible", h = "연구개발비를 쌓으면 연구개발유형 가능", g = "연구개발비 5천만원 이상 쌓인 뒤") : (m = "after_fix", h = "연구소(또는 전담부서)를 먼저 — 연구개발유형 길이 열림", g = "연구소 먼저 추천");
	let _ = m === "low_priority" ? tl(l, "low") : m !== "now" && l === "very_high" ? "high" : l;
	return rl(t, e, i, m, h, g, {
		label: "벤처 준비 확인",
		kind: "collect_docs"
	}, u, _);
}
function ll(e) {
	return Gc(e, "venture") ? Bs.venture : e.size === "small" || e.size === null && e.employees !== null && e.employees < 50 ? e.months !== null && e.months < 36 ? Bs.smallStartup : Bs.small : e.size === "medium" ? Bs.medium : e.size === "mid_large" ? Bs.midLarge : e.size === "large" ? Bs.large : null;
}
function ul(e) {
	let t = zs.lab;
	if (e.researchUnit === "lab" || Uc(e, "lab")) {
		let n = Uc(e, "lab") ?? {
			key: "lab",
			validUntil: "",
			note: ""
		};
		return il(t, {
			...e,
			held: [...e.held.filter((e) => e.key !== "lab"), n]
		});
	}
	let n = ll(e), r = [];
	e.researchers === null ? r.push({
		weight: "must",
		state: "unknown",
		text: `연구전담요원 수 — 확인 필요${n ? `(${n}명 이상)` : ""}`
	}) : n === null && e.researchers >= Bs.dept ? r.push({
		weight: "must",
		state: "unknown",
		text: `기업 규모 — 확인 필요(연구전담요원 ${e.researchers}명 · 연구소 기준은 규모에 따라 2~10명)`
	}) : n !== null && e.researchers >= n ? r.push({
		weight: "must",
		state: "ok",
		text: `연구전담요원 ${e.researchers}명(기준 ${n}명 이상)`
	}) : e.researchers >= Bs.dept ? r.push({
		weight: "core",
		state: "warn",
		text: `연구전담요원 ${e.researchers}명 — 연구소 기준(${n ?? "?"}명) 미만, 전담부서는 가능`
	}) : r.push({
		weight: "must",
		state: "no",
		text: "연구전담요원 없음 — 최소 1명(전담부서)"
	}), r.push({
		weight: "core",
		state: "unknown",
		text: "독립된 연구공간 — 현장 확인 필요"
	}), r.push(Sc(e) === !0 ? {
		weight: "core",
		state: "ok",
		text: "연구개발 활동 · 비용 있음"
	} : e.rndPlan ? {
		weight: "core",
		state: "ok",
		text: "연구개발 계획 있음"
	} : {
		weight: "core",
		state: "unknown",
		text: "연구개발 활동 — 확인 필요"
	});
	let i = Dc(r), a = Zc(r), o = e.researchers !== null && n !== null && e.researchers < n && e.researchers >= 1, s = e.researchers === 0 && e.rndPlan === !1 && Sc(e) !== !0, c = e.researchUnit === "dept" ? "possible" : s ? "not_needed" : i === "very_low" ? "after_fix" : o ? "possible" : i === "unknown" ? "need_info" : "now";
	return rl(t, e, r, c, e.researchUnit === "dept" ? "전담부서 보유 — 인원이 늘면 연구소로 전환 검토" : s ? "연구개발 계획이 생기면 검토 — 지금은 필요 없음" : o ? "연구개발전담부서부터 — 인원이 늘면 연구소로" : c === "need_info" ? "연구 인력 · 공간 조건 확인 필요" : c === "after_fix" ? "연구 인력을 먼저 갖춰야 함" : "연구 인력 조건 충족 — 공간 · 서류 준비", c === "now" ? "지금 진행 추천 — 벤처 · 이노비즈의 바탕" : c === "not_needed" ? "연구개발을 시작할 때" : "인력 · 공간을 갖춘 뒤", {
		label: "연구소 화면 열기",
		kind: "open_tool"
	}, a, i);
}
function dl(e) {
	let t = Jc(ol(e), e);
	return [
		ul(e),
		Jc(cl(e), e),
		t,
		Jc(sl(e, t), e),
		...jc(e)
	];
}
//#endregion
//#region src/services/saidArrears.ts
var fl = "밀린 세금 · 보험료", pl = "국세|지방세|부가가치세|부가세|소득세|종합소득세|종소세|법인세|원천세|재산세|세금|세무서", ml = "사대보험료|사대보험|4대보험료|4대보험|국민연금|건강보험료|건강보험|고용보험료|고용보험|산재보험료|산재보험|건보료|건보|연금|보험료|보험|공단", hl = `(?:${pl}|${ml})`, gl = "(?:은|는|이|가|을|를|도|만|랑|이랑|와|과|및|이든|든|둘다|모두|전부|다)?", _l = "(?:네|예|넵|넹|아니요|아뇨|아니오|음|저희는|저희|저흰|우리는|우리|현재는|현재|지금은|지금|아직은|아직까지는|아직까지|아직|따로|딱히|다행히|솔직히|그런거|그런것|그런건|자동이체라서?|자동이체로|해당)*", vl = "(?:밀린|연체된|체납된|미납된|미납|연체|체납|안낸|못낸)", yl = "(?:적|거|것|건|게|금액|세금|돈|내역|부분|사실|이력|기록|사항)?", bl = "(?:상태)?(?:습니당|어용|아용|슴|다|습니다만|습니다|어요|아요|음|네요|구요|고요|고|는데요|는데|은데|지만요|지만|죠|니다|입니다|이에요|예요|이고요|이고|인데요|인데|이지만|이구요|임|이요|요)?", xl = "(?:조금|좀|약간|많이|약|한|정도|쯤|치|분|씩|[0-9][0-9,.]*(?:천만|백만|억|만|천|백)?원?|[0-9]+(?:개월|달|건|분기)|한달|두달|세달|석달|네달|넉달|몇달|반년|한두달|(?:천만|백만|만)원|에|이)*", Sl = "(?:냈|납부했|완납했|완납|완납이|정상|정상납부|납부완료|완납증명서?(?:도)?(?:다)?(?:나오|나와|나옵))", Cl = "(?:제때|제때제때|꼬박꼬박|잘|정상적으로|정상|다|모두|전부|빠짐없이|성실히|성실하게|밀리지않고|안밀리고|연체없이|체납없이|밀린거없이|밀린것없이)", wl = (e) => RegExp(`^${_l}((?:${hl}${gl})*)${e}$`), Tl = wl(`(?:(?:(?:${vl}(?:${hl}${gl})*${yl}|사항|${yl})${gl})?(?:아무것도|전혀|하나도|한번도|한건도|조금도|따로|둘다|모두|다)*(?:없)|(?:한번도|전혀|하나도)*(?:안밀렸|안밀려있|안밀림|밀리지않았|밀리지않|밀린적없|연체안했)|(?:모두|전부|다|이미)*${Sl}|(?:매달|매월)*${Cl}+(?:매달|매월)*(?:납부|내고있|냈|납부하고있|납부중|내는중))${bl}`), El = wl(`${xl}(?:(?:다|아직|아직다)?(?:밀렸|밀려있|밀려|밀림|못냈|못내고있|못내|못냄|안냈|안냄)|${vl}${hl}?${yl}${gl}${xl}(?:있|남았|남아있)|(?:연체|체납|미납)(?:가|이|금이|금)?${xl}(?:중|있|됐|되어있|돼있|했|남았)|(?:연체|체납|미납)(?:가|이|금이|금)?|(?:분납|분할납부|분할)(?:하는)?(?:중|하고있)|나눠서?(?:내고있|내는중|납부중|납부하고있)|${xl}(?:남았|남아있|있))${xl}${bl}`), Dl = RegExp(`^${_l}(?:${hl}${gl})+(?=[^0-9]*[0-9])${xl}${bl}$`), Ol = wl("(?:빼고|빼고는|빼면|말고|말고는|제외하고|제외하면|제외)"), kl = /^(?:감사합니다|고맙습니다|수고하세요|대표님|선생님|[ㅎㅋㅠㅜ^~]*)$/, Al = RegExp(`^${_l}(?:${hl}${gl})+$`);
function jl(e) {
	let t = e.replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/[4사]\s*대\s*보험/g, "4대보험").replace(/([가-힣])고\s+있/g, "$1고있").replace(RegExp(`(${hl})\\s*(?:하고|이랑|랑|와|과|및|[·,/])\\s*(?=${hl})`, "g"), "$1랑 ").replace(/(않|밀리|없)(고|이)\s+(?=(?:다|잘|제때|꼬박|모두|전부|정상)\s)/g, "$1$2").replace(/([가-힣])(고요?|구요?|는데요?|은데요?|인데요?|지만요?|으며|이며)\s+/g, "$1$2,").replace(/(습니다|[어아]요|예요|이에요)\s+/g, "$1,").replace(RegExp(`(없음|있음|완납|정상|미납|체납|연체)\\s+(?=${hl})`, "g"), "$1,").split(/[,./·;:!?~()\n]+/).map((e) => e.trim()).filter((e) => e.replace(/\s/g, "") && !kl.test(e) && !RegExp(`^${_l}$`).test(e.replace(/\s/g, ""))), n = [], r = "";
	for (let e of t) Al.test(e.replace(/\s+/g, "")) ? r += `${e} ` : (n.push(r + e), r = "");
	return r && n.push(r.trim()), n.map((e) => {
		let t = e.replace(/\s+/g, "").replace(/[ㅎㅋㅠㅜ^]+/g, ""), n = new RegExp(ml).test(t), r = RegExp(`${vl}적(?:이|은|도)?(?:한번|몇번)?있`).test(t), i = n && !/밀|못|안냈|안냄|연체|체납|미납|분납|분할|나눠/.test(t) && (/원|건|[0-9]명|(?:^|[^0-9가-힣])[0-9]{2,}만/.test(t) || !/조금|좀|약간|많이|[0-9]+(?:개월|달)|[한두세네석넉몇]달|반년/.test(t)), a = Tl.test(t) ? "clear" : Ol.test(t) ? "except" : (El.test(t) || Dl.test(t)) && !r && !i ? "owe" : "";
		return {
			tax: new RegExp(pl).test(t),
			ins: n,
			state: a,
			text: e
		};
	});
}
var Ml = (e, t) => e.slice(t + 1).some((n) => n.state === "clear" && !/나머지|그\s*외|다른/.test(n.text) && (!n.tax && !n.ins || n.tax && e[t].tax || n.ins && e[t].ins));
function Nl(e) {
	let t = e.trim();
	if (/^없다고/.test(t)) return { kind: "none" };
	if (!/^있다고/.test(t)) return null;
	let n = jl(t.replace(/^있다고 하심(?:\([^)]*\))?\s*[—-]?\s*/, "")), r = !1, i = !1;
	return n.forEach((e, t) => {
		if (!(e.state === "clear" || e.state === "owe" && Ml(n, t))) {
			if (e.state === "except") {
				if (n[t + 1]?.state !== "clear") return;
			} else if (!e.state && /없|안\s*밀|밀리지\s*않|잘\s*내|다\s*(?:냈|내)|완납|정상|냈|빼고|말고/.test(e.text) && !/못\s*(?:냈|내)|안\s*냈|거의|반만|일부/.test(e.text)) return;
			r ||= e.tax, i ||= e.ins;
		}
	}), { kind: r && i ? "both" : r ? "tax" : i ? "insurance" : "unknown" };
}
function Pl(e, t) {
	let n = /하심\((\d{1,2})\/(\d{1,2})\)/.exec(e);
	if (!n) return "";
	let r = `-${n[1].padStart(2, "0")}-${n[2].padStart(2, "0")}`, i = `${t.slice(0, 4)}${r}`;
	return i <= t ? i : `${Number(t.slice(0, 4)) - 1}${r}`;
}
//#endregion
//#region src/services/vatReturnDoc.ts
function Fl(e) {
	return [...String(e || "").matchAll(/(20\d{2})-(\d{2})~(\d{2})\s+(-?[\d,]+)원/g)].map((e) => ({
		from: `${e[1]}-${e[2]}`,
		to: `${e[1]}-${e[3]}`,
		base: Number(e[4].replace(/,/g, ""))
	}));
}
function Il(e) {
	let t = Fl(e).sort((e, t) => e.to.localeCompare(t.to) || e.from.localeCompare(t.from)), n = t[t.length - 1];
	if (!n) return null;
	let r = (e) => `${Number(e.slice(0, 4)) - 1}${e.slice(4)}`, i = t.find((e) => e.from === r(n.from) && e.to === r(n.to));
	return !i || i.base <= 0 ? null : {
		cur: n,
		prev: i,
		pct: Math.round((n.base - i.base) / i.base * 100)
	};
}
function Ll(e) {
	return `${e.cur.from.slice(0, 4)}년 ${Number(e.cur.from.slice(5))}~${Number(e.cur.to.slice(5))}월 작년 같은 기간보다 ${e.pct > 0 ? "+" : ""}${e.pct}%`;
}
//#endregion
//#region src/services/vatDoc.ts
var Rl = String.raw`(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?`;
RegExp(`${Rl}\\s*[~∼～\\-]\\s*${Rl}`), new RegExp(Rl, "g");
function zl(e) {
	let t = /(\d{4}년보다\s*[+-]?\d+%)/.exec(e)?.[1], n = /(20\d{2})년 (\d{1,2})개월 [^(]*\([^)]*작년 같은 기간보다\s*([+-]?\d+%)\)/.exec(e);
	return [t ?? "", n ? `${n[1]}년 ${n[2]}개월 작년보다 ${n[3]}` : ""].filter(Boolean).join(" · ");
}
function Bl(e) {
	let t = /\d{4}년보다 ([+-]?\d+)%/.exec(e)?.[1], n = /작년 같은 기간보다 ([+-]?\d+)%/.exec(e)?.[1];
	return {
		trend3y: ((e) => e === void 0 ? null : Number(e) >= 3 ? "증가" : Number(e) <= -3 ? "감소" : "유지")(t),
		thisYear: ((e) => e === void 0 ? null : Number(e) >= 3 ? "전년보다 증가" : Number(e) <= -3 ? "감소" : "비슷")(n)
	};
}
//#endregion
//#region src/tools/employment/lib/taxCredit.ts
var Vl = [
	"서울",
	"경기",
	"인천"
];
function Hl(e) {
	return e ? Vl.indexOf(e) >= 0 ? "metro" : "local" : null;
}
var Ul = 2026, Wl = {
	metro: {
		youth: [
			700,
			1600,
			1700
		],
		normal: [
			400,
			900,
			1e3
		]
	},
	local: {
		youth: [
			1e3,
			1900,
			2e3
		],
		normal: [
			700,
			1200,
			1300
		]
	}
}, Gl = (e, t, n) => ({
	youth: e,
	normal: t,
	schedule: {
		youth: [
			e,
			e,
			e
		],
		normal: [
			t,
			t,
			t
		]
	},
	table: n
});
function Kl(e, t, n = Ul - 1) {
	let r = n >= Ul;
	if (t === "sme") {
		if (r) {
			let t = Wl[e === "local" ? "local" : "metro"];
			return {
				youth: t.youth[0],
				normal: t.normal[0],
				schedule: t,
				table: 2026
			};
		}
		return e === "local" ? Gl(1550, 950, 2023) : Gl(1450, 850, 2023);
	}
	return t === "mid" && !r ? Gl(800, 450, 2023) : Gl(0, 0, r ? 2026 : 2023);
}
function ql(e, t, n) {
	return [
		0,
		1,
		2
	].map((r) => (e.schedule.youth[r] * t + e.schedule.normal[r] * n) * 1e4);
}
var Jl = (e) => Math.floor(e * 100 + 1e-6) / 100, Yl = (e, t) => Math.max(0, Math.round((Jl(e) - Jl(t)) * 100) / 100);
function Xl(e) {
	let t = e || {}, n = typeof t.prevTotal == "number" && typeof t.curTotal == "number", r = n ? Yl(t.curTotal, t.prevTotal) : null, i = typeof t.prevYouth == "number" && typeof t.curYouth == "number", a = i ? Yl(t.curYouth, t.prevYouth) : null, o = a != null && r != null ? Math.min(a, r) : a, s = r != null && o != null ? Math.max(0, Math.round((r - o) * 100) / 100) : null, c = Number(t.unitYouth) || 0, l = Number(t.unitNormal) || 0, u = o == null ? null : Math.round(o * c * 1e4), d = s == null ? null : Math.round(s * l * 1e4), f = (u || 0) + (d || 0), p = r != null && a != null && a > r;
	return {
		computable: n,
		youthKnown: i,
		incTotal: r,
		incYouth: o,
		incNormal: s,
		creditYouth: u,
		creditNormal: d,
		creditTotal: u != null || d != null ? f : null,
		overYouth: p,
		needsRecheck: p
	};
}
function Zl(e, t, n) {
	let r = Kl(t ?? "metro", n, e.cur.year);
	return {
		units: r,
		estimate: Xl({
			region: t,
			sizeType: n,
			prevTotal: e.prev.total,
			prevYouth: e.prev.youth,
			curTotal: e.cur.total,
			curYouth: e.cur.youth,
			unitYouth: r.youth,
			unitNormal: r.normal
		})
	};
}
function Ql(e) {
	return String(Math.round(e * 100) / 100);
}
function $l(e) {
	let t = e, n = (e) => {
		let t = e;
		return !!t && typeof t.year == "number" && typeof t.total == "number" && typeof t.youth == "number" && typeof t.actualMonths == "number";
	};
	return t && n(t.prev) && n(t.cur) && (t.basis === "history" || t.basis === "current") ? t : null;
}
//#endregion
//#region src/services/creditScoreDoc.ts
function eu(e) {
	let t = [...String(e || "").replace(/20\d{2}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}\s*일?/g, " ").matchAll(/(?<!\d)(\d{3})(?!\d)\s*점?/g)].map((e) => Number(e[1])).filter((e) => e >= 100 && e <= 999);
	return t.length ? Math.min(...t) : null;
}
function tu(e) {
	let t = /(?:NICE|나이스|지키미)\s*[:：]?\s*(\d{3})(?!\d)/i.exec(String(e || ""));
	return t ? Number(t[1]) : /KCB|올크레딧/i.test(String(e || "")) ? null : eu(e);
}
function nu(e) {
	return /(20\d{2}-\d{2}-\d{2})\s*조회/.exec(String(e || ""))?.[1] ?? "";
}
function ru(e) {
	return e >= 900 ? "900점 이상" : e >= 800 ? "800점대" : e >= 700 ? "700점대" : e >= 600 ? "600점대" : "600점 미만";
}
//#endregion
//#region src/services/taxCalc.ts
var iu = new Intl.NumberFormat("ko-KR");
function L(e) {
	if (e == null || isNaN(e)) return "-";
	let t = e < 0 ? "-" : "", n = Math.round(Math.abs(e));
	return t + iu.format(n) + "원";
}
function R(e, t) {
	return e == null || !Number.isFinite(e) ? "-" : (e * 100).toFixed(t === void 0 ? 1 : t) + "%";
}
var au = /^(?:(\d*(?:\.\d+)?)천)?(?:(\d*(?:\.\d+)?)백)?(?:(\d*(?:\.\d+)?)십)?(\d+(?:\.\d+)?)?$/, ou = /^(?:([\d.천백십]*)조)?(?:([\d.천백십]*)억)?(?:([\d.천백십]*)만)?([\d.천백십]*)$/;
function su(e) {
	if (e === "") return 1;
	let t = au.exec(e);
	if (!t) return null;
	let n = (e) => e === void 0 ? 0 : e === "" ? 1 : Number(e);
	return n(t[1]) * 1e3 + n(t[2]) * 100 + n(t[3]) * 10 + (t[4] ? Number(t[4]) : 0);
}
function cu(e) {
	let t = String(e ?? "").replace(/[\s,]/g, "").replace(/원$/, ""), n = !1, r = /^\((.+)\)$/.exec(t);
	if (r && (n = !0, t = r[1]), /^[-△]/.test(t) && (n = !n, t = t.slice(1)), t === "") return null;
	let i = ou.exec(t);
	if (!i) return null;
	let [, a, o, s, c] = i, l = 0;
	if (a === void 0 && o === void 0 && s === void 0) {
		if (c === "") return null;
		let e = /^\d+(?:\.\d+)?$/.test(c) ? Number(c) : su(c);
		if (e === null) return null;
		l = e;
	} else {
		for (let [e, t] of [
			[a, 0xe8d4a51000],
			[o, 1e8],
			[s, 1e4]
		]) {
			if (e === void 0) continue;
			let n = su(e);
			if (n === null) return null;
			l += n * t;
		}
		if (c) {
			let e = su(c);
			if (e === null) return null;
			l += s === void 0 && o !== void 0 && /[천백십]/.test(c) ? e * 1e4 : e;
		}
	}
	return n ? -l : l;
}
function lu(e) {
	let t = String(e ?? "").replace(/[\s,]/g, "").replace(/원$/, ""), n = cu(t);
	if (n !== null && Number.isFinite(n)) return n;
	let r = parseFloat(t);
	return isNaN(r) ? 0 : r;
}
function uu(e) {
	return e.kind === "rows";
}
function du(e) {
	let t = {}, n = (e) => {
		uu(e) ? t[e.id] = e.defaults.map((e) => ({ ...e })) : t[e.id] = e.default;
	};
	for (let t of e.shared ?? []) t.fields.forEach(n);
	for (let t of e.subs) for (let e of t.groups) e.fields.forEach(n);
	return t;
}
function z(e) {
	return {
		num: (t) => lu(typeof e[t] == "string" ? e[t] : ""),
		str: (t) => typeof e[t] == "string" ? e[t] : "",
		rows: (t) => Array.isArray(e[t]) ? e[t] : []
	};
}
var B = (e, t, n) => ({
	k: e,
	v: t,
	cls: n
}), fu = (e) => ({
	k: e,
	v: "",
	cls: "divider"
}), V = (e, t, n, r) => ({
	id: e,
	label: t,
	type: "amount",
	default: n,
	hint: r
}), H = (e, t, n, r = {}) => ({
	id: e,
	label: t,
	type: "number",
	default: n,
	...r
}), U = (e, t, n, r) => ({
	id: e,
	label: t,
	type: "select",
	default: r,
	options: n
}), pu = (e, t, n) => ({
	id: e,
	label: t,
	type: "date",
	default: n
}), mu = (e, t, n) => ({
	id: e,
	label: t,
	type: "text",
	default: n
});
function hu(e) {
	let { num: t, str: n } = z(e), r = t("g_principal"), i = t("g_rate") / 100, a = t("g_corp") / 100, o = t("g_inc") / 100, s = t("g_ins") / 100, c = n("g_debt") === "있음", l = t("g_borrow") / 100, u = Math.max(1, Math.min(10, Math.round(t("g_years")))), d = [], f = 0;
	for (let e = 1; e <= 10; e++) {
		let t = r * i, n = t * a, u = t * o, p = t * s, m = c ? r * l * a : 0, h = n + u + p + m;
		f += h, d.push({
			y: e,
			principal: r,
			interest: t,
			corpTax: n,
			incTax: u,
			insBurden: p,
			nonDeduct: m,
			annual: h,
			cum: f
		});
	}
	let p = d[0].annual, m = d[u - 1].cum, h = d[9].cum;
	return {
		blocks: [{
			id: "g_out",
			title: "결과 요약",
			tone: "dark",
			lines: [
				B("연간 손실액 (1년차 기준)", L(p)),
				B(`분석기간(${u}년) 누적손실`, L(m), "highlight"),
				B("10년 방치 시 누적손실", L(h), "big"),
				B("10년 누적손실 / 원금 비율", R(h / r))
			]
		}],
		tables: [{
			id: "g_table",
			title: "연도별 손실 계산표",
			head: [
				"연차",
				"가지급금 잔액",
				"인정이자",
				"법인세추가부담",
				"대표이사 소득세",
				"4대보험 추가",
				"지급이자 손금불산입",
				"연간손실합계",
				"누적손실"
			],
			rows: d.map((e) => ({
				best: e.y === u,
				cells: [
					String(e.y),
					L(e.principal),
					L(e.interest),
					L(e.corpTax),
					L(e.incTax),
					L(e.insBurden),
					L(e.nonDeduct),
					L(e.annual),
					L(e.cum)
				]
			})),
			note: "※ 가지급금 원금은 상환되지 않는다고 가정하며(잔액 고정), 매년 동일한 인정이자율을 적용해 인정이자를 계산합니다. 인정이자가 다시 가지급금에 가산되는 경우(복리)에는 손실 규모가 본 표보다 더 커질 수 있습니다. 본 계산기는 상담·교육용 참고자료입니다."
		}]
	};
}
var gu = {
	natPension: .0475,
	natPensionCap: 659e4,
	health: .03595,
	ltc: .1314,
	local: .1,
	basicDeduct: 15e5,
	stdCredit: 13e4,
	earnedCap: 2e7,
	corpLow: .11,
	corpHigh: .22
};
function _u(e) {
	let t;
	return t = e <= 5e6 ? e * .7 : e <= 15e6 ? 35e5 + (e - 5e6) * .4 : e <= 45e6 ? 75e5 + (e - 15e6) * .15 : e <= 1e8 ? 12e6 + (e - 45e6) * .05 : 1475e4 + (e - 1e8) * .02, Math.min(t, gu.earnedCap);
}
function vu(e) {
	return e <= 14e6 ? e * .06 : e <= 5e7 ? e * .15 - 126e4 : e <= 88e6 ? e * .24 - 576e4 : e <= 15e7 ? e * .35 - 1544e4 : e <= 3e8 ? e * .38 - 1994e4 : e <= 5e8 ? e * .4 - 2594e4 : e <= 1e9 ? e * .42 - 3594e4 : e * .45 - 6594e4;
}
function yu(e) {
	return e <= 33e6 ? 74e4 : e <= 7e7 ? Math.max(74e4 - (e - 33e6) * .008, 66e4) : e <= 12e7 ? Math.max(66e4 - (e - 7e7) * .5, 5e5) : Math.max(5e5 - (e - 12e7) * .5, 2e5);
}
function bu(e) {
	let t = e * 12, n = Math.round(Math.min(e, gu.natPensionCap) * gu.natPension) * 12, r = Math.round(e * gu.health) * 12, i = Math.round(Math.round(e * gu.health) * gu.ltc) * 12, a = n + r + i, o = _u(t), s = o + gu.basicDeduct + a, c = Math.max(t - s, 0), l = Math.round(Math.max(vu(c), 0)), u = l <= 13e5 ? l * .55 : 715e3 + (l - 13e5) * .3;
	u = Math.min(u, yu(t));
	let d = Math.max(l - u - gu.stdCredit, 0), f = Math.round(d * gu.local), p = d + f + a, m = Math.round(t * gu.corpLow), h = Math.round(t * gu.corpHigh), g = p - m, _ = p - h;
	return {
		annual: t,
		pension: n,
		health: r,
		ltc: i,
		insTotal: a,
		earnedDed: o,
		totalDed: s,
		base: c,
		grossTax: l,
		credit: u,
		finalTax: d,
		localTax: f,
		personalTotal: p,
		corpSaveLow: m,
		corpSaveHigh: h,
		netOutLow: g,
		netOutHigh: _,
		afterTax: t - p,
		effRate: p / t
	};
}
function xu(e) {
	let { num: t } = z(e), n = bu(t("s_monthly")), r = [];
	for (let e = 1e6; e <= 2e7; e += 1e6) r.push({
		m: e,
		r: bu(e)
	});
	let i = r[0], a = r[0];
	return r.forEach((e) => {
		e.r.netOutLow < i.r.netOutLow && (i = e), e.r.netOutHigh < a.r.netOutHigh && (a = e);
	}), {
		blocks: [{
			id: "s_personal",
			title: "개인 부담 계산",
			tone: "light",
			lines: [
				B("연간 총급여", L(n.annual)),
				B("국민연금(연)", L(n.pension)),
				B("건강보험(연)", L(n.health)),
				B("장기요양(연)", L(n.ltc)),
				B("4대보험 합계", L(n.insTotal)),
				B("근로소득공제", L(n.earnedDed)),
				B("과세표준", L(n.base)),
				B("산출세액", L(n.grossTax)),
				B("근로소득세액공제", L(n.credit)),
				B("결정세액(소득세)", L(n.finalTax)),
				B("지방소득세", L(n.localTax)),
				B("개인 부담 총액", L(n.personalTotal), "highlight")
			]
		}, {
			id: "s_corp",
			title: "법인세 절감 & 순유출 비교",
			tone: "dark",
			lines: [
				fu("과표 2억 이하 법인 (11%)"),
				B("법인세 절감액", L(n.corpSaveLow)),
				B("실질 순유출액", L(n.netOutLow), "big"),
				fu("과표 2억 초과 법인 (22%)"),
				B("법인세 절감액", L(n.corpSaveHigh)),
				B("실질 순유출액", L(n.netOutHigh), "big"),
				fu("법인세율 무관"),
				B("세후 실수령액", L(n.afterTax)),
				B("개인 실효부담률", R(n.effRate))
			]
		}],
		tables: [{
			id: "s_table",
			title: "월 급여별 순유출 시뮬레이션 (100만원~2,000만원)",
			head: [
				"월급여",
				"연간총급여",
				"4대보험계",
				"결정세액",
				"개인부담총액",
				"순유출액(11%)",
				"순유출액(22%)",
				"세후실수령액",
				"실효부담률"
			],
			rows: r.map((e) => ({
				best: e.m === i.m || e.m === a.m,
				cells: [
					L(e.m),
					L(e.r.annual),
					L(e.r.insTotal),
					L(e.r.finalTax),
					L(e.r.personalTotal),
					L(e.r.netOutLow),
					L(e.r.netOutHigh),
					L(e.r.afterTax),
					R(e.r.effRate)
				]
			})),
			note: "노란색으로 표시된 행이 각 법인세율 구간에서 실질 순유출액이 가장 낮은(최적) 월 급여입니다. 대표이사는 고용·산재보험 적용 제외를 가정합니다."
		}]
	};
}
function Su(e) {
	let t = e.shares, n = e.ratePct / 100, r = e.asset, i = e.debt, a = e.reBook, o = e.reFair, s = r - i + (o - a) - e.severance + e.goodwill, c = t > 0 ? s / t : 0, l = r + o - a > 0 ? o / (r + o - a) : 0, u = e.income, d = e.months, f = e.caps, p = [
		0,
		0,
		0
	];
	for (let e = 0; e < 3; e++) {
		let t = f[e] * n * d[e] / 12;
		for (let r = e + 1; r < 3; r++) t += f[r] * n;
		p[e] = t;
	}
	let m = [
		u[0] + p[0],
		u[1] + p[1],
		u[2] + p[2]
	], h = m.map((e) => t > 0 ? e / t : 0), g = [
		1,
		2,
		3
	], _ = (h[0] * g[0] + h[1] * g[1] + h[2] * g[2]) / 6, v = n > 0 ? _ / n : 0, y = l >= .8, b = y ? "특수법인" : !y && l >= .5 && l < .8 ? "부동산과다보유법인" : "일반법인", x = e.corpType, S = x === "특수법인" ? 1 : x === "부동산과다보유법인" ? .6 : .4, C = 1 - S, w = c * S + v * C, T = c * .8, E = Math.max(w, T), D = E * t;
	return {
		netAssetValue: s,
		perShareNetAsset: c,
		reRatio: l,
		autoType: b,
		netIncome: m,
		perShareIncome: h,
		weightedAvg: _,
		perShareIncomeValue: v,
		corpType: x,
		wNetAsset: S,
		wIncome: C,
		weightedValue: w,
		minFloor: T,
		finalPerShare: E,
		totalValue: D,
		priceRatio: s === 0 ? 0 : D / s
	};
}
function Cu(e) {
	let { num: t, str: n } = z(e), r = Su({
		shares: t("v_shares"),
		ratePct: t("v_rate"),
		asset: t("v_asset"),
		debt: t("v_debt"),
		reBook: t("v_re_book"),
		reFair: t("v_re_fair"),
		severance: t("v_severance"),
		goodwill: t("v_goodwill"),
		corpType: n("v_type"),
		income: [
			t("v_inc0"),
			t("v_inc1"),
			t("v_inc2")
		],
		months: [
			t("v_month0"),
			t("v_month1"),
			t("v_month2")
		],
		caps: [
			t("v_cap0"),
			t("v_cap1"),
			t("v_cap2")
		]
	});
	return {
		hint: `참고 자동판정 결과: ${r.autoType} (부동산비율 ${R(r.reRatio)} 기준, 실제 반영값은 아래 직접 선택입니다)`,
		blocks: [{
			id: "v_out",
			title: "평가 결과",
			tone: "dark",
			lines: [
				B("순자산가액", L(r.netAssetValue)),
				B("1주당 순자산가치", L(r.perShareNetAsset)),
				B("1주당 순손익가치", L(r.perShareIncomeValue)),
				B("법인구분 (반영값)", r.corpType),
				B("가중치 (순자산/순손익)", `${R(r.wNetAsset, 0)} / ${R(r.wIncome, 0)}`),
				B("A. 가중평균액", L(r.weightedValue)),
				B("B. 최저시가기준 (순자산×80%)", L(r.minFloor)),
				B("1주당 평가액 (Max A,B)", L(r.finalPerShare), "big"),
				B("기업가치 평가액", L(r.totalValue), "highlight"),
				B("순자산대비 주가비율", R(r.priceRatio))
			]
		}]
	};
}
function wu(e) {
	return e <= 1e8 ? e * .1 : e <= 5e8 ? e * .2 - 1e7 : e <= 1e9 ? e * .3 - 6e7 : e <= 3e9 ? e * .4 - 16e7 : e * .5 - 46e7;
}
function Tu(e) {
	let { num: t, str: n } = z(e), r = t("h_re"), i = t("h_fin"), a = t("h_etc"), o = t("h_gift"), s = t("h_exempt"), c = t("h_due"), l = t("h_funeral"), u = t("h_debt"), d = Math.min(Math.max(l, 5e6), 15e6), f = r + i + a + o - s - (c + d + u), p = n("h_spouse") === "예", m = t("h_children"), h = t("h_minor"), g = t("h_minor_yr"), _ = t("h_old"), v = t("h_disabled"), y = t("h_disabled_yr"), b = m * 5e7, x = h * 1e7 * g, S = _ * 5e7, C = v * 1e7 * y, w = 2e8 + b + x + S + C, T = Math.max(5e8, w), E = t("h_spouse_actual"), D = t("h_spouse_legal"), O = p ? Math.min(Math.max(Math.min(E, D), 5e8), 3e9) : 0, k = i, A = k <= 2e7 ? k : Math.min(Math.max(k * .2, 2e7), 2e8), j = n("h_house_ok") === "예", ee = t("h_house_val"), te = j ? Math.min(ee, 6e8) : 0, ne = T + O + A + te, re = Math.max(f - ne, 0), M = wu(re), ie = n("h_skip"), ae = M * (ie === "할증30%" ? .3 : ie === "할증40%(미성년20억초과)" ? .4 : 0), oe = t("h_gift_credit"), se = M + ae - oe, ce = se * .03;
	return {
		re: r,
		fin: i,
		etc: a,
		taxBase0: f,
		lumpDed: T,
		spouseDed: O,
		finDed: A,
		houseDed: te,
		totalDed: ne,
		taxBase: re,
		grossTax: M,
		skipTax: ae,
		reportCredit: ce,
		finalTax: Math.max(se - ce, 0)
	};
}
function Eu(e) {
	let t = Tu(e);
	return { blocks: [{
		id: "h_out",
		title: "상속세 계산 결과",
		tone: "dark",
		lines: [
			B("상속세 과세가액", L(t.taxBase0)),
			B("일괄공제(기초+인적 vs 5억)", L(t.lumpDed)),
			B("배우자상속공제", L(t.spouseDed)),
			B("금융재산상속공제", L(t.finDed)),
			B("동거주택상속공제", L(t.houseDed)),
			B("상속공제 합계", L(t.totalDed)),
			B("상속세 과세표준", L(t.taxBase)),
			B("산출세액", L(t.grossTax)),
			B("세대생략 할증세액", L(t.skipTax)),
			B("신고세액공제(3%)", L(t.reportCredit)),
			B("납부할 상속세", L(t.finalTax), "big")
		]
	}] };
}
function Du(e) {
	let t = Tu(e), { rows: n } = z(e), r = t.re + t.fin + t.etc, i = t.finalTax, a = 0, o = n("h2_rows").map((e) => {
		let t = lu(e.ratio) / 100 || 0;
		return a += t, {
			name: e.name ?? "",
			rel: e.rel ?? "",
			ratio: t
		};
	}), s = [
		B("총 상속재산가액", L(r)),
		B("납부할 상속세", L(i)),
		B("지분율 합계", R(a)),
		fu("상속인별 배분")
	], c = 0, l = 0;
	return o.forEach((e) => {
		let t = e.ratio * r, n = e.ratio * i;
		c += t, l += n, s.push(B(`${e.name} (${e.rel})`, `${L(t)} / 세액 ${L(n)}`));
	}), s.push(B("합계", `${L(c)} / ${L(l)}`, "highlight")), { blocks: [{
		id: "h2_out",
		title: "상속인별 실제 재산가액 및 부담세액",
		tone: "dark",
		lines: s
	}] };
}
function Ou(e) {
	let { num: t, str: n } = z(e), r = t("j_fair"), i = t("j_cost"), a = t("j_qty"), o = t("j_price"), s = n("j_rel"), c = n("j_major"), l = r * a, u = i * a, d = s === "상증세법상 특수관계인" ? Math.min(l * .3, 3e8) : 3e8, f = l - d, p = l + d, m = "정상거래";
	o < f ? m = "저가거래" : o > p && (m = "고가거래");
	let h = o - u, g = 0;
	h > 0 && (g = c === "대주주" ? h <= 3e8 ? h * .2 : 3e8 * .2 + (h - 3e8) * .25 : h * .1);
	let _ = (m === "정상거래" ? o : l) * .0035, v = m === "저가거래" ? l - o - d : 0, y = m === "고가거래" ? o - l - d : 0, b = Math.min(l * .05, 3e8), x = Math.abs(l - o) >= b ? "해당 (시가로 재계산 과세)" : "해당없음";
	return { blocks: [{
		id: "j_out",
		title: "계산 결과",
		tone: "dark",
		lines: [
			B("양도주식 가액(시가총액)", L(l)),
			B("취득가액", L(u)),
			B("이익증여 판정 기준금액", L(d)),
			B("정상거래가 범위", `${L(f)} ~ ${L(p)}`),
			B("거래가 판정", m, "highlight"),
			B("양도차익(과세표준)", L(h)),
			B("양도세", L(g)),
			B("증권거래세", L(_)),
			B("저가거래 이익증여(양수자)", L(v)),
			B("고가거래 이익증여(양도자)", L(y)),
			B("소득세법 부당행위계산 판정", x)
		]
	}] };
}
function ku(e) {
	return e === "배우자" ? 6e8 : e === "직계존속(성년)" ? 5e7 : e === "직계존속(미성년)" ? 2e7 : e === "직계비속" ? 5e7 : e === "기타친족" ? 1e7 : 0;
}
function Au(e) {
	let { num: t, str: n } = z(e), r = (e) => {
		let r = t("k_fair" + e), i = t("k_qty" + e), a = t("k_prior" + e), o = n("k_rel" + e), s = r * i + a, c = ku(o), l = Math.max(s - c, 0), u = wu(l), d = wu(Math.max(a - c, 0));
		return {
			total: s,
			ded: c,
			base: l,
			grossTax: u,
			priorTax: d,
			finalTax: u - d
		};
	}, i = r("1"), a = r("2"), o = (e, t) => [
		fu(e),
		B("증여재산가액", L(t.total)),
		B("증여공제", L(t.ded)),
		B("과세표준", L(t.base)),
		B("산출증여세", L(t.grossTax)),
		B("기납부증여세공제", L(t.priorTax)),
		B("납부할 증여세", L(t.finalTax), "big")
	];
	return { blocks: [{
		id: "k_out",
		title: "증여세 계산 결과",
		tone: "dark",
		lines: [...o("예시1", i), ...o("예시2", a)]
	}] };
}
function ju(e) {
	return e <= 12e6 ? e * .06 : e <= 46e6 ? e * .15 - 108e4 : e <= 88e6 ? e * .24 - 522e4 : e <= 15e7 ? e * .35 - 149e5 : e <= 3e8 ? e * .38 - 194e5 : e <= 5e8 ? e * .4 - 254e5 : e <= 1e9 ? e * .42 - 354e5 : e * .45 - 654e5;
}
function Mu(e) {
	let { num: t } = z(e), n = t("q_pay"), r = t("q_basic"), i = t("q_credit"), a = t("q_health"), o = _u(n), s = n - o - r, c = Math.max(ju(s), 0), l = c - i, u = l + l * .1, d = u + a, f = d / n, p = t("q_corptax_base"), m = Math.min(p, 2e8) * .1 + Math.max(p - 2e8, 0) * .2, h = m * (t("q_sme") / 100), g = t("q_mintax"), _ = m - h - g - t("q_rnd") + (Math.min(p, 2e8) * .01 + Math.max(p - 2e8, 0) * .02), v = _ / p;
	return { blocks: [{
		id: "q_out",
		title: "개인 부담 vs 법인 부담",
		tone: "dark",
		lines: [
			fu("대표 개인 부담"),
			B("근로소득공제", L(o)),
			B("과세표준", L(s)),
			B("산출세액", L(c)),
			B("납부소득세(지방세포함)", L(u)),
			B("담세액 계(소득세+건보료)", L(d), "highlight"),
			B("부담률", R(f)),
			fu("법인 부담"),
			B("법인세 산출세액", L(m)),
			B("중소기업특별세액감면액", L(h)),
			B("납부법인세", L(_), "highlight"),
			B("부담률(납부법인세/과표)", R(v))
		]
	}] };
}
function Nu(e) {
	let { num: t, str: n } = z(e), r = new Date(n("r_start")), i = new Date(n("r_end")), a = t("r_mult_pre"), o = t("r_mult_post"), s = t("r_avg1"), c = t("r_avg2"), l = t("r_avg3"), u = new Date(2019, 11, 31), d = (2019 - r.getFullYear()) * 12 + (12 - (r.getMonth() + 1)) + 1;
	r > u && (d = 0);
	let f = r > u ? r : new Date(2020, 0, 1), p = (i.getFullYear() - f.getFullYear()) * 12 + (i.getMonth() - f.getMonth()) + 1;
	(i < new Date(2020, 0, 1) || i < f) && (p = 0), Number.isFinite(d) || (d = 0), Number.isFinite(p) || (p = 0);
	let m = d + p, h = Math.min(a, 3), g = Math.min(o, 2), _ = s * .1 * (d / 12) * h, v = c * .1 * (p / 12) * g, y = _ + v, b = l * .1 * (m / 12);
	return { blocks: [{
		id: "r_out",
		title: "퇴직소득 한도 계산",
		tone: "dark",
		lines: [
			B("근속월수 (~2019.12.31)", m + "개월 중 " + d + "개월"),
			B("근속월수 (2020.1.1~)", p + "개월"),
			B("2019년까지분 퇴직소득금액", L(_)),
			B("2020년이후분 퇴직소득금액", L(v)),
			B("정관 규정 있을 시 퇴직소득한도", L(y), "big"),
			B("정관 규정 없을 시 퇴직소득한도", L(b), "highlight")
		]
	}] };
}
function Pu(e) {
	let { num: t, str: n } = z(e), r = new Date(n("t_start")), i = new Date(n("t_end")), a = t("t_amount"), o = Math.ceil(((i.getFullYear() - r.getFullYear()) * 12 + (i.getMonth() - r.getMonth())) / 12), s;
	s = o <= 5 ? o * 1e6 : o <= 10 ? (o - 5) * 2e6 + 5e6 : o <= 20 ? (o - 10) * 25e5 + 15e6 : (o - 20) * 3e6 + 4e7;
	let c = a - s, l = o > 0 ? c * 12 / o : 0, u;
	u = l < 8e6 ? l : l < 7e7 ? (l - 8e6) * .6 + 8e6 : l < 1e8 ? (l - 7e7) * .55 + 452e5 : l < 3e8 ? (l - 1e8) * .45 + 617e5 : (l - 3e8) * .35 + 1517e5;
	let d = l - u, f = Math.max(ju(d), 0), p = Math.floor(f * o / 12 / 10) * 10, m = Math.floor(p * .1 / 10) * 10, h = p + m, g = a > 0 ? h / a : 0;
	return { blocks: [{
		id: "t_out",
		title: "퇴직소득세 계산 결과",
		tone: "dark",
		lines: [
			B("근속연수", Number.isFinite(o) ? o + "년" : "-"),
			B("근속공제", L(s)),
			B("근속공제 후 산출액", L(c)),
			B("환산급여액", L(l)),
			B("환산급여 차등공제", L(u)),
			B("퇴직소득 과세표준", L(d)),
			B("환산산출세액", L(f)),
			B("퇴직소득세액", L(p)),
			B("지방소득세", L(m)),
			B("납부 세액", L(h), "big"),
			B("실세율", R(g))
		]
	}] };
}
function Fu(e) {
	return e > 0 ? e <= 2e8 ? e * .09 : e <= 2e10 ? e * .19 - 2e7 : e <= 3e11 ? e * .21 - 42e7 : e * .24 - 942e7 : 0;
}
function Iu(e) {
	return e > 0 ? e <= 2e8 ? e * .1 : e <= 2e10 ? e * .2 - 2e7 : e <= 3e11 ? e * .22 - 42e7 : e * .25 - 942e7 : 0;
}
function Lu(e, t, n, r) {
	for (let i = 0; i < 80; i++) {
		let i = (n + r) / 2;
		e(i) < t ? n = i : r = i;
	}
	return (n + r) / 2;
}
function Ru(e) {
	let { rows: t } = z(e), n = t("w_share_rows"), r = n.map((e) => e.name ?? ""), i = n.map((e) => e.cat ?? ""), a = n.map((e) => lu(e.qty) || 0), o = a.reduce((e, t) => e + t, 0), s = a.map((e) => o > 0 ? e / o : 0), c = s.filter((e, t) => !i[t].startsWith("여러 명 합침"));
	return {
		names: r,
		cats: i,
		qtys: a,
		ratios: s,
		maxRatio: Math.max(0, ...c),
		total: o
	};
}
function zu(e, t, n, r) {
	let i = [];
	return n.names.forEach((e, t) => {
		if (n.ratios[t] <= 0) return;
		let a = r * n.ratios[t], o = a >= 1e8;
		i.push({
			best: o,
			cells: [
				e,
				n.cats[t] || "-",
				R(n.ratios[t]),
				L(a),
				o ? "O 과세" : "X 비과세"
			]
		});
	}), {
		id: e,
		title: t,
		head: [
			"주주",
			"구분",
			"지분율",
			"증여의제이익",
			"판정"
		],
		rows: i
	};
}
function Bu(e) {
	let t = [];
	return e.names.forEach((n, r) => {
		e.qtys[r] <= 0 || t.push(B(`${n} (${e.cats[r] || "-"})`, R(e.ratios[r])));
	}), t.push(B("지배주주(최대주주) 지분율", R(e.maxRatio), "highlight")), t;
}
function Vu(e) {
	let { num: t } = z(e), n = Ru(e), r = t("w1_principal"), i = t("w1_rate") / 100, a = r * i, o = a * n.maxRatio;
	return {
		blocks: [{
			id: "w_share",
			title: "주주별 지분율",
			tone: "light",
			lines: Bu(n)
		}, {
			id: "w1_out",
			title: "판정 결과",
			tone: "dark",
			lines: [
				B("특정법인의 이익(대여원금×적정이자율)", L(a)),
				B("산출액(이익×지배주주지분율)", L(o)),
				B("1억원 이상 여부", o >= 1e8 ? "O (과세대상)" : "X (비과세)", "highlight"),
				B("과세되지 않는 대여원금 한도", L(i * n.maxRatio > 0 ? 1e8 / (i * n.maxRatio) : 0))
			]
		}],
		tables: [zu("w1_table", "주주별 증여의제 판정", n, a)]
	};
}
function Hu(e) {
	let { num: t } = z(e), n = Ru(e), r = t("w2_income"), i = t("w2_amount"), a = r + i, o = Iu(r), s = Iu(a), c = s - o, l = a > 0 ? s * Math.min(i / a, 1) : 0, u = i - l, d = n.maxRatio > 0 ? Lu((e) => {
		let t = r + e, i = Iu(t);
		return (e - (t > 0 ? i * Math.min(e / t, 1) : 0)) * n.maxRatio;
	}, 1e8, 0, 0x9184e72a000) : NaN;
	return {
		blocks: [{
			id: "w_share",
			title: "주주별 지분율",
			tone: "light",
			lines: Bu(n)
		}, {
			id: "w2_out",
			title: "판정 결과",
			tone: "dark",
			lines: [
				B("채무면제 반영 후 소득금액", L(a)),
				B("채무면제 전 법인세 산출세액", L(o)),
				B("채무면제 후 법인세 산출세액", L(s)),
				B("법인세 증가액 (참고)", L(c)),
				B("법인세상당액", L(l)),
				B("정산증여액", L(u), "highlight"),
				B("과세되지 않는 채무면제액 한도(지배주주 기준)", L(d))
			]
		}],
		tables: [zu("w2_table", "주주별 증여의제 판정", n, u)]
	};
}
function Uu(e) {
	let { num: t } = z(e), n = Ru(e), r = t("w3_income"), i = t("w3_amount"), a = r + i, o = Iu(r), s = Iu(a), c = s - o, l = a > 0 ? s * Math.min(i / a, 1) : 0, u = i - l, d = n.maxRatio > 0 ? Lu((e) => {
		let t = r + e, i = Iu(t);
		return (e - (t > 0 ? i * Math.min(e / t, 1) : 0)) * n.maxRatio;
	}, 1e8, 0, 0x9184e72a000) : NaN;
	return {
		blocks: [{
			id: "w_share",
			title: "주주별 지분율",
			tone: "light",
			lines: Bu(n)
		}, {
			id: "w3_out",
			title: "판정 결과",
			tone: "dark",
			lines: [
				B("증여 반영 후 소득금액", L(a)),
				B("증여 전 법인세 산출세액", L(o)),
				B("증여 후 법인세 산출세액", L(s)),
				B("법인세 증가액 (참고)", L(c)),
				B("법인세상당액", L(l)),
				B("정산증여액", L(u), "highlight"),
				B("과세되지 않는 증여가액 한도(지배주주 기준)", L(d))
			]
		}],
		tables: [zu("w3_table", "주주별 증여의제 판정", n, u)]
	};
}
function Wu(e) {
	let { num: t } = z(e), n = Ru(e), r = t("w4_income"), i = t("w4_div"), a = t("w4_ratio") / 100, o = a < .2 ? .3 : a < .5 ? .8 : 1, s = i * o, c = r + (i - s), l = Iu(c), u = i * (1 - a), d = u - l, f = n.maxRatio > 0 ? Lu((e) => {
		let t = e * (1 - o), i = Iu(r + t);
		return (e * (1 - a) - i) * n.maxRatio;
	}, 1e8, 0, 0x9184e72a000) : NaN;
	return {
		blocks: [{
			id: "w_share",
			title: "주주별 지분율",
			tone: "light",
			lines: Bu(n)
		}, {
			id: "w4_out",
			title: "판정 결과",
			tone: "dark",
			lines: [
				B("익금불산입률", R(o, 0)),
				B("익금불산입금액", L(s)),
				B("배당 반영 후 소득금액", L(c)),
				B("배당 반영 후 법인세 산출세액", L(l)),
				B("초과배당금액", L(u)),
				B("정산초과배당액", L(d), "highlight"),
				B("과세되지 않는 배당금액 한도(지배주주 기준)", L(f))
			]
		}],
		tables: [zu("w4_table", "주주별 증여의제 판정", n, d)]
	};
}
function Gu(e) {
	return Math.min(3e8, e * .3);
}
function Ku(e, t) {
	let { rows: n } = z(e);
	return n(t).map((e) => ({
		name: e.name ?? "",
		cat: e.cat ?? "개인",
		qty: lu(e.qty) || 0,
		extra: lu(e.extra) || 0
	}));
}
function qu(e) {
	let { num: t } = z(e), n = t("x1_fair"), r = t("x1_issue"), i = Ku(e, "x1_rows"), a = i.reduce((e, t) => e + t.qty, 0), o = i.reduce((e, t) => e + t.extra, 0), s = a > 0 || o > 0 ? (a * n + o * r) / (a + o) : 0, c = Gu(a * n), l = [];
	return i.forEach((e) => {
		if (e.extra <= 0) return;
		let t = (s - r) * e.extra, n = e.cat === "법인" ? Fu(Math.max(t, 0)) : 0, i = t - n, a = i >= c;
		l.push({
			best: a,
			cells: [
				e.name,
				e.cat,
				e.extra.toLocaleString(),
				L(t),
				L(n),
				L(i),
				a ? "O 과세" : "X 비과세"
			]
		});
	}), {
		blocks: [{
			id: "x1_summary",
			title: "증자 후 정상가 및 주주별 이익증여",
			tone: "dark",
			lines: [
				B("기존주식수 합계", a.toLocaleString() + "주"),
				B("증자(실제인수) 주식수 합계", o.toLocaleString() + "주"),
				B("증자 후 1주당 정상가", L(s), "big"),
				B("1주당 이익(정상가-인수가)", L(s - r))
			]
		}],
		tables: [{
			id: "x1_judge",
			title: "주주별 증여의제 판정",
			head: [
				"주주",
				"구분",
				"인수주식수",
				"이익증여금액",
				"법인세상당액",
				"정산이익",
				"판정"
			],
			rows: l
		}]
	};
}
function Ju(e) {
	let { num: t } = z(e), n = t("x2_fair"), r = t("x2_redeem"), i = Ku(e, "x2_rows"), a = i.reduce((e, t) => e + t.qty, 0), o = i.reduce((e, t) => e + t.extra, 0), s = a - o, c = s > 0 ? (a * n - o * r) / s : 0, l = Gu(a * n), u = [];
	return i.forEach((e) => {
		let t = e.qty - e.extra, r = a > 0 ? e.qty / a : 0, i = s > 0 ? t / s : 0;
		if (i <= r || t <= 0) return;
		let o = (c - n) * t, d = e.cat === "법인" ? Fu(Math.max(o, 0)) : 0, f = o - d, p = f >= l;
		u.push({
			best: p,
			cells: [
				e.name,
				e.cat,
				t.toLocaleString(),
				`${R(r)} → ${R(i)}`,
				L(o),
				L(d),
				L(f),
				p ? "O 과세" : "X 비과세"
			]
		});
	}), {
		blocks: [{
			id: "x2_summary",
			title: "감자 후 정상가 및 주주별 이익증여",
			tone: "dark",
			lines: [
				B("기존주식수 합계", a.toLocaleString() + "주"),
				B("감자(실제상환) 주식수 합계", o.toLocaleString() + "주"),
				B("감자 후 잔여주식수", s.toLocaleString() + "주"),
				B("감자 후 1주당 정상가", L(c), "big"),
				B("1주당 가치증가(정상가-감자전가)", L(c - n))
			]
		}],
		tables: [{
			id: "x2_judge",
			title: "주주별 증여의제 판정",
			head: [
				"주주",
				"구분",
				"사후보유주식수",
				"지분율 변동",
				"이익증여금액",
				"법인세상당액",
				"정산이익",
				"판정"
			],
			rows: u
		}]
	};
}
function Yu(e, t) {
	let n = t[0];
	for (let r of t) if (r[0] <= e) n = r;
	else break;
	return n;
}
var Xu = [
	[
		0,
		0,
		.06
	],
	[
		14e6,
		126e4,
		.15
	],
	[
		5e7,
		576e4,
		.24
	],
	[
		88e6,
		1544e4,
		.35
	],
	[
		15e7,
		1994e4,
		.38
	],
	[
		3e8,
		2594e4,
		.4
	],
	[
		5e8,
		3594e4,
		.42
	],
	[
		1e9,
		6594e4,
		.45
	]
];
function Zu(e) {
	let t = Yu(e, Xu);
	return e * t[2] - t[1];
}
var Qu = [
	[
		0,
		0,
		.7
	],
	[
		5e6,
		35e5,
		.4
	],
	[
		15e6,
		75e5,
		.15
	],
	[
		45e6,
		12e6,
		.05
	],
	[
		1e8,
		1475e4,
		.02
	]
];
function $u(e) {
	if (e <= 5e6) return e * .7;
	let t = Yu(e, Qu);
	return t[1] + t[2] * (e - t[0]);
}
var ed = [
	[
		0,
		0,
		1
	],
	[
		35e5,
		35e5,
		.4
	],
	[
		7e6,
		49e5,
		.2
	],
	[
		14e6,
		63e5,
		.1
	]
];
function td(e) {
	if (e <= 35e5) return e;
	let t = Yu(e, ed);
	return Math.min(9e6, t[1] + t[2] * (e - t[0]));
}
var nd = [
	[
		0,
		0,
		1e6
	],
	[
		5,
		5e6,
		2e6
	],
	[
		10,
		15e6,
		25e5
	],
	[
		20,
		4e7,
		3e6
	]
];
function rd(e) {
	if (e <= 5) return 1e6 * e;
	let t = Yu(e, nd);
	return t[1] + t[2] * (e - t[0]);
}
var id = [
	[
		0,
		0,
		1
	],
	[
		8e6,
		8e6,
		.6
	],
	[
		7e7,
		452e5,
		.55
	],
	[
		1e8,
		617e5,
		.45
	],
	[
		3e8,
		1517e5,
		.35
	]
];
function ad(e) {
	if (e <= 8e6) return e;
	let t = Yu(e, id);
	return t[1] + t[2] * (e - t[0]);
}
function od(e, t) {
	let n = new Date(e), r = new Date(t);
	if (isNaN(n.getTime()) || isNaN(r.getTime()) || r < n) return 0;
	let i = r.getFullYear() - n.getFullYear(), a = new Date(n.getFullYear() + i, n.getMonth(), n.getDate()), o = i;
	return a > r && o--, new Date(n.getFullYear() + o, n.getMonth(), n.getDate()).getTime() !== r.getTime() && o++, Math.max(o, 1);
}
function sd(e, t) {
	let { num: n, str: r } = z(e), i = n(`${t}_qty`), a = n(`${t}_transferPrice`), o = n(`${t}_acquirePrice`), s = n(`${t}_totalShares`), c = n(`${t}_heldShares`), l = r(`${t}_isSme`) === "중소기업", u = r(`${t}_under1yr`) === "1년미만", d = r(`${t}_isMajor`) === "대주주", f = r(`${t}_basicDed`) === "여", p = s > 0 ? c / s : 0, m = c * a, h = p >= .04 || m >= 1e9 ? "대주주" : "소액주주", g = i * a, _ = i * o, v = g * .0035, y = g - _ - v, b = Math.max(y, 0), x = f ? Math.min(b, 25e5) : 0, S = Math.max(b - x, 0), C = d ? u && !l ? .3 : S <= 3e8 ? .2 : .25 : l ? .1 : .2, w = d && !(u && !l) && S > 3e8 ? S * .25 - 15e6 : S * C, T = w * .1, E = w + T, D = E + v, O = n(`${t}_retireAmt`), k = od(r(`${t}_startDate`), r(`${t}_endDate`)), A = rd(k), j = Math.max(O - A, 0), ee = k > 0 ? j / k * 12 : 0, te = ad(ee), ne = Math.max(ee - te, 0), re = Zu(ne), M = k > 0 ? re / 12 * k : 0, ie = M * .1, ae = M + ie, oe = n(`${t}_interest`), se = n(`${t}_dividend`), ce = n(`${t}_business`), le = n(`${t}_salary`), ue = n(`${t}_pension`), de = n(`${t}_other`), fe = n(`${t}_personalDed`), pe = n(`${t}_otherDed`), me = n(`${t}_specialCredit`), he = n(`${t}_otherCredit`), ge = oe, _e = oe + se, ve = Math.max(0, Math.min(_e - 2e7, se)) * .11, ye = se + ve, be = ce, xe = $u(le), Se = Math.max(le - xe, 0), Ce = td(ue), we = Math.max(ue - Ce, 0), Te = de, Ee = ge + ye + be + Se + we + Te, De = fe + pe, Oe = Math.max(Ee - De, 0), ke = Zu(Oe), Ae = Math.min(_e, 2e7) * .14 + Zu(Math.max(Oe - ve - Math.min(_e, 2e7), 0)), je = Math.max(ke, Ae), Me = je === ke ? Math.min(ve, Math.max(ke - Ae, 0)) : 0, Ne = le <= 33e6 ? 74e4 : le <= 7e7 ? Math.max(74e4 - (le - 33e6) * .008, 66e4) : Math.max(66e4 - (le - 7e7) * .5, 5e5), Pe = Ee === 0 ? 0 : je * Se / Ee, Fe = Math.min(Ne, Pe <= 13e5 ? Pe * .55 : 715e3 + (Pe - 13e5) * .3), Ie = Me + Fe + me + he, Le = Math.max(je - Ie, 0), Re = Le * .1, ze = Le + Re, Be = Ee === 0 ? 0 : ze / Ee, Ve = D + ae + ze, He = b + O + Ee, N = He - Ve;
	return {
		gainAmt: b,
		total1: D,
		retireAmt: O,
		total2: ae,
		interestAmt: ge,
		dividendAmt: ye,
		businessAmt: be,
		earnedAmt: Se,
		pensionAmt: we,
		otherAmt: Te,
		total3: ze,
		taxSum: Ve,
		incomeSum: He,
		afterTaxAmt: N,
		blocks: [
			{
				id: `${t}_out1`,
				title: "양도소득세 계산 결과",
				tone: "dark",
				lines: [
					B("지분율(보유/발행주식총수)", R(p)),
					B("보유주식 시가총액", L(m)),
					B("자동판정 참고값", h),
					B("① 양도가액", L(g)),
					B("② 취득가액", L(_)),
					B("③ 증권거래세", L(v)),
					B("④ 양도차익", L(y)),
					B("⑤ 양도소득금액", L(b)),
					B("⑥ 양도소득기본공제", L(x)),
					B("⑦ 과세표준", L(S)),
					B("⑧ 적용세율", R(C)),
					B("⑨ 산출세액", L(w)),
					B("⑩ 지방소득세", L(T)),
					B("⑪ 양도소득세 등 합계", L(E)),
					B("⑫ 양도소득세 총부담액", L(D), "big")
				]
			},
			{
				id: `${t}_out2`,
				title: "퇴직소득세 계산 결과",
				tone: "dark",
				lines: [
					B("① 근속연수(1년미만 절상)", Number.isFinite(k) ? k + "년" : "-"),
					B("② 근속연수공제", L(A)),
					B("③ 공제후금액", L(j)),
					B("④ 환산급여", L(ee)),
					B("⑤ 환산급여공제", L(te)),
					B("⑥ 퇴직소득 과세표준", L(ne)),
					B("⑦ 환산산출세액", L(re)),
					B("⑧ 퇴직소득 산출세액(연분연승)", L(M)),
					B("⑨ 지방소득세", L(ie)),
					B("⑩ 퇴직소득세 총부담액", L(ae), "big")
				]
			},
			{
				id: `${t}_out3`,
				title: "종합소득세 계산 결과",
				tone: "dark",
				lines: [
					B("금융소득 합계(이자+배당)", L(_e)),
					B("배당가산액(Gross-up)", L(ve)),
					B("종합소득금액 합계", L(Ee)),
					B("종합소득공제", L(De)),
					B("종합소득과세표준", L(Oe)),
					B("일반산출세액 ⓐ", L(ke)),
					B("비교산출세액 ⓑ(금융소득 분리과세)", L(Ae)),
					B("종합소득산출세액(Max)", L(je)),
					B("배당세액공제", L(Me)),
					B("근로소득세액공제", L(Fe)),
					B("세액공제 합계", L(Ie)),
					B("종합소득 결정세액", L(Le)),
					B("종합소득지방세액", L(Re)),
					B("종합소득세 총부담세액", L(ze), "big"),
					B("부담률", R(Be))
				]
			},
			{
				id: `${t}_out4`,
				title: "④ 세금 합계",
				tone: "dark",
				lines: [
					B("양도소득세 총부담액", L(D)),
					B("퇴직소득세 총부담액", L(ae)),
					B("종합소득세 총부담세액", L(ze)),
					B("세금 합계", L(Ve), "highlight"),
					B("소득 합계", L(He)),
					B("세후 실수령액", L(N), "big")
				]
			}
		]
	};
}
function cd(e) {
	return (t) => ({ blocks: sd(t, e).blocks });
}
function ld(e) {
	let t = sd(e, "inc_a"), n = sd(e, "inc_b"), r = t.taxSum - n.taxSum, i = [
		{ cells: [
			"이자소득",
			L(t.interestAmt),
			"",
			L(n.interestAmt),
			""
		] },
		{ cells: [
			"배당소득",
			L(t.dividendAmt),
			"",
			L(n.dividendAmt),
			""
		] },
		{ cells: [
			"사업소득",
			L(t.businessAmt),
			"",
			L(n.businessAmt),
			""
		] },
		{ cells: [
			"근로소득",
			L(t.earnedAmt),
			"",
			L(n.earnedAmt),
			""
		] },
		{ cells: [
			"연금소득",
			L(t.pensionAmt),
			"",
			L(n.pensionAmt),
			""
		] },
		{ cells: [
			"기타소득",
			L(t.otherAmt),
			"",
			L(n.otherAmt),
			""
		] },
		{ cells: [
			"종합소득세 합계",
			"",
			L(t.total3),
			"",
			L(n.total3)
		] },
		{ cells: [
			"양도소득",
			L(t.gainAmt),
			L(t.total1),
			L(n.gainAmt),
			L(n.total1)
		] },
		{ cells: [
			"퇴직소득",
			L(t.retireAmt),
			L(t.total2),
			L(n.retireAmt),
			L(n.total2)
		] }
	];
	return {
		blocks: [{
			id: "inc_cmp_out",
			title: "합계 비교",
			tone: "dark",
			lines: [
				B("1안 소득 합계 / 세금 합계", `${L(t.incomeSum)} / ${L(t.taxSum)}`),
				B("2안 소득 합계 / 세금 합계", `${L(n.incomeSum)} / ${L(n.taxSum)}`),
				B("1안 세후금액", L(t.afterTaxAmt)),
				B("2안 세후금액", L(n.afterTaxAmt)),
				B("절세액 (1안 세금합계 - 2안 세금합계)", L(r), "big")
			]
		}],
		tables: [{
			id: "inc_cmp_table",
			title: "소득금액 및 세금 비교 (1안 vs 2안)",
			head: [
				"소득 구분",
				"1안 금액",
				"1안 세금",
				"2안 금액",
				"2안 세금"
			],
			rows: i
		}]
	};
}
function ud(e, t) {
	return [
		{
			title: "① 주식 양도소득세 (비상장주식 기준)",
			fields: [
				V(`${e}_qty`, "양도 주식수 (주)", t.qty),
				V(`${e}_transferPrice`, "1주당 양도가액 (원)", t.transferPrice),
				V(`${e}_acquirePrice`, "1주당 취득가액 (원)", t.acquirePrice),
				pu(`${e}_transferDate`, "양도시기", t.transferDate),
				V(`${e}_totalShares`, "발행주식총수 (주)", t.totalShares),
				V(`${e}_heldShares`, "보유 주식수 (주)", t.heldShares),
				U(`${e}_isSme`, "중소기업 여부", ["중소기업", "비중소기업"], t.isSme),
				U(`${e}_under1yr`, "1년 미만 보유 여부", ["1년이상", "1년미만"], t.under1yr),
				U(`${e}_isMajor`, "대주주 여부 (아래 참고값 확인 후 입력)", ["대주주", "소액주주"], t.isMajor),
				U(`${e}_basicDed`, "양도소득기본공제(250만원) 적용", ["여", "부"], t.basicDed)
			]
		},
		{
			title: "② 퇴직소득세",
			fields: [
				V(`${e}_retireAmt`, "퇴직금액 (원)", t.retireAmt),
				pu(`${e}_startDate`, "기산일(입사일)", t.startDate),
				pu(`${e}_endDate`, "중간정산일/퇴직일", t.endDate)
			]
		},
		{
			title: "③ 종합소득세 (이자·배당·사업·근로·연금·기타)",
			fields: [
				V(`${e}_interest`, "이자소득 총수입금액", t.interest),
				V(`${e}_dividend`, "배당소득 총수입금액", t.dividend),
				V(`${e}_business`, "사업소득금액(필요경비 차감후)", t.business),
				V(`${e}_salary`, "총급여액(근로소득)", t.salary),
				V(`${e}_pension`, "총연금액(연금소득)", t.pension),
				V(`${e}_other`, "기타소득금액(필요경비 차감후)", t.other),
				V(`${e}_personalDed`, "인적공제 합계", t.personalDed),
				V(`${e}_otherDed`, "그 외 소득공제(국민연금 등)", t.otherDed),
				V(`${e}_specialCredit`, "특별세액공제(보험료·의료비 등)", t.specialCredit),
				V(`${e}_otherCredit`, "자녀·연금·정치자금 등 세액공제", t.otherCredit)
			]
		}
	];
}
var dd = {
	qty: "10000",
	transferPrice: "10000",
	acquirePrice: "5000",
	transferDate: "2026-03-02",
	totalShares: "100000",
	heldShares: "30000",
	isSme: "중소기업",
	under1yr: "1년이상",
	isMajor: "대주주",
	basicDed: "부",
	retireAmt: "100000000",
	startDate: "2016-01-01",
	endDate: "2026-03-02",
	interest: "0",
	dividend: "100000000",
	business: "0",
	salary: "60000000",
	pension: "0",
	other: "0",
	personalDed: "1500000",
	otherDed: "0",
	specialCredit: "0",
	otherCredit: "0"
}, fd = {
	...dd,
	transferPrice: "5000",
	transferDate: "2025-05-03",
	startDate: "2010-01-01",
	endDate: "2020-03-02"
}, pd = [
	"타인",
	"배우자",
	"직계존속(성년)",
	"직계존속(미성년)",
	"직계비속",
	"기타친족"
], md = [
	{
		key: "t2",
		no: "01",
		title: "대표이사 급여 최적화 계산기",
		eyebrow: "2026 Executive Compensation",
		desc: "월 급여를 입력하면 개인 세금·4대보험, 법인세 절감, 순유출액이 자동 계산됩니다. (2026년 세율 기준)",
		subs: [{
			key: "main",
			label: "",
			groups: [{
				title: "월 급여 입력",
				fields: [V("s_monthly", "월 급여 (원)", "10000000")]
			}],
			compute: xu
		}]
	},
	{
		key: "t6",
		no: "02",
		title: "퇴직급여 계산",
		eyebrow: "Executive Retirement Benefit",
		desc: "임원 적정보수 검토, 임원 퇴직급여 산출액, 퇴직소득세를 계산합니다.",
		subs: [
			{
				key: "p1",
				label: "적정보수검토",
				groups: [{
					title: "대표이사 보수",
					fields: [
						V("q_pay", "현재보수(상여포함, 연, 원)", "120000000"),
						V("q_basic", "기본공제(연, 원)", "12000000"),
						V("q_credit", "세액공제(원)", "1000000"),
						V("q_health", "건강보험료(연, 원)", "4800000")
					]
				}, {
					title: "법인 현황",
					fields: [
						V("q_corptax_base", "법인세 과세표준(원)", "300000000"),
						H("q_sme", "중소기업특별세액감면율", "20", {
							step: "0.1",
							hint: "%"
						}),
						V("q_rnd", "R&D 등 최저한세적용배제 세액공제", "0"),
						V("q_mintax", "최저한세적용 세액공제", "0")
					]
				}],
				compute: Mu,
				note: "세율표는 일반 누진세율 기준입니다(6~45%, 8단계). 정확한 세액은 세무사 등 전문가 확인이 필요합니다."
			},
			{
				key: "p2",
				label: "임원퇴직급여산출액",
				groups: [{
					title: "근속·정관 정보",
					fields: [
						pu("r_start", "기산일(입사일)", "2011-01-01"),
						pu("r_end", "퇴직일", "2021-01-01"),
						H("r_mult_pre", "소득세법상 지급배수 (~2019.12.31, 최대3배)", "3", {
							step: "0.1",
							max: 3
						}),
						H("r_mult_post", "소득세법상 지급배수 (2020.1.1~, 최대2배)", "2", {
							step: "0.1",
							max: 2
						}),
						V("r_avg1", "2017~2019년 총급여의 연평균 환산액(원)", "5000000"),
						V("r_avg2", "퇴직일 소급 3년 총급여의 연평균 환산액(원)", "60000000"),
						V("r_avg3", "퇴직일 소급 1년 총급여액 (정관 규정 없을 시, 원)", "60000000")
					]
				}],
				compute: Nu,
				note: "소득세법상 임원 퇴직소득한도: 2019.12.31까지는 3년 연평균환산액×10%×근무월수/12×정관배수(최대3배), 2020.1.1 이후는 최대 2배를 적용합니다."
			},
			{
				key: "p3",
				label: "퇴직소득세",
				groups: [{
					title: "퇴직급여 & 근속 정보",
					fields: [
						pu("t_start", "기산일", "1998-05-25"),
						pu("t_end", "퇴사일", "2022-12-31"),
						V("t_amount", "퇴직급여액(원)", "1200000000")
					]
				}],
				compute: Pu,
				note: "소득세율은 퇴사연도 기준 종합소득세 누진세율(8단계, 6~45%)을 적용하였습니다. 실제 세무처리는 전문가 확인이 필요합니다."
			}
		]
	},
	{
		key: "t9",
		no: "03",
		title: "2026 소득세 계산기 (양도·퇴직·종합)",
		eyebrow: "2026년 세법 기준",
		desc: "비상장주식 양도소득세, 퇴직소득세, 종합소득세를 한번에 계산하고, 두 가지 방안(1안·2안)의 세부담을 비교합니다.",
		subs: [
			{
				key: "inc_a",
				label: "1안",
				groups: ud("inc_a", dd),
				compute: cd("inc_a")
			},
			{
				key: "inc_b",
				label: "2안",
				groups: ud("inc_b", fd),
				compute: cd("inc_b")
			},
			{
				key: "inc_cmp",
				label: "요약비교",
				groups: [],
				compute: ld,
				note: "본 자료는 참고용입니다. 특수관계 여부에 따라 증여세가 별도로 발생할 수 있으며, 정확한 세액계산 시 추가 검토가 필요합니다."
			}
		],
		note: "2026년 세법 반영: ① 비상장주식 증권거래세율 0.35% ② 대주주 판정 보유금액 기준 10억원 ③ 종합소득세 기본세율표는 2023년 개정 이후 2026년까지 변경 없음. 본 계산기는 참고용이며 실제 신고는 세무사와 상담하시기 바랍니다."
	},
	{
		key: "t5",
		no: "04",
		title: "주식양수도 · 증여세 비교 계산기",
		eyebrow: "Share Transfer & Gift Tax",
		desc: "비상장주식 양수도 거래의 과세판정과 증여세를 계산·비교합니다.",
		subs: [{
			key: "j1",
			label: "비상장주식 양수도 계산기",
			groups: [{
				title: "입력값",
				fields: [
					V("j_fair", "1주당 시가(원)", "100000"),
					V("j_cost", "1주당 취득가(원)", "10000"),
					V("j_qty", "양도주식 수", "10000"),
					V("j_price", "실제 양도가액(총 거래가, 원)", "300000000"),
					U("j_rel", "거래당사자간 관계", ["상증세법상 특수관계인", "특수관계없는자(타인)"], "상증세법상 특수관계인"),
					U("j_major", "대주주 여부", ["대주주", "대주주 외(소액주주)"], "대주주")
				]
			}],
			compute: Ou,
			note: "상증세법 §35 / 동법시행령 §26 (이익의 증여) · 증권거래세법 §7 · 소득세법 §101 (부당행위계산). 본 자료는 참고용이며 실제 신고 시 전문가와 상담하시기 바랍니다."
		}, {
			key: "j2",
			label: "증여세 비교 계산기",
			groups: [{
				title: "예시1",
				fields: [
					V("k_fair1", "1주당 시가(원)", "120000"),
					V("k_qty1", "증여주식 수", "1000"),
					V("k_prior1", "10년 내 기증여액(원)", "100000000"),
					U("k_rel1", "증여자와의 관계", pd, "직계존속(미성년)")
				]
			}, {
				title: "예시2",
				fields: [
					V("k_fair2", "1주당 시가(원)", "500000"),
					V("k_qty2", "증여주식 수", "1000"),
					V("k_prior2", "10년 내 기증여액(원)", "200000000"),
					U("k_rel2", "증여자와의 관계", pd, "직계존속(미성년)")
				]
			}],
			compute: Au,
			note: "기증여액: 동일인으로부터 10년 이내 증여받은 금액(1천만원 초과분 합산) · 증여세 신고: 증여일이 속하는 달의 말일로부터 3개월 이내 · 주식증여는 취득세 없음."
		}]
	},
	{
		key: "t7",
		no: "05",
		title: "특정법인 증여의제 계산기",
		eyebrow: "상증세법 §45조의5",
		desc: "특정법인이 지배주주의 특수관계인과 거래하여 이익을 얻는 경우의 증여의제이익을 계산합니다.",
		shared: [{
			title: "주주현황 (지배주주 및 특수관계인) — 전 탭에 자동 반영됩니다",
			fields: [{
				kind: "rows",
				id: "w_share_rows",
				label: "주주현황",
				columns: [
					{
						key: "name",
						label: "주주",
						type: "text",
						readonly: !0
					},
					{
						key: "cat",
						label: "구분",
						type: "text"
					},
					{
						key: "qty",
						label: "주식수",
						type: "amount"
					}
				],
				defaults: [
					{
						name: "A",
						cat: "지배주주",
						qty: "3000"
					},
					{
						name: "B",
						cat: "지배주주의 특수관계인",
						qty: "4000"
					},
					{
						name: "C",
						cat: "지배주주의 특수관계인",
						qty: "1000"
					},
					{
						name: "D",
						cat: "지배주주의 특수관계인",
						qty: "4000"
					},
					{
						name: "E",
						cat: "",
						qty: "0"
					},
					{
						name: "F",
						cat: "",
						qty: "0"
					},
					{
						name: "G",
						cat: "",
						qty: "0"
					},
					{
						name: "H",
						cat: "",
						qty: "0"
					},
					{
						name: "I",
						cat: "",
						qty: "0"
					},
					{
						name: "J",
						cat: "",
						qty: "0"
					}
				]
			}]
		}],
		subs: [
			{
				key: "w1",
				label: "① 금전무상대여",
				groups: [{
					title: "입력값",
					fields: [V("w1_principal", "대여원금(원)", "5000000000"), H("w1_rate", "적정이자율(당좌대출이자율, %)", "4.6", { step: "0.01" })]
				}],
				compute: Vu
			},
			{
				key: "w2",
				label: "② 채무면제",
				groups: [{
					title: "입력값",
					fields: [V("w2_income", "채무면제 전 특정법인 사업연도 소득금액(원)", "200000000"), V("w2_amount", "채무면제액(원)", "350000000")]
				}],
				compute: Hu
			},
			{
				key: "w3",
				label: "③ 증여",
				groups: [{
					title: "입력값",
					fields: [V("w3_income", "증여 전 특정법인 사업연도 소득금액(원)", "1500000000"), V("w3_amount", "증여가액(금전·주식·현물 등, 원)", "200000000")]
				}],
				compute: Uu
			},
			{
				key: "w4",
				label: "④ 초과배당",
				groups: [{
					title: "입력값",
					fields: [
						V("w4_income", "배당 전 특정법인 사업연도 소득금액(원)", "400000000"),
						V("w4_div", "특정법인이 수령한 배당금액(원)", "400000000"),
						H("w4_ratio", "배당지급법인(피출자법인)에 대한 지분율(%)", "50", { step: "0.1" })
					]
				}],
				compute: Wu
			}
		],
		note: "판정기준: 거래이익(정산금액)×주주 지분율이 1억원 이상이면 그 지분에 대해 증여세가 과세됩니다(금전무상대여는 법인세상당액 차감 없이 직접 판정). 본 계산기는 참고용 시뮬레이션 도구입니다."
	},
	{
		key: "t8",
		no: "06",
		title: "불균등 유상증자 · 유상감자 계산기",
		eyebrow: "상증세법 §39 · 불균등 자본거래",
		desc: "일부 주주가 신주인수(또는 감자)를 포기(실권)하고 특정 주주(또는 특정법인)가 이를 불균등하게 인수·보유하여 이익을 얻는 경우의 증여의제이익을 계산합니다. 실제 컨설팅에서 흔한 \"일부 실권 + 특정인 전부 인수/보유\" 패턴을 기준으로 한 실무 간편 계산기입니다.",
		subs: [{
			key: "x1",
			label: "유상증자",
			groups: [{
				title: "입력값",
				fields: [V("x1_fair", "증자 전 1주당 시가(원)", "220000"), V("x1_issue", "신주 1주당 인수가(원)", "5000")]
			}, {
				title: "주주별 기존주식수 및 실제 인수주식수",
				fields: [{
					kind: "rows",
					id: "x1_rows",
					label: "주주",
					addable: !0,
					newRow: {
						name: "신규주주",
						cat: "개인",
						qty: "0",
						extra: "0"
					},
					columns: [
						{
							key: "name",
							label: "주주명",
							type: "text"
						},
						{
							key: "cat",
							label: "구분",
							type: "select",
							options: ["개인", "법인"]
						},
						{
							key: "qty",
							label: "기존주식수",
							type: "amount"
						},
						{
							key: "extra",
							label: "실제 인수주식수(신주)",
							type: "amount"
						}
					],
					defaults: [
						{
							name: "김XX(부)",
							cat: "개인",
							qty: "15000",
							extra: "0"
						},
						{
							name: "김XX(모)",
							cat: "개인",
							qty: "5000",
							extra: "0"
						},
						{
							name: "ㅇㅇㅇ",
							cat: "법인",
							qty: "0",
							extra: "80000"
						}
					]
				}]
			}],
			compute: qu
		}, {
			key: "x2",
			label: "유상감자",
			groups: [{
				title: "입력값",
				fields: [V("x2_fair", "감자 전 1주당 가치(원)", "48000"), V("x2_redeem", "1주당 감자대가(원)", "5000")]
			}, {
				title: "주주별 기존주식수 및 실제 감자(상환)주식수",
				fields: [{
					kind: "rows",
					id: "x2_rows",
					label: "주주",
					addable: !0,
					newRow: {
						name: "신규주주",
						cat: "개인",
						qty: "0",
						extra: "0"
					},
					columns: [
						{
							key: "name",
							label: "주주명",
							type: "text"
						},
						{
							key: "cat",
							label: "구분",
							type: "select",
							options: ["개인", "법인"]
						},
						{
							key: "qty",
							label: "기존주식수",
							type: "amount"
						},
						{
							key: "extra",
							label: "실제 감자주식수",
							type: "amount"
						}
					],
					defaults: [
						{
							name: "김XX(부)",
							cat: "개인",
							qty: "15000",
							extra: "15000"
						},
						{
							name: "김XX(모)",
							cat: "개인",
							qty: "5000",
							extra: "5000"
						},
						{
							name: "ㅇㅇㅇ",
							cat: "법인",
							qty: "80000",
							extra: "0"
						}
					]
				}]
			}],
			compute: Ju
		}],
		note: "판정기준(상증세법 §39/§39의2, 동법시행령 §29): 이익 ≥ 기준금액(Min(3억원, 시가×30%))이면 과세. 이익을 얻은 자가 법인(특정법인 등)인 경우 법인세상당액을 차감한 정산이익을 기준으로 판정합니다(\"구분\" 열에 \"법인\"으로 표시된 행). 본 계산기는 일부 주주 전부 실권 + 특정인(법인 포함) 불균등 인수·보유라는 실무상 대표적 패턴을 기준으로 한 간편 계산기이며, 정교한 지분율별 안분 계산이 필요한 경우 세무사와 상담하시기 바랍니다."
	},
	{
		key: "t1",
		no: "07",
		title: "가지급금 손실계산기",
		eyebrow: "Provisional Payment Simulation",
		desc: "대표이사(특수관계인) 가지급금을 방치할 경우 연도별 세무·자금 손실을 시뮬레이션합니다.",
		subs: [{
			key: "main",
			label: "",
			groups: [{
				title: "① 기본 가정 입력",
				fields: [
					V("g_principal", "가지급금 원금 (원)", "1000000000"),
					H("g_rate", "인정이자율 (당좌대출이자율)", "4.6", {
						step: "0.01",
						hint: "% 단위"
					}),
					H("g_years", "분석 기간 (년, 1~10)", "5", {
						min: 1,
						max: 10
					}),
					H("g_corp", "법인세 적용세율", "20", {
						step: "0.1",
						hint: "%"
					}),
					H("g_inc", "대표이사 소득세 한계세율(지방소득세 포함)", "41.8", {
						step: "0.1",
						hint: "%"
					}),
					H("g_ins", "4대보험 추가부담률(회사분)", "9", {
						step: "0.1",
						hint: "%"
					}),
					U("g_debt", "회사 차입금 존재 여부", ["있음", "없음"], "있음"),
					H("g_borrow", "가중평균차입이자율(지급이자 손금불산입 계산용)", "4.6", {
						step: "0.01",
						hint: "%"
					})
				]
			}],
			compute: hu
		}]
	},
	{
		key: "t4",
		no: "08",
		title: "상속세 계산기",
		eyebrow: "Inheritance Tax",
		desc: "상속재산가액, 상속공제, 세율을 반영한 상속세 계산 및 상속인별 세액안분입니다.",
		subs: [{
			key: "i1",
			label: "상속세 계산",
			groups: [
				{
					title: "① 상속재산가액",
					fields: [
						V("h_re", "부동산 (시가 또는 보충적 평가액)", "1000000000"),
						V("h_fin", "금융재산 (예금·주식·보험금 등)", "300000000"),
						V("h_etc", "기타재산", "50000000"),
						V("h_gift", "사전증여재산 가산액", "100000000"),
						V("h_exempt", "비과세·과세가액불산입 재산", "0")
					]
				},
				{
					title: "② 공과금·장례비·채무",
					fields: [
						V("h_due", "공과금", "5000000"),
						V("h_funeral", "장례비용(500만~1500만)", "15000000"),
						V("h_debt", "채무", "200000000")
					]
				},
				{
					title: "③ 상속공제",
					fields: [
						U("h_spouse", "배우자 생존 여부", ["예", "아니오"], "예"),
						H("h_children", "자녀 수", "2"),
						H("h_minor", "미성년 자녀·직계비속 수", "0"),
						H("h_minor_yr", "미성년자 평균 잔여연수(19세까지)", "0"),
						H("h_old", "연로자 수(65세이상,배우자제외)", "0"),
						H("h_disabled", "장애인 수", "0"),
						H("h_disabled_yr", "장애인 기대여명연수", "0"),
						V("h_spouse_actual", "배우자 실제 상속받은 재산가액", "500000000"),
						V("h_spouse_legal", "배우자 법정상속분 상당액", "700000000"),
						U("h_house_ok", "동거주택 요건 충족", ["아니오", "예"], "아니오"),
						V("h_house_val", "동거주택가액", "0")
					]
				},
				{
					title: "④ 할증·세액공제",
					fields: [U("h_skip", "세대생략상속 여부", [
						"해당없음",
						"할증30%",
						"할증40%(미성년20억초과)"
					], "해당없음"), V("h_gift_credit", "증여세액공제(기납부)", "20000000")]
				}
			],
			compute: Eu,
			note: "본 계산기는 2026년 7월 현재 시행 중인 「상속세 및 증여세법」 기준입니다. 개정안(국회 계류 중)은 반영되지 않았습니다. 실제 신고 시 세무사와 상담하시기 바랍니다."
		}, {
			key: "i2",
			label: "상속인별 세액안분",
			groups: [{
				title: "상속인별 지분율 입력 (합계 100%가 되도록)",
				fields: [{
					kind: "rows",
					id: "h2_rows",
					label: "상속인",
					addable: !0,
					newRow: {
						name: "상속인",
						rel: "자녀",
						ratio: "0"
					},
					columns: [
						{
							key: "name",
							label: "상속인",
							type: "text"
						},
						{
							key: "rel",
							label: "관계",
							type: "text"
						},
						{
							key: "ratio",
							label: "상속지분율(%)",
							type: "number"
						}
					],
					defaults: [
						{
							name: "배우자",
							rel: "배우자",
							ratio: "42.86"
						},
						{
							name: "자녀1",
							rel: "자녀",
							ratio: "28.57"
						},
						{
							name: "자녀2",
							rel: "자녀",
							ratio: "28.57"
						}
					]
				}]
			}],
			compute: Du,
			note: "상속세는 상속인 각자가 실제 받은 재산 비율대로 연대납세의무를 부담합니다(상증세법 §3조의2). 배우자 법정상속분은 자녀의 1.5배입니다."
		}]
	},
	{
		key: "t3",
		no: "09",
		title: "비상장주식 가치평가",
		eyebrow: "Unlisted Share Valuation · 상증세법 보충적 평가",
		desc: "상속세 및 증여세법상 비상장주식 보충적 평가방법(순자산가치·순손익가치 가중평균)의 간편 계산기입니다.",
		subs: [{
			key: "main",
			label: "",
			groups: [
				{
					title: "① 법인 기본 정보",
					fields: [
						mu("v_name", "법인명", "ㅇㅇㅇ"),
						V("v_shares", "평가일 현재 발행주식수(주)", "138000"),
						V("v_par", "액면가(원)", "5000"),
						H("v_rate", "적용이자율(순손익가치환원율)", "10", {
							step: "0.1",
							hint: "% · 기획재정부 고시 이자율"
						})
					]
				},
				{
					title: "② 재무상태 (순자산가치용)",
					fields: [
						V("v_asset", "자산총액(원)", "3000000000"),
						V("v_debt", "부채총계(원)", "1000000000"),
						V("v_re_book", "부동산 장부가(원)", "600000000"),
						V("v_re_fair", "부동산 시가(원)", "800000000"),
						V("v_severance", "미반영 퇴직급여추계액(원)", "0"),
						V("v_goodwill", "영업권 상당액(원)", "0")
					]
				},
				{
					title: "③ 법인 구분",
					fields: [U("v_type", "법인 구분 직접 선택", [
						"일반법인",
						"부동산과다보유법인",
						"특수법인"
					], "일반법인")]
				},
				{
					title: "④ 최근 3년 순손익액 & 자본거래 — 1년전",
					fields: [
						V("v_inc0", "각 사업연도 순손익액(원)", "250000000"),
						H("v_month0", "유상증(감)자 실시월(1~12)", "8"),
						V("v_cap0", "유상증(감)자 금액(감자는 -)", "0")
					]
				},
				{
					title: "2년전(직전)",
					fields: [
						V("v_inc1", "각 사업연도 순손익액(원)", "500000000"),
						H("v_month1", "유상증(감)자 실시월(1~12)", "3"),
						V("v_cap1", "유상증(감)자 금액(감자는 -)", "-200000000")
					]
				},
				{
					title: "결산연도",
					fields: [
						V("v_inc2", "각 사업연도 순손익액(원)", "420000000"),
						H("v_month2", "유상증(감)자 실시월(1~12)", "10"),
						V("v_cap2", "유상증(감)자 금액(감자는 -)", "0")
					]
				}
			],
			compute: Cu,
			note: "가중치는 결산연도 3, 직전연도 2, 1년전 1을 적용합니다. 자본거래가 없으면 0으로 두세요."
		}],
		note: "※ 부동산 비율 = 부동산 시가 ÷ (자산총액 + 부동산평가차액) · 특수법인/부동산과다보유법인 자동판정은 참고용이며, 실제 반영값은 위 \"법인 구분 직접 선택\"입니다."
	}
];
function hd(e) {
	return md.find((t) => t.key === e);
}
//#endregion
//#region src/services/taxPlan.ts
var gd = [
	"일반법인",
	"부동산과다보유법인",
	"특수법인"
];
function _d(e, t) {
	let n = hd(e), r = n ? du(n)[t] : void 0;
	if (typeof r != "string") throw Error(`계산기 ${e} 에 ${t} 칸이 없습니다`);
	return r;
}
var vd = (() => {
	let e = bu(1e6);
	return {
		low: e.corpSaveLow / e.annual,
		high: e.corpSaveHigh / e.annual
	};
})(), W = {
	personalDed: _d("t9", "inc_a_personalDed"),
	loanRate: _d("t1", "g_rate"),
	loanIns: _d("t1", "g_ins"),
	loanBorrow: _d("t1", "g_borrow"),
	loanYears: _d("t1", "g_years"),
	retireMultPre: _d("t6", "r_mult_pre"),
	retireMultPost: _d("t6", "r_mult_post"),
	valuationRate: _d("t3", "v_rate"),
	corpRateLow: vd.low,
	corpRateHigh: vd.high
};
function G(e) {
	if (!e) return 0;
	let t = e.replace(/[\s,]/g, "");
	if (!/[조억만]/.test(t) && /[천백십]/.test(t)) return 0;
	let n = cu(t);
	return n !== null && Number.isFinite(n) ? Math.round(n) : 0;
}
var yd = {
	억: 1e8,
	만: 1e4,
	천: 1e3
};
function bd(e, t = 0) {
	if (!e || e.trim() === "") return t;
	let n = e.replace(/[,%\s]/g, ""), r = /^(\d+(?:\.\d+)?)(억|만|천)(?:(\d+(?:\.\d+)?)(만|천))?[^\d]*$/.exec(n);
	if (r) {
		let e = Number(r[1]) * yd[r[2]] + (r[3] ? Number(r[3]) * yd[r[4]] : 0);
		return Number.isFinite(e) ? e : t;
	}
	let i = n.replace(/[^\d.]+$/, ""), a = Number(i);
	return Number.isFinite(a) && i !== "" ? a : t;
}
function xd(e) {
	let t = (t) => e[t] && e[t].trim() !== "" ? G(e[t]) : null, n = e.corpBand === "2억 초과" ? "2억 초과" : "2억 이하";
	return {
		monthlySalary: Math.max(0, G(e.monthlySalary)),
		ceoStartDate: /^\d{4}-\d{2}-\d{2}$/.test(e.ceoStartDate ?? "") ? e.ceoStartDate : "",
		loanBalance: Math.max(0, G(e.loanBalance)),
		retainedEarnings: Math.max(0, G(e.retainedEarnings)),
		corpBand: n,
		corpRate: n === "2억 초과" ? vd.high : vd.low,
		totalShares: Math.floor(bd(e.totalShares)),
		par: Math.max(0, G(e.par)),
		perShareManual: Math.max(0, G(e.perShareManual)),
		vRate: bd(e.vRate, Number(W.valuationRate)) || Number(W.valuationRate),
		vAsset: Math.max(0, G(e.vAsset)),
		vDebt: Math.max(0, G(e.vDebt)),
		vReBook: Math.max(0, G(e.vReBook)),
		vReFair: Math.max(0, G(e.vReFair)),
		vType: gd.includes(e.vType ?? "") ? e.vType : "일반법인",
		vInc: [
			t("vInc0"),
			t("vInc1"),
			t("vInc2")
		],
		otherFinIncome: Math.max(0, G(e.otherFinIncome)),
		estateRealEstate: Math.max(0, G(e.estateRealEstate)),
		estateFinancial: Math.max(0, G(e.estateFinancial)),
		estateOther: Math.max(0, G(e.estateOther)),
		estateDebt: Math.max(0, G(e.estateDebt)),
		spouseAlive: e.spouseAlive !== "없음",
		children: Math.max(0, Math.floor(bd(e.children, 0))),
		priorGift: Math.max(0, G(e.priorGift)),
		retireMult: Math.min(Number(W.retireMultPost), Math.max(0, bd(e.retireMult, Number(W.retireMultPost)))),
		ceoAge: e.ceoAge && e.ceoAge.trim() !== "" && !Number.isNaN(bd(e.ceoAge, NaN)) ? Math.floor(bd(e.ceoAge)) : null,
		bizYears: e.bizYears && e.bizYears.trim() !== "" && !Number.isNaN(bd(e.bizYears, NaN)) ? bd(e.bizYears) : null,
		bizAssetRatio: e.bizAssetRatio && e.bizAssetRatio.trim() !== "" ? Math.min(100, Math.max(0, bd(e.bizAssetRatio))) / 100 : 1,
		bizAssetRatioGiven: !!(e.bizAssetRatio && e.bizAssetRatio.trim() !== "")
	};
}
function Sd(e, t) {
	let n = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e), r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
	if (!n || !r) return null;
	let i = Number(r[1]) - Number(n[1]);
	return Number(r[2]) * 100 + Number(r[3]) < Number(n[2]) * 100 + Number(n[3]) && --i, i >= 0 ? i : null;
}
function Cd(e) {
	if (!e) return null;
	for (let t of e.toolResults) {
		if (t.toolKey !== "cretop") continue;
		let e = t.data?.stockValue, n = Number(e?.perShare), r = Number(e?.shares);
		if (Number.isFinite(n) && n > 0) return {
			perShare: n,
			shares: Number.isFinite(r) ? r : 0,
			total: Number(e?.total) || 0
		};
	}
	return null;
}
function wd(e, t, n = "") {
	if (!e) return [];
	let r = [], i = (e) => !t[e] || t[e].trim() === "", a = e.factValues, o = (e, t, n) => {
		t && t.trim() !== "" && i(e) && r.push({
			key: e,
			value: t,
			from: n
		});
	};
	o("vAsset", a.totalAssets, "회사 정보 · 자산"), o("vDebt", a.totalLiabilities, "회사 정보 · 부채"), o("vInc2", a.netIncome, "회사 정보 · 순이익(결산 연도로)");
	let s = Cd(e);
	if (s && s.shares > 0 && o("totalShares", String(s.shares), "크레탑 보고서 · 발행주식수"), e.establishedAt && o("ceoStartDate", e.establishedAt, "설립일 — 대표가 설립 때부터 임원이면 그대로"), n) {
		let t = e.representativeBirth ? Sd(e.representativeBirth, n) : null;
		t !== null && o("ceoAge", String(t), "회사 정보 · 대표 생년월일");
		let r = e.establishedAt ? Sd(e.establishedAt, n) : null;
		r !== null && o("bizYears", String(r), "설립일부터 — 대표가 그때부터 경영했으면 그대로");
	}
	return r;
}
function Td(e, t) {
	let n = Object.fromEntries(Object.entries(e.taxProfile ?? {}).filter(([, e]) => typeof e == "string" && e.trim() !== "")), r = wd(e, n, t), i = { ...n };
	for (let e of r) i[e.key] = e.value;
	return {
		profile: i,
		filledFrom: r.map((e) => e.from),
		filledKeys: r.map((e) => e.key)
	};
}
function Ed(e, t) {
	return e.totalShares > 0 ? e.totalShares : t.reduce((e, t) => e + t.shares, 0);
}
function Dd(e, t) {
	let n = Ed(e, t), r = [];
	if (e.perShareManual > 0) return {
		perShare: e.perShareManual,
		total: e.perShareManual * n,
		totalShares: n,
		source: "manual",
		result: null,
		notes: ["1주당 가치는 직접 적은 값입니다."]
	};
	let i = e.vInc.some((e) => e !== null);
	if (n <= 0 || e.vAsset <= 0 && !i) return n <= 0 ? r.push("발행주식 총수(또는 주주명부 주식 수)를 적으면 주식가치를 계산합니다.") : r.push("자산 · 부채 · 순이익을 적으면 09 식으로 주식가치를 계산합니다."), {
		perShare: 0,
		total: 0,
		totalShares: n,
		source: "none",
		result: null,
		notes: r
	};
	let a = [
		"2년 전",
		"직전 연도",
		"결산 연도"
	].filter((t, n) => e.vInc[n] === null);
	a.length > 0 && r.push(`${a.join(" · ")} 순이익이 없어 0원으로 계산했습니다 — 적으면 더 정확해집니다.`);
	let o = Su({
		shares: n,
		ratePct: e.vRate,
		asset: e.vAsset,
		debt: e.vDebt,
		reBook: e.vReBook,
		reFair: e.vReFair,
		severance: 0,
		goodwill: 0,
		corpType: e.vType,
		income: [
			e.vInc[0] ?? 0,
			e.vInc[1] ?? 0,
			e.vInc[2] ?? 0
		],
		months: [
			0,
			0,
			0
		],
		caps: [
			0,
			0,
			0
		]
	});
	return o.autoType !== e.vType && r.push(`부동산 비율로 보면 '${o.autoType}' 입니다 — 법인 구분을 확인하세요.`), {
		perShare: Math.round(o.finalPerShare),
		total: Math.round(o.totalValue),
		totalShares: n,
		source: "09",
		result: o,
		notes: r
	};
}
function Od(e) {
	return e.find((e) => e.relation === "ceo") ?? null;
}
var kd = /* @__PURE__ */ new Map(), Ad = 5e3;
function jd(e, t, n) {
	let r = `${e}\u0001${t}\u0001${JSON.stringify(n)}`, i = kd.get(r);
	if (i) return i;
	let a = hd(e), o = a?.subs.find((e) => e.key === t);
	if (!a || !o) throw Error(`계산기 ${e}/${t} 가 없습니다`);
	let s = o.compute({
		...du(a),
		...n
	});
	return kd.size >= Ad && kd.clear(), kd.set(r, s), s;
}
function Md(e, t, n, r = 0) {
	let i = ((e.blocks.find((e) => e.id === t)?.lines.filter((e) => e.k === n) ?? [])[r]?.v ?? "").replace(/[,원\s]/g, "");
	if (i === "" || i === "-") return NaN;
	let a = Number(i);
	return Number.isFinite(a) ? a : NaN;
}
function Nd(e, t, n) {
	return e.blocks.find((e) => e.id === t)?.lines.find((e) => e.k === n)?.v ?? "";
}
var K = (e) => String(Math.round(e));
function Pd(e, t, n, r, i = 0x9184e72a000) {
	let a = r;
	for (; e(a) < t;) {
		if (a >= i) return null;
		a = Math.min(i, a * 2 + 1);
	}
	let o = n;
	for (let n = 0; n < 70; n++) {
		let n = (o + a) / 2;
		e(n) < t ? o = n : a = n;
	}
	return a;
}
function Fd(e) {
	let t = "inc_a";
	return {
		[`${t}_qty`]: K(e.qty ?? 0),
		[`${t}_transferPrice`]: K(e.price ?? 0),
		[`${t}_acquirePrice`]: K(e.acquire ?? 0),
		[`${t}_transferDate`]: e.today,
		[`${t}_totalShares`]: K(e.totalShares ?? 0),
		[`${t}_heldShares`]: K(e.held ?? 0),
		[`${t}_isSme`]: e.sme === !1 ? "비중소기업" : "중소기업",
		[`${t}_under1yr`]: "1년이상",
		[`${t}_isMajor`]: e.isMajor ? "대주주" : "소액주주",
		[`${t}_basicDed`]: "여",
		[`${t}_retireAmt`]: K(e.retireAmt ?? 0),
		[`${t}_startDate`]: e.startDate || e.today,
		[`${t}_endDate`]: e.today,
		[`${t}_interest`]: K(e.interest ?? 0),
		[`${t}_dividend`]: K(e.dividend ?? 0),
		[`${t}_business`]: "0",
		[`${t}_salary`]: K(e.salary ?? 0),
		[`${t}_pension`]: "0",
		[`${t}_other`]: "0",
		[`${t}_personalDed`]: W.personalDed,
		[`${t}_otherDed`]: K(e.insDed ?? 0),
		[`${t}_specialCredit`]: "0",
		[`${t}_otherCredit`]: "0"
	};
}
function Id(e) {
	let t = Fd(e), n = jd("t9", "inc_a", t);
	return {
		gainTax: Md(n, "inc_a_out1", "⑫ 양도소득세 총부담액"),
		retireTax: Md(n, "inc_a_out2", "⑩ 퇴직소득세 총부담액"),
		incomeTax: Md(n, "inc_a_out3", "종합소득세 총부담세액"),
		autoMajor: Nd(n, "inc_a_out1", "자동판정 참고값"),
		values: t
	};
}
var Ld = [
	"01 대표이사 급여 최적화 계산기의 식 그대로 — 근로소득공제(소득세법 §47) · 기본세율(§55) · 근로소득세액공제(§59) · 지방소득세 10%",
	"국민연금 4.75%(상한 월 659만원) · 건강보험 3.595% · 장기요양 13.14% — 대표이사는 고용·산재보험 제외로 가정",
	"법인세 절감은 과표 2억 이하 11% · 초과 22%(지방소득세 포함)로 가정 — 01 계산기와 같다",
	"임원 보수는 정관 · 주주총회 결의 한도 안에서, 같은 직위 임원보다 지나치게 많으면 손금불산입될 수 있다(법인세법 시행령 §43)"
], Rd = (e) => `${Math.round(e).toLocaleString("ko-KR")}원`;
function zd(e, t, n, r = []) {
	return {
		key: e,
		label: t,
		ok: !1,
		reason: n,
		companyOut: 0,
		personalTax: 0,
		corpSaving: 0,
		netBurden: 0,
		net: 0,
		lines: [],
		conditions: [],
		basis: r,
		open: null,
		verify: []
	};
}
function Bd(e, t) {
	let n = e.p.monthlySalary, r = bu(n), i = Pd((e) => bu(e).afterTax - r.afterTax, t, n, n + t / 6);
	if (i === null) return {
		...zd("salary", "급여 올리기", "찾지 못했습니다."),
		newMonthly: n
	};
	let a = Math.ceil(i / 1e3) * 1e3, o = bu(a), s = e.p.corpRate === vd.high, c = o.personalTotal - r.personalTotal, l = (s ? o.corpSaveHigh : o.corpSaveLow) - (s ? r.corpSaveHigh : r.corpSaveLow);
	return {
		key: "salary",
		label: "급여 올리기(1년)",
		ok: !0,
		reason: "",
		companyOut: o.annual - r.annual,
		personalTax: c,
		corpSaving: l,
		netBurden: c - l,
		net: o.afterTax - r.afterTax,
		lines: [`월 급여 ${Rd(n)} → ${Rd(a)} (12개월)`, `개인 실효부담률 ${(o.effRate * 100).toFixed(1)}%`],
		conditions: [...n === 0 ? ["지금 급여를 적지 않아 0원에서 올리는 것으로 계산했습니다 — 실제 세금은 더 많습니다."] : [], "임원 보수 한도(정관 · 주주총회 결의) 안이어야 비용(손금)으로 인정됩니다."],
		basis: Ld,
		open: {
			calc: "t2",
			sub: "main",
			values: { s_monthly: K(a) },
			label: "01 급여 최적화에서 열기"
		},
		verify: [],
		proof: {
			calc: "t2",
			sub: "main",
			values: { s_monthly: K(a) },
			blockId: "s_personal",
			k: "개인 부담 총액",
			expect: o.personalTotal
		},
		newMonthly: a
	};
}
var Vd = [
	"03 2026 소득세 계산기(종합소득세)의 식 그대로 — 지금 급여에 배당만 더했을 때 늘어나는 세금",
	"금융소득(이자+배당) 2천만원 초과분은 종합과세(소득세법 §14) · 배당가산(Gross-up) · 배당세액공제(§56) · 분리과세와 비교해 큰 세액(§62)",
	"배당은 법인 비용이 아니다 — 법인세 절감 없음",
	"배당은 배당 가능한 이익(상법 §462) 안에서만, 지분율대로(균등배당)"
];
function Hd(e, t, n, r) {
	let i = Id({
		today: e.today,
		salary: t,
		insDed: n,
		interest: e.p.otherFinIncome
	}).incomeTax, a = Pd((r) => r - (Id({
		today: e.today,
		salary: t,
		insDed: n,
		interest: e.p.otherFinIncome,
		dividend: r
	}).incomeTax - i), r, 0, r * 1.2);
	if (a === null) return null;
	let o = Math.ceil(a / 1e3) * 1e3, s = Id({
		today: e.today,
		salary: t,
		insDed: n,
		interest: e.p.otherFinIncome,
		dividend: o
	});
	return {
		dividend: o,
		tax: s.incomeTax - i,
		after: s.incomeTax,
		values: s.values
	};
}
function Ud(e, t) {
	let n = Od(e.reg), r = e.sv.totalShares, i = n && r > 0 ? n.shares / r : 1;
	if (n && r > 0 && n.shares <= 0) return zd("dividend", "배당", "주주명부에 대표 주식이 0주라 배당으로는 대표가 받을 수 없습니다.", Vd);
	let a = bu(e.p.monthlySalary), o = Hd(e, a.annual, a.insTotal, t);
	if (!o) return zd("dividend", "배당", "찾지 못했습니다.", Vd);
	let s = i > 0 ? o.dividend / i : o.dividend, c = [
		...n ? [] : ["주주명부에 대표가 없어 대표 지분 100%로 계산했습니다."],
		...i < 1 ? [`지분율대로 나누므로 다른 주주도 ${Rd(s - o.dividend)}을 받습니다(그 주주의 세금은 따로).`] : [],
		"지분율과 다르게 나누는 차등배당은 증여 · 초과배당(§45의5) 과세 문제 — 세무사 확인."
	], l = !0, u = "";
	return e.p.retainedEarnings > 0 && s > e.p.retainedEarnings ? (l = !1, u = `배당 가능한 이익 ${Rd(e.p.retainedEarnings)}보다 많이 필요합니다(${Rd(s)}).`) : e.p.retainedEarnings === 0 && c.push("배당 가능한 이익(미처분이익잉여금)을 적으면 된다 · 안 된다를 가립니다."), {
		key: "dividend",
		label: "배당",
		ok: l,
		reason: u,
		companyOut: s,
		personalTax: o.tax,
		corpSaving: 0,
		netBurden: o.tax,
		net: o.dividend - o.tax,
		lines: [`대표 배당 ${Rd(o.dividend)}${i < 1 ? ` (지분 ${(i * 100).toFixed(1)}% · 회사 전체 배당 ${Rd(s)})` : ""}`],
		conditions: c,
		basis: Vd,
		open: {
			calc: "t9",
			sub: "inc_a",
			values: o.values,
			label: "03 소득세(1안)에서 열기"
		},
		verify: [],
		proof: {
			calc: "t9",
			sub: "inc_a",
			values: o.values,
			blockId: "inc_a_out3",
			k: "종합소득세 총부담세액",
			expect: o.after
		},
		fromEarnings: s
	};
}
var Wd = [
	"03 2026 소득세 계산기(양도소득세)의 식 그대로 — 비상장주식 양도(소득세법 §94) · 세율(§104: 중소기업 대주주 3억 이하 20% · 초과 25%, 소액 10%) · 지방소득세 10% · 증권거래세 0.35%",
	"대주주는 지분 4% 이상 또는 보유 10억원 이상(03 계산기 기준)",
	"1주당 가격은 09 비상장주식 가치평가(상증세법 §63 보충적 평가) — 시가로 거래해 저가 · 고가 이익증여(§35)를 피한다",
	"회사가 사들이면 자기주식 취득(상법 §341: 배당가능이익 한도 · 주주총회 결의). 소각 목적이면 의제배당(소득세법 §17②)으로 과세될 수 있다"
];
Wd[0], Wd[1], Wd[2];
var Gd = [
	"03 2026 소득세 계산기(퇴직소득세)의 식 그대로 — 근속연수공제 · 환산급여공제 · 연분연승(소득세법 §48 · §55)",
	"임원 퇴직소득 한도(소득세법 §22③)는 02 퇴직급여 계산(임원퇴직급여산출액)의 식 — 넘는 부분은 근로소득",
	"정관 한도 안의 임원 퇴직금은 법인 비용(법인세법 시행령 §44) — 법인세 절감",
	"실제로 퇴임할 때만(현실적 퇴직) — 임원 퇴직금 중간정산은 법정 사유가 있을 때만 된다"
];
function Kd(e, t) {
	let n = e.p.monthlySalary * 12;
	return Md(jd("t6", "p2", {
		r_start: t,
		r_end: e.today,
		r_mult_pre: W.retireMultPre,
		r_mult_post: String(e.p.retireMult),
		r_avg1: K(n),
		r_avg2: K(n),
		r_avg3: K(n)
	}), "r_out", "정관 규정 있을 시 퇴직소득한도");
}
function qd(e, t, n, r, i) {
	let a = {
		p: e,
		reg: t,
		sv: n,
		today: i
	};
	return {
		salary: Bd(a, r),
		dividend: Ud(a, r)
	};
}
[...[
	"조세특례제한법 §30의6 가업승계 증여세 과세특례(2023년 1월 1일 이후 증여분): 가업주식 가액에서 10억 공제 → 120억까지 10% · 넘는 부분 20%",
	"특례 한도: 부모가 가업을 경영한 기간 10년 이상 300억 · 20년 이상 400억 · 30년 이상 600억",
	"특례로 증여한 주식은 증여 뒤 기간과 관계없이 상속세 과세가액에 더해진다(가업상속공제 요건을 갖추면 그때 공제받을 수 있다)",
	"일반 증여세는 04 증여세 비교 계산기의 식 그대로"
].slice(2)];
var Jd = [
	"07 가지급금 손실계산기의 식 그대로 — 인정이자(법인세법 시행령 §89, 07 계산기 기본 인정이자율)의 법인세 · 대표 소득세(상여처분) · 4대보험, 차입금이 있으면 지급이자 손금불산입(법인세법 §28)",
	"대표 한계세율은 지금 급여로 01 계산기에서 구했다",
	"갚으려면 대표가 세후로 잔액만큼 필요하다 — \"현금 가져오기\" 목표로 가장 싼 길을 본다"
];
function Yd(e) {
	let t = e.loanBalance;
	if (!(t > 0)) return {
		ok: !1,
		message: "가지급금 잔액을 적어 주세요.",
		yearLoss: 0,
		fiveYear: 0,
		tenYear: 0,
		marginalPct: 0,
		lines: [],
		basis: Jd,
		open: null
	};
	let n = e.monthlySalary, r = bu(n), i = bu(n + 1e5), a = Math.min(.495, Math.max(.066, (i.finalTax + i.localTax - (r.finalTax + r.localTax)) / 12e5)), o = {
		g_principal: K(t),
		g_rate: W.loanRate,
		g_years: W.loanYears,
		g_corp: String(Math.round(e.corpRate * 100)),
		g_inc: (a * 100).toFixed(1),
		g_ins: W.loanIns,
		g_debt: "없음",
		g_borrow: W.loanBorrow
	}, s = jd("t1", "main", o);
	return {
		ok: !0,
		message: "",
		yearLoss: Md(s, "g_out", "연간 손실액 (1년차 기준)"),
		fiveYear: Md(s, "g_out", "분석기간(5년) 누적손실"),
		tenYear: Md(s, "g_out", "10년 방치 시 누적손실"),
		marginalPct: a * 100,
		lines: [`가지급금 ${Rd(t)} · 인정이자 ${W.loanRate}%(07 계산기 기본값) · 대표 한계세율 ${(a * 100).toFixed(1)}% · 회사 차입금 없음으로 가정`],
		basis: Jd,
		open: {
			calc: "t1",
			sub: "main",
			values: o,
			label: "07 가지급금에서 열기"
		},
		proof: {
			calc: "t1",
			sub: "main",
			values: o,
			blockId: "g_out",
			k: "연간 손실액 (1년차 기준)",
			expect: Md(s, "g_out", "연간 손실액 (1년차 기준)")
		}
	};
}
function Xd(e, t) {
	if (!e.ceoStartDate) return {
		ok: !1,
		message: "대표 취임일(퇴직금 기산일)을 적어 주세요.",
		limit: 0,
		tax: 0,
		net: 0,
		lines: [],
		basis: Gd,
		open: null
	};
	if (!(e.monthlySalary > 0)) return {
		ok: !1,
		message: "대표 월 급여(지금)를 적어 주세요 — 한도가 급여로 정해집니다.",
		limit: 0,
		tax: 0,
		net: 0,
		lines: [],
		basis: Gd,
		open: null
	};
	let n = Kd({
		p: e,
		reg: [],
		sv: {
			perShare: 0,
			total: 0,
			totalShares: 0,
			source: "none",
			result: null,
			notes: []
		},
		today: t
	}, e.ceoStartDate), r = Id({
		today: t,
		retireAmt: n,
		startDate: e.ceoStartDate
	}), i = {
		r_start: e.ceoStartDate,
		r_end: t,
		r_mult_pre: W.retireMultPre,
		r_mult_post: String(e.retireMult),
		r_avg1: K(e.monthlySalary * 12),
		r_avg2: K(e.monthlySalary * 12),
		r_avg3: K(e.monthlySalary * 12)
	};
	return {
		ok: !0,
		message: "",
		limit: n,
		tax: r.retireTax,
		net: n - r.retireTax,
		lines: [`취임 ${e.ceoStartDate} ~ 오늘 · 정관 배수 ${e.retireMult}배 · 최근 급여 = 지금 급여로 가정`],
		basis: Gd,
		open: {
			calc: "t6",
			sub: "p2",
			values: i,
			label: "02 퇴직급여(한도)에서 열기"
		},
		proof: {
			calc: "t6",
			sub: "p2",
			values: i,
			blockId: "r_out",
			k: "정관 규정 있을 시 퇴직소득한도",
			expect: n
		}
	};
}
var Zd = {
	land: {
		from: "2027-01-04",
		to: "2027-01-05",
		who: "서울 · 지방"
	},
	metro: {
		from: "2027-01-06",
		to: "2027-01-07",
		who: "경기 · 인천"
	}
}, Qd = {
	startup: {
		key: "startup",
		name: "창업기업지원융자(일반)",
		who: "업력 7년이 안 된 회사(신산업 창업분야는 10년까지)",
		limit: "한 해 60억 원까지 · 운전자금은 5억 원까지",
		rate: "기준금리 −0.3%p(변동)",
		term: "시설 10년(거치 담보 4년 · 신용 3년) · 운전 5년(거치 2년)",
		page: 12
	},
	youth: {
		key: "youth",
		name: "청년전용창업자금",
		who: "대표가 만 39세 이하 · 업력 7년이 안 된 회사",
		limit: "운전 2억 원 · 시설 10억 원까지(제조업 · 중점지원분야는 운전 3억 · 시설 15억)",
		rate: "연 2.5%(고정)",
		term: "운전 6년(거치 3년) · 시설 10년",
		page: 12
	},
	tech: {
		key: "tech",
		name: "기술혁신개발융자",
		who: "특허 · 연구소 · 벤처 · 이노비즈 · 메인비즈 · 정부 R&D 성공처럼 사업화할 기술이 있는 회사",
		limit: "한 해 30억 원까지 · 운전자금은 5억 원까지",
		rate: "기준금리(변동)",
		term: "시설 10년(거치 담보 4년 · 신용 3년) · 운전 5년(거치 2년)",
		page: 14
	},
	growth: {
		key: "growth",
		name: "혁신성장지원(일반)",
		who: "업력 7년 이상 회사의 시설 투자(지식서비스산업 · 사회적경제기업은 운전자금도)",
		limit: "한 해 60억 원까지 · 운전자금은 시설 대출에 딸린 초기 가동비만(시설의 50% · 5억 원까지)",
		rate: "기준금리 +0.5%p(변동)",
		term: "시설 10년(거치 담보 4년 · 신용 3년) · 운전 5년(거치 2년)",
		page: 15
	},
	smart: {
		key: "smart",
		name: "제조현장스마트화",
		who: "스마트공장 지원사업에 참여했거나 자동화 시설을 들이는 회사",
		limit: "한 해 100억 원까지 · 운전자금은 시설 대출에 딸린 초기 가동비만(10억 원까지)",
		rate: "기준금리 +0.5%p(변동)",
		term: "시설 10년(거치 담보 4년 · 신용 3년) · 운전 5년(거치 2년)",
		page: 15
	},
	export: {
		key: "export",
		name: "수출기업융자",
		who: "최근 1년 수출 실적이 있거나 수출 지원사업에 참여한 회사(소상공인도 됨)",
		limit: "수출 10만 불 미만은 운전 10억 원 · 10만 불 이상은 한 해 30억 원(운전 10억)까지",
		rate: "기준금리(변동) · 10만 불 미만은 고정금리도 고를 수 있음",
		term: "시설 10년(거치 담보 4년 · 신용 3년) · 운전 5년(거치 2년)",
		page: 17
	},
	convert: {
		key: "convert",
		name: "사업전환융자",
		who: "사업전환계획 · 사업재편계획을 승인받은 회사(승인 뒤 5년 안) · 통상변화대응 지정을 받은 회사(지정 뒤 3년 안)",
		limit: "한 해 100억 원까지(통상변화대응은 60억 원) · 운전자금은 5억 원까지",
		rate: "기준금리(변동) · 통상변화대응은 연 2.0%(고정)",
		term: "시설 10년(거치 담보 5년 · 신용 4년) · 운전 6년(거치 3년)",
		page: 20
	},
	restructure: {
		key: "restructure",
		name: "구조개선융자",
		who: "부실징후 · 워크아웃 · 회생계획을 정상 이행 중인 회사(재도약 진단에서 재무 위기로 분류)",
		limit: "운전자금만 3년간 10억 원까지",
		rate: "기준금리(변동)",
		term: "운전 5년(거치 2년)",
		page: 20
	},
	restart: {
		key: "restart",
		name: "재창업융자",
		who: "폐업한 적이 있는 대표가 다시 세운 업력 7년이 안 된 회사",
		limit: "한 해 60억 원까지 · 운전자금은 5억 원까지",
		rate: "기준금리(변동)",
		term: "시설 10년(거치 4년) · 운전 6년(거치 3년)",
		page: 23
	},
	emergency: {
		key: "emergency",
		name: "긴급경영안정융자(일시적 경영애로)",
		who: "거래처 부도 · 원자재 · 화재 같은 사유로 매출이나 영업이익이 10% 이상 줄어든 회사(피해 뒤 6개월 안) · 환율 · 보호무역 피해나 고용위기지역 회사는 줄어든 크기를 안 봐요",
		limit: "10억 원까지(3년간 15억)",
		rate: "기준금리(변동)",
		term: "운전 5년(거치 2년)",
		page: 25
	},
	disaster: {
		key: "disaster",
		name: "긴급경영안정융자(재해)",
		who: "자연재난 · 사회재난 피해로 재해 중소기업 확인증을 받은 회사",
		limit: "피해 금액 안에서 10억 원까지(3년간 15억)",
		rate: "연 1.9%(고정) · 특별재난지역은 1.5%",
		term: "운전 5년(거치 2년)",
		page: 25
	},
	factoring: {
		key: "factoring",
		name: "매출채권팩토링",
		who: "3개년 재무제표가 있고 거래처에 받을 외상값이 있는 회사",
		limit: "판매기업 10억 원 · 구매기업 30억 원까지(한 해 잔액)",
		rate: "할인율 기준금리 +0.5%p",
		term: "30일 ~ 90일",
		page: 28
	},
	subsidy: {
		key: "subsidy",
		name: "이차보전",
		who: "은행 대출이 되는 회사의 이자 일부를 대신 내 주는 방식(업력 15년이 넘고 신용이 좋으면 먼저 권함)",
		limit: "시설 한 해 10억 원 · 운전 한 해 5억 원(3년간 10억)까지",
		rate: "은행 금리에서 2%p(중점지원분야 · 수출 10만 불 이상 · 사회적경제기업의 운전자금은 3%p)",
		term: "이차보전 3년",
		page: 37
	}
}, $d = [
	{
		label: "건설업",
		words: [
			"건설업",
			"종합건설",
			"건축공사",
			"토목",
			"주택건설",
			"실내건축",
			"인테리어",
			"콘크리트공사",
			"미장공사",
			"방수공사",
			"도장공사",
			"창호공사",
			"지붕공사",
			"전문건설",
			"시공"
		],
		allow: [
			"전기공사",
			"통신공사",
			"전기및통신",
			"소방",
			"조경",
			"냉난방",
			"배관",
			"기계설비",
			"승강",
			"방음",
			"방진",
			"내화",
			"환경설비",
			"산업생산시설",
			"건물설비",
			"설비공사",
			"옥외시설물"
		],
		except: "전기 · 통신 · 소방 · 배관 · 냉난방 · 조경 · 승강 · 방음 · 기계장비 설치 공사는 신청할 수 있어요"
	},
	{
		label: "주점업",
		words: [
			"주점",
			"유흥",
			"단란",
			"호프집",
			"포장마차",
			"룸살롱",
			"나이트클럽"
		]
	},
	{
		label: "주류 · 담배 도소매",
		words: [
			"주류도매",
			"주류소매",
			"주류판매",
			"주류유통",
			"담배도매",
			"담배소매",
			"담배판매"
		],
		except: "주류 중개업 면허가 있으면 신청할 수 있어요"
	},
	{
		label: "금융 · 보험업",
		words: [
			"금융업",
			"보험업",
			"보험대리",
			"보험중개",
			"대부업",
			"대부중개",
			"캐피탈",
			"전당포",
			"투자자문",
			"증권",
			"자산운용",
			"손해사정"
		],
		allow: ["핀테크", "금융지원서비스"],
		except: "정보통신 기술을 쓰는 핀테크(그 외 기타 금융지원 서비스업)는 신청할 수 있어요"
	},
	{
		label: "부동산업",
		words: [
			"부동산",
			"건물임대",
			"주택임대",
			"상가임대",
			"토지임대",
			"비주거용건물",
			"주거용건물",
			"분양대행",
			"공인중개"
		]
	},
	{
		label: "법무 · 회계 · 세무",
		words: [
			"법무",
			"법률",
			"변호사",
			"회계사",
			"회계서비스",
			"세무",
			"특허법인",
			"변리"
		]
	},
	{
		label: "수의업",
		words: [
			"동물병원",
			"수의사",
			"수의업"
		]
	},
	{
		label: "보건업",
		words: [
			"병원",
			"의원",
			"치과",
			"한의원",
			"조산원",
			"의료기관",
			"혈액원"
		],
		allow: ["의료기기", "의료용"],
		except: "사회적경제기업은 신청할 수 있어요"
	},
	{
		label: "입시 · 일반 교과 학원",
		words: [
			"입시학원",
			"보습학원",
			"교과학원",
			"교과교습",
			"입시교육",
			"과외"
		]
	},
	{
		label: "상품권 발행 · 판매",
		words: ["상품권"]
	},
	{
		label: "사행 · 성인 오락",
		words: [
			"도박",
			"카지노",
			"경마",
			"경륜",
			"복권",
			"성인오락",
			"성인게임",
			"성인pc",
			"사행"
		]
	},
	{
		label: "무도장 · 점술 · 안마",
		words: [
			"무도장",
			"콜라텍",
			"점술",
			"철학관",
			"사주",
			"안마",
			"증기탕",
			"휴게텔"
		],
		except: "시각장애인이 운영하는 안마원 · 안마시술소는 신청할 수 있어요"
	},
	{
		label: "다단계 방문판매",
		words: ["다단계"]
	},
	{
		label: "성인용품",
		words: ["성인용품"]
	}
], ef = [
	{
		label: "식료품 제조",
		max: 427.8,
		words: [
			"식품",
			"식료품",
			"제과",
			"김치",
			"반찬",
			"육가공"
		]
	},
	{
		label: "음료 제조",
		max: 371.1,
		words: ["음료"]
	},
	{
		label: "섬유 제조",
		max: 340.5,
		words: [
			"섬유",
			"직물",
			"원단"
		]
	},
	{
		label: "의복 제조",
		max: 345.6,
		words: [
			"의류",
			"의복",
			"봉제"
		]
	},
	{
		label: "가죽 · 가방 · 신발 제조",
		max: 291.3,
		words: [
			"가죽",
			"가방",
			"신발"
		]
	},
	{
		label: "목재 제조",
		max: 424.8,
		words: ["목재", "합판"]
	},
	{
		label: "종이 제조",
		max: 332.4,
		words: [
			"종이",
			"제지",
			"골판지",
			"펄프"
		]
	},
	{
		label: "인쇄업",
		max: 343.8,
		words: ["인쇄"]
	},
	{
		label: "의약품 제조",
		max: 211.8,
		words: ["의약품", "제약"]
	},
	{
		label: "연탄 · 석유 정제품 제조",
		max: 258.9,
		words: [
			"연탄",
			"코크스",
			"석유정제",
			"윤활유"
		]
	},
	{
		label: "화학 제품 제조",
		max: 291.9,
		words: [
			"화학",
			"화장품",
			"도료",
			"세제"
		]
	},
	{
		label: "고무 · 플라스틱 제조",
		max: 321.6,
		words: [
			"플라스틱",
			"고무",
			"사출",
			"비닐"
		]
	},
	{
		label: "비금속 광물 제조",
		max: 273.6,
		words: [
			"유리",
			"콘크리트제품",
			"시멘트",
			"세라믹",
			"도자기"
		]
	},
	{
		label: "의료 · 정밀 기기 제조",
		max: 277.5,
		words: [
			"의료기기",
			"정밀기기",
			"광학",
			"계측",
			"센서"
		]
	},
	{
		label: "전자부품 · 통신장비 제조",
		max: 282,
		words: [
			"전자부품",
			"반도체",
			"통신장비",
			"pcb",
			"디스플레이",
			"컴퓨터제조"
		]
	},
	{
		label: "자동차 부품 제조",
		max: 424.2,
		words: ["자동차", "트레일러"]
	},
	{
		label: "조선 · 항공 · 철도 제조",
		max: 500,
		words: [
			"선박",
			"조선",
			"항공",
			"철도차량"
		]
	},
	{
		label: "금속 가공 제조",
		max: 349.2,
		words: [
			"금속가공",
			"판금",
			"절삭",
			"금형",
			"도금",
			"열처리",
			"용접",
			"구조물"
		]
	},
	{
		label: "1차 금속 제조",
		max: 352.5,
		words: [
			"철강",
			"주물",
			"주조",
			"압연",
			"제강"
		]
	},
	{
		label: "전기장비 제조",
		max: 308.1,
		words: [
			"전기장비",
			"배전반",
			"전선",
			"배터리",
			"조명",
			"모터"
		]
	},
	{
		label: "기계 · 장비 제조",
		max: 312.3,
		words: [
			"기계",
			"장비",
			"설비제조",
			"펌프",
			"로봇"
		]
	},
	{
		label: "가구 제조",
		max: 464.1,
		words: ["가구"]
	},
	{
		label: "기타 제품 제조",
		max: 340.2,
		words: [
			"간판",
			"장난감",
			"완구",
			"악기",
			"귀금속",
			"운동용품",
			"문구"
		]
	},
	{
		label: "산업용 기계 · 장비 수리업",
		max: 500,
		words: [
			"기계수리",
			"장비수리",
			"설비수리"
		]
	}
], tf = [
	{
		label: "도매 · 소매업",
		max: 380.7,
		words: [
			"도소매",
			"도매",
			"소매",
			"유통",
			"판매",
			"무역",
			"쇼핑몰",
			"전자상거래",
			"통신판매"
		]
	},
	{
		label: "숙박 · 음식점업",
		max: 500,
		words: [
			"음식",
			"식당",
			"카페",
			"숙박",
			"호텔",
			"펜션",
			"외식"
		]
	},
	{
		label: "운수 · 창고업",
		max: 500,
		words: [
			"운수",
			"운송",
			"화물",
			"택배",
			"물류",
			"창고"
		]
	},
	{
		label: "정보통신업",
		max: 449.4,
		words: [
			"소프트웨어",
			"정보통신",
			"sw",
			"시스템개발",
			"앱개발",
			"플랫폼",
			"콘텐츠",
			"게임개발",
			"출판",
			"영상제작"
		]
	},
	{
		label: "전문 · 과학 · 기술 서비스업",
		max: 418.5,
		words: [
			"엔지니어링",
			"설계",
			"연구개발",
			"컨설팅",
			"광고",
			"디자인",
			"시험분석"
		]
	},
	{
		label: "건설업",
		max: 314.4,
		words: [
			"공사",
			"건설",
			"조경",
			"소방"
		]
	},
	{
		label: "교육 서비스업",
		max: 429.9,
		words: [
			"교육",
			"학원",
			"어학"
		]
	},
	{
		label: "폐기물 · 재활용업",
		max: 320.7,
		words: [
			"폐기물",
			"재활용",
			"환경정화",
			"하수"
		]
	},
	{
		label: "시설관리 · 임대 서비스업",
		max: 500,
		words: [
			"청소",
			"경비",
			"인력공급",
			"임대",
			"렌탈",
			"대여",
			"시설관리",
			"여행"
		]
	},
	{
		label: "농업 · 어업",
		max: 500,
		words: [
			"농업",
			"어업",
			"축산",
			"양식"
		]
	}
], nf = 9999, rf = [
	{
		name: "서울지역본부",
		sido: "서울",
		areas: [
			"양천구",
			"금천구",
			"강서구",
			"관악구",
			"구로구",
			"동작구",
			"영등포구"
		]
	},
	{
		name: "서울동부지부",
		sido: "서울",
		areas: [
			"강동구",
			"광진구",
			"송파구"
		]
	},
	{
		name: "서울남부지부",
		sido: "서울",
		areas: ["서초구", "강남구"]
	},
	{
		name: "서울북부지부",
		sido: "서울",
		areas: [
			"중구",
			"강북구",
			"노원구",
			"도봉구",
			"동대문구",
			"마포구",
			"서대문구",
			"성동구",
			"성북구",
			"용산구",
			"은평구",
			"종로구",
			"중랑구"
		]
	},
	{
		name: "인천지역본부",
		sido: "인천",
		areas: [
			"연수구",
			"계양구",
			"남동구",
			"부평구"
		]
	},
	{
		name: "인천지역본부",
		sido: "경기",
		areas: ["부천시"]
	},
	{
		name: "인천서부지부",
		sido: "인천",
		areas: [
			"서해구",
			"검단구",
			"제물포구",
			"영종구",
			"미추홀구",
			"강화군",
			"옹진군",
			"서구",
			"중구",
			"동구",
			"남구"
		]
	},
	{
		name: "인천서부지부",
		sido: "경기",
		areas: ["김포시"]
	},
	{
		name: "경기지역본부",
		sido: "경기",
		areas: [
			"수원시",
			"안성시",
			"용인시",
			"과천시",
			"안양시",
			"의왕시",
			"군포시"
		]
	},
	{
		name: "경기동부지부",
		sido: "경기",
		areas: [
			"광주시",
			"구리시",
			"남양주시",
			"성남시",
			"이천시",
			"하남시",
			"가평군",
			"양평군",
			"여주시"
		]
	},
	{
		name: "경기서부지부",
		sido: "경기",
		areas: [
			"시흥시",
			"광명시",
			"안산시"
		]
	},
	{
		name: "경기남부지부",
		sido: "경기",
		areas: [
			"화성시",
			"평택시",
			"오산시"
		]
	},
	{
		name: "경기북부지부",
		sido: "경기",
		areas: [
			"고양시",
			"동두천시",
			"양주시",
			"의정부시",
			"파주시",
			"포천시",
			"연천군",
			"김포시",
			"부천시"
		]
	},
	{
		name: "강원지역본부",
		sido: "강원",
		areas: [
			"춘천시",
			"원주시",
			"양구군",
			"영월군",
			"인제군",
			"정선군",
			"철원군",
			"평창군",
			"홍천군",
			"화천군",
			"횡성군"
		]
	},
	{
		name: "강원지역본부",
		sido: "경기",
		areas: ["가평군"]
	},
	{
		name: "강원영동지부",
		sido: "강원",
		areas: [
			"강릉시",
			"동해시",
			"삼척시",
			"속초시",
			"태백시",
			"고성군",
			"양양군",
			"평창군",
			"정선군"
		]
	},
	{
		name: "대전지역본부",
		sido: "대전",
		areas: []
	},
	{
		name: "대전지역본부",
		sido: "충남",
		areas: [
			"계룡시",
			"논산시",
			"금산군"
		]
	},
	{
		name: "대전지역본부",
		sido: "충북",
		areas: ["옥천군", "영동군"]
	},
	{
		name: "세종지역본부",
		sido: "세종",
		areas: []
	},
	{
		name: "세종지역본부",
		sido: "충남",
		areas: [
			"공주시",
			"청양군",
			"보령시",
			"부여군",
			"서천군"
		]
	},
	{
		name: "충남지역본부",
		sido: "충남",
		areas: [
			"천안시",
			"서산시",
			"아산시",
			"당진시",
			"예산군",
			"태안군",
			"홍성군"
		]
	},
	{
		name: "충북지역본부",
		sido: "충북",
		areas: [
			"청주시",
			"보은군",
			"영동군",
			"옥천군",
			"진천군",
			"증평군",
			"음성군"
		]
	},
	{
		name: "충북북부지부",
		sido: "충북",
		areas: [
			"충주시",
			"제천시",
			"괴산군",
			"단양군",
			"음성군"
		]
	},
	{
		name: "전북지역본부",
		sido: "전북",
		areas: [
			"전주시",
			"남원시",
			"무주군",
			"순창군",
			"완주군",
			"임실군",
			"장수군",
			"진안군",
			"정읍시",
			"익산시",
			"김제시"
		]
	},
	{
		name: "전북서부지부",
		sido: "전북",
		areas: [
			"군산시",
			"고창군",
			"부안군",
			"익산시"
		]
	},
	{
		name: "전북서부지부",
		sido: "충남",
		areas: ["서천군"]
	},
	{
		name: "광주지역본부",
		sido: "광주",
		areas: []
	},
	{
		name: "광주지역본부",
		sido: "전남",
		areas: [
			"동구",
			"서구",
			"남구",
			"북구",
			"광산구",
			"나주시",
			"담양군",
			"영광군",
			"장성군",
			"함평군",
			"화순군"
		]
	},
	{
		name: "전남지역본부",
		sido: "전남",
		areas: [
			"무안군",
			"목포시",
			"강진군",
			"신안군",
			"영암군",
			"완도군",
			"진도군",
			"해남군",
			"영광군",
			"함평군",
			"나주시",
			"장흥군"
		]
	},
	{
		name: "전남동부지부",
		sido: "전남",
		areas: [
			"순천시",
			"광양시",
			"여수시",
			"고흥군",
			"곡성군",
			"구례군",
			"보성군",
			"장흥군"
		]
	},
	{
		name: "대구지역본부",
		sido: "대구",
		areas: []
	},
	{
		name: "경북지역본부",
		sido: "경북",
		areas: [
			"구미시",
			"김천시",
			"상주시",
			"고령군",
			"성주군",
			"칠곡군"
		]
	},
	{
		name: "경북동부지부",
		sido: "경북",
		areas: [
			"포항시",
			"경주시",
			"영덕군",
			"울릉군"
		]
	},
	{
		name: "경북남부지부",
		sido: "경북",
		areas: [
			"경산시",
			"영천시",
			"청도군"
		]
	},
	{
		name: "경북북부지부",
		sido: "경북",
		areas: [
			"안동시",
			"문경시",
			"영주시",
			"의성군",
			"예천군",
			"봉화군",
			"청송군",
			"영양군",
			"울진군"
		]
	},
	{
		name: "부산지역본부",
		sido: "부산",
		areas: [
			"사상구",
			"강서구",
			"동구",
			"부산진구",
			"북구",
			"사하구",
			"서구",
			"영도구",
			"중구"
		]
	},
	{
		name: "부산동부지부",
		sido: "부산",
		areas: [
			"해운대구",
			"금정구",
			"남구",
			"동래구",
			"수영구",
			"연제구",
			"기장군"
		]
	},
	{
		name: "울산지역본부",
		sido: "울산",
		areas: []
	},
	{
		name: "울산지역본부",
		sido: "경남",
		areas: ["양산시"]
	},
	{
		name: "경남지역본부",
		sido: "경남",
		areas: [
			"창원시",
			"의령군",
			"함안군",
			"창녕군"
		]
	},
	{
		name: "경남동부지부",
		sido: "경남",
		areas: [
			"김해시",
			"밀양시",
			"양산시"
		]
	},
	{
		name: "경남서부지부",
		sido: "경남",
		areas: [
			"진주시",
			"거제시",
			"사천시",
			"통영시",
			"거창군",
			"고성군",
			"남해군",
			"산청군",
			"하동군",
			"함양군",
			"합천군"
		]
	},
	{
		name: "제주지역본부",
		sido: "제주",
		areas: []
	}
], af = [{
	name: "경기서부지부",
	city: "화성시",
	towns: [
		"송산면",
		"서신면",
		"마도면",
		"남양읍",
		"비봉면"
	]
}, {
	name: "울산지역본부",
	city: "경주시",
	towns: [
		"외동읍",
		"내남면",
		"산내면"
	]
}], of = /^결산\s*(20\d{2})년$/, sf = /* @__PURE__ */ new WeakMap();
function cf(e) {
	if (!e?.length) return null;
	let t = sf.get(e);
	if (t !== void 0) return t;
	let n = /"settleMonth"\s*:\s*"?(\d{1,2})/.exec(JSON.stringify(e)), r = n ? Number(n[1]) : NaN, i = r >= 1 && r <= 12 ? r : null;
	return sf.set(e, i), i;
}
function lf(e) {
	return uf(I(e, "결산월").trim()) ?? cf(e.toolResults);
}
function uf(e) {
	let t = e.trim(), n = (e) => e >= 1 && e <= 12 ? e : null, r = (e) => {
		let t = [...e.matchAll(/(\d{1,2})\s*월\s*(?:(\d{1,2})\s*일)?/g)];
		if (t.length > 1) return new Set(t.map((e) => e[1])).size === 1 ? n(Number(t[0][1])) : null;
		if (t.length === 1) return t[0][2] === "1" || t[0][2] === "01" ? null : n(Number(t[0][1]));
		let r = /^(?:\D*)(?:\d{4}\s*[-./]\s*)?(\d{1,2})(?:\s*[-./]\s*(\d{1,2}))?\D*$/.exec(e.trim());
		return r && !(r[2] && Number(r[2]) === 1) ? n(Number(r[1])) : null;
	}, i = /^(.*?\d.*?)\s*(?:~|\u223c|\u301c|부터|에서|\s[-–—]\s|(?:월|일)\s*[-–—]\s*)\s*(.*\d.*)$/.exec(t);
	return r(i ? i[2].replace(/까지.*$/, "") : t);
}
String.raw`20\d{2}\s*[년.\-/]\s*\d{1,2}\s*[월.\-/]\s*\d{1,2}\s*일?\s*\.?`, String.raw`제\s*\d+\s*[(（]?\s*[당전]\s*[)）]?\s*기`;
var df = String.raw`^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]+\s*[.)]?\s*|\d{1,2}\s*[.)]\s*|[(（]?\d{1,2}[)）]\s*)?`;
new RegExp(df + String.raw`매\s*출\s*원\s*가`), new RegExp(df + String.raw`매\s*출\s*총\s*(이\s*익|손\s*실|손\s*익|이\s*익\s*\(\s*손\s*실\s*\))`), new RegExp(df + String.raw`판\s*매\s*비\s*(?:와|및)?\s*(?:일\s*반\s*)?관\s*리\s*비`), new RegExp(df + String.raw`법\s*인\s*세\s*(?:비\s*용\s*)?차\s*감\s*전\s*(?:순\s*)?(이\s*익|손\s*실|손\s*익|이\s*익\s*\(\s*손\s*실\s*\))`), new RegExp(df + String.raw`법\s*인\s*세\s*(?:비\s*용|등)(?!\s*차\s*감)`), new RegExp(df + String.raw`자\s*본\s*총\s*계`), new RegExp(df + String.raw`이\s*자\s*비\s*용`);
var ff = String.raw`(20\d{2})\s*[년.\-/]\s*(\d{1,2})\s*[월.\-/]\s*(\d{1,2})\s*일?`;
new RegExp(String.raw`${ff}\s*\.?\s*(?:부\s*터|에서|~|-|\u2013|\u223c)\s*${ff}`, "g"), new RegExp(String.raw`${ff}\s*현\s*재`);
//#endregion
//#region src/services/bizNoRead.ts
var pf = [
	[
		"1",
		"7",
		5
	],
	[
		"3",
		"8",
		4
	],
	[
		"6",
		"8",
		4
	],
	[
		"0",
		"8",
		3
	],
	[
		"5",
		"6",
		3
	],
	[
		"1",
		"4",
		2
	],
	[
		"8",
		"9",
		2
	],
	[
		"0",
		"6",
		2
	],
	[
		"0",
		"9",
		1
	],
	[
		"4",
		"9",
		1
	],
	[
		"2",
		"7",
		1
	],
	[
		"3",
		"5",
		1
	]
];
(() => {
	let e = {};
	for (let [t, n, r] of pf) (e[t] ??= []).push([n, r]), (e[n] ??= []).push([t, r]);
	return e;
})();
//#endregion
//#region src/services/taxReturnDoc.ts
var mf = [
	{
		group: "employment",
		name: "통합고용세액공제",
		re: /통\s*합\s*고\s*용\s*세\s*액\s*공\s*제/
	},
	{
		group: "employment",
		name: "고용증대세액공제",
		re: /고\s*용\s*을?\s*증\s*대\s*시\s*킨\s*기\s*업\s*에\s*대\s*한\s*세\s*액\s*공\s*제|고\s*용\s*증\s*대\s*세\s*액\s*공\s*제/
	},
	{
		group: "employment",
		name: "사회보험료 세액공제",
		re: /사\s*회\s*보\s*험\s*료\s*세\s*액\s*공\s*제/
	},
	{
		group: "rnd",
		name: "연구 · 인력개발비 세액공제",
		re: /연\s*구\s*[·ㆍ･.,]?\s*인\s*력\s*개\s*발\s*비\s*(?:에\s*대\s*한\s*)?세\s*액\s*공\s*제/
	},
	{
		group: "startup",
		name: "창업중소기업 세액감면",
		re: /창\s*업\s*중\s*소\s*기\s*업\s*(?:등\s*에\s*대\s*한\s*|에\s*대\s*한\s*)?세\s*액\s*감\s*면/
	},
	{
		group: "smeSpecial",
		name: "중소기업 특별세액감면",
		re: /중\s*소\s*기\s*업\s*(?:에\s*대\s*한\s*)?특\s*별\s*세\s*액\s*감\s*면/
	},
	{
		group: "invest",
		name: "통합투자세액공제",
		re: /통\s*합\s*투\s*자\s*세\s*액\s*공\s*제/
	}
];
function hf(e, t) {
	let n = [];
	for (let [r, i] of e) {
		let e = r.startsWith(t) ? r.slice(t.length) : r, a = /^받은\s*공제\s*[·ㆍ]?\s*감면\s*(20\d{2})\s*년$/.exec(e.trim());
		if (!a) continue;
		let o = String(i).trim(), s = /* @__PURE__ */ new Set();
		for (let e of mf) (e.re.test(o) || o.replace(/\s/g, "").includes(e.name.replace(/\s/g, ""))) && s.add(e.group);
		/통합\s*고용|고용\s*증대|사회\s*보험료/.test(o) && s.add("employment"), /연구\s*[·ㆍ]?\s*(?:인력)?\s*개발/.test(o) && s.add("rnd"), /창업\s*(?:중소기업)?\s*(?:세액)?\s*감면/.test(o) && s.add("startup");
		let c = /공제\s*[·ㆍ]?\s*감면\s*없음/.test(o) && s.size === 0;
		!c && s.size === 0 || n.push({
			year: Number(a[1]),
			groups: s,
			none: c,
			text: o
		});
	}
	return n.sort((e, t) => t.year - e.year);
}
function gf(e, t, n = "corp") {
	let r = n === "personal" ? `${e + 1}-05-31` : `${e + 1}-03-31`;
	return t <= `${Number(r.slice(0, 4)) + 5}${r.slice(4)}`;
}
//#endregion
//#region src/services/finYears.ts
var _f = [
	["revenue", "매출"],
	["costOfSales", "매출원가"],
	["sga", "판매관리비"],
	["operatingProfit", "영업이익"],
	["interest", "이자비용"],
	["netIncome", "순이익"],
	["totalAssets", "자산"],
	["totalLiabilities", "부채"],
	["loanBalance", "가지급금"],
	["retainedEarnings", "미처분이익잉여금"]
], vf = {
	재무제표: 5,
	세무조정계산서: 5,
	"다음 해 재무제표": 4,
	크레탑: 3,
	소득금액증명: 3,
	"부가세 증명": 1
}, yf = (e) => vf[e] ?? 4;
function bf(e) {
	let t = e.lastIndexOf(" — "), n = t >= 0 ? e.slice(t + 3).trim() : "", r = /^(.*?)\s*\((\d{1,2})\s*개월\)$/.exec(n), i = {};
	for (let n of (t >= 0 ? e.slice(0, t) : e).split(/\s*[·/\n]\s*|,\s+(?=\D)/)) {
		let e = /^(\D+?)\s*([-△]?\s*[\d].*)$/.exec(n.trim());
		if (!e) continue;
		let t = e[1].replace(/\s/g, ""), r = _f.find(([, e]) => e === t)?.[0] ?? (t === "매출액" ? "revenue" : t === "당기순이익" ? "netIncome" : t === "자산총계" ? "totalAssets" : t === "부채총계" ? "totalLiabilities" : void 0), a = Fi(e[2].replace(/^△\s*/, "-").replace(/^-\s+/, "-"));
		r && a !== null && (i[r] = a);
	}
	return {
		values: i,
		source: r ? r[1] : n,
		...r && Number(r[2]) < 12 ? { months: Number(r[2]) } : {}
	};
}
var xf = (e) => typeof e.revenue == "number" || typeof e.netIncome == "number" || typeof e.totalAssets == "number", Sf = (e) => Number(e.slice(5, 7));
function Cf(e, t, n) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(e)) return;
	let r = t * 12 + n - (Number(e.slice(0, 4)) * 12 + Sf(e)) + 1;
	return r >= 1 && r < 12 ? r : void 0;
}
function wf(e, t) {
	if (!e) return t;
	let [n, r] = yf(t.source) >= yf(e.source) ? [t, e] : [e, t], i = [.../* @__PURE__ */ new Set([...n.files ?? [], ...r.files ?? []])];
	return {
		...r,
		...n,
		values: {
			...r.values,
			...n.values
		},
		source: n.source,
		...i.length ? { files: i } : {},
		...n.coverage === void 0 && r.coverage !== void 0 ? { coverage: r.coverage } : {}
	};
}
var Tf = {
	원: 1,
	천원: 1e3,
	천: 1e3,
	만원: 1e4,
	만: 1e4,
	백만원: 1e6,
	백만: 1e6,
	억원: 1e8,
	억: 1e8
};
function Ef(e) {
	let t = e.toolResults.find((e) => e.toolKey === "cretop")?.data?.corePreview;
	if (!t || typeof t != "object") return [];
	let n = /* @__PURE__ */ new Map(), r = (e) => n.get(e) ?? n.set(e, {
		year: e,
		values: {},
		source: "크레탑"
	}).get(e), i = (e, n, i) => {
		let a = t[e];
		if (!a || a.absent || a.needsCheck === !0 || !Array.isArray(a.series) || !Array.isArray(a.years) || a.series.length !== a.years.length) return;
		let o = i ?? Tf[String(a.unit ?? "").trim()];
		o && a.years.forEach((e, t) => {
			let i = a.series[t];
			/^20\d{2}$/.test(String(e)) && typeof i == "number" && Number.isFinite(i) && n(r(Number(e)), i * o);
		});
	};
	for (let e of [
		"revenue",
		"operatingProfit",
		"netIncome",
		"totalAssets",
		"totalLiabilities",
		"retainedEarnings"
	]) i(e, (t, n) => {
		t.values[e] = Math.round(n);
	});
	return i("interestCoverageRatio", (e, t) => {
		e.coverage = t;
	}, 1), [...n.values()].filter((e) => xf(e.values));
}
var Df = {
	financialStatements: "재무제표",
	taxReturn: "세무조정계산서",
	incomeCertificate: "소득금액증명",
	vatCertificate: "부가세 증명",
	cretop: "크레탑"
};
function Of(e) {
	let t = /* @__PURE__ */ new Map(), n = (e) => t.set(e.year, wf(t.get(e.year), e));
	for (let t of Ef(e)) n(t);
	for (let t of e.customFields) {
		let e = Number(of.exec(t.label.trim())?.[1] ?? 0);
		if (!e) continue;
		let r = bf(t.value);
		xf(r.values) && n({
			year: e,
			values: r.values,
			source: r.source || "직접 적음",
			...r.months ? { months: r.months } : {}
		});
	}
	for (let n of [
		"revenue",
		"operatingProfit",
		"netIncome",
		"totalAssets",
		"totalLiabilities"
	]) {
		let r = wi(e, n), i = Number(/^(20\d{2})(?:-12(?:-31)?)?$/.exec(r?.asOf ?? "")?.[1] ?? 0), a = /^\d{4}-\d{2}$/.test(r?.asOf ?? "") && (r?.source === "financialStatements" || r?.source === "taxReturn"), o = r && !a && r.source !== "meeting" && r.status !== "missing" && r.status !== "estimated" ? bi(r.value) : null;
		if (!i || o === null || !r) continue;
		let s = t.get(i);
		s ? s.values[n] === void 0 && (s.values = {
			...s.values,
			[n]: o
		}) : t.set(i, {
			year: i,
			values: { [n]: o },
			source: Df[r.source ?? ""] ?? "직접 적음"
		});
	}
	let r = F(e, "establishedAt"), i = lf(e) ?? 12;
	return [...t.values()].filter((e) => xf(e.values)).map((e) => {
		let t = e.months ?? Cf(r, e.year, i);
		return t ? {
			...e,
			months: t
		} : e;
	}).sort((e, t) => t.year - e.year);
}
var kf = (e, t) => e >= Number(t.slice(0, 4)) - (Number(t.slice(5, 7)) <= 4 ? 2 : 1);
function Af(e) {
	let t = e.values.operatingProfit;
	if (t !== void 0 && t < 0) return 0;
	let n = e.values.interest;
	return t !== void 0 && n !== void 0 ? n > 0 ? t / n : null : e.coverage ?? null;
}
function jf(e) {
	let t = e[0]?.year ?? 0, n = (n) => e.find((e) => e.year === t - n), r = [0, 1].map((e) => n(e)?.values.netIncome).map((e) => e === void 0 ? null : e < 0), i = [
		0,
		1,
		2
	].map((e) => n(e)).map((e) => {
		if (!e) return null;
		let t = Af(e);
		return t === null ? e.values.operatingProfit !== void 0 && e.values.operatingProfit >= 0 && e.values.interest === 0 ? !1 : null : t < 1;
	}), a = (e) => e.some((e) => e === !1) ? !1 : e.every((e) => e === !0) ? !0 : null;
	return {
		lossTwoYears: a(r),
		lowCoverage3y: a(i)
	};
}
//#endregion
//#region src/services/policyEvidence.ts
var Mf = 90, Nf = (e) => /^\d{4}-\d{2}-\d{2}/.test(e) ? e.slice(0, 10) : "", Pf = (e, t) => Math.round((Date.parse(`${t}T00:00:00Z`) - Date.parse(`${e}T00:00:00Z`)) / 864e5);
function Ff(e) {
	let t = e.replace(/\s/g, "");
	return /지방세/.test(t) && /납세|완납/.test(t) ? "local" : /4대보험|사회보험/.test(t) && /완납/.test(t) ? "insurance" : /^(?:국세)?(?:납세증명서|국세완납증명서?)/.test(t) || /국세.*(?:납세|완납)/.test(t) ? "national" : null;
}
function If(e, t) {
	let n = {
		national: null,
		local: null,
		insurance: null
	};
	for (let r of ce(e)) {
		let i = Ff(r.label), a = e.documents?.[r.key];
		if (!i || !a || !(a.received || a.fileName)) continue;
		let o = Nf(a.issuedAt) || Nf(a.uploadedAt ?? "") || Nf(a.updatedAt ?? "");
		if (!o) continue;
		let s = Pf(o, t);
		if (s < 0) continue;
		let c = n[i];
		(!c || s < c.age) && (n[i] = {
			day: o,
			age: s,
			label: r.label
		});
	}
	return n;
}
var Lf = (e) => `${Number(e.slice(5, 7))}/${Number(e.slice(8, 10))}`;
function Rf(e, t, n) {
	let r = {}, i = [], a = [], o = If(e, n), s = (e) => !!o[e] && o[e].age <= Mf;
	s("national") && s("local") ? (r.taxArrears = "없음", i.push(`세금 체납 없음(국세 ${Lf(o.national.day)} · 지방세 ${Lf(o.local.day)} 납세증명서)`)) : (["national", "local"].filter((e) => o[e] && !s(e)).length && i.push(`납세증명서가 ${Mf}일보다 오래됐어요 — 새로 받으면 체납 확인`), s("national") || a.push("국세 납세증명서"), s("local") || a.push("지방세 납세증명서")), s("insurance") ? (r.insuranceArrears = "없음", i.push(`4대보험 체납 없음(${Lf(o.insurance.day)} 완납증명서)`)) : (o.insurance && i.push(`4대보험 완납증명서가 ${Mf}일보다 오래됐어요`), a.push("4대보험 완납증명서"));
	let c = I(e, fl), l = Nl(c)?.kind, u = Pl(c, n), d = [(l === "tax" || l === "both") && r.taxArrears === "없음" && u > [o.national.day, o.local.day].sort()[0] ? "세금" : "", (l === "insurance" || l === "both") && r.insuranceArrears === "없음" && u > o.insurance.day ? "4대보험료" : ""].filter(Boolean);
	if (d.length) {
		d.includes("세금") && delete r.taxArrears, d.includes("4대보험료") && delete r.insuranceArrears;
		for (let e = i.length - 1; e >= 0; --e) (d.includes("세금") && i[e].startsWith("세금 체납 없음") || d.includes("4대보험료") && i[e].startsWith("4대보험 체납 없음")) && i.splice(e, 1);
		i.unshift(`증명서를 뗀 뒤에 밀린 ${P(d.join(" · "), "이/가")} 있다고 하셨어요(${Lf(u)}) — 지금은 어떤지부터`);
	}
	let f = [(l === "tax" || l === "both") && r.taxArrears !== "없음" && !d.includes("세금") ? "세금" : "", (l === "insurance" || l === "both") && r.insuranceArrears !== "없음" && !d.includes("4대보험료") ? "4대보험료" : ""].filter(Boolean);
	f.includes("세금") && (r.taxArrears = "있음"), f.includes("4대보험료") && (r.insuranceArrears = "있음"), f.length ? i.unshift(`밀린 ${P(f.join(" · "), "이/가")} 있다고 하셨어요 — 얼마인지 · 나눠 내고 계신지부터`) : l === "unknown" ? i.unshift("밀린 것이 있다고 하셨어요 — 세금인지 보험료인지부터") : l === "none" && a.length && i.push("밀린 세금 · 보험료는 없다고 하셨어요 — 서류로 확인 전");
	let p = t.totalAssets && !t.totalAssets.estimated ? t.totalAssets.won : null, m = t.totalLiabilities && !t.totalLiabilities.estimated ? t.totalLiabilities.won : null;
	p !== null && m !== null && p > 0 && m >= 0 && (r.debtRatioPct = m >= p ? nf : Math.round(m / (p - m) * 1e3) / 10), p !== null && m !== null && p > 0 && m >= p && (r.debtRatioStatus = "높음", i.push(`자본잠식(자산 ${Math.round(p / 1e6).toLocaleString("ko-KR")}백만 ≤ 부채 ${Math.round(m / 1e6).toLocaleString("ko-KR")}백만) — 부결의 흔한 원인`));
	let h = Of(e), g = h[0];
	if (g && kf(g.year, n)) {
		let e = jf(h);
		e.lossTwoYears !== null && (r.lossTwoYears = e.lossTwoYears), e.lowCoverage3y !== null && (r.lowCoverage3y = e.lowCoverage3y);
		let t = Af(g);
		t !== null && t < 1 && (r.interestCoverage = "낮음", i.push(t > 0 ? `${g.year}년 영업이익이 이자비용보다 적어요(${(Math.round(t * 10) / 10).toLocaleString("ko-KR")}배)` : `${g.year}년 영업손실이에요 — 이자를 번 돈으로 내지 못했어요`));
	}
	typeof t.months == "number" && (r.over5Years = t.months >= 60);
	let _ = [], v = I(e, "대표 신용점수"), y = eu(v);
	if (y !== null) {
		r.creditBand = ru(y);
		let e = tu(v);
		e !== null && (r.niceScore = e);
		let t = nu(v), a = t && Pf(t, n) > Mf ? ` · ${Lf(t)} 조회 — 석 달 넘었어요, 새로 확인` : "", o = v.replace(/\s*·\s*20\d{2}-\d{2}-\d{2}\s*조회/, "").slice(0, 30);
		(y < 700 ? i : _).push(`대표 신용 ${o}${y < 600 ? " — 일반 기관은 어려워요" : y < 700 ? " — 한도가 줄 수 있어요" : ""}${a}`);
	}
	let b = Jf(e, n), x = Gf(e, t), S = [...b.items, ...x.filter((e) => !b.items.includes(e))];
	S.length && (r.bonusItems = S, _.push(`가점 ${S.map((e) => Wf[e] ?? e).join(", ")}`));
	let C = Il(I(e, "부가세 신고 추이")), w = I(e, "매출 추이") || (C ? `부가세 신고 ${Ll(C)}` : "");
	if (w) {
		let e = Bl(w);
		e.trend3y && !r.revenueTrend3y && (r.revenueTrend3y = e.trend3y), e.thisYear && !r.thisYearTrend && (r.thisYearTrend = e.thisYear);
		let t = zl(w), n = t && w.length > 60 ? t : w;
		e.trend3y === "증가" || e.thisYear === "전년보다 증가" ? _.push(`매출 증가(${n.replace(/\(부가세 과세표준 · /, "(").slice(0, 60)})`) : (e.trend3y === "감소" || e.thisYear === "감소") && i.push(`매출 감소(${n.slice(0, 60)}) — 부결 사유가 되기 쉬워요`);
	}
	let T = Bf(e, n);
	T?.grew && (r.strengths = ["고용증가"]), T && T.youth > 0 && (r.youthEmployment = "있음"), T?.line && (T.grew || T.youth > 0 ? _ : i).push(T.line), i.unshift(..._);
	let E = Hf(e, n);
	return E.have.length && (r.haveDocs = E.have), E.expired.length && i.push(`기한 지난 서류: ${E.expired.join(", ")} — 새로 받기`), b.expired.length && i.push(`만료라 가점에서 뺀 인증: ${b.expired.join(", ")}`), {
		input: r,
		notes: i,
		want: a
	};
}
function zf(e, t) {
	let n = zo(I(e, "원천세 인원 추이"));
	if (!n || (Number(t.slice(0, 4)) - Number(n.now.ym.slice(0, 4))) * 12 + Number(t.slice(5, 7)) - Number(n.now.ym.slice(5, 7)) > 12) return null;
	let r = `원천세 신고 ${n.before.ym} ${n.before.n}명 → ${n.now.ym} ${n.now.n}명`;
	return n.now.n > n.before.n ? {
		grew: !0,
		youth: 0,
		line: `고용 증가(${r}) — 고용창출 자금 대상 · 명부로 확인`
	} : n.now.n < n.before.n ? {
		grew: !1,
		youth: 0,
		line: `직원이 줄었어요(${r}) — 고용 유지 조건이 있는 자금은 확인`
	} : null;
}
function Bf(e, t) {
	let n = Es(e);
	if (!n) return zf(e, t);
	let r = n.data, i = $l(r?.headcount), a = i?.asOf || Nf(n.createdAt);
	if (a && Pf(a, t) > 400) return {
		grew: !1,
		youth: 0,
		line: "4대보험 명부가 1년 넘었어요 — 새로 받으면 고용 증가 확인"
	};
	let o = typeof r?.counts?.youthCount == "number" ? r.counts.youthCount : 0;
	if (!i) return o > 0 ? {
		grew: !1,
		youth: o,
		line: `청년 직원 ${o}명(4대보험 명부)`
	} : null;
	let s = `${i.prev.year}년 평균 ${Ql(i.prev.total)}명`, c = `${i.cur.year}년 ${i.cur.actualMonths < 12 ? "예상 " : ""}${Ql(i.cur.total)}명`, l = o > 0 ? `, 청년 ${o}명` : "", u = i.basis === "current" ? ", 지금 직원만 있는 명부" : "";
	return i.cur.total > i.prev.total ? {
		grew: !0,
		youth: o,
		line: `고용 증가(${s} → ${c}${l}${u}) — 고용창출 자금 대상`
	} : i.cur.total < i.prev.total ? {
		grew: !1,
		youth: o,
		line: `직원이 줄었어요(${s} → ${c}) — 고용 유지 조건이 있는 자금은 확인`
	} : o > 0 ? {
		grew: !1,
		youth: o,
		line: `청년 직원 ${o}명(4대보험 명부)`
	} : null;
}
var Vf = [
	["bizReg", (e, t) => e === "businessRegistration" || /^사업자등록증/.test(t)],
	["financial", (e, t) => e === "financialStatements" || /재무제표|재무상태표|손익계산서|세무조정계산서|법인세(?:과세표준)?.*신고서/.test(t)],
	["vat", (e, t) => /과세표준증명|부가(?:가치)?세.*증명|면세.*수입금액증명/.test(t)],
	["insuranceList", (e, t) => e === "payrollRoster" || /가입자명부|피보험자명부/.test(t)],
	["bizPlan", (e, t) => /사업계획서/.test(t)],
	["quote", (e, t) => /견적서/.test(t)],
	["machinePhoto", (e, t) => /(?:기계|설비|장비).*사진/.test(t)],
	["factoryPhoto", (e, t) => /(?:공장|사업장|매장|작업장).*사진/.test(t)],
	["clientContract", (e, t) => /(?:거래|공급|납품|구매).*계약서|발주서/.test(t) && !/임대차|컨설팅|용역/.test(t)],
	["patentCert", (e, t) => /특허/.test(t)],
	["labCert", (e, t) => /연구소|연구개발전담부서/.test(t)],
	["bizCert", (e, t) => /벤처기업|이노비즈|메인비즈|여성기업|사회적기업|기술혁신형|경영혁신형/.test(t)],
	["corpRegistry", (e, t) => e === "corporateRegistry" || /법인등기/.test(t)],
	["shareholders", (e, t) => /주주명부/.test(t)],
	["lease", (e, t) => /임대차/.test(t)],
	["ownDeed", (e, t) => /(?:건물|부동산|사업장|토지).*등기/.test(t)],
	["exportProof", (e, t) => /수출실적/.test(t)],
	["loanStatus", (e, t) => /금융거래확인서|부채증명|대출(?:내역|잔액|현황)/.test(t)],
	["idCard", (e, t) => e === "representativeId" || /신분증/.test(t)],
	["salesEvidence", (e, t) => /세금계산서|카드매출|POS|매출(?:내역|명세|정산)|정산내역/i.test(t)]
];
function Hf(e, t) {
	let { have: n, expired: r } = Uf(e, t);
	return {
		have: n,
		expired: r
	};
}
function Uf(e, t) {
	let n = /* @__PURE__ */ new Set(), r = [], i = [];
	for (let a of ce(e)) {
		let o = e.documents?.[a.key];
		if (!o || !(o.received || o.fileName)) continue;
		let s = a.label.replace(/\s+/g, ""), c = Vf.filter(([, e]) => e(a.key, s)).map(([e]) => e);
		if (/소득금액증명|종합소득세.*신고/.test(s) && Ri(e) === "individual" && !c.includes("financial") && c.push("financial"), c.length) {
			if (Bt(a.key, {
				...o,
				received: !0
			}, t, a).expired) {
				r.push(a.label);
				continue;
			}
			for (let e of c) n.add(e);
			i.push(a.key);
		}
	}
	let a = (e) => {
		let t = e.replace(/\s*\(\d+\)$/, "").replace(/\s+/g, "");
		return Vf.filter(([, e]) => e("", t)).every(([e]) => n.has(e));
	};
	return {
		have: [...n],
		expired: [...new Set(r.filter((e) => !a(e)).map((e) => e.replace(/\s*\(\d+\)$/, "")))],
		keys: i
	};
}
var Wf = {
	"특허 보유": "특허",
	"기업부설연구소 보유": "연구소",
	"만39세 이하 청년기업": "청년기업(대표 만 39세 미만)",
	"수출 실적": "수출",
	"고용지원금 참여": "청년 고용지원금 참여",
	"매출 또는 영업이익 10% 이상 증가": "매출 · 순이익 10% 이상 증가"
};
function Gf(e, t) {
	let n = [];
	typeof t.representativeAge == "number" && t.representativeAge >= 19 && t.representativeAge < 39 && n.push("만39세 이하 청년기업");
	let r = Ei(e).some(([e]) => /수출\s*유망/.test(e)), i = ce(e).some((t) => /수출\s*실적/.test(t.label) && !!(e.documents?.[t.key]?.received || e.documents?.[t.key]?.fileName));
	(r || i) && n.push("수출 실적"), e.toolResults.some((e) => e.toolKey === "employment" && e.data?.tab === "schedule" && e.data.programId === "youth_jump") && n.push("고용지원금 참여");
	let a = /\d{4}년보다\s*\+(\d+)%/.exec(I(e, "매출 추이")), o = G(e.taxProfile?.vInc1), s = t.netIncome && !t.netIncome.estimated ? t.netIncome.won : 0, c = /\d{4}년보다\s*\+(\d+)%/.exec(I(e, "사업소득 추이")), l = o > 0 && s >= o * 1.1 || !!c && Number(c[1]) >= 10;
	a && Number(a[1]) >= 10 && l && n.push("매출 또는 영업이익 10% 이상 증가");
	let u = ce(e).some((t) => /노란\s*우산/.test(t.label) && !!(e.documents?.[t.key]?.received || e.documents?.[t.key]?.fileName)), d = Ei(e).some(([e, t]) => /노란\s*우산/.test(e) && !/^(없음|아니오|아니요|미가입|해당\s*없음|-)$/.test(t.trim()));
	(u || d) && n.push("노란우산공제");
	let f = /매출의\s*(\d+(?:\.\d+)?)%/.exec(I(e, "연구개발비"));
	return f && Number(f[1]) >= 5 && n.push("연구개발비 비중 5% 이상"), n;
}
var Kf = [
	{
		item: "특허 보유",
		text: /특허/,
		cert: /^특허(?:$|\s)/
	},
	{
		item: "기업부설연구소 보유",
		text: /부설\s*연구소|연구소/,
		cert: /^기업부설연구소$/
	},
	{
		item: "벤처기업",
		text: /벤처/,
		cert: /^벤처기업/
	},
	{
		item: "이노비즈",
		text: /이노\s*비즈|기술\s*혁신형/,
		cert: /^이노비즈/
	},
	{
		item: "메인비즈",
		text: /메인\s*비즈|경영\s*혁신형/,
		cert: /^메인비즈/
	},
	{
		item: "여성기업",
		text: /여성\s*기업/,
		cert: /^여성기업/
	},
	{
		item: "사회적기업",
		text: /사회적\s*기업/,
		cert: /^사회적기업/
	}
], qf = /^(없음|아니오|아니요|미보유|해당\s*없음|-)$/;
function Jf(e, t) {
	let n = {
		certs: F(e, "certifications"),
		patents: F(e, "patents"),
		lab: F(e, "researchLab")
	}, r = Ei(e).map(([e, t]) => ({
		name: e.slice(3).trim(),
		value: t
	})), i = [], a = [];
	for (let e of Kf) {
		let o = e.item === "특허 보유" ? !!n.patents && !qf.test(n.patents.trim()) : e.item === "기업부설연구소 보유" ? !!n.lab && !qf.test(n.lab.trim()) && e.text.test(n.lab) : e.text.test(n.certs), s = (e) => /(\d{4}-\d{2}-\d{2})\s*까지/.exec(e)?.[1], c = r.filter((t) => e.cert.test(t.name.replace(/\s*\(\d+\)$/, ""))), l = c.filter((e) => !((s(e.value) ?? "9999") < t));
		if (c.length && !l.length) {
			a.push(`${c[0].name.replace(/\s*\(\d+\)$/, "")}(${c.map((e) => s(e.value)).sort().pop()}까지)`);
			continue;
		}
		(o || l.length) && i.push(e.item);
	}
	return {
		items: i,
		expired: a
	};
}
//#endregion
//#region src/certification/core/basis.ts
var q = {
	years: "업력(설립일)",
	industry: "업종",
	size: "기업 규모",
	employees: "직원 수",
	revenue: "매출",
	operatingProfit: "영업이익",
	totalAssets: "자산",
	totalLiabilities: "부채",
	rndExpense: "연구개발비",
	researchUnit: "연구조직",
	researchers: "연구전담요원",
	patents: "특허",
	b2b: "B2B 납품",
	procurement: "공공 조달",
	exportPlan: "수출",
	exclusion: "제외 사유(체납 · 회생 등)"
}, Yf = {
	b2b: null,
	procurement: null,
	exportPlan: null,
	policyFundPlan: null,
	rndPlan: null,
	rndRange: null,
	rndExactMan: null,
	ksic: null,
	researchers: null,
	researchUnit: null,
	patents: null,
	size: null,
	exclusion: null
}, Xf = [
	["venture", /벤처기업|벤처\s*확인|벤처인증/],
	["innobiz", /이노비즈|inno-?biz|기술혁신형/i],
	["mainbiz", /메인비즈|main-?biz|경영혁신형/i],
	["lab", /기업부설연구소/],
	["iso9001", /ISO\s*9001/i],
	["iso14001", /ISO\s*14001/i],
	["iso45001", /ISO\s*45001/i]
];
function Zf(e) {
	for (let [t, n] of Xf) if (n.test(e)) return t;
	return null;
}
function Qf(e) {
	let t = /(20\d{2})[-.년\s]+(\d{1,2})[-.월\s]+(\d{1,2})\s*일?\s*(?:까지|만료)/.exec(e) ?? /~\s*(20\d{2})[-.](\d{1,2})[-.](\d{1,2})/.exec(e);
	return t ? `${t[1]}-${t[2].padStart(2, "0")}-${t[3].padStart(2, "0")}` : "";
}
function $f(e) {
	let t = /* @__PURE__ */ new Map();
	for (let n of e.customFields ?? []) {
		if (n.group !== "credential") continue;
		let e = Zf(n.label) ?? Zf(n.value);
		e && t.set(e, {
			key: e,
			validUntil: Qf(n.value),
			note: n.value.slice(0, 80)
		});
	}
	let n = F(e, "certifications");
	for (let e of n.split(/[,·/\n]/)) {
		let n = Zf(e);
		n && !t.has(n) && t.set(n, {
			key: n,
			validUntil: Qf(e),
			note: e.trim().slice(0, 80)
		});
	}
	return [...t.values()];
}
function ep(e, t) {
	let n = F(e, "researchLab"), r = (e.customFields ?? []).filter((e) => e.group === "credential").map((e) => e.label).join(" ");
	return t.some((e) => e.key === "lab") || /기업부설연구소/.test(`${n} ${r}`) ? "lab" : /전담부서/.test(`${n} ${r}`) ? "dept" : /없음|없다|미보유/.test(n) ? "none" : null;
}
function tp(e) {
	let t = F(e, "patents"), n = (e.customFields ?? []).filter((e) => e.group === "credential" && /특허/.test(e.label)).length;
	if (!t) return n > 0 ? n : null;
	let r = /(\d+)\s*건/.exec(t);
	return r && Number(r[1]) === 0 || !r && /없음|없다|미보유/.test(t) ? n : Math.max(r ? Number(r[1]) : t.split(/[,·/\n]/).filter((e) => e.trim()).length, n);
}
var np = {
	fin3: {
		keys: ["financialStatements"],
		label: /재무제표|재무상태표|손익계산서/
	},
	biz_reg: { keys: ["businessRegistration"] },
	lab_cert: { label: /연구소\s*인정|전담부서\s*인정|연구개발전담부서/ },
	patent: { label: /특허|실용신안|지식재산|상표/ },
	rnd_records: { label: /연구\s*노트|연구개발\s*(과제|계획|보고)|과제\s*보고/ },
	org_chart: { label: /조직도|인력\s*현황/ },
	biz_plan: { label: /사업\s*계획|기술사업계획/ },
	quality: { label: /품질|ISO|공정도/i },
	vision: { label: /사업\s*계획|경영\s*(목표|계획)/ },
	kpi: { label: /회의록|실적|성과\s*관리|KPI/i },
	hr_rules: { label: /취업\s*규칙|인사\s*규정|교육\s*(계획|기록)/ },
	esg: { label: /사회\s*공헌|윤리|ESG|안전\s*보건/i },
	customer: { label: /고객\s*(만족|불만)|품질\s*개선|클레임/ },
	researchers: { label: /연구원|연구전담요원|학력|경력\s*증명/ },
	lab_space: { label: /도면|연구\s*공간|배치도/ },
	env: { label: /환경|배출/ },
	safety: { label: /안전|위험성\s*평가/ }
};
function rp(e, t) {
	let n = ce(e), r = new Set(Object.values(zs).flatMap((e) => e.evidence.map((e) => e.id))), i = [];
	for (let a of r) {
		let r = np[a] ?? {}, o = Object.values(zs).flatMap((e) => e.evidence).find((e) => e.id === a)?.label ?? a, s = !1, c = !1;
		for (let i of n) {
			if (!((r.keys ?? []).includes(i.key) || r.label && r.label.test(i.label))) continue;
			let n = e.documents?.[i.key];
			if (!n?.received) continue;
			let a = Bt(i.key, n, t, i);
			if (s = !0, c = !a.usable, a.usable) break;
		}
		if (!s && (a === "lab_cert" || a === "patent" || a === "quality")) {
			let t = a === "lab_cert" ? /연구소|전담부서/ : a === "patent" ? /특허/ : /ISO/i;
			(e.customFields ?? []).some((e) => e.group === "credential" && t.test(e.label)) && (s = !0);
		}
		i.push({
			id: a,
			label: o,
			have: s,
			...c ? { stale: c } : {}
		});
	}
	return i;
}
function ip(e) {
	let t = e.replace(/\s+/g, "");
	return t ? /소프트웨어|SW|정보통신|IT|플랫폼|앱|시스템통합|데이터/i.test(t) ? "software" : /농업|영농|재배|축산|원예|작물|농산물생산/.test(t) ? "agriculture" : /바이오|의약|제약|의료기기/.test(t) ? "bio" : /환경|폐기물|재활용|수처리/.test(t) ? "environment" : /디자인/.test(t) ? "design" : /식품|음식료|제과|음료/.test(t) ? "food" : /제조|생산|가공|금속|기계|전자|부품|화학|플라스틱|섬유/.test(t) ? "manufacturing" : /건설|공사|인테리어|토목|전기공사/.test(t) ? "construction" : /도매|소매|유통|판매|쇼핑몰|무역/.test(t) ? "retail" : /서비스|컨설팅|교육|광고|마케팅|여행|운송|물류|임대/.test(t) ? "service" : "other" : "";
}
var ap = /* @__PURE__ */ new Set([
	"in_progress",
	"waiting_client",
	"done"
]);
function op(e) {
	return e.filter((e) => e.status === "certified" || e.status === "renewal").map((e) => ({
		key: e.cert,
		validUntil: e.validUntil,
		note: [e.number && `번호 ${e.number}`, e.certifiedAt && `인증일 ${e.certifiedAt}`].filter(Boolean).join(" · ")
	}));
}
var sp = {
	lab: "기업부설연구소",
	dept: "연구개발전담부서",
	none: "없음"
}, cp = (e) => /기업부설연구소|연구소/.test(e) && !/없음|없다|미보유/.test(e) ? "lab" : /전담부서/.test(e) ? "dept" : /없음|없다|미보유/.test(e) ? "none" : null, lp = /* @__PURE__ */ new Set([
	"businessRegistration",
	"corporateRegistry",
	"cretop",
	"financialStatements",
	"payrollRoster",
	"certificate"
]);
function up(e, t, n, r) {
	let i = wi(e, "researchLab"), a = i && i.status === "confirmed" ? cp(i.value) : null, o = a ? vp(e, "researchLab", "researchUnit", sp[a]) : null, s = r.some((e) => e.key === "lab" && !/연구소 관리 기록/.test(e.note)), c = (e.customFields ?? []).filter((e) => e.group === "credential").map((e) => e.label).join(" "), l = s || /기업부설연구소/.test(c) ? "lab" : /전담부서/.test(c) ? "dept" : null, u = [];
	a && i && lp.has(i.source ?? "") && u.push({
		value: a,
		item: o
	}), l && u.push({
		value: l,
		item: {
			field: "researchUnit",
			label: q.researchUnit,
			value: sp[l],
			state: "confirmed",
			from: "회사 정보 인증서 칸"
		}
	}), n.lab && u.push({
		value: n.lab.unit,
		item: {
			field: "researchUnit",
			label: q.researchUnit,
			value: sp[n.lab.unit],
			state: "confirmed",
			from: `연구소 관리 기록(인정 ${n.lab.recognizedAt})`
		}
	}), a && u.push({
		value: a,
		item: o
	});
	let d = u[0];
	if (d) return t.researchUnit && t.researchUnit !== d.value ? {
		...d,
		conflict: `연구조직 — 고른 값 '${sp[t.researchUnit]}' 대신 ${d.item?.from ?? "확인된 정보"} '${sp[d.value]}'`
	} : d;
	if (t.researchUnit) return {
		value: t.researchUnit,
		item: bp("researchUnit", sp[t.researchUnit])
	};
	let f = ep(e, r);
	return {
		value: f,
		item: f ? vp(e, "researchLab", "researchUnit") ?? null : null
	};
}
function dp(e, t) {
	if (t.lab?.researchers) {
		let n = {
			field: "researchers",
			label: q.researchers,
			value: `${t.lab.researchers}명`,
			state: "confirmed",
			from: "연구소 관리 기록"
		};
		return e.researchers !== null && e.researchers !== t.lab.researchers ? {
			value: t.lab.researchers,
			item: n,
			conflict: `연구전담요원 — 고른 값 ${e.researchers}명 대신 연구소 관리 기록 ${t.lab.researchers}명`
		} : {
			value: t.lab.researchers,
			item: n
		};
	}
	return e.researchers === null ? {
		value: null,
		item: null
	} : {
		value: e.researchers,
		item: bp("researchers", `${e.researchers}명`)
	};
}
function fp(e, t, n) {
	let r = wi(e, "patents"), i = (e.customFields ?? []).filter((e) => e.group === "credential" && /특허/.test(e.label)).length;
	if (r && r.status === "confirmed") {
		let n = tp(e), i = vp(e, "patents", "patents");
		return t.patents !== null && n !== null && t.patents !== n && yp("patents", t) !== r.value ? {
			value: n,
			item: i,
			conflict: `특허 — 고른 값 ${yp("patents", t)} 대신 회사 정보(확인) ${r.display}`
		} : {
			value: n,
			item: i
		};
	}
	if (i > 0) {
		let e = {
			field: "patents",
			label: q.patents,
			value: `${i}건`,
			state: "confirmed",
			from: "회사 정보 인증서 칸(특허증)"
		};
		return t.patents !== null && t.patents >= i ? {
			value: t.patents,
			item: bp("patents", yp("patents", t))
		} : t.patents === null ? {
			value: i,
			item: e
		} : {
			value: i,
			item: e,
			conflict: `특허 — 고른 값 ${yp("patents", t)} 대신 인증서 칸 특허증 ${i}건`
		};
	}
	if (n && n.patentStatus === "registered") {
		let e = "등록 1건 이상", r = {
			field: "patents",
			label: q.patents,
			value: e,
			state: "confirmed",
			from: `이전 컨설팅 프로젝트 기록(${n.projectTitle})`
		};
		return t.patents !== null && t.patents >= 1 ? {
			value: t.patents,
			item: bp("patents", yp("patents", t))
		} : t.patents === 0 ? {
			value: 1,
			item: r,
			conflict: `특허 — 고른 값 '없음' 대신 이전 컨설팅 프로젝트 기록 '${e}'`
		} : {
			value: 1,
			item: r
		};
	}
	return t.patents === null ? {
		value: tp(e),
		item: vp(e, "patents", "patents")
	} : {
		value: t.patents,
		item: bp("patents", yp("patents", t))
	};
}
function pp(e, t) {
	let n = /중소기업\s*(확인서|기준\s*확인|확인)/;
	for (let r of ce(e)) {
		if (!n.test(r.label)) continue;
		let i = e.documents?.[r.key];
		if (i?.received && Bt(r.key, i, t, r).usable) return !0;
	}
	return (e.customFields ?? []).some((e) => e.group === "credential" && n.test(`${e.label} ${e.value}`)) ? !0 : n.test(F(e, "certifications"));
}
function mp(e) {
	let t = (e.customFields ?? []).find((e) => e.group === "credential" && /중소기업\s*확인/.test(e.label)), n = t ? /(소기업\(소상공인\)|소상공인|소기업|중기업)/.exec(t.value) : null;
	return n ? n[1] : "";
}
function hp(e, t, n) {
	let r = [
		t.industryText,
		F(e, "businessItem"),
		F(e, "businessCategory"),
		...(e.customFields ?? []).map((e) => `${e.label} ${e.value}`)
	];
	for (let e of r) {
		let t = e ? Js(e) : null;
		if (t) return t;
	}
	return n.ksic;
}
function gp(e, t, n = Yf, r = {}) {
	let i = Wa(e, /* @__PURE__ */ new Date(`${t}T00:00:00`)), a = $f(e);
	for (let e of op(r.lives ?? [])) {
		let t = a.find((t) => t.key === e.key);
		t ? e.validUntil && (!t.validUntil || e.validUntil > t.validUntil) && (t.validUntil = e.validUntil) : a.push(e);
	}
	r.lab && r.lab.unit === "lab" && !a.some((e) => e.key === "lab") && a.push({
		key: "lab",
		validUntil: "",
		note: `연구소 관리 기록 · 인정 ${r.lab.recognizedAt}${r.lab.number ? ` · ${r.lab.number}` : ""}`
	});
	let o = up(e, n, r, a), s = dp(n, r), c = fp(e, n, r.legacy), l = pp(e, t), u = [
		o.conflict,
		s.conflict,
		c.conflict
	].filter((e) => !!e), d = e.services?.policyFund, f = e.services?.venture, p = Lc(f, t, ie);
	return {
		companyName: i.companyName || e.companyName,
		entity: i.businessType === "corporation" ? "corporation" : i.businessType === "individual" ? "individual" : null,
		years: i.years,
		months: i.months,
		.../^\d{4}-\d{2}-\d{2}$/.test(i.establishedAt) ? { establishedAt: i.establishedAt } : {},
		industryText: i.industryText,
		industryGroup: ip(i.industryText),
		ksic: hp(e, i, n),
		employees: i.employeeCount,
		size: n.size,
		smeDoc: l,
		revenue: i.revenue?.won ?? null,
		operatingProfit: i.operatingProfit?.won ?? null,
		netIncome: i.netIncome?.won ?? null,
		totalAssets: i.totalAssets?.won ?? null,
		totalLiabilities: i.totalLiabilities?.won ?? null,
		rndExpense: n.rndExactMan === null ? Di(e)?.won ?? null : n.rndExactMan * 1e4,
		rndRange: n.rndRange,
		researchUnit: o.value,
		researchers: s.value,
		patents: c.value,
		held: a,
		b2b: n.b2b,
		procurement: n.procurement,
		exportPlan: n.exportPlan,
		policyFundPlan: n.policyFundPlan ?? (d && ap.has(d.status) ? !0 : null),
		rndPlan: n.rndPlan ?? (f && ap.has(f.status) ? !0 : null),
		exclusionFlags: n.exclusion ? ["제외 사유 있음(체납 · 회생 · 체불 명단 공개 · 산재 공표 등 — 운영규정 제3조② 조건과 기간 확인)"] : [],
		...xp(e, i, t) ? { arrearsClear: !0 } : {},
		evidence: rp(e, t),
		basis: Cp(e, i, n, {
			unit: o,
			researchers: s,
			patents: c,
			smeDoc: l
		}),
		...u.length ? { conflicts: u } : {},
		...r.legacy ? { legacyVenture: r.legacy } : {},
		...p ? { ventureWorkDoneOn: p } : {},
		today: t
	};
}
var _p = "컨설턴트 선택(회사 정보 미확인)";
function vp(e, t, n, r) {
	let i = wi(e, t);
	return !i || i.status === "missing" ? null : {
		field: n,
		label: q[n],
		value: r ?? i.display,
		state: i.status === "confirmed" ? "confirmed" : "estimated",
		from: `${i.source ? vi[i.source] : "직접 적음"}${i.asOf ? ` ${i.asOf}` : ""}${i.status === "confirmed" ? "" : " · 확인 전"}`
	};
}
function yp(e, t) {
	return e === "patents" ? t.patents === null ? "" : t.patents === 0 ? "없음" : `${t.patents}건${t.patents >= 3 ? " 이상" : ""}` : t.researchUnit === null ? "" : {
		lab: "기업부설연구소",
		dept: "연구개발전담부서",
		none: "없음"
	}[t.researchUnit];
}
var bp = (e, t) => ({
	field: e,
	label: q[e],
	value: t,
	state: "estimated",
	from: _p
});
function xp(e, t, n) {
	let r = Rf(e, t, n);
	return r.input.taxArrears === "없음" && r.input.insuranceArrears === "없음";
}
var Sp = (e) => e === null ? "" : e ? "예" : "아니오";
function Cp(e, t, n, r) {
	let i = [], a = (e) => e && i.push(e);
	a(vp(e, "establishedAt", "years", t.years === null ? void 0 : `${t.years}년(설립 ${F(e, "establishedAt")})`)), a(vp(e, "businessItem", "industry") ?? vp(e, "businessCategory", "industry") ?? (t.industryText ? {
		field: "industry",
		label: q.industry,
		value: t.industryText,
		state: "estimated",
		from: "업체 기본 정보 · 확인 전"
	} : null)), a(vp(e, "employeeCount", "employees")), r.smeDoc ? a({
		field: "size",
		label: q.size,
		value: n.size ? {
			small: "소기업",
			medium: "중기업",
			mid_large: "중견 이상",
			large: "대기업"
		}[n.size] : mp(e) || "중소기업",
		state: "confirmed",
		from: "중소기업확인서"
	}) : n.size ? a({
		...bp("size", {
			small: "소기업",
			medium: "중기업",
			mid_large: "중견 이상",
			large: "대기업"
		}[n.size]),
		from: "컨설턴트 선택(중소기업확인서 기준) · 서류함에 확인서 없음"
	}) : t.employeeCount !== null && t.employeeCount < 50 && a({
		field: "size",
		label: q.size,
		value: "중소기업으로 보임(확정 아님)",
		state: "estimated",
		from: `직원 ${t.employeeCount}명으로 추정 — 중소기업확인서로 확인`
	});
	for (let [t, n] of [
		["revenue", "revenue"],
		["operatingProfit", "operatingProfit"],
		["totalAssets", "totalAssets"],
		["totalLiabilities", "totalLiabilities"]
	]) a(vp(e, t, n));
	let o = Di(e);
	n.rndExactMan === null ? o ? a({
		field: "rndExpense",
		label: q.rndExpense,
		value: o.text.replace(/\s*\([^)]*\)\s*$/, ""),
		state: "estimated",
		from: "서류함 재무제표 · 세무조정계산서에서 읽음"
	}) : n.rndRange && n.rndRange !== "unknown" && a(bp("rndExpense", n.rndRange === "none" ? "없음" : `${bc[n.rndRange]}(범위 — 정확한 금액 확인 필요)`)) : a({
		field: "rndExpense",
		label: q.rndExpense,
		value: n.rndExactMan === 0 ? "없음" : `${n.rndExactMan.toLocaleString()}만원`,
		state: "estimated",
		from: "직접 적은 정확한 금액(재무제표로 최종 확인)"
	}), a(r.unit.item), a(r.researchers.item), a(r.patents.item);
	for (let [e, t] of [
		["b2b", "b2b"],
		["procurement", "procurement"],
		["exportPlan", "exportPlan"]
	]) n[e] !== null && a(bp(t, Sp(n[e])));
	return n.exclusion !== null && a({
		field: "exclusion",
		label: q.exclusion,
		value: n.exclusion ? "있음" : "없음",
		state: "estimated",
		from: "컨설턴트 확인(신청 전 증명서로 최종 확인)"
	}), i;
}
//#endregion
//#region src/certification/integration/certInsight.ts
function wp(e, t) {
	let n = dl(gp(e, t)), r = n.filter((e) => e.recommendation === "now"), i = n.filter((e) => e.recommendation === "possible"), a = n.filter((e) => !e.expired && e.renewal?.phase === "grace" && e.renewal.graceUntil);
	if (a.length) return {
		tone: "good",
		headline: `${a.map((e) => e.label).join(" · ")} 연장 신청 — ${a[0].renewal.graceUntil}까지`,
		detail: a[0].renewal.note,
		missing: []
	};
	let o = n.filter((e) => !e.expired && e.renewal && e.renewal.daysLeft >= 0 && e.renewal.daysLeft <= 120);
	if (o.length) return {
		tone: "good",
		headline: `${o.map((e) => e.label).join(" · ")} 갱신 준비 — ${o[0].renewal.validUntil} 만료`,
		detail: o[0].renewal.note,
		missing: []
	};
	if (r.length) return {
		tone: "good",
		headline: `${r.map((e) => e.label).join(" · ")} — 지금 준비하기 좋아요`,
		detail: r[0].oneLine,
		missing: []
	};
	if (i.length) return {
		tone: "maybe",
		headline: `${i.map((e) => e.label).join(" · ")} — 준비해 볼 만해요`,
		detail: i[0].oneLine,
		missing: []
	};
	let s = n.filter((e) => e.recommendation === "held");
	if (s.length > 0 && s.filter((e) => !e.key.startsWith("iso")).length === n.filter((e) => !e.key.startsWith("iso")).length) return {
		tone: "done",
		headline: `${s.map((e) => e.label).join(" · ")} 보유`,
		detail: "갱신 · 사후관리만 챙기면 돼요",
		missing: []
	};
	let c = n.find((e) => e.recommendation === "need_info");
	return {
		tone: "need",
		headline: c ? `${c.label} — ${yc.need_info}` : "지금 진행할 인증은 없어요",
		detail: c?.oneLine ?? "",
		missing: [...new Set(n.flatMap((e) => e.missingFacts))].slice(0, 3)
	};
}
//#endregion
//#region src/services/grants/grantMatch.ts
var Tp = {
	money: "지원금·대출",
	hr: "인력지원",
	marketing: "마케팅",
	rnd: "개발",
	export: "수출",
	startup: "창업",
	etc: "기타"
}, Ep = {
	venture: "벤처기업",
	innobiz: "이노비즈",
	mainbiz: "메인비즈",
	lab: "기업부설연구소",
	women: "여성기업"
}, Dp = {
	micro: "소상공인",
	small: "중소기업",
	mid: "중견기업"
}, Op = {
	regions: [],
	cities: [],
	withinYears: null,
	minYears: null,
	industries: [],
	excludeIndustries: [],
	minEmployees: null,
	maxEmployees: null,
	minRevenueM: null,
	maxRevenueM: null,
	sizes: [],
	youthCeo: !1,
	womenCeo: !1,
	certs: [],
	preStartupOnly: !1
}, kp = 0xe8d4a51000, Ap = (e) => ({
	lo: e,
	hi: e
}), jp = [
	"서울",
	"부산",
	"대구",
	"인천",
	"광주",
	"대전",
	"울산",
	"세종",
	"경기",
	"강원",
	"충북",
	"충남",
	"전북",
	"전남",
	"경북",
	"경남",
	"제주"
], Mp = [
	[/^서울/, "서울"],
	[/^부산/, "부산"],
	[/^대구/, "대구"],
	[/^인천/, "인천"],
	[/^광주(?!시)/, "광주"],
	[/^대전/, "대전"],
	[/^울산/, "울산"],
	[/^세종/, "세종"],
	[/^경기/, "경기"],
	[/^강원/, "강원"],
	[/^(충청북|충북)/, "충북"],
	[/^(충청남|충남)/, "충남"],
	[/^(전라북|전북)/, "전북"],
	[/^(전라남|전남)/, "전남"],
	[/^(경상북|경북)/, "경북"],
	[/^(경상남|경남)/, "경남"],
	[/^제주/, "제주"]
];
function Np(e) {
	let t = e.trim();
	for (let [e, n] of Mp) if (e.test(t)) return n;
	return "";
}
function Pp(e) {
	let t = e.trim();
	if (/^전남광주|^광주전남/.test(t)) return ["전남", "광주"];
	let n = Np(t);
	return n ? [n] : [];
}
function Fp(e) {
	return /^[가-힣]{1,4}[시군구]$/.test(e) && !/(특구|지구|특별|광역|자치)/.test(e) && !Np(e);
}
function Ip(e) {
	let t = e.trim().split(/\s+/).filter(Boolean), n = t.length ? Pp(t[0]) : [], r = n[0] ?? "";
	return r ? {
		sido: r,
		city: t[1] && /[시군구]$/.test(t[1]) ? t[1] : "",
		sidoAlt: n[1] ?? ""
	} : {
		sido: "",
		city: "",
		sidoAlt: ""
	};
}
function Lp(e, t) {
	return e.includes(t.sido) || !!t.sidoAlt && e.includes(t.sidoAlt);
}
function Rp(e) {
	let t = [];
	return /벤처/.test(e) && t.push("venture"), /이노비즈|기술혁신형/.test(e) && t.push("innobiz"), /메인비즈|경영혁신형/.test(e) && t.push("mainbiz"), /연구소|연구개발전담/.test(e) && t.push("lab"), /여성기업/.test(e) && t.push("women"), t;
}
var zp = 864e5;
function Bp(e) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(e)) return null;
	let t = Date.UTC(Number(e.slice(0, 4)), Number(e.slice(5, 7)) - 1, Number(e.slice(8, 10)));
	return Number.isFinite(t) ? Math.round(t / zp) : null;
}
function Vp(e, t) {
	let n = Bp(e), r = Bp(t);
	return n === null || r === null ? null : r - n;
}
var Hp = (e) => `${Number(e.slice(5, 7))}월 ${Number(e.slice(8, 10))}일`;
function Up(e) {
	let t = ne();
	return M(t) === e ? `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}` : "";
}
function Wp(e, t, n = Up(t)) {
	if (e.opensMonth && !e.applyStart && !e.applyEnd) {
		let n = t.slice(0, 7), r = e.opensWord ?? "접수";
		if (n > (e.opensUntil || e.opensMonth) && n <= (e.opensLate ?? "")) return {
			state: "upcoming",
			days: null,
			label: `${Number((e.opensUntil || e.opensMonth).slice(5, 7))}월 예정 — 공고 확인`,
			urgent: !1,
			open: !1
		};
		if (n > (e.opensUntil || e.opensMonth)) return {
			state: "closed",
			days: null,
			label: "공고를 확인해 주세요",
			urgent: !1,
			open: !1
		};
		let i = Number(e.opensMonth.slice(5, 7)), a = Number((e.opensUntil || e.opensMonth).slice(5, 7)), o = e.opensMonth.slice(0, 4) === n.slice(0, 4) ? "" : `${e.opensMonth.slice(0, 4)}년 `;
		return {
			state: "upcoming",
			days: null,
			label: a === i ? n < e.opensMonth ? `${o}${i}월 ${r} 예정` : `이번 달 ${r} 예정` : `${o}${i} ~ ${a}월 ${r} 예정`,
			urgent: !1,
			open: !1
		};
	}
	let r = e.applyStart ? Vp(t, e.applyStart) : null;
	if (r !== null && r > 0) return {
		state: "upcoming",
		days: e.applyEnd ? Vp(t, e.applyEnd) : null,
		label: `${Hp(e.applyStart)} 접수 시작`,
		urgent: !1,
		open: !1
	};
	if (e.deadlineKind === "always") return {
		state: "always",
		days: null,
		label: "상시 접수",
		urgent: !1,
		open: !0
	};
	let i = e.applyEnd ? Vp(t, e.applyEnd) : null;
	if (i !== null && i < 0) return {
		state: "closed",
		days: i,
		label: "마감",
		urgent: !1,
		open: !1
	};
	if (e.deadlineKind === "first_come") return {
		state: "first_come",
		days: i,
		label: e.untilSpent ? "예산이 떨어질 때까지" : "선착순 마감",
		urgent: i !== null && i <= 7,
		open: !0
	};
	if (i === null) return {
		state: "unknown",
		days: null,
		label: "마감일 확인 필요",
		urgent: !1,
		open: !0
	};
	if (i === 0) return e.applyEndTime && n && n >= e.applyEndTime ? {
		state: "closed",
		days: i,
		label: `오늘 ${e.applyEndTime} 마감됨`,
		urgent: !1,
		open: !1
	} : {
		state: "today",
		days: i,
		label: e.applyEndTime ? `오늘 ${e.applyEndTime} 마감` : "오늘 마감",
		urgent: !0,
		open: !0
	};
	if (i === 1) return {
		state: "tomorrow",
		days: i,
		label: "내일 마감",
		urgent: !0,
		open: !0
	};
	let a = (/* @__PURE__ */ new Date(`${t}T00:00:00Z`)).getUTCDay();
	return i <= (a === 0 ? 0 : 7 - a) ? {
		state: "week",
		days: i,
		label: "이번주 마감",
		urgent: !0,
		open: !0
	} : i <= 7 ? {
		state: "soon",
		days: i,
		label: `D-${i}`,
		urgent: !0,
		open: !0
	} : i <= 30 ? {
		state: "later",
		days: i,
		label: `D-${i}`,
		urgent: !1,
		open: !0
	} : {
		state: "later",
		days: i,
		label: `${Hp(e.applyEnd)} 마감`,
		urgent: !1,
		open: !0
	};
}
function Gp(e) {
	return e.state === "closed" ? 1e9 : e.state === "upcoming" ? 1e8 + (e.days ?? 0) : e.state === "always" ? 1e7 : e.state === "unknown" ? 1e6 : e.state === "first_come" ? e.days === null ? 5e5 : e.days + .5 : e.days ?? 5e5;
}
function Kp(e, t, n) {
	if (t === null && n === null) return "ok";
	if (!e) return "unknown";
	let r = t ?? -Infinity, i = n ?? Infinity;
	return e.lo >= r && e.hi <= i ? "ok" : e.hi < r || e.lo > i ? "no" : "unknown";
}
var qp = (e) => e >= 100 ? `${(e / 100).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}억원` : `${e.toLocaleString("ko-KR")}백만원`;
function Jp(e, t) {
	if (!e) return "";
	let n = (e) => t === "won" ? qp(e) : `${e.toLocaleString("ko-KR")}${t === "년" ? "년" : t}`;
	return e.hi >= 0xe8d4a51000 / 10 ? t === "년" ? `업력 ${e.lo}년 이상` : `${n(e.lo)} 이상` : t === "년" && e.lo <= 0 ? `업력 ${e.hi + 1}년 미만` : e.lo === e.hi ? t === "년" ? `업력 ${e.lo}년(${e.lo + 1}년 차)` : n(e.lo) : t === "년" ? `업력 ${e.lo}~${e.hi}년` : e.lo <= 0 ? `${n(e.hi)} 이하` : `${n(e.lo)}~${n(e.hi)}`;
}
var Yp = /* @__PURE__ */ new Set([
	"region",
	"years",
	"industry",
	"employees",
	"revenue",
	"ceoAge",
	"women",
	"certs"
]), Xp = [
	["제조", /제조|생산|가공|공장|부품|금속|기계|화학|섬유|식품/],
	["정보통신", /정보통신|소프트웨어|ICT|SW|IT|프로그램|플랫폼|앱|시스템\s*개발|웹\s*개발/i],
	["지식서비스", /지식\s*서비스|컨설팅|디자인|연구\s*개발|엔지니어링|교육\s*서비스/],
	["도소매", /도매|소매|도소매|유통|판매|쇼핑몰|무역|상사/],
	["음식·숙박", /음식|식당|카페|요식|숙박|펜션|호텔|외식/],
	["건설", /건설|건축|인테리어|토목|공사|시공/],
	["농림·수산", /농업|임업|어업|수산|농식품|축산|농산|영농/],
	["관광", /관광|여행/],
	["콘텐츠", /콘텐츠|문화|영상|게임|출판|방송|공연/]
], Zp = /제조|생산|가공|공장/, Qp = /도매|소매|도소매|유통|판매|쇼핑몰|무역|상사|임대|대여|렌탈|수리/;
function $p(e) {
	return Xp.filter(([t, n]) => t === "제조" ? Zp.test(e) || n.test(e) && !Qp.test(e) : n.test(e)).map(([e]) => e);
}
function em(e, t) {
	let n = e.replace(/[\s·,./]/g, ""), r = $p(e);
	return t.some((e) => {
		let t = e.replace(/[\s·,./]/g, "");
		return t ? n.includes(t) ? !0 : r.some((e) => e.replace(/[\s·,./]/g, "") === t) : !1;
	});
}
function tm(e) {
	let t = ya(e);
	return t === null ? {
		sure: 4,
		most: 9
	} : t ? {
		sure: 9,
		most: 9
	} : {
		sure: 4,
		most: 4
	};
}
function nm(e, t, n, r) {
	let i = {
		...Op,
		...e.rules
	}, a = [], o = (e, t, n, r) => a.push({
		key: e,
		label: t,
		state: n,
		text: r
	});
	if (i.regions.length === 0 && i.cities.length === 0) o("region", "지역", "ok", "전국");
	else {
		let e = am(i);
		t.sido ? i.regions.length && !Lp(i.regions, t) ? o("region", "지역", "no", `${e} 업체만 (이 업체는 ${t.sido})`) : i.cities.length === 0 ? o("region", "지역", "ok", `${e} — ${[t.sido, t.city].filter(Boolean).join(" ")}`) : t.city ? i.cities.includes(t.city) ? o("region", "지역", "ok", `${e} — ${t.sido} ${t.city}`) : o("region", "지역", "no", `${e} 업체만 (이 업체는 ${t.sido} ${t.city})`) : o("region", "지역", "unknown", `${e} 업체만 — 시·군·구를 확인해야 해요`) : o("region", "지역", "unknown", `${e} 업체만 — 회사 주소를 적으면 바로 확인돼요`);
	}
	if (i.withinYears !== null || i.minYears !== null) {
		let r = [i.withinYears === null ? "" : `창업 ${i.withinYears}년 이내`, i.minYears === null ? "" : `업력 ${i.minYears}년 이상`].filter(Boolean).join(" · "), a = Kp(t.years, i.minYears, i.withinYears === null ? null : i.withinYears - 1), s = a === "ok" && i.withinYears !== null && t.years && t.years.lo === t.years.hi && t.years.hi + 1 >= i.withinYears && t.yearsNextOn && t.yearsNextOn > n && !(e.applyStart && t.yearsNextOn <= e.applyStart) && (e.applyEnd ? t.yearsNextOn <= e.applyEnd : (Vp(n, t.yearsNextOn) ?? 999) <= 180) ? ` · ${go(t.yearsNextOn, n)}부터 업력 ${i.withinYears}년 — 신청일로 업력을 보면 그 전에 신청` : "";
		o("years", "업력", a, a === "unknown" && !t.years ? `${r} — 설립일을 적으면 확인돼요` : `${r} — ${Jp(t.years, "년")}${s}`);
	}
	if (i.industries.length || i.excludeIndustries.length) {
		let e = i.industries.length ? `${i.industries.join(" · ")} 업종` : `${i.excludeIndustries.join(" · ")} 제외`;
		t.industry.trim() ? i.excludeIndustries.length && em(t.industry, i.excludeIndustries) ? o("industry", "업종", "no", `${i.excludeIndustries.join(" · ")} 업종은 안 됨 (이 업체: ${t.industry.slice(0, 20)})`) : i.industries.length && !em(t.industry, i.industries) ? o("industry", "업종", $p(t.industry).length ? "no" : "unknown", $p(t.industry).length ? `${e}만 (이 업체: ${t.industry.slice(0, 20)})` : `${e} — 이 업체(${t.industry.slice(0, 20)})가 해당하는지 확인`) : o("industry", "업종", "ok", `${e} — ${t.industry.slice(0, 20)}`) : o("industry", "업종", "unknown", `${e} — 업종을 적으면 확인돼요`);
	}
	if (i.minEmployees !== null || i.maxEmployees !== null) {
		let e = [i.minEmployees === null ? "" : `${i.minEmployees}명 이상`, i.maxEmployees === null ? "" : `${i.maxEmployees}명 이하`].filter(Boolean).join(" · ");
		o("employees", "직원 수", Kp(t.employees, i.minEmployees, i.maxEmployees), t.employees ? `${e} — ${Jp(t.employees, "명")}` : `${e} — 직원 수를 적으면 확인돼요`);
	}
	if (i.minRevenueM !== null || i.maxRevenueM !== null) {
		let e = [i.minRevenueM === null ? "" : `매출 ${qp(i.minRevenueM)} 이상`, i.maxRevenueM === null ? "" : `매출 ${qp(i.maxRevenueM)} 이하`].filter(Boolean).join(" · ");
		o("revenue", "매출", Kp(t.revenueM, i.minRevenueM, i.maxRevenueM), t.revenueM ? `${e} — ${Jp(t.revenueM, "won")}` : `${e} — 매출을 적으면 확인돼요`);
	}
	if (i.sizes.length) {
		let e = i.sizes.map((e) => Dp[e]).join(" · ");
		if (i.sizes.includes("small") || i.sizes.includes("mid")) {
			let n = i.sizes.includes("small") ? t.revenueM && t.revenueM.lo > 15e4 ? "unknown" : "ok" : "unknown";
			o("size", "규모", n, n === "ok" ? `${e} — 중소기업` : `${e} — 규모 확인 필요`);
		} else {
			let n = tm(t.industry);
			o("size", "규모", t.employees ? t.employees.hi <= n.sure ? "ok" : t.employees.lo > n.most ? "no" : "unknown" : "unknown", `${e}(상시 ${n.sure === n.most ? `${n.most + 1}명` : "5명 · 제조 · 건설 · 운수는 10명"} 미만) — ${t.employees ? Jp(t.employees, "명") : "직원 수를 적으면 확인돼요"}`);
		}
	}
	if (i.youthCeo && o("ceoAge", "대표 나이", Kp(t.ceoAge, null, 39), t.ceoAge ? `대표 만 39세 이하 — ${Jp(t.ceoAge, "세")}` : "대표 만 39세 이하 — 대표 생년월일을 적으면 확인돼요"), i.womenCeo) {
		let e = t.female === null ? "unknown" : t.female ? "ok" : "no";
		o("women", "여성 대표", e, e === "unknown" ? "여성 대표(여성기업) — 대표 성별을 적으면 확인돼요" : e === "ok" ? "여성 대표 — 맞음" : "여성 대표 업체만");
	}
	if (i.certs.length) {
		let e = i.certs.map((e) => Ep[e]).join(" · "), n = i.certs.filter((e) => t.certs.includes(e)), r = n.length ? "ok" : t.certsKnown ? "no" : "unknown";
		o("certs", "인증", r, r === "ok" ? `${e} 중 하나 — ${n.map((e) => Ep[e]).join(" · ")} 있음` : r === "no" ? `${e} 중 하나가 있어야 해요` : `${e} 중 하나 — 인증을 적으면 확인돼요`);
	}
	i.preStartupOnly && o("preStartup", "대상", "no", "예비창업자(아직 사업자가 없는 분) 대상 공고");
	let s = a.some((e) => e.state === "ok" && Yp.has(e.key) && !(e.key === "region" && i.regions.length === 0 && i.cities.length === 0)) || i.sizes.includes("micro") && a.some((e) => e.key === "size" && e.state === "ok"), c = [
		t.sido ? "" : "지역(주소)",
		t.years ? "" : "업력(설립일)",
		t.industry.trim() ? "" : "업종"
	].filter(Boolean), l = a.some((e) => e.state === "no");
	!l && s && c.length && !a.some((e) => e.state === "unknown") && o("profile", "업체 정보", "unknown", `${P(c.join(" · "), "을/를")} 적어야 맞춤 여부를 판단할 수 있어요`);
	let u = a.filter((e) => e.state === "unknown").length;
	return {
		notice: e,
		verdict: l ? "no" : u > 0 ? "check" : s ? "fit" : "general",
		reasons: a,
		unknownCount: u,
		deadline: r ?? Wp(e, n)
	};
}
function rm(e, t, n, r = {}) {
	return e.map((e) => nm(e, t, n)).filter((e) => e.deadline.state !== "closed" && (r.includeUpcoming || e.deadline.state !== "upcoming") && (r.includeNo || e.verdict !== "no")).sort((e, t) => im(e.verdict) - im(t.verdict) || Gp(e.deadline) - Gp(t.deadline) || e.notice.title.localeCompare(t.notice.title));
}
function im(e) {
	return e === "fit" ? 0 : e === "check" ? 1 : e === "general" ? 2 : 3;
}
function am(e) {
	return [e.regions.join(" · "), e.cities.join(" · ")].filter(Boolean).join(" ");
}
//#endregion
//#region src/services/clientOpsProfile.ts
function om(e) {
	let t = e.trim(), n = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/.exec(t);
	if (n ||= /^(\d{4})(\d{2})(\d{2})$/.exec(t), !n) return null;
	let [r, i, a] = [
		Number(n[1]),
		Number(n[2]),
		Number(n[3])
	];
	return i < 1 || i > 12 || a < 1 || a > 31 ? null : [
		r,
		i,
		a
	];
}
function sm(e, t = M()) {
	let n = om(e), r = om(t);
	if (!n || !r) return null;
	let i = r[0] - n[0];
	return (r[1] < n[1] || r[1] === n[1] && r[2] < n[2]) && --i, i >= 0 && i < 150 ? i : null;
}
function cm(e, t = M()) {
	let n = om(e), r = om(t);
	if (!n || !r) return null;
	let i = r[0] - n[0];
	return (r[1] < n[1] || r[1] === n[1] && r[2] < n[2]) && --i, i < 0 || i > 200 ? null : {
		fullYears: i,
		nthYear: i + 1
	};
}
//#endregion
//#region src/services/grants/grantText.ts
var lm = /(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?|(20\d{2})(\d{2})(\d{2})/g;
function um(e, t, n) {
	let r = Number(t), i = Number(n);
	return r < 1 || r > 12 || i < 1 || i > 31 || new Date(Date.UTC(Number(e), r - 1, i)).getUTCMonth() !== r - 1 ? "" : `${e}-${String(r).padStart(2, "0")}-${String(i).padStart(2, "0")}`;
}
function dm(e) {
	let t = [];
	for (let n of e.matchAll(lm)) {
		let e = n[1] ? um(n[1], n[2], n[3]) : um(n[4], n[5], n[6]);
		e && t.push({
			date: e,
			at: n.index ?? 0,
			end: (n.index ?? 0) + n[0].length
		});
	}
	return t;
}
function fm(e, t) {
	let n = e.slice(t, t + 24), r = /^\s*\.?\s*(?:\([^)]{0,4}\)\s*)?(\d{1,2})\s*:\s*(\d{2})/.exec(n);
	if (r && Number(r[1]) <= 24 && Number(r[2]) < 60) return `${r[1].padStart(2, "0")}:${r[2]}`;
	let i = /^\s*\.?\s*(?:\([^)]{0,4}\)\s*)?(오전|오후)?\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/.exec(n);
	if (i) {
		let e = Number(i[2]);
		return i[1] === "오후" && e < 12 && (e += 12), e > 24 ? "" : `${String(e).padStart(2, "0")}:${(i[3] ?? "00").padStart(2, "0")}`;
	}
	return "";
}
function pm(e) {
	let t = e.replace(/\s+/g, " "), n = dm(t), r = n.map((e) => e.date), i = /선착순|소진\s*시|예산\s*소진|조기\s*마감|모집\s*(?:완료|마감|규모\s*충족)/.test(t), a = /상시|수시\s*(접수|모집)|연중/.test(t), o = (e) => {
		let r = n[e] ? fm(t, n[e].end) : "";
		return r ? { applyEndTime: r } : {};
	};
	if (r.length >= 2) return {
		applyStart: r[0],
		applyEnd: r[1],
		deadlineKind: i ? "first_come" : "date",
		...o(1)
	};
	if (r.length === 1) {
		let e = /^\s*\.?\s*(?:\([^)]{0,4}\)\s*)?(?:\d{1,2}\s*:\s*\d{2}\s*)?[~∼]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})(?!\d)\s*일?\.?/.exec(t.slice(n[0].end, n[0].end + 40));
		if (e) {
			let a = Number(r[0].slice(0, 4)), o = um(String(Number(e[1]) < Number(r[0].slice(5, 7)) ? a + 1 : a), e[1], e[2]);
			if (o && o >= r[0]) {
				let a = fm(t, n[0].end + e.index + e[0].length);
				return {
					applyStart: r[0],
					applyEnd: o,
					deadlineKind: i ? "first_come" : "date",
					...a ? { applyEndTime: a } : {}
				};
			}
		}
		let s = t.slice(n[0].end, n[0].end + 20);
		return !/^\s*\.?\s*(?:\([^)]{0,4}\)\s*)?(?:\d{1,2}\s*:\s*\d{2}\s*)?(?:부터|[~∼]|이후)/.test(s) && (/[~∼]|까지|마감/.test(t.slice(Math.max(0, n[0].at - 30), n[0].at)) || /까지|마감/.test(s)) ? {
			applyStart: "",
			applyEnd: r[0],
			deadlineKind: i ? "first_come" : "date",
			...o(0)
		} : {
			applyStart: r[0],
			applyEnd: "",
			deadlineKind: i ? "first_come" : a ? "always" : "date"
		};
	}
	return {
		applyStart: "",
		applyEnd: "",
		deadlineKind: i ? "first_come" : a ? "always" : "date"
	};
}
var mm = [
	["export", /수출|해외\s*(진출|마케팅|판로)|글로벌|무역/],
	["hr", /인력|채용|고용|일자리|인건비|재취업|일\s*·?\s*생활\s*균형|근로/],
	["rnd", /R&D|기술\s*개발|연구\s*개발|기술혁신|실증|시제품|개발\s*지원|AI|인공지능|스마트공장|디지털/i],
	["marketing", /마케팅|판로|홍보|전시회|박람회|온라인\s*판매|라이브\s*커머스|브랜드/],
	["startup", /창업|스타트업|예비\s*창업|초기\s*기업/],
	["money", /융자|대출|보증|정책\s*자금|자금\s*지원|지원금|보조금|바우처|포상|이차\s*보전|경영\s*안정/]
];
function hm(e, t = "") {
	for (let [t, n] of mm) if (n.test(e)) return t;
	for (let [e, n] of mm) if (n.test(t)) return e;
	return "etc";
}
var gm = [
	["제조", /제조/],
	["정보통신", /정보통신|ICT|소프트웨어|SW\b/i],
	["지식서비스", /지식\s*서비스/],
	["도소매", /도\s*소매|유통/],
	["음식·숙박", /음식점|숙박/],
	["건설", /건설/],
	["농림·수산", /농업|임업|어업|수산|농식품/],
	["관광", /관광/],
	["콘텐츠", /콘텐츠|문화산업/]
];
function _m(e, t = e, n = "") {
	let r = {
		...Op,
		regions: [],
		cities: [],
		industries: [],
		excludeIndustries: [],
		sizes: [],
		certs: []
	}, i = e.replace(/\s+/g, " ").replace(/[(（][^)）]*(?:우대|가점|가산)[^)）]*[)）]/g, " "), a = `${n}\n${t}`.replace(/[(（][^)）]*(?:우대|가점|가산)[^)）]*[)）]/g, " ").split(/\n|\.(?=\s|$)|。|※|•|▶|○|◦|□|■|◎|\*/).map((e) => e.replace(/\s+/g, " ")), o = a.filter((e) => !/우대|가점|가산|우선\s*(?:선정|지원|순위)/.test(e)).join(" "), s = a.filter((e) => !/우대|가점|가산|우선\s*(?:선정|지원|순위)|(?:수행|주관|운영|전담)\s*기관|문의|접수처|담당/.test(e)).join(" "), c = /(?:창업|설립|업력)\s*(?:후\s*)?(\d{1,2})\s*년\s*(?:이내|미만|이하)/.exec(o);
	c && (r.withinYears = Number(c[1]));
	let l = /업력\s*(\d{1,2})\s*년\s*이상/.exec(o);
	l && (r.minYears = Number(l[1])), /(?:만\s*)?39\s*세\s*이하|청년\s*(?:창업|기업|대표|사업자)/.test(o) && (r.youthCeo = !0), /여성\s*(?:기업|대표|창업|CEO)/i.test(i) && (r.womenCeo = !0);
	let u = Rp(i).filter((e) => e !== "women" || !r.womenCeo);
	/(?:보유|인증|확인)\s*(?:기업|업체)|(?:벤처|이노비즈|메인비즈)\s*(?:기업|인증)/.test(i) && (r.certs = u);
	let d = [];
	/소상공인/.test(i) && d.push("micro"), /중소\s*기업|중소\s*·\s*중견|중소·중견/.test(i) && d.push("small"), /중견/.test(i) && d.push("mid"), r.sizes = d;
	for (let [e, t] of gm) {
		let n = !1, a = !1;
		for (let e of i.matchAll(new RegExp(t.source, t.flags.includes("g") ? t.flags : `${t.flags}g`))) {
			let t = e.index ?? 0, r = i.slice(t + e[0].length, t + e[0].length + 12), o = i.slice(Math.max(0, t - 14), t);
			/^[^.。\n(（]{0,10}(?:우대|가점|가산|우선)/.test(r) || (/^[^.。\n(（]{0,10}제외/.test(r) || /제외\s*(?:업종|대상|업체)?\s*[:：]\s*[^.\n]{0,12}$/.test(o) ? a = !0 : n = !0);
		}
		n ? r.industries.push(e) : a && r.excludeIndustries.push(e);
	}
	let f = /(?:상시\s*)?(?:근로자|종업원|직원)\s*(\d{1,4})\s*(?:인|명)\s*이상/.exec(i);
	f && (r.minEmployees = Number(f[1]));
	let p = /(?:상시\s*)?(?:근로자|종업원|직원)\s*(\d{1,4})\s*(?:인|명)\s*(?:이하|미만)/.exec(i);
	p && (r.maxEmployees = Number(p[1]) - +!!/미만/.test(p[0]));
	let m = /매출(?:액)?\s*(\d[\d,.]*)\s*(억|천만|백만)\s*원?\s*(이상|이하|미만)/.exec(i);
	if (m) {
		let e = m[2] === "억" ? 100 : m[2] === "천만" ? 10 : 1, t = Math.round(Number(m[1].replace(/,/g, "")) * e);
		m[3] === "이상" ? r.minRevenueM = t : r.maxRevenueM = t - +(m[3] === "미만");
	}
	/예비\s*창업/.test(i) && !/(기업|업체|개인사업자|법인사업자|소상공인|법인|창업\s*\d)/.test(i.replace(/예비\s*창업자?/g, "")) && (r.preStartupOnly = !0);
	let h = /^\s*\[([^\]]{2,10})\]/.exec(n);
	if (h) for (let e of h[1].split(/[ㆍ·,/\s]+/)) for (let t of Pp(e)) r.regions.includes(t) || r.regions.push(t);
	for (let e of s.matchAll(/([가-힣]{1,6}(?:특별자치시|특별자치도|광역시|특별시|도)?)\s*([가-힣]{1,5}[시군구])?\s*(?:내\s*)?(?:소재|관내|에\s*본사|주된\s*사무소)/g)) {
		let t = Pp(e[1]);
		for (let e of t) r.regions.includes(e) || r.regions.push(e);
		let n = e[2] ?? (t.length === 0 ? e[1] : "");
		n && Fp(n) && !r.cities.includes(n) && r.cities.push(n);
	}
	return r;
}
function vm(e, t) {
	if (e.regions.length) return e;
	let n = t.trim().split(/\s+/), r = n.length ? Pp(n[0]) : [];
	if (r.length === 0) return e;
	if (e.cities.length) return {
		...e,
		regions: r
	};
	let i = n[1] && Fp(n[1]) ? n[1] : "";
	return {
		...e,
		regions: r,
		cities: i ? [i] : []
	};
}
var ym = {
	금융: "money",
	기술: "rnd",
	인력: "hr",
	수출: "export",
	내수: "marketing",
	창업: "startup",
	경영: "etc",
	기타: "etc"
}, bm = (e) => e.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
function xm(e) {
	let t = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(e.trim());
	return t && Number(t[2]) >= 1 && Number(t[2]) <= 12 && Number(t[3]) >= 1 && Number(t[3]) <= 31 ? `${t[1]}-${t[2]}-${t[3]}` : "";
}
function Sm(e) {
	let t;
	try {
		t = JSON.parse(e);
	} catch {
		return {
			drafts: [],
			skipped: 0
		};
	}
	let n = t, r = Array.isArray(t) ? t : Array.isArray(n?.jsonArray) ? n.jsonArray : Array.isArray(n?.response?.items) ? n.response.items : [], i = [], a = 0;
	for (let e of r) {
		let t = (t) => typeof e?.[t] == "string" ? bm(e[t]) : "", n = t("pblancNm");
		if (!n) {
			a += 1;
			continue;
		}
		let r = t("trgetNm"), o = t("bsnsSumryCn").slice(0, 1200), s = t("hashtags"), c = _m(`${r}`, `${o}`, n), l = s.split(/[,#\s]+/).filter(Boolean), u = [...new Set(l.flatMap((e) => jp.includes(e) ? [e] : Pp(e)))];
		if (u.length > 0 && u.length <= 3) for (let e of u) c.regions.includes(e) || c.regions.push(e);
		let d = `${n} ${r} ${o}`;
		if (u.length <= 3) for (let e of l) e.length >= 3 && Fp(e) && d.includes(e) && !c.cities.includes(e) && c.cities.push(e);
		let f = /^\s*\[[^\]]{1,12}\]\s*([가-힣]{2,4}[시군구])\s/.exec(n);
		f && Fp(f[1]) && !c.cities.includes(f[1]) && c.cities.push(f[1]);
		for (let e of l) for (let [t, n] of gm) n.test(e) && !c.industries.includes(t) && !c.excludeIndustries.includes(t) && c.industries.push(t);
		if (c.withinYears === null) {
			let e = /(?:창업|업력)\s*(\d{1,2})\s*년\s*(?:이하|이내|미만)/.exec(s);
			e && (c.withinYears = Number(e[1]));
		}
		c = vm(c, t("jrsdInsttNm"));
		let p = t("pblancUrl"), m = /^https?:\/\//.test(p) ? p : p.startsWith("/") ? `https://www.bizinfo.go.kr${p}` : "", h = t("pldirSportRealmLclasCodeNm");
		i.push({
			title: n.slice(0, 200),
			agency: t("jrsdInsttNm").slice(0, 80),
			operator: t("excInsttNm").slice(0, 80),
			category: hm(n, "") === "etc" ? ym[h] ?? hm(n, `${r} ${o}`) : hm(n, ""),
			...pm(t("reqstBeginEndDe")),
			amountText: "",
			target: r.slice(0, 600),
			summary: o,
			url: m,
			rules: c,
			source: "bizinfo",
			...t("pblancId") ? { externalId: t("pblancId").slice(0, 40) } : {},
			...xm(t("creatPnttm")) ? { postedAt: xm(t("creatPnttm")) } : {}
		});
	}
	return {
		drafts: i,
		skipped: a
	};
}
function Cm(e) {
	if (!e) return null;
	let t = /^(\d{1,9})-(\d{0,12})$/.exec(e);
	if (!t) return null;
	let n = Number(t[1]), r = t[2] === "" ? kp : Number(t[2]);
	return r >= n ? {
		lo: n,
		hi: r
	} : null;
}
function wm(e) {
	let t = new URLSearchParams(e.startsWith("?") ? e.slice(1) : e), n = jp.includes(t.get("r") ?? "") ? t.get("r") : "", r = (t.get("k") ?? "").split(".").filter((e) => [
		"venture",
		"innobiz",
		"mainbiz",
		"lab",
		"women"
	].includes(e));
	return {
		name: (t.get("n") ?? "").slice(0, 40),
		sido: n,
		city: n ? (t.get("c") ?? "").slice(0, 10) : "",
		industry: (t.get("i") ?? "").slice(0, 30),
		years: Cm(t.get("y")),
		employees: Cm(t.get("e")),
		revenueM: Cm(t.get("m")),
		ceoAge: Cm(t.get("a")),
		female: t.get("f") === "1" || t.get("f") !== "0" && null,
		certs: r,
		certsKnown: t.has("k")
	};
}
[...Object.keys(Tp).map((e) => ({
	key: e,
	label: Tp[e]
}))];
//#endregion
//#region src/services/grants/grantProfile.ts
function Tm(e, t) {
	let n = F(e, "researchLab").trim(), r = n && !/^(없음|아니오|아니요|미보유|해당\s*없음|-)$/.test(n) ? /전담/.test(n) ? "연구개발전담" : "연구소" : "", i = [F(e, "certifications"), r].join(" "), a = [], o = /* @__PURE__ */ new Set();
	for (let [n, r] of Ei(e)) {
		if (!n.startsWith("cf:") || !String(r).trim()) continue;
		let e = n.slice(3), i = Rp(e);
		if (!i.length) continue;
		let s = /(\d{4}-\d{2}-\d{2})\s*까지/.exec(String(r))?.[1];
		s && s < t ? i.forEach((e) => o.add(e)) : a.push(e);
	}
	let s = new Set(Rp(a.join(" ")));
	return {
		certs: [.../* @__PURE__ */ new Set([...Rp(i), ...s])].filter((e) => !o.has(e) || s.has(e)),
		known: i.trim() !== "" || a.length > 0 || o.size > 0,
		expired: [...o].filter((e) => !s.has(e))
	};
}
function Em(e, t, n) {
	let r = /^(\d{4})\D?(\d{1,2})\D?(\d{1,2})/.exec((e ?? "").trim());
	if (!r) return {};
	let i = (e) => e.toISOString().slice(0, 10), a = new Date(Date.UTC(Number(r[1]) + n + 1, Number(r[2]) - 1, Number(r[3])));
	for (let r = -2; r <= 2; r++) {
		let o = new Date(a.getTime() + r * 864e5), s = /* @__PURE__ */ new Date(o.getTime() - 864e5);
		if (cm(e, i(o))?.fullYears === n + 1 && cm(e, i(s))?.fullYears === n) return i(o) > t ? { yearsNextOn: i(o) } : {};
	}
	return {};
}
function Dm(e, t) {
	let { sido: n, city: r, sidoAlt: i } = Ip(e.businessAddress ?? ""), a = [
		e.industry,
		e.businessCategory,
		e.businessItem
	].map((e) => (e ?? "").trim()).filter(Boolean).join(" · "), o = e.establishedAt ? cm(e.establishedAt, t) : null, s = Ti(e.employeeCount ?? ""), c = bi(F(e, "revenue")), l = c === null ? typeof e.sales?.revenueM == "number" ? e.sales.revenueM : null : Math.round(c / 1e6), u = e.representativeBirth ? sm(e.representativeBirth, t) : typeof e.sales?.ceoAge == "number" ? e.sales.ceoAge : null, d = Tm(e, t), f = {
		name: e.companyName,
		sido: n,
		...i ? { sidoAlt: i } : {},
		city: r,
		industry: a,
		years: o ? Ap(o.fullYears) : null,
		...o ? Em(e.establishedAt, t, o.fullYears) : {},
		employees: s === null ? null : Ap(s),
		revenueM: l !== null && l >= 0 ? Ap(l) : null,
		ceoAge: u === null ? null : Ap(u),
		female: e.representativeGender === "female" || e.representativeGender !== "male" && null,
		certs: d.certs,
		certsKnown: d.known
	}, p = e.sales?.grantQuery;
	if (p) {
		let e = wm(p);
		!f.sido && e.sido && (f.sido = e.sido, f.city = e.city), f.industry ||= e.industry, f.years ??= e.years, f.employees ??= e.employees, f.revenueM ??= e.revenueM, f.ceoAge ??= e.ceoAge, f.female ??= e.female, !f.certsKnown && e.certsKnown && (f.certs = e.certs, f.certsKnown = !0);
	}
	return f;
}
function Om(e) {
	let t = [];
	return e.sido || t.push("회사 주소"), e.industry || t.push("업종"), e.years || t.push("설립일"), e.employees || t.push("직원 수"), e.revenueM || t.push("매출"), t;
}
//#endregion
//#region src/certification/ui/certNav.ts
function km(e, t) {
	return `/tools/cert-os/${e}${t ? `?client=${t}` : ""}`;
}
//#endregion
//#region src/services/grants/grantWhatIf.ts
var Am = {
	venture: {
		label: "벤처기업 확인을 받으면",
		renew: "벤처기업 확인을 다시 받으면",
		short: "벤처 확인",
		section: "venture"
	},
	innobiz: {
		label: "이노비즈 인증을 받으면",
		renew: "이노비즈 인증을 다시 받으면",
		short: "이노비즈",
		section: "innobiz"
	},
	mainbiz: {
		label: "메인비즈 인증을 받으면",
		renew: "메인비즈 인증을 다시 받으면",
		short: "메인비즈",
		section: "mainbiz"
	},
	lab: {
		label: "기업부설연구소(전담부서)를 세우면",
		renew: "연구소 인정을 다시 받으면",
		short: "연구소",
		section: "lab"
	},
	women: {
		label: "여성기업 확인을 받으면",
		renew: "여성기업 확인을 다시 받으면",
		short: "여성기업",
		section: null
	}
}, jm = /* @__PURE__ */ new Set(["certs", "employees"]);
function Mm(e, t, n, r = {}) {
	let i = /* @__PURE__ */ new Map(), a = r.clientId ?? null, o = new Set(r.expired ?? []), s = (e, t, n) => {
		let r = i.get(e) ?? {
			...t,
			gained: [],
			fit: 0
		};
		r.gained.some((e) => e.notice.id === n.notice.id) || (r.gained.push(n), n.verdict === "fit" && (r.fit += 1)), i.set(e, r);
	};
	for (let r of e) {
		let e = Wp(r, n);
		if (e.state === "closed" || e.state === "upcoming") continue;
		let i = nm(r, t, n, e);
		if (i.verdict !== "no") continue;
		let c = i.reasons.filter((e) => e.state === "no");
		if (!(c.length !== 1 || !jm.has(c[0].key))) if (c[0].key === "certs") for (let i of r.rules.certs) {
			if (t.certs.includes(i) || i === "women" && t.female === !1) continue;
			let c = nm(r, {
				...t,
				certs: [...t.certs, i],
				certsKnown: !0
			}, n, e);
			if (c.verdict === "no") continue;
			let l = Am[i], u = o.has(i);
			s(`cert:${i}`, {
				key: `cert:${i}`,
				label: u ? l.renew : l.label,
				short: l.short,
				renew: u,
				next: l.section ? {
					label: `기업인증 › ${Ep[i]}에서 준비`,
					href: km(l.section, a)
				} : null
			}, c);
		}
		else {
			let i = r.rules.minEmployees;
			if (i === null || !t.employees || t.employees.hi >= i) continue;
			let o = nm(r, {
				...t,
				employees: Ap(i)
			}, n, e);
			if (o.verdict === "no") continue;
			let c = i - t.employees.hi;
			s(`employees:${i}`, {
				key: `employees:${i}`,
				label: `직원이 ${i}명이 되면(지금보다 ${c}명 더)`,
				short: `직원 ${i}명`,
				renew: !1,
				next: a ? {
					label: "채용하면 받는 고용지원금 함께 보기",
					href: `/tools/employment/diagnosis?client=${encodeURIComponent(a)}&preset=emp-youth`
				} : null
			}, o);
		}
	}
	let c = [...i.values()];
	for (let e of c) e.gained.sort((e, t) => im(e.verdict) - im(t.verdict) || Gp(e.deadline) - Gp(t.deadline) || e.notice.title.localeCompare(t.notice.title));
	return c.sort((e, t) => t.gained.length - e.gained.length || t.fit - e.fit || e.key.localeCompare(t.key));
}
function Nm(e, t = 3) {
	return e.slice(0, t).map((e) => `${e.short} +${e.gained.length}`).join(" · ");
}
//#endregion
//#region src/tools/policyFunding/types.ts
function Pm(e) {
	return e >= 70 ? "높음" : e >= 50 ? "보통" : "낮음";
}
var Fm = {
	낮음: 0,
	보통: 1,
	높음: 2
};
function Im(e, t) {
	return Fm[e] <= Fm[t] ? e : t;
}
var Lm = [
	"1년 미만",
	"1~3년",
	"3~7년",
	"7년 이상"
], Rm = [
	"1억 미만",
	"1~5억",
	"5~10억",
	"10~30억",
	"30억 이상"
], zm = [
	"0명",
	"1~4명",
	"5~9명",
	"10명 이상"
], Bm = [
	"우수",
	"보통",
	"낮음",
	"알 수 없음"
], Vm = {
	meta: {
		title: "기관별 판단 기준",
		source: "김팀장 정책자금 전자책 PART 1 + 부록 승인 케이스 패턴",
		description: "각 기관을 '왜 이 기관이 맞는가' 관점에서 구조화. 적합 체급·업종·자금목적·유리/불리 조건·먼저 볼지/병행 여부·상담 멘트를 포함. diagnosis.ts의 기관 스코어링을 강화하기 위한 규칙 소스."
	},
	agencies: [
		{
			key: "semas",
			name: "소상공인시장진흥공단",
			aliases: ["소진공", "소공인"],
			tier: "소상공인(소규모) 중심 — 상시근로자 수·매출 소상공인 기준",
			suitableFor: [
				"소상공인 규모(직원 소수·매출 소액~중소)",
				"운영자금이 급한 자영업·소매·음식·서비스",
				"저신용이라도 소상공인 특화·특례 자금 대상"
			],
			notSuitableFor: ["상시근로자·매출이 소상공인 기준을 크게 초과하는 기업", "고액 시설투자만 필요한 중견 규모"],
			mainPurposes: [
				"운전자금",
				"성장촉진자금",
				"저신용자금(신용취약소상공인)",
				"고금리 대환",
				"재도전",
				"은행 대출 이자 지원",
				"시설자금"
			],
			favorableIndustries: [
				"음식·외식",
				"카페",
				"도소매",
				"서비스업",
				"미용",
				"편의점",
				"1인 사업장"
			],
			unfavorableConditions: [
				"세금 체납·4대보험 미납",
				"보증 한도 소진",
				"상시근로자 기준 초과"
			],
			checkDocuments: [
				"사업자등록증",
				"부가세과세표준증명",
				"매출 증빙",
				"임대차계약서",
				"4대보험 가입자명부",
				"자금사용계획서"
			],
			order: "대부분의 소상공인에게 1순위(먼저)",
			mode: "단독 또는 지역신보·미소금융과 병행",
			consultingScript: "대표님 규모라면 소진공 정책자금이 가장 접근성이 좋습니다. 다만 상시근로자 수와 매출이 소상공인 기준에 맞는지 먼저 확인하고, 특화·특례 자금까지 함께 찾아보겠습니다.",
			cautions: [
				"예산 소진이 빠르니 신청 시기가 중요",
				"소상공인 기준(업종별 상시근로자 수) 확인 필수",
				"한도가 소액 위주라 필요 시 지역신보 병행"
			]
		},
		{
			key: "regional",
			name: "지역신용보증재단",
			aliases: [
				"지역신보",
				"재단",
				"신용보증재단"
			],
			tier: "소상공인·저신용 소액 보증 중심",
			suitableFor: [
				"저신용·소상공인",
				"소진공 한도가 부족할 때 추가 보증",
				"특례보증·한시 특례자금 대상",
				"고금리 대환이 급한 자영업"
			],
			notSuitableFor: ["규모가 커진 중소기업(신보/기보가 더 적합)", "고액 단독 보증 필요 기업"],
			mainPurposes: [
				"운전자금",
				"특례보증(고금리 대환)",
				"저신용자금",
				"긴급자금"
			],
			favorableIndustries: [
				"음식·외식",
				"카페",
				"미용·서비스",
				"소매",
				"1인·영세 사업장"
			],
			unfavorableConditions: [
				"보증 한도 소진",
				"세금 체납",
				"지역 재단별 상품 제한"
			],
			checkDocuments: [
				"사업자등록증",
				"매출 증빙",
				"임대차계약서",
				"신용정보(연체·대부업 이력)",
				"기존 보증 잔액 확인"
			],
			order: "소진공과 함께 1~2순위(병행)",
			mode: "소진공·미소금융과 병행 조달에 특히 강함",
			consultingScript: "신용이 걱정되시더라도 지역재단에는 저신용·소상공인 대상 특례 상품이 있습니다. 관할 재단 상품을 확인해 소진공과 함께 병행 조달하는 전략을 잡겠습니다.",
			cautions: [
				"지역 재단별 상품·한도 차이가 큼(관할 재단 확인)",
				"소액 위주",
				"대부업 이력은 선정리 권장"
			]
		},
		{
			key: "kodit",
			name: "신용보증기금",
			aliases: ["신보"],
			tier: "중소기업·중견 규모 — 소상공인 기관 한도가 부족할 때 상향 창구",
			suitableFor: [
				"매출·업력이 소상공인 기준을 넘어선 성장 기업",
				"고신용·장업력 증액 심사",
				"매출 성장세가 뚜렷한 기업",
				"고액 운전자금 필요 기업"
			],
			notSuitableFor: ["창업 극초기·매출 증빙 부족", "심각한 저신용·다중 연체"],
			mainPurposes: [
				"운전자금(고액)",
				"보증부 대출",
				"시설자금"
			],
			favorableIndustries: [
				"도소매(성장세)",
				"제조",
				"식자재·유통",
				"서비스(매출 규모 큼)"
			],
			unfavorableConditions: [
				"재무제표 오류(부결 사유)",
				"세금 체납",
				"기존 보증 한도 과다"
			],
			checkDocuments: [
				"재무제표(정확성 필수)",
				"부가세과세표준증명",
				"매출 추이 자료",
				"납세증명",
				"기존 보증·대출 내역"
			],
			order: "규모가 커지면 우선(소진공 한도 부족 시 상향)",
			mode: "소진공·중진공과 병행(한도 극대화)",
			consultingScript: "연 매출과 성장세를 보면 소상공인 기관만으로는 한도가 아쉽습니다. 신보는 '연 매출의 약 1/6' 보증 공식을 쓰니, 재무제표를 정확히 정리해 체급에 맞는 한도를 노려보겠습니다.",
			cautions: [
				"재무제표 오류가 가장 흔한 부결 원인 — 반드시 사전 점검",
				"기존 대출 한도가 많으면 추가 보증 제한",
				"매출 대비 보증 공식 이해 필요"
			]
		},
		{
			key: "kibo",
			name: "기술보증기금",
			aliases: ["기보"],
			tier: "기술기업 — 매출보다 기술력·성장성 평가",
			suitableFor: [
				"기술력·특허·부설연구소 보유",
				"벤처·이노비즈 기업",
				"매출은 작아도 성장성 있는 스타트업",
				"시설투자·기술사업화 자금 필요"
			],
			notSuitableFor: ["기술 요소가 없는 단순 도소매·음식업", "기술평가 근거 자료 부재 기업"],
			mainPurposes: [
				"기술평가 기반 보증",
				"시설자금",
				"운전자금",
				"창업자금(기술창업)"
			],
			favorableIndustries: [
				"제조",
				"IT·플랫폼",
				"바이오",
				"지식서비스",
				"R&D 기반"
			],
			unfavorableConditions: [
				"기술 강점 부재",
				"심각한 저신용",
				"임원 등재 구조 문제(대출 제한 임원)"
			],
			checkDocuments: [
				"특허·인증서",
				"기술 관련 증빙",
				"부설연구소 인정서",
				"매출·기술 연결 자료",
				"사업계획서(기술 중심)"
			],
			order: "기술기업이면 우선(먼저)",
			mode: "중진공과 병행(기술기업 조합)",
			consultingScript: "대표님은 기술력·특허가 있으니 매출보다 기술평가로 승부하는 기보가 유리합니다. 기술과 매출의 연결고리를 자료로 정리하면 평가 등급과 한도가 함께 올라갑니다.",
			cautions: [
				"기술평가가 필수 — 기술·매출 연결 자료 준비",
				"기술 강점 없으면 우선순위를 낮출 것",
				"감사·임원 등재 구조로 심사 거절될 수 있음(사례 있음)"
			]
		},
		{
			key: "kosme",
			name: "중소벤처기업진흥공단",
			aliases: ["중진공"],
			tier: "성장 중소기업·제조 — 직접대출(저리)",
			suitableFor: [
				"제조업·시설투자",
				"청년창업(청년전용자금)",
				"성장성·고용창출 기업",
				"특화자금 대상(업종·상황 맞춤)"
			],
			notSuitableFor: ["단순 소매·음식업 소상공인", "사업계획서 완성도가 낮은 기업"],
			mainPurposes: [
				"시설자금(직접대출)",
				"창업자금(청년)",
				"운전자금",
				"특화자금"
			],
			favorableIndustries: [
				"제조",
				"기술기업",
				"물류·운송(성장)",
				"농업법인(특화)",
				"대규모 시설투자"
			],
			unfavorableConditions: [
				"예산 소진 시기",
				"사업계획서 부실",
				"저신용"
			],
			checkDocuments: [
				"사업계획서(핵심)",
				"재무제표",
				"설비 견적·투자계획",
				"고용 증빙",
				"기술·특허 자료"
			],
			order: "제조·시설·청년창업이면 우선(먼저), 예산 시기 중요",
			mode: "신보·기보와 병행(운전+시설 분리 접근)",
			consultingScript: "제조·시설투자에는 중진공 직접대출이 금리에서 가장 유리합니다. 다만 예산 소진이 빠르고 사업계획서 완성도가 관건이라, 접수 시기와 계획서를 함께 설계하겠습니다.",
			cautions: [
				"예산 소진이 빨라 신청 시기 관리",
				"사업계획서·실사 대비 완성도가 결과를 좌우",
				"청년창업자금은 매출 0원도 최대 한도 가능(경력 기반)"
			]
		},
		{
			key: "misaeng",
			name: "미소금융",
			aliases: ["미소금융재단", "미소재단"],
			tier: "초저신용·1금융권 차단 계층의 진입 창구",
			suitableFor: [
				"초저신용(300~600점대)",
				"1금융권 차단 자영업",
				"카드론·고금리 선정리가 급한 창업 초기"
			],
			notSuitableFor: ["정상 신용·중견 규모 기업(더 큰 기관이 유리)"],
			mainPurposes: ["소액 운전자금", "고금리 부채 정리 진입 자금"],
			favorableIndustries: ["영세 자영업", "창업 초기 소상공인"],
			unfavorableConditions: ["고액 필요 시 한도 부족"],
			checkDocuments: [
				"신용정보",
				"카드론·대부업 내역",
				"사업자등록증",
				"매출 증빙(소액)"
			],
			order: "가장 먼저(고금리 정리·징검다리)",
			mode: "지역신보·소진공으로 이어지는 단계 접근의 출발점",
			consultingScript: "지금 신용으로는 큰 기관이 어렵지만, 미소금융으로 급한 고금리부터 정리하고 성실 상환 실적을 쌓으면 다음 기관으로 가는 징검다리가 됩니다.",
			cautions: [
				"한도가 소액(1,000만 원 단위)",
				"성실 상환 시 한도 2배 확장 가능(사례)",
				"고금리 정리 → 다음 자금의 문을 여는 용도로 활용"
			]
		},
		{
			key: "growth-guarantee",
			name: "성장촉진 보증대출",
			aliases: ["성장촉진 보증"],
			tier: "소상공인 성장·설비 개선 보증",
			suitableFor: ["설비 교체·회전율 개선이 핵심인 음식·미용업", "매출 성장 여력이 있는 소상공인"],
			notSuitableFor: ["설비 개선 논리가 없는 단순 운영자금"],
			mainPurposes: ["설비 투자", "회전율·생산성 개선"],
			favorableIndustries: [
				"음식점",
				"미용실",
				"카페"
			],
			unfavorableConditions: ["세금 체납", "매출 개선 논리 부재"],
			checkDocuments: [
				"설비 견적",
				"매출 시뮬레이션",
				"매출 증빙"
			],
			order: "설비 개선 니즈면 우선 검토",
			mode: "단독 또는 소진공 병행",
			consultingScript: "장비를 바꾸면 회전율이 오른다는 걸 숫자로 보여주면, 성장촉진 보증대출로 설비 자금을 만들 수 있습니다.",
			cautions: ["설비 투자 후 매출 변화 시뮬레이션이 핵심 근거"]
		},
		{
			key: "local-tourism-fund",
			name: "지자체 관광진흥기금",
			aliases: ["관광진흥기금"],
			tier: "숙박·관광업 시설/리모델링 자금",
			suitableFor: ["숙박업 리모델링·시설 교체", "관광 관련 사업"],
			notSuitableFor: ["관광·숙박과 무관한 업종"],
			mainPurposes: ["리모델링·시설자금"],
			favorableIndustries: ["숙박업", "관광"],
			unfavorableConditions: ["지자체별 예산·요건 제한"],
			checkDocuments: [
				"시설 견적",
				"사업장 자료",
				"관광사업 등록"
			],
			order: "숙박업이면 중앙 자금보다 먼저 확인",
			mode: "단독 또는 중진공 시설자금 병행",
			consultingScript: "숙박업 리모델링은 중앙 정부 자금보다 지자체 관광진흥기금이 금리에서 더 유리할 수 있으니 먼저 확인하겠습니다.",
			cautions: ["지자체별 예산·공고 시기 확인"]
		},
		{
			key: "gov-rnd",
			name: "정부 R&D 무상 지원금",
			aliases: ["정부 R&D", "R&D 과제"],
			tier: "기술개발 무상지원(상환 없음)",
			suitableFor: ["기술 개발·실험 장비 필요 기업", "바이오·IT·제조 R&D"],
			notSuitableFor: ["기술 개발 요소가 없는 일반 업종"],
			mainPurposes: ["R&D·기술개발", "장비 도입(무상)"],
			favorableIndustries: [
				"바이오",
				"IT",
				"제조(기술)"
			],
			unfavorableConditions: ["기술성·사업성 입증 부족", "정산·수행 역량 부족"],
			checkDocuments: [
				"기술개발계획서",
				"특허·논문·기술자료",
				"연구인력 현황"
			],
			order: "기술기업이면 대출보다 먼저 확인",
			mode: "정책자금(융자)와 병행 가능",
			consultingScript: "기술 개발 장비라면 갚아야 하는 대출보다 정부 R&D 무상 지원금을 먼저 확인하는 게 유리합니다.",
			cautions: ["경쟁·심사·정산이 까다로움", "기술력 중심 서류 준비 필요"]
		}
	],
	selectionRules: [
		{
			condition: "매출 7억 이상 · 업력 5년 이상 · 신용 우수이고 소상공인 기관 한도가 부족",
			recommend: "신용보증기금 우선 검토(체급 상향)",
			note: "소진공만 보면 오히려 손해일 수 있음"
		},
		{
			condition: "제조업 · 기술력 · 특허 · 연구소 · 시설투자 목적",
			recommend: "기술보증기금/중소벤처기업진흥공단 우선 검토",
			note: "매출보다 기술·시설 논리로 접근"
		},
		{
			condition: "저신용 · 카드론/2금융권 과다 · 창업 초기",
			recommend: "미소금융 → 지역신보 → 소진공 단계 접근",
			note: "고금리부터 정리하고 순서를 잡는다"
		},
		{
			condition: "숙박업 리모델링",
			recommend: "지자체 관광진흥기금 먼저 확인",
			note: "중앙 정부 자금보다 유리할 수 있음"
		},
		{
			condition: "기술개발·장비(상환 부담 회피)",
			recommend: "정부 R&D 무상 지원금 우선",
			note: "대출 대신 무상 트랙"
		},
		{
			condition: "한 기관에서 강력 거절",
			recommend: "관할 변경·타 기관 전환(신보↔기보↔중진공)",
			note: "거절 원인이 기관·구조 문제일 수 있음"
		}
	]
}, Hm = {
	meta: {
		title: "정책자금 업종별 승인 케이스 데이터베이스",
		source: "김팀장 정책자금 전자책 PART 1 보너스 자료 — 업종별 승인 케이스 DB (p.126~133, 미래경영지원센터)",
		description: "전자책 부록의 현장 수집 승인 사례를 하나도 빠짐없이 구조화한 데이터. 숫자 자체보다 '어떤 상황에서 어떤 기관과 논리로 자금이 만들어졌는가'의 패턴 학습용.",
		disclaimer: "개별 기업 보호를 위해 업종·지역·금액·업력 등 일부 정보는 유사 범위로 재구성됨. 같은 업종이라도 업력·신용·체납·기대출·매출흐름·사업장 실체·자금목적에 따라 결과가 달라짐. 정답지가 아닌 참고 지도.",
		totalCases: 64,
		categories: [
			{
				name: "요식업·프랜차이즈 & 카페·디저트",
				count: 14
			},
			{
				name: "온라인 쇼핑몰·유통업",
				count: 6
			},
			{
				name: "제조업·시설투자",
				count: 16
			},
			{
				name: "뷰티·미용·서비스업",
				count: 6
			},
			{
				name: "숙박업",
				count: 3
			},
			{
				name: "IT·스타트업",
				count: 2
			},
			{
				name: "편의점·프랜차이즈",
				count: 3
			},
			{
				name: "인테리어·건설·운수업",
				count: 4
			},
			{
				name: "식자재·도매·기타",
				count: 4
			},
			{
				name: "저신용·고금리·특수 상황",
				count: 6
			}
		],
		commonPatterns: [
			"처음부터 큰 기관만 노리지 않고 내 상황에 맞는 기관부터 순서를 잡는다.",
			"자금 목적을 '돈이 필요하다'가 아니라 '이 돈으로 이렇게 바뀐다'를 숫자로 설명한다.",
			"체납·기대출·재무제표 문제를 숨기지 않고 먼저 해결하고 신청한다.",
			"사업계획서에서 '왜 지금 이 돈이 필요한지'를 심사기관 언어로 명확히 보여준다.",
			"거절당해도 원인을 파악하고 재도전한다."
		],
		schemaFields: [
			"id",
			"title",
			"industry",
			"industryCategory",
			"businessAge",
			"revenue",
			"creditStatus",
			"debtStatus",
			"employees",
			"fundingPurpose",
			"institutions",
			"approvedAmount",
			"situation",
			"strategy",
			"keyPoint",
			"risk",
			"lesson",
			"upsellOpportunity",
			"sourceNote",
			"searchTags"
		],
		industryCategoryVocabulary: [
			"제조",
			"도소매",
			"음식/외식",
			"서비스",
			"IT/지식서비스",
			"건설/기타"
		],
		coreAgencies: [
			"기술보증기금",
			"미소금융",
			"소상공인시장진흥공단",
			"신용보증기금",
			"중소벤처기업진흥공단",
			"지역신용보증재단"
		],
		validationNote: "검증 단계에서 institutions 표기 통일(미소금융재단→미소금융, 정부 R&D→정부 R&D 무상 지원금, 비특정 기관/비특정 다수 기관), industryCategory·searchTags 필드 추가. 서사(situation/strategy 등) 원문은 보존."
	},
	cases: [
		{
			id: "case-001",
			title: "창업 3개월 차 분식업",
			industry: "요식업/분식",
			industryCategory: "음식/외식",
			businessAge: "3개월",
			revenue: null,
			creditStatus: "600점대",
			debtStatus: "초기 인테리어 대출 + 카드론 이자 겹침(현금흐름 악화)",
			employees: null,
			fundingPurpose: "카드론 정리 후 원재료 선결제 구조 확보(운전자금)",
			institutions: ["미소금융", "지역신용보증재단"],
			approvedAmount: "총 3,000만 원 (미소금융 1,000 + 지역신보 2,000)",
			situation: "초기 인테리어 대출과 카드론 이자가 겹쳐 현금흐름 악화, 신용 600점대.",
			strategy: "미소금융으로 카드론을 먼저 정리한 뒤 지역신보 보증으로 원재료 선결제 구조 확보.",
			keyPoint: "작은 기관(미소금융)부터 순서를 잡아 고금리부터 정리.",
			risk: "업력 3개월·저신용으로 일반 심사 접근 불가.",
			lesson: "업력이 짧고 신용이 낮아도, 작은 기관부터 순서를 잡으면 길이 열립니다.",
			upsellOpportunity: "성실 상환 후 6~12개월 뒤 한도 확장·소진공 재접촉",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"음식/외식",
				"미소금융",
				"지역신용보증재단",
				"운전자금",
				"창업초기",
				"고금리대환",
				"카드론",
				"저신용",
				"순차조달",
				"병행조달"
			]
		},
		{
			id: "case-002",
			title: "4년 차 프랜차이즈 음식점",
			industry: "요식업/프랜차이즈",
			industryCategory: "음식/외식",
			businessAge: "4년",
			revenue: null,
			creditStatus: null,
			debtStatus: "고금리 카드 대출 부담",
			employees: null,
			fundingPurpose: "운영비 확보 + 고금리 대환(운전자금)",
			institutions: ["소상공인시장진흥공단", "지역신용보증재단"],
			approvedAmount: "총 7,000만 원 (소진공 5,000 + 지역신보 2,000)",
			situation: "배달 수수료·광고비 과중으로 수익성 악화, 고금리 카드 대출 부담.",
			strategy: "소진공으로 운영비 확보 + 지역신보 특례보증으로 고금리 대환. '고정비를 이렇게 줄이겠다'는 숫자로 설득.",
			keyPoint: "수익 구조 개선 계획을 숫자로 제시해 심사위원을 움직임.",
			risk: "배달 수수료·광고비 과중으로 수익성 악화.",
			lesson: "수익 구조 개선 계획을 숫자로 보여주면 심사 결과가 달라집니다.",
			upsellOpportunity: "고정비 절감 컨설팅 · 재접촉 시 추가 운전자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"음식/외식",
				"소상공인시장진흥공단",
				"지역신용보증재단",
				"운전자금",
				"고금리대환",
				"특례자금",
				"병행조달"
			]
		},
		{
			id: "case-003",
			title: "3년 차 치킨·튀김 전문점",
			industry: "요식업",
			industryCategory: "음식/외식",
			businessAge: "3년",
			revenue: null,
			creditStatus: null,
			debtStatus: null,
			employees: null,
			fundingPurpose: "주방 설비 추가(시설자금)",
			institutions: ["성장촉진 보증대출"],
			approvedAmount: "7,000만 원",
			situation: "배달 주문이 넘치는데 주방 설비 부족으로 주문 거절 반복.",
			strategy: "'기계만 추가하면 월 매출이 이만큼 오른다'는 인과관계를 수치로 제시.",
			keyPoint: "현재 매출이 아니라 놓치고 있는 기회 손실을 수치로 설명.",
			risk: "설비 부족으로 인한 기회 손실.",
			lesson: "현재 매출보다 놓치고 있는 기회 손실을 설명하는 것이 핵심입니다.",
			upsellOpportunity: "설비 투자 후 매출 증가 시 추가 시설·운전자금 재접촉",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"음식/외식",
				"성장촉진 보증대출",
				"시설자금",
				"재도전"
			]
		},
		{
			id: "case-004",
			title: "3년 차 일반 음식점",
			industry: "요식업",
			industryCategory: "음식/외식",
			businessAge: "3년",
			revenue: null,
			creditStatus: null,
			debtStatus: null,
			employees: null,
			fundingPurpose: "조리 설비 교체·포장 라인 확장(시설자금)",
			institutions: ["성장촉진 보증대출"],
			approvedAmount: "6,000만 원",
			situation: "피크타임에 주방 설비 노후화로 테이블 회전율 한계.",
			strategy: "조리 설비 교체 + 포장 라인 확장. '회전율 개선'이라는 숫자로 사업성 증명.",
			keyPoint: "설비 투자 후 매출 변화를 시뮬레이션으로 제시.",
			risk: "설비 노후화로 회전율 한계.",
			lesson: "설비 투자 후 매출 변화를 시뮬레이션으로 보여주면 설득력이 높아집니다.",
			upsellOpportunity: "포장·배달 확장 후 추가 운전자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"음식/외식",
				"성장촉진 보증대출",
				"시설자금"
			]
		},
		{
			id: "case-005",
			title: "7년 차 음식점 (고신용)",
			industry: "요식업",
			industryCategory: "음식/외식",
			businessAge: "7년",
			revenue: "연 매출 9억 원대",
			creditStatus: "고신용",
			debtStatus: null,
			employees: null,
			fundingPurpose: "규모에 맞는 대형 기관 보증(운전자금)",
			institutions: ["신용보증기금"],
			approvedAmount: "2억 원",
			situation: "연 매출 9억 원대로 소상공인 기관이 아닌 더 큰 기관이 필요한 규모.",
			strategy: "신보의 '연 매출 6분의 1 보증 공식'을 정확히 적용, 기업 체급에 맞는 기관 선택.",
			keyPoint: "기업 규모에 맞춰 소진공이 아닌 신보로 기관 전환.",
			risk: "규모가 커져 소상공인 기관 한도로는 부족.",
			lesson: "기업 규모가 커지면 기관도 바꿔야 합니다. 소진공만 보는 것이 오히려 손해일 수 있습니다.",
			upsellOpportunity: "법인전환·절세 컨설팅 검토",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"음식/외식",
				"신용보증기금",
				"운전자금",
				"기관전환"
			]
		},
		{
			id: "case-006",
			title: "5년 차 음식점 (서빙 자동화 활용)",
			industry: "요식업",
			industryCategory: "음식/외식",
			businessAge: "5년",
			revenue: "연 매출 10억 이상",
			creditStatus: "우수",
			debtStatus: "기대출 5억",
			employees: null,
			fundingPurpose: "서빙 자동화 기기 도입(혁신성장촉진자금)",
			institutions: ["소상공인시장진흥공단"],
			approvedAmount: "소진공 혁신성장촉진자금 8,000만 원",
			situation: "연 매출 10억 이상, 신용 우수하나 기대출 5억, 서빙 자동화 기기 도입 중.",
			strategy: "자동화 기기 도입 업체를 우대하는 혁신성장촉진자금을 타겟, 일반 자금보다 한도·금리 모두 유리.",
			keyPoint: "자동화 기기 도입 이력을 우대 자금 요건에 연결.",
			risk: "기대출 5억으로 일반 자금 한도 제약.",
			lesson: "자동화 기기를 도입했다면 혁신성장 자금을 먼저 확인하세요.",
			upsellOpportunity: "매출 10억+ 법인전환·절세, 추가 시설자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"음식/외식",
				"소상공인시장진흥공단",
				"시설자금",
				"기대출과다",
				"매출성장"
			]
		},
		{
			id: "case-007",
			title: "3년 차 카페 (테이블 오더 활용)",
			industry: "카페",
			industryCategory: "음식/외식",
			businessAge: "3년",
			revenue: "연 매출 3억 8,000만 원",
			creditStatus: "보통",
			debtStatus: "2금융권 기대출 1억 2,000만 원",
			employees: null,
			fundingPurpose: "운전자금·추가 조달",
			institutions: ["소상공인시장진흥공단", "지역신용보증재단"],
			approvedAmount: "총 1억 1,000만 원 (소진공 7,000 + 지역신보 4,000)",
			situation: "연 매출 3억 8,000만 원, 2금융권 기대출 1억 2,000만 원, 테이블 오더 운영 중.",
			strategy: "테이블 오더 이력을 소진공 자금 요건에 적극 활용, 신보 대신 지역신보로 추가 조달.",
			keyPoint: "테이블 오더 도입 이력으로 자금 요건 충족.",
			risk: "2금융권 기대출 1억 2,000만 원.",
			lesson: "테이블 오더 하나가 자금 요건을 바꿀 수 있습니다.",
			upsellOpportunity: "2금융권 대환 컨설팅 · 재접촉 추가 자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"음식/외식",
				"소상공인시장진흥공단",
				"지역신용보증재단",
				"운전자금",
				"2금융권",
				"기대출과다",
				"병행조달"
			]
		},
		{
			id: "case-008",
			title: "6년 차 카페 (기대출 과다)",
			industry: "카페",
			industryCategory: "음식/외식",
			businessAge: "6년",
			revenue: "연 매출 4억",
			creditStatus: "보통",
			debtStatus: "기대출 1억 4,000만 원 과다",
			employees: null,
			fundingPurpose: "운전자금·시설자금",
			institutions: ["소상공인시장진흥공단", "중소벤처기업진흥공단"],
			approvedAmount: "총 1억 7,000만 원 (소진공 7,000 + 중진공 1억)",
			situation: "연 매출 4억, 기대출 1억 4,000만 원 과다, 온라인 병행 판매.",
			strategy: "소진공 먼저 승인 후 거절 사유 보완하며 중진공 재도전, 온라인 판매 이력을 확장성으로 어필.",
			keyPoint: "기관 순서 설계로 두 기관 동시 조달(순차 재도전).",
			risk: "기대출 1억 4,000만 원 과다.",
			lesson: "기대출이 많아도 순서를 잘 잡으면 두 기관에서 동시에 조달할 수 있습니다.",
			upsellOpportunity: "온라인 확장 관련 R&D·정부지원, 대환 컨설팅",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"음식/외식",
				"소상공인시장진흥공단",
				"중소벤처기업진흥공단",
				"운전자금",
				"시설자금",
				"기대출과다",
				"순차조달",
				"병행조달",
				"재도전"
			]
		},
		{
			id: "case-009",
			title: "창업 초기 카페 (매출 거의 없음)",
			industry: "카페",
			industryCategory: "음식/외식",
			businessAge: "7개월 미만",
			revenue: "매출 증빙 거의 없음(간이과세자)",
			creditStatus: "600~800점대",
			debtStatus: "카드론 3,700만 원",
			employees: null,
			fundingPurpose: "한시 특례자금(운전자금)",
			institutions: ["지역신용보증재단"],
			approvedAmount: "지역신보 특례 3,000만 원",
			situation: "창업 7개월 미만, 매출 증빙 거의 없는 간이과세자, 카드론 3,700만 원, 신용 600~800점대.",
			strategy: "일반 심사 대신 지역별·분기별 한시 특례자금을 발굴해 매칭.",
			keyPoint: "매출 없어도 한시 특례자금 경로를 발굴.",
			risk: "매출 증빙 거의 없음 + 카드론 과다.",
			lesson: "매출이 없어도 특례자금 경로가 있습니다. 타이밍과 기관 선택이 핵심입니다.",
			upsellOpportunity: "카드론 정리 후 성실상환·추가 자금 재접촉",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"음식/외식",
				"지역신용보증재단",
				"운전자금",
				"창업초기",
				"카드론",
				"저신용",
				"특례자금",
				"무매출"
			]
		},
		{
			id: "case-010",
			title: "7년 차 음식점 (2금융권 과다)",
			industry: "요식업",
			industryCategory: "음식/외식",
			businessAge: "7년",
			revenue: "연 매출 3억",
			creditStatus: "600점대",
			debtStatus: "캐피탈·저축은행 등 2금융권 과다, 은행권 완전 차단",
			employees: null,
			fundingPurpose: "공단 직접 대출(운전자금)",
			institutions: ["소상공인시장진흥공단", "지역신용보증재단"],
			approvedAmount: "총 8,000만 원 (소진공 3,000 + 지역신보 5,000)",
			situation: "연 매출 3억, 캐피탈·저축은행 등 2금융권 과다로 신용 600점대, 은행권 완전 차단.",
			strategy: "신청 시기와 기관 순서를 철저히 설계, 적절한 공단 직접 대출 타이밍 공략.",
			keyPoint: "신청 시기·기관 순서 설계로 은행 차단을 우회.",
			risk: "2금융권 과다 + 은행권 차단.",
			lesson: "2금융권 대출이 많아도 순서 설계로 돌파할 수 있습니다.",
			upsellOpportunity: "고금리 2금융권 대환, 신용관리 재접촉",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"음식/외식",
				"소상공인시장진흥공단",
				"지역신용보증재단",
				"운전자금",
				"고금리대환",
				"2금융권",
				"저신용",
				"순차조달",
				"병행조달"
			]
		},
		{
			id: "case-011",
			title: "창업 4개월 차 음식점 (저신용 + 카드론 과다)",
			industry: "요식업",
			industryCategory: "음식/외식",
			businessAge: "4개월",
			revenue: "월 매출 400~500만 원",
			creditStatus: "600~700점대",
			debtStatus: "카드론 6,000만 원",
			employees: null,
			fundingPurpose: "저신용자 특화 자금(운전자금)",
			institutions: ["비특정 다수 기관"],
			approvedAmount: "3개 기관 합산 5,500만 원",
			situation: "업력 4개월, 월 매출 400~500만 원, 카드론 6,000만 원, 신용 600~700점대.",
			strategy: "3개 기관 동시 조율, 부채비율·날짜 최적화, 저신용자 특화 자금 타이밍 확보.",
			keyPoint: "부채비율·신청일자 최적화 + 3개 기관 동시 조율.",
			risk: "업력 4개월·카드론 6,000만·저신용.",
			lesson: "혼자 갔다면 1,000만 원도 어려웠을 상황. 기관 조율 전략이 결과를 바꿉니다.",
			upsellOpportunity: "카드론 정리 후 신용관리·추가 자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"음식/외식",
				"운전자금",
				"창업초기",
				"카드론",
				"저신용",
				"기대출과다",
				"병행조달"
			]
		},
		{
			id: "case-012",
			title: "3년 차 음식점 (저신용 회복 직후)",
			industry: "요식업",
			industryCategory: "음식/외식",
			businessAge: "3년",
			revenue: null,
			creditStatus: "600점대(신용 회복 직후)",
			debtStatus: "기대출 0원",
			employees: null,
			fundingPurpose: "스마트 자금(운전자금)",
			institutions: ["지역신용보증재단", "소상공인시장진흥공단"],
			approvedAmount: "총 6,500만 원 (지역신보 1,500 + 소진공 5,000)",
			situation: "과거 장기 연체 신용 회복 막 완료, 신용 600점대, 기대출 0원.",
			strategy: "기대출이 없다는 점을 무기로 스마트 자금 요건 충족, 예상보다 훨씬 큰 금액 설계.",
			keyPoint: "무(無)기대출을 강점으로 전환.",
			risk: "신용 600점대, 회복 직후.",
			lesson: "기대출이 없다는 것도 강점입니다. 신용 회복 직후라도 전략적으로 접근하면 됩니다.",
			upsellOpportunity: "성실상환 후 한도 확장, 신용관리 컨설팅",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"음식/외식",
				"지역신용보증재단",
				"소상공인시장진흥공단",
				"운전자금",
				"저신용",
				"기대출과다",
				"기관전환",
				"병행조달"
			]
		},
		{
			id: "case-013",
			title: "3년 차 애견카페 (2금융권 다수 + 신용 바닥)",
			industry: "서비스/애견",
			industryCategory: "음식/외식",
			businessAge: "3년",
			revenue: "연 매출 4,000만 원",
			creditStatus: "600~700점대",
			debtStatus: "2금융권 6건(2,700만 원)",
			employees: null,
			fundingPurpose: "순차 조달(운전자금)",
			institutions: [
				"미소금융",
				"소상공인시장진흥공단",
				"지역신용보증재단"
			],
			approvedAmount: "총 4,500만 원 (미소재단 1,000 + 소진공 2,500 + 지역신보 1,000)",
			situation: "연 매출 4,000만 원, 신용 600~700점대, 2금융권 6건(2,700만 원), 개인회생 고민할 정도의 악조건.",
			strategy: "자금 순서 설계가 핵심, 3개 기관 순차 진행으로 깐깐한 요구 방어.",
			keyPoint: "3개 기관 순차 진행으로 악조건 방어.",
			risk: "저매출·저신용·2금융권 6건.",
			lesson: "최악의 조건에서도 순서를 잘 잡으면 총 4,500만 원이 가능합니다.",
			upsellOpportunity: "2금융권 정리·신용 회복 관리, 재접촉",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"음식/외식",
				"미소금융",
				"소상공인시장진흥공단",
				"지역신용보증재단",
				"운전자금",
				"2금융권",
				"저신용",
				"순차조달",
				"병행조달"
			]
		},
		{
			id: "case-014",
			title: "학원 6년 차",
			industry: "교육/학원",
			industryCategory: "서비스",
			businessAge: "6년",
			revenue: "연 매출 3~4억",
			creditStatus: null,
			debtStatus: "기대출이 매출의 3분의 1 이상",
			employees: null,
			fundingPurpose: "적합 기관 타겟팅(운전자금)",
			institutions: ["신용보증기금", "지역신용보증재단"],
			approvedAmount: "총 1억 5,000만 원 (신보 1억 + 지역신보 5,000)",
			situation: "연 매출 3~4억, 기대출이 매출의 3분의 1 이상, 단독 신청 시 원하는 한도 불가.",
			strategy: "학원업 특성과 매출 추이를 전략적으로 활용해 적합 기관 타겟팅.",
			keyPoint: "업종 특성을 강점으로 활용해 병행 조달.",
			risk: "기대출이 매출의 1/3 이상.",
			lesson: "업종 특성을 강점으로 활용하면 기대 이상의 한도를 받을 수 있습니다.",
			upsellOpportunity: "시설 확장 자금·추가 운전자금 재접촉",
			sourceNote: "부록 업종별 승인 케이스 DB — 요식업·프랜차이즈 & 카페·디저트 (p.127)",
			searchTags: [
				"서비스",
				"신용보증기금",
				"지역신용보증재단",
				"운전자금",
				"기대출과다",
				"병행조달"
			]
		},
		{
			id: "case-015",
			title: "1인 온라인 쇼핑몰 (창업 7개월 차)",
			industry: "온라인 쇼핑몰",
			industryCategory: "도소매",
			businessAge: "7개월",
			revenue: "월 매출 500만 원",
			creditStatus: "680점대",
			debtStatus: "광고비 과다 지출, 카드 결제일마다 연체 위기",
			employees: "1인",
			fundingPurpose: "수익 구조 개선(운전자금)",
			institutions: ["소상공인시장진흥공단", "지역신용보증재단"],
			approvedAmount: "총 2,500만 원 (소진공 1,500 + 지역신보 1,000)",
			situation: "월 매출 500만 원, 광고비 과다 지출로 남는 게 없고 카드 결제일마다 연체 위기, 신용 680점대.",
			strategy: "'광고를 이렇게 고쳐서 마진을 올리겠다'는 구체적 설득, 유료 광고→무료 노출 전략 전환.",
			keyPoint: "구체적 수익 개선 계획이 승인 열쇠.",
			risk: "월 매출 소규모, 광고비 과다.",
			lesson: "매출이 작아도 수익 구조 개선 계획을 구체적으로 보여주면 됩니다.",
			upsellOpportunity: "마케팅 효율화 컨설팅, 매출 증가 후 추가 자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 온라인 쇼핑몰·유통업 (p.128)",
			searchTags: [
				"도소매",
				"소상공인시장진흥공단",
				"지역신용보증재단",
				"운전자금",
				"창업초기",
				"1인사업장",
				"기관전환",
				"병행조달"
			]
		},
		{
			id: "case-016",
			title: "온라인 도소매 (창업 2년 차)",
			industry: "온라인 도소매",
			industryCategory: "도소매",
			businessAge: "2년",
			revenue: "월 매출 1,000만 원",
			creditStatus: "680점대",
			debtStatus: "카드 연체 위기 + 기존 대출 이자 이중 부담",
			employees: null,
			fundingPurpose: "고금리 정리 + 광고 구조 개선(운전자금)",
			institutions: ["미소금융", "소상공인시장진흥공단"],
			approvedAmount: "총 2,300만 원 (미소금융 800 + 소진공 1,500)",
			situation: "월 매출 1,000만 원, 카드 연체 위기 + 기존 대출 이자 이중 부담, 신용 680점대.",
			strategy: "미소금융으로 급한 고금리 카드 먼저 정리, 소진공 자금으로 광고 구조 개선 자금 확보.",
			keyPoint: "고금리 부채 선정리가 다음 자금의 문을 여는 열쇠.",
			risk: "카드 연체 위기 + 이중 이자 부담.",
			lesson: "고금리 부채를 먼저 정리하는 것이 다음 자금의 문을 여는 열쇠입니다.",
			upsellOpportunity: "매출 성장 시 법인전환·추가 자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 온라인 쇼핑몰·유통업 (p.128)",
			searchTags: [
				"도소매",
				"미소금융",
				"소상공인시장진흥공단",
				"운전자금",
				"창업초기",
				"고금리대환",
				"병행조달"
			]
		},
		{
			id: "case-017",
			title: "화장품 도소매 (창업 7년 차, 매출 대비 기대출 8배)",
			industry: "화장품 도소매",
			industryCategory: "도소매",
			businessAge: "7년",
			revenue: "연 매출 1억",
			creditStatus: "보통",
			debtStatus: "기대출 8억 (매출 대비 8배)",
			employees: null,
			fundingPurpose: "요건 맞춤 밀착 지원(운전자금)",
			institutions: ["지역신용보증재단"],
			approvedAmount: "지역신보 4,500만 원",
			situation: "연 매출 1억, 기대출 8억으로 매출 대비 부채 비율이 극단적으로 높은 최악 구조.",
			strategy: "지역별·자금별 요건에 맞춰 접수~현장 실사~은행 심사 전 과정 밀착 지원.",
			keyPoint: "요건에 맞는 기관·자금을 찾아 전 과정 밀착.",
			risk: "부채비율이 극단적으로 높음(매출 대비 8배).",
			lesson: "부채비율이 극단적으로 높아도 요건에 맞는 기관과 자금이 있습니다.",
			upsellOpportunity: "부채 구조조정·대환, 재무 정리 컨설팅",
			sourceNote: "부록 업종별 승인 케이스 DB — 온라인 쇼핑몰·유통업 (p.128)",
			searchTags: [
				"도소매",
				"지역신용보증재단",
				"운전자금",
				"창업초기",
				"기대출과다",
				"실사대응"
			]
		},
		{
			id: "case-018",
			title: "화장품 도소매 (매출 우상향)",
			industry: "화장품 도소매",
			industryCategory: "도소매",
			businessAge: "3년+",
			revenue: "1.5억→4.6억→5.5억 성장",
			creditStatus: "700점대",
			debtStatus: "기대출 총량이 연 매출과 거의 같은 수준",
			employees: null,
			fundingPurpose: "한도 극대화(운전자금)",
			institutions: ["소상공인시장진흥공단", "신용보증기금"],
			approvedAmount: "총 2억 원 (소진공 3,000 + 신보 1억 7,000)",
			situation: "3년간 매출 1.5억→4.6억→5.5억 꾸준히 성장, 기대출 총량이 연 매출과 거의 같은 수준, 신용 700점대.",
			strategy: "거절 가능 부분을 사전에 방어 스크립트로 준비, 두 기관 동시 진행 전략으로 한도 극대화.",
			keyPoint: "성장세를 무기로 사전 방어 스크립트 + 병행 진행.",
			risk: "기대출이 연 매출 수준.",
			lesson: "매출 성장세가 있다면 그것이 가장 강력한 무기입니다.",
			upsellOpportunity: "법인전환·절세, 매출 성장 R&D",
			sourceNote: "부록 업종별 승인 케이스 DB — 온라인 쇼핑몰·유통업 (p.128)",
			searchTags: [
				"도소매",
				"소상공인시장진흥공단",
				"신용보증기금",
				"운전자금",
				"저신용",
				"기대출과다",
				"매출성장",
				"병행조달",
				"재도전"
			]
		},
		{
			id: "case-019",
			title: "도소매업 (판매·임대 혼합, 업력 16년)",
			industry: "도소매",
			industryCategory: "도소매",
			businessAge: "16년",
			revenue: "꾸준한 매출 상승세",
			creditStatus: "우수",
			debtStatus: "개인 부채 포함 다수 차입",
			employees: null,
			fundingPurpose: "고액 보증(운전자금)",
			institutions: ["신용보증기금", "소상공인시장진흥공단"],
			approvedAmount: "총 2억 5,000만 원 (신보 1억 8,000 + 소진공 7,000)",
			situation: "꾸준한 매출 상승세, 신용 우수하나 개인 부채 포함 다수 차입, 도소매업 특성상 고액 보증이 까다로움.",
			strategy: "원래 해당 안 되던 소진공 자금 요건을 컨설팅으로 충족시켜 거액 조달.",
			keyPoint: "'해당 안 됨'을 요건 충족 컨설팅으로 뒤집음.",
			risk: "도소매 고액 보증 난이도 + 다수 차입.",
			lesson: "'해당 안 된다'는 말을 그냥 믿지 마세요. 요건을 충족시키는 방법이 있을 수 있습니다.",
			upsellOpportunity: "법인전환·절세, 임대수익 관련 자산 컨설팅",
			sourceNote: "부록 업종별 승인 케이스 DB — 온라인 쇼핑몰·유통업 (p.128)",
			searchTags: [
				"도소매",
				"신용보증기금",
				"소상공인시장진흥공단",
				"운전자금",
				"병행조달"
			]
		},
		{
			id: "case-020",
			title: "방문판매 화장품업 (창업 2년 차)",
			industry: "화장품/방문판매",
			industryCategory: "도소매",
			businessAge: "2년",
			revenue: "첫해 매출 3억 원대",
			creditStatus: "700~900점대 혼재",
			debtStatus: "자택 사업장(실사 자택 진행)",
			employees: null,
			fundingPurpose: "요건 보완 + 병행 심사(운전자금)",
			institutions: ["신용보증기금", "소상공인시장진흥공단"],
			approvedAmount: "총 1억 4,000만 원 (신보 1억 + 소진공 4,000)",
			situation: "창업 첫해 매출 3억 원대, 사업장 주소가 자택이라 실사 자택 진행, 신용 700~900점대 혼재.",
			strategy: "소진공 자금 요건 미흡 부분 보완 후 자택 실사에 철저히 대비, 신보와 동시 심사 진행.",
			keyPoint: "자택 실사 철저 대비 + 병행 심사.",
			risk: "자택 사업장(실사 리스크).",
			lesson: "자택 사업장이라도 실사 대비를 철저히 하면 됩니다.",
			upsellOpportunity: "매출 성장 시 사업장 이전·추가 자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 온라인 쇼핑몰·유통업 (p.128)",
			searchTags: [
				"도소매",
				"신용보증기금",
				"소상공인시장진흥공단",
				"운전자금",
				"창업초기",
				"실사대응",
				"병행조달"
			]
		},
		{
			id: "case-021",
			title: "4년 차 소규모 제조업 (생산 병목)",
			industry: "제조업",
			industryCategory: "제조",
			businessAge: "4년",
			revenue: "연 매출 1억 2,000만 원",
			creditStatus: null,
			debtStatus: "기계가 없어 주문 거절 중",
			employees: null,
			fundingPurpose: "설비 도입(시설자금)",
			institutions: ["소상공인시장진흥공단"],
			approvedAmount: "소진공 시설자금 1억 5,000만 원",
			situation: "연 매출 1억 2,000만 원, 기계가 없어서 주문을 거절 중인 구조, 거래처 납품 독촉 이메일 존재.",
			strategy: "납품 독촉 이메일과 예상 발주 수량을 증거로 제출, '기계 사면 생산량 3배'라는 현금흐름 시뮬레이션 제시.",
			keyPoint: "기회 손실을 객관적 증거(독촉 메일)로 입증.",
			risk: "낮은 매출, 설비 부재.",
			lesson: "현재 매출이 아니라 놓치고 있는 기회 손실을 설명하는 것이 핵심입니다.",
			upsellOpportunity: "설비 확충 후 스마트공장·기업부설연구소",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"소상공인시장진흥공단",
				"시설자금",
				"재도전"
			]
		},
		{
			id: "case-022",
			title: "7년 차 기계 부품 제조 법인",
			industry: "제조업(법인)",
			industryCategory: "제조",
			businessAge: "7년",
			revenue: "연 매출 8억",
			creditStatus: "보통",
			debtStatus: "노후 설비, 은행 대출 한도 소진",
			employees: "10명",
			fundingPurpose: "운영비 + 시설 교체(운전+시설)",
			institutions: ["신용보증기금", "중소벤처기업진흥공단"],
			approvedAmount: "총 2억 원 (신보 5,000 + 중진공 1억 5,000)",
			situation: "직원 10명, 연 매출 8억, 노후 설비로 불량률 증가 + 납기 미준수, 은행 대출 한도 소진.",
			strategy: "신보로 운영비 확보하며 숨통, 중진공 시설자금으로 신형 자동화 설비 교체(양동 작전).",
			keyPoint: "운영자금·시설자금을 기관별로 분리 접근.",
			risk: "노후 설비·납기 미준수, 은행 한도 소진.",
			lesson: "운영자금과 시설자금을 동시에 필요로 할 때는 두 기관을 나눠 접근하세요.",
			upsellOpportunity: "기업부설연구소·이노비즈, 고용지원금(직원 10명)",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"신용보증기금",
				"중소벤처기업진흥공단",
				"운전자금",
				"시설자금",
				"기대출과다",
				"병행조달"
			]
		},
		{
			id: "case-023",
			title: "5년 차 금속·기계류 제조업 (복잡한 기대출)",
			industry: "제조업/금속가공",
			industryCategory: "제조",
			businessAge: "5년",
			revenue: "매출 3~5억 등락",
			creditStatus: "700점대 초중반",
			debtStatus: "기보·소공인·2금융권·캐피탈 복잡한 기대출",
			employees: null,
			fundingPurpose: "순차 신청(운전+시설)",
			institutions: [
				"소상공인시장진흥공단",
				"중소벤처기업진흥공단",
				"지역신용보증재단"
			],
			approvedAmount: "총 1억 1,000만 원 (소공인 4,000 + 중진공 5,000 + 지역신보 2,000)",
			situation: "매출 3~5억 등락, 기보·소공인·2금융권·캐피탈 등 복잡한 기대출, 신용 700점대 초중반.",
			strategy: "기관별 요건 맞춰 2월~6월에 걸쳐 순차적으로 신청, 지속 관리 통한 추가 조달.",
			keyPoint: "기관별 요건·시기에 맞춘 순차 신청.",
			risk: "복잡한 다기관 기대출.",
			lesson: "기대출이 복잡해도 기관별 요건을 맞춰 순차 신청하면 됩니다.",
			upsellOpportunity: "고금리 대환, 기업부설연구소·벤처 인증",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"소상공인시장진흥공단",
				"중소벤처기업진흥공단",
				"지역신용보증재단",
				"고금리대환",
				"2금융권",
				"저신용",
				"기대출과다",
				"순차조달",
				"병행조달"
			]
		},
		{
			id: "case-024",
			title: "급성장 제조업 (매출 급등 + 기대출 과다)",
			industry: "제조업",
			industryCategory: "제조",
			businessAge: "2년+",
			revenue: "300만→4억→상반기 3억 급성장",
			creditStatus: null,
			debtStatus: "신보·재단·카드론·공장담보 등 기대출 다수",
			employees: null,
			fundingPurpose: "성장 스토리 기반 분산 조달",
			institutions: ["비특정 다수 기관"],
			approvedAmount: "2년 합산 총 2억 1,000만 원",
			situation: "창업 후 매출 300만→4억→상반기 3억으로 급성장, 신보·재단·카드론·공장담보 등 기대출 다수.",
			strategy: "사업계획서 + 실사 대비 철저, 2년에 걸쳐 4개 기관에서 분산 조달.",
			keyPoint: "성장 스토리 정리로 다기관 분산 조달.",
			risk: "기대출 다수(카드론·공장담보 포함).",
			lesson: "급성장 기업은 성장 스토리를 잘 정리하면 기대출이 많아도 조달이 가능합니다.",
			upsellOpportunity: "R&D·정부지원사업, 벤처/이노비즈 인증",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"창업초기",
				"카드론",
				"기대출과다",
				"실사대응",
				"매출성장"
			]
		},
		{
			id: "case-025",
			title: "청년 소규모 제조업 (가점 전무)",
			industry: "제조업/청년",
			industryCategory: "제조",
			businessAge: "약 2년",
			revenue: null,
			creditStatus: null,
			debtStatus: "2주 전 재단 4,000만 원 이미 대출",
			employees: "소규모",
			fundingPurpose: "발표·실사 준비(운전+시설)",
			institutions: ["소상공인시장진흥공단", "중소벤처기업진흥공단"],
			approvedAmount: "총 1억 1,000만 원 (소진공 1,000 + 중진공 1억)",
			situation: "창업 약 2년, 특허·연구소 등 가점 전무, 2주 전 재단 4,000만 원 이미 대출.",
			strategy: "PPT 밀착 작성 + 실사 코칭으로 심사 대비, 약점을 덮는 성장 스토리 구성.",
			keyPoint: "가점 부재를 발표·실사 완성도로 보완.",
			risk: "가점 전무(특허·연구소 없음), 최근 대출 이력.",
			lesson: "가점이 없어도 발표와 실사 준비를 철저히 하면 됩니다.",
			upsellOpportunity: "기업부설연구소 설립, 청년창업 지원·세액공제",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"소상공인시장진흥공단",
				"중소벤처기업진흥공단",
				"창업초기",
				"청년",
				"실사대응",
				"매출성장",
				"병행조달"
			]
		},
		{
			id: "case-026",
			title: "OEM 위탁제조업 (직접 제조 불인정 위기)",
			industry: "제조업/OEM",
			industryCategory: "제조",
			businessAge: "초기",
			revenue: "매출 400만 원",
			creditStatus: null,
			debtStatus: "타 컨설팅 이미 거절",
			employees: null,
			fundingPurpose: "단계적 접근(운전+시설)",
			institutions: ["비특정 기관", "중소벤처기업진흥공단"],
			approvedAmount: "총 1억 5,000만 원 (1차 5,000 → 2차 중진공 1억)",
			situation: "OEM 방식이라 제조업 인정 불가 위험, 매출 400만 원, 타 컨설팅에서 이미 거절당한 곳.",
			strategy: "사업성·전망성 입증 전략으로 단계적 접근, 1차 자금으로 매출 성장 후 중진공 추가 조달.",
			keyPoint: "1차 소액→매출 성장→2차 대형 조달의 단계적 설계.",
			risk: "OEM 제조업 불인정 위험, 초저매출.",
			lesson: "OEM이라도 제조업으로 인정받을 수 있습니다. 단계적 접근이 핵심입니다.",
			upsellOpportunity: "제조업 등록·인증 정비, 이후 R&D·시설",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"중소벤처기업진흥공단",
				"매출성장",
				"재도전"
			]
		},
		{
			id: "case-027",
			title: "고신용 제조업 (기대출 = 연 매출, 증액)",
			industry: "제조업",
			industryCategory: "제조",
			businessAge: "16년 이상",
			revenue: "소폭 하락세",
			creditStatus: "900점대",
			debtStatus: "기존 보증 대출 2억 초과",
			employees: null,
			fundingPurpose: "한도 증액 심사(운전자금)",
			institutions: ["소상공인시장진흥공단", "신용보증기금"],
			approvedAmount: "총 2억 2,000만 원 증액 (소진공 5,000 + 신보 1억 7,000)",
			situation: "업력 16년 이상, 신용 900점대, 매출 소폭 하락세 + 기존 보증 대출 2억 초과.",
			strategy: "상환 능력과 사업성을 강하게 어필해 한도 증액, 신보에서만 1억 7,000만 원 확보.",
			keyPoint: "고신용·장업력을 증액 심사에서 강하게 어필.",
			risk: "매출 하락세 + 기존 보증 2억 초과.",
			lesson: "신용이 좋고 업력이 길다면 증액 심사에서 강하게 어필하세요.",
			upsellOpportunity: "법인 절세·가업승계, 시설 현대화 자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"소상공인시장진흥공단",
				"신용보증기금",
				"운전자금",
				"기대출과다",
				"매출하락",
				"증액심사",
				"병행조달"
			]
		},
		{
			id: "case-028",
			title: "매출 반토막 도소매·제조업 (2년 합산)",
			industry: "제조/도소매",
			industryCategory: "제조",
			businessAge: "-",
			revenue: "3억→7억→다시 3억(반토막)",
			creditStatus: "저신용",
			debtStatus: "2금융권 기대출 혼재",
			employees: null,
			fundingPurpose: "다수 기관 순차 + 대환",
			institutions: ["비특정 다수 기관"],
			approvedAmount: "총 1억 8,000만 원 (23년 1억 4,000 / 24년 4,000)",
			situation: "3억→7억 급성장 후 다시 3억으로 반토막, 저신용 + 2금융권 기대출 혼재.",
			strategy: "2년에 걸쳐 다수 기관 순차 공략, 고금리 캐피탈 대환 전략 병행.",
			keyPoint: "매출 하락에도 '운영 지속' 방어 논리 + 대환.",
			risk: "매출 반토막 + 저신용.",
			lesson: "매출이 반토막 나도 사업이 계속 운영 중이라면 방어 논리가 있습니다.",
			upsellOpportunity: "고금리 대환, 매출 회복 후 재접촉",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"고금리대환",
				"2금융권",
				"저신용",
				"기대출과다",
				"매출성장",
				"매출하락",
				"순차조달",
				"병행조달"
			]
		},
		{
			id: "case-029",
			title: "29년 차 영세 제조업 (기대출 = 연 매출)",
			industry: "제조업",
			industryCategory: "제조",
			businessAge: "29년",
			revenue: "연 매출 1억 중반",
			creditStatus: null,
			debtStatus: "2금융권 포함 기대출이 연 매출과 거의 같음",
			employees: null,
			fundingPurpose: "연초 집중 공략(운전자금)",
			institutions: ["소상공인시장진흥공단"],
			approvedAmount: "소진공 5,000만 원",
			situation: "업력은 길지만 연 매출 1억 중반, 2금융권 포함 기대출이 연 매출과 거의 같은 수준.",
			strategy: "연초 자금을 집요하게 공략, 거절 논리 하나씩 방어하며 재도전 반복.",
			keyPoint: "거절 사유를 하나씩 방어하는 끈질긴 재도전.",
			risk: "저매출·기대출 과다.",
			lesson: "포기하지 않고 거절 사유를 하나씩 방어하는 것이 핵심입니다.",
			upsellOpportunity: "사업 정리·구조조정 컨설팅, 대환",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"소상공인시장진흥공단",
				"운전자금",
				"2금융권",
				"기대출과다",
				"재도전"
			]
		},
		{
			id: "case-030",
			title: "저신용 + 기대출 과다 제조업",
			industry: "제조업",
			industryCategory: "제조",
			businessAge: "-",
			revenue: "연 매출 3억",
			creditStatus: "600점대",
			debtStatus: "기대출이 연 매출과 같은 3억 원",
			employees: null,
			fundingPurpose: "동일 기관 내 2자금 동시(운전자금)",
			institutions: ["소상공인시장진흥공단", "지역신용보증재단"],
			approvedAmount: "총 8,000만 원 (소진공 6,000 + 지역신보 2,000)",
			situation: "신용 600점대, 기대출이 연 매출과 같은 3억 원, 거절 명분 확실한 최악 조건.",
			strategy: "같은 기관(소진공) 내 두 가지 자금 동시 승인이라는 이례적 전략으로 돌파.",
			keyPoint: "한 기관 안에서 복수 자금을 동시 활용.",
			risk: "저신용 + 기대출 = 연 매출.",
			lesson: "한 기관 안에서도 여러 자금을 동시에 활용하는 전략이 있습니다.",
			upsellOpportunity: "신용관리, 대환, 재접촉 추가 자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"소상공인시장진흥공단",
				"지역신용보증재단",
				"운전자금",
				"저신용",
				"기대출과다",
				"병행조달",
				"재도전"
			]
		},
		{
			id: "case-031",
			title: "도소매 → 제조업 전환 성공",
			industry: "제조업(업종전환)",
			industryCategory: "제조",
			businessAge: "-",
			revenue: null,
			creditStatus: null,
			debtStatus: "사업자등록증이 도소매업(제조업 혜택 못 받음)",
			employees: null,
			fundingPurpose: "업종 코드 변경(시설+운전)",
			institutions: [
				"중소벤처기업진흥공단",
				"소상공인시장진흥공단",
				"지역신용보증재단"
			],
			approvedAmount: "총 2억 원 (중진공 1억 + 소공인 7,000 + 지역신보 3,000)",
			situation: "실제로 제조하고 있으나 사업자등록증이 도소매업, 제조업 혜택 전혀 못 받는 구조.",
			strategy: "서류 작업을 통해 제조업으로 업종 변경, 소공인 특화자금 대상 전환.",
			keyPoint: "업종 코드 변경만으로 자금 조건을 개선.",
			risk: "업종 코드 불일치.",
			lesson: "실제로 제조하고 있다면 업종 코드를 바꾸는 것만으로 자금 조건이 크게 달라집니다.",
			upsellOpportunity: "제조업 인증·연구소, 스마트공장 지원",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"중소벤처기업진흥공단",
				"소상공인시장진흥공단",
				"지역신용보증재단",
				"업종코드",
				"기관전환",
				"병행조달"
			]
		},
		{
			id: "case-032",
			title: "제조업 재무제표 오류 (보완 즉시 승인)",
			industry: "제조업",
			industryCategory: "제조",
			businessAge: "-",
			revenue: null,
			creditStatus: null,
			debtStatus: "재무제표 방치로 '재무 불량' 부결 통보",
			employees: null,
			fundingPurpose: "재무제표 오류 수정 후 재신청",
			institutions: ["비특정 기관"],
			approvedAmount: "보완 즉시 3억 원 승인",
			situation: "회계사무실에 맡기고 재무제표 방치, '재무가 안 좋아서 부결'이라는 통보만 받고 원인 파악 불가.",
			strategy: "재무상태표 오류 항목을 정확히 발굴해 수정, 보완 완료 후 바로 재신청.",
			keyPoint: "부결 원인이 재무제표 오류임을 발굴·수정.",
			risk: "재무제표 오류(관리 방치).",
			lesson: "거절당했다면 재무제표 오류부터 확인하세요. 수정만으로 결과가 바뀔 수 있습니다.",
			upsellOpportunity: "재무·회계 정기 관리 컨설팅, 경정청구 검토",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"재무제표오류",
				"재도전"
			]
		},
		{
			id: "case-033",
			title: "창업 4개월 차 청년 제조업 (매출 0원)",
			industry: "제조업/청년",
			industryCategory: "제조",
			businessAge: "4개월",
			revenue: "매출 0원",
			creditStatus: null,
			debtStatus: "원가 계산도 안 된 상태(관련 업종 10년 경력)",
			employees: null,
			fundingPurpose: "청년창업자금(창업자금)",
			institutions: ["중소벤처기업진흥공단"],
			approvedAmount: "중진공 청년창업자금 2억 원 (최대 한도)",
			situation: "관련 업종 10년 경력 보유, 창업 4개월로 매출 0원, 원가 계산도 안 된 상태.",
			strategy: "사업계획서·PPT·발표 리허설까지 A to Z 밀착 코칭, 경력을 기반으로 심사위원 완벽 설득.",
			keyPoint: "경력 기반 사업계획서로 매출 0원 극복.",
			risk: "매출 0원, 원가 계산 미비.",
			lesson: "매출이 0원이어도 경력과 사업계획서로 최대 한도를 받을 수 있습니다.",
			upsellOpportunity: "청년창업 세액감면, R&D·기업부설연구소",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"중소벤처기업진흥공단",
				"창업초기",
				"청년",
				"무매출"
			]
		},
		{
			id: "case-034",
			title: "창업 7개월 기계 부품 제조업 (기보 거절 후 우회)",
			industry: "제조업/기계부품",
			industryCategory: "제조",
			businessAge: "7개월",
			revenue: "상반기 매출 5억 초반(급성장)",
			creditStatus: "600~700점대",
			debtStatus: "기보에서 강력 거절",
			employees: null,
			fundingPurpose: "관할 변경 + 기관 전환(운전+시설)",
			institutions: [
				"신용보증기금",
				"소상공인시장진흥공단",
				"중소벤처기업진흥공단"
			],
			approvedAmount: "총 4억 7,000만 원 (신보 2억 + 소진공 7,000 + 중진공 2억)",
			situation: "상반기 매출 5억 초반의 급성장 기업, 기보에서 납득 불가 이유로 강력 거절, 신용 600~700점대.",
			strategy: "관할 지역 변경 절차 진행 후 신보 심사 전환, 소진공·중진공 3곳 동시 조율.",
			keyPoint: "관할 변경 + 기관 전환으로 거절 우회.",
			risk: "기보 강력 거절, 저신용.",
			lesson: "한 기관에서 거절당해도 다른 기관으로 전환하면 됩니다. 기관 전환 전략이 핵심입니다.",
			upsellOpportunity: "R&D·기업부설연구소·벤처, 고용지원금",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"신용보증기금",
				"소상공인시장진흥공단",
				"중소벤처기업진흥공단",
				"창업초기",
				"저신용",
				"매출성장",
				"기관전환",
				"병행조달",
				"재도전"
			]
		},
		{
			id: "case-035",
			title: "자동차 부품 제조업 (2년 연속 관리)",
			industry: "제조업/자동차부품",
			industryCategory: "제조",
			businessAge: "-",
			revenue: "평균 매출 3억 원대",
			creditStatus: null,
			debtStatus: "기보·중진공·캐피탈 4건 등 기대출 상당(고금리)",
			employees: null,
			fundingPurpose: "지속 관리 + 대환(운전자금)",
			institutions: ["소상공인시장진흥공단", "비특정 다수 기관"],
			approvedAmount: "총 1억 8,000만 원 (23년 5,000 + 24년 3개 기관 1억 3,000)",
			situation: "평균 매출 3억 원대, 기보·중진공·캐피탈 4건 등 기대출 상당, 고금리 차입 정리 필요.",
			strategy: "1차 소진공 승인 후 지속 관리, 24년 3개 기관 동시 진행 + 고금리 캐피탈 대환 전략 병행.",
			keyPoint: "1회성이 아닌 다년 지속 관리로 조건 개선.",
			risk: "다기관 기대출·고금리.",
			lesson: "자금 조달은 1회성이 아닙니다. 지속적으로 관리하면 매년 더 좋은 조건으로 조달할 수 있습니다.",
			upsellOpportunity: "고금리 대환, 기업부설연구소·이노비즈",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"제조",
				"소상공인시장진흥공단",
				"운전자금",
				"고금리대환",
				"기대출과다",
				"병행조달"
			]
		},
		{
			id: "case-036",
			title: "대규모 농업법인 (기대출 20억)",
			industry: "농업법인",
			industryCategory: "건설/기타",
			businessAge: "-",
			revenue: "연 매출 40억(최근 이익 감소)",
			creditStatus: null,
			debtStatus: "기대출 20억, 일반 보증서 대출 사실상 불가",
			employees: null,
			fundingPurpose: "특화자금 발굴(운전+시설)",
			institutions: ["중소벤처기업진흥공단"],
			approvedAmount: "중진공 특화자금 2억 원",
			situation: "연 매출 40억, 최근 이익 감소, 기대출 20억, 일반 보증서 대출 사실상 불가.",
			strategy: "중진공 내 업체 요건에 딱 맞는 특화 자금 발굴, 실사 + 사업계획서 빈틈없이 준비.",
			keyPoint: "일반 자금이 막혀도 기관 내 특화 자금을 발굴.",
			risk: "기대출 20억, 이익 감소.",
			lesson: "일반 자금이 막혀도 특화 자금이 있습니다. 기관 내 다양한 자금 종류를 확인하세요.",
			upsellOpportunity: "법인 절세·구조조정, R&D·정부지원",
			sourceNote: "부록 업종별 승인 케이스 DB — 제조업·시설투자 (p.129)",
			searchTags: [
				"건설/기타",
				"중소벤처기업진흥공단",
				"기대출과다",
				"실사대응"
			]
		},
		{
			id: "case-037",
			title: "3년 차 피부·네일 관리샵 (고금리 대부업 대환)",
			industry: "뷰티/피부·네일",
			industryCategory: "서비스",
			businessAge: "3년",
			revenue: "월 매출 1,300~1,500만 원",
			creditStatus: null,
			debtStatus: "연 20%대 대부업 대출 500만 원",
			employees: null,
			fundingPurpose: "대부업 대환 + 기기 도입(운전+시설)",
			institutions: ["지역신용보증재단", "중소벤처기업진흥공단"],
			approvedAmount: "총 7,000만 원 (지역신보 2,000 + 중진공 5,000)",
			situation: "월 매출 1,300~1,500만 원, 연 20%대 대부업 대출 500만 원이 발목, 프리미엄 시술 추가 희망.",
			strategy: "지역신보로 대부업 대출 전액 대환→재무 정리 후 중진공 청년자금으로 최신 기기 도입.",
			keyPoint: "고금리 대부업 선정리 후 시설 투자.",
			risk: "고금리 대부업 대출.",
			lesson: "고금리 부채를 먼저 정리하면 다음 자금의 문이 열립니다.",
			upsellOpportunity: "고가 시술 매출 증가 후 추가 자금, 청년 지원",
			sourceNote: "부록 업종별 승인 케이스 DB — 뷰티·미용·서비스업 (p.130)",
			searchTags: [
				"서비스",
				"지역신용보증재단",
				"중소벤처기업진흥공단",
				"시설자금",
				"청년",
				"고금리대환",
				"대부업",
				"병행조달"
			]
		},
		{
			id: "case-038",
			title: "5년 차 미용실 (노후 기기로 회전율 한계)",
			industry: "뷰티/미용실",
			industryCategory: "서비스",
			businessAge: "5년",
			revenue: "월 매출 1,600만 원",
			creditStatus: null,
			debtStatus: null,
			employees: null,
			fundingPurpose: "기기 도입(시설자금)",
			institutions: ["성장촉진 보증대출"],
			approvedAmount: "4,000만 원",
			situation: "월 매출 1,600만 원, 구식 기기로 시술 시간 2배 소요→하루 수용 손님 한계.",
			strategy: "최신 디지털 파마기 + 두피 클리닉 장비 도입, 회전율 개선 + 고가 신메뉴 신설.",
			keyPoint: "장비 교체 후 회전율 개선을 숫자로 제시.",
			risk: "노후 기기로 회전율 한계.",
			lesson: "장비 교체 후 회전율 개선을 숫자로 보여주면 설득력이 높아집니다.",
			upsellOpportunity: "고가 시술 도입 후 추가 시설·운전자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 뷰티·미용·서비스업 (p.130)",
			searchTags: [
				"서비스",
				"성장촉진 보증대출",
				"시설자금"
			]
		},
		{
			id: "case-039",
			title: "왁싱샵 6년 차 (대부업 이용 이력)",
			industry: "뷰티/왁싱",
			industryCategory: "서비스",
			businessAge: "6년",
			revenue: null,
			creditStatus: "700점대",
			debtStatus: "기대출 중 1,000만 원이 대부업, 첫 심사 거절",
			employees: null,
			fundingPurpose: "명분·자료 준비 후 재도전",
			institutions: ["비특정 기관"],
			approvedAmount: "총 7,500만 원 (2024년 4,500 + 2025년 3,000)",
			situation: "신용 700점대, 기대출 중 1,000만 원이 대부업, 첫 심사 거절.",
			strategy: "담당자 어필용 명분 + 공문 자료 철저 준비, 구체적 해결 방안 제시하며 재도전.",
			keyPoint: "거절 사유 해결 후 재도전.",
			risk: "대부업 이용 이력 + 첫 심사 거절.",
			lesson: "첫 번째 거절이 끝이 아닙니다. 거절 사유를 해결하고 재도전하면 됩니다.",
			upsellOpportunity: "대부업 정리 후 신용관리, 재접촉",
			sourceNote: "부록 업종별 승인 케이스 DB — 뷰티·미용·서비스업 (p.130)",
			searchTags: [
				"서비스",
				"대부업",
				"저신용",
				"기대출과다",
				"재도전"
			]
		},
		{
			id: "case-040",
			title: "뷰티업 (생소 업종 코드 취급 거부)",
			industry: "뷰티/특수업종",
			industryCategory: "서비스",
			businessAge: "-",
			revenue: null,
			creditStatus: null,
			debtStatus: "지역신보에서 업종 코드 문제로 취급 거부",
			employees: null,
			fundingPurpose: "업종 코드 전략 변경(운전자금)",
			institutions: ["지역신용보증재단", "소상공인시장진흥공단"],
			approvedAmount: "총 5,000만 원 (지역신보 3,000 + 소진공 2,000)",
			situation: "일반 네일·미용이 아닌 특수 업종 분류, 지역신보에서 업종 코드 문제로 취급 거부.",
			strategy: "실제 업무 범위 내에서 업종 코드를 전략적으로 변경→당일 바로 심사 승인.",
			keyPoint: "업종 코드 정비로 취급 거부 해소.",
			risk: "생소 업종 코드로 취급 거부.",
			lesson: "업종 코드 하나가 자금 가능 여부를 바꿀 수 있습니다.",
			upsellOpportunity: "업종 정비 후 추가 자금, 인증 검토",
			sourceNote: "부록 업종별 승인 케이스 DB — 뷰티·미용·서비스업 (p.130)",
			searchTags: [
				"서비스",
				"지역신용보증재단",
				"소상공인시장진흥공단",
				"운전자금",
				"업종코드",
				"병행조달"
			]
		},
		{
			id: "case-041",
			title: "광고대행업 (창업 2년 + 저신용)",
			industry: "서비스/광고대행",
			industryCategory: "서비스",
			businessAge: "2년",
			revenue: "연 매출 10억 이상",
			creditStatus: "700점대 초반",
			debtStatus: "짧은 업력으로 거절 우려",
			employees: null,
			fundingPurpose: "기관 분산(운전자금)",
			institutions: [
				"중소벤처기업진흥공단",
				"신용보증기금",
				"소상공인시장진흥공단"
			],
			approvedAmount: "총 2억 5,000만 원 (중진공 1억 + 신보 1억 + 소진공 5,000)",
			situation: "창업 2년 차, 연 매출 10억 이상, 신용 700점대 초반, 짧은 업력으로 거절 우려.",
			strategy: "기관을 나눠 순서대로 진행하는 분산 전략, 매출 규모를 강점으로 적극 어필.",
			keyPoint: "높은 매출을 무기로 다기관 분산 접근.",
			risk: "짧은 업력 + 저신용.",
			lesson: "매출이 크다면 그것이 가장 강력한 무기입니다. 기관을 나눠 분산 접근하세요.",
			upsellOpportunity: "법인전환·절세, 매출 규모 기반 추가 자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 뷰티·미용·서비스업 (p.130)",
			searchTags: [
				"서비스",
				"중소벤처기업진흥공단",
				"신용보증기금",
				"소상공인시장진흥공단",
				"운전자금",
				"창업초기",
				"저신용",
				"순차조달",
				"재도전",
				"병행조달"
			]
		},
		{
			id: "case-042",
			title: "자동차 정비업 (창업 2년 + 저신용)",
			industry: "서비스/자동차정비",
			industryCategory: "서비스",
			businessAge: "2년",
			revenue: "첫해 매출 6억",
			creditStatus: "600~700점대",
			debtStatus: "신보·재단 모두 차단",
			employees: null,
			fundingPurpose: "소상공인 특화 자금 발굴(운전자금)",
			institutions: ["소상공인시장진흥공단"],
			approvedAmount: "총 9,000만 원 (소진공 6,000 + 3,000)",
			situation: "창업 첫해 매출 6억, 신용 600~700점대로 신보·재단 모두 차단.",
			strategy: "숨겨진 소상공인 특화 자금 요건 발굴, 두 차례에 걸쳐 순차 신청.",
			keyPoint: "특화 자금 요건 발굴 + 순차 신청.",
			risk: "저신용으로 신보·재단 차단.",
			lesson: "신용이 낮아도 소상공인 특화 자금 경로가 있습니다.",
			upsellOpportunity: "신용관리 후 추가 자금, 시설 투자",
			sourceNote: "부록 업종별 승인 케이스 DB — 뷰티·미용·서비스업 (p.130)",
			searchTags: [
				"서비스",
				"소상공인시장진흥공단",
				"운전자금",
				"창업초기",
				"저신용",
				"순차조달"
			]
		},
		{
			id: "case-043",
			title: "소형 숙박업 (비수기 생존)",
			industry: "숙박업",
			industryCategory: "서비스",
			businessAge: "-",
			revenue: null,
			creditStatus: null,
			debtStatus: "비수기 매출 급감(급여·관리비 지급 위기, 폐업 직전)",
			employees: null,
			fundingPurpose: "일반경영안정자금(운전자금)",
			institutions: ["소상공인시장진흥공단"],
			approvedAmount: "소진공 일반경영안정자금 5,000만 원",
			situation: "비수기 매출 급감으로 직원 급여·관리비 지급 불가 위기, 폐업 직전.",
			strategy: "소진공 일반경영안정자금으로 유동성 확보(생존형 산소호흡기 역할).",
			keyPoint: "예측 가능한 비수기 위기에 경영안정자금 확보.",
			risk: "비수기 현금 공백.",
			lesson: "비수기 위기는 예측 가능합니다. 성수기에 미리 자금을 준비하세요.",
			upsellOpportunity: "성수기 대비 사전 자금계획, 시설 개선 자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 숙박업 (p.130)",
			searchTags: [
				"서비스",
				"소상공인시장진흥공단",
				"운전자금",
				"매출하락"
			]
		},
		{
			id: "case-044",
			title: "중형 숙박업 (리모델링 자금)",
			industry: "숙박업",
			industryCategory: "서비스",
			businessAge: "-",
			revenue: null,
			creditStatus: null,
			debtStatus: "노후 시설(억 단위 리모델링 부담)",
			employees: null,
			fundingPurpose: "지자체 관광진흥기금(시설자금)",
			institutions: ["지자체 관광진흥기금"],
			approvedAmount: "1억 원",
			situation: "노후 시설 교체 필요, 일반 은행은 이자가 비싸고 억 단위 리모델링 부담.",
			strategy: "지자체 관광진흥기금 활용, 중앙 정부 자금보다 훨씬 저렴한 금리로 조달.",
			keyPoint: "지자체 관광진흥기금으로 저금리 조달.",
			risk: "억 단위 리모델링 비용 부담.",
			lesson: "숙박업은 지자체 관광진흥기금을 먼저 확인하세요. 중앙 정부 자금보다 유리할 수 있습니다.",
			upsellOpportunity: "리모델링 후 매출 증가 관련 추가 자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 숙박업 (p.130)",
			searchTags: [
				"서비스",
				"지자체 관광진흥기금",
				"시설자금"
			]
		},
		{
			id: "case-045",
			title: "대형 숙박업 법인 (대규모 스케일업)",
			industry: "숙박업(법인)",
			industryCategory: "서비스",
			businessAge: "-",
			revenue: null,
			creditStatus: null,
			debtStatus: "소상공인 기관으로는 불가한 대규모",
			employees: null,
			fundingPurpose: "중진공 시설자금(시설자금)",
			institutions: ["중소벤처기업진흥공단"],
			approvedAmount: "중진공 시설자금 10억 원",
			situation: "건물 전체 확장 + 고급 호텔급 리뉴얼 목표, 소상공인 기관이 아닌 더 큰 기관 필요.",
			strategy: "기업 규모에 맞는 중진공으로 직접 접근, 시설 투자자금 항목 집중 공략.",
			keyPoint: "규모에 맞춰 중진공 시설자금으로 직접 접근.",
			risk: "대규모 투자로 소상공인 기관 한도 초과.",
			lesson: "기업 규모가 커지면 기관도 바꿔야 합니다. 중진공 시설자금은 대규모 투자에 적합합니다.",
			upsellOpportunity: "법인 절세·자산 컨설팅, 관광기금 병행",
			sourceNote: "부록 업종별 승인 케이스 DB — 숙박업 (p.130)",
			searchTags: [
				"서비스",
				"중소벤처기업진흥공단",
				"시설자금",
				"기대출과다"
			]
		},
		{
			id: "case-046",
			title: "3년 차 플랫폼 스타트업",
			industry: "IT/플랫폼",
			industryCategory: "IT/지식서비스",
			businessAge: "3년",
			revenue: "연 매출 5,000만 원",
			creditStatus: null,
			debtStatus: "서버비·마케팅비 고갈, 은행 거절",
			employees: "3명",
			fundingPurpose: "기술력·확장성 기반(운전+보증)",
			institutions: ["중소벤처기업진흥공단", "기술보증기금"],
			approvedAmount: "총 2억 7,000만 원 (중진공 7,000 + 기보 2억)",
			situation: "직원 3명, 연 매출 5,000만 원, 유저는 늘지만 서버비·마케팅비 고갈, 은행 거절.",
			strategy: "'매출보다 기술력·확장성'을 어필, 중진공으로 서버 증설 + 기보로 보증 대출.",
			keyPoint: "낮은 매출을 기술력·성장성으로 상쇄.",
			risk: "낮은 매출, 은행 거절.",
			lesson: "매출이 작아도 기술력과 성장성이 있다면 기보·중진공이 답입니다.",
			upsellOpportunity: "벤처기업 확인, R&D·정부지원, 고용지원금",
			sourceNote: "부록 업종별 승인 케이스 DB — IT·스타트업 (p.131)",
			searchTags: [
				"IT/지식서비스",
				"중소벤처기업진흥공단",
				"기술보증기금",
				"매출성장",
				"재도전",
				"병행조달"
			]
		},
		{
			id: "case-047",
			title: "바이오 스타트업 (실험 장비 필요)",
			industry: "IT/바이오",
			industryCategory: "IT/지식서비스",
			businessAge: "-",
			revenue: null,
			creditStatus: null,
			debtStatus: "수천만 원짜리 장비 필수, 대출 부담",
			employees: null,
			fundingPurpose: "정부 R&D 무상 지원금(무상)",
			institutions: ["정부 R&D 무상 지원금"],
			approvedAmount: "정부 R&D 무상 지원금 1억 원",
			situation: "기술 개발에 수천만 원짜리 장비 필수, 갚아야 하는 대출은 부담.",
			strategy: "대출 대신 정부 R&D 무상 지원금 트랙으로 접근, 기술력 중심 서류 준비.",
			keyPoint: "대출이 아닌 무상 지원금 트랙 선택.",
			risk: "고가 장비 필요 + 상환 부담 회피.",
			lesson: "기술 기업은 대출보다 무상 지원금을 먼저 확인하세요.",
			upsellOpportunity: "기업부설연구소·벤처, 후속 R&D·투자유치",
			sourceNote: "부록 업종별 승인 케이스 DB — IT·스타트업 (p.131)",
			searchTags: [
				"IT/지식서비스",
				"정부 R&D 무상 지원금",
				"시설자금",
				"R&D",
				"무상지원금"
			]
		},
		{
			id: "case-048",
			title: "편의점 (기대출 한도 초과 통보)",
			industry: "편의점/프랜차이즈",
			industryCategory: "건설/기타",
			businessAge: "-",
			revenue: "연 매출 4~5억",
			creditStatus: null,
			debtStatus: "기존 대출 건수·금액 많아 추가 불가 통보",
			employees: null,
			fundingPurpose: "업종 맞춤 요건 구성(운전자금)",
			institutions: ["소상공인시장진흥공단", "지역신용보증재단"],
			approvedAmount: "총 1억 1,000만 원 (소진공 9,000 + 지역신보 2,000)",
			situation: "연 매출 4~5억, 기존 대출 건수와 금액이 많아 추가 불가 통보, 프랜차이즈 특성상 직접 대출 까다로움.",
			strategy: "업종 맞춤형 요건 구성해 우회, 소진공 + 지역신보 동시 조율.",
			keyPoint: "업종 맞춤 요건으로 '추가 불가'를 우회.",
			risk: "기대출 다수, 프랜차이즈 직접대출 난이도.",
			lesson: "'프랜차이즈는 안 된다'는 편견을 버리세요. 요건을 맞추면 됩니다.",
			upsellOpportunity: "다점포 확장 자금, 대환 컨설팅",
			sourceNote: "부록 업종별 승인 케이스 DB — 편의점·프랜차이즈 (p.131)",
			searchTags: [
				"건설/기타",
				"소상공인시장진흥공단",
				"지역신용보증재단",
				"운전자금",
				"기대출과다",
				"병행조달"
			]
		},
		{
			id: "case-049",
			title: "편의점 (신용 600점대 + 한도 절대 불가 통보)",
			industry: "편의점",
			industryCategory: "건설/기타",
			businessAge: "-",
			revenue: null,
			creditStatus: "600~700점대",
			debtStatus: "보증서 대출만 12~13건 이상, 담당자 '추가 절대 불가'",
			employees: null,
			fundingPurpose: "방어 논리로 거절 돌파(운전자금)",
			institutions: ["소상공인시장진흥공단"],
			approvedAmount: "소진공 4,000만 원",
			situation: "신용 600~700점대, 기존 보증서 대출만 12~13건 이상, 담당자 '추가 절대 불가' 통보.",
			strategy: "철저한 방어 논리 구축, 깐깐한 심사위원의 거절 사유를 하나씩 논리로 뚫음.",
			keyPoint: "거절 사유를 논리로 하나씩 방어.",
			risk: "저신용 + 보증서 12~13건.",
			lesson: "'절대 불가'라는 말을 그냥 믿지 마세요. 거절 사유를 하나씩 방어하면 됩니다.",
			upsellOpportunity: "부채 구조조정, 신용관리 재접촉",
			sourceNote: "부록 업종별 승인 케이스 DB — 편의점·프랜차이즈 (p.131)",
			searchTags: [
				"건설/기타",
				"소상공인시장진흥공단",
				"운전자금",
				"저신용",
				"재도전"
			]
		},
		{
			id: "case-050",
			title: "편의점 (보증 한도 소진)",
			industry: "편의점",
			industryCategory: "건설/기타",
			businessAge: "-",
			revenue: null,
			creditStatus: "600점대",
			debtStatus: "지역신보 보증 한도 꽉 참",
			employees: null,
			fundingPurpose: "특례 자금 분할 접근(운전자금)",
			institutions: ["소상공인시장진흥공단"],
			approvedAmount: "총 3,500만 원 (소진공 2,000 + 1,500)",
			situation: "신용 600점대, 지역신보 보증 한도 꽉 찬 상태, 추가 사실상 닫힌 상황.",
			strategy: "특례 자금을 쪼개어 접근하는 방식으로 한도 부족 문제 우회 해결.",
			keyPoint: "특례 자금 분할 접근으로 한도 소진 우회.",
			risk: "보증 한도 소진.",
			lesson: "한도가 꽉 찼어도 특례 자금을 나눠 접근하는 방법이 있습니다.",
			upsellOpportunity: "한도 회복 후 추가 자금, 신용관리",
			sourceNote: "부록 업종별 승인 케이스 DB — 편의점·프랜차이즈 (p.131)",
			searchTags: [
				"건설/기타",
				"소상공인시장진흥공단",
				"운전자금",
				"저신용",
				"기대출과다",
				"특례자금"
			]
		},
		{
			id: "case-051",
			title: "인테리어 건설업 (현금 매출 위주 + 타 컨설팅 실패)",
			industry: "건설/인테리어",
			industryCategory: "건설/기타",
			businessAge: "-",
			revenue: "신고 매출이 실제보다 낮음",
			creditStatus: null,
			debtStatus: "타 컨설팅 이미 실패",
			employees: null,
			fundingPurpose: "스마트 자금 요건 설계(운전자금)",
			institutions: ["소상공인시장진흥공단"],
			approvedAmount: "소진공 스마트 자금 7,000만 원",
			situation: "현금 매출 위주라 신고 매출이 실제보다 낮음, 타 컨설팅 이미 실패.",
			strategy: "스마트 자금 요건 충족 방안 설계, 담당자 예상 질문 대비 철저.",
			keyPoint: "낮은 신고 매출을 스마트 자금 요건으로 보완.",
			risk: "현금 매출 위주(신고 매출 저평가).",
			lesson: "신고 매출이 낮아도 스마트 자금 요건을 충족시키면 됩니다.",
			upsellOpportunity: "매출 신고 정비, 재무 관리 컨설팅",
			sourceNote: "부록 업종별 승인 케이스 DB — 인테리어·건설·운수업 (p.131)",
			searchTags: [
				"건설/기타",
				"소상공인시장진흥공단",
				"운전자금"
			]
		},
		{
			id: "case-052",
			title: "소규모 인테리어업 (2금융권 + 타 컨설팅 실패)",
			industry: "건설/인테리어",
			industryCategory: "건설/기타",
			businessAge: "-",
			revenue: null,
			creditStatus: "700점대",
			debtStatus: "2금융권 과다, 타 컨설팅 실패 이력",
			employees: null,
			fundingPurpose: "서류·실사 관리 + 대환(운전자금)",
			institutions: ["지역신용보증재단", "소상공인시장진흥공단"],
			approvedAmount: "총 5,000만 원 (지역신보 2,000 + 소진공 3,000)",
			situation: "2금융권 과다로 신용 700점대, 다른 컨설팅 업체에서 실패 이력.",
			strategy: "서류 및 실사 대비 철저 관리, 5,000만 원으로 고금리 카드론 대환 성공.",
			keyPoint: "서류·실사 관리 + 고금리 대환.",
			risk: "2금융권 과다, 타 컨설팅 실패.",
			lesson: "다른 곳에서 실패했어도 전략을 바꾸면 됩니다.",
			upsellOpportunity: "고금리 대환, 신용관리 재접촉",
			sourceNote: "부록 업종별 승인 케이스 DB — 인테리어·건설·운수업 (p.131)",
			searchTags: [
				"건설/기타",
				"지역신용보증재단",
				"소상공인시장진흥공단",
				"운전자금",
				"고금리대환",
				"카드론",
				"2금융권",
				"저신용",
				"실사대응",
				"병행조달"
			]
		},
		{
			id: "case-053",
			title: "화물 운수업 (창업 2년 + 기대출 = 매출 5배)",
			industry: "운수업/화물",
			industryCategory: "서비스",
			businessAge: "2년",
			revenue: "연 매출 4,000만 원",
			creditStatus: null,
			debtStatus: "차량 대출 + 개인 신용대출 합산 기대출이 매출의 5배",
			employees: null,
			fundingPurpose: "타이밍·순서 설계(운전자금)",
			institutions: ["소상공인시장진흥공단", "지역신용보증재단"],
			approvedAmount: "총 6,500만 원 (소진공 3,000 + 지역신보 3,500)",
			situation: "업력 2년, 연 매출 4,000만 원, 차량 대출 + 개인 신용대출 합산 기대출이 매출의 5배.",
			strategy: "기관별 시기 맞춰 적절한 타이밍에 순차 접수, 불리한 조건 방어.",
			keyPoint: "타이밍·순서 설계로 초고부채 방어.",
			risk: "기대출이 매출의 5배.",
			lesson: "기대출이 매출의 5배여도 타이밍과 순서를 잘 잡으면 됩니다.",
			upsellOpportunity: "차량 대출 대환, 매출 성장 후 재접촉",
			sourceNote: "부록 업종별 승인 케이스 DB — 인테리어·건설·운수업 (p.131)",
			searchTags: [
				"서비스",
				"소상공인시장진흥공단",
				"지역신용보증재단",
				"운전자금",
				"창업초기",
				"기대출과다",
				"순차조달",
				"병행조달"
			]
		},
		{
			id: "case-054",
			title: "중고차 도소매업 (까다로운 업종)",
			industry: "도소매/중고차",
			industryCategory: "도소매",
			businessAge: "-",
			revenue: null,
			creditStatus: "우수",
			debtStatus: "기대출 적음, 중고차 업종 직접대출 난이도",
			employees: null,
			fundingPurpose: "업종 제한 방어(운전자금)",
			institutions: ["신용보증기금", "소상공인시장진흥공단"],
			approvedAmount: "총 1억 7,000만 원 (신보 1억 + 소공인 7,000)",
			situation: "신용 우수, 기대출 적음, 그러나 중고차 업종 특성상 소상공인 직접 대출이 잘 안 나옴.",
			strategy: "업종 제한 문제를 서류 보완 + 설득으로 방어, 신보 1차 후 5개월 뒤 소공인 추가.",
			keyPoint: "업종 제한을 서류 보완·설득으로 방어(시차 병행).",
			risk: "중고차 업종 직접대출 제한.",
			lesson: "업종이 까다로워도 서류 보완과 설득으로 방어할 수 있습니다.",
			upsellOpportunity: "법인전환·절세, 재고 금융 검토",
			sourceNote: "부록 업종별 승인 케이스 DB — 인테리어·건설·운수업 (p.131)",
			searchTags: [
				"도소매",
				"신용보증기금",
				"소상공인시장진흥공단",
				"운전자금",
				"기대출과다",
				"병행조달"
			]
		},
		{
			id: "case-055",
			title: "식자재 도소매업 (매출 하락 + 신용 저하, 업력 16년)",
			industry: "도소매/식자재",
			industryCategory: "도소매",
			businessAge: "16년",
			revenue: "55억→35억 3년 연속 하락",
			creditStatus: "기업 등급 하락",
			debtStatus: "담당자가 자금 내주려 하지 않음",
			employees: null,
			fundingPurpose: "문제 방어 + 실사 유도(운전자금)",
			institutions: ["소상공인시장진흥공단", "신용보증기금"],
			approvedAmount: "총 1억 7,000만 원 (소진공 7,000 + 신보 1억)",
			situation: "매출 55억→35억으로 3년 연속 하락, 신용·기업 등급 하락, 담당자가 자금 내주려 하지 않음.",
			strategy: "문제 요소 적극 방어, 실사 이끌어내기 위한 끈질긴 설득.",
			keyPoint: "문제 요소 선제 방어 + 실사 유도.",
			risk: "3년 연속 매출 하락·등급 하락.",
			lesson: "매출이 하락해도 사업이 계속 운영 중이라면 방어 논리가 있습니다.",
			upsellOpportunity: "구조조정·비용 컨설팅, 매출 회복 후 재접촉",
			sourceNote: "부록 업종별 승인 케이스 DB — 식자재·도매·기타 (p.132)",
			searchTags: [
				"도소매",
				"소상공인시장진흥공단",
				"신용보증기금",
				"운전자금",
				"저신용",
				"실사대응",
				"매출하락",
				"병행조달"
			]
		},
		{
			id: "case-056",
			title: "향수·방향제 도소매 (신보 5회 거절 극복)",
			industry: "도소매/향수",
			industryCategory: "도소매",
			businessAge: "-",
			revenue: "연 매출 8억",
			creditStatus: "900점대",
			debtStatus: "자본 증자 행정 누락 + 세무사 재무제표 오류로 신보 5회 거절",
			employees: null,
			fundingPurpose: "재무제표 반복 수정(운전자금)",
			institutions: ["소상공인시장진흥공단", "신용보증기금"],
			approvedAmount: "총 2억 8,000만 원 (소진공 8,000 + 신보 2억)",
			situation: "연 매출 8억, 신용 900점대, 자본 증자 행정 누락 + 세무사 재무제표 오류로 신보에서 5번 연속 거절.",
			strategy: "거절 사유 정확히 파악 후 서류 반복 수정, 실사 이끌어내기까지 포기 없이 재도전.",
			keyPoint: "거절 원인(재무제표 오류) 발굴·수정 후 재도전.",
			risk: "재무제표 오류·증자 행정 누락.",
			lesson: "5번 거절당해도 원인을 찾아 수정하면 됩니다. 재무제표 오류는 반드시 먼저 확인하세요.",
			upsellOpportunity: "재무·회계 정기 관리, 경정청구 검토",
			sourceNote: "부록 업종별 승인 케이스 DB — 식자재·도매·기타 (p.132)",
			searchTags: [
				"도소매",
				"소상공인시장진흥공단",
				"신용보증기금",
				"운전자금",
				"재무제표오류",
				"실사대응",
				"재도전",
				"병행조달"
			]
		},
		{
			id: "case-057",
			title: "육류 도소매·정육업 (창업 3년 차)",
			industry: "도소매/정육",
			industryCategory: "도소매",
			businessAge: "3년",
			revenue: "연 매출 4억",
			creditStatus: "900점대",
			debtStatus: "기대출 5,000만 원(무난)",
			employees: null,
			fundingPurpose: "어필 스크립트 + 실사 코칭(운전자금)",
			institutions: ["신용보증기금", "소상공인시장진흥공단"],
			approvedAmount: "총 8,000만 원 (신보 5,000 + 소공인 3,000)",
			situation: "연 매출 4억, 신용 900점대, 기대출 5,000만 원, 비교적 무난한 조건.",
			strategy: "담당자 어필 스크립트 + 실사 코칭으로 두 기관 동시 승인 이끌어냄.",
			keyPoint: "조건이 좋아도 준비(스크립트·코칭)로 결과 극대화.",
			risk: "준비 없이 가면 기대 이하 결과 위험.",
			lesson: "조건이 좋아도 준비 없이 가면 기대 이하의 결과가 나올 수 있습니다.",
			upsellOpportunity: "매출 성장 시 법인전환·추가 자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 식자재·도매·기타 (p.132)",
			searchTags: [
				"도소매",
				"신용보증기금",
				"소상공인시장진흥공단",
				"운전자금",
				"창업초기",
				"기대출과다",
				"실사대응",
				"병행조달"
			]
		},
		{
			id: "case-058",
			title: "페인트 도소매업 (매출 반토막 + 기대출 20억)",
			industry: "도소매/페인트",
			industryCategory: "도소매",
			businessAge: "-",
			revenue: "39억→28억 하락",
			creditStatus: null,
			debtStatus: "기대출 총 20억, 실사 시 담당자 '최대 3,000만' 통보",
			employees: null,
			fundingPurpose: "방어 논리 + 대표 어필(운전자금)",
			institutions: ["소상공인시장진흥공단"],
			approvedAmount: "소진공 스마트 자금 7,000만 원",
			situation: "매출 39억→28억으로 하락, 기대출 총 20억, 실사 시 담당자가 '최대 3,000만 원'이라고 통보.",
			strategy: "사전 대처법 + 방어 논리 완벽 준비, 대표가 직접 적극 어필로 담당자 의견 뒤집기.",
			keyPoint: "담당자 첫 통보를 방어 논리·대표 어필로 뒤집음.",
			risk: "매출 반토막 + 기대출 20억.",
			lesson: "담당자의 첫 통보가 최종 결과가 아닙니다. 준비된 방어 논리로 뒤집을 수 있습니다.",
			upsellOpportunity: "부채 구조조정·대환, 재무 컨설팅",
			sourceNote: "부록 업종별 승인 케이스 DB — 식자재·도매·기타 (p.132)",
			searchTags: [
				"도소매",
				"소상공인시장진흥공단",
				"운전자금",
				"기대출과다",
				"실사대응",
				"매출하락"
			]
		},
		{
			id: "case-059",
			title: "은행 8% 조건 → 정책자금 3% 대체 성공",
			industry: "특수/대환",
			industryCategory: "건설/기타",
			businessAge: "-",
			revenue: null,
			creditStatus: null,
			debtStatus: "은행 한도 3,000만 + 금리 8%대(불리)",
			employees: null,
			fundingPurpose: "정책자금 전환(운전자금)",
			institutions: ["정책자금(업체 맞춤)"],
			approvedAmount: "5,000만 원 승인 (금리 3%대)",
			situation: "은행이 한도 3,000만 원 + 금리 8%대 제시, 조건이 너무 불리해 망설임.",
			strategy: "은행 대출 보류 후 정책자금으로 전환, 업체 맞춤 자금 탐색.",
			keyPoint: "은행 대신 정책자금으로 한도↑·금리↓.",
			risk: "은행 조건 불리(고금리·저한도).",
			lesson: "은행 조건이 나쁘다면 정책자금을 먼저 확인하세요. 더 많은 금액을 더 낮은 금리로 받을 수 있습니다.",
			upsellOpportunity: "고금리 대환, 정기 금리 점검",
			sourceNote: "부록 업종별 승인 케이스 DB — 저신용·고금리·특수 상황 (p.132)",
			searchTags: [
				"건설/기타",
				"정책자금(업체 맞춤)",
				"운전자금",
				"고금리대환",
				"기관전환"
			]
		},
		{
			id: "case-060",
			title: "15% 고금리 대출 → 4.5% 고정금리 대환 성공",
			industry: "특수/대환",
			industryCategory: "건설/기타",
			businessAge: "-",
			revenue: null,
			creditStatus: null,
			debtStatus: "기존 5,000만 원 대출 금리 15%(연 이자 750만)",
			employees: null,
			fundingPurpose: "정부 고정금리 대환(대환)",
			institutions: ["정부 고정금리 대환 제도"],
			approvedAmount: "연 이자 525만 원 절감 (15%→4.5%)",
			situation: "기존 5,000만 원 대출 금리 15%, 연 이자만 750만 원.",
			strategy: "정부 고정금리 대환 제도 연결, 4.5% 고정금리로 갈아타기 성공.",
			keyPoint: "정부 대환 제도로 이자 대폭 절감.",
			risk: "15% 고금리 부담.",
			lesson: "고금리 대출이 있다면 대환 제도를 먼저 확인하세요. 이자 절감만으로도 큰 효과가 있습니다.",
			upsellOpportunity: "절감액 기반 추가 투자·자금 재설계",
			sourceNote: "부록 업종별 승인 케이스 DB — 저신용·고금리·특수 상황 (p.132)",
			searchTags: [
				"건설/기타",
				"정부 고정금리 대환 제도",
				"고금리대환"
			]
		},
		{
			id: "case-061",
			title: "초저신용 (300점대)",
			industry: "특수/저신용",
			industryCategory: "건설/기타",
			businessAge: "-",
			revenue: null,
			creditStatus: "300점대",
			debtStatus: "시중 어디서도 대출 불가",
			employees: null,
			fundingPurpose: "정부 직접 자금(저신용 전용)",
			institutions: ["정부 직접 자금"],
			approvedAmount: "3,000만 원 승인",
			situation: "신용점수 300점대, 시중 어디서도 대출 불가.",
			strategy: "정부 주관 직접 자금(저신용자 전용 트랙) 경로 접근.",
			keyPoint: "저신용자 전용 정부 직접 자금 트랙 활용.",
			risk: "신용 300점대(초저신용).",
			lesson: "신용 300점대에서도 정부 직접 자금 경로가 있습니다. 포기하지 마세요.",
			upsellOpportunity: "성실상환 후 한도 확장, 신용회복 관리",
			sourceNote: "부록 업종별 승인 케이스 DB — 저신용·고금리·특수 상황 (p.132)",
			searchTags: [
				"건설/기타",
				"정부 직접 자금",
				"저신용"
			]
		},
		{
			id: "case-062",
			title: "미소금융 성실 상환 → 한도 2배 확장",
			industry: "특수/저신용",
			industryCategory: "건설/기타",
			businessAge: "-",
			revenue: null,
			creditStatus: "초저신용(1금융권 차단)",
			debtStatus: "-",
			employees: null,
			fundingPurpose: "성실 상환 실적 축적(운전자금)",
			institutions: ["미소금융"],
			approvedAmount: "미소금융 총 2,000만 원 (1,000 → 추가 1,000)",
			situation: "1금융권 차단된 초저신용자, 미소금융 1,000만 원으로 시작.",
			strategy: "연체 없이 성실 상환→기관 신뢰 획득→추가 1,000만 원 승인.",
			keyPoint: "성실 상환으로 다음 기관으로의 징검다리 마련.",
			risk: "초저신용, 1금융권 차단.",
			lesson: "작은 기관에서 성실하게 상환하는 것이 다음 기관으로 가는 징검다리입니다.",
			upsellOpportunity: "신용회복 후 소진공·지역신보 확대",
			sourceNote: "부록 업종별 승인 케이스 DB — 저신용·고금리·특수 상황 (p.132)",
			searchTags: [
				"건설/기타",
				"미소금융",
				"운전자금",
				"저신용"
			]
		},
		{
			id: "case-063",
			title: "1인 사업장 (직원 없음)",
			industry: "특수/1인",
			industryCategory: "건설/기타",
			businessAge: "-",
			revenue: null,
			creditStatus: null,
			debtStatus: "4대보험 직원 없는 1인 사업장",
			employees: "0명(1인)",
			fundingPurpose: "혁신성장촉진자금(시설자금)",
			institutions: ["소상공인시장진흥공단"],
			approvedAmount: "혁신성장촉진자금 5,000만 원",
			situation: "4대 보험 직원 없는 1인 사업장, '직원 없으면 정책자금 불가'라는 편견에 포기 직전.",
			strategy: "'재고 들여오고 장비 교체 시 생산성 2배' 한 줄이 현장 실사에서 결정적 역할.",
			keyPoint: "1인 사업장도 생산성 개선 논리로 승인.",
			risk: "직원 없음(편견 리스크).",
			lesson: "1인 사업장도 정책자금이 가능합니다. '직원 없으면 안 된다'는 편견을 버리세요.",
			upsellOpportunity: "직원 채용 시 고용지원금, 시설 확충 자금",
			sourceNote: "부록 업종별 승인 케이스 DB — 저신용·고금리·특수 상황 (p.132)",
			searchTags: [
				"건설/기타",
				"소상공인시장진흥공단",
				"시설자금",
				"실사대응",
				"매출성장",
				"1인사업장"
			]
		},
		{
			id: "case-064",
			title: "기보 거절 후 전략 전환 (청년창업 등재 오류)",
			industry: "제조/기타",
			industryCategory: "제조",
			businessAge: "2년",
			revenue: "매출 3억",
			creditStatus: "-",
			debtStatus: "감사 등재인이 타 회사 대출 제한 걸린 대표(심사 거절)",
			employees: "5명",
			fundingPurpose: "기관 전환(운전+시설)",
			institutions: ["비특정 기관"],
			approvedAmount: "타 기관 즉시 2억 원 승인",
			situation: "창업 2년 차, 매출 3억, 직원 5명, 조건 완벽하나 감사 등재인이 타 회사 대출 제한 걸린 대표여서 심사 자체가 거절.",
			strategy: "기보 포기 후 타 기관으로 전략 즉시 전환, 요건 재확인 후 빠른 실행.",
			keyPoint: "거절 원인이 '내 문제가 아님'을 파악 후 기관 전환.",
			risk: "임원 등재 구조로 인한 심사 거절.",
			lesson: "거절 사유가 내 문제가 아닐 수도 있습니다. 원인을 파악하고 기관을 바꾸면 됩니다.",
			upsellOpportunity: "지배구조·임원 정비, 고용지원금(직원 5명)",
			sourceNote: "부록 업종별 승인 케이스 DB — 저신용·고금리·특수 상황 (p.132)",
			searchTags: [
				"제조",
				"창업초기",
				"청년",
				"기관전환",
				"재도전"
			]
		}
	]
}, Um = {
	meta: {
		title: "심사 체크포인트",
		source: "김팀장 정책자금 전자책 PART 1 + 부록 승인 케이스 패턴",
		description: "심사·실사에서 기관이 실제로 보는 항목을 구조화. 각 항목별로 심사 관점, 유리/불리 신호, 코치가 취할 액션을 정리. 진단 폼·고객 상세·리포트의 판단 근거로 활용."
	},
	checkpoints: [
		{
			key: "businessAge",
			label: "업력",
			whatReviewersSee: "사업 지속성·안정성. 업력이 짧으면 실적 부족으로 한도가 낮아질 수 있음.",
			favorable: ["업력 3년 이상", "동일 업종 경력 보유(창업 초기라도 강점)"],
			unfavorable: ["업력 1년 미만·창업 극초기", "업력 기준 미달 자금에 무리하게 접근"],
			coachAction: "업력이 짧으면 대표 경력·성장 스토리·창업 특화자금으로 보완. (사례: 매출 0원이어도 10년 경력 기반 청년창업 2억)"
		},
		{
			key: "revenue",
			label: "매출",
			whatReviewersSee: "상환 능력·사업 규모. 신보는 '연 매출의 약 1/6' 보증 공식을 사용.",
			favorable: ["매출 우상향 성장세", "안정적 매출 흐름"],
			unfavorable: ["매출 급락(반토막)", "현금 매출 위주로 신고 매출이 낮음"],
			coachAction: "매출이 낮거나 하락해도 '왜 그런지'와 '운영 지속'을 설명. 현금 매출은 현금영수증·카드 단말기 전환으로 신고 매출에 잡히게."
		},
		{
			key: "credit",
			label: "신용(대표자 신용점수)",
			whatReviewersSee: "연체·대부업·저신용 여부. 상품·기관 선택이 갈림.",
			favorable: ["신용 우수(800~900점대)", "무연체 이력"],
			unfavorable: ["600점대 이하 저신용", "대부업·다중 연체 이력"],
			coachAction: "저신용은 미소금융·지역신보·소진공 특화 자금부터 단계 접근. 신용 회복 직후·기대출 0원은 오히려 강점으로 활용."
		},
		{
			key: "existingDebt",
			label: "기대출(기존 대출·보증 한도)",
			whatReviewersSee: "이미 소진된 보증·대출 한도, 매출 대비 부채비율.",
			favorable: ["기대출 0원(강점)", "기대출이 매출 대비 낮음"],
			unfavorable: ["보증 한도 소진", "기대출이 매출의 수 배(5배·8배 등)"],
			coachAction: "기관·시기·순서를 설계해 순차 신청. 고금리 2금융권·캐피탈은 대환으로 정리. 특례 자금 분할 접근."
		},
		{
			key: "taxArrears",
			label: "세금 체납",
			whatReviewersSee: "국세·지방세 체납은 대부분 기관에서 접수 자체를 막는 강한 결격 사유.",
			favorable: ["국세·지방세 완납"],
			unfavorable: ["세금 체납(1원이라도)"],
			coachAction: "체납은 신청 전 최우선 정리. 체납이 있으면 '문제없이 된다'고 절대 약속하지 말고 정리부터 안내."
		},
		{
			key: "socialInsurance",
			label: "4대보험",
			whatReviewersSee: "4대보험 가입·완납 상태, 상시근로자 수(소상공인 기준 판단).",
			favorable: ["4대보험 완납", "고용 인원 명확"],
			unfavorable: ["4대보험 미납", "상시근로자 수가 소상공인 기준 초과/불명확"],
			coachAction: "완납 확인 + 상시근로자 수로 소상공인 기준 충족 여부 판단. 직원 있으면 고용지원금 병행."
		},
		{
			key: "workplace",
			label: "사업장(실체)",
			whatReviewersSee: "실제 영업 여부·사업장 실체. 자택 사업장은 실사 리스크.",
			favorable: ["실제 영업 명확", "정돈된 사업장"],
			unfavorable: ["자택 사업장", "실체 불명확·영업 흔적 부족"],
			coachAction: "자택이라도 실사 대비를 철저히 하면 가능. 실사 전 사업장 정리·매출 증빙·거래처 자료 준비."
		},
		{
			key: "ceoHistory",
			label: "대표자 이력·구조",
			whatReviewersSee: "대표·임원 등재 구조, 타 회사 대출 제한 여부, 지분율.",
			favorable: ["관련 업종 경력", "깨끗한 임원 구조"],
			unfavorable: ["감사·등재 임원이 대출 제한 대상", "지분 구조 문제"],
			coachAction: "거절 원인이 대표 개인·구조 문제일 수 있음. 원인 파악 후 기관 전환·구조 정비."
		},
		{
			key: "industryCode",
			label: "업종(업종 코드)",
			whatReviewersSee: "사업자등록 업종 코드와 실제 업종 일치 여부, 업종별 취급 제한.",
			favorable: ["실제 업종과 코드 일치", "특화자금 대상 업종"],
			unfavorable: ["업종 코드 불일치(예: 실제 제조인데 도소매)", "생소·취급 거부 업종"],
			coachAction: "실제 제조면 업종 코드를 제조업으로 변경만 해도 조건 개선. 생소 업종은 실제 업무 범위 내 코드 전략적 정비."
		},
		{
			key: "employment",
			label: "고용",
			whatReviewersSee: "고용 인원·고용 증가 실적. 정책자금 가점·고용지원금 연계.",
			favorable: ["고용 증가 실적", "채용 계획"],
			unfavorable: ["1인 사업장(편견 리스크, 단 극복 가능)"],
			coachAction: "고용 증가는 가점·통합고용세액공제 연계. 1인 사업장도 생산성 개선 논리로 승인 가능."
		},
		{
			key: "certification",
			label: "인증(벤처·이노비즈·메인비즈)",
			whatReviewersSee: "벤처·이노비즈·메인비즈 등 인증 보유 시 가점·우대.",
			favorable: ["벤처·이노비즈·메인비즈 인증"],
			unfavorable: ["인증 전무(가점 부재)"],
			coachAction: "인증이 없으면 발표·실사 완성도로 보완하되, 사후 인증 취득을 업셀링으로 제안."
		},
		{
			key: "patent",
			label: "특허",
			whatReviewersSee: "특허 보유 시 기술평가 가점(특히 기보).",
			favorable: ["특허 보유·출원"],
			unfavorable: ["기술 근거 자료 부재"],
			coachAction: "특허·기술을 매출과 연결하는 자료 준비. 특허 있으면 기보 우선."
		},
		{
			key: "researchLab",
			label: "부설연구소",
			whatReviewersSee: "기업부설연구소·연구개발전담부서 인정 여부(기술기업 인정 강력 근거).",
			favorable: ["부설연구소 인정서 보유"],
			unfavorable: ["연구 인력 있으나 미인정"],
			coachAction: "연구 인력이 있으면 부설연구소 설립을 업셀링으로 제안(세액공제+가점)."
		},
		{
			key: "facilityFund",
			label: "시설투자(시설자금)",
			whatReviewersSee: "설비·시설 투자 계획의 구체성, 투자 후 생산성·매출 변화.",
			favorable: ["설비 견적·계약 근거", "투자 후 매출 시뮬레이션"],
			unfavorable: ["투자 근거·견적 부재"],
			coachAction: "'기계 사면 생산량/회전율 이만큼' 인과관계를 숫자로. 견적서·납품 독촉 등 객관 증거 확보."
		},
		{
			key: "workingCapital",
			label: "운전자금",
			whatReviewersSee: "매출·사업 지속성, 자금 사용처의 타당성.",
			favorable: ["매출 흐름·거래처 명확", "자금 사용처 구체적"],
			unfavorable: ["'그냥 돈이 필요' 식의 모호한 목적"],
			coachAction: "운전자금은 재무자료 정리 + '이 돈으로 이렇게 바뀐다'를 명확히."
		},
		{
			key: "businessPlan",
			label: "사업계획서",
			whatReviewersSee: "'왜 지금 이 돈이 필요한지'의 논리, 자금 투입 후 숫자 변화.",
			favorable: ["명확한 인과 논리", "업종 특성 반영"],
			unfavorable: ["논리 부족·일반론"],
			coachAction: "business-plan-questions.json의 질문으로 논리 구성. 업종별 포인트 반영."
		},
		{
			key: "fieldReview",
			label: "실사/면담 대응",
			whatReviewersSee: "실제 영업·자금 사용처·대표 답변의 신뢰성.",
			favorable: ["정돈된 사업장·증빙", "일관된 대표 답변 스크립트"],
			unfavorable: ["준비 부족·불리 요소 노출"],
			coachAction: "field-review-playbook.json으로 실사 전 체크·예상 질문·방어 논리 준비."
		}
	]
}, Wm = {
	meta: {
		title: "신청 전 제한사항 · 5대 체크리스트 · 90일 사전관리",
		source: "김팀장 정책자금 전자책 PART 1",
		description: "사업계획서를 쓰기 전에 통과해야 하는 필수 관문. 세금 체납 등은 강한 경고(즉시 거절) 로직으로 처리. 지금 당장 안 되는 고객은 버리지 말고 '90일 관리 고객'으로 전환."
	},
	preRestrictions: {
		description: "신청 전 반드시 점검할 6가지 제한사항 — 하나라도 걸리면 사업계획서가 무의미할 수 있음",
		items: [
			{
				key: "taxAndInsuranceArrears",
				label: "세금·4대보험 체납",
				detail: "국세·지방세·4대보험 체납은 접수 자체를 막는 결격 사유.",
				severity: "blocker",
				action: "신청 전 완납 정리 필수. 미정리 시 진행 보류."
			},
			{
				key: "recentFinancePattern",
				label: "최근 금융 사용 패턴",
				detail: "최근 연체, 카드론·현금서비스·캐피탈 급증은 상환 위기 신호로 감점.",
				severity: "high",
				action: "신청 전 고금리·단기 채무 정리 및 사용 축소."
			},
			{
				key: "industryCodeMismatch",
				label: "업종 코드 불일치",
				detail: "실제 업종과 사업자등록 업종 코드가 다르면 취급 거부·혜택 제외.",
				severity: "high",
				action: "실제 업무 범위 내에서 업종 코드 정비(예: 실제 제조 → 제조업 코드)."
			},
			{
				key: "excessiveExistingLimit",
				label: "기존 보증·대출 한도 과다",
				detail: "이미 보증·대출 한도가 소진되면 추가 불가 통보를 받기 쉬움.",
				severity: "high",
				action: "기관·시기·순서 설계로 순차 신청, 대환으로 한도 확보, 특례 자금 분할 접근."
			},
			{
				key: "financialStatementIssues",
				label: "재무제표 문제",
				detail: "부채비율 과다, 자본잠식, 가지급금, 손익 악화는 부결의 흔한 원인.",
				severity: "high",
				action: "재무제표 오류·문제 항목을 사전 점검·수정(오류 수정만으로 승인된 사례 다수)."
			},
			{
				key: "businessStatus",
				label: "사업자 상태",
				detail: "휴업, 재창업, 업력 기준 미달, 공동대표 구조 등은 심사에 영향.",
				severity: "medium",
				action: "사업자 상태·지분·대표 구조를 사전 확인하고 필요 시 정비."
			}
		]
	},
	fiveChecklist: {
		description: "진단 폼·고객 상세에 넣을 신청 전 5대 체크리스트 — 이 5가지가 통과돼야 사업계획서가 의미 있음",
		items: [
			{
				key: "employeeCount",
				label: "상시근로자 수",
				why: "소상공인/중소기업 기준 판단, 고용지원금 연계.",
				warnRule: "업종별 상시근로자 기준 초과 시 소상공인 자금 제외 가능"
			},
			{
				key: "financialIndustryClass",
				label: "재무제표 업종 분류",
				why: "실제 업종과 재무·등록 업종 일치 여부로 취급·혜택이 갈림.",
				warnRule: "업종 분류 불일치 시 취급 거부·혜택 제외"
			},
			{
				key: "taxArrears",
				label: "세금 체납 여부",
				why: "가장 강한 결격 사유.",
				warnRule: "세금 체납 1원이라도 있으면 즉시 거절 — 완납 정리 전까지 진행 불가",
				severity: "blocker"
			},
			{
				key: "ownershipRatio",
				label: "대표자 지분율",
				why: "지분·대표 구조가 심사·한도에 영향.",
				warnRule: "지분 구조·공동대표 이슈는 사전 확인"
			},
			{
				key: "existingLoanLimit",
				label: "기대출 한도",
				why: "남은 보증 여력이 실제 한도를 좌우.",
				warnRule: "보증 한도 소진 시 순서 설계·대환·특례 분할 접근 필요"
			}
		]
	},
	preNinetyDayManagement: {
		description: "공고가 뜨기 전 90일 동안 준비할 항목 — 지금 당장 안 되는 고객도 버리지 말고 '90일 관리 고객'으로 전환",
		items: [
			"세금 완납",
			"4대보험 완납",
			"카드론·현금서비스 사용 줄이기",
			"재무제표 정리(오류·부채비율·가지급금 점검)",
			"업종 코드 점검",
			"인증 준비(벤처·이노비즈·메인비즈 등)",
			"고용 증가 계획 정리",
			"사업계획서 초안 준비",
			"최근 매출자료 확보",
			"대표자 신용관리(연체·고금리 채무 정리)"
		]
	}
}, Gm = {
	meta: {
		title: "탈락 원인 진단 · 담당자 대응법",
		source: "김팀장 정책자금 전자책 PART 1 + 부록 승인 케이스 패턴",
		description: "'조건은 맞는데 왜 떨어졌죠?'에 답하기 위한 탈락 원인 목록과, 담당자가 '안 된다'고 할 때의 대응 흐름. 리포트·상담 멘트에 활용."
	},
	rejectionReasons: [
		{
			key: "wrongAgency",
			label: "기관 선택 오류",
			detail: "체급·업종·자금목적에 맞지 않는 기관에 접수.",
			fixable: !0,
			remedy: "적합 기관으로 전환(체급↑ 시 신보, 기술 시 기보/중진공)."
		},
		{
			key: "weakPurpose",
			label: "자금 목적 설명 부족",
			detail: "'돈이 필요하다' 수준의 모호한 목적.",
			fixable: !0,
			remedy: "'이 돈으로 이렇게 바뀐다'를 숫자·인과로 재작성."
		},
		{
			key: "weakBusinessPlan",
			label: "사업계획서 논리 부족",
			detail: "왜 지금·얼마·어디에·상환재원 논리가 약함.",
			fixable: !0,
			remedy: "business-plan-questions.json 질문으로 논리 보강, 업종 특성 반영."
		},
		{
			key: "excessiveDebtVsRevenue",
			label: "매출 대비 기대출 과다",
			detail: "부채가 매출 대비 과도.",
			fixable: !0,
			remedy: "대환·정리 후 순서 설계, 특례 자금 분할 접근."
		},
		{
			key: "arrearsOrDelinquency",
			label: "체납·연체",
			detail: "세금 체납·금융 연체.",
			fixable: !0,
			remedy: "완납·정리 후 재신청(90일 관리 전환)."
		},
		{
			key: "industryCodeIssue",
			label: "업종 코드 문제",
			detail: "실제 업종과 코드 불일치·취급 제한.",
			fixable: !0,
			remedy: "업종 코드 정비 후 특화자금 대상 전환."
		},
		{
			key: "poorFieldReview",
			label: "실사 대응 부족",
			detail: "사업장 정리·증빙·답변 준비 미흡.",
			fixable: !0,
			remedy: "실사 체크리스트·예상 질문·방어 논리 준비."
		},
		{
			key: "lowCeoTrust",
			label: "대표자 신뢰 부족",
			detail: "답변 불일치·준비 부족으로 신뢰 저하.",
			fixable: !0,
			remedy: "대표 답변 스크립트·리허설, 일관된 논리."
		},
		{
			key: "overlappingLimit",
			label: "정책자금 중복 한도 초과",
			detail: "기존 보증·정책자금 한도 소진.",
			fixable: !0,
			remedy: "타 기관 병행·특례 분할·대환으로 한도 확보."
		},
		{
			key: "timingError",
			label: "신청 타이밍 오류",
			detail: "예산 소진·부적절한 시기.",
			fixable: !0,
			remedy: "예산·공고 시기에 맞춰 재신청(연초·분기 특례 공략)."
		},
		{
			key: "officerPersuasionFail",
			label: "담당자 설득 실패",
			detail: "담당자의 첫 통보를 뒤집지 못함.",
			fixable: !0,
			remedy: "방어 논리·자료·대표 어필로 재도전(첫 통보=최종 아님)."
		},
		{
			key: "unsettledTaxInsurance",
			label: "세금/4대보험 미정리",
			detail: "체납·미납 미해결.",
			fixable: !0,
			remedy: "완납 후 진행."
		}
	],
	officerResponsePlaybook: {
		description: "담당자가 '안 된다'고 할 때의 대응 흐름 — 바로 포기하지 않는다",
		flow: [
			"1) 바로 포기하지 않는다(첫 통보는 최종 결과가 아님).",
			"2) 거절 사유를 항목별로 정확히 기록한다.",
			"3) 각 사유를 보완 가능/불가능으로 분류한다.",
			"4) 재도전 가능 시점을 산정한다(예산·서류 정리 기간).",
			"5) 담당자에게 부드럽지만 명확하게 보완·재검토를 요청한다."
		],
		sampleLines: [
			"담당자님, 오늘 말씀 주신 사유를 정확히 이해하고 싶습니다. 어떤 부분이 보완되면 재검토가 가능할까요?",
			"말씀하신 부분은 이렇게 보완하겠습니다. 보완 후 현장 평가(실사) 기회를 한 번만 주실 수 있을까요?",
			"지금 통보가 최종은 아니라고 이해합니다. 보완 자료를 준비해 다시 정식으로 요청드리겠습니다."
		],
		note: "거절 원인이 대표 개인·구조 문제(임원 등재 등)면 보완이 아니라 기관 전환이 답일 수 있음."
	}
}, Km = {
	meta: {
		title: "사업계획서 작성 로직 — 질문 세트",
		source: "김팀장 정책자금 전자책 PART 1",
		description: "OS가 사업계획서 논리를 뽑아주기 위한 질문. 공통 필수 질문 + 업종별 변형 질문. 핵심은 '왜 지금 이 돈이 필요한지'와 '자금 투입 후 숫자가 어떻게 바뀌는지'."
	},
	coreQuestions: [
		"왜 자금이 필요한가? (지금이어야 하는 이유)",
		"어디에 쓸 것인가? (사용처를 항목별로)",
		"자금 투입 후 매출/수익/고용이 어떻게 변하는가? (숫자로)",
		"현재 문제가 무엇인가? (병목·손실 지점)",
		"이 문제가 해결되면 어떤 숫자가 개선되는가?",
		"기존 부채는 어떻게 관리할 것인가?",
		"상환 재원은 무엇인가?",
		"대표자의 실행 역량은 무엇인가? (경력·이력)"
	],
	industryQuestions: [
		{
			industry: "음식점·외식",
			focus: [
				"회전율",
				"배달 수수료",
				"고정비",
				"설비 병목"
			],
			questions: [
				"피크타임 테이블 회전율과 대기·거절 손실은 얼마인가?",
				"배달 수수료·광고비가 매출에서 차지하는 비중은?",
				"설비를 교체/추가하면 처리량·회전율이 얼마나 오르는가?",
				"고정비(임대·인건비)를 어떻게 줄일 계획인가?"
			]
		},
		{
			industry: "제조업",
			focus: [
				"설비",
				"납기",
				"불량률",
				"생산성"
			],
			questions: [
				"설비 부족으로 거절 중인 주문·놓친 발주 수량은?",
				"노후 설비로 인한 불량률·납기 미준수 정도는?",
				"설비 도입 후 생산량·생산성은 몇 배 오르는가?",
				"거래처 발주 계획·납품 독촉 등 객관 증거가 있는가?"
			]
		},
		{
			industry: "온라인 쇼핑몰·유통",
			focus: [
				"광고비",
				"정산 지연",
				"재고 선매입",
				"마진"
			],
			questions: [
				"광고비 대비 전환·마진 구조는 어떻게 개선할 것인가?",
				"정산 지연으로 인한 현금 공백은 얼마인가?",
				"재고 선매입 자금이 매출로 이어지는 회전 주기는?",
				"유료 광고→무료 노출 등 마진 개선 계획은?"
			]
		},
		{
			industry: "서비스업",
			focus: [
				"객단가",
				"회전율",
				"인력 구조"
			],
			questions: [
				"객단가와 재방문율을 어떻게 올릴 것인가?",
				"장비/시설 개선으로 회전율이 얼마나 오르는가?",
				"인력 구조·인건비를 어떻게 최적화할 것인가?"
			]
		}
	],
	coachNote: "사례에서 반복 확인: '장사가 어렵다'가 아니라 배달 수수료·고정비·설비 부족·리뉴얼 이후 매출 변화처럼 심사기관이 이해할 수 있는 숫자로 풀어야 한다.",
	purposeQuestionChains: [
		{
			key: "facility",
			label: "시설자금 (기계구입·설비교체·공장)",
			match: [
				"시설자금",
				"기계구입",
				"설비교체",
				"공장매입",
				"차량구입",
				"인테리어"
			],
			chain: [
				"도입할 기계(설비)명은 무엇인가요?",
				"견적서는 받아두셨나요? (금액·업체)",
				"왜 이 설비가 지금 필요한가요?",
				"도입 후 생산량이 얼마나 증가하나요? (%)",
				"매출은 얼마나 증가할 것으로 보나요?",
				"납기는 얼마나 줄어드나요?",
				"인건비는 얼마나 절감되나요?"
			]
		},
		{
			key: "advertising",
			label: "광고비",
			match: ["광고비"],
			chain: [
				"광고를 어디에 집행할 계획인가요? (채널)",
				"광고 예산은 월 얼마인가요?",
				"목표 ROAS(광고 대비 매출)는 어떻게 되나요?",
				"신규 고객이 몇 명이나 늘어날 것으로 보나요?",
				"매출 증가는 얼마로 예상하나요?",
				"그 근거(과거 광고 성과 데이터)가 있나요?"
			]
		},
		{
			key: "inventory",
			label: "재고매입",
			match: ["재고매입"],
			chain: [
				"어떤 재고(품목)를 선매입하나요?",
				"재고 회전 주기는 며칠인가요?",
				"선매입하면 원가·마진이 얼마나 개선되나요?",
				"품절로 놓친 매출이 있었나요? (기회 손실)",
				"재고 확보 후 매출 증가 예상은 얼마인가요?",
				"정산 주기와 현금 공백은 어느 정도인가요?"
			]
		},
		{
			key: "labor",
			label: "인건비",
			match: ["인건비"],
			chain: [
				"몇 명을, 어떤 직무로 채용하나요?",
				"채용 후 처리량·매출이 어떻게 변하나요?",
				"청년 채용인가요? (가점·지원금 연계)",
				"4대보험 가입 계획은 어떻게 되나요?",
				"인건비 회수(손익분기) 시점은 언제인가요?"
			]
		},
		{
			key: "materials",
			label: "원재료",
			match: ["원재료"],
			chain: [
				"주요 원재료와 매입처는 어디인가요?",
				"선결제하면 단가가 얼마나 내려가나요?",
				"원재료 확보 후 생산·매출 증가 예상은?",
				"재고 보관·회전 계획은 어떻게 되나요?"
			]
		},
		{
			key: "refinance",
			label: "고금리 대환",
			match: ["고금리 대환"],
			chain: [
				"대환 대상 대출은 어디, 얼마, 금리 몇 %인가요?",
				"대환 후 월 이자가 얼마나 절감되나요?",
				"절감된 금액을 어디에 쓸 계획인가요?",
				"연체 없이 상환해 온 이력이 있나요?"
			]
		},
		{
			key: "rent",
			label: "임차료",
			match: ["임차료"],
			chain: [
				"임차료가 매출에서 차지하는 비중은?",
				"보증금 인상·이전 등 특별한 사유가 있나요?",
				"임차료 확보 후 몇 개월의 운영이 안정되나요?"
			]
		},
		{
			key: "workingGeneral",
			label: "운전자금 일반",
			match: ["운전자금", "기타"],
			chain: [
				"자금을 항목별로 어디에 쓸 계획인가요?",
				"이 자금으로 몇 개월의 운영이 확보되나요?",
				"자금 투입 후 매출·수익이 어떻게 변하나요?",
				"상환 재원은 무엇인가요?"
			]
		},
		{
			key: "startup",
			label: "창업자금",
			match: ["창업자금"],
			chain: [
				"이 업을 할 수 있는 경력·기술이 있나요?",
				"초기 자금 사용 내역(항목별)은?",
				"손익분기 도달 시점은 언제로 보나요?",
				"첫 거래처·고객 확보 계획은?"
			]
		},
		{
			key: "emergency",
			label: "긴급자금",
			match: ["긴급자금"],
			chain: [
				"긴급한 사유(위기 원인)는 무엇인가요?",
				"이 자금으로 무엇부터 해결하나요?",
				"위기 이후 정상화 계획은 어떻게 되나요?"
			]
		},
		{
			key: "lowCreditFund",
			label: "저신용자금",
			match: ["저신용자금"],
			chain: [
				"신용이 하락한 원인은 무엇인가요?",
				"현재 연체·고금리 채무는 정리되었나요?",
				"소액부터 성실 상환할 계획이 있나요?"
			]
		}
	]
}, qm = {
	meta: {
		title: "상담/클로징/서류요청/반박 멘트 스크립트",
		source: "김팀장 정책자금 전자책 PART 1 + 부록 승인 케이스 패턴",
		description: "상담 전 과정에서 바로 복사해 쓸 수 있는 멘트 모음. 카테고리별로 정리해 고객 상세·리포트의 메시지 생성과 AI 코치 멘트에 활용."
	},
	scriptGroups: [
		{
			key: "firstConsultQuestions",
			label: "첫 상담 질문",
			scripts: [
				"지금 가장 급하게 필요한 자금 용도와 희망 금액은 얼마인가요?",
				"자금을 어디에 쓰실 계획인지 항목별로 말씀해 주실 수 있을까요?",
				"국세·지방세 체납이나 4대보험 미납 이력이 있으신가요?",
				"기존 대출·정책자금·보증 이력이 있나요? (기관·잔액 포함)",
				"대표님 개인 신용점수나 최근 연체 이력을 알고 계신가요?",
				"직원(상시근로자)은 몇 분이신가요? 최근 늘거나 줄었나요?",
				"설비·시설 투자나 창업, 기술 개발 계획이 있으신가요?",
				"자금이 언제까지 필요하신가요? (긴급도 확인)"
			]
		},
		{
			key: "agencyRecommendation",
			label: "기관 추천 설명 멘트",
			scripts: [
				"대표님 규모라면 소상공인 기관(소진공·지역신보)부터 접근하는 게 가장 빠릅니다.",
				"매출과 성장세를 보면 소상공인 기관 한도로는 아쉬워서, 신용보증기금으로 체급을 올려 한도를 노려보겠습니다.",
				"기술력·특허가 있으시니 매출보다 기술평가로 승부하는 기술보증기금이 유리합니다.",
				"제조·시설투자에는 중소벤처기업진흥공단 직접대출이 금리 면에서 가장 좋습니다.",
				"신용이 걱정되시면 미소금융으로 급한 고금리부터 정리하고, 지역신보·소진공으로 순서를 잡겠습니다.",
				"숙박업 리모델링이라면 지자체 관광진흥기금을 먼저 확인해 더 낮은 금리를 노리겠습니다."
			]
		},
		{
			key: "documentRequest",
			label: "서류 요청 멘트",
			scripts: [
				"진행을 위해 사업자등록증, 부가세과세표준증명, 재무제표(또는 손익자료)를 먼저 준비 부탁드립니다.",
				"국세·지방세 납세증명서와 4대보험 가입자명부도 함께 주시면 빠르게 검토하겠습니다.",
				"시설자금은 설비 견적서나 계약(예정) 자료가 있으면 한도 산정에 큰 도움이 됩니다.",
				"사진이나 파일 어떤 형태로 보내주셔도 됩니다. 준비 어려우신 항목은 말씀 주시면 방법을 안내드리겠습니다."
			]
		},
		{
			key: "costObjection",
			label: "비용 부담 대응",
			scripts: [
				"대표님, 지금 바로 큰 비용을 쓰자는 의미보다는 가능성이 있는 기관과 순서를 먼저 정확히 잡아보자는 취지입니다.",
				"실제 실행 여부와 규모는 한도가 확인된 뒤 대표님이 결정하시면 됩니다. 우선 무료로 방향만 잡아드릴게요.",
				"수수료는 실제 집행(승인·실행) 시점을 기준으로 발생하고, 절차는 사전에 투명하게 안내드립니다."
			]
		},
		{
			key: "competitorComparison",
			label: "타 업체 비교 대응",
			scripts: [
				"비교해보시는 건 당연합니다. 다만 정책자금은 단순 수수료보다 어떤 기관을 어떤 순서로 들어가느냐가 결과를 많이 좌우합니다.",
				"저는 그 기관 설계와 서류 완성도, 실사 대응으로 결과를 만들어 드리겠습니다.",
				"같은 조건이라도 준비 없이 가면 기대 이하의 결과가 나올 수 있어, 준비의 차이를 보여드리겠습니다."
			]
		},
		{
			key: "noGuaranteeNotice",
			label: "승인 보장 불가 안내",
			scripts: [
				"정책자금은 기관 심사 결과에 따라 최종 승인·한도·금리가 결정되며, 승인·한도를 보장하지는 않습니다.",
				"저희는 최적 기관 선정·서류 설계·접수 순서로 가능성을 최대한 높이는 역할을 합니다.",
				"'무조건 된다'는 약속은 드리지 않습니다. 대신 가능성을 정확히 진단하고 준비를 도와드립니다."
			]
		},
		{
			key: "reContact",
			label: "재상담 유도",
			scripts: [
				"대표님, 지난 상담 이후 검토를 이어가고 있는데 좋은 방향이 보여 짧게 연락드립니다.",
				"다음 단계 준비 관련해 10분만 통화 가능하실까요? 편하신 시간을 알려주세요.",
				"지난번 문의주신 정책자금 건, 자료 확인 전이라 정확한 한도 안내가 어려워 다시 연락드립니다. 회신 주시면 바로 정리해 드리겠습니다."
			]
		},
		{
			key: "preContract",
			label: "계약 전 안내",
			scripts: [
				"진행 전 안내드립니다. 정책자금은 심사 결과에 따라 승인·한도·금리가 결정되며 보장되지 않습니다.",
				"컨설팅 범위는 전략 수립·서류 준비·심사/실사 대응·가점 방향·승인 후 점검입니다.",
				"수수료와 절차는 사전에 투명하게 안내드리고, 환불·연장 기준도 계약서에 명시합니다."
			]
		},
		{
			key: "riskNotice",
			label: "리스크 고지",
			scripts: [
				"세금 체납·4대보험 미납이 있으면 접수 자체가 막히니 먼저 정리하셔야 합니다.",
				"자료 제출이 늦어지면 접수 시기를 놓쳐 다음 예산 배정까지 지연될 수 있습니다.",
				"재무제표 오류·부채비율 문제는 부결의 흔한 원인이라 사전에 함께 점검하겠습니다."
			]
		},
		{
			key: "afterCare",
			label: "사후관리 멘트",
			scripts: [
				"이번 승인 후 6~12개월 뒤에는 추가 자금이나 더 좋은 조건으로 재조달이 가능한 시점이 옵니다. 그때 다시 챙겨드리겠습니다.",
				"직원을 채용하셨다면 고용지원금·세액공제를 함께 점검해 드릴게요.",
				"성실 상환 이력이 쌓이면 한도가 확장되니, 상환 관리도 함께 도와드리겠습니다."
			]
		},
		{
			key: "officerResponse",
			label: "담당자 대응",
			scripts: [
				"담당자님, 말씀 주신 사유를 정확히 이해하고 싶습니다. 어떤 부분이 보완되면 재검토가 가능할까요?",
				"말씀하신 부분은 이렇게 보완하겠습니다. 보완 후 현장 평가(실사) 기회를 한 번만 주실 수 있을까요?",
				"지금 통보가 최종은 아니라고 이해합니다. 보완 자료를 준비해 다시 정식으로 요청드리겠습니다."
			]
		}
	]
}, Jm = {
	meta: {
		title: "업셀링 항목 카탈로그",
		source: "김팀장 정책자금 전자책 PART 1 + 컨설팅 확장 로직",
		description: "정책자금 이후 자연스럽게 연결할 수 있는 추가 컨설팅 항목. 각 항목별 추천 조건·상담 멘트·필요 자료·정책자금과의 연결 이유·주의사항을 정리."
	},
	upsells: [
		{
			key: "employmentSubsidy",
			name: "고용지원금",
			recommendCondition: "직원(상시근로자)이 있거나 채용 예정인 경우",
			consultingScript: "직원을 고용 중이시면 청년내일채움·고용촉진장려금·두루누리 등 받을 수 있는 인건비 지원이 있는지 함께 점검해 드릴게요.",
			requiredDocuments: [
				"4대보험 가입자명부",
				"근로계약서",
				"급여대장"
			],
			linkReason: "정책자금(융자)로는 채용 후 인건비 부담이 남는데, 고용지원금으로 상환 없는 인건비 절감을 병행할 수 있음.",
			cautions: ["지원 요건·기간 확인", "고용 유지 조건 준수 필요"]
		},
		{
			key: "corporateResearchLab",
			name: "기업부설연구소",
			recommendCondition: "R&D·기술 인력 보유(제조·IT·기술 기업)",
			consultingScript: "연구·개발 인력이 있으시면 부설연구소(또는 연구개발전담부서) 인정으로 R&D 세액공제와 정책자금 가점을 동시에 확보할 수 있어요.",
			requiredDocuments: [
				"연구인력 명단·학력/경력",
				"연구 공간 도면",
				"연구개발 활동 자료"
			],
			linkReason: "기보·중진공 기술평가 가점과 연결되고, 세액공제로 절세 효과까지.",
			cautions: ["인정 요건(인력·공간) 충족 필요", "사후 관리 의무"]
		},
		{
			key: "venture",
			name: "벤처기업 확인",
			recommendCondition: "기술력·특허·연구소·R&D 요건 충족 기업",
			consultingScript: "기술 요건을 갖추셨다면 벤처기업 확인으로 법인세·취득세 감면과 기보·중진공 우대까지 연결됩니다.",
			requiredDocuments: [
				"기술 관련 증빙",
				"특허·인증서",
				"재무자료"
			],
			linkReason: "정책자금 심사 가점 + 세제 혜택 동시.",
			cautions: ["유형별(벤처투자·연구개발·혁신성장) 요건 상이"]
		},
		{
			key: "innobiz",
			name: "이노비즈(기술혁신형)",
			recommendCondition: "기술혁신 역량 보유 중소기업",
			consultingScript: "기술혁신 역량이 있으시면 이노비즈 인증으로 정책자금·판로·R&D에서 가점을 받을 수 있습니다.",
			requiredDocuments: [
				"기술혁신 활동 자료",
				"재무제표",
				"기술 인력 현황"
			],
			linkReason: "정책자금·정부지원사업 가점, 신뢰도 상승.",
			cautions: ["평가 지표 충족 필요", "3년 주기 재평가"]
		},
		{
			key: "mainbiz",
			name: "메인비즈(경영혁신형)",
			recommendCondition: "경영혁신 역량 보유(비기술 혁신 포함)",
			consultingScript: "기술보다 경영·마케팅 혁신 강점이 있으시면 메인비즈 인증으로 정책자금 우대를 받을 수 있어요.",
			requiredDocuments: ["경영혁신 활동 자료", "재무제표"],
			linkReason: "기술 요건이 약한 기업의 인증 대안, 정책자금 가점.",
			cautions: ["평가 지표 충족 필요"]
		},
		{
			key: "taxCredit",
			name: "세액공제",
			recommendCondition: "고용 증가·R&D·설비 투자가 있는 경우",
			consultingScript: "고용 증가·연구개발·설비 투자가 있으시면 통합고용세액공제·연구인력개발비 공제·통합투자세액공제를 놓치지 않게 챙겨드릴게요.",
			requiredDocuments: [
				"고용 증감 자료",
				"R&D 비용 내역",
				"투자 자산 내역",
				"재무제표"
			],
			linkReason: "정책자금으로 투자·고용한 결과를 세액공제로 회수.",
			cautions: ["요건·한도 확인", "사후 추징 요건 주의"]
		},
		{
			key: "corporateTaxSaving",
			name: "법인 절세",
			recommendCondition: "매출 규모 있는 법인(예: 매출 10억 이상)",
			consultingScript: "규모 있는 법인은 가지급금 정리·대표 급여/상여 설계·정관·임원보수 규정 정비로 법인세를 줄일 여지가 큽니다.",
			requiredDocuments: [
				"재무제표",
				"정관·임원보수 규정",
				"가지급금 내역"
			],
			linkReason: "정책자금 상담으로 확보한 재무 데이터를 절세 설계로 확장.",
			cautions: ["세무 전문가 협업 필요", "법적 요건 준수"]
		},
		{
			key: "corporateConversion",
			name: "법인전환",
			recommendCondition: "매출이 커진 개인사업자",
			consultingScript: "매출이 커진 개인사업자는 법인전환으로 세율 구조·대외 신뢰도·정책자금 한도 면에서 유리해질 수 있어요.",
			requiredDocuments: ["개인사업 재무자료", "자산·부채 현황"],
			linkReason: "법인 전환 후 정책자금 한도·신용도 상승.",
			cautions: ["전환 비용·양도세 등 사전 검토", "전환 시점 판단 중요"]
		},
		{
			key: "taxReclaim",
			name: "경정청구",
			recommendCondition: "과거 과다 납부 세금이 의심되는 경우(재무제표 오류 이력 포함)",
			consultingScript: "과거에 놓친 공제·과다 납부가 있으면 경정청구로 환급을 받을 수 있어요. 재무·세무 자료를 함께 점검해 드릴게요.",
			requiredDocuments: ["과거 재무제표·세무신고 자료"],
			linkReason: "정책자금 상담 중 발견한 재무·회계 이슈를 환급 기회로 연결.",
			cautions: ["청구 기한(통상 5년) 확인", "세무 전문가 검토"]
		},
		{
			key: "govProject",
			name: "정부지원사업/R&D",
			recommendCondition: "기술·아이디어·창업 초기·수출 등 무상지원 가능성",
			consultingScript: "기술·아이디어가 있으시면 창업패키지·스마트공장·R&D 과제 등 상환 부담 없는 정부지원사업을 함께 제안드릴게요.",
			requiredDocuments: [
				"사업/기술 개발 계획",
				"기술 자료",
				"재무자료"
			],
			linkReason: "대출(정책자금) 부담을 무상지원으로 일부 대체.",
			cautions: ["경쟁·정산 까다로움", "수행 역량 필요"]
		},
		{
			key: "exportVoucher",
			name: "수출 지원사업·무역금융",
			recommendCondition: "수출 실적·계획이 있는 경우",
			consultingScript: "수출 실적·계획이 있으시면 수출 지원사업(수출성장패키지 등)과 무역보험·무역금융 연계로 다음 상담 주제를 만들 수 있어요.",
			requiredDocuments: ["수출 실적 자료", "거래처·계약 자료"],
			linkReason: "수출 기업의 해외 마케팅·인증·물류 비용 지원.",
			cautions: ["지원 분야·한도 확인"]
		},
		{
			key: "startupTaxRelief",
			name: "창업감면·청년창업 지원",
			recommendCondition: "창업 초기·청년 대표",
			consultingScript: "창업 초기·청년 대표시면 창업중소기업 세액감면과 청년창업 지원, 소진공·재단 창업 자금을 함께 챙길 수 있어요.",
			requiredDocuments: ["사업자등록증", "대표 나이·창업일 확인 자료"],
			linkReason: "창업 자금(정책자금)과 세액감면·지원사업을 묶어 초기 부담 최소화.",
			cautions: ["업종·지역·연령 요건 확인"]
		},
		{
			key: "businessSuccession",
			name: "가업승계·자산 컨설팅",
			recommendCondition: "규모 있는 법인·장업력 기업",
			consultingScript: "규모 있는 법인은 가업승계 준비·대표 자산 설계까지 장기 파트너십으로 발전시킬 수 있어요.",
			requiredDocuments: ["재무제표", "지분·자산 현황"],
			linkReason: "정책자금 관계를 장기 자산·승계 컨설팅으로 확장.",
			cautions: ["장기 설계·세무 전문가 협업 필요"]
		}
	]
}, Ym = {
	meta: {
		title: "업셀링 판단 로직(트리거 규칙)",
		source: "김팀장 정책자금 전자책 PART 1 + 컨설팅 확장 로직",
		description: "고객 입력값·상태에 따라 어떤 업셀링을 언제 제안할지 자동 판단하는 트리거 규칙. funding-upsells.json 카탈로그의 key 를 참조."
	},
	rules: [
		{
			trigger: "직원 있음(상시근로자 ≥ 1)",
			recommendKeys: ["employmentSubsidy"],
			note: "채용 인건비 지원 병행"
		},
		{
			trigger: "직원 증가(고용 증가 실적)",
			recommendKeys: ["taxCredit"],
			note: "통합고용세액공제"
		},
		{
			trigger: "제조·기술·특허 보유",
			recommendKeys: [
				"corporateResearchLab",
				"venture",
				"innobiz"
			],
			note: "연구소·벤처·이노비즈 인증"
		},
		{
			trigger: "매출 10억 이상 법인",
			recommendKeys: ["corporateTaxSaving", "businessSuccession"],
			note: "절세·정관·임원보수·법인 리스크 관리"
		},
		{
			trigger: "창업 초기·청년 대표",
			recommendKeys: ["startupTaxRelief", "govProject"],
			note: "창업감면·청년창업·소진공/재단"
		},
		{
			trigger: "수출 실적/계획 있음",
			recommendKeys: ["exportVoucher"],
			note: "수출 지원사업·무역금융"
		},
		{
			trigger: "R&D 가능성(기술 개발)",
			recommendKeys: ["govProject", "corporateResearchLab"],
			note: "무상지원금/R&D 우선 검토"
		},
		{
			trigger: "개인사업자 매출 증가",
			recommendKeys: ["corporateConversion"],
			note: "법인전환 검토"
		},
		{
			trigger: "재무제표 오류·과다 납부 의심",
			recommendKeys: ["taxReclaim"],
			note: "경정청구 환급 검토"
		},
		{
			trigger: "자금 승인 후 6~12개월 경과",
			recommendKeys: [
				"employmentSubsidy",
				"taxCredit",
				"venture",
				"innobiz"
			],
			note: "추가 자금·인증·세액공제 재접촉 타이밍"
		}
	],
	reContactTiming: {
		description: "자금 승인 후 재접촉 스케줄",
		windows: [{
			afterMonths: 6,
			action: "성실 상환 확인 + 추가 자금·인증 가능성 점검"
		}, {
			afterMonths: 12,
			action: "재조달(더 좋은 조건) + 세액공제·절세 정산"
		}]
	}
}, Xm = {
	meta: {
		title: "계약/고객 보호 고지",
		source: "김팀장 정책자금 전자책 PART 1 (컨설팅 범위·수수료·고객 보호)",
		description: "OS가 신뢰를 주기 위해 계약 전 반드시 고지할 항목. 승인 보장 불가, 컨설팅 범위, 수수료 발생 시점, 고객 귀책 리스크를 투명하게 안내."
	},
	consultingScope: [
		"신청 전략 수립(기관·순서·타이밍 설계)",
		"사업계획서·제출자료 준비",
		"심사·실사 대응 코칭",
		"가점·인증 방향 제시(벤처·이노비즈·연구소 등)",
		"승인 후 추가 자금·재접촉 점검"
	],
	preContractNotices: [
		{
			key: "noGuarantee",
			label: "승인 보장 불가",
			text: "정책자금은 기관 심사 결과에 따라 최종 승인·한도·금리가 결정되며, 어떤 경우에도 승인·한도를 보장하지 않습니다."
		},
		{
			key: "customerFault",
			label: "고객 귀책 사유 체크",
			text: "체납·연체 미정리, 자료 미제출, 사실과 다른 정보 제공 등 고객 귀책 사유로 인한 부결·지연은 컨설팅 범위 밖입니다."
		},
		{
			key: "documentRisk",
			label: "자료 미제출 리스크",
			text: "요청 서류가 늦어지면 접수 시기를 놓쳐 다음 예산 배정까지 지연될 수 있습니다."
		},
		{
			key: "arrearsRisk",
			label: "체납·연체 미정리 리스크",
			text: "세금 체납·금융 연체가 정리되지 않으면 접수 자체가 불가할 수 있어, 정리 전에는 진행이 제한됩니다."
		},
		{
			key: "scopeNotice",
			label: "컨설팅 범위 안내",
			text: "컨설팅은 전략·서류·심사 대응 지원이며, 대출 실행·금리 결정 권한은 기관에 있습니다."
		},
		{
			key: "feeTiming",
			label: "수수료 발생 시점 안내",
			text: "수수료 및 진행 절차는 사전에 투명하게 안내드리며, 실제 집행(승인·실행) 시점을 기준으로 발생합니다."
		},
		{
			key: "refundExtension",
			label: "환불/연장 기준 안내",
			text: "부결·지연 시 환불·연장 기준을 계약서에 명시하여 사전에 안내드립니다."
		}
	],
	coachNote: "고객 보호와 투명한 고지가 신뢰의 핵심. 절대 '무조건 승인'을 약속하지 말 것."
}, Zm = {
	meta: {
		title: "실사/면담 준비 플레이북",
		source: "김팀장 정책자금 전자책 PART 1 + 부록 승인 케이스 패턴",
		description: "실사·면담 전에 OS가 체크·준비시켜야 할 항목. '전문가처럼 보이게 만드는' 핵심 기능. 담당자 앞에서 대표가 흔들리지 않도록 준비."
	},
	preReviewChecklist: [
		{
			key: "workplaceTidiness",
			label: "사업장 정리 상태",
			detail: "실제 영업 중임이 한눈에 보이도록 정돈."
		},
		{
			key: "realOperation",
			label: "실제 영업 여부 증빙",
			detail: "영업 흔적·운영 자료(POS·예약·주문 내역 등)."
		},
		{
			key: "salesEvidence",
			label: "매출 증빙",
			detail: "부가세·카드매출·정산내역 등 매출 근거."
		},
		{
			key: "assetEvidence",
			label: "설비/재고/거래처 자료",
			detail: "설비 목록·재고·거래처 계약/발주 자료."
		},
		{
			key: "fundUseEvidence",
			label: "자금 사용처 증빙",
			detail: "견적서·계약(예정)·투자 계획 등 자금이 어디로 가는지."
		},
		{
			key: "ceoScript",
			label: "대표 답변 스크립트",
			detail: "예상 질문에 대한 일관된 답변 준비(리허설)."
		},
		{
			key: "expectedQuestions",
			label: "예상 질문",
			detail: "담당자가 물을 법한 질문 리스트업."
		},
		{
			key: "weaknessDefense",
			label: "불리한 요소 방어 논리",
			detail: "저신용·기대출·매출하락 등 약점별 방어 논리."
		},
		{
			key: "materialsForOfficer",
			label: "담당자에게 보여줄 자료",
			detail: "핵심 근거를 한 부로 정리해 즉시 제시."
		}
	],
	commonQuestions: [
		"이 자금을 정확히 어디에 쓰실 건가요?",
		"매출이 낮은/하락한 이유는 무엇인가요?",
		"기존 대출이 많은데 상환은 어떻게 하실 건가요?",
		"설비를 도입하면 매출이 정말 오르나요? 근거가 있나요?",
		"사업장이 자택인데 실제로 영업하시나요?"
	],
	defenseByWeakness: [
		{
			weakness: "저신용",
			defense: "신용 회복 이력·성실 상환 계획·기대출 0원 등 강점으로 상쇄."
		},
		{
			weakness: "기대출 과다",
			defense: "매출 대비 상환 여력·대환 계획·자금 사용의 생산성 강조."
		},
		{
			weakness: "매출 하락/반토막",
			defense: "'사업 지속 운영 중'과 회복 계획을 숫자로 설명."
		},
		{
			weakness: "자택 사업장",
			defense: "실제 영업 증빙·거래처 자료로 실체 입증."
		},
		{
			weakness: "현금 매출 위주",
			defense: "현금영수증·장부로 실제 매출 근거 제시."
		}
	],
	coachNote: "담당자의 첫 통보가 최종 결과가 아니다. 준비된 방어 논리와 대표의 적극 어필로 '최대 3,000만' 통보가 7,000만으로 뒤집힌 사례가 있다. 실사를 '이끌어내는' 것 자체가 전략."
};
//#endregion
//#region src/tools/policyFunding/engine/caseMatcher.ts
function Qm(e) {
	if (!e) return null;
	let t = e.match(/(\d+(?:\.\d+)?)\s*년/);
	if (t) return parseFloat(t[1]);
	let n = e.match(/(\d+)\s*개월/);
	return n ? parseInt(n[1], 10) / 12 : null;
}
function $m(e) {
	return [
		.5,
		2,
		5,
		8
	][e] ?? 2;
}
function eh(e) {
	if (!e) return null;
	let t = /월\s*매출/.test(e), n = [...e.matchAll(/(\d+(?:\.\d+)?)\s*억/g)].map((e) => parseFloat(e[1]));
	if (n.length) return n[n.length - 1];
	let r = e.match(/(\d[\d,]*)\s*만/);
	if (r) {
		let e = parseInt(r[1].replace(/,/g, ""), 10) / 1e4;
		return t ? e * 12 : e;
	}
	return null;
}
function th(e) {
	return e ? /900|우수/.test(e) ? 3 : /800|700|보통/.test(e) ? 2 : /600|낮|저신용|등급 하락/.test(e) ? 1 : /300|초저신용|바닥/.test(e) ? 0 : null : null;
}
function nh(e) {
	return e.veryLowCredit ? 0 : e.lowCredit ? 1 : e.highCredit ? 3 : e.input.credit === "보통" ? 2 : null;
}
function rh(e) {
	if (!e) return null;
	if (/1인|0명|없/.test(e)) return 0;
	let t = e.match(/(\d+)\s*명/);
	return t ? parseInt(t[1], 10) : null;
}
function ih(e) {
	return [
		0,
		2,
		7,
		12
	][e] ?? 2;
}
function ah(e, t, n, r) {
	return e === null || t === null ? r * .5 : r * Math.max(0, 1 - Math.abs(e - t) / n);
}
function oh(e) {
	return {
		운전자금: "운전자금",
		시설자금: "시설자금",
		창업자금: "창업초기",
		저신용자금: "저신용",
		긴급자금: "긴급자금"
	}[e] ?? "운전자금";
}
function sh(e, t, n) {
	let r = 0;
	e.industryCategory === t.industryCategory && (r += 24);
	let i = oh(t.input.purpose);
	(e.fundingPurpose.includes(t.input.purpose) || e.searchTags.includes(i)) && (r += 14);
	let a = new Set(e.searchTags), o = t.tags.filter((e) => e !== t.industryCategory && a.has(e)).length;
	r += Math.min(10, o * 4);
	let s = e.searchTags.join(" ") + " " + e.situation + " " + e.strategy + " " + e.keyPoint, c = 0;
	for (let e of t.strengthKeywords) s.includes(e) && (c += 1);
	return r += Math.min(12, c * 4), e.institutions.some((e) => e.includes(n) || n.includes(e)) && (r += 10), r += ah(Qm(e.businessAge), $m(t.yearsIdx), 8, 8), r += ah(eh(e.revenue), t.revenueEok, 15, 8), r += ah(th(e.creditStatus), nh(t), 3, 6), /법인/.test(e.industry + e.title + s) === t.isCorp && (r += 4), r += ah(rh(e.employees), ih(t.employeesIdx), 10, 4), Math.round(Math.min(100, r));
}
function ch(e, t) {
	return {
		title: e.title,
		industry: e.industry,
		years: e.businessAge ?? "-",
		revenue: e.revenue ?? "-",
		agency: `${e.institutions[0] ?? "정책기관"} 추천`,
		approved: e.approvedAmount,
		note: e.keyPoint || e.situation,
		lesson: e.lesson,
		matchRate: t
	};
}
function lh(e, t, n) {
	let r = t.cases.map((t) => ({
		c: t,
		rate: sh(t, e, n)
	}));
	return r.sort((e, t) => t.rate - e.rate), r.slice(0, 5).map((e) => ch(e.c, e.rate));
}
var uh = {
	meta: {
		title: "기관별 후순위/제외 규칙",
		source: "인콜 실무 기준 (연매출 체급 기반 기관 선택) + 김팀장 전자책 기관 전략",
		description: "기관 추천 시 현실과 맞지 않는 추천을 막기 위한 감점/제외/우선 규칙. agencySelector 가 이 파일을 읽어 보정한다. penalty/boost 는 0~100 점 스케일 기준."
	},
	revenueTierRules: [{
		agencyKey: "kodit",
		agencyName: "신용보증기금",
		description: "신보는 기업 체급(연매출) 기준이 핵심. 매출 5억 미만은 우선순위를 크게 낮추고, 1억 미만은 원칙적 제외에 가깝게 처리.",
		tiers: [
			{
				maxEok: 1,
				penalty: 45,
				label: "원칙적 제외",
				reason: "전년도 매출 1억 미만은 기업 체급상 신용보증기금 대상이 아닙니다. 소진공·지역신보·미소금융부터 검토하세요."
			},
			{
				maxEok: 3,
				penalty: 30,
				label: "사실상 후순위",
				reason: "전년도 매출 3억 미만은 특별한 강점 없이는 신보 승인 실익이 낮습니다. 지역신보·소진공이 현실적입니다."
			},
			{
				maxEok: 5,
				penalty: 18,
				label: "후순위",
				reason: "전년도 매출 5억 미만으로 기업 체급상 신보보다 지역신보·소진공이 현실적입니다."
			}
		],
		exception: {
			minSignals: 4,
			signals: [
				"고신용(800점대 이상)",
				"법인사업자",
				"직원 5명 이상",
				"매출 성장세",
				"주요 거래처 보유",
				"인증·특허·연구소 보유"
			],
			effect: "감점 절반 완화 — 3순위 정도 노출 가능",
			label: "예외 검토",
			note: "강점이 많아 예외적으로 검토 가능하나, 신보는 여전히 신중 접근이 필요합니다."
		}
	}],
	agencyAdjustRules: [
		{
			agencyKey: "kibo",
			agencyName: "기술보증기금",
			boosts: [{
				condition: "제조/IT업종 또는 기술·특허·연구소·기계설비 보유",
				score: 10,
				reason: "기술평가 기반 기관과 궁합이 좋습니다."
			}, {
				condition: "시설자금(기계구입·설비교체) 목적",
				score: 6,
				reason: "설비·시설 투자 논리가 기술평가와 연결됩니다."
			}],
			cautions: [{
				condition: "매출 1억 미만",
				penalty: 10,
				reason: "매출이 너무 낮으면 기술평가가 좋아도 한도가 제한됩니다."
			}, {
				condition: "기술성 증빙(특허·연구소·인증) 없음",
				penalty: 12,
				reason: "기술성 증빙이 부족합니다. 특허·연구소·인증 없이 기보 접근은 리스크가 큽니다."
			}]
		},
		{
			agencyKey: "kosme",
			agencyName: "중소벤처기업진흥공단",
			boosts: [{
				condition: "제조/시설투자/성장세/고용/수출/R&D/법인",
				score: 6,
				reason: "성장성·시설투자 중심 직접대출과 맞습니다."
			}],
			cautions: [{
				condition: "소액(3천 이하) 운전자금만 필요",
				penalty: 12,
				reason: "단순 소액 운전자금은 중진공보다 소진공·지역신보가 빠르고 현실적입니다."
			}]
		},
		{
			agencyKey: "semas",
			agencyName: "소상공인시장진흥공단",
			boosts: [{
				condition: "연매출 5억 미만 소상공인",
				score: 10,
				reason: "소상공인 체급에 가장 현실적인 1순위 창구입니다."
			}, {
				condition: "창업 초기/음식점·카페/서비스/도소매/직원 0~4명",
				score: 6,
				reason: "소상공인 특화·특례 자금 접근성이 좋습니다."
			}],
			cautions: []
		},
		{
			agencyKey: "regional",
			agencyName: "지역신용보증재단",
			boosts: [{
				condition: "연매출 5억 미만 소상공인",
				score: 8,
				reason: "소액 보증·특례보증으로 소진공과 병행하기 좋습니다."
			}, {
				condition: "저신용/2금융권·카드론 사용",
				score: 8,
				reason: "저신용 대상 특례 상품이 있어 현실적인 경로입니다."
			}],
			cautions: []
		},
		{
			agencyKey: "misaeng",
			agencyName: "미소금융",
			boosts: [{
				condition: "저신용(600점대 이하)/신용회복·회생 이력",
				score: 14,
				reason: "초저신용 계층의 진입 창구로 가장 우선 검토합니다."
			}, {
				condition: "카드론·현금서비스·2금융권 많음",
				score: 10,
				reason: "고금리부터 정리하고 다음 기관으로 가는 징검다리 전략이 필요합니다."
			}],
			cautions: [{
				condition: "정상 신용·매출 5억 이상",
				penalty: 15,
				reason: "정상 신용·규모 기업은 더 큰 기관이 유리합니다."
			}]
		}
	],
	hardBlockers: [{
		condition: "국세/지방세 체납 있음",
		effect: "모든 기관 접수 불가 — 완납 정리 후 진행",
		severity: "blocker"
	}, {
		condition: "4대보험 체납 있음",
		effect: "대부분 기관 접수 제한 — 완납 정리 우선",
		severity: "blocker"
	}],
	industryExclusions: {
		note: "보수적 목록. 기관·연도별 제외 업종 공고로 ★확인 필요(중진공은 kosme/notice2027 이 그해 공고대로 따로 본다). 업종 글자에 아래 낱말이 있으면 hard 는 '낮음'으로 막고, partial 은 '보통'까지만 두고 확인을 붙인다. 낱말은 띄어쓰기를 뺀 글자로 찾는다.",
		hard: [
			{
				label: "유흥주점",
				keywords: [
					"유흥주점",
					"유흥업소",
					"단란주점",
					"룸살롱",
					"룸싸롱",
					"나이트클럽",
					"카바레",
					"호스트바"
				]
			},
			{
				label: "사행성 업종",
				keywords: [
					"사행",
					"도박",
					"카지노",
					"경마",
					"경륜",
					"성인오락",
					"성인게임",
					"슬롯머신"
				]
			},
			{
				label: "대부업·금융업",
				keywords: [
					"대부업",
					"대부중개",
					"사채",
					"전당포",
					"금융업",
					"보험업",
					"보험대리",
					"캐피탈",
					"저축은행",
					"투자자문",
					"증권업"
				]
			},
			{
				label: "부동산 임대·매매업",
				keywords: [
					"부동산임대",
					"부동산매매",
					"부동산공급",
					"주택임대",
					"상가임대",
					"건물임대",
					"빌딩임대",
					"오피스텔임대"
				]
			}
		],
		partial: [{
			label: "부동산업",
			keywords: ["부동산", "임대업"],
			note: "부동산업은 중개·관리 등 일부만 신청 가능 — 업종 코드 ★확인"
		}, {
			label: "복권·게임 관련",
			keywords: [
				"복권",
				"홀덤",
				"게임장"
			],
			note: "사행성으로 보는 기관이 있음 — 업종 코드 ★확인"
		}]
	}
}, dh = uh;
function fh(e, t) {
	return /국세|지방세/.test(e.condition) ? t.taxArrears === "있음" : /4대보험/.test(e.condition) ? t.insuranceArrears === "있음" : null;
}
function ph(e) {
	return dh.hardBlockers.filter((t) => fh(t, e) === !0);
}
function mh(e) {
	let t = String(e ?? "").replace(/\s+/g, "").toLowerCase();
	if (!t) return {
		kind: null,
		label: null,
		note: null
	};
	for (let e of dh.industryExclusions.hard) if (e.keywords.some((e) => t.includes(e.toLowerCase()))) return {
		kind: "hard",
		label: e.label,
		note: `정책자금 제외 업종 가능성(${e.label}) — ★확인`
	};
	for (let e of dh.industryExclusions.partial) if (e.keywords.some((e) => t.includes(e.toLowerCase()))) return {
		kind: "partial",
		label: e.label,
		note: e.note ?? `${e.label} — 업종 코드 ★확인`
	};
	return {
		kind: null,
		label: null,
		note: null
	};
}
var hh = /건설업|종합건설|전문건설|시공|토목|전기공사|설비공사|공사업|운수|운송|화물|택배|물류|광업|채굴|채석/;
function gh(e) {
	let t = String(e.input.industry ?? "").replace(/\s+/g, "");
	if (e.hasManufacturing || e.input.actualBusiness === "제조" || e.input.actualBusiness === "건설·인테리어") return 10;
	let n = ya(e.input.industry);
	return n === null ? e.industryCategory === "제조" || hh.test(t) ? 10 : e.industryCategory === "건설/기타" ? null : 5 : n ? 10 : 5;
}
function _h(e) {
	let t = e.input.employees;
	if (t === "0명" || t === "1~4명") return "yes";
	let n = gh(e);
	return t === "10명 이상" ? "no" : t === "5~9명" ? n === 10 ? "yes" : n === 5 ? "no" : "unsure" : "unsure";
}
function vh(e) {
	let t = gh(e), n = _h(e);
	return n === "no" ? `직원 ${e.input.employees} — 소상공인 기준(${t ?? 5}인 미만) 초과로 소진공 대상 아님 (상시근로자 기준 ★확인)` : n === "unsure" ? "★ 소상공인 해당 여부 확인 필요 — 업종별 상시근로자 기준(5인·제조/건설/운수 10인 미만)" : "";
}
function yh(e) {
	let t = e.input.creditBand ?? "미확인";
	return {
		...e,
		lowCredit: !1,
		veryLowCredit: !1,
		highCredit: e.input.credit === "우수" || t === "900점 이상" || t === "800점대",
		heavySecondFinance: !1,
		someSecondFinance: !1,
		taxBlocked: !1,
		debtHeavy: !1
	};
}
var bh = 96, xh = 5;
function Sh(e, t) {
	let n = e.input, r = [], i = [], a = (e, t, n, i = bh) => r.push({
		reason: e,
		fix: t,
		points: n,
		cap: i
	}), o = mh(n.industry);
	o.kind === "hard" ? (a(o.note ?? "정책자금 제외 업종 가능성 — ★확인", "업종(업종 코드)이 정책자금 대상인지 확인", 40, 30), i.push(`★ ${o.label} — 기관별 제외 업종 공고로 확인`)) : o.kind === "partial" && (a(`${o.note}`, "업종 코드 확인", 0, 69), i.push(`★ ${o.note}`));
	let s = ph(n);
	for (let e of s) a(`${e.condition} — 체납 해소 전에는 대부분 기관 접수 불가`, "체납 해소(완납 후 완납증명 받기)", 40, 30);
	let c = (n.taxArrears ?? "미확인") === "미확인" || (n.insuranceArrears ?? "미확인") === "미확인";
	s.length === 0 && c && (a("체납 여부 미확인 — 확인 전에는 '높음'으로 보지 않음", "국세·지방세·4대보험 체납 여부 확인", 0, 69), i.push("★ 국세·지방세·4대보험 체납 여부 확인")), n.debtRelief === "파산" ? (a("파산 진행·이력 — 면책 여부 ★확인 전에는 접수 어려움", "파산 면책 여부 확인", 30, 35), i.push("★ 파산 면책 결정 여부")) : n.debtRelief === "회생" ? (a("회생 진행·이력 — 인가·변제 상태 ★확인 전에는 접수 어려움", "회생 인가·변제 상태 확인", 25, 45), i.push("★ 회생 인가·변제 상태")) : n.debtRelief === "신용회복" && a("신용회복 진행 중 — 저신용 대응 상품 위주로만 가능", "신용회복 변제 상태 확인", 15, 60);
	let l = n.creditBand ?? "미확인";
	l === "600점 미만" ? a("대표 신용 600점 미만 — 일반 기관은 거절 가능성이 큼", "대표 신용 관리(연체·고금리 정리)", 25, 45) : l === "600점대" && a("대표 신용 600점대 — 한도 축소·거절 가능성", "대표 신용 관리(연체·고금리 정리)", 10), n.credit === "낮음" ? a("대표 신용 낮음 — 한도 축소·거절 가능성", "대표 신용 관리(연체·고금리 정리)", 12, 60) : n.credit === "알 수 없음" && l === "미확인" && (a("대표 신용 미확인", "대표 신용 조회", 5), i.push("★ 대표 신용점수 조회")), n.recentDelinquency === "있음" && a("최근 연체 있음 — 연체 해소 전에는 심사 통과가 어려움", "연체 해소", 15, 55), n.secondFinance === "많음" ? a("2금융·카드론 많음 — 상환 위기 신호로 감점", "카드론·2금융 줄이기", 10, 65) : n.secondFinance === "일부 있음" && a("2금융 일부 사용", "2금융 사용 줄이기", 4), n.existingDebtLevel === "매출 초과" ? a("기존 대출이 매출보다 많음 — 추가 한도가 거의 없음", "기존 대출·보증 한도 확인(대환 검토)", 15, 55) : n.existingDebtLevel === "매출 대비 높음" && a("기존 대출이 매출 대비 높음", "기존 대출 정리 계획", 8), n.netProfit === "적자" && a("최근 적자 — 상환 능력 설명 필요", "적자 이유·흑자 전환 계획 정리", 8), n.debtRatioStatus === "높음" && a("부채비율 높음 — 재무 평가 감점", "재무제표(부채비율) 점검", 8), n.interestCoverage === "낮음" && a("이자보상배수 낮음 — 이자 낼 힘이 약해 보임", "이자 부담·손익 개선 설명 준비", 8);
	let u = r.reduce((e, t) => e + t.points, 0), d = r.reduce((e, t) => Math.min(e, t.cap), bh), f = Math.max(xh, Math.min(d, bh, Math.round(t - u))), p = r.map((e, t) => ({
		h: e,
		idx: t
	})).sort((e, t) => e.h.cap - t.h.cap || t.h.points - e.h.points || e.idx - t.idx).map((e) => e.h), m = o.kind === "hard" ? "제외 업종" : s.length > 0 ? "체납" : null;
	return {
		score: f,
		level: Pm(f),
		fitScore: Math.round(t),
		blocked: m,
		reasons: p.map((e) => e.reason),
		checks: Array.from(new Set(i)),
		firstFix: p[0]?.fix ?? null
	};
}
//#endregion
//#region src/tools/policyFunding/kosme/judge.ts
var Ch = (e) => String(e ?? "").replace(/[\s·・/,()㈜]/g, "").toLowerCase(), wh = (e, t) => t.some((t) => e.includes(t.toLowerCase())), Th = (e) => Eh($d, e);
function Eh(e, t) {
	let n = Ch(t);
	if (!n) return null;
	for (let t of e) if (wh(n, t.words) && !(t.allow && wh(n, t.allow))) return {
		rule: t,
		sure: !wh(n, [
			"태양광",
			"제조",
			"제작",
			"소프트웨어",
			"플랫폼",
			"앱개발",
			"연구개발",
			"컨설팅",
			"프로그램",
			"디자인",
			"도소매",
			"도매",
			"유통",
			"음식",
			"숙박",
			"운송",
			"엔지니어링",
			"설계",
			"광고",
			"간판",
			"장비",
			"자재",
			"용품",
			"의자"
		].filter((e) => !t.words.some((t) => t.includes(e))))
	};
	return null;
}
function Dh(e, t) {
	let n = Ch(e);
	return n ? /임대|렌탈|대여/.test(n) && !/제조|제작|생산/.test(n) ? tf.filter((e) => e.words.includes("임대")) : t ? /수리|정비/.test(n) && /기계|장비|설비/.test(n) && !/제조|제작|생산/.test(n) ? ef.filter((e) => e.words.includes("장비수리")) : ef.filter((e) => wh(n, e.words)) : tf.filter((e) => wh(n, e.words)) : [];
}
function Oh(e) {
	let { sido: t, city: n, sidoAlt: r } = Ip(String(e ?? ""));
	if (!t) return [];
	let i = af.find((t) => t.city === n && t.towns.some((t) => String(e).includes(t)));
	if (i) return [i.name];
	let a = [t, r].filter(Boolean), o = rf.filter((e) => a.includes(e.sido) && (e.areas.length === 0 ? !r : !!n && e.areas.includes(n))).map((e) => e.name);
	return [...new Set(o)];
}
var kh = [
	"1년 미만",
	"1~3년",
	"3~7년"
], Ah = /제조|제작|생산|공장|금형|주조|도금|사출|임가공/, jh = /유통|도매|도소매|소매|판매|무역|설계|수리|정비|임대|렌탈|대여/, Mh = (e) => Mr(e) === "none" ? "면" : "이면", Nh = (e) => `${Math.round(e).toLocaleString("ko-KR")}%`, Ph = (e) => !!e.input.employeesAssumed && e.input.employeesAssumed === e.input.employees;
function Fh(e) {
	let t = e.input, n = [], r = [], i = [], a = [], o = [], s = (t.bonusItems ?? []).filter((e) => e !== "없음"), c = s.includes("여성기업"), l = s.includes("사회적기업"), u = kh.includes(t.years), d = e.hasManufacturing, f = e.industryCategory === "IT/지식서비스", p = Th(t.industry);
	p && !(p.rule.label === "보건업" && l) ? p.sure ? n.push({
		rule: "⑤",
		text: `${P(p.rule.label, "은/는")} 중진공 정책자금에서 빠지는 업종이에요`,
		except: p.rule.except
	}) : i.push(`주된 업종이 ${p.rule.label}${Mh(p.rule.label)} 중진공은 안 돼요 — 매출이 가장 큰 업종부터 확인`) : /학원|교습/.test(t.industry) && !/외국어|어학|미술|음악|체육|태권도|무용|직업|코딩|컴퓨터/.test(t.industry) && i.push("입시 · 교과 학원이면 중진공은 안 돼요 — 가르치는 과목 확인"), t.taxArrears === "있음" && n.push({
		rule: "③",
		text: "세금을 체납 중이면 신청할 수 없어요",
		except: "모두 내고 납세증명서를 받으면 신청할 수 있어요 · 압류 · 매각 유예를 받았으면 구조개선 · 재창업융자는 볼 수 있어요"
	}), (t.debtRelief === "파산" || t.debtRelief === "회생") && n.push({
		rule: "④",
		text: `${t.debtRelief} 정보가 신용정보원에 남아 있으면 신청할 수 없어요`,
		except: t.debtRelief === "회생" ? "회생계획을 정상 이행 중이면 구조개선융자를 알아볼 수 있어요" : "면책 뒤 다시 세운 회사면 재창업융자를 알아볼 수 있어요"
	}), t.debtRelief === "신용회복" && r.push("신용회복 · 채무조정 정보가 신용정보원에 남아 있으면 신청이 막힐 수 있어요 — 지금 남아 있는지 확인"), t.recentDelinquency === "있음" && r.push("연체 · 대위변제 정보가 신용정보원에 남아 있으면 신청할 수 없어요 — 지금 남아 있는지 확인");
	let m = Ph(e) ? "unsure" : _h(e), h = gh(e), g = "", _ = d && t.actualBusiness !== "제조" && !t.strengths.includes("제조업") && !Ah.test(t.industry) && jh.test(t.industry);
	if (m !== "no" && _ && !l) g = "소상공인이면 만드는 회사(제조업)여야 해요 — 사업자등록증의 업태가 제조업인지 확인", i.push(g);
	else if (m !== "no" && !d && !l) {
		let t = `소상공인(상시 직원 ${h === 10 ? "10명" : h === 5 ? "5명" : "5명 · 건설 · 운수는 10명"} 미만)`;
		m === "unsure" ? (g = `직원 수 확인 — ${t}이면 중진공 대신 소상공인 자금이에요`, i.push(g)) : f ? (g = "소상공인이라 혁신성장 · 초격차 · 신산업 분야여야 해요 — 중진공 공고 참고자료에서 품목 확인", i.push(g)) : e.hasExport || n.push({
			rule: "⑨",
			text: `${t}은 중진공 대상이 아니에요 — 소상공인 자금으로`,
			except: `수출 실적이 있으면 수출기업융자 · 혁신성장 · 초격차 · 신산업 분야면 창업 자금${e.isYouth && u ? " · 지역주력 · 뿌리 · 소재부품장비 분야여도 청년전용창업자금" : ""}은 신청할 수 있어요`
		});
	}
	let v = m === "yes" && !d && !l && !f && e.hasExport, y = typeof t.debtRatioPct == "number" && Number.isFinite(t.debtRatioPct) ? t.debtRatioPct : null, b = t.revenueTrend3y === "감소" || t.thisYearTrend === "감소", x = "";
	if (y !== null && !u) {
		let a = Dh(t.industry, d), o = a.reduce((e, t) => !e || t.max > e.max ? t : e, null), s = a.reduce((e, t) => !e || t.max < e.max ? t : e, null), c = e.isCorp ? void 0 : "개인사업자가 간편장부 대상이면 이 기준을 보지 않아요", l = (e, t) => {
			c ? i.push(`${e} ${c}`) : b && !v ? x = e : n.push({
				rule: "⑩",
				text: e.replace(/\.$/, ""),
				except: `${t} · 긴급경영안정 · 사업전환융자는 부채비율을 보지 않아요`
			});
		}, u = o?.max ?? 500;
		y >= 9999 ? l(c ? "자본잠식(자산보다 부채가 많음)이면 부채비율 제한에 걸려요." : "자본잠식(자산보다 부채가 많음)이라 부채비율 제한에 걸려요", "증자 · 부채 정리로 자본을 되살린 재무제표가 나오면 다시 볼 수 있어요") : y > u ? l(`부채비율 ${Nh(y)} — ${o ? `${o.label} 기준 ${o.max}%` : "가장 높은 업종 기준 500%"}를 넘어요${c ? "." : ""}`, "시설 투자 · 연구개발 투자분은 빼고 셀 수 있어요(공고 9쪽)") : s && y > s.max ? (c ? i : r).push(`부채비율 ${Nh(y)} — ${s.label}${Mh(s.label)} 기준 ${s.max}%를 넘어요. 업종 코드부터 확인${c ? ` · ${c}` : ""}`) : !s && y > (d ? 211.8 : 300) && i.push(`부채비율 ${Nh(y)} — 세부 업종마다 기준이 달라요(${d ? "제조업 약 212 ~ 500%" : "약 314 ~ 500%"}) · 공고 별표 6에서 확인`);
	}
	if ((!u || t.years === "3~7년") && t.over5Years !== !1) {
		let e = !u || t.over5Years === !0, a = e ? "" : "업력이 5년을 넘었고 ", o = y !== null && y >= 9999, s = (t) => {
			e ? n.push({
				rule: "⑪",
				text: t,
				except: "공고의 성과창출기업이면 별도 평가로 볼 수 있어요 — 관할 지부에 확인"
			}) : r.push(`${t} — 업력이 5년을 넘었으면 신청이 제한돼요`);
		}, c = t.lossTwoYears === !0 && o;
		c && s("2년 연속 적자에 자본이 모두 잠식돼 한계기업 제한에 걸려요"), t.lowCoverage3y === !0 && s("3년 연속 번 돈(영업이익)으로 이자를 다 내지 못해 한계기업 제한에 걸려요");
		let l = t.lossTwoYears !== !1 && !c && t.netProfit === "적자" && (y === null || o), d = t.lowCoverage3y === void 0 && (t.netProfit === "적자" || t.interestCoverage === "낮음"), f = t.netProfit === "적자" ? "적자예요" : "번 돈으로 이자를 내기 빠듯해요";
		l && o ? r.push(`적자에 자본잠식이에요 — ${a}2년 연속 적자면 신청이 제한돼요. 지난해 결산부터 확인`) : l && d ? i.push(`${f} — ${a}2년 연속 적자에 자본이 모두 잠식됐거나, 3년 연속 이자를 못 벌었으면 신청이 제한돼요`) : l ? i.push(`${f} — ${a}2년 연속 적자에 자본이 모두 잠식됐으면 신청이 제한돼요. 자산 · 부채부터 확인`) : d && !c && i.push(`${f} — ${a}3년 연속 이자를 못 벌었으면(영업손실 포함) 신청이 제한돼요. 앞선 두 해 결산부터 확인`);
	}
	let S = (e, t, n) => a.push({
		fund: Qd[e],
		state: t,
		why: n
	}), C = !!g;
	if (v) S("export", "fit", "최근 1년 수출 실적 — 소상공인도 됨");
	else {
		u && (e.isYouth ? S("youth", C ? "maybe" : "fit", "대표가 만 39세 이하 · 업력 7년 미만") : (t.ceoAge ?? "미확인") === "미확인" && !n.length && i.push("대표가 만 39세 이하면 청년전용창업자금(연 2.5% 고정)도 볼 수 있어요"), S("startup", C ? "maybe" : "fit", "업력 7년 미만"));
		let r = [
			e.hasPatent ? "특허" : "",
			e.hasLab ? "기업부설연구소" : "",
			e.hasVenture ? "벤처기업" : "",
			s.includes("이노비즈") ? "이노비즈" : "",
			s.includes("메인비즈") ? "메인비즈" : "",
			s.includes("정부 R&D 성공") ? "정부 R&D" : ""
		].filter(Boolean);
		r.length && S("tech", C ? "maybe" : "fit", `${r.slice(0, 2).join(" · ")} 기술 — 제품을 낸 지 3년이 안 된 것`), e.hasExport && S("export", "fit", "최근 1년 수출 실적"), u ? e.facilityIntent && d && S("smart", "maybe", "스마트공장 사업 참여 · 자동화 시설이면") : l && !e.facilityIntent ? S("growth", C ? "maybe" : "fit", "업력 7년 이상 사회적경제기업 — 운전자금도") : e.facilityIntent ? (S("growth", C ? "maybe" : "fit", "업력 7년 이상 · 시설 투자"), d && S("smart", "maybe", "스마트공장 사업 참여 · 자동화 시설이면")) : S("growth", "maybe", f ? "지식서비스산업이면 운전자금도 — 아니면 시설 투자가 있을 때" : "시설 투자가 있을 때(운전자금만은 안 나와요)"), b && S("emergency", "maybe", "매출 · 영업이익이 10% 이상 줄었고 공고의 사유가 있으면(환율 · 보호무역 피해는 줄어든 크기를 안 봐요)"), !e.lowCredit && (r.length > 0 || e.hasExport || !u && e.facilityIntent) && S("subsidy", "maybe", "은행 대출이 되면 이자를 덜어 줘요");
	}
	!u && f && !v && i.push("신산업 창업분야면 업력 10년까지 창업기업지원융자도 볼 수 있어요"), u && e.isCorp && i.push("개인사업자였다가 법인으로 바꾼 회사면 업력은 개인사업을 시작한 날부터 세요"), !u && !e.facilityIntent && !f && !l && !a.some((e) => e.state === "fit") && i.push("업력 7년이 넘어 운전자금만은 안 나와요 — 시설 투자 계획이나 특허 · 연구소 같은 기술이 있는지부터");
	let w = a.some((e) => e.fund.key === "youth") ? "(고정금리인 청년전용창업자금은 빼고)" : "";
	c && o.push(`여성기업 — 금리 −0.1%p${w} · 운전자금 한 해 10억 원까지`), l && o.push(`사회적경제기업 — 금리 −0.1%p${w}`), e.facilityIntent && o.push(`시설자금 — 금리 −0.3%p${w}`);
	let T = c || l ? "대출 잔액과 더해 100억 원까지" : "대출 잔액과 더해 60억 원까지(지방은 70억 원)";
	x && (r.unshift(`${x} — 이 기준을 안 보는 긴급경영안정융자만 볼 수 있어요`), a.splice(0, a.length, ...a.filter((e) => e.fund.key === "emergency")), o.length = 0), i.unshift(...r);
	let E = n.length ? "closed" : !r.length && a.some((e) => e.state === "fit") ? "open" : "check", D = (a.some((e) => e.state === "fit") ? a.filter((e) => e.state === "fit") : a).slice(0, 2).map((e) => e.fund.name);
	return {
		state: E,
		line: E === "closed" ? /중진공/.test(n[0].text) ? n[0].text : `중진공 — ${n[0].text}` : E === "open" ? `중진공 ${D.join(" · ")} 조건에 맞아요` : `중진공 — ${i[0] ?? (D.length ? `${P(D[0], "은/는")} ${a[0].why}` : "맞는 자금을 더 확인")}`,
		stops: n,
		checks: i,
		fits: a.slice(0, 5),
		boosts: o,
		limit: T
	};
}
var Ih = (e) => e >= "2026-12-22" && e.slice(0, 4) <= "2027", Lh = (e) => `${Number(e.slice(5, 7))}/${Number(e.slice(8, 10))}`, { land: Rh, metro: zh } = Zd;
function Bh(e) {
	let { sido: t, sidoAlt: n } = Ip(String(e ?? ""));
	if (!t) return null;
	let r = (e) => e === "경기" || e === "인천" ? zh : Rh;
	return n && r(n) !== r(t) ? null : r(t);
}
function Vh(e, t) {
	return t > e.to ? "" : t < e.from ? `${Lh(e.from)} ~ ${Lh(e.to)}` : `${Lh(e.to)}까지`;
}
function Hh(e, t = "") {
	let n = Bh(t);
	if (n) {
		let t = Vh(n, e);
		return t ? `올해 첫 신청은 ${t}` : "";
	}
	let r = [Rh, zh].map((t) => ({
		who: t.who,
		span: Vh(t, e)
	})).filter((e) => e.span);
	return r.length ? `올해 첫 신청은 ${r.map((e) => `${e.who} ${e.span}`).join(" · ")}` : "";
}
var Uh = "2027-03-31", Wh = "2027-01-31";
function Gh(e, t, n, r = "") {
	let i = Bh(r), a = i ? Vh(i, n) : n <= zh.to ? `${Lh(Rh.from)} ~ ${Lh(zh.to)}` : "";
	if (t && n <= Uh) return `지난해 떨어진 중진공 자금, 올해 다시 낼 수 있어요${a ? ` — 신청 ${a}` : ""}`;
	if (e.state !== "open" || n > Wh) return "";
	let o = e.fits.find((e) => e.state === "fit")?.fund.name.replace(/\(.*\)$/, "") ?? "정책자금";
	return a ? `중진공 ${o} 신청 ${a}` : `중진공 ${o} — 다음 신청은 2월 초예요`;
}
//#endregion
//#region src/tools/policyFunding/kosme/history.ts
var Kh = /중진공|중소벤처기업진흥|중소기업진흥공단/, qh = (e) => /^\d{4}-\d{2}-\d{2}/.test(String(e ?? "")) ? String(e).slice(0, 10) : "", Jh = (e) => `${Number(e.slice(5, 7))}/${Number(e.slice(8, 10))}`, Yh = /긴급\s*경영|공급망|재도약|사업\s*전환|구조\s*개선|재\s*창업|회사채|대환|이차\s*보전|뷰티론|통상\s*리스크|마일스톤/;
function Xh(e) {
	let t = Number(e.slice(0, 4)), n = Number(e.slice(5, 7)) - 1 + 6, r = new Date(Date.UTC(t, n + 1, 0)).getUTCDate();
	return new Date(Date.UTC(t, n, Math.min(Number(e.slice(8, 10)), r) + 1)).toISOString().slice(0, 10);
}
function Zh(e, t) {
	let n = (e?.fundingApplications ?? []).filter((e) => !e.noticeId && Kh.test(`${e.programName} ${e.institution ?? ""}`)), r = {
		again: "",
		check: ""
	}, i = n.filter((e) => e.status === "rejected" || e.status === "given_up" && !!qh(e.resultAt)).map((e) => ({
		a: e,
		on: qh(e.resultAt) || qh(e.submittedAt),
		year: (qh(e.submittedAt) || qh(e.resultAt)).slice(0, 4)
	})).filter((e) => e.on && e.on <= t).sort((e, t) => t.on.localeCompare(e.on))[0], a = i && n.some((e) => e.id !== i.a.id && (qh(e.submittedAt) > i.on || e.status === "preparing" && qh(e.updatedAt) > i.on));
	if (i && !a) {
		let e = i.a.status === "given_up", n = Xh(i.on);
		i.year < t.slice(0, 4) ? Number(t.slice(0, 4)) - Number(i.year) === 1 && (r.again = `지난해 ${Jh(i.on)} 중진공 ${e ? "포기한" : "떨어진"} 건 — 해가 바뀌어 다시 낼 수 있어요`) : n > t && (r.check = `올해 ${Jh(i.on)} 중진공 ${e ? "결정 뒤 포기" : "탈락"} — ${n.slice(0, 4) === t.slice(0, 4) ? Jh(n) : "내년"}부터 다시 낼 수 있어요(긴급경영안정 · 사업전환 · 구조개선은 바로)`);
	}
	let o = `${Number(t.slice(0, 4)) - 5}${t.slice(4)}`, s = n.filter((e) => !Yh.test(e.programName) && kt(e).some((e) => e.on >= o && e.on <= t)).length;
	return !r.check && s >= 3 && (r.check = `최근 5년 안에 중진공 자금을 ${s}번 받았어요 — 3번 이상이면 시설자금 · 성과 · 받은 운전자금 5억 원 이하 같은 예외에 들어야 해요`), r;
}
var Qh = "3월 공고", $h = {
	growth: {
		key: "growth",
		name: "성장촉진자금",
		who: "지난해보다 매출이나 직원이 늘어난 소상공인 · 백년소상공인 · 스마트공장 참여 · 협동조합 · 사회적기업",
		limit: "한 해 운전 2억 원 · 시설 10억 원까지",
		rate: "기준금리 +0.4%p(변동)",
		term: "운전 5년(거치 2년) · 시설 8년(거치 3년)",
		way: "소진공에 바로(직접대출)",
		opensOn: "2027-01-26",
		page: 6
	},
	weak: {
		key: "weak",
		name: "신용취약소상공인자금",
		who: "대표 신용점수(NICE) 839점 이하 · 문 연 지 90일이 된 소상공인",
		limit: "3천만 원까지(2023년 뒤 받은 같은 자금 잔액과 더해)",
		rate: "기준금리 +0.6%p(변동 · 2027년 한시 — 원래 +1.6%p)",
		term: "5년(거치 2년)",
		way: "소진공에 바로(직접대출)",
		opensOn: "2027-01-11",
		page: 8
	},
	again: {
		key: "again",
		name: "재도전특별자금",
		who: "문을 닫았다가 다시 연 지 7년이 안 된 대표(닫은 가게도 되는 업종이고 매출이 있었던 곳) · 채무조정을 6번 이상 밀리지 않고 갚았거나 3년 안에 다 갚고, 1년 안에 재창업교육(20시간)을 들은 대표",
		limit: "7천만 원까지(같은 자금 잔액과 더해)",
		rate: "기준금리 +0.6%p(변동)",
		term: "5년(거치 2년)",
		way: "소진공에 바로(직접대출)",
		opensOn: "2027-01-11",
		page: 9
	},
	swap: {
		key: "swap",
		name: "대환대출",
		who: "2025년까지 받은 7% 이상 대출(또는 은행 만기 연장이 어려운 대출)이 있고 신용점수(NICE) 919점 이하",
		limit: "5천만 원까지(2022년 뒤 대환으로 받은 돈은 빼고)",
		rate: "연 4.5%(고정)",
		term: "10년(2년 거치 또는 처음부터 나눠 갚기)",
		way: "은행에서(대리대출 · 확인은 소진공)",
		opensOn: "2027-01-04",
		page: 10
	},
	hard: {
		key: "hard",
		name: "일시적경영애로자금",
		who: "매출이 15% 이상 줄어든 소상공인 · 고용위기지역처럼 공고가 정한 사유가 있는 곳",
		limit: "7천만 원까지(같은 자금 잔액과 더해)",
		rate: "기준금리(변동)",
		term: "5년(거치 2년)",
		way: "매출이 줄었으면 은행에서(대리대출 · 1/4부터) · 지역 사유면 소진공에 바로(1/11부터)",
		opensOn: "2027-01-04",
		page: 13
	},
	disaster: {
		key: "disaster",
		name: "재해자금",
		who: "재해 확인증을 받았거나 특별재난지역에서 피해를 입은 소상공인",
		limit: "1억 원까지(특별재난지역 3억 원)",
		rate: "연 2.0%(특별재난지역 1.4 ~ 1.5%) 고정",
		term: "5년(거치 2년) · 특별재난지역 10년(거치 5년)",
		way: "은행에서(대리대출) · 압류 · 매각 유예 중이면 소진공에 바로(1/11부터)",
		opensOn: "2027-01-04",
		page: 12
	},
	interest: {
		key: "interest",
		name: "소상공인이차보전",
		who: "업력과 상관없이 은행 대출을 받는 소상공인 — 이자를 덜어 줘요",
		limit: "조건은 아직 공고 전",
		rate: "조건은 아직 공고 전",
		term: "조건은 아직 공고 전",
		way: "협약 은행에서",
		opensOn: "",
		page: 5
	}
}, eg = "소진공 대출 잔액과 더해 운전 5억 원 · 시설까지 10억 원(재해자금은 따로)", tg = [
	{
		label: "약국",
		words: ["약국", "한약국"]
	},
	{
		label: "수의업",
		words: [
			"동물병원",
			"수의사",
			"수의업"
		]
	},
	{
		label: "보건업",
		words: [
			"병원",
			"의원",
			"치과",
			"한의원",
			"조산원",
			"의료기관",
			"혈액원"
		],
		allow: [
			"의료기기",
			"의료용",
			"의료생협",
			"의료사협"
		],
		except: "접골 · 침술 같은 유사의료업과 의료생협은 신청할 수 있어요"
	},
	{
		label: "법무 · 회계 · 세무",
		words: [
			"법무",
			"법률",
			"변호사",
			"회계사",
			"회계서비스",
			"세무",
			"특허법인",
			"변리"
		]
	},
	{
		label: "통관 · 감정평가",
		words: [
			"관세사",
			"관세법인",
			"통관",
			"감정평가"
		]
	},
	{
		label: "부동산업",
		words: [
			"부동산",
			"건물임대",
			"주택임대",
			"상가임대",
			"토지임대",
			"비주거용건물",
			"주거용건물"
		],
		allow: [
			"부동산관리",
			"건물관리",
			"시설관리",
			"공유오피스",
			"공유주방",
			"분양대행",
			"중개"
		],
		except: "건물 관리 · 공유오피스 · 공유주방, 한곳에서 6개월 넘게 이어서 한 중개 · 분양대행은 신청할 수 있어요"
	},
	{
		label: "금융 · 보험업",
		words: [
			"금융업",
			"보험업",
			"보험대리",
			"보험중개",
			"대부업",
			"대부중개",
			"캐피탈",
			"전당포",
			"투자자문",
			"증권",
			"자산운용",
			"손해사정"
		],
		allow: ["핀테크", "금융지원서비스"],
		except: "그 외 기타 금융지원 서비스업은 신청할 수 있어요"
	},
	{
		label: "유흥주점",
		words: [
			"유흥",
			"단란",
			"룸살롱",
			"나이트클럽"
		]
	},
	{
		label: "담배 도매 · 중개",
		words: [
			"담배도매",
			"담배중개",
			"전자담배도매"
		]
	},
	{
		label: "신용조사 · 추심 · 흥신소",
		words: [
			"신용조사",
			"채권추심",
			"추심대행",
			"흥신소"
		]
	},
	{
		label: "상품권 발행 · 판매",
		words: ["상품권"]
	},
	{
		label: "다단계 방문판매",
		words: ["다단계"],
		except: "등록한 다단계판매업은 신청할 수 있어요"
	},
	{
		label: "사행 · 성인 오락",
		words: [
			"도박",
			"카지노",
			"경마",
			"경륜",
			"성인오락",
			"성인게임",
			"성인pc",
			"사행"
		]
	},
	{
		label: "무도장 · 점술 · 안마",
		words: [
			"무도장",
			"콜라텍",
			"점술",
			"점집",
			"무당",
			"안마",
			"증기탕",
			"휴게텔"
		],
		except: "시각장애인이 운영하는 안마원 · 안마시술소는 신청할 수 있어요"
	},
	{
		label: "성인용품",
		words: ["성인용품"]
	},
	{
		label: "기획부동산",
		words: ["기획부동산"]
	}
], ng = [
	{
		name: "서울중부센터",
		sido: "서울",
		areas: "중구 종로구 성북구 동대문구"
	},
	{
		name: "서울동부센터",
		sido: "서울",
		areas: "광진구 성동구 강동구 중랑구"
	},
	{
		name: "서울서부센터",
		sido: "서울",
		areas: "강서구 양천구 영등포구"
	},
	{
		name: "서울남부센터",
		sido: "서울",
		areas: "강남구 서초구 송파구"
	},
	{
		name: "서울북부센터",
		sido: "서울",
		areas: "노원구 도봉구 강북구"
	},
	{
		name: "서울동작센터",
		sido: "서울",
		areas: "동작구 용산구"
	},
	{
		name: "서울관악센터",
		sido: "서울",
		areas: "관악구 구로구 금천구"
	},
	{
		name: "서울서대문센터",
		sido: "서울",
		areas: "서대문구 은평구 마포구"
	},
	{
		name: "부산중부센터",
		sido: "부산",
		areas: "중구 영도구 서구 사하구 동구"
	},
	{
		name: "부산북부센터",
		sido: "부산",
		areas: "북구 사상구 강서구"
	},
	{
		name: "부산남부센터",
		sido: "부산",
		areas: "부산진구 연제구 동래구 금정구"
	},
	{
		name: "부산동부센터",
		sido: "부산",
		areas: "남구 수영구 해운대구 기장군"
	},
	{
		name: "울산남부센터",
		sido: "울산",
		areas: "남구 울주군"
	},
	{
		name: "울산북부센터",
		sido: "울산",
		areas: "북구 중구 동구"
	},
	{
		name: "대구남부센터",
		sido: "대구",
		areas: "서구 중구 남구 수성구"
	},
	{
		name: "대구북부센터",
		sido: "대구",
		areas: "북구 동구 군위군"
	},
	{
		name: "대구서부센터",
		sido: "대구",
		areas: "달서구 달성군"
	},
	{
		name: "안동센터",
		sido: "경북",
		areas: "안동시 상주시 의성군 청송군 영양군"
	},
	{
		name: "구미센터",
		sido: "경북",
		areas: "구미시 김천시 성주군 칠곡군 고령군"
	},
	{
		name: "포항센터",
		sido: "경북",
		areas: "포항시 영덕군 울진군 울릉군"
	},
	{
		name: "경주센터",
		sido: "경북",
		areas: "경주시 영천시"
	},
	{
		name: "영주센터",
		sido: "경북",
		areas: "영주시 문경시 봉화군 예천군"
	},
	{
		name: "경산센터",
		sido: "경북",
		areas: "경산시 청도군"
	},
	{
		name: "광주남부센터",
		sido: "광주",
		areas: "서구 남구"
	},
	{
		name: "광주북부센터",
		sido: "광주",
		areas: "동구 북구"
	},
	{
		name: "광주서부센터",
		sido: "광주",
		areas: "광산구"
	},
	{
		name: "목포센터",
		sido: "전남",
		areas: "목포시 무안군 해남군 강진군 영암군 장흥군 신안군 완도군 진도군"
	},
	{
		name: "순천센터",
		sido: "전남",
		areas: "순천시 광양시 구례군 보성군 고흥군 곡성군"
	},
	{
		name: "여수센터",
		sido: "전남",
		areas: "여수시"
	},
	{
		name: "나주센터",
		sido: "전남",
		areas: "나주시 화순군 함평군 영광군 장성군 담양군"
	},
	{
		name: "제주센터",
		sido: "제주",
		areas: "제주시"
	},
	{
		name: "서귀포센터",
		sido: "제주",
		areas: "서귀포시"
	},
	{
		name: "수원센터",
		sido: "경기",
		areas: "수원시"
	},
	{
		name: "평택센터",
		sido: "경기",
		areas: "평택시"
	},
	{
		name: "화성센터",
		sido: "경기",
		areas: "화성시 오산시"
	},
	{
		name: "성남센터",
		sido: "경기",
		areas: "성남시"
	},
	{
		name: "안양센터",
		sido: "경기",
		areas: "안양시 군포시 의왕시 과천시"
	},
	{
		name: "안산센터",
		sido: "경기",
		areas: "안산시"
	},
	{
		name: "하남센터",
		sido: "경기",
		areas: "하남시 광주시 양평군"
	},
	{
		name: "용인센터",
		sido: "경기",
		areas: "용인시"
	},
	{
		name: "안성센터",
		sido: "경기",
		areas: "안성시"
	},
	{
		name: "이천센터",
		sido: "경기",
		areas: "이천시 여주시"
	},
	{
		name: "의정부센터",
		sido: "경기",
		areas: "의정부시 동두천시 포천시 양주시 연천군"
	},
	{
		name: "광명센터",
		sido: "경기",
		areas: "광명시"
	},
	{
		name: "부천센터",
		sido: "경기",
		areas: "부천시"
	},
	{
		name: "고양센터",
		sido: "경기",
		areas: "고양시 파주시"
	},
	{
		name: "시흥센터",
		sido: "경기",
		areas: "시흥시"
	},
	{
		name: "김포센터",
		sido: "경기",
		areas: "김포시"
	},
	{
		name: "구리센터",
		sido: "경기",
		areas: "구리시 남양주시 가평군"
	},
	{
		name: "인천남부센터",
		sido: "인천",
		areas: "연수구 미추홀구 남동구 제물포구 영종구 옹진군 중구 동구"
	},
	{
		name: "인천북부센터",
		sido: "인천",
		areas: "부평구 계양구 서해구 검단구 강화군 서구"
	},
	{
		name: "대전남부센터",
		sido: "대전",
		areas: "중구 동구"
	},
	{
		name: "대전북부센터",
		sido: "대전",
		areas: "유성구 서구 대덕구"
	},
	{
		name: "세종센터",
		sido: "세종",
		areas: ""
	},
	{
		name: "천안센터",
		sido: "충남",
		areas: "천안시"
	},
	{
		name: "공주센터",
		sido: "충남",
		areas: "공주시 홍성군 청양군"
	},
	{
		name: "논산센터",
		sido: "충남",
		areas: "논산시 계룡시 금산군"
	},
	{
		name: "서산센터",
		sido: "충남",
		areas: "서산시 당진시 태안군"
	},
	{
		name: "아산센터",
		sido: "충남",
		areas: "아산시 예산군"
	},
	{
		name: "보령센터",
		sido: "충남",
		areas: "보령시 서천군 부여군"
	},
	{
		name: "춘천센터",
		sido: "강원",
		areas: "춘천시 홍천군 양구군 화천군 철원군"
	},
	{
		name: "강릉센터",
		sido: "강원",
		areas: "강릉시 평창군"
	},
	{
		name: "원주센터",
		sido: "강원",
		areas: "원주시 횡성군 영월군"
	},
	{
		name: "삼척센터",
		sido: "강원",
		areas: "삼척시 동해시 태백시 정선군"
	},
	{
		name: "속초센터",
		sido: "강원",
		areas: "속초시 양양군 고성군 인제군"
	},
	{
		name: "청주센터",
		sido: "충북",
		areas: "청주시"
	},
	{
		name: "충주센터",
		sido: "충북",
		areas: "충주시"
	},
	{
		name: "제천센터",
		sido: "충북",
		areas: "제천시 단양군"
	},
	{
		name: "음성센터",
		sido: "충북",
		areas: "음성군 괴산군 증평군 진천군"
	},
	{
		name: "옥천센터",
		sido: "충북",
		areas: "옥천군 영동군 보은군"
	},
	{
		name: "전주센터",
		sido: "전북",
		areas: "전주시 완주군 진안군 무주군"
	},
	{
		name: "익산센터",
		sido: "전북",
		areas: "익산시"
	},
	{
		name: "정읍센터",
		sido: "전북",
		areas: "정읍시 김제시 고창군 부안군"
	},
	{
		name: "군산센터",
		sido: "전북",
		areas: "군산시"
	},
	{
		name: "남원센터",
		sido: "전북",
		areas: "남원시 장수군 임실군 순창군"
	},
	{
		name: "창원센터",
		sido: "경남",
		areas: "창원시 창녕군 함안군"
	},
	{
		name: "진주센터",
		sido: "경남",
		areas: "진주시 사천시 산청군 의령군 남해군 하동군 거창군 함양군 합천군"
	},
	{
		name: "김해센터",
		sido: "경남",
		areas: "김해시"
	},
	{
		name: "통영센터",
		sido: "경남",
		areas: "통영시 거제시 고성군"
	},
	{
		name: "양산센터",
		sido: "경남",
		areas: "양산시 밀양시"
	}
], rg = 839, ig = 919, ag = (e) => `${Number(e.slice(5, 7))}/${Number(e.slice(8, 10))}`;
function og(e) {
	let t = e.input, n = [], r = [], i = [], a = [], o = eg, s = t.employeesAssumed && t.employeesAssumed === t.employees ? "unsure" : _h(e);
	if (s === "no") return {
		state: "none",
		line: "",
		stops: n,
		checks: i,
		fits: a,
		limit: o
	};
	let c = (t.bonusItems ?? []).filter((e) => e !== "없음"), l = Eh(tg, t.industry);
	l ? l.sure ? n.push({
		rule: "⑥",
		text: `${P(l.rule.label, "은/는")} 소상공인 정책자금에서 빠지는 업종이에요`,
		except: l.rule.except
	}) : i.push(`주된 업종이 ${l.rule.label}${Mr(l.rule.label) === "none" ? "면" : "이면"} 소상공인 자금도 안 돼요 — 매출이 가장 큰 업종부터 확인`) : /중개|공인중개|분양대행/.test(t.industry) && /부동산|공인|분양/.test(t.industry) && i.push("부동산 중개 · 분양대행은 한곳에서 6개월 넘게 이어서 한 곳만 돼요 — 개업한 날 확인"), t.taxArrears === "있음" && n.push({
		rule: "①",
		text: "세금을 체납 중이면 신청할 수 없어요",
		except: "모두 내면 신청할 수 있고, 압류 · 매각 유예를 받았으면 소진공에 바로 내는 자금만 돼요"
	}), (t.debtRelief === "파산" || t.debtRelief === "회생" || t.debtRelief === "신용회복") && r.push(`${t.debtRelief === "신용회복" ? "신용회복 · 채무조정" : t.debtRelief} 정보가 신용정보원에 남아 있으면 신청할 수 없어요 — 지금 남아 있는지 확인`), t.recentDelinquency === "있음" && r.push("연체 · 대위변제 정보가 신용정보원에 남아 있으면 신청할 수 없어요 — 지금 남아 있는지 확인");
	let u = s === "unsure";
	if (u) {
		let t = gh(e);
		i.push(`직원 수 확인 — 소상공인(상시 직원 ${t === 10 ? "10명" : t === 5 ? "5명" : "5명 · 건설 · 운수는 10명"} 미만)이면 돼요`);
	}
	let d = (e, t, n) => a.push({
		fund: $h[e],
		state: u ? "maybe" : t,
		why: n
	}), f = t.creditBand ?? "미확인", p = t.revenueTrend3y === "감소" || t.thisYearTrend === "감소", m = t.strengths.includes("고용증가") || t.thisYearTrend === "전년보다 증가" || t.revenueTrend3y === "증가" && t.thisYearTrend !== "감소", h = c.includes("매출 또는 영업이익 10% 이상 증가"), g = t.years === "1년 미만";
	c.includes("사회적기업") ? d("growth", "fit", "사회적기업") : !g && m ? d("growth", "fit", "지난해보다 매출 · 직원이 늘었어요") : !g && (!p || h || t.revenueTrend3y === "증가") && d("growth", "maybe", h ? "지난해보다 매출이나 직원이 늘었으면(영업이익은 안 봐요)" : "지난해보다 매출이나 직원이 늘었으면");
	let _ = typeof t.niceScore == "number" && t.niceScore > 0 ? t.niceScore : null;
	_ === null ? f === "700점대" || f === "600점대" || f === "600점 미만" ? d("weak", g ? "maybe" : "fit", g ? "신용점수 839점 이하 · 문 연 지 90일이 됐으면" : "신용점수 839점 이하") : (f === "800점대" || f === "미확인" && t.credit !== "우수") && d("weak", "maybe", "대표 신용점수(NICE)가 839점 이하면") : _ <= rg && d("weak", g ? "maybe" : "fit", g ? `신용점수 ${_}점 · 문 연 지 90일이 됐으면` : `신용점수 ${_}점(839점 이하)`), (t.workingCapitalUse === "고금리 대환" || t.secondFinance === "많음" || t.secondFinance === "일부 있음") && (_ === null || _ <= ig) && d("swap", "maybe", _ === null && f === "900점 이상" ? "7% 이상 대출이 있고 신용점수가 919점 이하면" : "2025년까지 받은 7% 이상 대출이면"), p && d("hard", "maybe", "매출이 15% 이상 줄었으면"), (t.debtRelief === "신용회복" || t.debtRelief === "회생" || t.debtRelief === "파산") && d("again", "maybe", "채무조정을 6번 이상 밀리지 않고 갚고(또는 3년 안에 다 갚고) 1년 안에 재창업교육을 들었거나, 문을 닫았다가 다시 연 지 7년이 안 됐으면"), d("interest", "maybe", `${Qh} 뒤 은행에서`), a.some((e) => e.fund.key === "weak" && e.state === "fit") && i.push("신용관리교육(소상공인지식배움터)을 먼저 들어야 신청돼요"), a.some((e) => e.fund.key === "growth" && e.state === "fit") && i.push("성장촉진자금은 개업일 조건이 따로 있어요 — 1월 신청 안내자료에서 확인"), i.unshift(...r);
	let v = n.length ? "closed" : !r.length && a.some((e) => e.state === "fit") ? "open" : "check", y = a.filter((e) => e.fund.key !== "interest"), b = y.filter((e) => e.state === "fit").slice(0, 2).map((e) => e.fund.name);
	return {
		state: v,
		line: v === "closed" ? /소상공인/.test(n[0].text) ? n[0].text : `소상공인 자금 — ${n[0].text}` : v === "open" ? `${b.join(" · ")} 조건에 맞아요` : `소상공인 자금 — ${r[0] ? r[0] : u ? i[i.length - 1] : y[0] ? `${P(y[0].fund.name, "은/는")} ${y[0].why}` : `${$h.interest.name}을 기다려요(${Qh})`}`,
		stops: n,
		checks: i,
		fits: a.slice(0, 5),
		limit: o
	};
}
var sg = (e) => e >= "2026-12-29" && e.slice(0, 4) <= "2027";
function cg(e) {
	let { sido: t, city: n, sidoAlt: r } = Ip(String(e ?? ""));
	if (!t) return [];
	let i = [t, r].filter(Boolean);
	return ng.filter((e) => i.includes(e.sido) && (!e.areas || !!n && e.areas.split(" ").includes(n))).map((e) => e.name);
}
function lg(e, t) {
	return e.opensOn ? t < e.opensOn ? `${ag(e.opensOn)}부터` : Math.round((Date.parse(`${t}T00:00:00Z`) - Date.parse(`${e.opensOn}T00:00:00Z`)) / 864e5) <= 10 ? `${ag(e.opensOn)}에 열렸어요` : "" : Qh;
}
function ug(e, t) {
	let n = e.fits.filter((e) => e.state === "fit" && e.fund.opensOn).sort((e, t) => e.fund.opensOn.localeCompare(t.fund.opensOn)), r = n.find((e) => t <= e.fund.opensOn) ?? n[n.length - 1];
	return r ? {
		fund: r.fund,
		when: lg(r.fund, t)
	} : null;
}
function dg(e, t) {
	if (e.state !== "open") return "";
	let n = ug(e, t);
	return n?.when ? `${n.fund.name} 접수 ${n.when}` : "";
}
var fg = /소진공|소상공인\s*시장\s*진흥|소상공인\s*정책자금|성장촉진자금|신용취약|재도전특별/, pg = /신용\s*취약|재도전|대환|재해|경영\s*애로|경영\s*안정|긴급/, mg = (e) => /^\d{4}-\d{2}-\d{2}/.test(String(e ?? "")) ? String(e).slice(0, 10) : "";
function hg(e, t) {
	let n = (e?.fundingApplications ?? []).filter((e) => !e.noticeId && fg.test(`${e.programName} ${e.institution ?? ""}`)), r = `${Number(t.slice(0, 4)) - 5}${t.slice(4)}`, i = n.filter((e) => !pg.test(e.programName) && kt(e).some((e) => e.on >= r && e.on <= t)).length, a = i >= 3 ? `최근 5년 안에 소상공인 자금을 ${i}번 받았어요 — 3번 이상이면 시설자금이거나 밀리지 않고 갚은 곳만 한 번 더 돼요` : "", o = n.filter((e) => mg(e.resultAt) && mg(e.resultAt) <= t).sort((e, t) => mg(t.resultAt).localeCompare(mg(e.resultAt)))[0];
	if (!o) return a;
	let s = mg(o.resultAt), c = Xh(s);
	return c <= t ? a : `${ag(s)}에 소상공인 자금 결과가 나왔어요 — 같은 자금은 ${ag(c)}부터 다시 낼 수 있어요(은행에서 받는 자금은 상관없어요)`;
}
//#endregion
//#region src/tools/policyFunding/engine/agencySelector.ts
var gg = (e, t = 0, n = 100) => Math.max(t, Math.min(n, Math.round(e))), _g = uh;
function vg(e) {
	return e.toLowerCase().replace(/[·・/\s()]/g, "");
}
function yg(e, t) {
	let n = vg(t.industryCategory), r = vg(t.input.industry);
	return e.favorableIndustries.some((e) => {
		let t = vg(e);
		return t.includes(n) || n.includes(t) || r.length > 0 && (t.includes(r) || r.includes(t));
	});
}
function bg(e, t) {
	let n = vg(t.input.purpose);
	return e.mainPurposes.some((e) => vg(e).includes(n));
}
function xg(e, t) {
	let n = e.suitableFor.join(" "), r = 0;
	for (let e of t.strengthKeywords) n.includes(e) && (r += 1);
	return Math.min(3, r);
}
function Sg(e, t) {
	let n = [];
	for (let r of e.unfavorableConditions) {
		let i = r;
		((i.includes("체납") || i.includes("미납")) && t.taxBlocked || i.includes("저신용") && t.lowCredit || (i.includes("상시근로자") || i.includes("규모가 커")) && _h(t) === "no" || i.includes("기술 강점") && !t.hasTech || (i.includes("단순 도소매") || i.includes("단순 소매") || i.includes("음식")) && (t.industryCategory === "음식/외식" || t.industryCategory === "도소매") && (e.key === "kibo" || e.key === "kosme")) && n.push(r);
	}
	return n;
}
function Cg(e) {
	let t = [];
	return e.highCredit && t.push("고신용"), e.isCorp && t.push("법인사업자"), e.employeesIdx >= 2 && t.push("직원 5명 이상"), e.growth && t.push("매출 성장세"), e.hasMajorClients && t.push("주요 거래처 보유"), (e.hasTech || e.hasCerts) && t.push("인증·특허·연구소 보유"), t;
}
function wg(e, t, n) {
	let r = t.condition;
	switch (e) {
		case "kibo": return r.includes("기술·특허·연구소") ? n.industryCategory === "제조" || n.industryCategory === "IT/지식서비스" || n.hasTech : r.includes("시설자금") ? n.facilityIntent : r.includes("매출 1억 미만") ? n.revenueEok < 1 : r.includes("기술성 증빙") ? !n.hasPatent && !n.hasLab && !n.hasCerts && !n.hasVenture : !1;
		case "kosme": return r.includes("제조/시설투자") ? n.hasManufacturing || n.facilityIntent || n.growth || n.hasEmploymentGrowth || n.hasExport || n.hasTech || n.isCorp && n.revenueEok >= 5 : r.includes("소액") ? n.smallFundOnly : !1;
		case "semas": return r.includes("연매출 5억 미만") ? n.revenueEok < 5 : r.includes("창업 초기") ? n.input.years === "1년 미만" || n.industryCategory === "음식/외식" || n.industryCategory === "서비스" || n.industryCategory === "도소매" || n.employeesIdx <= 1 : !1;
		case "regional": return r.includes("연매출 5억 미만") ? n.revenueEok < 5 : r.includes("저신용") ? n.lowCredit || n.heavySecondFinance || n.someSecondFinance : !1;
		case "misaeng": return r.includes("저신용") ? n.lowCredit : r.includes("카드론") ? n.heavySecondFinance : r.includes("정상 신용") ? !n.lowCredit && n.revenueEok >= 5 : !1;
		default: return !1;
	}
}
function Tg(e, t) {
	let n = 50, r = [], i = [], a = !1, o, s;
	yg(e, t) && (n += 18, r.push(`${t.industryCategory} 업종에 적합한 기관이에요.`)), bg(e, t) && (n += 14, r.push(`${t.input.purpose} 목적과 맞는 자금이 있습니다.`));
	let c = xg(e, t);
	c > 0 && (n += c * 6, r.push(`보유 강점(${t.strengthKeywords.join("·")})이 이 기관 평가에 유리해요.`)), t.highCredit ? n += 6 : t.lowCredit ? n -= 6 : n += 3, t.lowCredit && /저신용|초저신용|소상공인|영세/.test(e.tier) && (n += 8, r.push("저신용·소상공인 계층 접근성이 좋은 기관이에요."));
	let l = Sg(e, t);
	n -= l.length * 9;
	let u = l.length;
	for (let e of l.slice(0, 1)) i.push(e);
	e.key === "semas" && _h(t) === "unsure" && (n -= 12, u += 1, i.unshift(vh(t)));
	let d = _g.revenueTierRules.find((t) => t.agencyKey === e.key);
	if (d) {
		let e = d.tiers.find((e) => t.revenueEok < e.maxEok);
		if (e) {
			let r = Cg(t), c = r.length >= d.exception.minSignals, l = c ? Math.round(e.penalty / 2) : e.penalty;
			n -= l, u += 1, c ? (a = !0, o = `${d.exception.label} — 강점(${r.slice(0, 3).join("·")})이 많아 예외적으로 검토 가능하나 신중 접근이 필요합니다.`, i.unshift(e.reason)) : (s = e.reason, i.unshift(e.reason));
		}
	}
	let f = _g.agencyAdjustRules.find((t) => t.agencyKey === e.key);
	if (f) {
		for (let i of f.boosts) wg(e.key, i, t) && (n += i.score ?? 0, r.length < 3 && r.push(i.reason));
		for (let r of f.cautions) wg(e.key, r, t) && (n -= r.penalty ?? 0, u += 1, i.push(r.reason), s ||= r.reason);
	}
	for (let t of e.cautions.slice(0, 2)) i.includes(t) || i.push(t);
	return r.length === 0 && r.push(e.consultingScript), {
		rule: e,
		score: gg(n),
		raw: Math.round(n),
		penaltyCount: u,
		reasons: r.slice(0, 3),
		cautions: i.slice(0, 2),
		exceptionalReview: a,
		exceptionalNote: o,
		deprioritizedReason: s
	};
}
var Eg = [
	"semas",
	"regional",
	"kodit",
	"kibo",
	"kosme",
	"misaeng"
];
function Dg(e, t) {
	let n = t.agencies.filter((e) => Eg.includes(e.key)).map((t) => Tg(t, e)), r = _h(e), i = Fh(e), a = og(e), o = n.filter((e) => e.rule.key === "semas" && (r === "no" || a.state === "closed") || e.rule.key === "kosme" && i.state === "closed"), s = n.filter((e) => !o.includes(e)).sort((e, t) => t.score - e.score || e.penaltyCount - t.penaltyCount || t.raw - e.raw || Eg.indexOf(e.rule.key) - Eg.indexOf(t.rule.key));
	if (r === "unsure" && s[0]?.rule.key === "semas" && s.length > 1) {
		let [e, t] = s;
		s[0] = t, s[1] = e;
	}
	let c = s.slice(0, 3), l = [...s.slice(3), ...o];
	return {
		recommendations: c.map((e, t) => ({
			rank: t + 1,
			name: e.rule.name,
			score: e.score,
			reasons: e.reasons,
			cautions: e.cautions,
			...e.exceptionalReview ? {
				exceptionalReview: !0,
				exceptionalNote: e.exceptionalNote
			} : {}
		})),
		deprioritized: l.map((t) => ({
			name: t.rule.name,
			reason: o.includes(t) ? t.rule.key === "kosme" ? `${i.stops[0].text}(2027년 공고 ${i.stops[0].rule})` : a.state === "closed" ? `${a.stops[0].text}(2027년 공고 ${a.stops[0].rule})` : vh(e) : t.deprioritizedReason ?? Og(t.rule, e)
		})).filter((e) => !!e.reason)
	};
}
function Og(e, t) {
	switch (e.key) {
		case "kodit": return t.revenueEok < 5 ? "전년도 매출 5억 미만으로 기업 체급상 신보보다 지역신보·소진공이 현실적입니다." : "현재 조건에서는 상위 기관 대비 우선순위가 낮습니다.";
		case "kibo": return t.hasTech ? "현재 조건에서는 상위 기관 대비 우선순위가 낮습니다." : "기술성 증빙(특허·연구소·인증)이 부족해 기술평가 통과 가능성이 낮습니다.";
		case "kosme": return t.smallFundOnly ? "소액 운전자금만 필요해 중진공 직접대출보다 소진공·지역신보가 빠릅니다." : !t.facilityIntent && !t.growth && !t.hasManufacturing ? "시설투자·성장성 자료가 부족해 중진공 우선순위가 낮습니다." : "현재 조건에서는 상위 기관 대비 우선순위가 낮습니다.";
		case "misaeng": return t.lowCredit ? "현재 조건에서는 상위 기관 대비 우선순위가 낮습니다." : "정상 신용이라 미소금융보다 더 큰 기관이 유리합니다.";
		case "semas": return t.revenueEok >= 10 ? "매출 체급이 커서 소상공인 기관 한도로는 부족할 수 있습니다." : "현재 조건에서는 상위 기관 대비 우선순위가 낮습니다.";
		case "regional": return t.revenueEok >= 10 ? "규모가 커져 지역재단 소액 보증보다 신보·중진공이 적합합니다." : "현재 조건에서는 상위 기관 대비 우선순위가 낮습니다.";
		default: return null;
	}
}
//#endregion
//#region src/tools/policyFunding/engine/riskAnalyzer.ts
function kg(e, t) {
	let n = 25, r = 0, i = [], a = [], o = e.input, s = (e, t) => {
		n += t, i.push({
			text: e,
			weight: t
		});
	}, c = mh(o.industry);
	c.kind === "hard" ? (s(`${c.note} — 해당하면 기관 접수 불가`, 45), r = Math.max(r, 70)) : c.kind === "partial" && s(`${c.note}`, 10);
	let l = ph(o);
	l.length > 0 && (s(`${l.map((e) => e.condition.replace(/\s*있음$/, "")).join("·")} — 체납 해소 전에는 대부분 기관 접수 불가`, 45), r = Math.max(r, 70)), o.debtRelief === "파산" || o.debtRelief === "회생" ? (s(`${o.debtRelief} 진행·이력 — 면책·인가 여부 ★확인 전에는 접수가 어렵습니다.`, 32), r = Math.max(r, 55)) : o.debtRelief === "신용회복" && s("신용회복 진행 중 — 저신용 대응 상품 위주로만 접근 가능합니다.", 18);
	let u = o.creditBand ?? "미확인";
	u === "600점 미만" ? (s("대표 신용 600점 미만 — 일반 기관은 거절 가능성이 큽니다.", 30), r = Math.max(r, 55)) : u === "600점대" || o.credit === "낮음" ? s("대표 신용이 낮아 한도 축소·거절 가능성이 있습니다.", 22) : o.credit === "알 수 없음" && u === "미확인" ? s("대표 신용 미확인 — 조회 전까지 접근 상품이 갈립니다.", 10) : e.highCredit && (n -= 8), o.recentDelinquency === "있음" && s("최근 연체 있음 — 연체 해소 전에는 심사 통과가 어렵습니다.", 15), o.secondFinance === "많음" ? s("2금융·카드론이 많아 상환 위기 신호로 감점됩니다.", 12) : o.secondFinance === "일부 있음" && s("2금융 사용 이력이 있어 설명이 필요합니다.", 5), o.existingDebtLevel === "매출 초과" ? s("기존 대출이 매출보다 많아 추가 한도가 거의 없습니다.", 15) : o.existingDebtLevel === "매출 대비 높음" && s("기존 대출이 매출 대비 높아 한도가 줄 수 있습니다.", 8), o.netProfit === "적자" && s("최근 적자 — 상환 능력을 숫자로 설명해야 합니다.", 8), o.debtRatioStatus === "높음" && s("부채비율이 높아 재무 평가에서 감점됩니다.", 8), o.interestCoverage === "낮음" && s("이자보상배수가 낮아 이자 낼 힘이 약해 보입니다.", 8), o.years === "1년 미만" ? s("업력 1년 미만으로 매출 실적이 부족할 수 있습니다.", 14) : o.years === "7년 이상" && (n -= 4), (o.purpose === "저신용자금" || o.purpose === "긴급자금") && s(`${o.purpose} 성격상 시기·상품 제약이 있을 수 있습니다.`, 6), (e.industryCategory === "음식/외식" || e.industryCategory === "도소매") && s(`${e.industryCategory} 업종은 담보·기술 근거가 약해 한도가 제한적일 수 있습니다.`, 6), !e.hasTech && !e.hasManufacturing && !e.hasExport ? s("뚜렷한 가점 요소가 적어 재무·성실납세로 승부해야 합니다.", 6) : n -= 4, o.employees === "10명 이상" && e.industryCategory !== "제조" && (n += 4);
	let d = (o.taxArrears ?? "미확인") === "미확인" || (o.insuranceArrears ?? "미확인") === "미확인", f = t.preRestrictions.find((e) => e.severity === "blocker");
	l.length === 0 && d && f && a.push(`${f.label} 여부를 먼저 확인하세요(미정리 시 접수 자체가 막힙니다).`), a.push("정책자금은 예산·접수 시기의 영향을 받습니다."), n = Math.max(r, Math.max(0, Math.min(100, Math.round(n))));
	let p = n < 20 ? "매우 낮음" : n < 35 ? "낮음" : n < 52 ? "보통" : n < 70 ? "높음" : "매우 높음", m = i.map((e, t) => ({
		...e,
		idx: t
	})).sort((e, t) => t.weight - e.weight || e.idx - t.idx).map((e) => e.text), h = `현재 정보 기준 리스크는 '${p}'입니다. ` + (m[0] ?? "현재 입력으로는 큰 위험 요소가 보이지 않습니다.") + " 접수 전 납세·4대보험·기대출·재무제표를 함께 점검하면 리스크를 낮출 수 있습니다.";
	return {
		level: p,
		score: n,
		factors: m.slice(0, 5),
		explanation: h,
		reminders: a
	};
}
//#endregion
//#region src/tools/policyFunding/engine/reasoning.ts
var Ag = {
	제조업: "제조 기반이고",
	기술력: "기술력을 갖췄으며",
	특허: "특허를 보유하고 있고",
	연구소: "부설연구소를 운영하고 있으며",
	벤처: "벤처 요건을 갖췄고",
	청년대표: "청년 대표이며",
	고용증가: "고용을 늘리고 있고",
	수출: "수출 실적이 있으며"
};
function jg(e, t, n, r, i, a) {
	let o = e.input, s = t[0]?.name ?? "신용보증기금", c = o.industry || e.industryCategory, l = o.strengths.filter((e) => e !== "없음").map((e) => Ag[e]).filter(Boolean), u = `${c}이며 ${l.length > 0 ? l.join(" ") + " " : ""}${o.purpose === "시설자금" ? "시설투자" : o.purpose} 목적이기 때문에 ${P(s, "이/가")} 가장 적합합니다.`, d = n.filter((e) => (e.matchRate ?? 0) >= 55).length, f = d > 0 ? ` 비슷한 조건의 승인 사례도 ${d}건 확인됩니다.` : "", p = (t[0]?.cautions[0] ?? r.factors[0] ?? "재무제표와 기대출 상태 확인이 필요합니다.").replace(/[.!?]$/, ""), m = i.checkpoints.find((e) => [
		"taxArrears",
		"financialStatement",
		"existingDebt"
	].includes(e.key)), h = ` 다만 ${p}. ` + (e.lowCredit ? "신용이 낮은 편이라 저신용 대응 상품부터 단계적으로 접근하는 것이 안전합니다." : `${m ? "세금 체납·재무제표·기대출" : "재무제표와 부채비율"} 확인을 먼저 권합니다.`);
	return (a && a.level === "낮음" && a.reasons[0] ? `지금은 진행이 어렵습니다 — ${a.reasons[0]}. 이 문제를 먼저 정리한 뒤를 기준으로 보면, ` : "") + u + f + h;
}
//#endregion
//#region src/tools/policyFunding/engine/scriptGenerator.ts
function Mg(e, t) {
	return e.scriptGroups.find((e) => e.key === t)?.scripts ?? [];
}
function Ng(e, t, n) {
	let r = t.replace("기금", "").replace("공단", ""), i = e.filter((e) => e.includes(t) || e.includes(r)), a = e.filter((e) => !i.includes(e));
	return [...i, ...a].slice(0, n);
}
function Pg(e, t) {
	let n = [], r = e.input;
	return e.revenueEok < 5 && t !== "신용보증기금" && n.push("매출 5억 미만이라 신보 진행보다는 지역신보·소진공이 현실적인지 먼저 확인하세요."), e.shortCareer && n.push("대표가 이 업을 왜 할 수 있는지 — 경력·스토리를 먼저 확인하세요."), e.facilityIntent && n.push("시설자금이면 견적서·기계(설비) 사진·자기자금 준비 여부를 확인하세요."), e.lowCredit && n.push("최근 연체, 카드론, 2금융권 사용 여부를 반드시 확인하세요."), r.employees !== "0명" && n.push("4대보험 가입자명부를 받고, 고용지원금 가능성도 함께 확인하세요."), (r.taxArrears === "미확인" || r.taxArrears === void 0) && n.push("국세·지방세 체납 여부를 확인하세요 (체납 시 접수 자체가 막힙니다)."), n;
}
function Fg(e, t, n) {
	let r = Pg(e, t), i = Mg(n, "firstConsultQuestions"), a = [...r, ...i.filter((e) => !r.includes(e))].slice(0, 5), o = Ng(Mg(n, "agencyRecommendation"), t, 3), s = Mg(n, "documentRequest");
	return {
		questions: a,
		keyPoints: o,
		closingLines: [Ng(Mg(n, "agencyRecommendation"), t, 1)[0] ?? `${t} 기준으로 준비하면 승인 가능성이 높습니다.`, s[s.length - 1] ?? "오늘 서류부터 준비를 시작하시죠."],
		objectionLines: [Mg(n, "costObjection")[0] ?? "부담되시는 점 이해합니다. 우선 가능성만 진단해드릴게요.", Mg(n, "competitorComparison")[0] ?? "비교는 당연합니다. 기관 설계와 서류 완성도로 결과를 만들겠습니다."]
	};
}
function Ig(e, t, n, r) {
	let i = e.companyName, a = e.input.purpose, o = r?.level === "낮음", s = r?.firstFix ?? "먼저 정리할 부분", c = `${i} 대표님 안녕하세요 😊\n` + (o ? `오늘 말씀 나눈 대로 기관 접수 전에 먼저 정리할 부분이 있어 함께 확인하겠습니다(${s}).\n아래 서류를 보내 주시면 무엇부터 정리할지 확인해 안내드릴게요.\n\n` : `오늘 말씀 나눈 대로 ${t} 기준으로 검토를 진행하겠습니다.\n아래 서류만 준비해 주시면 한도부터 꼼꼼히 확인해 정리해드릴게요.\n\n`) + n.requiredDocuments.map((e, t) => `${t + 1}. ${e}`).join("\n") + "\n\n" + (Mg(n, "documentRequest").slice(-1)[0] ?? "사진/파일 편하신 형태로 보내주시면 됩니다. 감사합니다!"), l = Mg(n, "reContact");
	return {
		documentMessage: c,
		followUpMessage: `${i} 대표님, 안녕하세요 😊\n${l[0] ?? "지난 상담 이후 검토를 이어가고 있어 짧게 연락드립니다."}\n` + (o ? `말씀 주신 ${a} 관련해, 기관 접수 전에 먼저 정리할 부분(${s})이 있어 함께 보면 좋겠습니다.\n` : `말씀 주신 ${a} 관련해 ${t} 기준으로 준비하면 충분히 가능성이 있어 보입니다.\n`) + `${l[1] ?? "편하신 시간에 10분만 통화 가능하실까요?"}`
	};
}
function Lg(e, t) {
	let n = {
		"음식/외식": "음식점·외식",
		제조: "제조업",
		도소매: "온라인 쇼핑몰·유통",
		서비스: "서비스업"
	}[e.industryCategory];
	if (!n) return null;
	let r = t.planQuestions.find((e) => e.industry === n);
	return r ? r.focus.join("·") : null;
}
function Rg(e, t, n, r) {
	let i = [], a = n.preRestrictions.find((e) => e.severity === "blocker");
	a && i.push(`${a.label} — ${a.detail}`);
	for (let e of n.fiveChecklist) {
		if (i.length >= 4) break;
		i.push(`${e.label} 확인 — ${e.why}`);
	}
	let o = t.factors.slice(0, 4), s = r && r.level === "낮음" && r.firstFix ? [`기관 접수보다 먼저: ${r.firstFix} — 그 전에는 서류를 모아도 쓰기 어렵습니다.`] : ["1순위 기관부터 서류를 완비해 한도를 최대한 끌어올리세요."], c = Lg(e, n);
	c && s.push(`사업계획서에서 ${c} 중심으로 숫자를 제시하세요.`), e.hasTech && s.push("기술력·특허·연구소를 기술평가 자료로 정리하면 등급과 한도가 함께 올라갑니다."), e.lowCredit && s.push("저신용이면 소진공·지역재단 소액부터 접근해 실적을 쌓은 뒤 확대하세요.");
	let l = [];
	for (let e of n.contractNotices) [
		"noGuarantee",
		"customerFault",
		"feeTiming",
		"arrearsRisk"
	].includes(e.key) && l.push(e.text);
	return {
		firstChecks: i.slice(0, 4),
		risks: o,
		strategies: s.slice(0, 4),
		neverPromise: l.slice(0, 4)
	};
}
//#endregion
//#region src/tools/policyFunding/engine/upsellEngine.ts
function zg(e, t) {
	let n = e.trigger;
	return n.includes("직원 증가") || n.includes("고용 증가") ? t.hasEmploymentGrowth : n.includes("직원 있음") ? t.input.employees !== "0명" : n.includes("제조") || n.includes("기술") || n.includes("특허") ? t.hasManufacturing || t.hasTech : n.includes("매출 10억 이상 법인") ? t.isCorp && t.revenueEok >= 10 : n.includes("창업 초기") || n.includes("청년") ? t.isYouth || t.input.years === "1년 미만" || t.input.purpose === "창업자금" : n.includes("수출") ? t.hasExport : n.includes("R&D") ? t.hasTech || t.industryCategory === "IT/지식서비스" : n.includes("개인사업자 매출 증가") ? !t.isCorp && t.revenueEok >= 5 : !1;
}
function Bg(e, t) {
	let n = new Map(t.upsells.map((e) => [e.key, e])), r = [];
	for (let n of t.upsellRules) if (zg(n, e)) for (let e of n.recommendKeys) r.includes(e) || r.push(e);
	let i = r.map((e) => n.get(e)).filter((e) => !!e).map((e) => ({
		title: e.name,
		desc: e.consultingScript
	}));
	return i.length === 0 && i.push({
		title: "정기 정책자금 점검",
		desc: "지금 당장 큰 업셀 포인트는 적지만, 분기별 정책자금 점검 리마인드로 재접촉 관계를 유지하세요."
	}), i.slice(0, 5);
}
//#endregion
//#region src/tools/policyFunding/engine/roadmapEngine.ts
var Vg = {
	meta: {
		title: "기관별 진행 로드맵",
		source: "인콜 스크립트 2차 TM(기간 안내) + 전자책 진행 순서 + 승인 케이스 진행 패턴",
		description: "roadmapEngine 이 1순위 기관에 맞는 단계별 로드맵을 읽는다. day 는 오늘 기준 오프셋(일)."
	},
	roadmaps: [
		{
			agencyKey: "kibo",
			agencyName: "기술보증기금",
			steps: [
				{
					day: 0,
					task: "기술자료·특허 증빙 정리 (특허증·인증서·제품 자료)"
				},
				{
					day: 3,
					task: "재무·매출 기본서류 수집"
				},
				{
					day: 7,
					task: "기술사업계획서 작성 (기술→제품→거래처→매출 사슬)"
				},
				{
					day: 15,
					task: "기보 접수 + 기술평가 준비"
				},
				{
					day: 30,
					task: "기술평가·현장실사 대응 (증빙 눈으로 보여주기)"
				},
				{
					day: 45,
					task: "보증서 발급"
				},
				{
					day: 55,
					task: "은행 대출 신청"
				},
				{
					day: 65,
					task: "자금 실행"
				}
			]
		},
		{
			agencyKey: "kodit",
			agencyName: "신용보증기금",
			steps: [
				{
					day: 0,
					task: "재무자료 수집 (표준재무제표 3개년·부가세 증명)"
				},
				{
					day: 3,
					task: "재무제표 오류·정합성 사전 점검"
				},
				{
					day: 7,
					task: "기업분석 대비 매출·현금흐름 정리"
				},
				{
					day: 12,
					task: "사업계획서 작성 (매출·상환 논리 중심)"
				},
				{
					day: 18,
					task: "신보 접수"
				},
				{
					day: 32,
					task: "보증심사·실사 대응"
				},
				{
					day: 45,
					task: "보증서 발급 → 은행 대출 신청"
				},
				{
					day: 55,
					task: "자금 실행"
				}
			]
		},
		{
			agencyKey: "kosme",
			agencyName: "중소벤처기업진흥공단",
			steps: [
				{
					day: 0,
					task: "예산·접수 시기 확인 (소진 빠름 — 타이밍 관리)"
				},
				{
					day: 3,
					task: "설비 견적·투자계획 정리"
				},
				{
					day: 10,
					task: "사업계획서 작성 (고용·생산성·시장확대)"
				},
				{
					day: 15,
					task: "발표(PT) 준비·리허설"
				},
				{
					day: 20,
					task: "중진공 접수"
				},
				{
					day: 35,
					task: "심사·현장실사 대응"
				},
				{
					day: 55,
					task: "승인·약정"
				},
				{
					day: 65,
					task: "직접대출 실행"
				}
			]
		},
		{
			agencyKey: "semas",
			agencyName: "소상공인시장진흥공단",
			steps: [
				{
					day: 0,
					task: "기본서류 수집 (사업자·부가세·매출 증빙)"
				},
				{
					day: 3,
					task: "자금 사용처 항목별 명세 작성"
				},
				{
					day: 7,
					task: "소진공 자금 종류 확정 (일반/특화/혁신성장 등)"
				},
				{
					day: 10,
					task: "접수 (지역별 접수일 확인)"
				},
				{
					day: 20,
					task: "확인·심사 대응"
				},
				{
					day: 30,
					task: "승인·약정"
				},
				{
					day: 40,
					task: "자금 실행"
				}
			]
		},
		{
			agencyKey: "regional",
			agencyName: "지역신용보증재단",
			steps: [
				{
					day: 0,
					task: "관할 재단·특례상품 확인"
				},
				{
					day: 3,
					task: "기본서류 + 신용 이력 정리"
				},
				{
					day: 7,
					task: "재단 상담 예약·접수"
				},
				{
					day: 15,
					task: "현장 확인(실사) 대응"
				},
				{
					day: 25,
					task: "보증서 발급"
				},
				{
					day: 32,
					task: "은행 대출 실행"
				}
			]
		},
		{
			agencyKey: "misaeng",
			agencyName: "미소금융",
			steps: [
				{
					day: 0,
					task: "고금리 채무 현황 정리 (카드론·대부업 목록)"
				},
				{
					day: 3,
					task: "미소금융 상담 예약"
				},
				{
					day: 7,
					task: "접수·심사"
				},
				{
					day: 15,
					task: "소액 실행 → 고금리 우선 정리"
				},
				{
					day: 45,
					task: "성실 상환 실적 축적"
				},
				{
					day: 90,
					task: "지역신보·소진공 단계 확대 검토"
				}
			]
		}
	]
}.roadmaps;
function Hg(e) {
	return e === 0 ? "오늘" : `${e}일`;
}
function Ug(e, t) {
	let n = e.map((e) => ({
		offsetLabel: Hg(e.day),
		offsetDays: e.day,
		task: e.task,
		phase: e.day <= 30 ? "30일" : e.day <= 60 ? "60일" : "90일"
	}));
	return {
		steps: n,
		phases: {
			d30: n.filter((e) => e.phase === "30일").map((e) => e.task),
			d60: n.filter((e) => e.phase === "60일").map((e) => e.task),
			d90: n.filter((e) => e.phase === "90일").map((e) => e.task)
		},
		...t ? { agency: t } : {}
	};
}
function Wg(e, t, n) {
	let r = Vg.find((e) => e.agencyName === t || t.includes(e.agencyName));
	if (r) {
		let t = [...r.steps.map((e) => ({ ...e }))];
		return e.taxBlocked && t.unshift({
			day: 0,
			task: "⚠ 국세/4대보험 체납 완납 정리 (접수 전 필수)"
		}), e.lowCredit && r.agencyKey !== "misaeng" && t.splice(1, 0, {
			day: 2,
			task: "신용 이슈 정리 + 저신용 대응 상품 병행 확인"
		}), n.score >= 60 && t.push({
			day: Math.max(...t.map((e) => e.day)) + 10,
			task: "부결 시 원인 분석 후 보완·재도전"
		}), Ug(t, r.agencyName);
	}
	return Ug([
		{
			day: 0,
			task: "기본자료 요청 (사업자등록증·부가세·재무제표)"
		},
		{
			day: 3,
			task: "세금·4대보험 완납, 기대출·연체 상태 확인"
		},
		{
			day: 7,
			task: "대표 상담 — 자금 목적·희망 금액·강점 확정"
		},
		{
			day: 15,
			task: "사업계획·자금사용계획 정리"
		},
		{
			day: 30,
			task: `${t} 서류 완비 및 접수 준비`
		},
		{
			day: 45,
			task: `${t} 기관 접수`
		},
		{
			day: 60,
			task: "심사·실사 대응 준비"
		},
		{
			day: 90,
			task: "승인 후 약정 및 실행"
		}
	], t);
}
//#endregion
//#region src/tools/policyFunding/engine/confidenceCalculator.ts
function Gg(e, t, n) {
	let r = 50, i = [], a = e.input;
	a.industry.trim() ? r += 10 : (r -= 10, i.push("업종 미입력 — 업종을 알려주시면 정확도가 올라갑니다.")), a.strengths.filter((e) => e !== "없음").length > 0 && (r += 8, i.push("보유 강점이 입력되어 기관 판단 근거가 충분합니다.")), a.credit === "알 수 없음" ? (r -= 8, i.push("대표 신용 미확인 — 신용 확인 후 재진단을 권합니다.")) : r += 6, a.memo.trim().length >= 20 && (r += 4), a.companyName.trim() && (r += 2);
	let o = n[0]?.matchRate ?? 0, s = n.filter((e) => (e.matchRate ?? 0) >= 55).length;
	o >= 70 ? (r += 12, i.push(`유사 승인 사례가 충분합니다 (최고 매칭 ${o}%).`)) : o >= 55 ? (r += 6, i.push(`유사 사례가 확인됩니다 (최고 매칭 ${o}%).`)) : i.push("딱 맞는 유사 사례가 적어 추가 정보가 있으면 좋습니다."), r += Math.min(8, s * 2);
	let c = (t[0]?.score ?? 0) - (t[1]?.score ?? 0);
	return c >= 15 ? (r += 10, i.push("1순위 기관이 명확히 앞섭니다.")) : c >= 8 ? r += 5 : i.push("상위 기관 간 점수가 근접해 병행 전략 검토가 필요합니다."), r = Math.max(40, Math.min(98, Math.round(r))), {
		score: r,
		level: r >= 85 ? "매우 높음" : r >= 70 ? "높음" : r >= 55 ? "보통" : "낮음",
		reasons: i.slice(0, 5)
	};
}
//#endregion
//#region src/tools/policyFunding/engine/planEngine.ts
var Kg = {
	meta: {
		title: "기관별 사업계획 평가 Framework",
		source: "김팀장 정책자금 전자책 + 인콜 스크립트 면담 포인트 + 승인 케이스 패턴",
		description: "기관마다 사업계획서에서 보는 포인트가 다르다. planEngine·storyEngine·reasoning 이 이 파일을 읽어 기관 맞춤 사업계획을 코칭한다."
	},
	frameworks: [
		{
			agencyKey: "kibo",
			agencyName: "기술보증기금",
			focus: [
				"기술성",
				"시장성",
				"대표역량",
				"제품",
				"특허",
				"R&D",
				"거래처",
				"생산능력"
			],
			emphasis: "시설투자 금액보다 기술성·시장성·특허·거래처를 더 강조하면 좋습니다. 기술이 매출로 연결되는 고리를 문서로 보여주세요.",
			storyTone: "기술 차별성과 상용화 단계를 중심으로, 특허·연구소가 매출로 이어지는 인과를 서술",
			planPriorities: [
				"기술 차별성 설명",
				"특허·인증과 제품의 연결",
				"거래처·수요처 확보 근거",
				"생산능력과 투자 후 변화"
			]
		},
		{
			agencyKey: "kodit",
			agencyName: "신용보증기금",
			focus: [
				"매출",
				"현금흐름",
				"재무",
				"성장성",
				"상환능력"
			],
			emphasis: "기술 자랑보다 매출·현금흐름·상환능력 숫자를 더 강조하면 좋습니다. 재무제표 정합성과 매출 추이가 핵심입니다.",
			storyTone: "매출 흐름과 상환 재원을 중심으로, 성장성을 보수적 숫자로 증명하는 서술",
			planPriorities: [
				"3개년 매출 추이와 해석",
				"현금흐름·상환 재원",
				"부채 관리 계획",
				"성장성의 숫자 근거"
			]
		},
		{
			agencyKey: "kosme",
			agencyName: "중소벤처기업진흥공단",
			focus: [
				"고용",
				"투자",
				"시설",
				"생산성",
				"시장확대"
			],
			emphasis: "고용 창출 계획과 시설 투자 후 생산성 변화를 더 강조하면 좋습니다. 투자→생산성→고용→시장확대의 선순환을 그려주세요.",
			storyTone: "투자 계획과 고용·생산성 효과를 정책 목적(성장·일자리)에 맞춰 서술",
			planPriorities: [
				"시설 투자 내역과 견적",
				"생산성 개선 수치",
				"고용 창출 계획",
				"시장 확대 전략"
			]
		},
		{
			agencyKey: "semas",
			agencyName: "소상공인시장진흥공단",
			focus: [
				"자금사용처",
				"긴급성",
				"운영계획",
				"상환가능성"
			],
			emphasis: "거창한 비전보다 자금 사용처의 구체성과 긴급성, 그리고 갚을 수 있다는 운영 계획을 더 강조하면 좋습니다.",
			storyTone: "생활밀착형 언어로 자금 사용처를 항목별로 밝히고, 소박하지만 확실한 상환 계획을 서술",
			planPriorities: [
				"자금 사용처 항목별 명세",
				"왜 지금 필요한지(긴급성)",
				"월 단위 운영 계획",
				"상환 가능성 근거"
			]
		},
		{
			agencyKey: "regional",
			agencyName: "지역신용보증재단",
			focus: [
				"사업성",
				"대표자",
				"매출",
				"신용"
			],
			emphasis: "대표자의 성실성·경력과 사업의 지속 가능성을 더 강조하면 좋습니다. 신용 이슈가 있다면 정리 계획을 함께 보여주세요.",
			storyTone: "대표자 스토리(경력·성실함)와 실제 영업 실체를 중심으로 신뢰를 쌓는 서술",
			planPriorities: [
				"대표 경력과 사업 스토리",
				"실제 영업 증빙",
				"매출 흐름",
				"신용 관리 계획"
			]
		},
		{
			agencyKey: "misaeng",
			agencyName: "미소금융",
			focus: [
				"긴급성",
				"자활 의지",
				"소액 상환 계획",
				"고금리 정리"
			],
			emphasis: "고금리 부채 정리 계획과 소액이라도 확실히 갚겠다는 상환 계획을 강조하면 좋습니다.",
			storyTone: "재기·자활 의지와 현실적인 소액 상환 계획을 진솔하게 서술",
			planPriorities: [
				"고금리 부채 정리 순서",
				"월 상환 가능액",
				"매출 회복 계획"
			]
		}
	],
	scoreDimensions: [
		{
			key: "tech",
			label: "기술성",
			max: 12
		},
		{
			key: "market",
			label: "시장성",
			max: 12
		},
		{
			key: "evidence",
			label: "근거자료",
			max: 12
		},
		{
			key: "revenueLogic",
			label: "매출논리",
			max: 12
		},
		{
			key: "employmentLogic",
			label: "고용논리",
			max: 10
		},
		{
			key: "facilityLogic",
			label: "시설논리",
			max: 10
		},
		{
			key: "fundUseLogic",
			label: "자금사용논리",
			max: 12
		},
		{
			key: "viability",
			label: "사업성",
			max: 10
		},
		{
			key: "ceoCapability",
			label: "대표역량",
			max: 10
		}
	]
};
function qg(e) {
	return Kg.frameworks.find((t) => t.agencyName === e || e.includes(t.agencyName)) ?? Kg.frameworks.find((e) => e.agencyKey === "semas");
}
function Jg(e, t) {
	let n = e.input, r = (e) => e === "명확함" ? 1 : e === "보통" ? .6 : e === "불명확" ? .25 : .35, i = (e) => e === "있음" ? 1 : e === "없음" ? .2 : .4;
	switch (t) {
		case "tech": {
			if (!(e.industryCategory === "제조" || e.industryCategory === "IT/지식서비스") && !e.hasTech) return { ratio: .55 };
			let t = .25;
			return e.hasTech && (t += .3), e.hasPatent && (t += .2), e.hasLab && (t += .15), e.hasCerts && (t += .1), {
				ratio: Math.min(1, t),
				note: e.hasTech ? void 0 : "기술·특허·인증 근거가 없습니다. 기술 요소가 있다면 증빙을 확보하세요."
			};
		}
		case "market": {
			let t = .2 + (e.hasMajorClients ? .35 : 0) + (e.growth ? .25 : 0) + r(n.growthPlan) * .2;
			return {
				ratio: Math.min(1, t),
				note: e.hasMajorClients ? void 0 : "거래처·수요처 확보 근거가 약합니다. 계약서·발주서를 확보하세요."
			};
		}
		case "evidence": {
			let e = i(n.assetEvidence) * .4 + (n.bizPlanReadiness === "자료 충분" ? .35 : n.bizPlanReadiness === "초안 있음" ? .2 : .05) + i(n.majorClients) * .25;
			return {
				ratio: Math.min(1, e),
				note: n.assetEvidence === "있음" ? void 0 : "눈으로 보여줄 자료(사진·견적·계약)가 부족합니다."
			};
		}
		case "revenueLogic": {
			let t = .15 + (e.growth ? .3 : .05) + (n.netProfit === "흑자" ? .25 : n.netProfit === "손익분기" ? .15 : .05) + r(n.fundUseClarity) * .3;
			return {
				ratio: Math.min(1, t),
				note: e.growth ? void 0 : "매출 증가 논리(과거 추세·수요 근거)를 보완하세요."
			};
		}
		case "employmentLogic": {
			let e = (n.employees === "0명" ? .1 : .4) + (n.hiringPlan === "있음" ? .3 : .05) + (n.youthEmployment === "있음" || n.youthEmployment === "예정" ? .3 : .05);
			return {
				ratio: Math.min(1, e),
				note: n.hiringPlan === "있음" ? void 0 : "고용 창출 계획이 없습니다. 채용 계획이 있으면 큰 가점입니다."
			};
		}
		case "facilityLogic": {
			if (!e.facilityIntent) return {
				ratio: r(n.fundUseClarity) * .8,
				note: void 0
			};
			let t = .15 + (n.selfFunding === "있음" ? .3 : n.selfFunding === "일부 있음" ? .2 : .05) + i(n.assetEvidence) * .3 + (n.facilityUse && n.facilityUse !== "해당없음" ? .25 : .05);
			return {
				ratio: Math.min(1, t),
				note: n.selfFunding === "없음" ? "자기자금 준비가 없습니다. 일부라도 준비하면 신뢰가 올라갑니다." : i(n.assetEvidence) < 1 ? "견적서·설비 사진을 확보하세요." : void 0
			};
		}
		case "fundUseLogic": {
			let e = n.workingCapitalUse && n.workingCapitalUse !== "해당없음" || n.facilityUse && n.facilityUse !== "해당없음", t = r(n.fundUseClarity) * .5 + (e ? .3 : .05) + (n.fundingSize && n.fundingSize !== "미확인" ? .2 : .05);
			return {
				ratio: Math.min(1, t),
				note: r(n.fundUseClarity) < .6 ? "자금 사용처를 항목별 숫자로 구체화하세요." : void 0
			};
		}
		case "viability": {
			let t = .2 + (e.yearsIdx >= 2 ? .25 : e.yearsIdx === 1 ? .15 : .05) + (e.revenueEok >= 3 ? .25 : e.revenueEok >= 1 ? .15 : .05) + (n.netProfit === "흑자" ? .2 : .05) + (e.taxBlocked ? 0 : .1);
			return {
				ratio: Math.min(1, t),
				note: e.taxBlocked ? "체납이 있으면 사업성 이전에 접수가 막힙니다. 완납이 최우선입니다." : void 0
			};
		}
		case "ceoCapability": {
			let t = n.ceoCareer, i = (t === "10년 이상" ? .6 : t === "5~10년" ? .5 : t === "3~5년" ? .35 : t === "1~3년" ? .2 : .15) + (e.isYouth ? .15 : .05) + r(n.growthPlan) * .25;
			return {
				ratio: Math.min(1, i),
				note: t === "1년 미만" || t === "1~3년" ? "대표 경력이 짧습니다. '왜 이 업을 할 수 있는지' 스토리를 준비하세요." : void 0
			};
		}
		default: return { ratio: .5 };
	}
}
function Yg(e) {
	let t = Kg.scoreDimensions.map((t) => {
		let { ratio: n, note: r } = Jg(e, t.key);
		return {
			key: t.key,
			label: t.label,
			score: Math.round(t.max * n),
			max: t.max,
			note: r
		};
	});
	return {
		total: Math.min(100, t.reduce((e, t) => e + t.score, 0)),
		dimensions: t,
		weakPoints: t.filter((e) => e.score < e.max * .5 && e.note).map((e) => `${e.label}: ${e.note}`)
	};
}
//#endregion
//#region src/tools/policyFunding/engine/storyEngine.ts
var Xg = {
	meta: {
		title: "업종별 사업계획 스토리 템플릿 (3버전)",
		source: "김팀장 전자책 업종별 성공 스토리 + 승인 케이스 서사 구조",
		description: "storyEngine 이 업종(industryCategory)에 맞는 성장 사슬을 읽어 보수형·일반형·성장형 3가지 스토리 버전을 만든다. chain 은 매출로 이어지는 논리 고리, versions 는 톤별 서사. XX 는 대표와 함께 채울 숫자.",
		versionLegend: "conservative=보수적(안전·상환 강조) / balanced=일반적(균형) / growth=성장형(확장·비전 강조)"
	},
	industries: [
		{
			category: "제조",
			chain: [
				"생산성 향상",
				"납기 단축",
				"거래처 확대",
				"매출 증가"
			],
			versions: [
				{
					key: "conservative",
					label: "보수형",
					tone: "안정·상환 중심",
					story: "현재 확보된 거래처의 주문만으로도 생산이 빠듯한 상황입니다. 이번 설비 투자로 생산성을 XX% 높여 납기를 XX일 단축하면, 이미 들어온 주문을 안정적으로 소화해 월 매출 XX만원 증가가 예상됩니다. 무리한 확장 없이 개선된 현금흐름으로 상환하겠습니다."
				},
				{
					key: "balanced",
					label: "일반형",
					tone: "균형",
					story: "생산성 향상 → 납기 단축 → 거래처 확대 → 매출 증가의 선순환을 그립니다. 설비 도입으로 생산량이 XX% 늘면 지금 거절하던 주문을 받을 수 있고, 신규 거래처 XX곳 확보로 연매출 XX억 규모로 성장할 계획입니다."
				},
				{
					key: "growth",
					label: "성장형",
					tone: "확장·비전",
					story: "이번 투자는 생산능력 확충의 시작입니다. 생산성 XX% 향상으로 납기 경쟁력을 확보해 대형 거래처·수출로 시장을 확대하고, 3년 내 생산라인 증설과 고용 XX명 확대까지 이어가 매출 XX억 규모의 성장을 목표합니다."
				}
			]
		},
		{
			category: "음식/외식",
			chain: [
				"객단가 상승",
				"회전율 개선",
				"배달 확대",
				"재방문 증가",
				"매출 증가"
			],
			versions: [
				{
					key: "conservative",
					label: "보수형",
					tone: "안정·상환 중심",
					story: "현재 단골 중심의 안정적 매출이 있습니다. 이번 자금으로 주방 효율을 개선해 회전율을 높이고 객단가를 XX% 올리면, 무리한 확장 없이 월 매출 XX만원 증가가 가능합니다. 상환은 개선된 일 매출에서 무리 없이 이행하겠습니다."
				},
				{
					key: "balanced",
					label: "일반형",
					tone: "균형",
					story: "객단가 상승 → 회전율 개선 → 배달 확대 → 재방문 증가의 고리를 만듭니다. 메뉴·좌석 개선으로 객단가를 XX% 올리고 배달 채널을 더해 신규 고객을 확보, 재방문율 XX%로 월 매출 XX만원 증가를 계획합니다."
				},
				{
					key: "growth",
					label: "성장형",
					tone: "확장·비전",
					story: "검증된 맛과 운영을 기반으로 확장합니다. 객단가·회전율·배달을 동시에 끌어올려 매출을 XX% 성장시키고, 축적된 데이터로 2호점·프랜차이즈까지 확장해 매출 XX억 규모를 목표합니다."
				}
			]
		},
		{
			category: "도소매",
			chain: [
				"광고 집행",
				"재고 회전",
				"ROAS 개선",
				"반복 구매",
				"매출 증가"
			],
			versions: [
				{
					key: "conservative",
					label: "보수형",
					tone: "안정·상환 중심",
					story: "이미 검증된 상품과 채널이 있습니다. 이번 자금으로 잘 팔리는 상품의 재고를 선매입해 품절 손실을 줄이면, 확인된 수요만으로 월 매출 XX만원 증가가 가능합니다. 재고회전 XX일 기준으로 자금이 매출로 회전해 상환에 무리가 없습니다."
				},
				{
					key: "balanced",
					label: "일반형",
					tone: "균형",
					story: "광고 집행 → 재고 회전 → ROAS 개선 → 반복 구매의 고리를 만듭니다. 검증된 채널에 광고를 집행해 ROAS XX배를 유지하고, 재고를 안정적으로 회전시켜 반복 구매 고객 XX명 확보, 월 매출 XX만원 증가를 계획합니다."
				},
				{
					key: "growth",
					label: "성장형",
					tone: "확장·비전",
					story: "데이터 기반 마케팅으로 확장합니다. ROAS가 검증된 채널에 광고를 확대하고 상품군을 넓혀 반복 구매·정기 구독까지 만들며, 3년 내 자체 브랜드로 매출 XX억 규모 성장을 목표합니다."
				}
			]
		},
		{
			category: "IT/지식서비스",
			chain: [
				"사용자 증가",
				"반복 매출(구독)",
				"LTV 상승",
				"시장 확장"
			],
			versions: [
				{
					key: "conservative",
					label: "보수형",
					tone: "안정·상환 중심",
					story: "이미 확보된 고객사·사용자에서 반복 매출이 나오고 있습니다. 이번 자금으로 핵심 기능을 안정화해 이탈을 줄이면, 기존 고객 기반만으로 월 매출 XX만원 증가가 가능합니다. 반복 매출 구조라 상환 재원이 예측 가능합니다."
				},
				{
					key: "balanced",
					label: "일반형",
					tone: "균형",
					story: "사용자 증가 → 반복 매출 → LTV 상승 → 시장 확장의 고리를 만듭니다. 개발·마케팅 투자로 사용자를 XX명 늘리고 구독 전환율을 높여 반복 매출 비중을 XX%로 키워 매출 XX억 성장을 계획합니다."
				},
				{
					key: "growth",
					label: "성장형",
					tone: "확장·비전",
					story: "검증된 제품-시장 적합성을 기반으로 스케일업합니다. 사용자 XX만 명, LTV XX% 상승을 목표로 인접 시장·해외로 확장하고, R&D·인력 투자로 3년 내 매출 XX억 규모 성장을 목표합니다."
				}
			]
		},
		{
			category: "서비스",
			chain: [
				"예약 증가",
				"운영 효율화",
				"인건비 절감",
				"수익성 개선",
				"매출 증가"
			],
			versions: [
				{
					key: "conservative",
					label: "보수형",
					tone: "안정·상환 중심",
					story: "현재 단골 예약이 안정적으로 유지되고 있습니다. 이번 자금으로 예약·운영 시스템을 개선해 노쇼와 공백 시간을 줄이면, 같은 인력으로 매출 XX% 개선이 가능합니다. 개선된 수익에서 무리 없이 상환하겠습니다."
				},
				{
					key: "balanced",
					label: "일반형",
					tone: "균형",
					story: "예약 증가 → 운영 효율화 → 인건비 절감 → 수익성 개선의 고리를 만듭니다. 시설·시스템 투자로 예약 처리량을 XX% 늘리고 운영을 효율화해 수익성을 개선, 월 매출 XX만원 증가를 계획합니다."
				},
				{
					key: "growth",
					label: "성장형",
					tone: "확장·비전",
					story: "검증된 서비스 품질을 기반으로 확장합니다. 예약·객단가·재방문을 동시에 끌어올리고 지점·프랜차이즈로 확장해, 3년 내 고용 XX명 확대와 매출 XX억 규모 성장을 목표합니다."
				}
			]
		},
		{
			category: "건설/기타",
			chain: [
				"수주 확보",
				"시공 능력 향상",
				"공기 단축",
				"매출 증가"
			],
			versions: [
				{
					key: "conservative",
					label: "보수형",
					tone: "안정·상환 중심",
					story: "이미 확보된 수주·계약 물량이 있습니다. 이번 자금으로 장비·운영자금을 보강해 공기를 안정적으로 맞추면, 확정된 계약만으로 매출 XX만원이 실현됩니다. 기성 수금에 맞춰 무리 없이 상환하겠습니다."
				},
				{
					key: "balanced",
					label: "일반형",
					tone: "균형",
					story: "수주 확보 → 시공 능력 향상 → 공기 단축 → 매출 증가의 고리를 만듭니다. 장비·인력 보강으로 동시 진행 현장을 XX곳으로 늘리고 공기를 단축해 수주 회전율을 높여 연매출 XX억 성장을 계획합니다."
				},
				{
					key: "growth",
					label: "성장형",
					tone: "확장·비전",
					story: "검증된 시공 실적을 기반으로 확장합니다. 장비·인력 투자로 대형 현장 수주 능력을 확보하고 공종을 넓혀, 3년 내 고용 XX명 확대와 매출 XX억 규모 성장을 목표합니다."
				}
			]
		}
	]
}.industries;
function Zg(e) {
	let t = Xg.find((t) => t.category === e) ?? Xg.find((e) => e.category === "건설/기타"), n = t.versions.map((e) => ({
		key: e.key,
		label: e.label,
		tone: e.tone,
		story: e.story
	}));
	return {
		category: t.category,
		chain: t.chain,
		versions: n
	};
}
function Qg(e) {
	let t = e.input;
	return t.facilityUse && t.facilityUse !== "해당없음" ? t.facilityUse : t.workingCapitalUse && t.workingCapitalUse !== "해당없음" ? t.workingCapitalUse : t.purpose;
}
function $g(e, t) {
	return `${t.storyHooks[0] ?? "성장 대비 운영 기반이 부족한 상황"}입니다. ${e.facilityIntent ? "현재 생산(처리) 능력이 부족하여 납기가 길어지고, 들어오는 주문에 충분히 대응하지 못하고 있습니다." : e.input.workingCapitalUse === "광고비" ? "수요는 확인되었으나 마케팅 투자 여력이 부족해 신규 고객 유입이 정체되어 있습니다." : e.input.workingCapitalUse === "재고매입" ? "정산 주기와 재고 선매입 부담으로 현금흐름이 꼬여, 팔 수 있는 물량을 확보하지 못하고 있습니다." : "운영 자금의 여유가 부족해 매출 확대 기회를 충분히 살리지 못하고 있습니다."}`;
}
function e_(e, t) {
	let n = t.keywords.slice(0, 3).join("·");
	return e.facilityIntent ? `이번 투자로 생산량 XX% 증가, 불량률 XX%p 감소, 납기 XX일 단축을 예상합니다. ${n} 지표가 함께 개선되어 거래처 대응 능력이 실질적으로 확대됩니다.` : e.input.workingCapitalUse === "광고비" ? `검증된 채널에 광고를 집행해 ROAS XX배 기준 신규 고객 XX명, 월 매출 XX만원 증가를 예상합니다. ${n} 지표를 매월 관리하겠습니다.` : e.input.workingCapitalUse === "재고매입" ? "재고 선매입으로 단가 XX% 절감, 품절 기회손실 월 XX만원 회수를 예상합니다. 재고회전 XX일 기준으로 자금이 매출로 회전됩니다." : `자금 투입 후 ${n} 개선을 통해 월 매출 XX만원 수준의 증가를 보수적으로 예상합니다.`;
}
function t_(e, t, n) {
	let r = e.input, i = e.companyName, a = r.industry || e.industryCategory, o = Qg(e), s = r.ceoCareer && r.ceoCareer !== "미확인" ? `대표는 동종업계 경력 ${r.ceoCareer}의 경험을 보유하고 있으며, ` : "", c = e.strengthKeywords.length > 0 ? ` ${e.strengthKeywords.slice(0, 4).join("·")} 등의 강점을 기반으로 운영하고 있습니다.` : "", l = [
		{
			no: 1,
			title: "사업 개요",
			text: `${P(i, "은/는")} ${a} 분야에서 ${r.years} 동안 사업을 운영해 온 ${r.businessType}입니다. ${s}${n.reviewerNote.split(".")[0]}에 강점을 두고 있습니다.${c}`
		},
		{
			no: 2,
			title: "현재 문제점",
			text: $g(e, n)
		},
		{
			no: 3,
			title: "투자(자금) 필요성",
			text: `이번 ${o} 자금은 위 문제를 해결하기 위한 것입니다. ${e.facilityIntent ? "설비를 도입하면 병목 공정이 해소되어 지금 거절하고 있는 주문을 소화할 수 있습니다." : "자금이 투입되면 현재 정체된 부분이 풀려 매출 확대의 선순환이 시작됩니다."} 지금이 적기인 이유는 수요가 확인된 상태이고, 시기를 놓치면 기회 손실이 누적되기 때문입니다.`
		},
		{
			no: 4,
			title: "자금 사용계획",
			text: `필요 자금 ${r.fundingSize && r.fundingSize !== "미확인" ? r.fundingSize : "XX"} 규모를 ${o} 중심으로 사용합니다. 항목별 내역(견적 기준)과 집행 시기를 명확히 하고, ${r.selfFunding === "있음" || r.selfFunding === "일부 있음" ? "자기자금을 함께 투입해 무리 없는 구조로 설계했습니다." : "집행 후 증빙이 가능한 항목으로만 구성했습니다."}`
		},
		{
			no: 5,
			title: "기대효과",
			text: e_(e, n)
		},
		{
			no: 6,
			title: "매출 증가 근거",
			text: `${e.growth ? "최근 매출이 성장 추세에 있으며, 이는 수요가 실재함을 보여줍니다." : "현재 매출 흐름과 확인된 수요(주문·문의)를 근거로 잡았습니다."} ${e.hasMajorClients ? "주요 거래처의 발주·계약이 확보되어 있어 증가분의 상당 부분이 이미 예약된 수요입니다." : "보수적으로 추정한 증가분만 반영했고, 근거 자료(정산·주문 데이터)를 첨부합니다."}`
		},
		{
			no: 7,
			title: "고용 효과",
			text: r.hiringPlan === "있음" ? `자금 집행 후 XX명(${r.youthEmployment === "있음" || r.youthEmployment === "예정" ? "청년 포함 " : ""}4대보험 기준) 채용을 계획하고 있습니다. 현재 ${r.employees} 고용을 유지 중이며, 고용 확대가 처리 능력과 매출 증가로 이어지는 구조입니다.` : `현재 ${r.employees}의 고용을 안정적으로 유지하고 있으며, 매출 확대에 따라 단계적 채용을 검토하겠습니다.`
		},
		{
			no: 8,
			title: "향후 계획",
			text: `${t.planPriorities[t.planPriorities.length - 1]}를 중심으로 성장하겠습니다. ${r.growthPlan === "명확함" ? "1년 내 목표와 실행 단계가 정리되어 있으며," : "단계별 목표를 수립하고 있으며,"} 상환은 개선된 현금흐름에서 무리 없이 이행하고, 성실 상환으로 신뢰를 쌓아 다음 단계 성장 자금으로 이어가겠습니다.`
		}
	];
	return {
		agency: t.agencyName,
		emphasis: t.emphasis,
		sections: l
	};
}
//#endregion
//#region src/tools/policyFunding/engine/questionEngine.ts
var n_ = Km;
function r_(e) {
	let t = [
		e.input.purpose,
		e.input.workingCapitalUse,
		e.input.facilityUse
	].filter((e) => !!e && e !== "해당없음");
	return n_.purposeQuestionChains.filter((e) => e.match.some((e) => t.includes(e))).sort((e, t) => (e.key === "workingGeneral") - +(t.key === "workingGeneral"));
}
var i_ = {
	"음식/외식": "음식점·외식",
	제조: "제조업",
	도소매: "온라인 쇼핑몰·유통",
	서비스: "서비스업"
};
function a_(e) {
	let t = [];
	for (let n of r_(e)) {
		for (let e of n.chain) t.includes(e) || t.push(e);
		if (t.length >= 10) break;
	}
	let n = i_[e.industryCategory], r = n_.industryQuestions.find((e) => e.industry === n);
	if (r) for (let e of r.questions) {
		if (t.length >= 12) break;
		t.includes(e) || t.push(e);
	}
	for (let e of n_.coreQuestions) {
		if (t.length >= 12) break;
		t.includes(e) || t.push(e);
	}
	return t.slice(0, 12);
}
var o_ = {
	meta: {
		title: "심사관 예상 질문 + 모범답안 템플릿",
		source: "인콜 스크립트 면담 포인트 + 김팀장 전자책 실사 대응 + 승인 케이스 돌파 패턴",
		description: "reviewEngine 이 기관·목적·상태별로 심사관 질문과 모범답안을 조립한다. {company}/{industry}/{purpose}/{career}/{topAgency} 플레이스홀더와 XX(숫자 채움) 관례를 쓴다.",
		placeholderNote: "XX 는 대표와 함께 채워야 하는 숫자. 답변은 '인정→근거→숫자→계획' 순서."
	},
	common: [
		{
			q: "왜 이 돈이 지금 필요한가요?",
			answer: "현재 {industry} 사업에서 {purpose}이(가) 병목이 되고 있습니다. 지금 해결하지 않으면 기회 손실이 계속 커지고, 자금 투입 시 매출 XX% 개선을 예상합니다. 접수 시기(예산)도 고려해 지금 신청하게 되었습니다."
		},
		{
			q: "매출 증가 근거는 무엇입니까?",
			answer: "과거 실적과 현재 수요(주문·문의·거래처 요청)를 근거로 잡았습니다. 구체적으로 XX(주문 내역/발주서/정산 데이터)를 첨부했고, 보수적으로 잡아도 월 매출 XX만원 증가를 예상합니다."
		},
		{
			q: "경쟁사 대비 무엇이 다릅니까?",
			answer: "{industry} 시장에서 저희는 XX(품질/납기/가격/기술) 측면에서 차별화됩니다. 실제로 거래처가 저희를 선택한 이유가 그것이며, 재구매·재방문율 XX%가 이를 증명합니다."
		},
		{
			q: "왜 지금 신청합니까?",
			answer: "수요가 확인된 지금이 투자 적기입니다. 시기를 놓치면 거래처 대응 실패로 기회가 경쟁사에 넘어가고, 예산 소진 시 다음 배정까지 몇 달을 잃게 됩니다."
		},
		{
			q: "부채가 많은데 상환 가능합니까?",
			when: "debtHeavy",
			answer: "부채 총액보다 상환 흐름을 봐주시면 좋겠습니다. 현재 월 상환액 XX만원을 연체 없이 이행 중이며, 이번 자금은 비용 절감(대환·생산성)으로 이어져 상환 여력이 오히려 개선됩니다. 고금리 채무는 정리 순서를 잡아 두었습니다."
		},
		{
			q: "고객사(거래처)는 확보되어 있습니까?",
			answer: "주요 거래처 XX곳과 거래 중이며 계약서·발주서로 증빙 가능합니다. 이번 자금으로 대응 능력이 커지면 대기 중인 수요까지 소화할 수 있습니다."
		},
		{
			q: "신용(연체) 이력이 있는데 문제없습니까?",
			when: "lowCredit",
			answer: "과거 어려웠던 시기의 이력이 있으나 현재는 정리(또는 회복) 완료 상태입니다. 이후 XX개월간 연체 없이 성실 상환 중이며, 이번에도 소액부터 확실히 갚아 신뢰를 쌓겠습니다."
		},
		{
			q: "매출이 하락했는데 사업이 지속 가능합니까?",
			when: "declining",
			answer: "하락 원인은 XX(일시적 요인)였고, 사업은 계속 운영 중입니다. 현재 XX(개선 조치)로 회복 흐름에 있으며 올해 월 매출 추이가 이를 보여줍니다."
		}
	],
	byAgency: [
		{
			agencyKey: "kibo",
			items: [
				{
					q: "이 기술이 실제 매출로 연결된 근거가 있습니까?",
					answer: "특허(출원)·기술이 적용된 제품이 현재 거래처 XX곳에 납품되고 있습니다. 기술 적용 전후 XX(불량률/생산성/단가) 변화가 증빙 자료에 있습니다."
				},
				{
					q: "특허는 등록입니까, 출원입니까? 권리자는 누구입니까?",
					answer: "특허 XX건은 등록(또는 출원) 상태이며 권리자는 당사(대표) 명의입니다. 특허증 사본을 지참했습니다."
				},
				{
					q: "생산능력은 어떻게 확보합니까?",
					answer: "현재 설비로 월 XX 생산 가능하며, 이번 투자 후 XX로 확대됩니다. 공정·설비 목록과 가동률 자료를 첨부했습니다."
				}
			]
		},
		{
			agencyKey: "kodit",
			items: [{
				q: "재무제표 숫자가 실제와 일치합니까?",
				answer: "세무사 확인을 거친 표준재무제표 기준이며, 최근 조정 사항(가지급금·오류)은 정리를 완료했습니다. 부가세 신고 매출과의 정합성도 맞춰 두었습니다."
			}, {
				q: "상환 재원은 구체적으로 무엇입니까?",
				answer: "월 평균 매출 XX만원, 고정비 XX만원으로 월 상환 여력은 XX만원입니다. 이번 자금의 효과(비용 절감/매출 증가)를 빼고 보수적으로 계산해도 상환이 가능합니다."
			}]
		},
		{
			agencyKey: "kosme",
			items: [{
				q: "고용 창출 계획이 실제로 있습니까?",
				answer: "투자 후 XX명(청년 XX명) 채용 계획이 있으며, 직무·시기·급여 수준까지 계획서에 담았습니다. 기존 4대보험 가입 명부로 고용 이력도 증빙합니다."
			}, {
				q: "이 설비 투자가 생산성에 어떤 변화를 만듭니까?",
				answer: "현재 병목 공정은 XX이며, 신규 설비 도입 시 생산량 XX% 증가·불량률 XX%p 감소·납기 XX일 단축이 예상됩니다. 견적서와 공정도를 첨부했습니다."
			}]
		},
		{
			agencyKey: "semas",
			items: [{
				q: "이 자금을 정확히 어디에 쓰실 겁니까?",
				answer: "항목별로 XX(원재료 XX만원·인건비 XX만원·광고 XX만원 등) 사용 계획을 세웠습니다. 사용 후 증빙이 가능한 항목으로만 구성했습니다."
			}, {
				q: "기계(설비) 없이도 지금 운영은 되고 있는데, 왜 필요합니까?",
				answer: "운영은 되지만 주문을 거절하고 있는 상태입니다. 현재 생산(처리) 능력이 부족해 거래처 대응에 한계가 있으며, 신규 설비 도입 후 생산량 XX% 증가·불량률 XX% 감소·납기 XX일 단축을 예상합니다. 놓치고 있는 기회 손실이 곧 비용입니다."
			}]
		},
		{
			agencyKey: "regional",
			items: [{
				q: "대표님은 이 일을 얼마나 해오셨습니까?",
				answer: "동종업계 경력 {career}입니다. 경력 동안 쌓은 거래처·기술·단골이 현재 사업의 기반이며, 그 연장선에서 이번 계획을 세웠습니다."
			}, {
				q: "사업장이 실제로 운영되고 있습니까?",
				answer: "네, 실사에서 바로 확인 가능하도록 사업장을 정리해 두었고 POS·예약·주문 내역 등 운영 증빙을 준비했습니다."
			}]
		}
	],
	byPurpose: [
		{
			purposeKey: "facility",
			match: [
				"시설자금",
				"기계구입",
				"설비교체",
				"공장매입"
			],
			items: [{
				q: "왜 시설투자가 필요한가요?",
				answer: "현재 생산량이 부족하여 거래처 대응에 한계가 있으며, 신규 설비 도입 후 생산량 XX%, 불량률 XX%, 납기 XX일 개선 예정입니다."
			}, {
				q: "자기자금은 얼마나 준비되어 있습니까?",
				answer: "총 투자액 XX 중 자기자금 XX(XX%)를 준비했습니다. 나머지를 정책자금으로 조달해 무리 없는 구조로 설계했습니다."
			}]
		},
		{
			purposeKey: "advertising",
			match: ["광고비"],
			items: [{
				q: "광고비는 소진성 비용인데 왜 자금을 씁니까?",
				answer: "저희 광고는 검증된 채널(XX)에서 ROAS XX배가 확인된 투자입니다. 과거 성과 데이터를 근거로 월 XX 예산 → 신규 고객 XX명 → 매출 XX만원 증가의 인과를 계획서에 담았습니다."
			}]
		},
		{
			purposeKey: "inventory",
			match: ["재고매입"],
			items: [{
				q: "재고를 쌓아두면 오히려 리스크 아닙니까?",
				answer: "저희 재고 회전 주기는 XX일로 짧습니다. 선매입 시 단가 XX% 절감되고, 품절로 놓치던 월 XX만원의 매출을 회수합니다. 회전 데이터로 증빙합니다."
			}]
		},
		{
			purposeKey: "refinance",
			match: ["고금리 대환"],
			items: [{
				q: "대환이면 결국 돌려막기 아닙니까?",
				answer: "아닙니다. 금리 XX%→XX%로 월 이자 XX만원이 절감되는 구조 개선입니다. 절감분은 운영에 재투자되어 상환 여력이 커집니다."
			}]
		}
	]
}, s_ = {
	meta: {
		title: "기관별 심사 체크포인트 (심사관 시뮬레이터용)",
		source: "김팀장 전자책 실사/면담 포인트 + 인콜 스크립트 + 승인 케이스 패턴",
		description: "reviewEngine 이 기관별로 심사관이 집중적으로 파고드는 영역을 읽는다. funding-checkpoints.json(공통 17개)과 달리 기관별 심사 관점을 담는다."
	},
	byAgency: [
		{
			agencyKey: "kibo",
			agencyName: "기술보증기금",
			probeAreas: [
				"기술 차별성",
				"특허와 매출의 연결",
				"상용화 단계",
				"생산능력",
				"거래처 확보",
				"R&D 계획"
			],
			reviewerMindset: "기술이 진짜 돈이 되는지를 본다. 기술 자랑이 아니라 '기술→제품→거래처→매출'의 사슬을 확인한다."
		},
		{
			agencyKey: "kodit",
			agencyName: "신용보증기금",
			probeAreas: [
				"매출 추이",
				"현금흐름",
				"재무제표 정합성",
				"부채비율",
				"상환 재원",
				"성장성 근거"
			],
			reviewerMindset: "숫자가 맞는지를 본다. 재무제표 오류·부채 과다가 가장 흔한 부결 사유."
		},
		{
			agencyKey: "kosme",
			agencyName: "중소벤처기업진흥공단",
			probeAreas: [
				"투자 계획 구체성",
				"생산성 개선 수치",
				"고용 창출",
				"시장 확대",
				"사업계획서 완성도",
				"발표(PT) 역량"
			],
			reviewerMindset: "정책 목적(성장·일자리)에 맞는지를 본다. 사업계획서와 발표 완성도가 결과를 좌우한다."
		},
		{
			agencyKey: "semas",
			agencyName: "소상공인시장진흥공단",
			probeAreas: [
				"자금 사용처",
				"실제 영업 여부",
				"긴급성",
				"상환 가능성",
				"매출 증빙"
			],
			reviewerMindset: "소상공인의 실체와 절실함을 본다. 사용처가 구체적이고 갚을 수 있으면 된다."
		},
		{
			agencyKey: "regional",
			agencyName: "지역신용보증재단",
			probeAreas: [
				"대표자 성실성",
				"사업 실체",
				"매출 흐름",
				"신용 이력",
				"기존 보증 이력"
			],
			reviewerMindset: "사람을 본다. 대표가 성실하게 갚을 사람인지, 사업장이 실제 돌아가는지 확인한다."
		}
	]
}, c_ = o_, l_ = s_, u_ = {
	기술보증기금: "kibo",
	신용보증기금: "kodit",
	중소벤처기업진흥공단: "kosme",
	소상공인시장진흥공단: "semas",
	지역신용보증재단: "regional",
	미소금융: "misaeng"
};
function d_(e, t) {
	if (!e) return !0;
	switch (e) {
		case "debtHeavy": return t.debtHeavy || t.heavySecondFinance;
		case "lowCredit": return t.lowCredit;
		case "declining": return t.input.revenueTrend3y === "감소" || t.input.thisYearTrend === "감소";
		default: return !1;
	}
}
function f_(e, t) {
	let n = {
		company: t.companyName,
		industry: t.input.industry || t.industryCategory,
		purpose: t.input.purpose,
		career: t.input.ceoCareer && t.input.ceoCareer !== "미확인" ? t.input.ceoCareer : "XX년"
	}, r = {
		"이(가)": "이/가",
		"을(를)": "을/를",
		"은(는)": "은/는",
		"과(와)": "과/와"
	};
	return e.replace(/\{(company|industry|purpose|career)\}(이\(가\)|을\(를\)|은\(는\)|과\(와\))/g, (e, t, i) => P(n[t] ?? "", r[i])).replace(/\{(company|industry|purpose|career)\}/g, (e, t) => n[t] ?? "");
}
function p_(e, t) {
	let n = u_[t] ?? "semas", r = [], i = (t) => {
		r.some((e) => e.question === t.q) || r.push({
			question: f_(t.q, e),
			answer: f_(t.answer, e)
		});
	}, a = [
		e.input.purpose,
		e.input.workingCapitalUse,
		e.input.facilityUse
	].filter((e) => !!e && e !== "해당없음");
	for (let e of c_.byPurpose) e.match.some((e) => a.includes(e)) && e.items.forEach(i);
	c_.byAgency.find((e) => e.agencyKey === n)?.items.forEach(i);
	for (let t of c_.common) d_(t.when, e) && i(t);
	return {
		agency: t,
		mindset: l_.byAgency.find((e) => e.agencyKey === n)?.reviewerMindset ?? "자금 사용처의 구체성과 상환 가능성을 중심으로 확인합니다.",
		items: r.slice(0, 8)
	};
}
var m_ = {
	meta: {
		title: "자료(서류) 라이브러리 — 부족 자료 자동 탐지용",
		source: "종합+인콜+가점_250117.pdf 준비 서류 + 전자책 서류 체크리스트",
		description: "documentEngine 이 고객 상태(condition)를 평가해 필요한 자료와 확보/요청 상태를 판별한다. condition 은 엔진의 프로필 신호 키."
	},
	documents: [
		{
			key: "bizReg",
			label: "사업자등록증",
			condition: "always",
			haveHint: null
		},
		{
			key: "financial",
			label: "표준재무제표 (3개년)",
			condition: "always",
			haveHint: null
		},
		{
			key: "vat",
			label: "부가세과세표준증명원",
			condition: "always",
			haveHint: null
		},
		{
			key: "taxClear",
			label: "국세/지방세 납세증명서",
			condition: "always",
			haveHint: "taxClear"
		},
		{
			key: "insuranceList",
			label: "4대보험 가입자 명부",
			condition: "hasEmployees",
			haveHint: null
		},
		{
			key: "bizPlan",
			label: "사업계획서",
			condition: "always",
			haveHint: "bizPlanReady"
		},
		{
			key: "quote",
			label: "설비 견적서",
			condition: "facility",
			haveHint: "quoteReady"
		},
		{
			key: "machinePhoto",
			label: "기계/설비 사진",
			condition: "facility",
			haveHint: "assetEvidence"
		},
		{
			key: "factoryPhoto",
			label: "공장/사업장 사진",
			condition: "manufacturingOrFacility",
			haveHint: "assetEvidence"
		},
		{
			key: "clientContract",
			label: "거래처 계약서/발주서",
			condition: "majorClients",
			haveHint: "majorClients"
		},
		{
			key: "patentCert",
			label: "특허증/출원서",
			condition: "patent",
			haveHint: "patent"
		},
		{
			key: "labCert",
			label: "기업부설연구소 인정서",
			condition: "lab",
			haveHint: "lab"
		},
		{
			key: "bizCert",
			label: "기업인증서 (벤처/이노비즈/메인비즈 등)",
			condition: "certs",
			haveHint: "certs"
		},
		{
			key: "corpRegistry",
			label: "법인등기부등본",
			condition: "corp",
			haveHint: null
		},
		{
			key: "shareholders",
			label: "주주명부 (법인)",
			condition: "corp",
			haveHint: null
		},
		{
			key: "lease",
			label: "사업장 임대차계약서",
			condition: "leased",
			haveHint: "leaseReady"
		},
		{
			key: "ownDeed",
			label: "사업장 등기부등본 (자가)",
			condition: "owned",
			haveHint: null
		},
		{
			key: "adData",
			label: "광고 성과 데이터 (ROAS·전환)",
			condition: "advertising",
			haveHint: null
		},
		{
			key: "inventoryData",
			label: "재고 회전·정산 데이터",
			condition: "inventory",
			haveHint: null
		},
		{
			key: "exportProof",
			label: "수출실적증명원",
			condition: "export",
			haveHint: "export"
		},
		{
			key: "loanStatus",
			label: "기대출 내역 (기관/시기/금액)",
			condition: "hasDebt",
			haveHint: null
		},
		{
			key: "idCard",
			label: "대표자 신분증",
			condition: "always",
			haveHint: null
		},
		{
			key: "salesEvidence",
			label: "매출 증빙 (POS/정산/세금계산서)",
			condition: "always",
			haveHint: "salesEvidenceReady"
		}
	]
}, h_ = m_.documents;
function g_(e, t) {
	switch (e) {
		case "always": return !0;
		case "hasEmployees": return t.input.employees !== "0명";
		case "facility": return t.facilityIntent;
		case "manufacturingOrFacility": return t.hasManufacturing || t.facilityIntent;
		case "majorClients": return t.input.majorClients !== "없음";
		case "patent": return t.hasPatent;
		case "lab": return t.hasLab;
		case "certs": return t.hasCerts || t.hasVenture;
		case "corp": return t.isCorp;
		case "leased": return t.input.premises === "임차" || t.input.premises === "미확인";
		case "owned": return t.input.premises === "자가";
		case "advertising": return t.input.workingCapitalUse === "광고비";
		case "inventory": return t.input.workingCapitalUse === "재고매입";
		case "export": return t.hasExport;
		case "hasDebt": return t.input.existingDebtLevel !== "없음" && t.input.existingDebtLevel !== void 0;
		default: return !1;
	}
}
function __(e, t) {
	if (!e) return !1;
	switch (e) {
		case "assetEvidence": return t.input.assetEvidence === "있음";
		case "majorClients": return t.input.majorClients === "있음";
		case "patent": return t.hasPatent;
		case "lab": return t.hasLab;
		case "certs": return t.hasCerts;
		case "export": return t.hasExport;
		case "bizPlanReady": return t.input.bizPlanReadiness === "자료 충분";
		case "taxClear": return t.input.taxArrears === "없음" && t.input.insuranceArrears === "없음";
		case "quoteReady": return t.input.quoteReady === "있음";
		case "leaseReady": return t.input.leaseReady === "있음";
		case "salesEvidenceReady": return t.input.salesEvidenceReady === "있음";
		default: return !1;
	}
}
function v_(e) {
	let t = [], n = new Set(e.input.haveDocs ?? []);
	for (let r of h_) {
		if (!g_(r.condition, e)) continue;
		let i = n.has(r.key) || __(r.haveHint, e);
		t.push({
			label: r.label,
			status: i ? "확보" : "요청 필요",
			note: !i && r.condition !== "always" ? "이 고객 조건에서 심사에 필요한 자료입니다." : void 0
		});
	}
	return t.sort((e, t) => e.status === t.status ? 0 : e.status === "요청 필요" ? -1 : 1);
}
//#endregion
//#region src/tools/policyFunding/engine/growthEngine.ts
var y_ = {
	meta: {
		title: "업종별 성장 포인트 (심사관이 좋아하는 키워드)",
		source: "김팀장 전자책 업종별 승인 패턴 + 사업계획 작성 포인트",
		description: "growthEngine·storyEngine·planEngine 이 업종별 강조 키워드를 읽어 사업계획 문장과 점수 판단에 쓴다."
	},
	industries: [
		{
			category: "제조",
			keywords: [
				"생산성",
				"불량률",
				"납기",
				"자동화",
				"원가절감",
				"가동률"
			],
			reviewerNote: "설비·기술·납기 구조를 숫자로 설명. '기계 사면 생산량 몇 배'의 인과가 핵심.",
			storyHooks: [
				"생산능력 부족으로 주문을 거절 중",
				"노후 설비로 불량률 상승·납기 지연",
				"자동화로 원가·인건비 절감"
			]
		},
		{
			category: "음식/외식",
			keywords: [
				"회전율",
				"배달",
				"고정비",
				"객단가",
				"재방문"
			],
			reviewerNote: "'장사가 어렵다'가 아니라 배달 수수료·고정비·설비 병목·회전율을 숫자로.",
			storyHooks: [
				"피크타임 설비 병목으로 회전율 한계",
				"배달 수수료·광고비 구조 개선",
				"객단가·재방문율 상승 전략"
			]
		},
		{
			category: "도소매",
			keywords: [
				"재고회전",
				"광고",
				"마진",
				"재구매",
				"정산주기"
			],
			reviewerNote: "정산 지연·재고 선매입·광고비 선투입으로 꼬인 현금흐름을 구조로 설명.",
			storyHooks: [
				"재고 선매입으로 단가·마진 개선",
				"광고 효율(ROAS) 기반 성장",
				"품절 기회손실 회수"
			]
		},
		{
			category: "IT/지식서비스",
			keywords: [
				"구독",
				"사용자",
				"확장성",
				"반복매출",
				"MAU"
			],
			reviewerNote: "매출보다 기술력·확장성. 사용자 증가와 반복매출 구조를 강조.",
			storyHooks: [
				"사용자 증가 대비 인프라 확충",
				"구독(반복매출) 전환",
				"기술 상용화 단계"
			]
		},
		{
			category: "서비스",
			keywords: [
				"인력",
				"자동화",
				"예약",
				"고객증가",
				"객단가"
			],
			reviewerNote: "장비·인력 구조 개선으로 처리량(회전율)과 객단가를 올리는 논리.",
			storyHooks: [
				"장비 교체로 시술(처리) 시간 단축",
				"예약 시스템으로 노쇼 감소",
				"프리미엄 서비스 추가"
			]
		},
		{
			category: "건설/기타",
			keywords: [
				"수주",
				"계약",
				"공정관리",
				"장비",
				"안전"
			],
			reviewerNote: "수주 기반 업종은 계약서·세금계산서로 매출 지속성을 증명.",
			storyHooks: [
				"수주 확대 대비 장비·인력 확충",
				"공정 단축으로 수주 경쟁력",
				"계약 기반 매출 안정성"
			]
		}
	]
}.industries;
function b_(e) {
	return y_.find((t) => t.category === e) ?? y_.find((e) => e.category === "건설/기타");
}
//#endregion
//#region src/tools/policyFunding/engine/trackEngine.ts
var x_ = {
	meta: {
		title: "세부 자금 트랙 (특화·우대 자금)",
		source: "김팀장 전자책 승인 케이스(자동화 기기 도입 등) + 소진공/중진공 특화자금 실무 패턴",
		description: "일반 기관 추천 위에, 고객 조건에 맞는 세부 트랙(우대 자금) 가능성을 판정한다. trackEngine 이 conditions 를 프로필 신호로 평가한다."
	},
	tracks: [
		{
			key: "innovation-growth",
			name: "성장촉진자금",
			agencies: ["소상공인시장진흥공단"],
			recommendConditions: [
				"지난해보다 매출 또는 직원이 늘어난 소상공인",
				"백년소상공인 · 스마트공장 참여 · 소상공인 지원사업 연계",
				"협동조합 · 사회적기업"
			],
			signals: {
				any: [
					"growth",
					"automation",
					"facilityIntent"
				],
				boost: ["manufacturing", "smallBiz"]
			},
			requires: {
				smallBiz: !0,
				semas: "growth"
			},
			checkQuestions: ["지난해 매출이 그 전해보다 늘었나요? (부가세 과세표준증명으로 확인)", "직원(고용보험 가입자)이 지난해보다 늘었나요?"],
			requiredDocuments: ["부가세 과세표준증명", "4대보험 가입자 명부"],
			favorableIndustries: ["전 업종(소상공인)"],
			cautions: ["개업일 · 비교 기간은 신청 안내자료에서 확인", "받을 수 있는지는 공단 평가로 정해요"],
			consultingScript: "지난해보다 매출이나 직원이 늘었으면 소상공인 성장촉진자금을 먼저 확인하겠습니다. 공단에 바로 신청하는 자금이고, 늘어난 것을 보여 줄 서류부터 챙기면 됩니다."
		},
		{
			key: "smart-factory",
			name: "스마트공장/자동화",
			agencies: ["중소벤처기업진흥공단", "정부지원사업"],
			recommendConditions: [
				"제조업",
				"설비 자동화·공정 개선 계획",
				"생산 데이터 관리 의지"
			],
			signals: {
				all: ["manufacturing"],
				any: ["facilityIntent", "automation"]
			},
			checkQuestions: ["자동화하려는 공정이 무엇인가요?", "현재 생산 병목·불량률을 숫자로 알고 있나요?"],
			requiredDocuments: ["설비 견적서", "공정도·생산 현황 자료"],
			favorableIndustries: ["제조"],
			cautions: ["스마트공장 지원사업은 공고 기간이 정해져 있음", "자부담 비율 확인"],
			consultingScript: "제조 설비 투자라면 스마트공장 지원사업과 중진공 시설자금을 병행 검토하면 무상+융자 조합이 가능합니다."
		},
		{
			key: "digital-transform",
			name: "디지털전환",
			agencies: ["소상공인시장진흥공단", "정부지원사업"],
			recommendConditions: ["오프라인 중심 사업의 온라인 확장", "스마트 기기·시스템 도입"],
			signals: { any: [
				"onlineSales",
				"automation",
				"itService"
			] },
			checkQuestions: ["온라인 판매나 예약·주문 시스템 도입 계획이 있나요?"],
			requiredDocuments: ["도입 시스템 견적/계획", "현재 매출 구조 자료"],
			favorableIndustries: [
				"도소매",
				"서비스",
				"음식/외식"
			],
			cautions: ["단순 장비 구입이 아닌 '전환 스토리'가 필요"],
			consultingScript: "온라인 판매 · 예약 · 주문 시스템을 들이실 계획이면 스마트상점 같은 지원사업을 먼저 보고, 나머지는 자금으로 설계하겠습니다."
		},
		{
			key: "online-platform",
			name: "온라인 판매/플랫폼",
			agencies: ["소상공인시장진흥공단", "중소벤처기업진흥공단"],
			recommendConditions: ["온라인 쇼핑몰·플랫폼 매출 보유", "온라인 매출 성장세"],
			signals: {
				any: ["onlineSales"],
				boost: ["growth"]
			},
			checkQuestions: ["온라인 매출 비중과 정산 데이터를 확보할 수 있나요?", "판매 채널(스마트스토어·쿠팡 등)은 어디인가요?"],
			requiredDocuments: ["플랫폼 정산 내역", "온라인 매출 증빙"],
			favorableIndustries: ["도소매"],
			cautions: ["정산 주기로 인한 현금 공백을 논리로 설명"],
			consultingScript: "온라인 매출 데이터 자체가 무기입니다. 정산 내역을 정리하면 온라인 판매 이력을 확장성으로 어필할 수 있습니다."
		},
		{
			key: "export",
			name: "수출/해외진출",
			agencies: ["수출 지원사업", "중소벤처기업진흥공단"],
			recommendConditions: ["수출 실적 또는 구체적 수출 계획"],
			signals: { all: ["export"] },
			checkQuestions: ["수출실적증명원을 발급받을 수 있나요?", "해외 바이어·계약이 있나요?"],
			requiredDocuments: ["수출실적증명원", "해외 거래 계약/인보이스"],
			favorableIndustries: ["제조", "도소매"],
			cautions: ["실적 없으면 '계획'만으로는 약함 — 바이어 근거 필요"],
			consultingScript: "수출 실적이 있으면 수출 지원사업(수출성장패키지 등)과 수출기업융자까지 이어서 다음 단계 자금을 설계할 수 있습니다."
		},
		{
			key: "esg",
			name: "탄소중립/ESG",
			agencies: ["중소벤처기업진흥공단", "정부지원사업"],
			recommendConditions: ["에너지 절감·친환경 설비 교체", "제조업 노후설비 교체"],
			signals: { all: ["manufacturing", "facilityIntent"] },
			checkQuestions: ["교체 설비가 에너지 절감형인가요?", "전기료·연료비 절감 효과를 계산할 수 있나요?"],
			requiredDocuments: ["설비 사양서(에너지 효율)", "전기료 고지서"],
			favorableIndustries: ["제조"],
			cautions: ["친환경 요건 해당 여부를 견적 단계에서 확인"],
			consultingScript: "노후설비를 고효율 설비로 바꾸는 거라면 탄소중립 관련 우대 트랙 해당 여부를 함께 확인하겠습니다."
		},
		{
			key: "rnd",
			name: "R&D/기술개발",
			agencies: ["정부 R&D 무상 지원금", "기술보증기금"],
			recommendConditions: ["기술개발 아이템 보유", "특허·연구소·기술인력"],
			signals: { any: ["tech"] },
			checkQuestions: ["개발하려는 기술·과제 아이템이 있나요?", "연구 인력이 있나요?"],
			requiredDocuments: ["기술개발 계획", "특허·연구소 증빙"],
			favorableIndustries: ["제조", "IT/지식서비스"],
			cautions: ["무상 R&D는 경쟁·정산이 까다로움 — 수행 역량 필요"],
			consultingScript: "기술 개발 요소가 있으면 갚는 돈(융자) 전에 안 갚는 돈(R&D 무상)을 먼저 확인하는 게 순서입니다."
		},
		{
			key: "youth-startup",
			name: "청년창업",
			agencies: ["중소벤처기업진흥공단", "소상공인시장진흥공단"],
			recommendConditions: ["만 39세 이하 대표", "창업 초기(7년 미만, 특히 3년 미만)"],
			signals: {
				all: ["youth"],
				boost: ["earlyStage"]
			},
			requires: { maxYears: 7 },
			checkQuestions: ["대표님이 만 39세 이하인가요?", "관련 업종 경력이 있나요? (매출 없어도 경력으로 승부 가능)"],
			requiredDocuments: ["대표 신분증", "경력 증빙"],
			favorableIndustries: ["전 업종"],
			cautions: ["청년전용자금은 사업계획서·발표 완성도가 관건"],
			consultingScript: "만 39세 이하시면 청년전용자금이 열립니다. 매출 0원이어도 경력과 사업계획서로 최대 한도를 받은 사례가 있습니다."
		},
		{
			key: "startup-base",
			name: "창업기업지원융자",
			agencies: ["중소벤처기업진흥공단"],
			recommendConditions: ["업력 7년 미만 중소기업"],
			signals: {
				all: ["under7y"],
				boost: ["manufacturing", "tech"]
			},
			requires: {
				maxYears: 7,
				kosme: "startup"
			},
			checkQuestions: ["사업 개시일(업력)이 7년 미만인가요?", "올해 공고의 제외 업종·한도를 확인했나요?"],
			requiredDocuments: ["사업자등록증(개업일 확인)", "사업계획서"],
			favorableIndustries: ["제조", "IT/지식서비스"],
			cautions: ["업력 7년 미만만 해당(신산업 창업분야는 10년)", "공고 한도는 한 해 60억 원(운전자금 5억 원)까지 — 실제 금액은 평가로 정해요"],
			consultingScript: "업력 7년 미만이면 중진공 창업기업지원융자를 함께 확인하겠습니다. 온라인으로 신청하고 평가를 거쳐 금액이 정해집니다."
		},
		{
			key: "women",
			name: "여성기업",
			agencies: ["소상공인시장진흥공단", "신용보증기금"],
			recommendConditions: ["여성기업 인증 보유 또는 여성 대표"],
			signals: { all: ["womenCert"] },
			checkQuestions: ["여성기업 확인서를 보유하고 있나요?"],
			requiredDocuments: ["여성기업 확인서"],
			favorableIndustries: ["전 업종"],
			cautions: ["인증이 없으면 발급부터 (요건 충족 시 무료)"],
			consultingScript: "여성기업 확인서가 있으면 가점과 우대 트랙이 함께 열립니다."
		},
		{
			key: "restart",
			name: "재창업",
			agencies: ["중소벤처기업진흥공단", "소상공인시장진흥공단"],
			recommendConditions: ["폐업·회생 이후 재창업", "신용회복 이력"],
			signals: { any: ["reliefHistory"] },
			requires: { notInBankruptcy: !0 },
			checkQuestions: ["과거 폐업·회생 이력이 있나요?", "현재 신용 회복 상태는 어떤가요?"],
			requiredDocuments: ["신용회복 관련 서류", "재창업 사업계획"],
			favorableIndustries: ["전 업종"],
			cautions: ["재창업 전용 트랙은 일반 자금과 요건이 다름 — 이력을 숨기지 말 것"],
			consultingScript: "재기 이력이 있다면 오히려 재창업 전용 트랙이 있습니다. 이력을 숨기기보다 전용 경로로 접근하는 게 빠릅니다."
		},
		{
			key: "employment",
			name: "고용창출",
			agencies: ["중소벤처기업진흥공단", "고용지원금"],
			recommendConditions: ["추가 채용 계획", "최근 고용 증가"],
			signals: { any: ["hiring"] },
			checkQuestions: ["몇 명을 언제 채용할 계획인가요?", "청년 채용이 포함되나요?"],
			requiredDocuments: ["채용 계획", "4대보험 가입자 명부"],
			favorableIndustries: ["전 업종"],
			cautions: ["고용 계획은 심사 가점 + 고용지원금 병행 포인트"],
			consultingScript: "채용 계획이 있으면 정책자금 가점과 고용지원금을 동시에 잡을 수 있습니다."
		},
		{
			key: "regional",
			name: "지역특화",
			agencies: ["지역신용보증재단", "지자체"],
			recommendConditions: ["지자체·지역재단의 분기별 한시 특례자금 대상"],
			signals: { any: ["smallBiz"] },
			checkQuestions: ["사업장 소재지(관할 재단)가 어디인가요?"],
			requiredDocuments: ["사업자등록증(소재지 확인)"],
			favorableIndustries: ["전 업종(소상공인)"],
			cautions: ["지역별·분기별 한시 상품이라 타이밍이 전부 — 관할 재단 공고 확인"],
			consultingScript: "매출이 없어도 지역별·분기별 한시 특례자금 경로가 있습니다. 관할 재단 공고를 제가 확인하겠습니다."
		}
	]
}.tracks;
function S_(e, t) {
	let n = ((t.input.actualBusiness ?? "") + (t.input.industry ?? "")).toLowerCase();
	switch (e) {
		case "manufacturing": return {
			hit: t.hasManufacturing,
			reason: "제조업"
		};
		case "facilityIntent": return {
			hit: t.facilityIntent,
			reason: "시설투자(설비) 목적"
		};
		case "automation": return {
			hit: /자동화|로봇|키오스크|테이블오더|스마트/.test(n) || t.facilityIntent && (t.input.facilityUse === "설비교체" || t.input.facilityUse === "기계구입"),
			reason: "자동화·설비 도입"
		};
		case "onlineSales": return {
			hit: /온라인|쇼핑몰|커머스|플랫폼|스토어/.test(n) || t.industryCategory === "도소매" && t.input.workingCapitalUse === "광고비" || t.industryCategory === "도소매" && t.input.workingCapitalUse === "재고매입",
			reason: "온라인 판매 기반"
		};
		case "itService": return {
			hit: t.industryCategory === "IT/지식서비스",
			reason: "IT·플랫폼 업종"
		};
		case "export": return {
			hit: t.hasExport,
			reason: "수출 실적·계획"
		};
		case "tech": return {
			hit: t.hasTech,
			reason: "기술·특허·연구소 보유"
		};
		case "youth": return {
			hit: t.isYouth,
			reason: "만 39세 이하 청년 대표"
		};
		case "earlyStage": return {
			hit: t.yearsIdx >= 0 && t.yearsIdx <= 1,
			reason: "창업 초기(3년 이내)"
		};
		case "under7y": return {
			hit: t.yearsIdx >= 0 && t.yearsIdx <= 2,
			reason: "업력 7년 미만"
		};
		case "womenCert": return {
			hit: (t.input.bonusItems ?? []).includes("여성기업"),
			reason: "여성기업 인증"
		};
		case "reliefHistory": return {
			hit: t.input.debtRelief === "신용회복" || t.input.debtRelief === "회생" || t.input.debtRelief === "파산",
			reason: "재기(신용회복·회생) 이력"
		};
		case "hiring": return {
			hit: t.hasEmploymentGrowth,
			reason: "채용 계획·고용 증가"
		};
		case "smallBiz": return {
			hit: t.revenueEok < 10 && _h(t) === "yes",
			reason: "소상공인 규모"
		};
		case "growth": return {
			hit: t.growth,
			reason: "매출 성장세"
		};
		default: return { hit: !1 };
	}
}
function C_(e, t = 5) {
	let n = [], r = _h(e), i = Fh(e), a = og(e), o = e.input.debtRelief === "파산" || e.input.debtRelief === "회생";
	for (let t of x_) {
		let s = [], c = [], l = null, u = !0, d = t.requires ?? {};
		if (d.maxYears === 7 && !(e.yearsIdx >= 0 && e.yearsIdx <= 2)) continue;
		if (d.kosme) {
			let e = i.state === "closed" ? void 0 : i.fits.find((e) => e.fund.key === d.kosme);
			if (!e) continue;
			e.state === "maybe" && (l = "보통", c.push(`★ ${i.checks[0] ?? e.why}`));
		}
		if (d.semas) {
			let e = a.state === "closed" ? void 0 : a.fits.find((e) => e.fund.key === d.semas);
			if (!e) continue;
			e.state === "maybe" && (l = "보통", c.push(`★ ${e.why}`));
		}
		if (d.smallBiz) {
			if (r === "no") continue;
			r === "unsure" && (l = "보통", c.push("★ 소상공인 해당 여부(업종별 상시근로자 기준) 확인"));
		}
		d.notInBankruptcy && o && (l = "보통", c.push(`★ ${e.input.debtRelief} 진행 중이면 면책·인가 뒤에 신청 — 진행 상태 확인`));
		for (let n of t.signals.all ?? []) {
			let t = S_(n, e);
			if (!t.hit) {
				u = !1;
				break;
			}
			t.reason && s.push(t.reason);
		}
		if (!u) continue;
		let f = t.signals.any ?? [];
		if (f.length > 0) {
			let t = f.map((t) => S_(t, e)).filter((e) => e.hit);
			if (t.length === 0) continue;
			for (let e of t) e.reason && !s.includes(e.reason) && s.push(e.reason);
		}
		let p = 0;
		for (let n of t.signals.boost ?? []) {
			let t = S_(n, e);
			t.hit && (p += 1, t.reason && !s.includes(t.reason) && s.push(t.reason));
		}
		t.favorableIndustries.some((t) => !t.startsWith("전 업종") && t.includes(e.industryCategory)) && (p += 1);
		let m = s.length >= 2 || p >= 1 ? "높음" : "보통";
		l && m === "높음" && (m = l), n.push({
			key: t.key,
			name: t.name,
			level: m,
			reasons: s.slice(0, 4),
			cautions: [...c, ...t.cautions].slice(0, 2),
			requiredDocuments: t.requiredDocuments.slice(0, 3),
			consultingScript: t.consultingScript
		});
	}
	return n.sort((e, t) => e.level === t.level ? 0 : e.level === "높음" ? -1 : 1).slice(0, t);
}
var w_ = {
	meta: {
		title: "기관별 사업계획 전략 흐름",
		source: "김팀장 전자책 기관 전략 + 인콜 면담 포인트 + 승인 케이스 패턴",
		description: "'어디를 추천하는가'를 넘어 '왜 승인될 것 같은가 / 어떤 논리로 써야 하는가'를 코칭한다. strategyEngine 이 1순위 기관의 전략 흐름을 읽어 전략 카드를 만든다."
	},
	strategies: [
		{
			agencyKey: "kibo",
			agencyName: "기술보증기금",
			flow: [
				"기술성 강조",
				"특허·인증",
				"거래처 확보",
				"시장성",
				"기술 차별성",
				"시설 투자 이유"
			],
			summary: "매출 숫자보다 '기술이 돈이 된다'는 사슬을 보여주는 것이 핵심입니다. 특허·거래처·시장성으로 기술을 매출로 연결하세요.",
			winReason: "기술평가에서 가점을 받아 매출 규모의 한계를 넘을 수 있습니다."
		},
		{
			agencyKey: "kodit",
			agencyName: "신용보증기금",
			flow: [
				"재무 안정성",
				"현금흐름",
				"매출 성장",
				"상환 능력",
				"거래처 확보"
			],
			summary: "재무제표 정합성과 상환 능력을 숫자로 증명하는 것이 핵심입니다. 성장성은 보수적 숫자로 뒷받침하세요.",
			winReason: "안정적 재무·상환 논리가 서면 체급에 맞는 한도를 받을 수 있습니다."
		},
		{
			agencyKey: "kosme",
			agencyName: "중소벤처기업진흥공단",
			flow: [
				"시설 투자",
				"생산성 향상",
				"고용",
				"시장 확대",
				"수출",
				"자동화"
			],
			summary: "투자→생산성→고용→시장확대의 정책 목적 선순환을 그리는 것이 핵심입니다. 사업계획서·발표 완성도가 결과를 좌우합니다.",
			winReason: "성장·일자리 정책 목적에 부합하면 직접대출 저리 조달이 가능합니다."
		},
		{
			agencyKey: "semas",
			agencyName: "소상공인시장진흥공단",
			flow: [
				"운영자금 필요성",
				"긴급성",
				"고금리 대환",
				"매출 회복",
				"생존 전략"
			],
			summary: "거창한 비전보다 자금 사용처의 구체성·긴급성과 '갚을 수 있다'는 운영 계획을 보여주는 것이 핵심입니다.",
			winReason: "실체와 절실함, 구체적 사용처가 확인되면 빠르게 승인됩니다."
		},
		{
			agencyKey: "regional",
			agencyName: "지역신용보증재단",
			flow: [
				"대표자 성실성",
				"사업 실체",
				"매출 흐름",
				"신용 관리 계획",
				"지역 기여"
			],
			summary: "대표자 스토리(경력·성실함)와 실제 영업 실체로 신뢰를 쌓는 것이 핵심입니다.",
			winReason: "사람과 사업 실체에 대한 신뢰가 서면 소액 보증이 열립니다."
		},
		{
			agencyKey: "misaeng",
			agencyName: "미소금융",
			flow: [
				"긴급성",
				"고금리 정리 순서",
				"소액 상환 계획",
				"자활 의지"
			],
			summary: "고금리 부채 정리 계획과 소액이라도 확실히 갚겠다는 상환 계획, 재기 의지를 진솔하게 보여주세요.",
			winReason: "성실 상환 의지가 확인되면 다음 기관으로 가는 첫 단추가 됩니다."
		}
	]
}, T_ = {
	meta: {
		title: "사업계획 논리 흐름 (심사관이 좋아하는 7단계)",
		source: "김팀장 전자책 사업계획 작성법 + 승인 케이스 논리 구조 + 심사평 패턴",
		description: "문장이 아니라 '논리 흐름'을 먼저 설계한다. strategyEngine 이 이 7단계를 읽어 대표에게 '어떤 순서의 논리로 써야 하는가'를 코칭한다. 각 step 의 question 은 대표에게 물어볼 것, guide 는 심사관 관점의 작성 방향.",
		principle: "정책자금 심사관은 '이 돈이 매출·고용으로 돌아오는가'를 본다. 순서: 문제 → 필요 → 사용 → 개선 → 매출 → 고용 → 미래. 이 사슬이 끊기지 않아야 승인된다."
	},
	logicFlow: [
		{
			no: 1,
			key: "problem",
			title: "현재 문제 정의",
			question: "지금 사업에서 가장 걸리는 문제(병목)는 무엇인가요?",
			guide: "막연한 어려움이 아니라, 돈으로 풀리는 구체적 병목으로 좁힙니다. '주문은 있는데 생산이 못 따라간다' 처럼 수요가 있는데 못 받는 상황이 가장 강합니다.",
			reviewerLikes: "문제가 구체적이고, 그 문제가 매출 손실로 연결됨이 보일 때"
		},
		{
			no: 2,
			key: "needFund",
			title: "왜 자금이 필요한가",
			question: "그 문제를 자기 힘으로 못 푸는 이유가 무엇인가요?",
			guide: "'지금이 적기인 이유'와 '자체 자금으로 안 되는 이유'를 함께 씁니다. 기회가 확인됐는데 자금 시점을 놓치면 손실이 누적된다는 긴급성을 만듭니다.",
			reviewerLikes: "자금의 필요가 사업 확대의 필연으로 읽힐 때 (연명용이 아니라)"
		},
		{
			no: 3,
			key: "useOfFund",
			title: "어디에 쓰는가",
			question: "받은 자금을 항목별로 얼마씩, 언제 쓸 계획인가요?",
			guide: "항목·금액·시기를 견적 기준으로 명세화합니다. '운영자금 5천'이 아니라 '설비 3천(견적 첨부)+원재료 1.5천+마케팅 0.5천'처럼 쪼갤수록 신뢰가 올라갑니다.",
			reviewerLikes: "사용처가 증빙 가능한 항목으로 구성되고 자기자금이 일부 섞여 있을 때"
		},
		{
			no: 4,
			key: "afterEffect",
			title: "사용 후 무엇이 좋아지나",
			question: "그 돈을 쓰고 나면 숫자가 어떻게 바뀌나요? (생산량·납기·불량률 등)",
			guide: "투입 → 개선 지표를 숫자로 연결합니다. 생산량 +XX%, 납기 -XX일, 불량률 -XXp 처럼 '눈에 보이는 변화'를 만듭니다. 이 단계가 매출 논리의 다리입니다.",
			reviewerLikes: "자금 → 물리적 개선 지표의 인과가 끊기지 않을 때"
		},
		{
			no: 5,
			key: "revenueUp",
			title: "매출이 증가하는 이유",
			question: "그 개선이 왜 매출 증가로 이어지나요? (이미 확보된 수요가 있나요?)",
			guide: "개선 지표를 매출로 환산합니다. '납기 단축 → 거절하던 주문 수용 → 거래처 확대 → 월 매출 +XX'. 거래처 발주·계약이 있으면 '이미 예약된 수요'로 강하게 씁니다. 숫자는 보수적으로.",
			reviewerLikes: "매출 증가분이 근거(주문·계약·추세) 위에 서 있고 과장이 없을 때"
		},
		{
			no: 6,
			key: "employmentUp",
			title: "고용이 증가하는 이유",
			question: "매출이 늘면 사람을 몇 명 더 뽑게 되나요? (청년 채용 가능한가요?)",
			guide: "매출 증가 → 처리량 증가 → 채용의 필연을 씁니다. 4대보험 기준 인원, 청년 채용이면 가점을 명시. 정책자금의 최종 목적(일자리)에 정확히 부합하는 단계입니다.",
			reviewerLikes: "고용이 자금의 결과로 자연스럽게 발생하고, 청년·신규 고용이 포함될 때"
		},
		{
			no: 7,
			key: "futurePlan",
			title: "향후 계획 (성장·상환)",
			question: "1~3년 뒤 목표와, 개선된 현금흐름으로 어떻게 갚을 계획인가요?",
			guide: "성장 로드맵과 상환 재원을 함께 씁니다. '개선된 현금흐름에서 무리 없이 상환 → 성실 상환으로 신뢰 축적 → 다음 단계 성장 자금'으로 마무리하면 심사관이 안심합니다.",
			reviewerLikes: "성장 의지와 상환 안정성이 동시에 보이고, 다음 스텝이 그려질 때"
		}
	],
	agencyEmphasis: [
		{
			agencyKey: "kibo",
			emphasisSteps: ["afterEffect", "revenueUp"],
			note: "기보는 4·5단계(기술이 매출로 연결되는 개선→매출 사슬)를 특히 두껍게 쓰세요."
		},
		{
			agencyKey: "kodit",
			emphasisSteps: ["revenueUp", "futurePlan"],
			note: "신보는 5·7단계(매출 근거와 상환 재원)를 숫자로 두껍게 쓰세요."
		},
		{
			agencyKey: "kosme",
			emphasisSteps: ["afterEffect", "employmentUp"],
			note: "중진공은 4·6단계(생산성 개선과 고용 창출)를 정책 목적에 맞춰 두껍게 쓰세요."
		},
		{
			agencyKey: "semas",
			emphasisSteps: ["useOfFund", "futurePlan"],
			note: "소진공은 3·7단계(구체적 사용처와 상환 계획)를 생활밀착 언어로 두껍게 쓰세요."
		},
		{
			agencyKey: "regional",
			emphasisSteps: ["problem", "futurePlan"],
			note: "지역재단은 1·7단계(실체 있는 문제와 성실 상환 의지)를 대표 스토리와 함께 쓰세요."
		},
		{
			agencyKey: "misaeng",
			emphasisSteps: ["needFund", "futurePlan"],
			note: "미소금융은 2·7단계(자금의 절실함과 소액 상환 의지)를 진솔하게 쓰세요."
		}
	]
}, E_ = w_.strategies, D_ = T_.logicFlow, O_ = T_.agencyEmphasis, k_ = {
	기술보증기금: "kibo",
	신용보증기금: "kodit",
	중소벤처기업진흥공단: "kosme",
	소상공인시장진흥공단: "semas",
	지역신용보증재단: "regional",
	미소금융: "misaeng"
};
function A_(e) {
	if (k_[e]) return k_[e];
	let t = Object.keys(k_).find((t) => e.includes(t));
	return t ? k_[t] : "semas";
}
function j_(e) {
	let t = A_(e), n = E_.find((e) => e.agencyKey === t) ?? E_.find((e) => e.agencyKey === "semas");
	return {
		agency: n.agencyName,
		flow: n.flow,
		summary: n.summary,
		winReason: n.winReason
	};
}
function M_(e) {
	let t = A_(e), n = O_.find((e) => e.agencyKey === t)?.emphasisSteps ?? [];
	return D_.map((e) => ({
		no: e.no,
		key: e.key,
		title: e.title,
		question: e.question,
		guide: e.guide,
		emphasized: n.includes(e.key)
	}));
}
function N_(e, t) {
	let n = [], r = t[0], i = t[1];
	if (!r) return n;
	let a = A_(r), o = e, s = {
		kibo: o.hasTech ? "기술·특허·인증 강점이 있어, 매출 규모로 겨루는 신용보증기금보다 기술평가로 한도를 키울 수 있는 기술보증기금이 더 유리합니다." : "기술 요소를 살릴 수 있어 기술보증기금을 1순위로 두었습니다.",
		kodit: "매출·재무 흐름이 안정적이어서, 기술평가 비중이 큰 기술보증기금보다 재무·상환 논리로 체급에 맞는 한도를 받는 신용보증기금이 더 적합합니다.",
		kosme: "시설 투자와 고용 계획이 있어, 운영자금 중심의 소상공인시장진흥공단보다 투자·성장·일자리 정책 목적에 맞는 중소벤처기업진흥공단이 더 유리합니다.",
		semas: o.lowCredit ? "저신용·소액 상황이라, 재무·기술 심사가 까다로운 보증기금보다 자금 사용처의 구체성과 절실함으로 빠르게 승인되는 소상공인시장진흥공단이 더 현실적입니다." : "소상공인 규모와 운영자금 성격상, 성장·기술 평가 중심 기관보다 사용처 구체성으로 승부하는 소상공인시장진흥공단이 더 적합합니다.",
		regional: "신용·규모 이슈로 중앙 보증기금 문턱이 높아, 대표 성실성과 사업 실체로 소액 보증이 열리는 지역신용보증재단이 더 현실적입니다.",
		misaeng: "고금리 부채 정리와 재기가 급한 상황이라, 일반 정책자금보다 소액·자활 중심의 미소금융이 첫 단추로 적합합니다."
	};
	return n.push(s[a] ?? `현재 조건에서 ${P(r, "이/가")} 가장 적합합니다.`), i && n.push(`2순위 ${P(i, "은/는")} 백업으로 남겨두되, ${a === "kibo" ? "기술 증빙이 약해질 경우" : a === "kosme" ? "시설·고용 계획이 축소될 경우" : "1순위 진행이 막힐 경우"} 전환을 검토하면 됩니다.`), o.taxBlocked && n.push("단, 어느 기관이든 체납이 있으면 사업성 이전에 접수가 막힙니다. 완납이 최우선 전제입니다."), n;
}
//#endregion
//#region src/tools/policyFunding/engine/growthLogicEngine.ts
var P_ = {
	meta: {
		title: "업종별 성장 논리 사슬",
		source: "김팀장 전자책 업종별 성장 논리 + 승인 케이스 인과 구조",
		description: "growthLogicEngine 이 업종(industryCategory)에 맞는 '성장 논리 사슬(chain)'을 읽어, 자금이 어떻게 매출·고용으로 돌아오는지 인과 고리를 만든다. 심사관은 이 고리가 끊기지 않을 때 승인한다.",
		principle: "정책자금은 '연명'이 아니라 '성장'에 나간다. 자금 투입 → 능력 개선 → 매출 → 고용의 사슬을 업종 언어로 보여줘야 한다."
	},
	industries: [
		{
			category: "제조",
			chain: [
				"생산량 증가",
				"납기 단축",
				"거래처 확대",
				"매출 증가"
			],
			logic: "설비 투자로 생산량이 늘면 납기가 짧아지고, 납기 경쟁력으로 거래처가 확대되어 매출이 증가합니다. 매출 증가는 추가 고용으로 이어집니다.",
			reviewerNote: "제조는 '설비→생산성→납기→거래처'의 물리적 인과가 명확해 심사관이 가장 신뢰하는 사슬입니다.",
			keywords: [
				"생산성",
				"납기",
				"가동률",
				"불량률",
				"거래처"
			]
		},
		{
			category: "IT/지식서비스",
			chain: [
				"사용자 증가",
				"반복 매출",
				"LTV 상승",
				"시장 확장"
			],
			logic: "개발·마케팅 투자로 사용자가 늘면 구독·반복 매출이 쌓이고, 고객 생애가치(LTV)가 올라 인접 시장으로 확장됩니다. 반복 매출은 예측 가능한 상환 재원이 됩니다.",
			reviewerNote: "IT는 '반복 매출·LTV'로 상환 예측 가능성을 보여주는 것이 핵심입니다.",
			keywords: [
				"사용자",
				"구독",
				"반복매출",
				"LTV",
				"리텐션"
			]
		},
		{
			category: "서비스",
			chain: [
				"예약 증가",
				"운영 효율",
				"인건비 절감",
				"수익성 개선"
			],
			logic: "시설·시스템 투자로 예약 처리량이 늘고 운영이 효율화되면 같은 인건비로 더 많은 매출을 처리해 수익성이 개선됩니다. 수익성 개선이 안정적 상환의 근거입니다.",
			reviewerNote: "서비스업은 '같은 자원으로 더 많은 매출'이라는 효율 개선 논리가 설득력 있습니다.",
			keywords: [
				"예약",
				"회전율",
				"가동률",
				"객단가",
				"재방문"
			]
		},
		{
			category: "음식/외식",
			chain: [
				"객단가 상승",
				"회전율 개선",
				"배달·재방문 증가",
				"매출 증가"
			],
			logic: "메뉴·시설·시스템 개선으로 객단가와 회전율이 오르고 배달·재방문이 늘면 매출이 증가합니다. 검증된 매장이면 2호점 확장으로 이어집니다.",
			reviewerNote: "외식은 '객단가×회전율×재방문'의 매출 방정식을 숫자로 보여줘야 합니다.",
			keywords: [
				"객단가",
				"회전율",
				"배달",
				"재방문",
				"좌석가동률"
			]
		},
		{
			category: "도소매",
			chain: [
				"광고 집행",
				"재고 회전",
				"ROAS 개선",
				"반복 구매"
			],
			logic: "광고 투입으로 신규 고객을 확보하고 재고를 회전시키면 ROAS가 개선되고 반복 구매가 쌓여 매출이 증가합니다. 자금이 재고→매출로 빠르게 회전해 상환이 안정적입니다.",
			reviewerNote: "도소매는 'ROAS·재고회전일'로 자금이 매출로 회전하는 속도를 증명해야 합니다.",
			keywords: [
				"ROAS",
				"재고회전",
				"전환율",
				"반복구매",
				"객단가"
			]
		},
		{
			category: "건설/기타",
			chain: [
				"수주 확보",
				"시공 능력 향상",
				"공기 단축",
				"매출 증가"
			],
			logic: "장비·인력·운영자금 보강으로 동시 진행 현장이 늘고 공기가 단축되면 수주 회전율이 올라 매출이 증가합니다. 확정 계약과 기성 수금이 상환 재원입니다.",
			reviewerNote: "건설은 '확보된 수주·계약'이 매출 근거의 핵심이며, 기성 수금 일정이 상환 계획의 뼈대입니다.",
			keywords: [
				"수주",
				"시공능력",
				"공기",
				"기성",
				"현장수"
			]
		}
	]
}.industries;
function F_(e) {
	let t = P_.find((t) => t.category === e) ?? P_.find((e) => e.category === "건설/기타");
	return {
		category: t.category,
		chain: t.chain,
		logic: t.logic,
		reviewerNote: t.reviewerNote,
		keywords: t.keywords
	};
}
//#endregion
//#region src/tools/policyFunding/engine/reviewFocusEngine.ts
var I_ = {
	meta: {
		title: "기관별 심사관 우선순위 (별점)",
		source: "김팀장 전자책 기관별 심사 포인트 + 인콜 면담 요령 + 승인/반려 사유 패턴",
		description: "reviewFocusEngine 이 1순위 기관의 심사 우선순위를 별점(1~5)으로 읽어 '이 기관 심사관이 무엇을 먼저 보는가'를 코칭한다. stars 가 높을수록 승인 좌우도가 크다.",
		starLegend: "★★★★★ 승인을 좌우 / ★★★★ 매우 중요 / ★★★ 중요 / ★★ 보조 / ★ 참고"
	},
	byAgency: [
		{
			agencyKey: "kibo",
			agencyName: "기술보증기금",
			mindset: "이 기술이 돈이 되는가? 매출 규모보다 기술의 사업화 가능성을 먼저 본다.",
			focus: [
				{
					label: "기술성 (차별성·특허)",
					stars: 5,
					note: "특허·연구소·R&D로 기술이 매출로 연결되는 고리를 증빙"
				},
				{
					label: "시장성 (수요·거래처)",
					stars: 4,
					note: "기술이 팔릴 시장과 확보된 거래처를 숫자로"
				},
				{
					label: "대표 역량 (기술 이해도)",
					stars: 4,
					note: "대표가 기술을 설명할 수 있는지, 관련 경력"
				},
				{
					label: "재무·상환",
					stars: 3,
					note: "매출이 작아도 기술 가점으로 보완 가능"
				}
			]
		},
		{
			agencyKey: "kodit",
			agencyName: "신용보증기금",
			mindset: "빌려준 돈을 갚을 수 있는가? 재무 정합성과 상환 능력을 숫자로 확인한다.",
			focus: [
				{
					label: "상환 능력 (현금흐름)",
					stars: 5,
					note: "영업이익·현금흐름으로 상환 재원을 증명"
				},
				{
					label: "재무 안정성 (재무제표)",
					stars: 5,
					note: "3개년 재무제표 정합성, 부채비율"
				},
				{
					label: "성장성 (매출 추이)",
					stars: 4,
					note: "보수적 숫자로 뒷받침된 매출 성장"
				},
				{
					label: "거래처 안정성",
					stars: 2,
					note: "매출처 다변화·안정성은 보조 지표"
				}
			]
		},
		{
			agencyKey: "kosme",
			agencyName: "중소벤처기업진흥공단",
			mindset: "이 투자가 성장과 일자리로 돌아오는가? 정책 목적 부합도를 본다.",
			focus: [
				{
					label: "시설 투자 타당성",
					stars: 5,
					note: "견적 기반 투자 내역과 투자 후 생산성 변화"
				},
				{
					label: "고용 창출 계획",
					stars: 5,
					note: "청년·신규 고용 계획 (정책 핵심 목적)"
				},
				{
					label: "생산성·시장 확대",
					stars: 4,
					note: "투자→생산성→시장확대 선순환"
				},
				{
					label: "사업계획서·발표 완성도",
					stars: 4,
					note: "직접대출은 서류·발표 완성도가 결과 좌우"
				}
			]
		},
		{
			agencyKey: "semas",
			agencyName: "소상공인시장진흥공단",
			mindset: "실체가 있고 절실하며 갚을 수 있는가? 화려함보다 구체성을 본다.",
			focus: [
				{
					label: "자금 사용처 구체성",
					stars: 5,
					note: "항목별·금액별 사용 계획의 구체성"
				},
				{
					label: "상환 가능성 (운영 계획)",
					stars: 4,
					note: "월 단위 매출·비용 기반 상환 계획"
				},
				{
					label: "긴급성·필요성",
					stars: 4,
					note: "왜 지금 필요한지, 사업 지속 필요성"
				},
				{
					label: "사업 실체 (영업 증빙)",
					stars: 3,
					note: "POS·정산 등 실제 영업 증빙"
				}
			]
		},
		{
			agencyKey: "regional",
			agencyName: "지역신용보증재단",
			mindset: "이 사람과 사업을 믿을 수 있는가? 대표 성실성과 사업 실체를 본다.",
			focus: [
				{
					label: "대표자 성실성·경력",
					stars: 5,
					note: "경력·성실 납세·성실 상환 이력"
				},
				{
					label: "사업 실체·지속성",
					stars: 4,
					note: "실제 영업 여부와 지속 가능성"
				},
				{
					label: "매출 흐름",
					stars: 3,
					note: "소액이라도 꾸준한 매출 흐름"
				},
				{
					label: "신용 관리 계획",
					stars: 3,
					note: "신용 이슈가 있으면 정리 계획"
				}
			]
		},
		{
			agencyKey: "misaeng",
			agencyName: "미소금융",
			mindset: "재기 의지가 있고 소액이라도 확실히 갚는가? 사람의 의지를 본다.",
			focus: [
				{
					label: "상환 의지·자활 의지",
					stars: 5,
					note: "소액이라도 확실히 갚겠다는 진솔함"
				},
				{
					label: "긴급성 (고금리 정리)",
					stars: 4,
					note: "고금리 부채 정리 순서와 필요성"
				},
				{
					label: "소액 상환 계획",
					stars: 4,
					note: "월 상환 가능액과 매출 회복 계획"
				},
				{
					label: "사업 실체",
					stars: 2,
					note: "최소한의 영업 실체"
				}
			]
		}
	]
}.byAgency;
function L_(e) {
	if (k_[e]) return k_[e];
	let t = Object.keys(k_).find((t) => e.includes(t));
	return t ? k_[t] : "semas";
}
function R_(e) {
	let t = L_(e), n = I_.find((e) => e.agencyKey === t) ?? I_.find((e) => e.agencyKey === "semas"), r = n.focus.slice().sort((e, t) => t.stars - e.stars).map((e) => ({
		label: e.label,
		stars: e.stars,
		note: e.note
	}));
	return {
		agency: n.agencyName,
		mindset: n.mindset,
		focus: r
	};
}
//#endregion
//#region src/tools/policyFunding/engine/documentPriorityEngine.ts
var z_ = {
	meta: {
		title: "자료 우선순위 (중요도 등급)",
		source: "김팀장 전자책 서류 준비 + 종합진단표 준비서류 + 승인 케이스 첨부자료 패턴",
		description: "documentPriorityEngine 이 고객 조건에 맞는 자료를 중요도 등급으로 묶어 '무엇을 반드시 준비해야 하는가'를 코칭한다. tier 5=반드시 필요, 4=있으면 매우 좋음, 3=보완 자료. condition 은 documentEngine 과 동일한 프로필 신호 키.",
		tierLegend: "★★★★★ 반드시 필요(없으면 접수·심사 불가) / ★★★★ 있으면 매우 좋음(승인률·한도 상승) / ★★★ 보완 자료(가점·설득력)"
	},
	documents: [
		{
			key: "bizReg",
			label: "사업자등록증",
			tier: 5,
			condition: "always",
			why: "접수 기본 서류"
		},
		{
			key: "financial",
			label: "표준재무제표 (3개년)",
			tier: 5,
			condition: "always",
			why: "재무·상환 능력 판단의 근거"
		},
		{
			key: "vat",
			label: "부가세과세표준증명원",
			tier: 5,
			condition: "always",
			why: "실제 매출 규모 확인"
		},
		{
			key: "taxClear",
			label: "국세/지방세 납세증명서",
			tier: 5,
			condition: "always",
			why: "체납 시 사업성 이전에 접수가 막힘"
		},
		{
			key: "salesEvidence",
			label: "매출 증빙 (POS·정산·세금계산서)",
			tier: 5,
			condition: "always",
			why: "매출 논리의 실제 근거"
		},
		{
			key: "bizPlan",
			label: "사업계획서",
			tier: 5,
			condition: "planCritical",
			why: "직접대출·기술평가는 사업계획서가 승인을 좌우"
		},
		{
			key: "quote",
			label: "설비 견적서",
			tier: 5,
			condition: "facility",
			why: "시설자금 사용처 증빙의 핵심"
		},
		{
			key: "clientContract",
			label: "거래처 계약서·발주서",
			tier: 4,
			condition: "majorClients",
			why: "매출 증가분을 '예약된 수요'로 증명"
		},
		{
			key: "machinePhoto",
			label: "기계·설비 사진",
			tier: 4,
			condition: "facility",
			why: "심사관이 눈으로 확인하는 실체 자료"
		},
		{
			key: "factoryPhoto",
			label: "공장·사업장 사진",
			tier: 4,
			condition: "manufacturingOrFacility",
			why: "생산 실체와 투자 필요성 시각화"
		},
		{
			key: "patentCert",
			label: "특허증·출원서",
			tier: 4,
			condition: "patent",
			why: "기술 가점의 직접 증빙"
		},
		{
			key: "labCert",
			label: "기업부설연구소 인정서",
			tier: 4,
			condition: "lab",
			why: "R&D 역량 가점"
		},
		{
			key: "bizCert",
			label: "기업인증서 (벤처·이노비즈·메인비즈)",
			tier: 4,
			condition: "certs",
			why: "보증기관 우대·가점"
		},
		{
			key: "adData",
			label: "광고 성과 데이터 (ROAS·전환)",
			tier: 4,
			condition: "advertising",
			why: "광고비 투입의 매출 회수 근거"
		},
		{
			key: "inventoryData",
			label: "재고 회전·정산 데이터",
			tier: 4,
			condition: "inventory",
			why: "재고 매입 자금의 회전 근거"
		},
		{
			key: "exportProof",
			label: "수출실적증명원",
			tier: 4,
			condition: "export",
			why: "수출기업 우대 트랙 근거"
		},
		{
			key: "insuranceList",
			label: "4대보험 가입자 명부",
			tier: 3,
			condition: "hasEmployees",
			why: "고용 규모·고용 논리 뒷받침"
		},
		{
			key: "lease",
			label: "사업장 임대차계약서",
			tier: 3,
			condition: "leased",
			why: "사업장 실체 확인"
		},
		{
			key: "loanStatus",
			label: "기대출 내역 (기관·시기·금액)",
			tier: 3,
			condition: "hasDebt",
			why: "부채 관리·상환 계획의 근거"
		},
		{
			key: "selfFundProof",
			label: "자기자금 증빙 (통장·예적금)",
			tier: 3,
			condition: "facility",
			why: "자기자금 투입은 신뢰도를 크게 높임"
		},
		{
			key: "careerProof",
			label: "대표 경력 증빙 (경력증명·이력)",
			tier: 3,
			condition: "always",
			why: "대표 역량·사업 지속성 설득"
		}
	]
}.documents;
function B_(e, t) {
	switch (e) {
		case "always": return !0;
		case "hasEmployees": return t.input.employees !== "0명";
		case "facility": return t.facilityIntent;
		case "manufacturingOrFacility": return t.hasManufacturing || t.facilityIntent;
		case "majorClients": return t.input.majorClients !== "없음";
		case "patent": return t.hasPatent;
		case "lab": return t.hasLab;
		case "certs": return t.hasCerts || t.hasVenture;
		case "leased": return t.input.premises === "임차" || t.input.premises === "미확인";
		case "advertising": return t.input.workingCapitalUse === "광고비";
		case "inventory": return t.input.workingCapitalUse === "재고매입";
		case "export": return t.hasExport;
		case "hasDebt": return t.input.existingDebtLevel !== "없음" && t.input.existingDebtLevel !== void 0;
		case "planCritical": return t.facilityIntent || t.hasTech || t.isCorp;
		default: return !1;
	}
}
function V_(e) {
	let t = [];
	for (let n of z_) B_(n.condition, e) && t.push({
		label: n.label,
		tier: n.tier,
		why: n.why
	});
	return t.sort((e, t) => t.tier - e.tier);
}
//#endregion
//#region src/tools/policyFunding/engine/knowledgeEngine.ts
var H_ = {
	agencies: Vm.agencies,
	cases: Hm.cases,
	checkpoints: Um.checkpoints,
	fiveChecklist: Wm.fiveChecklist.items,
	preRestrictions: Wm.preRestrictions.items,
	ninetyDayPlan: Wm.preNinetyDayManagement.items,
	rejectionReasons: Gm.rejectionReasons,
	planQuestions: Km.industryQuestions,
	planCoreQuestions: Km.coreQuestions,
	scriptGroups: qm.scriptGroups,
	upsells: Jm.upsells,
	upsellRules: Ym.rules,
	contractNotices: Xm.preContractNotices,
	fieldReviewChecklist: Zm.preReviewChecklist,
	requiredDocuments: [
		"사업자등록증",
		"부가세과세표준증명",
		"재무제표 또는 손익자료",
		"4대보험 가입자명부",
		"국세/지방세 납세증명서",
		"신용정보 확인 관련 자료",
		"임대차계약서 또는 사업장 자료",
		"자금 사용 계획 자료"
	]
}, U_ = H_.requiredDocuments, W_ = {
	제조업: "제조",
	기술력: "기술",
	특허: "특허",
	연구소: "연구소",
	벤처: "벤처",
	청년대표: "청년",
	고용증가: "고용",
	수출: "수출"
};
function G_(e) {
	let t = String(e ?? "").toLowerCase(), n = (...e) => e.some((e) => t.includes(e.toLowerCase())), r = (...e) => e.some((e) => RegExp(`(^|[^a-z0-9])${e}([^a-z0-9]|$)`).test(t));
	return n("부동산") ? "건설/기타" : n("제조", "공장", "가공", "생산", "금형", "주조", "도금") || r("oem", "odm") ? "제조" : n("임대", "렌탈", "대여") ? "서비스" : n("설계", "엔지니어링") && !n("시공", "공사", "건설", "인테리어") ? "IT/지식서비스" : n("배달대행", "배달 대행", "퀵서비스", "대리운전", "택배", "화물", "운송", "물류") ? "서비스" : n("전자상거래", "통신판매", "온라인쇼핑", "온라인 쇼핑", "스마트스토어", "오픈마켓") ? "도소매" : n("음식", "외식", "식당", "카페", "요식", "한식", "분식", "주점", "베이커리", "치킨", "배달", "프랜차이즈") ? "음식/외식" : n("도소매", "도매", "소매", "판매", "유통", "쇼핑몰", "무역", "상사") || /(^|[^스])마트/.test(t) ? "도소매" : _a(e)[0] === "ict" ? "IT/지식서비스" : n("부품", "금속", "기계", "섬유", "화학", "전자") ? "제조" : n("소프트", "아이티", "앱", "플랫폼", "개발", "소프트웨어", "지식", "콘텐츠", "바이오", "테크", "스타트업", "게임", "데이터") || r("it", "ai", "app", "sw", "saas") ? "IT/지식서비스" : n("커머스", "온라인", "화장품", "중고차", "식자재") ? "도소매" : n("건설", "인테리어", "시공", "토목", "전기공사", "설비공사", "건축", "농업") ? "건설/기타" : n("미용", "헤어", "서비스", "교육", "학원", "병원", "의료", "숙박", "용역", "컨설", "청소", "세탁", "정비", "광고", "왁싱", "네일", "피부", "애견") || r("hair", "salon", "nail", "beauty") ? "서비스" : "건설/기타";
}
var K_ = {
	제조: "제조",
	도소매: "도소매",
	음식점·카페: "음식/외식",
	서비스: "서비스",
	건설·인테리어: "건설/기타",
	IT·플랫폼: "IT/지식서비스"
};
function q_(e) {
	return (e.actualBusiness ? K_[e.actualBusiness] : void 0) ?? G_(e.industry);
}
function J_(e) {
	let t = e ?? {}, n = (e) => typeof e == "string" ? e : "";
	return {
		...t,
		companyName: n(t.companyName),
		industry: n(t.industry),
		memo: n(t.memo),
		businessType: t.businessType ?? "개인사업자",
		years: t.years ?? "1~3년",
		revenue: t.revenue ?? "1~5억",
		employees: t.employees ?? "1~4명",
		credit: t.credit ?? "알 수 없음",
		purpose: t.purpose ?? "운전자금",
		strengths: Array.isArray(t.strengths) ? t.strengths.filter((e) => typeof e == "string") : [],
		bonusItems: Array.isArray(t.bonusItems) ? t.bonusItems.filter((e) => typeof e == "string") : []
	};
}
var Y_ = {
	"1억 미만": .5,
	"1~3억": 2,
	"3~5억": 4,
	"5~10억": 7.5,
	"10~30억": 20,
	"30억 이상": 40
}, X_ = {
	"1억 미만": .5,
	"1~5억": 3,
	"5~10억": 7.5,
	"10~30억": 20,
	"30억 이상": 40
};
function Z_(e) {
	return e < 1 ? Rm.indexOf("1억 미만") : e < 5 ? Rm.indexOf("1~5억") : e < 10 ? Rm.indexOf("5~10억") : e < 30 ? Rm.indexOf("10~30억") : Rm.indexOf("30억 이상");
}
var Q_ = {
	"특허 보유": "특허",
	"기업부설연구소 보유": "연구소",
	벤처기업: "벤처",
	이노비즈: "이노비즈",
	메인비즈: "메인비즈",
	"수출 실적": "수출",
	"정부 R&D 성공": "R&D",
	"만39세 이하 청년기업": "청년"
};
function $_(e) {
	let t = J_(e), n = q_(t), r = (e) => t.strengths.includes(e), i = (t.bonusItems ?? []).filter((e) => e !== "없음"), a = Array.from(/* @__PURE__ */ new Set([...t.strengths.filter((e) => e !== "없음").map((e) => W_[e]).filter(Boolean), ...i.map((e) => Q_[e]).filter(Boolean)])), o = t.credit === "알 수 없음" ? -1 : Bm.indexOf(t.credit) === 0 ? 3 : t.credit === "보통" ? 2 : t.credit === "낮음" ? 1 : 2, s = [n], c = {
		운전자금: "운전자금",
		시설자금: "시설자금",
		창업자금: "창업초기",
		저신용자금: "저신용",
		긴급자금: "긴급자금"
	};
	c[t.purpose] && s.push(c[t.purpose]), t.credit === "낮음" && s.push("저신용"), r("청년대표") && s.push("청년"), r("수출") && s.push("수출"), r("고용증가") && s.push("고용"), r("제조업") && s.push("제조");
	let l = (t.lastYearRevenue && t.lastYearRevenue !== "미확인" ? Y_[t.lastYearRevenue] : void 0) ?? X_[t.revenue] ?? 3, u = t.creditBand ?? "미확인", d = u === "600점 미만" || t.debtRelief === "회생" || t.debtRelief === "파산", f = d || t.credit === "낮음" || u === "600점대" || t.recentDelinquency === "있음" || t.debtRelief === "신용회복", p = !f && (t.credit === "우수" || u === "900점 이상" || u === "800점대"), m = t.secondFinance === "많음", h = t.secondFinance === "일부 있음", g = t.taxArrears === "있음" || t.insuranceArrears === "있음", _ = t.existingDebtLevel === "매출 대비 높음" || t.existingDebtLevel === "매출 초과", v = t.revenueTrend3y === "증가" || t.thisYearTrend === "전년보다 증가", y = t.fundingSize === "3천 이하" && t.purpose === "운전자금", b = t.purpose === "시설자금" || t.facilityUse !== void 0 && t.facilityUse !== "해당없음", x = i.some((e) => [
		"벤처기업",
		"이노비즈",
		"메인비즈",
		"여성기업",
		"사회적기업"
	].includes(e)), S = t.ceoCareer === "1년 미만" || t.ceoCareer === "1~3년";
	return f && s.push("저신용"), (m || h) && s.push("2금융권"), m && s.push("카드론"), v && s.push("매출성장"), _ && s.push("기대출과다"), t.workingCapitalUse === "고금리 대환" && s.push("고금리대환"), (t.ceoAge === "만 39세 이하" || i.includes("만39세 이하 청년기업")) && s.push("청년"), {
		input: t,
		industryCategory: n,
		companyName: t.companyName || "고객사",
		isCorp: t.businessType === "법인사업자",
		hasStrength: r,
		hasTech: r("기술력") || r("특허") || r("연구소") || r("벤처") || i.some((e) => [
			"특허 보유",
			"기업부설연구소 보유",
			"벤처기업",
			"정부 R&D 성공",
			"연구개발비 비중 5% 이상"
		].includes(e)),
		hasPatent: r("특허") || i.includes("특허 보유"),
		hasLab: r("연구소") || i.includes("기업부설연구소 보유"),
		hasVenture: r("벤처") || i.includes("벤처기업"),
		hasManufacturing: r("제조업") || t.actualBusiness === "제조" || n === "제조",
		isYouth: r("청년대표") || t.ceoAge === "만 39세 이하" || i.includes("만39세 이하 청년기업"),
		hasEmploymentGrowth: r("고용증가") || t.hiringPlan === "있음" || t.youthEmployment === "있음" || t.youthEmployment === "예정",
		hasExport: r("수출") || i.includes("수출 실적"),
		strengthKeywords: a,
		yearsIdx: Lm.indexOf(t.years),
		revenueIdx: Z_(l),
		employeesIdx: zm.indexOf(t.employees),
		creditIdx: o,
		tags: Array.from(new Set(s)),
		revenueEok: l,
		lowCredit: f,
		veryLowCredit: d,
		highCredit: p,
		heavySecondFinance: m,
		someSecondFinance: h,
		taxBlocked: g,
		debtHeavy: _,
		growth: v,
		smallFundOnly: y,
		facilityIntent: b,
		hasCerts: x,
		bonusCount: i.length,
		shortCareer: S,
		hasMajorClients: t.majorClients === "있음"
	};
}
function ev(e) {
	let { recommendations: t } = Dg(yh(e), H_);
	return Sh(e, t.reduce((e, t) => e + t.score, 0) / (t.length || 1));
}
function tv(e) {
	return C_($_(J_(e)), Infinity).map((e) => e.name);
}
function nv(e) {
	let t = $_(J_(e)), { recommendations: n, deprioritized: r } = Dg(t, H_), i = n[0]?.name ?? "신용보증기금", a = n[1]?.name, o = ev(t), s = o.level === "낮음", c = lh(t, H_, i), l = kg(t, H_), u = qg(i), d = b_(t.industryCategory), f = N_(t, n.map((e) => e.name)), p = jg(t, n, c, l, H_, o) + (f.length > 0 ? ` ${f[0]}` : "") + ` 사업계획서에서는 ${u.emphasis}`, m = Fg(t, i, H_), h = Rg(t, l, H_, o), { documentMessage: g, followUpMessage: _ } = Ig(t, i, H_, o), v = Bg(t, H_), y = Wg(t, i, l), b = a_(t), x = Yg(t), S = t_(t, u, d), C = p_(t, i), w = v_(t), T = C_(t).map((e) => {
		let t = Im(e.level, o.level);
		if (t === e.level) return e;
		let n = o.firstFix ? `먼저: ${o.firstFix}` : "첫 줄 판정 먼저 확인";
		return {
			...e,
			level: t,
			cautions: [n, ...e.cautions].slice(0, 2)
		};
	}), E = j_(i), D = M_(i), O = Zg(t.industryCategory), k = F_(t.industryCategory), A = R_(i), j = V_(t), ee = N_(t, n.map((e) => e.name)), te = x.weakPoints.slice(0, 2).map((e) => e.split(":")[0]), ne = j.filter((e) => w.some((t) => t.label === e.label && t.status === "요청 필요")).slice(0, 2).map((e) => e.label), re = ne.length > 0 ? ` 현재 자료 기준으로는 ${P(ne.map((e, t) => t < ne.length - 1 ? P(e, "과/와") : e).join(" "), "이/가")} 가장 중요합니다.` : "", M = (s && o.firstFix ? `지금은 사업계획서보다 이것이 먼저입니다: ${o.firstFix} (${o.reasons[0] ?? "진행 어려움"}). ` : "") + (x.total < 70 ? `이 업체는 사업계획서의 완성도가 승인 여부를 크게 좌우할 가능성이 있습니다. 특히 ${te.length > 0 ? te.join("·") : "매출 증가 논리"} 부분을 강하게 보완하면 승인 가능성이 눈에 띄게 올라갑니다.${re} ${u.emphasis}` : `사업계획 기본기는 갖춰져 있습니다(완성도 ${x.total}점). 이제 ${A.focus.slice(0, 2).map((e) => e.label.split(" ")[0]).join("·")} 중심으로 숫자를 다듬고, 증빙을 눈으로 보여줄 준비를 하면 됩니다.${re}`), ie = o.score, ae = Gg(t, n, c), oe = o.blocked === "체납" ? "체납 해소 후 다시 진단 — 그 전에는 기관 접수 보류" : o.blocked === "제외 업종" ? "정책자금 대상 업종인지 먼저 확인(★) — 확인 전에는 접수 보류" : s ? `먼저 ${o.firstFix ?? "걸리는 문제 정리"} → 다시 진단 — 그 전에는 접수 보류` : t.lowCredit ? `저신용 대응 상품(${i}) 소액부터 단계적으로 접근` : t.hasTech ? `기술 강점을 앞세워 ${i} 중심으로 준비${a ? `, ${a} 병행` : ""}` : `${i} 중심으로 서류부터 완비해 한도 극대화${a ? ` (백업: ${a})` : ""}`, se = o.blocked === "체납" ? "체납 완납 → 완납증명(납세증명서) 받기 → 다시 진단 (기관 상담은 그 뒤)" : o.blocked === "제외 업종" ? "사업자등록 업종 코드 확인 → 정책자금 대상인지 확인(★) → 다시 진단" : s ? `${o.firstFix ?? "걸리는 문제 정리"} → 다시 진단 (기관 상담은 그 뒤)` : t.lowCredit ? `${i} 기준 서류 요청 오늘 발송 → 저신용 대응 상품 병행 검토` : o.level === "보통" && o.firstFix ? `${o.firstFix} → ${i} 기준 서류 요청` : `${i} 기준 서류 요청 오늘 발송 → 1순위 기관 상담 일정 예약`;
	return {
		companyName: t.companyName,
		overallScore: ie,
		topAgency: i,
		nextAction: se,
		summary: {
			score: ie,
			topAgency: i,
			coreStrategy: oe,
			biggestRisk: l.factors[0] ?? "현재 입력으로는 큰 위험 요소가 보이지 않습니다."
		},
		coachInsight: h,
		agencies: n,
		coach: m,
		documents: U_,
		cases: c,
		upsells: v,
		documentMessage: g,
		followUpMessage: _,
		reasoning: p,
		risk: l,
		confidence: ae,
		roadmap: y,
		industryCategory: t.industryCategory,
		deprioritized: r,
		planQuestions: b,
		planScore: x,
		planDraft: S,
		reviewSim: C,
		documentChecks: w,
		growthKeywords: d.keywords,
		coachMessage: M,
		likelihoodLevel: Pm(ie),
		specialTracks: T,
		kosme: Fh(t),
		semas: og(t),
		headline: o,
		planStrategy: E,
		planLogic: D,
		storyPack: O,
		growthLogic: k,
		reviewFocus: A,
		documentPriority: j,
		agencyComparison: ee
	};
}
//#endregion
//#region src/tools/policyFunding/diagnosis.ts
function rv(e) {
	return nv(e);
}
var iv = {
	companyName: "",
	industry: "",
	businessType: "개인사업자",
	years: "1~3년",
	revenue: "1~5억",
	employees: "1~4명",
	credit: "보통",
	purpose: "운전자금",
	strengths: [],
	memo: "",
	ceoCareer: "미확인",
	ceoAge: "미확인",
	premises: "미확인",
	actualBusiness: "기타",
	revenueTrend3y: "미확인",
	lastYearRevenue: "미확인",
	thisYearTrend: "미확인",
	netProfit: "미확인",
	creditBand: "미확인",
	recentDelinquency: "미확인",
	debtRelief: "미확인",
	taxArrears: "미확인",
	insuranceArrears: "미확인",
	existingDebtLevel: "미확인",
	secondFinance: "미확인",
	workingCapitalUse: "해당없음",
	facilityUse: "해당없음",
	fundingSize: "미확인",
	selfFunding: "미확인",
	hiringPlan: "미확인",
	youthEmployment: "미확인",
	familyStaff: "미확인",
	bonusItems: [],
	fundUseClarity: "미확인",
	growthPlan: "미확인",
	majorClients: "미확인",
	assetEvidence: "미확인",
	bizPlanReadiness: "미확인",
	techClarity: "미확인",
	quoteReady: "미확인",
	productivityEvidence: "미확인",
	debtRatioStatus: "미확인",
	interestCoverage: "미확인",
	leaseReady: "미확인",
	salesEvidenceReady: "미확인"
};
//#endregion
//#region src/tools/policyFunding/clientInput.ts
function av(e) {
	return e === null ? null : e < 1 ? "1년 미만" : e < 3 ? "1~3년" : e < 7 ? "3~7년" : "7년 이상";
}
function ov(e) {
	return e === null ? null : e <= 0 ? "0명" : e <= 4 ? "1~4명" : e <= 9 ? "5~9명" : "10명 이상";
}
function sv(e) {
	let t = e / 1e8;
	return t < 1 ? "1억 미만" : t < 5 ? "1~5억" : t < 10 ? "5~10억" : t < 30 ? "10~30억" : "30억 이상";
}
function cv(e) {
	let t = e / 1e8;
	return t < 1 ? "1억 미만" : t < 3 ? "1~3억" : t < 5 ? "3~5억" : t < 10 ? "5~10억" : t < 30 ? "10~30억" : "30억 이상";
}
function lv(e) {
	return e === null ? null : e <= 39 ? "만 39세 이하" : e <= 49 ? "40~49세" : "50세 이상";
}
function uv(e) {
	let t = {
		...iv,
		companyName: e.companyName
	}, n = [], r = [], i = [];
	e.industryText ? (t.industry = e.industryText, n.push("업종")) : r.push("업종"), e.businessType === "corporation" && (t.businessType = "법인사업자");
	let a = av(e.years);
	a ? (t.years = a, n.push("업력")) : r.push("설립일");
	let o = ov(e.employeeCount);
	o ? (t.employees = o, n.push("직원 수")) : (i.push("직원 수"), t.employeesAssumed = t.employees);
	let s = e.revenue && !e.revenue.estimated ? e.revenue.won : null;
	s === null ? r.push("매출") : (t.revenue = sv(s), t.lastYearRevenue = cv(s), n.push("매출"));
	let c = e.netIncome && !e.netIncome.estimated ? e.netIncome.won : null;
	c !== null && (t.netProfit = c > 0 ? "흑자" : c < 0 ? "적자" : "손익분기", n.push("순이익"));
	let l = lv(e.representativeAge);
	return l && (t.ceoAge = l, n.push("대표 나이")), {
		input: t,
		filled: n,
		missing: r,
		assumed: i
	};
}
var dv = {
	높음: 3,
	보통: 2,
	낮음: 1
}, fv = "만39세 이하 청년기업", pv = /^(\d{4})-(\d{2})-(\d{2})$/, mv = (e) => {
	let t = pv.exec(e);
	if (!t) return null;
	let n = new Date(Number(t[1]), Number(t[2]) - 1, Number(t[3]));
	return Number.isNaN(n.getTime()) ? null : n;
}, hv = (e) => `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-${String(e.getDate()).padStart(2, "0")}`, gv = (e, t) => new Date(e.getFullYear(), e.getMonth(), e.getDate() + t), _v = (e, t) => Math.round((Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) - Date.UTC(e.getFullYear(), e.getMonth(), e.getDate())) / 864e5);
function vv(e, t, n) {
	let r = n(e), i = (e) => n(e) !== r && n(gv(e, -1)) === r, a = i(t) ? t : null;
	for (let e = -3; !a && e <= 3; e++) i(gv(t, e)) && (a = gv(t, e));
	if (!a) return "";
	let o = _v(e, a);
	return o >= 1 && o <= 180 ? hv(a) : "";
}
var yv = go, bv = (e) => e.likelihoodLevel ?? e.headline?.level ?? "보통";
function xv(e, t) {
	let n = new Set(tv(t)), r = [...new Set((e.specialTracks ?? []).map((e) => e.name).filter((e) => !n.has(e)))], i = bv(e), a = bv(rv(t));
	return {
		lost: r,
		drop: dv[a] < dv[i] ? `${i} → ${a}` : ""
	};
}
function Sv(e, t, n) {
	let r = t.slice(0, 2).join(" · ");
	return r ? {
		card: `${e} — 그 뒤엔 ${r} 후보에서 빠져요`,
		why: `${e} — 그 전에 ${r} 볼 때`
	} : {
		card: `${e} — 그 뒤엔 진행 가능성 ${n}`,
		why: `${e} — 그 전에 정책자금 볼 때`
	};
}
function Cv(e, t, n, r, i = {}) {
	let a = mv(r);
	if (!a) return null;
	let o = [], s = av(Ia(n.establishedAt, a)), c = mv(n.establishedAt), l = s === "1년 미만" ? 1 : s === "1~3년" ? 3 : s === "3~7년" ? 7 : 0;
	if (i.years !== !1 && c && l && e.years === s) {
		let i = vv(a, new Date(c.getFullYear() + l, c.getMonth(), c.getDate()), (e) => av(Ia(n.establishedAt, e))), s = i ? av(Ia(n.establishedAt, mv(i))) : null;
		if (i && s) {
			let n = xv(t, {
				...e,
				years: s
			}), a = `업력 ${l}년`;
			(n.lost.length || n.drop) && o.push({
				on: i,
				what: a,
				...n,
				...Sv(`${yv(i, r)} ${a}`, n.lost, n.drop),
				customer: `${_o(i)} ${a}이 되기 전에`
			});
		}
	}
	let u = lv(La(n.representativeBirth, a)), d = mv(n.representativeBirth);
	if (i.age !== !1 && d && u === "만 39세 이하" && e.ceoAge === u) {
		let r = vv(a, new Date(d.getFullYear() + 40, d.getMonth(), d.getDate()), (e) => lv(La(n.representativeBirth, e)));
		if (r) {
			let n = xv(t, {
				...e,
				ceoAge: "40~49세",
				bonusItems: (e.bonusItems ?? []).filter((e) => e !== fv)
			}), i = "대표님 만 40세";
			(n.lost.length || n.drop) && o.push({
				on: r,
				what: i,
				...n,
				...Sv(`반년 안에 ${i}`, n.lost, n.drop),
				customer: ""
			});
		}
	}
	return o.sort((e, t) => e.on.localeCompare(t.on))[0] ?? null;
}
//#endregion
//#region src/tools/policyFunding/lib/applyDay.ts
function wv(e, t) {
	let n = Ih(t) ? Bh(e.address) : null;
	if (!n || t >= n.from) return e;
	let r = /* @__PURE__ */ new Date(`${n.from}T00:00:00`);
	return {
		...e,
		years: Ia(e.establishedAt, r),
		representativeAge: La(e.representativeBirth, r)
	};
}
//#endregion
//#region src/tools/policyFunding/lib/clientSaved.ts
var Tv = "axmvp.tools.policyFunding", Ev = (e) => e ? `${Tv}.${e}` : Ka(Tv), Dv = (e) => `${Ev(e)}:touched`;
function Ov(e) {
	try {
		let t = localStorage.getItem(Dv(e)), n = t ? JSON.parse(t) : [];
		return new Set(Array.isArray(n) ? n.filter((e) => typeof e == "string") : []);
	} catch {
		return /* @__PURE__ */ new Set();
	}
}
function kv(e) {
	try {
		let t = localStorage.getItem(Ev(e)), n = t ? JSON.parse(t) : null;
		return n && typeof n == "object" && !Array.isArray(n) ? n : null;
	} catch {
		return null;
	}
}
var Av = (e) => `${Ev(e)}:at`;
function jv(e) {
	try {
		return localStorage.getItem(Av(e));
	} catch {
		return null;
	}
}
function Mv(e, t, n) {
	let r = wv(t, n.today), i = [], a = n.touched, o = { ...e }, s = (e) => !a.has(e);
	!o.companyName && r.companyName && (o.companyName = r.companyName, i.push("업체명")), !o.industry && r.industryText && (o.industry = r.industryText, i.push("업종")), s("businessType") && o.businessType === iv.businessType && r.businessType === "corporation" && (o.businessType = "법인사업자", i.push("사업자 유형"));
	let c = av(r.years);
	s("years") && o.years === iv.years && c && (o.years = c, i.push("업력"));
	let l = ov(r.employeeCount);
	s("employees") && o.employees === iv.employees && l && (o.employees = l, i.push("직원 수")), !l && s("employees") && o.employees === iv.employees ? o.employeesAssumed = o.employees : delete o.employeesAssumed;
	let u = r.revenue && !r.revenue.estimated ? r.revenue.won : null;
	if (u !== null) {
		let e = sv(u);
		s("revenue") && o.revenue === iv.revenue && e !== o.revenue && (o.revenue = e, i.push("매출 규모")), (o.lastYearRevenue ?? "미확인") === "미확인" && (o.lastYearRevenue = cv(u), i.push(`작년 매출${r.revenue?.asOf ? `(${r.revenue.asOf})` : ""}`));
	}
	let d = r.netIncome && !r.netIncome.estimated ? r.netIncome.won : null;
	d !== null && (o.netProfit ?? "미확인") === "미확인" && (o.netProfit = d > 0 ? "흑자" : d < 0 ? "적자" : "손익분기", i.push("순이익"));
	let f = lv(r.representativeAge);
	if ((o.ceoAge ?? "미확인") === "미확인" && f && (o.ceoAge = f, i.push("대표 나이")), n.record) {
		let e = Rf(n.record, r, n.today), t = (t, n) => {
			let r = e.input[t];
			r && s(t) && (o[t] ?? "미확인") === "미확인" && (o[t] = r, i.push(n));
		};
		for (let t of ["taxArrears", "insuranceArrears"]) s(t) && o[t] === "있음" && e.input[t] !== "있음" && (o[t] = "미확인");
		t("taxArrears", e.input.taxArrears === "있음" ? "밀린 세금 있음(대표님 말씀)" : "세금 체납 없음(납세증명서)"), t("insuranceArrears", e.input.insuranceArrears === "있음" ? "밀린 4대보험료 있음(대표님 말씀)" : "4대보험 체납 없음(완납증명서)"), t("debtRatioStatus", "부채비율 높음(자본잠식)"), e.input.strengths?.length && s("strengths") && e.input.strengths.some((e) => !o.strengths.includes(e)) && (o.strengths = [...o.strengths.filter((t) => t !== "없음" && !e.input.strengths?.includes(t)), ...e.input.strengths], i.push("강점 고용 증가(4대보험 명부)")), t("youthEmployment", "청년 고용 있음(4대보험 명부)"), e.input.creditBand && t("creditBand", `대표 신용 ${e.input.creditBand}(신용점수 조회서)`), e.input.niceScore === void 0 || !s("creditBand") ? delete o.niceScore : o.niceScore = e.input.niceScore, e.input.revenueTrend3y && t("revenueTrend3y", `3년 매출 ${e.input.revenueTrend3y}(매출 추이)`), e.input.thisYearTrend && t("thisYearTrend", `올해 매출 ${e.input.thisYearTrend}(매출 추이)`);
		let a = e.input.haveDocs ?? [];
		a.join() !== (o.haveDocs ?? []).join() && (o.haveDocs = a, a.length && i.push(`준비 서류 ${a.length}가지(서류함)`)), e.input.debtRatioPct === void 0 ? delete o.debtRatioPct : o.debtRatioPct = e.input.debtRatioPct;
		for (let t of [
			"lossTwoYears",
			"lowCoverage3y",
			"over5Years"
		]) e.input[t] === void 0 ? delete o[t] : o[t] = e.input[t];
		t("interestCoverage", "이자보상배수 낮음(재무제표)"), e.input.bonusItems?.length && s("bonusItems") && (o.bonusItems ?? []).filter((e) => e !== "없음").length === 0 && (o.bonusItems = e.input.bonusItems, i.push(`가점(${e.input.bonusItems.join(" · ")})`));
	}
	return {
		next: o,
		filled: i
	};
}
function Nv(e) {
	let t = null;
	for (let n of e?.toolResults ?? []) {
		if (n.toolKey !== "policy-funding") continue;
		let e = n.data;
		!e?.input || typeof e.input != "object" || Array.isArray(e.input) || t && Date.parse(n.createdAt) <= Date.parse(t.at) || (t = {
			input: e.input,
			touched: Array.isArray(e.touched) ? e.touched.filter((e) => typeof e == "string") : [],
			at: n.createdAt
		});
	}
	return t;
}
function Pv(e) {
	let t = kv(e.id), n = jv(e.id), r = Nv(e);
	return t && (!r || n === null || n !== "" && Date.parse(n) >= Date.parse(r.at)) ? {
		input: {
			...iv,
			...t
		},
		touched: Ov(e.id),
		from: "local",
		at: n ?? ""
	} : r ? {
		input: {
			...iv,
			...r.input
		},
		touched: new Set(r.touched),
		from: "record",
		at: r.at
	} : null;
}
//#endregion
//#region src/services/policyInputOf.ts
function Fv(e, t, n) {
	let r = wv(t, n), { input: i, missing: a, assumed: o } = uv(r), s = Rf(e, r, n), c = Pv(e), l = c ? Mv(c.input, r, {
		touched: c.touched,
		record: e,
		today: n
	}).next : null;
	return {
		input: l ?? {
			...i,
			...s.input
		},
		saved: c,
		core: l ? [] : a.filter((e) => e !== "매출"),
		missing: a,
		assumed: o,
		ev: s
	};
}
//#endregion
//#region src/services/fundDay.ts
var Iv = /^\d{4}-\d{2}-\d{2}$/, Lv = (e) => `${Number(e.slice(5, 7))}/${Number(e.slice(8, 10))}`, Rv = (e) => Iv.test(e.applyOpenDate ?? "") ? e.applyOpenDate : "", zv = (e) => Iv.test(e.applyDueDate) ? e.applyDueDate : "";
function Bv(e, t) {
	let n = Rv(e), r = zv(e);
	return r ? t > r ? "" : n && t < n ? `${Lv(n)} ~ ${Lv(r)}` : `${Lv(r)}까지` : n && t < n ? `${Lv(n)}부터` : "";
}
//#endregion
//#region src/services/policyOngoing.ts
var Vv = /자금|융자|대출|보증/, Hv = /지원\s*사업|지원금|보조금|장려금|바우처/, Uv = 864e5, Wv = (e, t) => Math.round((Date.parse(`${t}T00:00:00Z`) - Date.parse(`${e}T00:00:00Z`)) / Uv), Gv = (e) => /^\d{4}-\d{2}-\d{2}/.test(String(e ?? "")) ? String(e).slice(0, 10) : "", Kv = (e, t) => e.slice(0, 4) === t.slice(0, 4) ? `${Number(e.slice(5, 7))}/${Number(e.slice(8, 10))}` : `${e.slice(0, 4)}.${Number(e.slice(5, 7))}.${Number(e.slice(8, 10))}`;
function qv(e, t) {
	let n = (e.fundingApplications ?? []).filter((e) => !!e.fund || !u(e) && Vv.test(e.programName) && !Hv.test(e.programName)), i = (e) => r(e.programName).trim() || "정책자금", a = (e) => !e || Wv(e, t) <= 183, o = n.filter((e) => e.status !== "rejected" && e.status !== "given_up").map((e) => ({
		a: e,
		last: kt(e).at(-1)?.on ?? ""
	})).filter((e) => e.last && Wv(e.last, t) >= 0 && Wv(e.last, t) <= 365).sort((e, t) => t.last.localeCompare(e.last))[0], s = n.filter((e) => !kt(e).length), c = s.find((e) => e.status === "selected" && Gv(e.resultAt) && a(Gv(e.resultAt)));
	if (c) return {
		state: "approved",
		text: `${P(i(c), "이/가")} ${Kv(Gv(c.resultAt), t)} 승인됐어요 — 들어온 뒤에 다음 자금을`,
		customer: `${i(c)} — 승인 뒤 입금까지 챙겨 드립니다`
	};
	let l = s.find((e) => (e.status === "submitted" || e.status === "reviewing") && a(Gv(e.submittedAt)));
	if (l) return {
		state: "waiting",
		text: `${i(l)} 심사 결과를 기다리는 중이에요 — 결과가 나온 뒤에`,
		customer: `${i(l)} — 심사 결과를 기다리고 있습니다`
	};
	let d = s.find((e) => e.status === "preparing" && a(Gv(e.updatedAt)));
	return d ? {
		state: "preparing",
		text: `${P(i(d), "을/를")} 신청 준비하는 중이에요${Bv(d, t) ? ` · 신청 ${Bv(d, t)}` : ""}`,
		customer: `${i(d)} — 신청을 준비하고 있습니다`
	} : o ? {
		state: "paid",
		text: `${Kv(o.last, t)} ${i(o.a)}${o.a.executedAmount ? ` ${P(ae(o.a.executedAmount), "이/가")}` : "이"} 나왔어요 — 더 받을 수 있는 한도 · 기간부터 확인`,
		customer: `${i(o.a)} — ${Kv(o.last, t)}에 받으셨습니다. 더 받을 수 있는지는 확인해 드리겠습니다`
	} : null;
}
//#endregion
//#region src/services/policyApply.ts
var Jv = m_.documents, Yv = {
	bizReg: {
		label: "사업자등록증 사본",
		where: "홈택스 › 사업자등록증 발급(PDF) 또는 사진"
	},
	financial: {
		label: "표준재무제표증명(최근 3년)",
		where: "홈택스 › 민원증명 › 표준재무제표증명(PDF) — 3년치"
	},
	vat: {
		label: "부가가치세 과세표준증명(최근 3년)",
		where: "홈택스 › 민원증명 › 부가가치세 과세표준증명(PDF)"
	},
	taxClear: {
		label: "국세 · 지방세 납세증명서 · 4대보험 완납증명서",
		where: "홈택스(납세증명서) · 위택스(지방세 납세증명서) · 4대사회보험 정보연계센터(완납증명서) — 모두 PDF"
	},
	insuranceList: {
		label: "4대보험 사업장 가입자 명부",
		where: "4대사회보험 정보연계센터(4insure.or.kr) › 사업장 가입자 명부 출력(PDF)"
	},
	bizPlan: {
		label: "사업계획서",
		where: "",
		ours: !0
	},
	quote: {
		label: "설비 견적서",
		where: "사려는 기계 · 설비의 공급업체 견적서"
	},
	machinePhoto: {
		label: "기계 · 설비 사진",
		where: "들여놓을 자리 · 지금 쓰는 설비가 보이게 2~3장"
	},
	factoryPhoto: {
		label: "공장 · 사업장 사진",
		where: "간판 · 내부 · 작업 공간이 보이게 3~4장"
	},
	clientContract: {
		label: "주요 거래처 계약서 · 발주서",
		where: "최근 1년 안 것 2~3건(금액이 보이게)"
	},
	patentCert: {
		label: "특허증(또는 출원서)",
		where: "특허증 사진이나 특허로(patent.go.kr) 등록원부"
	},
	labCert: {
		label: "기업부설연구소 인정서",
		where: "한국산업기술진흥협회 인정서 사본"
	},
	bizCert: {
		label: "보유 인증서(벤처 · 이노비즈 · 메인비즈 등)",
		where: "유효기간이 보이게 사진이나 PDF"
	},
	corpRegistry: {
		label: "법인 등기사항전부증명서",
		where: "인터넷등기소 › 법인 등기사항전부증명서(PDF)"
	},
	shareholders: {
		label: "주주명부",
		where: "회사에 보관 중인 주주명부 — 사진도 됩니다"
	},
	lease: {
		label: "사업장 임대차계약서",
		where: "사본(사진) — 계약 기간 · 임대료가 보이게"
	},
	ownDeed: {
		label: "사업장 건물 등기사항증명서",
		where: "인터넷등기소 › 부동산 등기사항증명서(PDF)"
	},
	adData: {
		label: "광고 성과 자료",
		where: "광고 관리 화면 캡처(쓴 돈 · 매출 · 전환)"
	},
	inventoryData: {
		label: "재고 · 매입 정산 자료",
		where: "최근 6개월 재고 · 매입 정산표"
	},
	exportProof: {
		label: "수출실적증명",
		where: "한국무역협회 수출실적증명 또는 수출신고필증"
	},
	loanStatus: {
		label: "지금 있는 대출 내역",
		where: "은행 · 금액 · 만기를 한 줄씩 적어 주셔도 됩니다"
	},
	idCard: {
		label: "대표자 신분증 사본",
		where: "주민등록번호 뒷자리는 가리고 보내 주세요"
	},
	salesEvidence: {
		label: "최근 매출 증빙",
		where: "카드 매출 · 세금계산서 내역(홈택스) 또는 POS 정산 화면"
	}
}, Xv = (e) => Jv.find((t) => t.label === e)?.key ?? "";
function Zv(e, t = []) {
	let n = [], r = [];
	for (let i of e) {
		if (i.status !== "요청 필요") continue;
		let e = Xv(i.label), a = Yv[e];
		if (!a) {
			n.push({
				label: i.label.replace(/\s*\(.*\)\s*$/, ""),
				where: ""
			});
			continue;
		}
		if (a.ours) {
			r.push(a.label);
			continue;
		}
		e === "taxClear" && t.length ? n.push({
			label: t.join(" · "),
			where: a.where
		}) : n.push({
			label: a.label,
			where: a.where
		});
	}
	return {
		items: n,
		ours: r
	};
}
function Qv(e, t, n) {
	if (!t.items.length) return "";
	let r = vt(e), i = e.companyName.trim(), a = t.items.map((e, t) => [`${t + 1}. ${e.label}`, e.where ? `   - ${e.where}` : ""].filter(Boolean).join("\n")).join("\n");
	return [
		`안녕하세요, ${r}.`,
		"",
		`${i ? `${i} ` : ""}정책자금${n ? `(${n})` : ""} 신청을 준비하려고 합니다.`,
		"아래 서류를 보내 주시면 접수 서류를 바로 맞춰 드리겠습니다.",
		"",
		a,
		...t.ours.length ? ["", `※ ${t.ours.join(" · ")}는 대표님께서 직접 쓰시는 글이라, 들어갈 내용을 저희가 따로 여쭙겠습니다.`] : [],
		"",
		"사진이나 PDF로 보내 주셔도 됩니다. 감사합니다."
	].join("\n");
}
//#endregion
//#region src/tools/startupTax/lib/date.ts
function $v(e) {
	if (!e) return null;
	let t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e.trim());
	if (!t) return null;
	let n = Number(t[1]), r = Number(t[2]), i = Number(t[3]);
	if (r < 1 || r > 12 || i < 1 || i > iy(n, r)) return null;
	let a = new Date(n, r - 1, i);
	return a.setFullYear(n), a;
}
function ey(e) {
	return new Date(e.getFullYear(), e.getMonth(), e.getDate());
}
function ty(e, t) {
	let n = Date.UTC(e.getFullYear(), e.getMonth(), e.getDate()), r = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
	return Math.round((r - n) / 864e5);
}
function ny(e, t = /* @__PURE__ */ new Date()) {
	let n = $v(e);
	if (!n) return null;
	let r = t.getFullYear() - n.getFullYear(), i = t.getMonth() - n.getMonth();
	return (i < 0 || i === 0 && t.getDate() < n.getDate()) && --r, r;
}
function ry(e) {
	return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, "0")}-${String(e.getDate()).padStart(2, "0")}`;
}
function iy(e, t) {
	return new Date(e, t, 0).getDate();
}
//#endregion
//#region src/tools/startupTax/lib/exclusion.ts
function ay(e) {
	switch (e.startupForm) {
		case "conversion": return [{
			title: "개인사업자의 법인전환",
			detail: "거주자가 영위하던 개인사업을 법인으로 전환하여 새 법인을 설립하는 경우, 사업의 동일성이 유지되는 것으로 보아 신규 창업으로 인정되지 않을 가능성이 큽니다.",
			exception: "다만 전환 시점·자산 승계 범위·업종 변경 여부 등에 따라 판단이 달라질 수 있어, 전환 구조를 확인한 뒤 적용 여부를 검토할 필요가 있습니다."
		}];
		case "acquisition": return [{
			title: "기존 사업의 양수",
			detail: "종전 사업자로부터 사업을 승계하거나, 종전 사업에 사용되던 자산을 인수·매입하여 같은 종류의 사업을 하는 경우는 창업에서 제외될 가능성이 높습니다.",
			exception: "양수한 자산의 비중, 종전 사업과의 동종 여부, 사업장·거래처 승계 여부 등에 따라 결론이 달라질 수 있어 거래 내역 확인이 필요합니다."
		}];
		case "reopen_same": return [{
			title: "폐업 후 동종업 재창업",
			detail: "폐업 후 사업을 다시 개시하여 폐업 전과 같은 종류의 사업을 영위하는 경우, 사업의 단순 재개로 보아 창업으로 인정되지 않을 가능성이 있습니다.",
			exception: "폐업과 재개시 사이의 기간, 업종 동일성, 사업 규모·형태 변경 여부 등에 따라 달라질 수 있어 구체적 사실관계 확인이 필요합니다."
		}];
		case "succession": return [{
			title: "특수관계인 사업 승계",
			detail: "가족 등 특수관계인이 영위하던 사업을 승계받는 경우, 사업의 실질적 이전으로 보아 창업으로 인정되지 않을 가능성이 매우 높습니다.",
			exception: "증여·상속·양수 등 승계 형태와 종전 사업과의 동종 여부에 따라 판단이 달라질 수 있으나, 일반적으로 창업감면 적용은 어렵다고 보고 접근하는 것이 안전합니다."
		}];
		case "unknown": return [{
			title: "창업 형태 미확인",
			detail: "창업 형태가 확인되지 않아 법인전환·사업양수·동종 재창업·특수관계인 승계 등 제외사유 해당 여부를 판단할 수 없습니다.",
			exception: "실제 사업 개시 경위(신규/전환/양수/승계)를 먼저 확인해야 창업 인정 여부를 판단할 수 있습니다."
		}];
		default: return [];
	}
}
//#endregion
//#region src/tools/startupTax/lib/youth.ts
function oy(e, t = e) {
	let n, r;
	e === null ? (n = null, r = "생년월일과 창업일을 입력하면 조특법 청년(창업 당시 만 15~34세) 해당 여부를 확인할 수 있습니다.") : e >= 15 && e <= 34 ? (n = !0, r = `창업 당시 만 ${e}세로 조특법상 청년 요건에 해당할 수 있습니다.`) : e >= 35 && e <= 40 ? (n = null, r = `창업 당시 만 ${e}세 — 병역 기간(최대 6년)을 빼야 청년인지 알 수 있어 확인이 필요합니다. 확인 전에는 청년으로 보지 않고 판정했습니다.`) : (n = !1, r = `창업 당시 만 ${e}세로 조특법 청년 요건에는 해당하지 않습니다. (병역 차감 포함)`);
	let i, a;
	return t === null ? (i = null, a = "생년월일을 입력하면 창업지원법 청년(만 39세 이하) 해당 여부를 확인할 수 있습니다.") : t <= 39 ? (i = !0, a = "만 39세 이하로 창업지원법상 청년 요건에 해당할 수 있습니다.") : (i = !1, a = "만 39세를 초과하여 창업지원법 청년 요건에는 해당하지 않습니다."), {
		age: e,
		ageNow: t,
		taxLaw: n,
		taxLawNote: r,
		startupLaw: i,
		startupLawNote: a
	};
}
//#endregion
//#region src/tools/startupTax/lib/lineage.ts
var sy = [
	"conversion",
	"acquisition",
	"succession"
];
function cy(e, t) {
	let n = $v(e);
	if (!n) return null;
	let r = ey(t);
	if (n.getTime() > r.getTime()) return null;
	let i = r.getFullYear() - n.getFullYear(), a = (e) => new Date(n.getFullYear() + e, n.getMonth(), n.getDate());
	a(i).getTime() > r.getTime() && --i;
	let o = ty(a(i), a(i + 1)), s = o > 0 ? ty(a(i), r) / o : 0;
	return i + s;
}
function ly(e) {
	let t = $v(e);
	return t ? t.getFullYear() + 5 - 1 : null;
}
function uy(e, t = /* @__PURE__ */ new Date()) {
	let n = e.advanced.originalStartDate, r = sy.includes(e.startupForm), i = $v(n) !== null, a = r && !i, o = r && i ? n : e.startupDate, s;
	s = r && i ? "법인전환·양수·승계 유형으로 창업일이 기존 사업 최초 개시일로 승계됩니다. 업력과 감면 잔여기간은 그 날짜를 기준으로 판단합니다." : r ? "창업일이 기존 사업 최초 개시일로 승계되는 유형입니다. 기존 개인사업 최초 개시일을 입력하면 업력·감면 잔여기간을 계산할 수 있습니다." : "신규 창업으로 입력한 창업일을 기준으로 판단합니다.";
	let c = a || !o ? null : cy(o, t), l = c === null ? null : c <= 7, u = c === null ? null : ly(o), d = u === null ? null : Math.max(0, u - t.getFullYear() + 1);
	return {
		inherited: r,
		effectiveStartDate: o || "",
		effectiveStartLabel: s,
		businessAgeYears: c,
		within7Years: l,
		taxLastYear: u,
		taxRemainingYears: d,
		hasTaxRemaining: d === null ? null : d > 0,
		needsOriginalDate: a
	};
}
function dy(e) {
	if (e === null) return "-";
	let t = Math.floor(e), n = Math.floor((e - t) * 12 + 1e-9);
	return n === 0 ? `${t}년` : `${t}년 ${n}개월`;
}
function fy(e) {
	let { taxLastYear: t, taxRemainingYears: n } = e;
	return t === null || n === null ? "-" : n <= 0 ? `${t}년 과세연도로 끝남` : n === 1 ? `올해(${t}년)가 마지막 과세연도` : `${t}년 과세연도까지 (올해 포함 ${n}개)`;
}
//#endregion
//#region src/tools/startupTax/lib/frameworks.ts
var py = [
	"bad",
	"conditional",
	"caution",
	"good"
];
function my(e, t) {
	let n = py.indexOf(e);
	return py[Math.max(0, n - t)];
}
function hy(e, t) {
	return py.indexOf(e) <= py.indexOf(t) ? e : t;
}
function gy(e) {
	if (!e) return null;
	let t = Number(e);
	return Number.isNaN(t) ? null : t;
}
var _y = {
	good: "현재 정보 기준 적용 가능성이 높아 보입니다.",
	caution: "가능성은 있으나 핵심 항목 확인이 필요합니다.",
	conditional: "조건에 따라 결과가 크게 달라질 수 있습니다.",
	bad: "현재 정보 기준 적용이 어려워 보입니다."
};
function vy(e) {
	return e === "good" ? "good" : e === "bad" ? "bad" : "caution";
}
var yy = "업종 확인 필요 — 주업종 코드가 조특법 제6조 대상 업종인지 확인이 필요합니다.";
function by(e, t, n, r, i) {
	let a = e.advanced, o = t?.verdict ?? "conditional", s = [], c = ["주업종 코드가 조특법 제6조 대상 업종인지 확인이 필요합니다.", "최초로 소득이 발생한 과세연도 기준으로 감면 기간이 산정됩니다."];
	switch (e.startupForm) {
		case "conversion":
			s.push("개인사업자의 법인전환은 새로운 창업으로 보지 않아, 법인 설립일 기준으로 감면이 새로 시작되지 않습니다.");
			break;
		case "acquisition":
			s.push("기존 사업 양수는 창업 제외 대상이 될 수 있습니다.");
			break;
		case "reopen_same":
			o = "bad", s.push("폐업 후 같은 업종 재개업은 조특법상 창업으로 보지 않습니다(§6⑩). 창업지원법의 폐업 3년 규칙과 다릅니다.");
			break;
		case "succession":
			s.push("특수관계인 사업 승계는 창업으로 인정되지 않을 가능성이 높습니다.");
			break;
	}
	r.inherited ? r.needsOriginalDate ? (o = hy(o, "conditional"), s.push("기존 사업 최초 개시일이 확인되어야 감면 잔여기간(최초 창업일부터 5년) 승계 여부를 판단할 수 있습니다."), c.push("기존 개인사업 최초 개시일(사업자등록일)을 확인해 주세요.")) : r.hasTaxRemaining === !0 ? (o = hy(o, "caution"), s.push(`기존 창업일 기준 업력 ${dy(r.businessAgeYears)} — 감면 기간 ${fy(r)}. 승계 적용을 검토할 수 있습니다.`), c.push("기존 개인사업 창업 당시 감면 요건(업종·지역·창업 인정)을 충족했는지 확인이 필요합니다.")) : r.hasTaxRemaining === !1 && (o = "bad", s.push(`기존 창업일 기준 업력 ${dy(r.businessAgeYears)} — 창업중소기업 세액감면 기간(5개 과세연도, ${fy(r)})이 이미 지났을 가능성이 높습니다.`)) : r.hasTaxRemaining === !1 ? (o = "bad", s.push(`창업일 기준 감면 기간(5개 과세연도, ${fy(r)})이 지났을 가능성이 높습니다.`)) : r.taxRemainingYears === 1 && (o = hy(o, "caution"), s.push(`감면 기간 — ${fy(r)}일 수 있습니다.`)), s.push(...i);
	let l = 0, u = gy(a.assetTakeoverRatio);
	u !== null && u > 30 && (s.push(`기존 자산 인수 ${u}% — 30% 초과 시 사업확장·승계로 보아 창업 제외 가능성이 있습니다.`), r.inherited || (l += 1));
	let d = [
		a.sameAddress === "yes",
		a.reuseIdentity === "yes",
		a.employeeMoved === "yes"
	].filter(Boolean).length;
	d >= 1 && (s.push("기존 사업장 주소·거래처·상호·인력의 연속성은 사업 동일성(창업 부정) 쟁점이 됩니다."), d >= 2 && !r.inherited && (l += 1)), a.prevIndustryRelation === "same" && (s.push(r.inherited ? "기존 사업과 동종이므로 별도 신규창업이 아니라 기존 창업의 연속(승계)으로 판단됩니다. (조특법상 동종 판단)" : "기존 사업과 동종 영위는 사업확장·재개업으로 보일 수 있습니다. (조특법상 동종 판단)"), r.inherited || (l += 1)), o = my(o, Math.min(l, 2));
	let f = Sa(e.industry)?.note ?? yy;
	c.unshift(f);
	let p = [{
		tone: vy(o),
		text: o === "bad" ? "법인세·소득세 감면 적용이 어려울 수 있습니다." : o === "good" ? "법인세·소득세 감면 검토 대상입니다." : r.inherited ? "신규 감면이 아니라 기존 창업일 기준 잔여 감면기간 승계를 검토해야 합니다." : "법인세·소득세 감면 가능성 있으나 제한 검토가 필요합니다."
	}];
	return {
		key: "taxLaw",
		title: "조특법 기준 (세액감면)",
		subtitle: "법인세 / 소득세 감면 — 창업중소기업 세액감면(조특법 §6)",
		verdict: o,
		conclusion: _y[o],
		points: p,
		risks: s,
		checkPoints: c,
		note: `청년이 아니어도 일반 창업중소기업 세액감면(감면율 축소) 대상이 될 수 있습니다. 청년은 감면율 우대(청년창업중소기업) 요건입니다 — ${n.taxLawNote} · 동종 업종 판단 기준은 창업지원법과 다를 수 있습니다.`
	};
}
function xy(e, t, n, r) {
	let i = e.advanced, a = t, o = [], s = ["창업기업 확인은 청년 여부와 무관하며, 업력 7년 이내 중소기업이면서 창업 제외사유에 해당하지 않으면 가능합니다.", "청년(만 39세 이하)은 창업기업 확인의 필수 요건이 아니라 청년전용 정책자금 등 별도 우대 요건입니다."];
	r.inherited ? r.needsOriginalDate ? (a = hy(a, "conditional"), o.push("기존 사업 최초 개시일이 확인되어야 업력 7년 이내(창업기업) 여부를 판단할 수 있습니다."), s.push("기존 개인사업 최초 개시일(사업자등록일)을 확인해 주세요.")) : r.within7Years === !0 ? (a = hy(a, "caution"), o.push(`창업일이 기존 개인사업 최초 개시일로 승계되어 업력 ${dy(r.businessAgeYears)} — 7년 이내이므로 창업기업 지위가 유지될 수 있습니다.`), s.push("기존 개인사업의 최초 창업이 창업 제외사유(승계·양수 등)에 해당하지 않았는지 확인이 필요합니다.")) : r.within7Years === !1 && (a = "bad", o.push(`승계된 창업일 기준 업력 ${dy(r.businessAgeYears)}으로 창업기업 업력 요건(7년 이내)을 초과했을 가능성이 높습니다.`)) : r.within7Years === !1 && (a = "bad", o.push(`업력 ${dy(r.businessAgeYears)}으로 창업기업 업력 요건(7년 이내)을 초과했습니다.`));
	let c = 0, l = gy(i.familyShare);
	l !== null && l > 50 && (o.push(`친족 합산 지분 ${l}% — 50% 초과 시 창업기업 인정에서 제외될 수 있습니다.`), c += 1);
	let u = gy(i.existingCorpExecShare);
	u !== null && u > 50 && (o.push(`기존 법인+임원 합산 지분 ${u}% — 50% 초과 시 창업기업 제외 가능성이 있습니다.`), c += 1), i.isOligopoly === "yes" && (o.push("기존 법인 과점주주가 중복되면 창업기업 인정에서 제외될 수 있습니다."), c += 1), (e.startupForm === "reopen_same" || i.prevIndustryRelation === "same" && !r.inherited) && (o.push("폐업 후 동종 재개업은 폐업 후 3년(부도·파산은 2년) 경과 여부 확인이 필요합니다."), c += 1, s.push("폐업일~재창업일 경과기간(동종 3년 / 부도·파산 2년)을 확인해야 합니다.")), (i.hasExistingCorp === "yes" || i.isExistingExec === "yes") && o.push("기존 법인 보유·임원 등재 여부는 창업기업 독립성 판단에 영향을 줄 수 있습니다."), a = my(a, Math.min(c, 2));
	let d = [{
		tone: vy(a),
		text: a === "bad" ? "창업기업 확인이 어려울 수 있습니다." : a === "good" ? "창업기업 확인 및 정책자금 검토 대상입니다." : r.inherited ? "기존 창업일 승계 기준으로 창업기업 확인 가능성이 있어 최초 창업 유효성 확인이 필요합니다." : "창업기업 확인 가능성 있으나 지분·승계 요건 확인이 필요합니다."
	}];
	return {
		key: "startupLaw",
		title: "창업지원법 기준",
		subtitle: "정책자금 / 창업기업 확인 — 중소기업창업 지원법",
		verdict: a,
		conclusion: _y[a],
		points: d,
		risks: o,
		checkPoints: s,
		note: `창업기업 확인은 청년이 아니어도 요건 충족 시 가능합니다. 청년(만 39세 이하)은 별도 우대 요건입니다 — ${n.startupLawNote} · 동종 업종 판단 기준은 조특법과 다를 수 있습니다.`
	};
}
function Sy(e, t, n) {
	let r = [];
	e && r.push({
		tone: vy(e.verdict),
		text: e.verdict === "good" ? "취득세 감면 검토 가능" : e.verdict === "bad" ? "취득세 감면 어려움" : "취득세 감면 제한 검토 필요"
	}), t && r.push({
		tone: vy(t.verdict),
		text: t.verdict === "good" ? "재산세 감면 검토 가능" : t.verdict === "bad" ? "재산세 감면 어려움" : "재산세 감면 제한 검토 필요"
	});
	let i = "good";
	return e && (i = hy(i, e.verdict)), t && (i = hy(i, t.verdict)), !e && !t && (i = "conditional"), {
		key: "localTax",
		title: "지방세 기준 (참고)",
		subtitle: "취득세 / 재산세 / 등록면허세 — 지방세특례제한법",
		verdict: i,
		conclusion: _y[i],
		points: r,
		risks: n ? [`등록면허세: ${n}`] : [],
		checkPoints: ["사업용으로 직접 사용하는 부동산인지(투자·임대 제외) 확인이 필요합니다.", "지방세특례제한법상 요건·적용기한을 관할 지자체에 확인하는 것이 안전합니다."],
		note: "지방세 감면은 취득 목적·시점·권역에 따라 달라지며, 등록면허세는 개정·일몰 확인이 필요합니다."
	};
}
function Cy(e, t, n, r, i, a, o = []) {
	let s = t.find((e) => e.key === "incomeTax"), c = t.find((e) => e.key === "acquisitionTax"), l = t.find((e) => e.key === "propertyTax");
	return [
		by(e, s, r, a, o),
		xy(e, n, r, a),
		Sy(c, l, i)
	];
}
var wy = "1 ~ 4권역은 시행령이 아직 나오지 않아 행정안전부 고시 제2026-66호 별표(2026.11.3)로 봤습니다 — 시행령이 나오면 ★확인", Ty = ["4", {
	2: "동구 서구 남구 북구 광산구",
	3: "목포시 여수시 순천시 나주시 광양시 무안군"
}], Ey = {
	서울: ["1", {}],
	전남: Ty,
	광주: Ty,
	부산: ["2", { 3: "서구 동구 영도구 금정구 기장군" }],
	대구: ["2", {
		3: "서구 남구 달성군",
		4: "군위군"
	}],
	인천: ["1", { 3: "강화군 옹진군" }],
	대전: ["2", {}],
	울산: ["2", { 3: "울주군" }],
	세종: ["2", {}],
	경기: ["1", {
		2: "안성시 포천시 여주시 양평군",
		3: "동두천시 연천군 가평군"
	}],
	강원: ["4", {
		2: "춘천시 원주시 강릉시 속초시 인제군",
		3: "동해시 홍천군 횡성군 영월군 평창군 철원군 화천군 양구군"
	}],
	충북: ["2", {
		3: "제천시 보은군 옥천군 괴산군 단양군",
		4: "영동군"
	}],
	충남: ["2", {
		3: "공주시 보령시 논산시 청양군 예산군 태안군 부여군",
		4: "금산군 서천군"
	}],
	전북: ["4", {
		2: "전주시 군산시 익산시",
		3: "완주군"
	}],
	경북: ["4", {
		2: "구미시",
		3: "포항시 경주시 김천시 경산시 칠곡군 예천군 영주시"
	}],
	경남: ["4", { 3: "진주시 사천시 김해시 거제시 양산시 창원시" }],
	제주: ["3", {}]
}, Dy = [
	"서울",
	"대전",
	"세종",
	"제주"
];
function Oy(e) {
	let { sido: t, city: n } = Ip(e), r = Ey[t];
	if (!r || !n && !Dy.includes(t)) return "";
	for (let e of [
		"1",
		"2",
		"3",
		"4"
	]) if (r[1][e]?.split(" ").includes(n)) return e;
	return r[0];
}
var ky = {
	1: {
		youth: 75,
		general: 25,
		venture: 50
	},
	2: {
		youth: 100,
		general: 50,
		venture: 60
	},
	3: {
		youth: 100,
		general: 60,
		venture: 70
	},
	4: {
		youth: 100,
		general: 70,
		venture: 80
	}
};
function Ay(e, t, n, r = !1) {
	return !e || e < "2027-01-01" || t ? 50 : n && n !== "unknown" ? ky[n].venture : r ? 60 : 50;
}
var jy = (e, t, n) => !!e && e >= "2027-01-01" && !t && (!n || n === "unknown"), My = [
	"bad",
	"conditional",
	"caution",
	"good"
];
function J(e, t) {
	return My.indexOf(e) <= My.indexOf(t) ? e : t;
}
function Ny(e) {
	let t = e.overconcentration;
	switch (e.region) {
		case "seoul": return t === "yes" ? {
			effective: "yes",
			inconsistent: !1,
			alert: null
		} : t === "no" ? {
			effective: "yes",
			inconsistent: !0,
			alert: "서울은 전 지역이 수도권 과밀억제권역입니다. \"아니오\" 로 답했지만 과밀로 보고 판정했습니다 — 사업장 주소 ★확인"
		} : {
			effective: "yes",
			inconsistent: !1,
			alert: "서울은 전 지역이 수도권 과밀억제권역이라 과밀로 보고 판정했습니다."
		};
		case "metro_city":
		case "other_local": return t === "yes" ? {
			effective: "yes",
			inconsistent: !0,
			alert: "지방인데 과밀억제권역 \"예\" 로 답했습니다. 과밀억제권역은 수도권에만 있어 두 답이 맞지 않습니다 — 사업장 주소 ★확인"
		} : {
			effective: t,
			inconsistent: !1,
			alert: null
		};
		case "gyeonggi_incheon": return {
			effective: t,
			inconsistent: !1,
			alert: "경기·인천은 일부 지역만 과밀억제권역입니다. 사업장 주소(시·군·구)로 ★확인"
		};
		default: return {
			effective: t,
			inconsistent: !1,
			alert: null
		};
	}
}
var Py = "사업장이 가평 · 연천 · 강화 · 옹진(수도권 인구감소지역)이면 수도권 밖과 같은 감면율, 아니면 한 단계 낮은 감면율(청년 75% · 일반 25%) — 주소 ★확인", Fy = "연 수입금액 1억 400만원 이하(2025년까지는 8천만원)", Iy = [
	"가평군",
	"연천군",
	"강화군",
	"옹진군"
];
function Ly(e, t, n = !1) {
	if (e.overconcentration === "yes") return "overcrowded";
	if (n) {
		let t = e.region === "metro_city" || e.region === "other_local", n = e.zone27 && e.zone27 !== "unknown" ? e.zone27 : "";
		return n === "1" ? t ? "local_unsure" : e.overconcentration === "no" ? "metro" : "unknown" : n ? `zone${n}` : t ? "local_unsure" : e.overconcentration === "no" && e.region === "gyeonggi_incheon" ? "metro_unsure" : "unknown";
	}
	return e.region === "metro_city" || e.region === "other_local" ? "outside" : e.overconcentration === "no" ? !t || e.region !== "gyeonggi_incheon" || e.popDecline === "yes" ? "outside" : e.popDecline === "no" ? "metro" : "metro_unsure" : "unknown";
}
function Ry(e, t, n = !1) {
	if (e === "zone2" || e === "zone3" || e === "zone4") {
		let t = ky[e.slice(4)];
		return {
			youth: t.youth,
			general: t.general,
			text: `청년 ${t.youth}% · 일반 ${t.general}%`
		};
	}
	return e === "local_unsure" ? {
		youth: 100,
		general: null,
		text: "청년 100% · 일반 50~70%(2 ~ 4권역 가운데 어디인지에 따라)"
	} : n && e === "metro_unsure" ? {
		youth: null,
		general: null,
		text: "청년 75~100% · 일반 25~60%(권역에 따라)"
	} : n && e === "unknown" ? {
		youth: null,
		general: null,
		text: "청년 50~100% · 일반 0~70%(권역에 따라)"
	} : e === "outside" ? {
		youth: 100,
		general: 50,
		text: "청년 100% · 일반 50%"
	} : e === "overcrowded" ? {
		youth: 50,
		general: 0,
		text: `청년 50% · 일반 0%(${Fy}인 해는 50%)`
	} : e === "metro" ? {
		youth: 75,
		general: 25,
		text: `청년 75% · 일반 25%(${Fy}인 해는 75%)`
	} : e === "metro_unsure" ? {
		youth: null,
		general: null,
		text: "청년 75~100% · 일반 25~50%(인구감소지역이면 높은 쪽)"
	} : {
		youth: null,
		general: null,
		text: t ? "청년 50~100% · 일반 0~50%(권역에 따라)" : "청년 50~100% · 일반 0~50%(과밀억제권역 여부에 따라)"
	};
}
var zy = "2027-12-31";
function By(e, t) {
	return !t || !/^\d{4}-\d{2}-\d{2}$/.test(t) || !/^\d{4}-\d{2}-\d{2}$/.test(e) ? null : t < e || t <= `${Number(e.slice(0, 4)) + 3}${e.slice(4)}`;
}
function Vy(e) {
	return /^\d{4}-\d{2}-\d{2}$/.test(e) ? e >= "2025-01-01" ? "excluded" : "allowed" : null;
}
//#endregion
//#region src/tools/startupTax/lib/options.ts
var Hy = [{
	value: "individual",
	label: "개인사업자"
}, {
	value: "corporation",
	label: "법인사업자"
}], Uy = [
	{
		value: "seoul",
		label: "서울"
	},
	{
		value: "gyeonggi_incheon",
		label: "경기/인천"
	},
	{
		value: "metro_city",
		label: "지방 광역시"
	},
	{
		value: "other_local",
		label: "기타 지방"
	}
], Wy = [
	{
		value: "yes",
		label: "예"
	},
	{
		value: "no",
		label: "아니오"
	},
	{
		value: "unknown",
		label: "잘 모르겠음"
	}
], Gy = [
	{
		value: "brand_new",
		label: "완전 신규 창업"
	},
	{
		value: "conversion",
		label: "개인사업자에서 법인전환"
	},
	{
		value: "acquisition",
		label: "기존 사업 양수"
	},
	{
		value: "reopen_same",
		label: "폐업 후 같은 업종 재창업"
	},
	{
		value: "succession",
		label: "가족/특수관계인 사업 승계"
	},
	{
		value: "unknown",
		label: "잘 모르겠음"
	}
], Ky = [
	{
		value: "incomeTax",
		label: "법인세/소득세"
	},
	{
		value: "acquisitionTax",
		label: "취득세"
	},
	{
		value: "propertyTax",
		label: "재산세"
	},
	{
		value: "registrationTax",
		label: "등록면허세"
	}
];
function qy(e) {
	return Object.fromEntries(e.map((e) => [e.value, e.label]));
}
var Jy = {
	businessType: qy(Hy),
	region: qy(Uy),
	overconcentration: qy(Wy),
	industry: qy(ba.map(({ value: e, label: t }) => ({
		value: e,
		label: t
	}))),
	startupForm: qy(Gy),
	checkItem: qy(Ky)
};
//#endregion
//#region src/tools/startupTax/lib/consult.ts
function Yy(e) {
	return Ca(e.industry) === "excluded";
}
function Xy(e) {
	let t = Ca(e.industry);
	return t === "partial" || t === "unknown";
}
var Zy = {
	brand_new: "신규 창업",
	conversion: "개인사업 법인전환",
	acquisition: "기존 사업 양수",
	reopen_same: "동종업 재창업",
	succession: "특수관계인 승계",
	unknown: "창업 형태 미확인"
};
function Qy(e) {
	let t = [];
	return e.startupForm && t.push(Zy[e.startupForm] ?? "창업 형태 미확인"), e.industry && t.push(Jy.industry[e.industry] ?? "업종 미확인"), e.overconcentration === "yes" ? t.push("수도권 과밀억제권역") : e.overconcentration === "no" ? t.push("비과밀억제권역") : t.push("과밀억제권역 미확인"), t.slice(0, 3);
}
var $y = {
	A: "수천만 원 이상 절세 가능성",
	B: "수백만~수천만 원 절세 가능성",
	C: "제한적 절세 가능성",
	D: "절세효과 기대 어려움"
};
function eb(e, t, n, r, i) {
	let a = t.find((e) => e.key === "incomeTax")?.verdict === "good", o = t.filter((e) => e.verdict === "good").length;
	if (r === "bad" || n === "bad" || Yy(e)) return {
		level: "D",
		label: $y.D
	};
	let s = i === !0 || e.overconcentration === "no";
	return n === "good" && a && s && o >= 2 ? {
		level: "A",
		label: $y.A
	} : a || n === "caution" ? {
		level: "B",
		label: $y.B
	} : {
		level: "C",
		label: $y.C
	};
}
function tb(e, t, n = null) {
	let r = [];
	switch (e.startupForm) {
		case "brand_new":
			r.push("신규 창업");
			break;
		case "conversion":
			r.push("법인전환 (창업 제외 가능성)");
			break;
		case "acquisition":
			r.push("기존 사업 양수 (창업 제외 가능성)");
			break;
		case "reopen_same":
			r.push("동종업 재창업 (창업 제외 가능성)");
			break;
		case "succession":
			r.push("특수관계인 승계 (창업 제외 가능성)");
			break;
		case "unknown":
			r.push("창업 형태 미확인");
			break;
	}
	return t === !0 ? r.push("청년 창업") : t === !1 ? r.push("청년 요건 미해당") : n !== null && r.push("청년 여부 확인 필요 (병역 기간)"), e.overconcentration === "no" ? r.push("비과밀억제권역") : e.overconcentration === "yes" && r.push("수도권 과밀억제권역"), Yy(e) ? r.push(`${Sa(e.industry)?.label ?? "업종"} (감면 대상 업종 아님)`) : Ca(e.industry) === "eligible" ? r.push("감면 대상 업종 가능성") : Ca(e.industry) === "partial" ? r.push("세부 업종 확인 필요 (일부 제외)") : r.push("업종 확인 필요"), r;
}
function nb(e) {
	let t = [];
	return (e.overconcentration === "unknown" || e.overconcentration === "") && t.push("과밀억제권역 여부 확인"), (Yy(e) || Xy(e)) && t.push("정확한 업종코드 확인"), (e.startupForm === "unknown" || e.startupForm === "conversion" || e.startupForm === "acquisition" || e.startupForm === "reopen_same" || e.startupForm === "succession") && t.push("창업 인정 여부 확인"), t.push("최초 소득 발생연도 확인"), ub(t).slice(0, 4);
}
function rb(e, t) {
	let n = [];
	(e.startupForm === "conversion" || e.startupForm === "acquisition" || e.startupForm === "reopen_same" || e.startupForm === "succession" || e.startupForm === "unknown") && n.push("기존 사업 이력이 있으신가요? (폐업·양수·승계 포함)"), (e.startupForm === "reopen_same" || e.startupForm === "acquisition" || e.startupForm === "succession" || e.startupForm === "unknown") && n.push("동일 업종을 운영하신 경험이 있으신가요?"), (e.startupForm === "conversion" || e.businessType === "corporation") && n.push("개인사업자에서 법인전환을 하신 경우인가요?"), (e.overconcentration === "unknown" || e.overconcentration === "") && n.push("사업장을 어디에 두실 예정인가요? (수도권 과밀억제권역 여부)"), (Yy(e) || Xy(e)) && n.push("주업종의 정확한 업종코드(한국표준산업분류)는 무엇인가요?"), n.push("취득 예정인 사업용 부동산이 있으신가요?");
	let r = e.advanced;
	return (r.sameAddress === "yes" || r.sameAddress === "unknown" || r.hasExistingSole === "yes") && n.push("기존 사업장과 주소가 완전히 분리되어 있나요?"), (r.reuseIdentity === "yes" || r.reuseIdentity === "unknown" || r.employeeMoved === "yes" || e.startupForm === "acquisition") && n.push("기존 사업의 직원·거래처·홈페이지·상표를 그대로 사용하나요?"), (r.assetTakeoverRatio !== "" || e.startupForm === "acquisition" || e.startupForm === "conversion") && n.push("기존 사업의 자산을 얼마나 가져왔나요? (인수 비율)"), e.businessType === "corporation" && n.push("신규 법인의 대표 및 친족 지분율은 어떻게 되나요?"), (r.hasExistingCorp === "yes" || r.isExistingExec !== "no") && n.push("기존 법인의 임원으로 등재되어 있나요?"), n.push("실제 매출은 상품매출인가요, 제품매출인가요, 용역매출인가요?"), (t === !1 || t === null) && n.push("대표자 병역 이행 기간이 있으신가요? (조특법 청년 기간 연장 가능)"), ub(n).slice(0, 8);
}
function ib(e) {
	return [
		"창업 연혁 확인",
		"업종 코드 검토",
		"과밀억제권역 검토",
		"취득세 감면 가능성 검토",
		"최초 소득 발생연도 검토"
	];
}
var ab = {
	incomeTax: "법인세·소득세",
	acquisitionTax: "취득세",
	propertyTax: "재산세"
};
function ob(e, t, n) {
	let r = [];
	(n === "bad" || t === "bad") && r.push({
		tone: "bad",
		text: n === "bad" ? "창업 제외 가능성이 높아 세제혜택 적용이 어려울 수 있습니다." : "지금 조건으로는 소득세 · 법인세 감면을 받기 어렵습니다."
	});
	for (let t of e) {
		let e = ab[t.key] ?? t.title;
		switch (t.verdict) {
			case "good":
				r.push({
					tone: "good",
					text: `${e} 감면 검토 대상`
				});
				break;
			case "caution":
				r.push({
					tone: "caution",
					text: `${e} 감면 가능성 있으나 제한 검토 필요`
				});
				break;
			case "conditional":
				r.push({
					tone: "caution",
					text: `${e} 감면 가능성 검토 필요 (조건부)`
				});
				break;
			case "bad":
				r.push({
					tone: "bad",
					text: `${e} 감면 어려움`
				});
				break;
		}
	}
	return r;
}
function sb(e) {
	return e.length === 0 ? "상담 시 창업 인정 여부와 업종코드를 확인하면 적용 여부가 분명해집니다." : `상담 시 ${e.slice(0, 2).map((e) => e.replace(/\s*확인$/, "").replace(/\s*여부$/, "")).join(", ")} 등을 확인하면 적용 가능 여부가 분명해집니다.`;
}
function cb(e, t) {
	let n = [];
	return n.push("업종코드에 따라 감면 적용 여부가 달라질 수 있습니다."), e.overconcentration !== "no" && n.push("과밀억제권역 여부에 따라 결과가 크게 달라질 수 있습니다."), e.startupForm === "conversion" && n.push("법인전환 구조에 따라 창업 인정 여부가 달라질 수 있습니다."), (e.startupForm === "acquisition" || e.startupForm === "succession" || e.startupForm === "reopen_same") && n.push("사업 양수·승계 구조에 따라 창업 인정 여부가 달라질 수 있습니다."), n.push("사업장 주소(소재지)가 감면 판정에 중요할 수 있습니다."), (t === !1 || t === null) && n.push("병역 이행 기간에 따라 청년 감면 대상 여부가 달라질 수 있습니다."), ub(n).slice(0, 5);
}
function lb(e, t, n, r) {
	let i = [];
	e.startupForm === "conversion" && i.push("법인전환"), e.startupForm === "acquisition" && i.push("개인사업 양수"), e.startupForm === "succession" && i.push("특수관계인 승계"), e.startupForm === "reopen_same" && i.push("동종업 재창업"), (e.startupForm === "unknown" || e.startupForm === "") && i.push("창업 형태 불명확"), e.overconcentration === "yes" && i.push("과밀억제권역"), (e.overconcentration === "unknown" || e.overconcentration === "") && i.push("과밀억제권역 불명확"), Yy(e) && i.push("감면 제외 우려 업종"), Ca(e.industry) === "partial" && i.push("업종 세부 확인 (일부 제외)"), Ca(e.industry) === "unknown" && i.push("업종 불명확");
	let a = t.find((e) => e.key === "acquisitionTax");
	a && a.verdict !== "good" && i.push("취득세 검토 필요");
	let o = t.find((e) => e.key === "propertyTax");
	o && o.verdict !== "good" && i.push("재산세 검토 필요"), r !== null && r >= 33 && r <= 35 && i.push("청년 여부 경계구간"), n === null && i.push("대표자 정보 부족");
	let s = i.length;
	return s >= 4 ? {
		grade: "A",
		label: "상담 강력 추천",
		description: "현재 정보만으로 단정하기 어려운 항목이 많아 전문가의 추가 검토가 강력히 권장됩니다.",
		factors: i
	} : s >= 2 ? {
		grade: "B",
		label: "상담 추천",
		description: "현재 정보만으로 단정하기 어려운 항목이 있어 추가 검토가 권장됩니다.",
		factors: i
	} : s === 1 ? {
		grade: "C",
		label: "간단 확인 권장",
		description: "대부분 명확하나 한 가지 항목은 간단히 확인해 두는 것이 좋습니다.",
		factors: i
	} : {
		grade: "D",
		label: "셀프 검토 가능",
		description: "입력 정보 기준 큰 변수는 없어 보이나, 적용 전 최종 확인은 필요합니다.",
		factors: i
	};
}
function ub(e) {
	return [...new Set(e)];
}
//#endregion
//#region src/tools/startupTax/lib/judgement.ts
var db = {
	good: "현재 정보 기준으로 창업감면 적용 가능성이 높아 보입니다.",
	caution: "창업감면 가능성은 있으나 일부 핵심 항목 확인이 필요합니다.",
	conditional: "감면 가능성은 있으나 적용 여부가 크게 달라질 수 있습니다.",
	bad: "현재 정보 기준으로는 창업감면 적용이 어려워 보입니다."
}, fb = "생년월일·창업일을 입력해야 판정합니다.", pb = "생년월일이 창업일보다 늦습니다. 날짜를 확인해야 판정합니다.", mb = "예비창업 — 창업 후 판정합니다. 지금 결과는 참고용입니다.", hb = {
	bad: 0,
	conditional: 1,
	caution: 2,
	good: 3
};
function gb(e) {
	switch (e.startupForm) {
		case "brand_new": return {
			verdict: "good",
			note: "완전 신규 창업으로 보여 창업 인정 가능성이 높습니다."
		};
		case "conversion": return {
			verdict: "caution",
			note: "개인사업자에서 법인전환한 경우 신규 창업으로 보지 않을 수 있어 주의가 필요합니다."
		};
		case "acquisition": return {
			verdict: "caution",
			note: "기존 사업을 양수한 경우 창업으로 인정되지 않을 가능성이 있습니다."
		};
		case "reopen_same": return {
			verdict: "caution",
			note: "폐업 후 같은 업종으로 다시 시작한 경우 조특법상 창업이 아닙니다. 창업지원법은 폐업 후 3년(부도·파산 2년)이 지나면 창업으로 볼 수 있습니다."
		};
		case "succession": return {
			verdict: "bad",
			note: "가족·특수관계인의 사업을 승계한 경우 창업으로 인정되지 않을 가능성이 높습니다."
		};
		case "unknown": return {
			verdict: "conditional",
			note: "창업 형태가 불분명하여 창업 인정 여부 확인이 필요합니다."
		};
		default: return {
			verdict: "conditional",
			note: "창업 형태를 선택하면 창업 인정 여부를 판단할 수 있습니다."
		};
	}
}
function _b(e) {
	if (e.startupForm === "succession" || e.startupForm === "reopen_same") return !0;
	if (e.startupForm !== "acquisition") return !1;
	let t = e.advanced.assetTakeoverRatio.trim();
	return t === "" || !(Number(t) <= 30);
}
function vb(e) {
	return e === "caution" || e === "bad";
}
function yb(e, t, n) {
	let r = e;
	return n.regionInconsistent && (r = J(r, "caution"), t.push("사업장 지역과 과밀억제권역 답이 서로 맞지 않아 주소 확인이 필요합니다.")), n.datesMissing ? (r = J(r, "conditional"), t.push("생년월일·창업일을 입력해야 판정합니다.")) : n.future && (r = J(r, "conditional"), t.push("예비창업 — 창업 후 판정합니다.")), r;
}
function bb(e, t, n) {
	let r = [], i = [
		"창업 지역·업종·과밀억제권역 여부에 따라 감면율(0%~100%)이 달라집니다.",
		"최초로 소득이 발생한 과세연도 기준으로 감면 기간이 산정됩니다.",
		"업종 코드(한국표준산업분류)가 감면 대상 업종에 해당하는지 확인이 필요합니다.",
		"2027년 과세연도부터는 장부 없이 추계(경비율)로 신고하면 창업감면을 받지 못합니다 — 장부를 쓰는지 확인합니다."
	], a, o, s = Ca(e.industry), c = e.overconcentration, l = n.youthTax;
	if (s === "excluded") a = "bad", r.push(Sa(e.industry)?.note ?? "창업중소기업 세액감면 대상 업종에 해당하지 않을 가능성이 높습니다."), r.push("대상 업종 여부를 업종 코드로 다시 확인할 필요가 있습니다."), o = "대표님 업종은 창업감면 대상 업종에서 제외될 수 있어, 정확한 업종 코드 확인이 먼저 필요합니다.";
	else if (e.startupForm === "reopen_same") a = "bad", r.push("폐업 후 같은 업종을 다시 시작한 것은 조특법상 창업으로 보지 않습니다. (조특법 §6⑩)"), r.push("폐업 전과 업종이 달라졌다면 결과가 달라질 수 있어 확인이 필요합니다."), o = "폐업 전과 같은 업종을 다시 시작하신 경우 조특법 창업감면은 받기 어렵습니다. 업종이 달라졌는지부터 확인하겠습니다.";
	else if (vb(t)) a = "caution", r.push("창업 인정 여부가 불확실하여 감면 적용에 주의가 필요합니다."), r.push("창업 형태(전환·양수·승계 등)에 따라 적용이 제한될 수 있습니다."), o = "이 케이스는 신규창업이라기보다 법인전환·사업승계로 볼 여지가 있어 창업감면 적용이 제한될 수 있습니다.", c !== "no" && l !== !0 && (a = "conditional", r.push("과밀억제권역에서 청년이 아니면 원칙적으로 감면이 없어(0%) 생계형·벤처 해당 여부 확인이 필요합니다."));
	else if (t === "conditional") a = "conditional", r.push("창업 형태가 확인되어야 감면 적용 여부를 판단할 수 있습니다."), r.push("신규 창업으로 확인되면 감면 가능성이 높아집니다."), o = "창업 형태(신규/전환/양수)를 먼저 확인하면 감면 가능 여부가 분명해집니다.";
	else if (c === "no") {
		let e = n.zone;
		a = e === "metro_unsure" ? "caution" : "good";
		let t = {
			metro: "1권역(수도권 과밀억제권역 밖)",
			zone2: "2권역",
			zone3: "3권역",
			zone4: "4권역"
		};
		if (n.after2027) {
			let i = t[e], a = l === !0 ? n.rates.youth : n.rates.general;
			r.push(i && a !== null ? `${l === !0 ? "청년 창업 + " : ""}${i} — 2027년 이후 창업이라 ${l === !0 ? "감면율" : "일반 창업중소기업 감면율"} ${a}%입니다${l !== !0 && a < (n.rates.youth ?? 0) ? `(${Fy}인 해는 ${n.rates.youth}%)` : ""}.` : `2027년 이후 창업은 회사가 있는 권역마다 감면율이 달라요 — ${n.rates.text}. 주소(시 · 군 · 구) ★확인`), l === null && r.push("병역 기간을 빼면 청년(감면율 우대)일 수 있어 확인이 필요합니다."), o = i && a !== null ? `대표님 회사는 ${i}이라 처음 소득이 난 해부터 5년 동안 법인세 · 소득세의 ${a}%를 덜 내실 수 있어요. 업종 코드와 권역이 확정되는지만 같이 확인하겠습니다.` : "2027년부터 창업한 회사는 어느 시 · 군 · 구인지에 따라 감면율이 달라집니다. 사업장 주소부터 확인하겠습니다.";
		} else l === !0 ? e === "metro" ? (r.push("청년 창업 + 수도권(과밀억제권역 · 인구감소지역 밖) — 2026년 이후 창업이라 감면율 75%입니다."), o = "대표님은 청년 창업이지만 2026년부터 수도권(과밀억제권역 밖)은 감면율이 75%로 한 단계 낮아졌습니다. 그래도 5년간 법인세 · 소득세의 4분의 3을 덜 냅니다.") : e === "metro_unsure" ? (r.push("청년 창업 + 경기 · 인천의 과밀억제권역 밖 — 2026년 이후 창업은 인구감소지역(가평 · 연천 · 강화 · 옹진)이면 100%, 아니면 75%입니다."), o = "청년 창업이라 감면이 큽니다. 사업장 주소가 인구감소지역인지에 따라 100%인지 75%인지 정해지니 주소부터 확인하겠습니다.") : (r.push("청년 창업 + 수도권 과밀억제권역 외 지역으로 유리한 조건입니다(감면율 100%)."), r.push("청년창업중소기업 세액감면(높은 감면율) 적용 가능성을 검토할 수 있습니다."), o = "대표님은 청년 + 비과밀억제권역 창업으로, 창업감면에서 가장 유리한 구간에 해당할 가능성이 있습니다.") : (r.push(e === "metro" ? `수도권(과밀억제권역 · 인구감소지역 밖) 창업 — 2026년 이후 창업은 일반 창업중소기업 감면율 25%입니다(${Fy}인 해는 75%).` : e === "metro_unsure" ? "경기 · 인천의 과밀억제권역 밖 — 2026년 이후 창업은 인구감소지역이면 일반 50%, 아니면 25%입니다(주소 ★확인)." : "비과밀억제권역 창업으로 일반 창업중소기업 세액감면(감면율 50%) 검토가 가능합니다."), l === null && r.push("병역 기간을 빼면 청년(감면율 우대)일 수 있어 확인이 필요합니다."), o = "대표님 케이스는 창업감면 가능성이 있어 보이지만, 업종 코드와 최초 소득 발생연도 확인이 먼저 필요합니다.");
	} else l === !0 ? (a = "caution", c === "yes" ? (r.push("청년 창업이지만 수도권 과밀억제권역으로 감면율이 50%로 낮아집니다."), r.push("과밀억제권역에서는 감면율이 낮아지거나 적용이 제한될 수 있습니다."), o = "청년 창업이지만 과밀억제권역이라 감면율이 달라질 수 있어, 권역 여부 확인이 우선입니다.") : (r.push("청년 창업이지만 과밀억제권역 여부에 따라 감면율이 50%~100%로 달라집니다."), r.push("사업장 주소로 과밀억제권역인지 먼저 확인해야 합니다."), o = "청년 창업이라 감면 가능성은 있으나, 과밀억제권역 여부에 따라 감면율이 크게 다릅니다.")) : (a = "conditional", r.push(c === "yes" ? "과밀억제권역에서 청년이 아니면 창업감면이 없는 것(0%)이 원칙입니다." : "과밀억제권역이라면 청년이 아닌 경우 창업감면이 없을 수 있습니다(0%)."), r.push(`생계형(${Fy})·벤처기업이면 감면받을 수 있어 확인이 필요합니다.`), o = "과밀억제권역에서 청년이 아니시면 원칙적으로 감면이 없습니다. 연 수입금액이 1억 400만원 이하인 해이거나 벤처기업이면 달라지니 그것부터 확인하겠습니다.");
	let u = s === "excluded" || e.startupForm === "reopen_same" || vb(t) || t === "conditional", d = n.ventureRate, f = d > 50 || (e.ventureDate ?? "") >= "2027-01-01";
	n.venture === !0 && !u && l !== !0 && (n.rates.general ?? 0) < d ? (a = "good", r.push(`창업 후 3년 안에 벤처기업 확인(확인일 ${e.ventureDate}) — 창업벤처중소기업 감면 ${d}%${n.ventureLoose ? " 이상" : ""}(조특법 ${f ? "§6① · 2027년부터 확인은 권역마다 50 ~ 80%" : "§6② · 과밀억제권역도 받음"} · 확인받은 뒤 처음 소득이 난 해부터 5년).`), o = `창업 후 3년 안에 벤처기업 확인을 받으셔서, ${f ? "" : "사업장 권역과 상관없이 "}5년간 법인세 · 소득세${n.ventureLoose ? `의 ${d}% 이상(지역마다 달라요)을` : d === 50 ? " 절반을" : `의 ${d}%를`} 감면받을 수 있습니다. ${f && e.overconcentration !== "yes" ? "권역이 시행령으로 확정되는지와 벤처 확인이 유지되는지를" : "벤처 확인이 유지되는지만"} 같이 보겠습니다.`) : n.venture === !1 && l !== !0 && (n.rates.general ?? 0) < d ? r.push(`벤처기업 확인(확인일 ${e.ventureDate})이 창업 3년 뒤라 창업벤처중소기업 감면은 해당하지 않습니다.`) : n.ventureLate && !u && l !== !0 && r.push(`벤처기업 확인일이 ${e.ventureDate}입니다 — 지금 법은 2027년 12월 31일까지 확인받은 곳까지라, 기한이 연장됐는지 ★확인`), s === "partial" ? (a = J(a, "caution"), r.push(e.industry === "wholesale_retail" ? "도소매업은 통신판매업만 감면 대상이라 세부 업종 확인이 필요합니다." : e.industry === "professional" ? "전문서비스업은 변호사·세무사·회계사 등 전문직이 감면 대상에서 빠져 세부 업종 확인이 필요합니다." : Sa(e.industry)?.note ?? "세부 업종 확인이 필요합니다.")) : s === "unknown" && (a = J(a, "caution"), r.push("업종 확인 필요 — 감면 대상 업종인지 업종 코드로 확인해야 합니다."));
	let p = n.lineage, m = n.venture === !0 && e.ventureDate && !u && l !== !0 ? Number(e.ventureDate.slice(0, 4)) + 4 : null, h = p.taxLastYear !== null && m !== null ? Math.max(p.taxLastYear, m) : p.taxLastYear;
	return !p.inherited && h !== null && (n.baseYear > h ? (a = "bad", r.push(m !== null && h === m ? `벤처 확인한 해부터 5개 과세연도(~${h}년)가 지나 감면 기간이 끝났을 가능성이 높습니다.` : `창업한 해부터 5개 과세연도(~${h}년)가 지나 감면 기간이 끝났을 가능성이 높습니다.`)) : n.baseYear === h && (a = J(a, "caution"), r.push(`올해(${h}년)가 감면 마지막 과세연도일 수 있습니다.`))), n.after2026 && !n.after2027 && r.push(`2026년 이후 창업 — 개정 감면율표(조특법 §6①)로 봤습니다: ${n.rates.text}.`), a = yb(a, r, n), r.push("정확한 감면율은 창업지역, 업종, 과밀억제권역, 최초 소득 발생연도에 따라 달라집니다."), {
		key: "incomeTax",
		title: "법인세 / 소득세 감면",
		verdict: a,
		reasons: r,
		checkPoints: i,
		consultScript: o
	};
}
function xb(e, t, n) {
	let r = Sa(n.industry)?.label ?? "이 업종";
	switch (wa(n.industry)) {
		case "yes": return e;
		case "no": return t.push(`${P(r, "은/는")} 지방세 창업감면 업종 목록(지특법 §58의3 ④)에 없습니다${Ca(n.industry) === "eligible" ? " — 소득세 · 법인세 감면 대상인 것과 다릅니다" : ""}.`), "bad";
		case "some": return t.push(`${P(r, "은/는")} 세부 업종에 따라 지방세 창업감면 목록(지특법 §58의3 ④)에 있기도 없기도 합니다 — 업종 코드 ★확인`), J(e, "caution");
		default: return t.push("지방세 창업감면도 대상 업종이어야 하므로 업종 확인이 필요합니다."), J(e, "caution");
	}
}
function Sb(e, t, n, r) {
	let i = n.lineage.businessAgeYears, a = n.youthTax === !1 ? 4 : 5;
	if (i === null || i <= a) return e;
	let o = Math.floor(i);
	return r === "acquisition" ? (t.push(`창업한 지 ${o}년이 지나 지금 사는 부동산은 취득세 창업감면(창업 후 ${a}년 안 취득) 대상이 아닙니다 — ${a}년 안에 산 것은 그때 신고했는지 ★확인`), J(e, "caution")) : i > a + 5 ? (t.push(`창업한 지 ${o}년이 지나 재산세 창업감면 기간(창업 후 ${a}년 안 취득 · 그 뒤 감면 기간)이 끝났을 가능성이 높습니다.`), J(e, "bad")) : (t.push(`창업한 지 ${o}년이 지나 창업 후 ${a}년 안에 산 사업용 부동산만 재산세 감면이 남아 있을 수 있습니다 — 산 날 ★확인`), J(e, "caution"));
}
function Cb(e, t) {
	return !t.after2027 || e.region !== "gyeonggi_incheon" || e.overconcentration === "yes" || e.popDecline === "yes" ? null : e.popDecline === "no" ? {
		out: !0,
		why: "2027년 이후 창업은 수도권(인구감소지역 밖)이면 과밀억제권역 밖이어도 지방세 창업감면 대상이 아닙니다(지특법 §58의3)."
	} : {
		out: !1,
		why: "2027년 이후 창업은 수도권 밖이거나 수도권 인구감소지역(가평 · 연천 · 강화 · 옹진)이어야 지방세 창업감면을 볼 수 있습니다 — 시 · 군 ★확인"
	};
}
function wb(e, t, n) {
	let r = [], i = [
		"취득한 부동산이 사업용(직접 사용)인지 확인이 필요합니다.",
		"창업일로부터 일정 기간 내 취득한 사업용 재산인지 확인이 필요합니다.",
		"지방세특례제한법상 감면 요건과 적용기한을 관할 지자체에 확인하는 것이 안전합니다."
	], a, o, s = e.overconcentration === "yes", c = Cb(e, n);
	return vb(t) ? (a = "bad", r.push("창업 인정 여부가 불확실하여 취득세 감면 적용이 어려울 수 있습니다."), r.push("창업으로 인정되지 않으면 취득세 감면 대상에서 제외될 수 있습니다."), o = "창업 인정 여부가 불확실해 취득세 감면은 보수적으로 보는 것이 안전합니다.") : t === "conditional" ? (a = "conditional", r.push("창업 인정 여부와 사업용 부동산 취득 계획이 확인되어야 판단할 수 있습니다."), r.push("신규 창업 + 사업용 직접 사용이면 감면 가능성이 생깁니다."), o = "취득세는 창업 인정 여부와 사업용 부동산 취득 계획 확인 후 판단이 가능합니다.") : s ? (a = "bad", r.push("지방세 창업감면(지특법 §58의3)은 원칙적으로 과밀억제권역 밖 창업만 대상입니다."), r.push("과밀억제권역 내 취득은 중과 또는 감면 배제 대상이 될 수 있습니다."), o = "과밀억제권역이라 취득세는 감면이 어렵고 오히려 불리할 수 있어, 권역·중과 여부 확인이 필요합니다.") : c ? (a = c.out ? "bad" : "conditional", r.push(c.why), r.push("2026년까지 창업한 회사는 예전 기준(과밀억제권역 밖) 그대로입니다."), o = c.out ? "2027년부터 창업한 회사는 수도권이면 과밀억제권역 밖이어도 취득세 창업감면을 받기 어렵습니다. 수도권 밖이나 인구감소지역(가평 · 연천 · 강화 · 옹진)이면 달라집니다." : "2027년부터 창업한 회사는 수도권 밖이거나 수도권 인구감소지역이어야 취득세 감면을 볼 수 있습니다. 시 · 군부터 확인하겠습니다.") : e.overconcentration === "no" ? (a = "good", r.push("비과밀억제권역으로 창업 사업용 부동산 취득세 감면 가능성이 있습니다."), r.push("사업용으로 직접 사용하는 부동산이라면 감면 검토가 가능합니다."), o = "비과밀억제권역이라 사업용 부동산 취득세 감면 가능성이 있어 보입니다. 사업용 사용 여부를 확인해 주세요.") : (a = "conditional", r.push("과밀억제권역 여부가 불분명하여 취득세 감면 판단이 어렵습니다."), r.push("권역 여부에 따라 결과가 크게 달라집니다."), o = "과밀억제권역 여부가 확인되어야 취득세 감면 판단이 가능합니다."), a = xb(a, r, e), a = Sb(a, r, n, "acquisition"), a = yb(a, r, n), {
		key: "acquisitionTax",
		title: "취득세 감면",
		verdict: a,
		reasons: r,
		checkPoints: i,
		consultScript: o
	};
}
function Tb(e, t, n) {
	let r = [], i = [
		"해당 부동산을 사업에 직접 사용하는지(자가 사용) 확인이 필요합니다.",
		"단순 투자용·임대용 부동산은 감면 대상에서 제외될 수 있습니다.",
		"재산세 감면은 본 진단에서 별도 입력을 받지 않으므로 안내 위주로 참고해 주세요."
	], a = Cb(e, n), o, s;
	return vb(t) ? (o = "caution", r.push("창업 인정 여부가 불확실하여 재산세 감면도 보수적으로 봐야 합니다."), r.push("사업용 직접 사용 부동산이 아니라면 감면이 어렵습니다."), s = "재산세 감면은 창업 인정과 사업용 직접 사용이 전제이므로, 두 가지를 먼저 확인해 주세요.") : t === "conditional" ? (o = "conditional", r.push("창업 형태가 확인되어야 재산세 감면 판단이 가능합니다."), r.push("사업용 직접 사용 여부도 함께 확인되어야 합니다."), s = "재산세 감면은 창업 인정 여부와 부동산 사용 형태 확인 후 판단이 가능합니다.") : e.overconcentration === "yes" ? (o = "bad", r.push("지방세 창업감면(지특법 §58의3)은 원칙적으로 과밀억제권역 밖 창업만 대상입니다."), r.push("과밀억제권역 창업은 재산세 감면도 받기 어렵습니다."), s = "과밀억제권역 창업이라 재산세 창업감면은 어렵습니다. 예외가 있는지만 확인하겠습니다.") : a ? (o = a.out ? "bad" : "conditional", r.push(a.why), r.push("사업용 직접 사용 여부도 함께 확인되어야 합니다."), s = "2027년부터 창업한 회사는 수도권 밖이거나 수도권 인구감소지역이어야 재산세 창업감면을 볼 수 있습니다.") : e.overconcentration === "no" ? (o = "good", r.push("창업 인정 가능성이 있고 사업용 직접 사용 부동산이면 감면 가능성이 있습니다."), r.push("단, 투자용·임대용 부동산은 불리하므로 사용 형태 확인이 필요합니다."), s = "사업장으로 직접 사용하는 부동산이라면 재산세 감면 가능성이 있습니다. 임대·투자용이면 달라집니다.") : (o = "conditional", r.push("과밀억제권역 여부가 확인되어야 재산세 감면 판단이 가능합니다."), r.push("사업용 직접 사용 여부도 함께 확인되어야 합니다."), s = "과밀억제권역 여부와 부동산 사용 형태가 확인되어야 재산세 감면 판단이 가능합니다."), o = xb(o, r, e), o = Sb(o, r, n, "property"), o = yb(o, r, n), {
		key: "propertyTax",
		title: "재산세 감면",
		verdict: o,
		reasons: r,
		checkPoints: i,
		consultScript: s
	};
}
function Eb(e) {
	let t = [
		"현재 시점의 지방세특례제한법 개정·일몰(적용기한) 여부를 확인해야 합니다.",
		"관할 지자체의 해석 및 적용기한을 직접 확인하는 것이 안전합니다.",
		"법인 설립 등기 시점과 과밀억제권역 중과 여부를 확인해야 합니다."
	], n = "법인설립 등기 관련 등록면허세 감면은 개정·적용기한에 민감해 단정하기 어렵습니다. 세무사 또는 관할 지자체 확인이 필요합니다.";
	return e.businessType === "individual" ? n += " (개인사업자는 법인설립 등기 감면과 직접 관련이 적을 수 있습니다.)" : e.overconcentration === "yes" && (n += " (과밀억제권역 내 설립 등기는 등록면허세 중과 가능성도 함께 확인해야 합니다.)"), {
		title: "등록면허세 (참고)",
		note: n,
		checkPoints: t
	};
}
function Db(e, t, n, r) {
	let i = [], a = Ca(e.industry);
	r && i.push(r);
	let o = Ta(e.industry);
	o && i.push(o), e.startupForm === "reopen_same" && i.push("폐업 후 같은 업종 재개업은 조특법상 창업이 아닙니다(§6⑩). 폐업 전과 업종이 정말 같은지 ★확인"), a !== "excluded" && e.overconcentration !== "no" && t.youthTax !== !0 && i.push(t.venture === !0 ? `창업 3년 안 벤처 확인(${e.ventureDate}) — 과밀억제권역이어도 창업벤처중소기업 감면 ${t.ventureRate}%. 감면 기간 중 벤처 확인이 끊기지 않았는지 ★확인` : `과밀억제권역에서 청년이 아니면 감면 0%가 원칙입니다. 생계형(${Fy})·벤처기업이면 감면 가능 — ★확인`), t.youthTax === null && n !== null && i.push(`창업 당시 만 ${n}세 — 병역 기간(최대 6년)을 빼면 청년일 수 있습니다. 병역 기간 ★확인`), e.businessType === "corporation" && (t.youthTax === !0 || t.youthTax === null && n !== null) && i.push("법인은 청년 대표가 최대주주(최대출자자)여야 청년 감면을 받습니다 — 지분 ★확인");
	let s = t.lineage;
	return s.taxLastYear !== null && s.hasTaxRemaining === !1 ? i.push(`감면 기간(~${s.taxLastYear}년 과세연도)이 끝난 것으로 봤습니다. 처음 소득이 난 해가 늦었거나 지난 해분 신고·경정청구가 남았다면 받을 수 있습니다 — ★확인`) : s.taxLastYear !== null && s.taxRemainingYears === 1 && i.push(`올해(${s.taxLastYear}년)가 감면 마지막 과세연도일 수 있습니다. 처음 소득이 난 해에 따라 달라집니다 — ★확인`), s.taxLastYear !== null && s.taxRemainingYears !== null && s.taxRemainingYears <= 1 && e.businessType === "corporation" && i.push("과세연도는 1~12월로 계산했습니다. 법인 사업연도가 다르면 감면 기간이 달라집니다 — ★확인"), t.zone === "metro_unsure" && !t.after2027 && i.push(Py), Ob(t, e) && i.push(wy), a !== "excluded" && e.businessType === "individual" && t.baseYear >= 2027 && s.hasTaxRemaining !== !1 && i.push("2027년 과세연도부터는 장부 없이 추계(단순 · 기준경비율)로 신고하면 창업감면을 받지 못합니다(조특법 §128) — 올해 장부를 쓰고 있는지 ★확인"), a !== "excluded" && Vy(e.startupDate) === "excluded" && i.push("2025년 이후 창업 — 같은 과세연도에 통합고용세액공제와 함께 받지 못할 수 있습니다(개정 조특법). 직원을 늘린 해에는 두 혜택 중 큰 쪽을 비교 — ★확인"), a === "eligible" && wa(e.industry) === "no" && e.overconcentration !== "yes" && i.push(`${P(Sa(e.industry)?.label ?? "이 업종", "은/는")} 소득세 · 법인세 감면 업종이지만 취득세 · 재산세 창업감면 업종 목록(지특법 §58의3)에는 없습니다 — 부동산을 살 계획이면 따로 ★확인`), e.overconcentration === "yes" && a !== "excluded" && i.push("과밀억제권역 창업은 취득세·재산세 창업감면(지특법 §58의3) 대상이 아닌 것이 원칙입니다 — 예외 ★확인"), [...new Set(i)];
}
function Ob(e, t) {
	return t.overconcentration === "yes" ? !1 : e.after2027 || e.venture === !0 && (t.ventureDate ?? "") >= "2027-01-01" && (e.ventureRate > 50 || e.ventureLoose);
}
var kb = {
	outside: "과밀억제권역 밖",
	metro: "수도권(과밀억제권역 · 인구감소지역 밖)",
	metro_unsure: "경기 · 인천 과밀억제권역 밖",
	zone2: "2권역",
	zone3: "3권역",
	zone4: "4권역",
	local_unsure: "수도권 밖(권역 확인 전)",
	overcrowded: "수도권 과밀억제권역",
	unknown: "권역 확인 전"
};
function Ab(e, t, n) {
	let { zone: r, rates: i, after2026: a, after2027: o, ventureRate: s } = e, c = e.venture === !0 && t !== !0 && (i.general ?? 0) < s, l = t === !0 ? i.youth : t === !1 ? c ? s : i.general : null, u = o && r === "metro" ? "1권역(과밀억제권역 밖)" : r === "outside" && a ? n.region === "gyeonggi_incheon" ? "수도권 인구감소지역" : "수도권 밖" : kb[r], d = o ? "2027년 이후 창업" : a ? "2026년 이후 창업" : "2025년까지 창업", f = Ca(n.industry) === "excluded" ? Sa(n.industry)?.note : _b(n) ? n.startupForm === "reopen_same" ? "폐업한 뒤 같은 업종을 다시 시작하면 창업으로 보지 않는 것이 원칙이에요(조특법 제6조 제10항)" : "다른 사람이 하던 사업을 이어받으면 창업으로 보지 않는 것이 원칙이에요(조특법 제6조 제10항)" : void 0, p = f ?? (c && l !== null ? `감면율 ${l}%${e.ventureLoose ? " 이상(권역 확인 전)" : ""} — 창업벤처중소기업(창업 3년 안 벤처 확인${(n.ventureDate ?? "") >= "2027-01-01" ? " · 2027년부터 확인은 권역마다" : " · 권역 무관"})` : l === null ? `감면율 ${i.text} — ${d} · ${u}${c ? ` · 벤처 확인으로 최소 ${s}%` : ""}` : `감면율 ${l}% — ${d} · ${u}${t ? " · 청년" : ""}`), m = c && n.ventureDate ? Number(n.ventureDate.slice(0, 4)) + 4 : null, h = e.lineage.taxLastYear, g = f ? null : h !== null && m !== null ? Math.max(h, m) : h;
	return {
		zone: r,
		youth: i.youth,
		general: i.general,
		applied: f ? 0 : l,
		line: p,
		venture: c && !f,
		ventureLoose: c && !f && e.ventureLoose,
		lastYear: g,
		baseYear: e.baseYear
	};
}
function jb(e, t = /* @__PURE__ */ new Date()) {
	let n = Ny(e), r = n.effective === e.overconcentration ? e : {
		...e,
		overconcentration: n.effective
	}, i = ey(t), a = uy(r, t), o = $v(r.birthDate), s = $v(r.startupDate), c = s !== null && s.getTime() > i.getTime(), l = $v(a.effectiveStartDate) ?? s, u = o && l ? ny(r.birthDate, l) : null, d = u !== null && u < 0, f = d ? null : u, p = o ? ny(r.birthDate, i) : null, m = oy(f, p !== null && p >= 0 ? p : null), h = m.taxLaw, g = gb(r), _ = s !== null && ry(s) >= "2026-01-01", v = s !== null && ry(s) >= "2027-01-01", y = Ly(r, _, v), b = {
		youthTax: h,
		lineage: a,
		baseYear: i.getFullYear(),
		datesMissing: !o || !s || d,
		future: c,
		after2026: _,
		regionInconsistent: n.inconsistent,
		zone: y,
		rates: Ry(y, _, v),
		after2027: v,
		ventureRate: Ay(r.ventureDate, r.overconcentration === "yes", r.zone27, r.region === "metro_city" || r.region === "other_local"),
		ventureLoose: jy(r.ventureDate, r.overconcentration === "yes", r.zone27),
		ventureLate: (r.ventureDate ?? "") > zy,
		venture: s !== null && !((r.ventureDate ?? "") > "2027-12-31") ? By(ry(s), r.ventureDate) : null
	}, x = r.checkItems, S = x.incomeTax || x.acquisitionTax || x.propertyTax || x.registrationTax, C = Ab(b, h, r), w = bb(r, g.verdict, b);
	C.applied === 0 && (w.verdict = "bad");
	let T = [
		w,
		wb(r, g.verdict, b),
		Tb(r, g.verdict, b)
	], E = T.filter((e) => !S || x[e.key]), D = !S || x.registrationTax ? Eb(r) : null, O = Db(r, b, f, n.alert), k = Cy(r, T, g.verdict, m, D ? D.note : Eb(r).note, a, [...b.zone === "metro_unsure" && !b.after2027 ? [Py] : [], ...Ob(b, r) ? [wy] : []]), A = "good";
	if (E.length === 0) A = "conditional";
	else for (let e of E.includes(w) ? [w] : E) hb[e.verdict] < hb[A] && (A = e.verdict);
	let j = k.find((e) => e.key === "taxLaw");
	j && (A = J(A, j.verdict));
	let ee = b.datesMissing ? d ? pb : fb : c ? mb : null, te = nb(r);
	return {
		overall: A,
		oneLineConclusion: ee ?? db[A],
		notice: ee,
		alerts: O,
		reasons: tb(r, h, f),
		keyReasons: Qy(r),
		keyChecks: te,
		savingsPoints: ob(E, A, g.verdict),
		savingsAdvice: sb(te),
		savingsLevel: eb(r, E, A, g.verdict, h),
		missedPoints: cb(r, h),
		expertReview: lb(r, E, h, f),
		isYouth: h,
		age: f,
		youth: m,
		frameworks: k,
		taxRate: C,
		lineage: a,
		startupRecognition: g.verdict,
		startupRecognitionNote: g.note,
		exclusionReasons: ay(r),
		coreItems: E,
		registration: D,
		consultQuestions: rb(r, h),
		consultChecklist: ib(r)
	};
}
//#endregion
//#region src/tools/startupTax/lib/formDefaults.ts
var Mb = {
	originalStartDate: "",
	hasExistingSole: "",
	hasExistingCorp: "",
	isExistingExec: "",
	newOwnerShare: "",
	familyShare: "",
	existingCorpExecShare: "",
	isOligopoly: "",
	prevIndustryRelation: "",
	assetTakeoverRatio: "",
	employeeMoved: "",
	reuseIdentity: "",
	sameAddress: ""
}, Nb = {
	businessType: "",
	birthDate: "",
	startupDate: "",
	region: "",
	overconcentration: "",
	industry: "",
	startupForm: "",
	checkItems: {
		incomeTax: !1,
		acquisitionTax: !1,
		propertyTax: !1,
		registrationTax: !1
	},
	advanced: { ...Mb }
};
function Pb(e) {
	let t = e.birthDate === "1980-01-01" ? "" : e.birthDate, n = e.startupDate === "2020-01-01" ? "" : e.startupDate;
	return t === e.birthDate && n === e.startupDate ? e : {
		...e,
		birthDate: t,
		startupDate: n
	};
}
function Fb(e) {
	return e.placeholdersCleared ? e : {
		...Pb(e),
		placeholdersCleared: !0
	};
}
//#endregion
//#region src/tools/startupTax/lib/formStore.ts
var Ib = "axmvp.tools.startupTax";
function Lb(e) {
	return e ? `${Ib}.client.${e}` : Ka(Ib);
}
function Rb(e) {
	return {
		...Nb,
		...e,
		checkItems: {
			...Nb.checkItems,
			...e.checkItems ?? {}
		},
		advanced: {
			...Mb,
			...e.advanced ?? {}
		}
	};
}
function zb(e) {
	try {
		let t = localStorage.getItem(Lb(e));
		return t ? Rb(JSON.parse(t)) : null;
	} catch {
		return null;
	}
}
var Bb = (e) => `${Lb(e)}.judged`;
function Vb(e) {
	try {
		let t = localStorage.getItem(Bb(e)) ?? "";
		return Number.isNaN(Date.parse(t)) ? "" : t;
	} catch {
		return "";
	}
}
var Hb = (e) => `${Lb(e)}.edited`;
function Ub(e) {
	try {
		let t = localStorage.getItem(Hb(e)) ?? "";
		return Number.isNaN(Date.parse(t)) ? "" : t;
	} catch {
		return "";
	}
}
function Wb(e, t) {
	try {
		if (localStorage.getItem(Bb(e))) return !0;
	} catch {}
	return !!t && Object.values(t.checkItems ?? {}).some(Boolean);
}
function Gb(e, t) {
	let n = Wa(e, /* @__PURE__ */ new Date(`${t}T00:00:00`)).netIncome;
	return n && !n.estimated && n.won > 0 ? n.won : 0;
}
function Kb(e) {
	let t = "inc_a";
	return {
		[`${t}_interest`]: "0",
		[`${t}_dividend`]: "0",
		[`${t}_business`]: String(Math.round(e)),
		[`${t}_salary`]: "0",
		[`${t}_pension`]: "0",
		[`${t}_other`]: "0",
		[`${t}_otherDed`]: "0",
		[`${t}_specialCredit`]: "0",
		[`${t}_otherCredit`]: "0"
	};
}
function qb(e) {
	let t = hd("t9"), n = t?.subs.find((e) => e.key === "inc_a");
	if (!t || !n) return NaN;
	let r = n.compute({
		...du(t),
		...Kb(e)
	}).blocks.find((e) => e.id === "inc_a_out3")?.lines.find((e) => e.k === "종합소득세 총부담세액")?.v ?? "", i = Number(r.replace(/[^\d-]/g, ""));
	return r && Number.isFinite(i) ? i : NaN;
}
function Jb(e) {
	return Math.round(Iu(Math.max(0, e)) * 1.1);
}
function Yb(e, t) {
	let n = t * 12, r = bu(t), i = r.finalTax + r.localTax, a = Jb(e - n);
	return {
		monthly: t,
		corpTax: a,
		salaryTax: i,
		total: a + i,
		kept: Math.max(0, e - n - a)
	};
}
function Xb(e) {
	if (!(e > 0)) return null;
	let t = qb(e);
	if (!Number.isFinite(t)) return null;
	let n = Yb(e, Math.floor(e / 12)), r = null;
	for (let t = 1e6; t <= 2e7 && t * 12 <= e; t += 5e5) {
		let n = Yb(e, t);
		(!r || n.total < r.total) && (r = n);
	}
	return (!r || r.total >= n.total) && (r = n), {
		income: e,
		personal: t,
		all: n,
		keep: r,
		saving: t - n.total,
		savingKeep: t - r.total,
		open: {
			t9: Kb(e),
			t2: { s_monthly: String(n.monthly) }
		}
	};
}
var Zb = [
	{
		limit: 15e8,
		label: "도 · 소매 · 농림어업 등",
		re: /도매|소매|전자상거래|쇼핑몰|농업|임업|어업|광업|부동산\s*매매/
	},
	{
		limit: 75e7,
		label: "제조 · 음식 · 건설 · 정보통신 등",
		re: /제조|숙박|음식|식당|카페|건설|공사|운수|운송|물류|출판|방송|통신|소프트웨어|정보\s*서비스|금융|보험|전기|가스|수도/
	},
	{
		limit: 5e8,
		label: "서비스업(임대 · 전문 · 교육 · 보건 등)",
		re: /부동산\s*임대|임대업|전문\s*서비스|과학|기술\s*서비스|컨설팅|디자인|광고|사업\s*시설|사업\s*지원|교육|학원|보건|의료|병원|의원|예술|스포츠|여가|협회|수리|미용|개인\s*서비스/
	}
];
function Qb(e) {
	let t = (e ?? "").trim();
	if (!t) return null;
	let n = Zb.filter((e) => e.re.test(t));
	return n.length === 1 ? {
		limit: n[0].limit,
		label: n[0].label
	} : null;
}
function $b(e, t, n) {
	let r = Qb(t);
	return !r || !(e > 0) ? "" : e >= r.limit ? `매출 ${n(e)} — 성실신고확인 대상(${r.label} ${n(r.limit)} 이상) · 법인전환을 많이 검토하는 구간` : e >= r.limit * .7 ? `매출 ${n(e)} — 성실신고확인 기준(${r.label} ${n(r.limit)})까지 ${n(r.limit - e)} 남음` : "";
}
//#endregion
//#region src/services/scenarioPresets.ts
var ex = {
	tax: "/tools/tax",
	employment: "/tools/employment/diagnosis",
	labcare: "/tools/labcare/tax",
	"startup-tax": "/tools/startup-tax",
	"policy-funding": "/tools/policy-funding/diagnosis"
}, Y = (e) => e, tx = [
	Y({
		id: "tax-cash-1e",
		module: "tax",
		title: "대표가 1억 가져오기",
		when: "이번에 목돈이 필요할 때 — 급여 · 배당 · 주식 · 퇴직금 중 가장 싼 길",
		taxText: "1억 현금화하고 싶어"
	}),
	Y({
		id: "tax-cash-3e-split",
		module: "tax",
		title: "3억을 여러 해에 나눠 가져오기",
		when: "한 번에 가져오면 세금이 클 때 — 1 · 2 · 3 · 5년 나눠 비교",
		taxText: "3억 현금화하고 싶어",
		taxSplit: !0
	}),
	Y({
		id: "tax-treasury",
		module: "tax",
		title: "자사주로 1억 가져오기",
		when: "배당가능이익이 쌓여 있을 때 — 2027년부터 회사가 사면 배당으로 과세 · 다른 길과 비교",
		taxText: "자사주로 1억 가져오기",
		taxCompare: ["shareSale", "shareBurn"]
	}),
	Y({
		id: "tax-salary-rate",
		module: "tax",
		title: "대표 급여 — 실효세율 20%에 맞추기",
		when: "급여를 얼마로 정할지 고민할 때",
		taxText: "급여 실효세율 20%로"
	}),
	Y({
		id: "tax-salary-net",
		module: "tax",
		title: "대표 급여 — 세후 월 800만원 받기",
		when: "손에 쥘 금액부터 정하고 싶을 때",
		taxText: "세후 월 800만원 받게 급여"
	}),
	Y({
		id: "tax-gift-10",
		module: "tax",
		title: "자녀에게 지분 10% 증여",
		when: "주식 가치가 오르기 전에 미리 넘길 때",
		taxText: "자녀에게 지분 10% 증여"
	}),
	Y({
		id: "tax-gift-free",
		module: "tax",
		title: "증여세 없이 자녀에게 줄 수 있는 만큼",
		when: "공제 한도 안에서 먼저 넘길 때",
		taxText: "세금 없이 자녀에게 증여"
	}),
	Y({
		id: "tax-succession",
		module: "tax",
		title: "가업승계 준비 — 증여특례 · 상속까지",
		when: "자녀에게 회사를 물려줄 계획이 있을 때",
		taxText: "가업승계 준비"
	}),
	Y({
		id: "tax-inherit",
		module: "tax",
		title: "지금 상속되면 상속세는?",
		when: "대표 연세가 있거나 재산이 클 때",
		taxText: "상속세 미리 보기"
	}),
	Y({
		id: "tax-loan",
		module: "tax",
		title: "가지급금 정리",
		when: "가지급금 이자 · 인정상여가 쌓일 때",
		taxText: "가지급금 정리"
	}),
	Y({
		id: "tax-retire",
		module: "tax",
		title: "대표 퇴직금 한도 · 세금",
		when: "퇴임 · 중간정산을 생각할 때",
		taxText: "퇴직금 얼마까지 되나"
	}),
	Y({
		id: "calc-t7-loan",
		module: "tax",
		title: "대표가 회사에 10억 무이자로 빌려주기 — 얼마까지 괜찮나",
		when: "가족이 주주인 회사에 대표 돈(가수금)을 넣어 둘 때 — 주주 가족의 증여세(특정법인)",
		calc: {
			key: "t7",
			sub: "w1",
			amount: 1e9
		}
	}),
	Y({
		id: "calc-t7-forgive",
		module: "tax",
		title: "대표가 회사에 빌려준 3억 받지 않기(채무면제)",
		when: "가수금을 회사 이익으로 돌릴 때 — 주주 가족에게 증여세가 붙는지",
		calc: {
			key: "t7",
			sub: "w2",
			amount: 3e8
		}
	}),
	Y({
		id: "calc-t7-gift",
		module: "tax",
		title: "대표가 회사에 2억 재산 넣어 주기(증여)",
		when: "현금 · 부동산을 회사에 줄 때 — 주주 가족에게 증여세가 붙는지",
		calc: {
			key: "t7",
			sub: "w3",
			amount: 2e8
		}
	}),
	Y({
		id: "calc-t8-issue",
		module: "tax",
		title: "자녀만 액면가로 새 주식 받기(유상증자 20%)",
		when: "다른 주주는 신주를 포기하고 자녀만 싸게 받을 때 — 자녀 증여세",
		calc: {
			key: "t8",
			sub: "x1",
			share: {
				who: "child",
				pct: 20
			}
		}
	}),
	Y({
		id: "calc-t8-reduce",
		module: "tax",
		title: "대표 주식 30%만 액면가로 감자",
		when: "대표 주식 일부를 회사가 액면가로 사서 없앨 때 — 남은 가족 주주의 이익",
		calc: {
			key: "t8",
			sub: "x2",
			share: {
				who: "ceo",
				pct: 30
			}
		}
	}),
	Y({
		id: "calc-t9-convert",
		module: "tax",
		title: "개인사업자 → 법인으로 바꾸면 세금은?",
		when: "개인사업자 사업소득이 커졌을 때 — 지금 종합소득세 vs 법인세 + 대표 급여 세금",
		calc: {
			key: "t9",
			sub: "inc_a"
		}
	}),
	Y({
		id: "emp-youth",
		module: "employment",
		title: "청년(만 29세) 정규직 1명 채용",
		when: "청년을 새로 뽑을 계획이 있을 때 — 채용 전에 참여신청",
		hiring: {
			situation: "new",
			cats: ["청년"],
			specials: [],
			age: 29,
			gender: null,
			empType: "정규직"
		}
	}),
	Y({
		id: "emp-senior",
		module: "employment",
		title: "만 60세 이상 고령자 채용",
		when: "경력직 고령자를 뽑을 때",
		hiring: {
			situation: "new",
			cats: ["고령자"],
			specials: [],
			age: 61,
			gender: null,
			empType: "정규직"
		}
	}),
	Y({
		id: "emp-childcare",
		module: "employment",
		title: "직원 육아휴직 · 대체인력 채용",
		when: "직원이 육아휴직을 쓰고 빈자리를 채울 때",
		hiring: {
			situation: "childcare",
			cats: ["육아"],
			specials: ["육아휴직", "대체인력"],
			age: null,
			gender: null,
			empType: "정규직"
		}
	}),
	Y({
		id: "emp-convert",
		module: "employment",
		title: "계약직 → 정규직 전환",
		when: "계약직 직원을 정규직으로 바꿀 때",
		hiring: {
			situation: "retain",
			cats: ["재직"],
			specials: ["정규직전환"],
			age: null,
			gender: null,
			empType: "계약직"
		}
	}),
	Y({
		id: "emp-woman",
		module: "employment",
		title: "경력단절 여성 채용",
		when: "육아 · 가사로 일을 쉬었던 여성을 뽑을 때",
		hiring: {
			situation: "new",
			cats: ["여성"],
			specials: [],
			age: null,
			gender: null,
			empType: "정규직"
		}
	}),
	Y({
		id: "emp-disabled",
		module: "employment",
		title: "장애인 채용",
		when: "장애인을 새로 뽑을 때",
		hiring: {
			situation: "new",
			cats: ["장애인"],
			specials: [],
			age: null,
			gender: null,
			empType: "정규직"
		}
	}),
	Y({
		id: "emp-flex",
		module: "employment",
		title: "유연근무(시차출퇴근 · 재택) 도입",
		when: "지금 직원들 근무 방식을 바꿀 때",
		hiring: {
			situation: "retain",
			cats: ["재직"],
			specials: ["유연근무"],
			age: null,
			gender: null,
			empType: "정규직"
		}
	}),
	Y({
		id: "emp-retire-keep",
		module: "employment",
		title: "정년 된 직원 계속 고용",
		when: "정년이 됐거나 곧 될 직원을 계속 쓸 때",
		hiring: {
			situation: "retain",
			cats: ["재직"],
			specials: ["정년도달"],
			age: null,
			gender: null,
			empType: "정규직"
		}
	}),
	Y({
		id: "emp-shorter",
		module: "employment",
		title: "육아기 근로시간 단축",
		when: "어린 자녀를 둔 직원이 근무 시간을 줄일 때",
		hiring: {
			situation: "childcare",
			cats: ["육아"],
			specials: ["근로시간단축"],
			age: null,
			gender: null,
			empType: "정규직"
		}
	}),
	Y({
		id: "lab-two",
		module: "labcare",
		title: "연구원 2명(연봉 각 4,000만원)으로 연구소 설립",
		when: "연구소(전담부서)를 새로 만들 때 — 인건비 세액공제",
		lab: {
			payroll: 8e7,
			material: 0,
			other: 0,
			category: "일반 R&D",
			heads: 2
		}
	}),
	Y({
		id: "lab-material",
		module: "labcare",
		title: "연구원 1명 + 시제품 재료비 3,000만원",
		when: "시제품 · 개발 재료비가 드는 해",
		lab: {
			payroll: 4e7,
			material: 3e7,
			other: 0,
			category: "일반 R&D"
		}
	}),
	Y({
		id: "lab-one",
		module: "labcare",
		title: "연구원 1명(연봉 3,600만원)으로 연구전담부서",
		when: "작은 회사가 연구 · 개발 담당 1명으로 시작할 때",
		lab: {
			payroll: 36e6,
			material: 0,
			other: 0,
			category: "일반 R&D",
			heads: 1
		}
	}),
	Y({
		id: "lab-three-growth",
		module: "labcare",
		title: "연구원 3명(연봉 각 5,000만원) · 신성장 · 원천기술 분야",
		when: "신성장 · 원천기술 분야로 연구를 키울 때(분야 해당 여부는 세무사 확인)",
		lab: {
			payroll: 15e7,
			material: 0,
			other: 0,
			category: "신성장·원천기술",
			heads: 3
		}
	}),
	Y({
		id: "startup-new",
		module: "startup-tax",
		title: "새로 창업한 경우 — 지금 감면 판정",
		when: "신규 창업(이어받지 않음) — 이 회사 숫자 그대로",
		startup: { startupForm: "brand_new" }
	}),
	Y({
		id: "startup-convert",
		module: "startup-tax",
		title: "개인사업자 → 법인전환한 경우",
		when: "법인으로 바꿨을 때 — 감면 기간이 이어지는지",
		startup: { startupForm: "conversion" }
	}),
	Y({
		id: "startup-move",
		module: "startup-tax",
		title: "본점을 과밀억제권역 밖으로 옮기면",
		when: "수도권 과밀억제권역 안 업체 — 옮기면 감면율이 바뀌는지(감면율은 창업한 곳 기준)",
		startup: {
			startupForm: "brand_new",
			region: "other_local",
			overconcentration: "no"
		}
	}),
	Y({
		id: "startup-venture",
		module: "startup-tax",
		title: "창업 3년 안에 벤처기업 확인을 받으면",
		when: "과밀억제권역 · 수도권 일반 창업 — 벤처 확인으로 감면율이 오르는지(창업벤처 50%)",
		startup: {
			startupForm: "brand_new",
			ventureDate: "today"
		}
	}),
	Y({
		id: "startup-acquire",
		module: "startup-tax",
		title: "남의 사업을 넘겨받아(양수) 시작했으면",
		when: "기존 사업장 · 설비를 인수해 시작했을 때 — 창업으로 보는지",
		startup: { startupForm: "acquisition" }
	}),
	Y({
		id: "startup-reopen",
		module: "startup-tax",
		title: "같은 업종으로 다시 창업했으면",
		when: "예전에 같은 업종 사업을 접고 다시 시작했을 때 — 창업으로 보는지",
		startup: { startupForm: "reopen_same" }
	}),
	Y({
		id: "policy-working",
		module: "policy-funding",
		title: "운전자금(인건비 · 원자재) 필요",
		when: "매출은 있는데 운영 자금이 빠듯할 때",
		policy: { purpose: "운전자금" }
	}),
	Y({
		id: "policy-facility",
		module: "policy-funding",
		title: "기계 · 설비 사기(시설자금)",
		when: "설비 투자 견적이 있을 때",
		policy: {
			purpose: "시설자금",
			quoteReady: "있음"
		}
	}),
	Y({
		id: "policy-hiring",
		module: "policy-funding",
		title: "청년 채용 계획과 함께 신청",
		when: "자금과 함께 고용을 늘릴 때 — 가점",
		policy: {
			purpose: "운전자금",
			hiringPlan: "있음",
			youthEmployment: "예정"
		}
	}),
	Y({
		id: "policy-startup",
		module: "policy-funding",
		title: "창업 초기 — 창업자금",
		when: "창업한 지 얼마 안 돼 사업 자금이 필요할 때",
		policy: { purpose: "창업자금" }
	}),
	Y({
		id: "policy-interior",
		module: "policy-funding",
		title: "매장 · 사무실 인테리어(시설자금)",
		when: "사업장을 꾸미거나 리모델링할 때",
		policy: {
			purpose: "시설자금",
			facilityUse: "인테리어"
		}
	}),
	Y({
		id: "policy-refinance",
		module: "policy-funding",
		title: "고금리 대출 갈아타기(대환)",
		when: "금리가 높은 대출 이자가 부담될 때",
		policy: {
			purpose: "운전자금",
			workingCapitalUse: "고금리 대환"
		}
	}),
	Y({
		id: "policy-emergency",
		module: "policy-funding",
		title: "매출이 갑자기 줄어 긴급 경영안정",
		when: "매출 급감 · 거래처 부도 등으로 급히 버텨야 할 때",
		policy: { purpose: "긴급자금" }
	})
];
function nx(e) {
	return e ? tx.find((t) => t.id === e) ?? null : null;
}
function rx(e, t) {
	let n = e.calc ? `&m=calc&c=${e.calc.key}&s=${e.calc.sub}` : "";
	return `${ex[e.module]}?client=${encodeURIComponent(t)}${n}&preset=${encodeURIComponent(e.id)}`;
}
//#endregion
//#region src/tools/employment/lib/eligibility.ts
var ix = {
	recommend: 0,
	maybe: 1,
	exclude: 2
};
function ax(e) {
	let t = ts(e);
	return t.kind === "restricted" ? {
		blocker: `감원 제한 — ${t.window}`,
		caution: ""
	} : t.kind === "unverified" ? {
		blocker: "",
		caution: "★ 감원 이력 — 이 지원금의 제한 기간 · 대상을 운영기관에 확인"
	} : {
		blocker: "",
		caution: ""
	};
}
var ox = { job_sharing: "새로 신청을 받지 않아요 — 2024년 1월부터 신규 지원이 끝났어요(고용노동부 고시)" }, sx = {
	emp_promo: {
		text: "★ 계약직은 1년 이상 계약이고 고시 별표 2 에 적힌 사람(기초생활수급 · 장애인 · 여성가장 · 고령자 2년 초과 계약 등)만 — 이수증과 함께 확인",
		capped: !0
	},
	senior_continue: {
		text: "★ 정년 뒤 재고용 계약이 1년 이상인지 확인",
		capped: !1
	}
};
function cx(e, t, n = M()) {
	let r = [];
	return t.forEach((t) => {
		let i = ps(t, e.region), a = !i.isCustom && ds[i.id]?.match || i.match || {}, o = 0, s = [], c = [], l = [], u = !1;
		if (a.deprecated) {
			r.push({
				program: i,
				status: "exclude",
				score: 0,
				reasons: ["2026년 신규 종료"],
				blockers: [],
				cautions: []
			});
			return;
		}
		if (ox[i.id]) {
			r.push({
				program: i,
				status: "exclude",
				score: 0,
				reasons: [],
				blockers: [ox[i.id]],
				cautions: []
			});
			return;
		}
		if (i.id === "senior_continue" && e.situation === "new" && (e.specials || []).indexOf("정년도달") < 0) {
			r.push({
				program: i,
				status: "exclude",
				score: 0,
				reasons: [],
				blockers: ["정년에 이른 기존 직원을 계속 고용할 때만 — 새로 뽑는 사람은 대상 아님"],
				cautions: []
			});
			return;
		}
		let d = (a.cats || []).some((t) => (e.cats || []).indexOf(t) >= 0);
		if (d && (o += 40, s.push("대상 유형 일치")), a.special && a.special.length && a.special.some((t) => (e.specials || []).indexOf(t) >= 0) && (o += 35, s.push("상황 조건 일치")), a.ageMin != null || a.ageMax != null) {
			let t = e.age != null && Number.isFinite(e.age) ? e.age : null;
			if (t != null) {
				let n = !!a.milExtend && a.ageMax === 34, r;
				n ? (r = Jo(t, e.gender === "male" ? e.milMonths : 0) || "fail", a.ageMin != null && t < a.ageMin && (r = "fail")) : (r = "ok", a.ageMin != null && t < a.ageMin && (r = "fail"), a.ageMax != null && t > a.ageMax && (r = "fail")), r === "ok" ? (o += 15, s.push("나이 요건 충족")) : r === "border" ? (l.push("★ 나이 경계 — 생년월일·입사일·복무기간으로 확인"), u = !0) : c.push("나이 요건 미충족");
			} else d && (l.push("★ 나이 미입력 — 나이 요건 확인"), u = !0);
		}
		if (a.gender && a.gender !== "any" && e.gender && e.gender !== a.gender && c.push(a.gender === "female" ? "여성 대상 제도" : "성별 요건"), a.empTypes && e.empType) {
			a.empTypes.indexOf(e.empType) < 0 ? c.push("채용형태(" + a.empTypes.join("/") + ") 요건") : o += 8;
			let t = e.empType === "계약직" ? sx[i.id] : void 0;
			t && (l.push(t.text), t.capped && (u = !0));
		}
		if (i.id === "regular_convert") {
			if (e.companySize != null && e.companySize < 5 && c.push("피보험자 5인 미만 사업장 제외"), e.companySize != null && e.companySize >= 30) if (n < "2027-01-01") c.push("30인 미만 대상");
			else if (e.age != null && (e.age < cs.min || e.age > cs.max)) c.push(`30인 이상 회사는 비정규직 청년(만 ${cs.min}~${cs.max}세)을 바꿀 때만`);
			else {
				let t = e.age != null;
				l.push(`★ 30인 이상 회사는 우선지원대상 · 중견기업이 비정규직 청년(만 ${cs.min}~${cs.max}세)을 바꿀 때만 — ${t ? "" : "직원 나이 · "}기업 규모 확인`), t || (u = !0);
			}
		} else a.companyMax != null && e.companySize != null && e.companySize >= a.companyMax && c.push(a.companyMax + "인 미만 대상");
		if (a.companyMin != null && e.companySize != null && e.companySize < a.companyMin && c.push(a.companyMin + "인 이상 대상"), a.preApply && e.preApply === !1 && (i.id === "youth_jump" ? (l.push("★ 채용 전에 신청 안 했으면 입사 후 3개월 안에 참여신청 — 지났으면 신청 불가"), u = !0) : c.push("사전신청 필수")), a.bosuFloor && e.aboveFloor === !1 && c.push(`월보수 ${ss(i.id, n, n) / 1e4}만↑ 필요`), e.noLayoff === !1) {
			let e = ax(i.id);
			e.blocker ? c.push(e.blocker) : e.caution && l.push(e.caution);
		}
		let f = e.youthRegion ?? e.region;
		i.id === "youth_jump" && f === "수도권" && e.youthEligible === !1 && (n >= "2027-01-01" ? (l.push("★ 수도권은 취업애로요건이 있거나 직무역량 프로그램을 수료한 청년만(2027년 채용분부터 · 고용노동부 발표) — 수료 여부를 새 지침으로 확인"), u = !0) : c.push("수도권은 취업애로요건 필수")), i.id === "youth_jump" && f === "비수도권" && d && (o += 12, s.push("비수도권: 기업+청년 합산 가능")), i.id === "youth_jump" && (e.companySize != null && Number.isFinite(e.companySize) ? e.companySize < 5 && (l.push("★ 피보험자 5인 미만 — 예외 기업(지식서비스 · 문화콘텐츠 · 신재생에너지 · 미래유망 · 지역주력 · 청년 창업 · 고용위기지역 · 특별고용지원업종)인지 확인"), u = !0) : l.push("★ 회사 규모 미입력 — 5인 이상 우선지원대상기업인지 확인")), i.id === "senior_continue" && d && l.push("★ 60세 이상 피보험자 30% 이하 · 정년을 1년 넘게 운영한 회사가 정년 연장 · 폐지 · 재고용을 취업규칙에 넣어 시행했는지 확인");
		let p;
		p = c.length > 0 && !d && o < 30 ? "exclude" : c.length > 0 ? "maybe" : o >= 55 ? "recommend" : o >= 22 ? "maybe" : "exclude", u && p === "recommend" && (p = "maybe"), r.push({
			program: i,
			status: p,
			score: o,
			reasons: s,
			blockers: c,
			cautions: l
		});
	}), r.sort((e, t) => ix[e.status] === ix[t.status] ? t.score - e.score : ix[e.status] - ix[t.status]), r;
}
//#endregion
//#region src/tools/employment/lib/youthRegion.ts
var lx = /^(서울|경기|인천)/, ux = /(강화군|옹진군|가평군|연천군)/;
function dx(e) {
	let t = String(e ?? "").trim();
	return t ? lx.test(t) ? ux.test(t) ? "비수도권" : "수도권" : "비수도권" : null;
}
//#endregion
//#region src/services/staffSteps.ts
var fx = "근로기준법";
`${fx}`, `${fx}`, `${fx}`, `${fx}`, `${fx}`, new Map([
	{
		kind: "youth",
		chip: "청년",
		who: "청년",
		what: "채용",
		ask: "뽑으셨나요?",
		did: "뽑았어요",
		dayLabel: "출근한 날",
		program: "youth_jump",
		programName: "청년일자리도약장려금",
		q: "hireYouth",
		applyFirst: !0
	},
	{
		kind: "hire",
		chip: "아직 몰라요",
		who: "직원",
		what: "채용",
		ask: "뽑으셨나요?",
		did: "뽑았어요",
		dayLabel: "출근한 날",
		program: "",
		programName: "",
		q: "hireAny",
		applyFirst: !1
	},
	{
		kind: "senior",
		chip: "만 60세 이상",
		who: "만 60세 이상",
		what: "채용",
		ask: "뽑으셨나요?",
		did: "뽑았어요",
		dayLabel: "출근한 날",
		program: "senior_intern",
		programName: "시니어 인턴십",
		q: "hireSenior",
		applyFirst: !0
	},
	{
		kind: "woman",
		chip: "경력단절 여성",
		who: "경력단절 여성",
		what: "채용",
		ask: "뽑으셨나요?",
		did: "뽑았어요",
		dayLabel: "출근한 날",
		program: "saeil_women",
		programName: "새일여성인턴",
		q: "hireWoman",
		applyFirst: !0
	},
	{
		kind: "disabled",
		chip: "장애인",
		who: "장애인",
		what: "채용",
		ask: "뽑으셨나요?",
		did: "뽑았어요",
		dayLabel: "출근한 날",
		program: "disabled_emp",
		programName: "장애인 고용장려금",
		q: "hireDisabled",
		applyFirst: !1
	},
	{
		kind: "convert",
		chip: "계약직을 정규직으로",
		who: "계약직",
		what: "정규직 전환",
		ask: "정규직으로 바꾸셨나요?",
		did: "바꿨어요",
		dayLabel: "정규직이 된 날",
		program: "regular_convert",
		programName: "정규직 전환 지원금",
		q: "contract",
		applyFirst: !0
	},
	{
		kind: "leave",
		chip: "육아휴직",
		who: "직원",
		what: "육아휴직",
		ask: "휴직을 시작하셨나요?",
		did: "시작했어요",
		dayLabel: "휴직을 시작한 날",
		program: "parental_leave",
		programName: "육아휴직 지원금",
		q: "childcare",
		applyFirst: !1
	}
].map((e) => [e.kind, e]));
var px = (e) => e.when ? e.when.length === 7 ? `${e.when}-01` : e.when : "", mx = (e) => (e.hirePlans ?? []).filter((e) => e.status === "planned").sort((e, t) => (px(e) || "9999").localeCompare(px(t) || "9999")), hx = /* @__PURE__ */ new Set([
	"서울",
	"경기",
	"인천"
]);
function gx(e) {
	let t = Ip(e.address).sido;
	return t ? {
		region: hx.has(t) ? "수도권" : "비수도권",
		known: !0
	} : {
		region: "수도권",
		known: !1
	};
}
function _x(e, t, n = M()) {
	let { region: r, known: i } = gx(t), a = cx({
		...e,
		milMonths: 0,
		region: r,
		youthRegion: dx(t.address),
		companySize: t.employeeCount,
		preApply: !0,
		noLayoff: !0,
		aboveFloor: !0,
		youthEligible: !0
	}, Object.values(ds), n);
	return {
		rows: a,
		rec: a.filter((e) => e.status === "recommend"),
		maybe: a.filter((e) => e.status === "maybe"),
		region: r,
		known: i
	};
}
var vx = [
	{
		q: "hireYouth",
		preset: "emp-youth",
		program: "youth_jump",
		label: "청년 채용 계획",
		hire: !0
	},
	{
		q: "hireSenior",
		preset: "emp-senior",
		program: "senior_intern",
		label: "만 60세 이상 채용 계획",
		hire: !0
	},
	{
		q: "hireWoman",
		preset: "emp-woman",
		program: "saeil_women",
		label: "경력단절 여성 채용 계획",
		hire: !0
	},
	{
		q: "hireDisabled",
		preset: "emp-disabled",
		program: "disabled_emp",
		label: "장애인 채용 계획",
		hire: !0
	},
	{
		q: "childcare",
		preset: "emp-childcare",
		program: "parental_leave",
		label: "육아휴직 직원"
	},
	{
		q: "contract",
		preset: "emp-convert",
		program: "regular_convert",
		label: "계약직 직원",
		when: "정규직으로 바꾸면 "
	},
	{
		q: "retireKeep",
		preset: "emp-retire-keep",
		program: "senior_continue",
		label: "정년이 된 직원",
		when: "계속 고용하면 "
	}
], yx = (e, t) => mx(e).find((e) => e.kind === gn(t) && (e.when || e.count));
function bx(e, t, n = M()) {
	let r = vx.filter((n) => Bi(e, n.q) === "yes" && (n.hire || t.employeeCount !== 0));
	for (let i of r) {
		let a = nx(i.preset);
		if (!a?.hiring) continue;
		let { rec: o, maybe: s } = _x(a.hiring, t, n), c = [...o, ...s].find((e) => e.program.id === i.program && !e.blockers.length);
		if (!c) continue;
		let l = c.program, u = c.cautions.find((e) => !e.includes("나이 미입력"))?.replace(/\([^)]*\)/g, "") ?? "", d = i.program === "regular_convert" && (t.employeeCount ?? 0) >= 30 ? `만 ${cs.max}세 이하를 ${i.when}` : i.when ?? "", f = r.filter((e) => e !== i).map((e) => e.label), p = !!i.hire && l.match.preApply, m = yx(e, i.q);
		return {
			label: i.label,
			headline: `말씀하신 ${i.label}${m ? `(${vn(m, n)})` : ""} — ${d}${l.name} 후보예요`,
			detail: [
				p ? "뽑기 전에 신청할 것부터 확인" : "",
				u,
				f.length ? `그 밖에 말씀하신 것 · ${f.join(" · ")}` : "",
				"요건 · 금액은 상황 예시에서 · 1차 후보"
			].filter(Boolean).join(" · "),
			missing: ["4대보험 가입자 명부"],
			preset: i.preset,
			say: `대표님, 지난번에 ${m?.when ? `${_n(m.when, n)}에 ` : ""}${i.label}이 있다고 하셨죠. ${d}${P(l.name, "을/를")} 검토해 볼 만해요.${p ? " 뽑기 전에 신청할 것이 있어서 시기부터 맞춰야 해요." : ""}`
		};
	}
	if (!r.some((e) => e.hire) && Bi(e, "hireAny") === "yes") {
		let t = yx(e, "hireAny");
		return {
			label: "직원 채용 계획",
			headline: `말씀하신 직원 채용 계획${t ? `(${vn(t, n)})` : ""} — 어떤 분을 뽑는지에 따라 먼저 신청할 것이 있어요`,
			detail: "청년 · 만 60세 이상 · 경력단절 여성은 뽑기 전에 신청부터 · 요건 · 금액은 상황 예시에서 · 1차 후보",
			missing: ["4대보험 가입자 명부"],
			preset: "emp-youth",
			say: `대표님, 지난번에 ${t?.when ? `${_n(t.when, n)}에 ` : ""}직원을 새로 뽑으신다고 하셨죠. 어떤 분을 뽑으시느냐에 따라 뽑기 전에 먼저 신청할 것이 있어요.`
		};
	}
	return null;
}
function xx(e, t) {
	let n = (t) => Bi(e, t) === "yes", r = "대표님 말씀으로 본 1차 후보", i = t.salary ? [] : ["대표 급여"], a = [...t.shares ? [] : ["주주명부"], ...t.statements ? [] : ["최근 재무제표"]], o = [];
	return n("loan") && !t.loan && o.push({
		label: "가지급금",
		headline: t.statements ? "말씀하신 가지급금 — 받아 둔 재무제표에서는 못 찾았어요 · 잔액만 여쭤보면 해마다 새는 돈을 계산해요" : "말씀하신 가지급금 — 재무제표로 잔액을 확인하면 해마다 새는 돈을 계산해요",
		detail: r,
		missing: [t.statements ? "가지급금 잔액" : "최근 재무제표", ...i],
		preset: "tax-loan",
		say: t.statements ? "대표님, 지난번에 가지급금이 있다고 하셨죠. 보내 주신 재무제표에서는 바로 보이지 않아서요 — 지금 잔액이 얼마쯤인지 알려 주시면, 그대로 둘 때 해마다 얼마가 새는지 보여 드릴 수 있어요." : "대표님, 지난번에 가지급금이 있다고 하셨죠. 재무제표로 잔액만 확인하면, 그대로 둘 때 해마다 얼마가 새는지 보여 드릴 수 있어요."
	}), n("retire") && !(t.ceoStart && t.salary) && o.push({
		label: "대표 퇴직금",
		headline: `말씀하신 대표 퇴직금 — ${[t.ceoStart ? "" : "취임일", t.salary ? "" : "급여"].filter(Boolean).join(" · ")}만 알면 한도와 세금을 계산해요`,
		detail: r,
		missing: [...t.ceoStart ? [] : ["대표 취임일"], ...i],
		preset: "tax-retire",
		say: "대표님, 지난번에 퇴임 · 퇴직금 이야기를 하셨죠. 취임하신 날과 급여를 알면 지금 받으실 수 있는 한도와 세금을 바로 계산해 드려요."
	}), n("succession") && o.push({
		label: "자녀 지분 이전",
		headline: `말씀하신 자녀 지분 이전 — ${a.length ? `${P(a.map((e) => e.replace("최근 ", "")).join(" · "), "을/를")} 받으면` : "받아 둔 주주명부 · 재무제표로"} 증여 · 승계 길을 견줘요`,
		detail: r,
		missing: a,
		preset: "tax-succession",
		say: `대표님, 지난번에 자녀분께 지분을 넘기실 계획이 있다고 하셨죠. ${a.length === 2 ? "주주명부와 재무제표를 주시면" : a.length ? `${P(a[0].replace("최근 ", ""), "을/를")} 주시면` : "받아 둔 주주명부와 재무제표로"} 어떤 길이 세금이 덜 드는지 견줘 드려요.`
	}), o;
}
//#endregion
//#region src/services/keepRights.ts
var Sx = (e) => ({
	openDays: e.openDays,
	byDays: e.byDays ?? 0,
	...e.graceDaysAfter ? { graceDays: e.graceDaysAfter } : {}
}), Cx = "https://www.law.go.kr", wx = {
	ahead: 120,
	valid: 3,
	byDays: 0,
	law: "인증기관 갱신심사 일정(3년)",
	url: ""
}, Tx = {
	ahead: 60,
	byDays: 0,
	graceMonths: 6,
	url: `${Cx}/법령/특허료등의징수규칙`
}, Ex = As.venture.dated.find((e) => e.from), Dx = {
	venture: {
		label: "벤처기업확인서",
		valid: 3,
		re: /^벤처(?!\s*(?:투자|캐피탈))/,
		field: "벤처기업",
		ahead: Ex.noticeDays,
		openMonths: 6,
		byDays: Ex.byDays ?? 140,
		law: "벤처기업확인요령 제19조(고시 제2026-68호)",
		url: `${Cx}/LSW/admRulLsInfoP.do?admRulSeq=2100000284090`
	},
	innobiz: {
		label: "이노비즈 확인서",
		valid: 3,
		re: /이노\s*비즈|inno-?\s*biz|기술\s*혁신형/i,
		field: "이노비즈",
		ahead: 110,
		...Sx(As.innobiz.rule),
		law: "기술혁신형 중소기업 운영규정 제15조",
		url: "https://www.innobiz.net/"
	},
	mainbiz: {
		label: "메인비즈 확인서",
		valid: 3,
		re: /메인\s*비즈|main-?\s*biz|경영\s*혁신형/i,
		field: "메인비즈",
		ahead: 110,
		...Sx(As.mainbiz.rule),
		law: "경영혁신형 중소기업 운영규정 제15조",
		url: "https://www.smes.go.kr/mainbiz/"
	},
	women: {
		label: "여성기업 확인서",
		valid: 3,
		re: /^여성\s*기업/,
		field: "여성기업",
		ahead: 45,
		openMonths: 1,
		byDays: 0,
		law: "여성기업 확인요령 제8조",
		url: `${Cx}/LSW/admRulLsInfoP.do?admRulSeq=2100000255274`
	},
	direct: {
		label: "직접생산확인증명서",
		valid: 2,
		re: /^직접\s*생산/,
		field: "직접생산확인",
		ahead: 45,
		openDays: 30,
		byDays: 0,
		law: "판로지원법 시행규칙 제5조 · 공공구매종합정보망 안내",
		url: "https://www.smpp.go.kr/"
	},
	iso9001: {
		label: "ISO 9001 인증서",
		re: /ISO\s*9001/i,
		field: "ISO 9001",
		...wx
	},
	iso14001: {
		label: "ISO 14001 인증서",
		re: /ISO\s*14001/i,
		field: "ISO 14001",
		...wx
	},
	iso45001: {
		label: "ISO 45001 인증서",
		re: /ISO\s*45001/i,
		field: "ISO 45001",
		...wx
	},
	patent: {
		label: "특허",
		re: /^특허(?!\s*(?:출원|법인|사무소|우선|전략))/,
		field: "특허",
		yearly: { term: 20 },
		...Tx,
		law: "특허법 제79조 · 제81조 · 특허료 등의 징수규칙 제8조"
	},
	utility: {
		label: "실용신안",
		re: /^실용\s*신안/,
		field: "실용신안",
		yearly: { term: 10 },
		...Tx,
		law: "실용신안법 제22조 · 특허료 등의 징수규칙 제8조"
	},
	design: {
		label: "디자인",
		re: /^디자인(?:\s*(?:등록|권)|\s*\d|$)/,
		field: "디자인",
		yearly: { term: 20 },
		...Tx,
		law: "디자인보호법 제91조 · 특허료 등의 징수규칙 제8조"
	},
	trademark: {
		label: "상표",
		re: /^상표/,
		field: "상표",
		years: 10,
		ahead: 180,
		openMonths: 12,
		byDays: 0,
		graceMonths: 6,
		law: "상표법 제83조 · 제84조",
		url: `${Cx}/법령/상표법`
	}
}, Ox = Object.keys(Dx), kx = /^\d{4}-\d{2}-\d{2}$/, Ax = (e, t) => {
	let [n, r, i] = e.split("-").map(Number), a = new Date(Date.UTC(n, r - 1 + t + 1, 0)).getUTCDate();
	return new Date(Date.UTC(n, r - 1 + t, Math.min(i, a))).toISOString().slice(0, 10);
}, jx = /기업|중소기업|확인|인증|등록|증명|유효|기간|번호|여부|만료|보유|현황|건수|건|서|증|권|원부|일|갱신본|최신|사본|원본|품질|환경|안전보건|경영|시스템|20\d\d|\d+|[\s()·:：/,.-]/g;
function Mx(e) {
	let t = zx(e).trim(), n = Ox.filter((e) => Dx[e].re.test(t) || e.startsWith("iso") && /ISO/i.test(t) && t.includes(e.slice(3)));
	return n.length ? {
		kinds: n,
		more: n.reduce((e, t) => e.replace(new RegExp(Dx[t].re.source.replace("^", ""), "gi"), ""), t.replace(/ISO/gi, "")).replace(/실용\s*신안|상표|특허|디자인/g, "").replace(jx, "") !== ""
	} : {
		kinds: n,
		more: !1
	};
}
var Nx = (e) => !!Dx[e].yearly || e === "trademark", Px = {
	10: "patent",
	20: "utility",
	30: "design",
	40: "trademark",
	41: "trademark",
	45: "trademark"
}, Fx = (e) => e.replace(/\s*\(\d+\)$/, ""), Ix = (e) => {
	let { kinds: t, more: n } = Mx(Fx(e));
	return t.length > 0 && !n;
}, Lx = (e) => `${e.slice(0, 4)}년 ${Number(e.slice(5, 7))}월 ${Number(e.slice(8, 10))}일`, Rx = Ox.map((e) => ({
	k: e,
	re: new RegExp(Dx[e].re.source.replace("^", ""), "gi")
})), zx = (e) => e.replace(/(?:[가-힣]{2,4}지방\s*)?중소\s*벤처\s*기업\s*(?:부|청|진흥\s*공단)?\s*(?:장관|장)?|벤처\s*기업\s*협회/g, " "), Bx = (e) => {
	let t = zx(e);
	return t.replace(/(ISO\s*)?(9001|14001|45001)(?!\d)/gi, (e, n, r, i) => /\d/.test(t[i - 1] ?? "") ? e : `ISO ${r}`);
}, Vx = (e) => {
	let t = Bx(e);
	return Rx.filter(({ re: e }) => t.search(e) >= 0).map(({ k: e }) => e);
}, Hx = (e) => Rx.reduce((e, { re: t }) => e.replace(t, " "), Bx(e)).replace(/ISO|실용\s*신안|특허|상표|디자인/gi, " ");
function Ux(e, t) {
	let n = t.length ? [{
		kinds: t,
		from: 0,
		to: 0
	}] : [];
	for (let r of ei(e)) {
		let e = Vx(r.words), i = n[n.length - 1];
		e.length && (!i || !e.every((e) => i.kinds.includes(e)) || !t.length && i.to > i.from) ? n.push({
			kinds: e,
			from: r.from,
			to: r.to
		}) : i && (i.to = r.to);
	}
	let r = n.filter((e) => e.to > e.from).map((t) => ({
		...t,
		text: e.slice(t.from, t.to)
	})), i = r[r.length - 1];
	return r.length > 1 && Zr.test(i.text) && Kr(i.text).length && r.slice(0, -1).every((e) => !Kr(e.text).length) ? [{
		kinds: [...new Set(r.flatMap((e) => e.kinds))],
		text: e.slice(r[0].from, i.to)
	}] : r.map((e) => ({
		kinds: e.kinds,
		text: e.text
	}));
}
var Wx = /^(?:보유\s*)?(?:인증서?|지식\s*재산권?|산업\s*재산권?|지재권)\s*(?:보유)?\s*(?:현황|내역|목록)?$/, Gx = (e) => !e.ask && !!(e.until || e.regOn);
function Kx(e, t = "") {
	let n = /* @__PURE__ */ new Map(), r = (e) => {
		let t = n.get(e.id);
		if (!t) return void n.set(e.id, e);
		if (Nx(e.kind) && !qx(e) && e.regOn && e.rank === 3 && t.rank === 3 && e.field !== t.field) return r({
			...e,
			id: `${e.id}-${[...n.keys()].filter((t) => t.startsWith(e.id)).length + 1}`
		});
		(Gx(e) === Gx(t) ? Gx(e) ? Nx(e.kind) && e.rank !== t.rank ? e.rank > t.rank : e.until > t.until : e.ask && !t.ask : Gx(e)) && n.set(e.id, {
			...e,
			field: e.field || t.field
		});
	}, i = (e, t, n, r, i) => {
		let a = Dx[e], o = i.regOn ?? "", s = a.yearly ? "" : i.until || (a.years && o ? Ax(o, a.years * 12) : "");
		return {
			id: t ? `${e}-${t}` : Nx(e) && (o || s) ? `${e}-${o || s}` : e,
			kind: e,
			name: t ? `${a.label} 제${t}호` : a.label,
			field: n,
			until: s,
			regOn: o,
			filedOn: i.filedOn ?? "",
			paidTo: a.yearly ? i.paidTo ?? "" : "",
			...i.ask ? { ask: i.ask } : {},
			rank: r
		};
	}, a = (e, n, r, a, o = "", s = !1, c = !1) => e.flatMap((l) => {
		if (!Nx(l)) {
			let e = pi(n, Hx, c, t);
			return e.held ? [i(l, "", r, a, {
				until: e.until,
				...e.ask ? { ask: n.trim() } : {}
			})] : [];
		}
		if (l !== e.find(Nx)) return [];
		let u = Qr(n);
		return u.flatMap((e) => {
			let n = e.no || (u.length === 1 ? o : ""), d = hi(e.text, n !== "", Hx, c, t, (n ? Px[n.slice(0, 2)] : l) === "trademark");
			return !d.held || s && !n && !d.reg && !d.until ? [] : [i(n ? Px[n.slice(0, 2)] : l, n, r, u.length > 1 ? Math.min(a, 2) : a, {
				until: d.until,
				regOn: d.reg,
				filedOn: d.filed,
				paidTo: d.paid,
				...d.ask ? { ask: e.text.trim() } : {}
			})];
		});
	}), o = (e, t) => {
		let n = Wx.test(e), i = n || /^ISO/i.test(e) && !/\d{4,5}/.test(e), { kinds: o, more: s } = i ? {
			kinds: [],
			more: !1
		} : Mx(e);
		if (!o.length && !i) return;
		let c = /(만료일?|유효\s*기간|유효\s*기한|등록일)\s*$/.exec(e)?.[1], l = Jr(c && /^[^가-힣A-Za-z~]*$/.test(t.trim()) ? `${c} ${t.trim()}` : t), u = Xr(Jr(e))[0]?.no ?? "", d = o.length === 1 ? 3 : 2;
		Ux(l, n && !Vx(l).length && Xr(l).length ? ["patent"] : o).forEach((t, n) => {
			let c = n === 0 && !i;
			if (!(c && s && !Nx(o[0]))) for (let n of a(t.kinds, t.text, c ? e : "", c ? d : 2, c ? u : "", c && s, i)) r(n);
		});
	}, s = /* @__PURE__ */ new Set();
	for (let t of e.customFields ?? []) !t.label.trim() || !t.value.trim() || (s.add(t.label.trim()), o(t.label.trim(), t.value));
	for (let [t, n] of Object.entries(e.factValues ?? {})) {
		let e = t.startsWith("cf:") ? t.slice(3).trim() : "";
		e && !s.has(e) && String(n).trim() && o(e, String(n));
	}
	for (let t of ce(e)) {
		let a = e.documents?.[t.key];
		if (!(!a?.received || typeof a.validUntil != "string" || !kx.test(a.validUntil) || !Ix(t.label))) for (let e of Mx(Fx(t.label)).kinds) Dx[e].yearly || Nx(e) && [...n.values()].some((t) => t.kind === e && t.until === a.validUntil) || r(i(e, "", "", 3, { until: a.validUntil }));
	}
	for (let t of [F(e, "certifications"), F(e, "patents")]) for (let e of Ux(Jr(t), Xr(Jr(t)).length && !Vx(t).length ? ["patent"] : [])) for (let t of a(e.kinds, e.text, "", 1, "", !1, !0)) {
		let e = [...n.values()].filter((e) => e.kind === t.kind);
		(Nx(t.kind) ? !(t.id === t.kind && e.length) && !(n.has(t.id) && Gx(n.get(t.id))) : !e.some(Gx)) && r(t);
	}
	let c = [...n.values()], l = (e) => e.name === Dx[e.kind].label;
	return c.map(({ rank: e, ...t }) => ({
		...t,
		name: Nx(t.kind) && l(t) && (t.regOn || t.until) && c.filter((e) => e.kind === t.kind && l(e)).length > 1 ? `${t.name}(${t.regOn ? `${Lx(t.regOn)} 등록` : `${Lx(t.until)}까지`})` : t.name,
		field: t.field || (qx(t) ? `${Dx[t.kind].field} ${qx(t)}` : Dx[t.kind].field)
	}));
}
var qx = (e) => /^\d{2}-\d{7}$/.exec(e.id.slice(e.kind.length + 1))?.[0] ?? "", Jx = {
	ok: !1,
	because: ""
}, Yx = /소프트웨어|프로그램|개발|시스템|솔루션|플랫폼|데이터|게임|웹|앱|인공\s*지능|AI/i, Xx = /설계|디자인|엔지니어|연구|시험|분석|개발/, Zx = /연구소|전담\s*부서|연구\s*개발|R\s*&\s*D|알앤디|벤처|특허/i;
function Qx(e, t) {
	let n = [
		F(e, "businessCategory"),
		F(e, "businessItem"),
		e.industry ?? ""
	], r = _a(...n);
	if (Kx(e).some((e) => !e.ask && ["patent", "utility"].includes(e.kind))) return {
		ok: !0,
		because: "특허를 가지고 계시니"
	};
	if (r.includes("manufacturing")) return {
		ok: !0,
		because: "제품을 직접 만드시니"
	};
	let i = n.join(" ");
	return r.includes("ict") && Yx.test(i) ? {
		ok: !0,
		because: "프로그램 · 서비스를 직접 개발하시니"
	} : r.some((e) => e === "professional" || e === "consulting" || e === "licensed_pro") && Xx.test(i) ? {
		ok: !0,
		because: "설계 · 디자인 · 개발 같은 일을 직접 하시니"
	} : Tm(e, t).certs.some((e) => e === "venture" || e === "innobiz") ? {
		ok: !0,
		because: "기술을 인정받은 회사이시니"
	} : Zx.test([...e.sales?.interests ?? [], e.sales?.concern ?? ""].join(" ")) || ["venture", "patent"].some((t) => b(s(e.services, t))) ? {
		ok: !0,
		because: ""
	} : Jx;
}
//#endregion
//#region src/services/insightLabels.ts
var $x = (e) => e.tone === "need" && !e.quiet || !!e.heard;
//#endregion
//#region src/services/clientInsights.ts
function X(e) {
	return !Number.isFinite(e) || e <= 0 ? "" : e >= 1e8 ? `${(e / 1e8).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}억원` : `${Math.round(e / 1e4).toLocaleString("ko-KR")}만원`;
}
var eS = (e) => `?client=${encodeURIComponent(e.id)}`, tS = ({ record: e, today: t, notices: n }) => {
	let r = Dm(e, t), i = rm(n, r, t), a = i.filter((e) => e.verdict === "fit"), o = i.filter((e) => e.verdict === "check"), s = e.fundingApplications.filter((e) => e.noticeId && e.status === "watching"), c = [
		r.sido ? "" : "회사 주소",
		r.years ? "" : "설립일",
		r.industry.trim() ? "" : "업종"
	].filter(Boolean), l = `/grants?view=clients&client=${encodeURIComponent(e.id)}`;
	if (n.length === 0) return {
		key: "grants",
		label: "지원사업",
		tone: "need",
		headline: "아직 받아 둔 공고가 없어요",
		detail: "기업마당 공고(매일 아침 9시)나 직접 넣은 공고가 있으면 이 업체 조건에 맞는 것을 바로 골라 드려요.",
		missing: [],
		openPath: l,
		openLabel: "지원사업 알림",
		action: null
	};
	if (a.length > 0) {
		let e = [...s].filter((e) => e.applyDueDate).sort((e, t) => e.applyDueDate.localeCompare(t.applyDueDate))[0], t = a.map((e) => e.notice.amountText.trim()).find(Boolean);
		return {
			amount: t ? `공고 금액 ${t}` : void 0,
			key: "grants",
			label: "지원사업",
			tone: "good",
			headline: `가능성 높은 지원사업 ${a.length}건${s.length ? ` · 도전 체크 ${s.length}건` : ""}`,
			detail: e ? `${e.programName} — 마감 ${Number(e.applyDueDate.slice(5, 7))}/${Number(e.applyDueDate.slice(8, 10))}` : s.length ? s[0].programName : "해 볼 만한 공고에 ☆ 도전해 볼 만함 을 누르면 그 마감만 챙겨 드려요",
			missing: Om(r).filter((e) => e === "직원 수" || e === "매출"),
			openPath: l,
			openLabel: "맞는 공고 보기",
			action: null
		};
	}
	if (c.length) return {
		key: "grants",
		label: "지원사업",
		tone: "need",
		headline: `${P(c.join(" · "), "을/를")} 알면 맞는 공고를 골라요`,
		detail: `지금 확인 필요 ${o.length}건`,
		missing: c,
		openPath: l,
		openLabel: "지원사업 알림",
		action: null
	};
	let u = Mm(n, r, t, {
		expired: Tm(e, t).expired,
		clientId: e.id
	}), d = u.length ? `한 가지만 갖추면 공고가 더 맞아요 — ${Nm(u)}` : "";
	return o.length ? {
		key: "grants",
		label: "지원사업",
		tone: "maybe",
		headline: `확인하면 맞을 수 있는 공고 ${o.length}건`,
		detail: [o[0].reasons.filter((e) => e.state === "unknown").map((e) => e.label).join(" · ") + " 확인", d].filter(Boolean).join(" · "),
		missing: [],
		openPath: l,
		openLabel: "확인할 공고 보기",
		action: null
	} : {
		key: "grants",
		label: "지원사업",
		tone: "no",
		headline: "지역 · 업력 · 업종까지 맞는 공고가 지금은 없어요",
		detail: d || "새 공고가 들어오면(매일 아침 9시) 여기에 바로 보여요.",
		missing: [],
		openPath: l,
		openLabel: "지원사업 알림",
		action: null
	};
};
function nS(e, t) {
	if (!t || !e.length) return "";
	let n = (e) => e.replace(/\s*\(.*\)\s*$/, ""), r = e.filter((e) => e.status === "요청 필요").map((e) => n(e.label)), i = `준비 서류 ${e.length - r.length}/${e.length}`;
	return r.length ? `${i} — 아직 ${r.slice(0, 3).join(", ")}${r.length > 3 ? ` 외 ${r.length - 3}` : ""}` : `${i} — 다 있어요`;
}
var rS = ({ record: e, facts: t, today: n }) => {
	let { input: r, saved: i, core: a, missing: o, assumed: s, ev: c } = Fv(e, t, n), l = `/tools/policy-funding/diagnosis${eS(e)}`;
	if (a.length) return {
		key: "policy-funding",
		label: "정책자금",
		tone: "need",
		headline: `${P(a.join(" · "), "을/를")} 알면 바로 판정해요`,
		detail: "사업자등록증을 올리면 설립일 · 업종이 저절로 들어가요.",
		missing: a,
		openPath: l,
		openLabel: "정책자금 진단",
		action: null
	};
	let u = rv(r), d = u.likelihoodLevel ?? u.headline?.level ?? "보통", f = s.includes("직원 수") && !i?.touched.has("employees"), p = o.includes("매출") && !(i && (i.touched.has("revenue") || i.touched.has("lastYearRevenue"))), m = d === "높음" ? f ? "maybe" : "good" : d === "보통" ? "maybe" : "no", h = u.headline?.reasons[0] ?? u.nextAction, g = [p ? "매출" : "", f ? "직원 수" : ""].filter(Boolean), _ = nS(u.documentChecks ?? [], (c.input.haveDocs ?? []).length > 0), v = qv(e, n), y = (m === "good" || m === "maybe") && (!v || v.state === "preparing") ? Zv(u.documentChecks ?? [], c.want) : null, b = y ? Qv(e, y, u.topAgency) : "", x = i ? {
		years: i.input.years === iv.years && !i.touched.has("years"),
		age: (i.input.ceoAge ?? "미확인") === "미확인" && !i.touched.has("ceoAge")
	} : {}, S = m === "good" || m === "maybe" ? Cv(r, u, t, n, x) : null, C = Ih(n) ? u.kosme ?? null : null, w = C ? Zh(e, n) : {
		again: "",
		check: ""
	}, T = C && C.state !== "closed" ? Oh(t.address) : [], E = C ? [
		C.state === "closed" ? "" : w.again || w.check,
		C.line + (T.length ? `(맡는 곳 ${T.join(" 또는 ")})` : ""),
		C.state === "closed" ? "" : Hh(n, t.address)
	].filter(Boolean).join(" · ") : "", D = sg(n) && (!C || C.state === "closed") && u.semas && u.semas.state !== "none" ? u.semas : null, O = D && D.state !== "closed" ? hg(e, n) : "", k = D && D.state !== "closed" ? cg(t.address) : [], A = D && D.state === "open" && !O ? ug(D, n) : null, j = D ? [
		O,
		D.line + (k.length ? `(맡는 곳 소진공 ${k.join(" 또는 ")})` : ""),
		A?.when ? `${A.fund.name} 접수 ${A.when}` : ""
	].filter(Boolean).join(" · ") : "", ee = (C && !v && C.state !== "closed" && !w.check ? Gh(C, w.again, n, t.address) : "") || (D && !v && !O ? dg(D, n) : "");
	return {
		key: "policy-funding",
		label: "정책자금",
		tone: m,
		headline: `진행 가능성 ${d} · 추천 기관 ${u.topAgency}`,
		detail: [
			v?.text ?? "",
			g.length ? `${h} · ${P(g.join(" · "), "을/를")} 알면 더 정확해요${f ? "(지금은 직원 1~4명 · 소상공인으로 가정)" : ""}` : h,
			D && D.state !== "closed" ? j : "",
			E,
			D && D.state === "closed" ? j : "",
			S?.card ?? "",
			...c.notes.slice(0, 3),
			_
		].filter(Boolean).join(" · "),
		missing: [
			...p ? ["매출(재무제표 · 크레탑)"] : [],
			...f ? ["직원 수(4대보험 가입자 명부)"] : [],
			...c.want.length ? [`체납 확인 — ${c.want.join(" · ")}`] : []
		],
		openPath: l,
		openLabel: "정책자금 진단 열기",
		action: (m === "good" || m === "maybe") && !v ? `정책자금 상담 — ${u.topAgency} 쪽으로 준비` : null,
		...v ? { busy: {
			card: v.text,
			customer: v.customer
		} } : {},
		...S ? { soon: {
			on: S.on,
			why: S.why,
			customer: S.customer
		} } : {},
		...ee ? { now: ee } : {},
		...y && b ? { request: {
			label: `아직 받을 서류 ${y.items.length}가지 요청 문구`,
			title: "정책자금 신청 서류 요청 문구",
			description: `서류함에 이미 있는 서류는 뺐습니다. ${y.ours.length ? `${y.ours.join(" · ")}는 대표님이 직접 쓰시는 글이라 넣지 않았어요. ` : ""}어디서 떼는지 함께 적었습니다.`,
			text: b,
			count: y.items.length
		} } : {}
	};
}, iS = [
	"의정부시",
	"구리시",
	"하남시",
	"고양시",
	"수원시",
	"성남시",
	"안양시",
	"부천시",
	"광명시",
	"과천시",
	"의왕시",
	"군포시"
], aS = ["남양주시", "시흥시"], oS = ["강화군", "옹진군"], sS = [
	"서구",
	"연수구",
	"중구",
	"남동구",
	"서해구",
	"검단구",
	"영종구"
];
function cS(e, t) {
	return t ? e === "경기" ? iS.includes(t) ? "yes" : aS.includes(t) ? "unknown" : "no" : oS.includes(t) ? "no" : sS.includes(t) ? "unknown" : "yes" : "unknown";
}
function lS(e) {
	let t = /중소기업\s*(확인|기준)/;
	return Ei(e).some(([e, n]) => t.test(`${e} ${n}`)) || t.test(F(e, "certifications")) ? !0 : !!e.documents?.smeCertificate?.received;
}
function uS(e) {
	let { sido: t, city: n } = Ip(e), r = Oy(e);
	return t === "서울" ? {
		region: "seoul",
		over: "yes",
		popDecline: "no",
		zone27: r
	} : t === "경기" || t === "인천" ? {
		region: "gyeonggi_incheon",
		over: cS(t, n),
		popDecline: n ? Iy.includes(n) ? "yes" : "no" : "",
		zone27: r
	} : [
		"부산",
		"대구",
		"광주",
		"대전",
		"울산"
	].includes(t) ? {
		region: "metro_city",
		over: "no",
		popDecline: "",
		zone27: r
	} : t ? {
		region: "other_local",
		over: "no",
		popDecline: "",
		zone27: r
	} : {
		region: "",
		over: "",
		popDecline: "",
		zone27: ""
	};
}
function dS(e) {
	let { region: t, over: n, popDecline: r, zone27: i } = uS(e.address);
	return {
		...Nb,
		popDecline: r,
		zone27: i,
		ventureDate: e.ventureConfirmedAt ?? "",
		businessType: e.businessType,
		birthDate: e.representativeBirth,
		startupDate: e.establishedAt,
		industry: e.industry || "",
		region: t,
		overconcentration: n,
		startupForm: e.startupSaid ?? ""
	};
}
function fS(e, t) {
	let n = [], r = { ...e };
	!r.businessType && t.businessType && (r.businessType = t.businessType, n.push("사업자 유형")), !r.birthDate && t.representativeBirth && (r.birthDate = t.representativeBirth, n.push("대표자 생년월일")), !r.startupDate && t.establishedAt && (r.startupDate = t.establishedAt, n.push("창업일")), (!r.startupForm || r.startupForm === "unknown") && t.startupSaid && (r.startupForm = t.startupSaid, n.push("창업 형태"));
	let i = r.industryPicked ? null : Ma(r.industry, t.industry, t.industryWas);
	if ((!r.industry && t.industry || i) && (r.industry = i ?? t.industry, n.push("업종")), r.ventureDate === void 0 && t.ventureConfirmedAt && (r.ventureDate = t.ventureConfirmedAt, n.push("벤처 확인일")), !r.region && t.address) {
		let e = uS(t.address);
		e.region && (r.region = e.region, !r.overconcentration && e.over && (r.overconcentration = e.over), !r.popDecline && e.popDecline && (r.popDecline = e.popDecline), n.push("사업장 지역(주소)"));
	}
	if (!r.zone27 && t.address) {
		let e = uS(t.address);
		e.zone27 && e.region === r.region && (r.zone27 = e.zone27);
	}
	return {
		next: r,
		filled: n
	};
}
function pS(e) {
	let t = null;
	for (let n of e?.toolResults ?? []) {
		if (n.toolKey !== "startup-tax") continue;
		let e = n.data?.form;
		!e || typeof e != "object" || Array.isArray(e) || (!t || Date.parse(n.createdAt) > Date.parse(t.at)) && (t = {
			form: Rb(e),
			at: n.createdAt
		});
	}
	return t;
}
function mS(e) {
	let t = zb(e.id), n = Vb(e.id), r = Ub(e.id), i = r && (!n || Date.parse(r) > Date.parse(n)) ? r : n, a = pS(e), o = !!t && (Wb(e.id, t) || !!r);
	return t && o && (!a || !i || Date.parse(i) >= Date.parse(a.at)) ? {
		form: t,
		from: "local",
		at: i
	} : a ? {
		form: a.form,
		from: "record",
		at: a.at
	} : {
		form: null,
		from: "none",
		at: ""
	};
}
function hS(e, t, n, r = mS(e)) {
	if (!r.form) return null;
	let i = fS(Fb(r.form), t).next;
	return {
		form: i,
		result: jb(i, n),
		from: r.from
	};
}
function gS(e, t, n) {
	if (!t.establishedAt || !t.representativeBirth) return null;
	let r = Number(t.establishedAt.slice(0, 4)), i = xS(e, t, n).find((e) => e.year >= r && e.year <= r + 4 && !e.groups.has("startup"));
	if (!i) return null;
	let a = jb(dS(t), /* @__PURE__ */ new Date(`${i.year}-12-31T00:00:00`));
	if (a.notice || a.overall === "bad") return null;
	let o = i.groups.has("smeSpecial") ? "(중소기업 특별세액감면은 받음 — 둘 중 큰 쪽 확인)" : "", s = a.overall === "good" ? "그해는 감면 대상이었어요" : "그해 감면 대상이었을 수 있어요(창업 형태 확인)";
	return {
		year: i.year,
		line: `${i.year}년 ${SS(t)}에 창업중소기업 세액감면이 없어요${o} — ${s}: 경정청구 검토(5년 안 · ★ 세무사)`,
		rate: a.taxRate.line
	};
}
var _S = ({ record: e, today: t, facts: n }) => {
	let r = `/tools/startup-tax${eS(e)}`, i = hS(e, n, /* @__PURE__ */ new Date(`${t}T00:00:00`));
	if (i && !i.result.notice) {
		let a = i.result, o = !!n.establishedAt && n.months !== null && n.months >= 60, s = o ? gS(e, n, t) : null, c = a.overall === "good" ? "good" : a.overall === "bad" ? "no" : "maybe", l = s && c === "no" ? "maybe" : c, u = c === "no" || o ? {
			line: "",
			claimed: !1
		} : DS(n.establishedAt, n, xS(e, n, t));
		return {
			key: "startup-tax",
			label: "창업감면",
			tone: l,
			headline: a.oneLineConclusion,
			detail: [
				s?.line ?? "",
				u.claimed ? "" : u.line,
				a.taxRate.line,
				u.claimed ? u.line : "",
				a.keyChecks[0] ?? a.reasons[0] ?? ""
			].filter(Boolean).join(" · "),
			missing: i.form.startupForm ? [] : ["창업 형태(새로 창업 · 이어받기)"],
			openPath: r,
			openLabel: "창업감면 판정 열기",
			action: s ? `창업감면 — ${s.year}년분 경정청구 세무사와 검토` : c === "good" ? "창업감면 — 감면 신청 · 경정청구 확인" : null
		};
	}
	if (n.establishedAt && n.months !== null && n.months >= 60) {
		let i = gS(e, n, t);
		return i ? {
			key: "startup-tax",
			label: "창업감면",
			tone: "maybe",
			headline: `감면 기간은 끝났지만 ${i.year}년분 창업감면이 신고서에 없어요 — 경정청구 검토`,
			detail: [
				i.line,
				i.rate,
				`설립 ${n.establishedAt}`
			].filter(Boolean).join(" · "),
			missing: [],
			openPath: r,
			openLabel: "창업감면 판정",
			action: `창업감면 — ${i.year}년분 경정청구 세무사와 검토`
		} : {
			key: "startup-tax",
			label: "창업감면",
			tone: "no",
			headline: "창업 5년이 지나 감면 기간이 끝났을 가능성이 커요",
			detail: `설립 ${n.establishedAt}`,
			missing: [],
			openPath: r,
			openLabel: "창업감면 판정",
			action: null
		};
	}
	let a = [n.establishedAt ? "" : "설립일(창업일)", n.representativeBirth ? "" : "대표 생년월일"].filter(Boolean);
	if (a.length) return {
		key: "startup-tax",
		label: "창업감면",
		tone: "need",
		headline: `${P(a.join(" · "), "을/를")} 알면 판정해요`,
		detail: "사업자등록증 · 대표 신분 정보로 채워져요.",
		missing: a,
		openPath: r,
		openLabel: "창업감면 판정",
		action: null
	};
	let o = jb(dS(n), /* @__PURE__ */ new Date(`${t}T00:00:00`));
	if (o.notice) return {
		key: "startup-tax",
		label: "창업감면",
		tone: "need",
		headline: o.notice,
		detail: "",
		missing: [],
		openPath: r,
		openLabel: "창업감면 판정",
		action: null
	};
	let s = o.overall === "good" ? "good" : o.overall === "bad" ? "no" : "maybe", c = s === "no" ? {
		line: "",
		claimed: !1
	} : DS(n.establishedAt, n, xS(e, n, t));
	return {
		key: "startup-tax",
		label: "창업감면",
		tone: s,
		headline: o.oneLineConclusion,
		detail: [
			c.claimed ? "" : c.line,
			o.taxRate.line,
			c.claimed ? c.line : "",
			o.keyChecks[0] ?? o.reasons[0] ?? ""
		].filter(Boolean).join(" · "),
		missing: ["창업 형태(새로 창업 · 이어받기)"],
		openPath: r,
		openLabel: "창업감면 판정 열기",
		action: s === "good" ? "창업감면 — 감면 신청 · 경정청구 확인" : null
	};
};
function vS(e, t, n) {
	let r = lS(e);
	if (!r && t.employeeCount !== null && t.employeeCount >= 300) return null;
	let i = Ip(t.address).sido, a = Hl(i || null), { units: o, estimate: s } = Zl(n, a, "sme"), c = `${n.prev.year}년 평균 ${Ql(n.prev.total)}명`, l = `${n.cur.year}년 ${n.cur.actualMonths < 12 ? "예상 " : ""}${Ql(n.cur.total)}명`, u = [
		...n.basis === "current" ? ["지금 직원만 있는 명부 — 작년에 그만둔 사람이 있으면 공제가 줄어요"] : [],
		...r ? [] : ["중소기업으로 보고 계산(★ 중소기업 확인서)"],
		...a ? [] : ["주소를 몰라 수도권 단가(더 낮은 쪽)로 계산"]
	], d = s.creditTotal ?? 0, f = o.table === 2026 && d > 0 ? ql(o, s.incYouth ?? 0, s.incNormal ?? 0).reduce((e, t) => e + t, 0) : 0, p = `${c} → ${l} · 명부 날짜로 셈 · 세무사 확인`;
	return d > 0 ? {
		won: d,
		threeYear: f,
		line: `통합고용세액공제 예상 ${f ? `1년 차 약 ${X(d)} · 3년 약 ${X(f)}` : `약 ${X(d)}`}(${p})`,
		basis: p,
		assumptions: u
	} : n.cur.total < n.prev.total ? {
		won: 0,
		threeYear: 0,
		line: `${l} — ${c}보다 적어 통합고용세액공제는 없어요 · 지난해 공제를 받았다면 추징 확인`,
		basis: p,
		assumptions: u
	} : {
		won: 0,
		threeYear: 0,
		line: `${l} — ${c}와 같아요 · 청년 등 1명 늘면 ${o.table === 2026 ? `1년 차 약 ${X(o.youth * 1e4)}(유지하면 2년 차 ${X(o.schedule.youth[1] * 1e4)} · 3년 차 ${X(o.schedule.youth[2] * 1e4)})` : `1년에 약 ${X(o.youth * 1e4)}`} 덜 내요`,
		basis: p,
		assumptions: u
	};
}
function yS(e, t, n) {
	let r = typeof t == "number" ? t : 0;
	if (r <= 0) return "";
	let i = n ? [
		"서울",
		"경기",
		"인천"
	].includes(n) ? "수도권" : "비수도권" : null, a = X(ps(ds.senior_continue, i).totalAmount), o = gs(I(e, "정년 · 계속고용"));
	return o === "yes" ? `만 60세 이상 ${r}명 — 취업규칙에 계속고용 제도 있음: 정년 지난 직원은 계속고용장려금 후보(1명 최대 ${a} · ★ 제도 전 정년 1년 넘게 운영 · 60세 이상 30% 이하)` : o === "no" ? `만 60세 이상 ${r}명 — 취업규칙에 정년 뒤 재고용 조항이 없어요: 정년을 1년 넘게 운영한 회사가 넣어 시행하면 계속고용장려금(1명 최대 ${a}) 제안 거리` : `만 60세 이상 ${r}명 — 취업규칙(정년 · 재고용 조항)을 올리면 계속고용장려금 요건을 바로 봐요`;
}
function bS(e, t, n) {
	if (e === null || e < 1 || e >= 10) return "";
	let r = kr(n);
	return `직원 ${e}명(10명 미만) — ${t > 0 ? `최근 1년 입사 ${t}명 중 ` : "새로 들어오는 직원 중 "}월 보수 ${X(r.wageUnder)} 미만은 국민연금${r.employ === r.pension ? " · 고용보험" : ""} ${r.pension}%${r.employ === null ? "(고용보험 비율은 ★ 확인)" : ""} · 최대 36개월(두루누리 · ★ 공고 확인)`;
}
function xS(e, t, n) {
	let r = t.businessType === "individual" ? "personal" : "corp";
	return hf(Ei(e), "cf:").filter((e) => gf(e.year, n, r));
}
var SS = (e) => e.businessType === "individual" ? "종합소득세 신고서" : "법인세 신고서";
function CS(e, t, n, r, i = !1) {
	let a = n[0];
	if (!a) return {
		line: "",
		won: 0,
		year: 0
	};
	let o = `${a.year}년 ${SS(t)}`;
	if (a.groups.has("employment")) return {
		line: `${o}에 통합고용세액공제 있음 — 받고 있어요(인원을 유지하면 다음 해도)`,
		won: 0,
		year: a.year
	};
	if (r && r.cur.year === a.year) {
		let n = vS(e, t, r);
		return n && n.won > 0 ? {
			line: `${a.year}년 평균 ${Ql(r.prev.total)} → ${Ql(r.cur.total)}명으로 늘었는데 ${o}에 통합고용세액공제가 없어요 — 경정청구 검토 약 ${X(n.won)}(5년 안 · ★ 세무사)`,
			won: n.won,
			year: a.year
		} : {
			line: "",
			won: 0,
			year: a.year
		};
	}
	return {
		line: `${o}에 통합고용세액공제가 없어요 — 그해 직원이 늘었다면 경정청구 검토(5년 안${i ? " · 명부를 다시 올리면 그해 금액까지" : ""})`,
		won: 0,
		year: a.year
	};
}
function wS(e) {
	for (let t of String(e).matchAll(/(20\d{2})[-.년]\s*(\d{1,2})[-.월]\s*(\d{1,2})\s*일?(\s*까지)?/g)) if (!t[4]) return `${t[1]}-${t[2].padStart(2, "0")}-${t[3].padStart(2, "0")}`;
	return null;
}
var TS = (e) => {
	let t = wS(e);
	return t ? Number(t.slice(0, 4)) : null;
};
function ES(e, t, n) {
	let r = n[0];
	if (!e || !r) return {
		line: "",
		sure: !1,
		claimed: !1
	};
	let i = `${r.year}년 ${SS(t)}`;
	if (r.groups.has("rnd")) return {
		line: `${i}에 연구 · 인력개발비 세액공제 있음 — 챙기고 있어요`,
		sure: !1,
		claimed: !0
	};
	let a = TS(e);
	return a !== null && a <= r.year ? {
		line: `${a}년부터 연구소가 있는데 ${i}에 연구 · 인력개발비 세액공제가 없어요 — 연구원 인건비로 경정청구 검토(5년 안 · ★ 세무사)`,
		sure: !0,
		claimed: !1
	} : a !== null && a > r.year ? {
		line: "",
		sure: !1,
		claimed: !1
	} : {
		line: `${i}에 연구 · 인력개발비 세액공제가 없어요 — 그해에도 연구소가 있었다면 경정청구 검토(5년 안)`,
		sure: !1,
		claimed: !1
	};
}
function DS(e, t, n) {
	let r = Number(String(e).slice(0, 4)), i = r ? n.find((e) => e.year >= r && e.year <= r + 4) : void 0;
	if (!i) return {
		line: "",
		claimed: !1
	};
	let a = `${i.year}년 ${SS(t)}`;
	return i.groups.has("startup") ? {
		line: `${a}에 창업중소기업 세액감면 있음 — 받고 있어요`,
		claimed: !0
	} : {
		line: `${a}에 창업중소기업 세액감면이 없어요${i.groups.has("smeSpecial") ? "(중소기업 특별세액감면은 받음 — 둘 중 큰 쪽 확인)" : ""} — 그해 세금을 냈다면 경정청구 검토(5년 안 · ★ 세무사)`,
		claimed: !1
	};
}
var OS = (e, t) => rx(nx(e.preset), t.id), kS = ({ record: e, facts: t, today: n }) => {
	let r = `/tools/employment/roster${eS(e)}`, i = Es(e), a = bx(e, t, n), o = xS(e, t, n);
	if (!i) {
		let i = CS(e, t, o, null), s = I(e, "원천세 신고 인원"), c = e.factMeta?.["cf:원천세 신고 인원"]?.asOf ?? "", l = /^\d{4}-\d{2}$/.test(c) && (Number(n.slice(0, 4)) - Number(c.slice(0, 4))) * 12 + Number(n.slice(5, 7)) - Number(c.slice(5, 7)) > 6, u = zo(I(e, "원천세 인원 추이")), d = u ? `원천세 신고 인원 ${u.before.ym} ${u.before.n}명 → ${u.now.ym} ${u.now.n}명(${u.now.n - u.before.n >= 0 ? "+" : ""}${u.now.n - u.before.n})${u.now.n > u.before.n ? " — 늘었어요, 명부로 통합고용세액공제 확인" : ""}` : "";
		return a ? {
			key: "employment",
			label: "고용지원금",
			tone: "maybe",
			headline: a.headline,
			detail: [
				a.detail,
				i.line,
				d,
				bS(t.employeeCount, 0, n)
			].filter(Boolean).join(" · "),
			missing: a.missing,
			openPath: OS(a, e),
			openLabel: "상황 예시로 보기",
			action: null,
			heard: a.say
		} : {
			key: "employment",
			label: "고용지원금",
			tone: "need",
			headline: "4대보험 가입자 명부를 올리면 직원별 지원금 후보를 바로 봐요",
			detail: [
				i.line,
				d,
				s && !d ? `원천세 신고서 ${s}${l ? " — 반년 넘었어요, 최근 달 신고서로 다시" : ""}` : "",
				"청년 · 고령 · 신규 입사 후보와 청년도약 참여신청 기한, 통합고용세액공제 예상까지.",
				bS(t.employeeCount, 0, n)
			].filter(Boolean).join(" · "),
			missing: ["4대보험 가입자 명부"],
			openPath: r,
			openLabel: "명부 진단",
			action: null
		};
	}
	let s = i.deadlines.filter((e) => e.hard && e.title.startsWith("청년도약 참여신청")).length, c = ws(i.data?.unclaimed, n), l = Cs(i.data?.retire, n, I(e, "정년 · 계속고용")), u = i.data?.subsidyTotal, d = /최대\s*([\d,]+)\s*만원/.exec(i.summary)?.[1], f = typeof u == "number" && u > 0 ? u : d ? Number(d.replace(/,/g, "")) * 1e4 : 0, p = i.data?.subsidySummary, m = Ip(t.address).sido, h = Array.isArray(p) ? hs(p, m ? [
		"서울",
		"경기",
		"인천"
	].includes(m) ? "수도권" : "비수도권" : null) : 0, g = h > 0 ? m ? h : Math.max(h, f) : f, _ = i.data, v = _?.estimate?.computable === !0 && typeof _.estimate.creditTotal == "number" && _.estimate.creditTotal > 0 ? _.estimate.creditTotal : 0, y = v > 0 ? null : $l(_?.headcount), b = y ? vS(e, t, y) : null, x = v > 0 ? v : b?.won ?? 0, S = typeof _?.counts?.newHireCount == "number" ? _.counts.newHireCount : 0, C = i.verdict === "candidates", w = !C && x > 0, T = v > 0 ? w ? "명부 진단 화면에서 계산한 값 · 1차 추정 · 세무사 확인" : `통합고용세액공제 예상 약 ${X(v)}(1차 추정 · 세무사 확인)` : b ? [w ? b.basis : b.line, ...b.assumptions.slice(0, 1)].join(" · ") : S > 0 ? `최근 1년 새로 들어온 직원 ${S}명 — 전년 직원 수를 넣으면 통합고용세액공제도 계산해요` : "", E = v > 0 ? 0 : b?.threeYear ?? 0, D = E > 0 ? `세액공제 1년 차 약 ${X(x)} · 3년 약 ${X(E)}` : `세액공제 약 ${X(x)}`, O = CS(e, t, o, $l(_?.headcountPast), !0), k = O.won > 0 ? `경정청구 약 ${X(O.won)}(${O.year}년분)` : "", A = C && g > 0 ? `최대 ${X(g)} 검토(1차 추정)${x > 0 ? ` + ${D}` : ""}${k ? ` + ${k}` : ""}` : x > 0 ? `${D}(1차 추정)${k ? ` + ${k}` : ""}` : k ? `${k} · 1차 추정` : void 0;
	if (a && a.preset !== "emp-retire-keep" && !C && O.won <= 0 && x <= 0) return {
		key: "employment",
		label: "고용지원금",
		tone: "maybe",
		headline: a.headline,
		detail: [
			a.detail,
			`명부 진단 · ${i.verdictLabel || i.title}`,
			c,
			l,
			T,
			O.line
		].filter(Boolean).join(" · "),
		missing: [],
		openPath: OS(a, e),
		openLabel: "상황 예시로 보기",
		action: null,
		heard: a.say
	};
	let j = s ? `청년도약 참여신청 기한 ${s}명 — 지나면 신청 불가` : (i.summary.split("\n")[1] ?? "").replace(/^·\s*/, "");
	return {
		amount: A,
		key: "employment",
		label: "고용지원금",
		tone: C || O.won > 0 ? "good" : x > 0 ? "maybe" : "no",
		headline: !C && O.won > 0 ? `${O.year}년 신고서에 통합고용세액공제가 빠졌어요 — 경정청구로 돌려받을 수 있어 보여요` : w ? "직원이 늘어 통합고용세액공제를 받을 수 있어 보여요" : i.verdictLabel || i.title,
		detail: [
			O.won > 0 ? O.line : "",
			j.startsWith("[") ? "" : j,
			a?.headline ?? "",
			c,
			l,
			T,
			O.won > 0 ? "" : O.line,
			x > 0 && Vy(t.establishedAt) === "excluded" ? "2025년 이후 창업 — 창업감면과 같은 해 함께 못 받을 수 있어 큰 쪽 선택(★ 세무사)" : "",
			yS(e, _?.counts?.seniorCount, m),
			bS(t.employeeCount, S, n)
		].filter(Boolean).join(" · "),
		missing: [],
		openPath: r,
		openLabel: "명부 진단 보기",
		action: C ? `고용지원금 — ${i.verdictLabel}` : O.won > 0 ? `통합고용세액공제 — ${O.year}년분 경정청구 세무사와 검토` : x > 0 ? "통합고용세액공제 — 세무사와 신고 확인" : null
	};
};
function AS(e) {
	for (let t of e.toolResults) {
		if (t.toolKey !== "labcare") continue;
		let e = t.data;
		if (e?.kind === "tax" && typeof e.estimate?.annual == "number" && e.estimate.annual > 0) return e.estimate.annual;
	}
	return 0;
}
var jS = ({ record: e, facts: t, today: n }) => {
	let r = `/tools/labcare${eS(e)}`, i = `/tools/labcare/assessment${eS(e)}`, a = Pi(e);
	if (a) {
		let r = AS(e), i = `/tools/labcare/tax${eS(e)}`, o = ES(a, t, xS(e, t, n));
		return r > 0 ? {
			key: "labcare",
			label: "연구소",
			tone: "good",
			headline: o.sure ? `연구소가 있는데 신고서에 연구개발비 세액공제가 없어요 — 연간 약 ${X(r)}` : `연구소가 있어요 — 연구개발비 세액공제 연간 약 ${X(r)}`,
			detail: [
				o.line,
				o.sure ? "" : String(a),
				o.claimed || o.line ? "" : "신고 때 빠졌으면 지난 5년 경정청구 확인(★ 세무사)"
			].filter(Boolean).join(" · "),
			missing: [],
			openPath: i,
			openLabel: "세액공제 계산 보기",
			action: o.sure ? "연구소 — 연구개발비 세액공제 경정청구 세무사와 검토" : "연구소 — 연구개발비 세액공제 챙기기",
			amount: `세액공제 연간 약 ${X(r)}`
		} : o.sure ? {
			key: "labcare",
			label: "연구소",
			tone: "good",
			headline: "연구소가 있는데 신고서에 연구개발비 세액공제가 없어요 — 경정청구 검토",
			detail: [o.line, "연구원 인건비를 넣으면 돌려받을 금액을 바로 계산해요"].join(" · "),
			missing: ["연구원 인건비(연)"],
			openPath: i,
			openLabel: "세액공제 계산",
			action: "연구소 — 연구개발비 세액공제 경정청구 세무사와 검토"
		} : {
			key: "labcare",
			label: "연구소",
			tone: "maybe",
			headline: "연구소(전담부서)가 있어요 — 연구개발비 세액공제를 챙겼는지 볼 때",
			detail: [
				o.line,
				String(a),
				"연구원 인건비를 넣으면 연간 공제액을 바로 계산해요"
			].filter(Boolean).join(" · "),
			missing: ["연구원 인건비(연)"],
			openPath: i,
			openLabel: "세액공제 계산",
			action: "연구소 — 연구개발비 세액공제 확인"
		};
	}
	let o = Ts(e, "labcare"), s = o?.data?.kind === "assess", c = Lo(e), l = Ro(e, /* @__PURE__ */ new Date(`${n}T00:00:00`), c.saved), u = c.from !== "none" && !Oo(l.form);
	if (o && !(s && c.from !== "none")) {
		let e = o.data, t = e?.kind === "tax" && typeof e.estimate?.annual == "number" ? e.estimate.annual : 0;
		return {
			key: "labcare",
			label: "연구소",
			tone: /가능|추천/.test(o.verdictLabel) ? "good" : "maybe",
			headline: o.verdictLabel || o.title,
			detail: o.summary.split("\n")[0] ?? "",
			missing: [],
			openPath: r,
			openLabel: "연구소 진단 보기",
			action: null,
			amount: t > 0 ? `세액공제 연간 약 ${X(t)}` : void 0
		};
	}
	let d = I(e, "연구개발비");
	if (d && !u) {
		let e = d.replace(/\s*\([^)]*\)\s*$/, ""), t = /매출의\s*[\d.]+%/.exec(d)?.[0] ?? "";
		return {
			key: "labcare",
			label: "연구소",
			tone: "maybe",
			headline: `연구개발비를 쓰는데(${e}${t ? ` · ${t}` : ""}) 연구소가 없어요 — 연구소(전담부서)를 만들면 연구 · 인력개발비 세액공제 대상`,
			detail: ["연구 인력(학위 · 경력)과 독립된 연구 공간이 있으면 인정받을 수 있어요 · 세액공제는 인정 뒤 쓴 연구개발비부터(★ 세무사)", l.line.soon?.card ?? ""].filter(Boolean).join(" · "),
			missing: ["연구 인력(학위 · 경력)", "연구 공간"],
			openPath: i,
			openLabel: "연구소 설립 가능성",
			action: "연구소 — 연구개발비가 있어 설립 검토",
			...l.line.soon ? { soon: {
				on: l.line.soon.on,
				why: l.line.soon.why,
				customer: l.line.soon.customer
			} } : {}
		};
	}
	let { line: f } = l, p = f.tone === "need" ? Qx(e, n) : null, m = !!p?.ok && t.employeeCount !== null && t.employeeCount >= 2, h = !!p && !p.ok && !u;
	return {
		key: "labcare",
		label: "연구소",
		tone: m ? "maybe" : f.tone,
		...m && p?.because ? { because: p.because } : {},
		...h ? { quiet: !0 } : {},
		headline: f.headline,
		detail: f.detail,
		missing: f.needs,
		openPath: i,
		openLabel: "연구소 설립 가능성",
		action: f.tone === "good" ? `연구소 — ${f.verdict}` : null,
		...f.soon ? { soon: {
			on: f.soon.on,
			why: f.soon.why,
			customer: f.soon.customer
		} } : {}
	};
}, MS = ({ record: e }) => {
	let t = `/tools/cretop${eS(e)}`, n = Ts(e, "cretop");
	return n ? {
		key: "cretop",
		label: "크레탑",
		tone: "done",
		headline: n.verdictLabel || n.title,
		detail: n.summary.split("\n").find((e) => e.trim()) ?? "",
		missing: [],
		openPath: n.openPath || t,
		openLabel: "크레탑 분석 보기",
		action: null
	} : {
		key: "cretop",
		label: "크레탑",
		tone: "need",
		headline: "크레탑 기업종합보고서를 올리면 재무 · 신용 · 영업 전략을 바로 봐요",
		detail: "매출 · 이익 · 부채도 회사 정보에 저절로 들어가요.",
		missing: ["크레탑 기업종합보고서"],
		openPath: t,
		openLabel: "크레탑 분석기",
		action: null
	};
}, NS = 1e8;
function PS(e, t, n) {
	let r = nx("calc-t9-convert"), i = {
		key: "tax",
		label: "법인전환 검토",
		openPath: r ? rx(r, e.id) : `/tools/tax${eS(e)}`,
		openLabel: "법인전환 계산"
	}, a = Gb(e, n), o = a > 0 ? Xb(a) : null;
	if (!o && t.netIncome && !t.netIncome.estimated && t.netIncome.won <= 0) return {
		...i,
		tone: "no",
		headline: "사업소득이 0 이하예요 — 법인전환으로 줄일 세금이 없어요",
		detail: `사업소득 ${t.netIncome.won < 0 ? `△${X(-t.netIncome.won)}` : "0원"}${t.netIncome.asOf ? `(${t.netIncome.asOf.slice(0, 4)})` : ""}`,
		missing: [],
		action: null
	};
	if (!o) return {
		...i,
		tone: "need",
		headline: "개인사업자 — 사업소득(소득금액증명)을 올리면 법인으로 바꿀 때 세금 차이를 바로 계산해요",
		detail: "지금 종합소득세 vs 법인세 + 대표 급여 세금 — 세금 계산기 식 그대로",
		missing: ["소득금액증명"],
		action: null
	};
	let s = /^(20\d{2})년[^(]*\([^)]*?(\d{4})년보다\s*([+-]?\d+)%\)/.exec(I(e, "사업소득 추이")), c = !!s && (t.netIncome?.asOf ?? "").startsWith(s[1]), l = c && s ? `${s[2]}년보다 ${s[3]}%` : "", u = c && s && Number(s[3]) >= 20 ? `사업소득이 1년에 ${Number(s[3])}% 늘고 있어요 — 이 흐름이면 내년엔 차이가 커질 수 있어요(내년 소득금액증명으로 다시 계산)` : "", d = `사업소득 ${X(a)}${l ? `(${l})` : ""} · 지금 종합소득세 약 ${X(o.personal)} → 법인(대표 급여 월 ${X(o.all.monthly)}) 약 ${X(o.all.total) || "0원"}`, f = o.keep.monthly === o.all.monthly ? "" : `회사에 ${X(o.keep.kept)} 남겨 두면 올해 세금 약 ${X(o.keep.total)}(나중에 가져가면 배당세)`, p = "4대보험 · 법인 운영비 · 전환 비용은 빼고 세금만 · 세무사 확인", m = $b(t.revenue && !t.revenue.estimated ? t.revenue.won : 0, [
		t.industryText,
		e.businessCategory,
		e.businessItem
	].filter(Boolean).join(" "), X);
	if (m) {
		let e = o.saving > 0 ? "good" : "maybe";
		return {
			...i,
			tone: e,
			headline: o.saving >= 3e6 ? "법인으로 바꾸면 — 이익을 다 가져가도 세금이 줄어요" : "성실신고확인 구간 — 법인전환을 같이 검토할 때",
			detail: [
				m,
				d,
				f,
				p
			].filter(Boolean).join(" · "),
			missing: [],
			action: "법인전환 — 세무사와 시점 · 방법(현물출자 · 사업양수도) 확인",
			...o.saving > 0 ? { amount: `1년 약 ${X(o.saving)} 덜 냄` } : {}
		};
	}
	return o.saving >= 3e6 ? {
		...i,
		tone: "good",
		headline: "법인으로 바꾸면 — 이익을 다 가져가도 세금이 줄어요",
		detail: [
			d,
			f,
			p
		].filter(Boolean).join(" · "),
		missing: [],
		action: "법인전환 — 세무사와 시점 · 방법(현물출자 · 사업양수도) 확인",
		amount: `1년 약 ${X(o.saving)} 덜 냄`
	} : o.saving > 0 ? {
		...i,
		tone: "maybe",
		headline: `지금은 법인으로 바꿔도 1년 약 ${X(o.saving)} 차이 — 아직 작아요`,
		detail: [
			u,
			d,
			f,
			p
		].filter(Boolean).join(" · "),
		missing: [],
		action: null
	} : {
		...i,
		tone: "no",
		headline: "지금 사업소득이면 개인이 세금이 더 적어요 — 법인전환은 아직",
		detail: [
			u,
			d,
			p
		].filter(Boolean).join(" · "),
		missing: [],
		action: null
	};
}
var FS = [
	{
		key: "grants",
		run: tS
	},
	{
		key: "policy-funding",
		run: rS
	},
	{
		key: "employment",
		run: kS
	},
	{
		key: "startup-tax",
		run: _S
	},
	{
		key: "labcare",
		run: jS
	},
	{
		key: "cert-os",
		run: ({ record: e, today: t }) => {
			let n = wp(e, t);
			return {
				key: "cert-os",
				label: "기업인증",
				tone: n.tone,
				headline: n.headline,
				detail: n.detail,
				missing: n.missing,
				openPath: `/tools/cert-os${eS(e)}`,
				openLabel: "인증 한눈에",
				action: null,
				...n.tone === "need" && !Qx(e, t).ok ? { quiet: !0 } : {}
			};
		}
	},
	{
		key: "cretop",
		run: MS
	},
	{
		key: "tax",
		run: ({ record: e, facts: t, today: n, light: r }) => {
			if (t.businessType === "individual") return PS(e, t, n);
			let i = `/tools/tax${eS(e)}`, a = e.shareholderRegister.length > 0, o = Object.values(e.taxProfile ?? {}).filter((e) => String(e).trim() !== "").length;
			if (!a && o === 0 && !xx(e, {
				loan: !1,
				shares: !1,
				salary: !1,
				ceoStart: !1,
				statements: !1
			}).length) return {
				key: "tax",
				label: "절세 설계",
				tone: "need",
				headline: "주주명부 · 대표 급여를 알면 급여 · 배당 · 퇴직금 절세를 계산해요",
				detail: "",
				missing: ["주주명부", "대표 급여"],
				openPath: i,
				openLabel: "절세 설계",
				action: null
			};
			let { profile: s, filledKeys: c } = Td(e, n), l = xd(s), u = (e) => `${i}&preset=${e}`, d = [];
			if (l.loanBalance > 0) {
				let e = r ? null : Yd(l), t = e?.ok ? e.yearLoss : 0;
				d.push({
					tone: "good",
					headline: t > 0 ? `가지급금 ${X(l.loanBalance)} — 그대로 두면 인정이자 · 세금으로 해마다 새요` : `가지급금 ${X(l.loanBalance)} — 정리하는 길을 찾아볼 때`,
					short: t > 0 ? `가지급금 해마다 약 ${X(t)} 손해` : `가지급금 ${X(l.loanBalance)}`,
					amount: t > 0 ? `해마다 약 ${X(t)} 손해` : "",
					action: "가지급금 정리 — 갚는 가장 싼 길 찾기",
					openPath: u("tax-loan"),
					openLabel: "가지급금 정리 설계",
					note: l.monthlySalary > 0 ? "" : "대표 급여를 모르면 한계세율을 낮게 잡아 손해가 작게 나와요"
				});
			}
			if (!r && l.ceoStartDate && l.monthlySalary > 0) {
				let e = Xd(l, n);
				e.ok && e.limit > 0 && d.push({
					tone: "maybe",
					headline: `대표 퇴직금 — 지금 한도까지 받으면 세후 약 ${X(e.net)}`,
					short: `퇴직금 한도 약 ${X(e.limit)}`,
					amount: `퇴직금 한도 약 ${X(e.limit)}`,
					action: null,
					openPath: u("tax-retire"),
					openLabel: "퇴직금 설계",
					note: c.includes("ceoStartDate") ? "취임일은 설립일로 보고 계산" : ""
				});
			}
			if (!r && l.monthlySalary > 0 && a && l.retainedEarnings > 0) {
				let t = e.shareholderRegister, { salary: r, dividend: i } = qd(l, t, Dd(l, t), NS, n), a = r.ok && i.ok ? Math.abs(r.netBurden - i.netBurden) : 0;
				if (a >= 1e6) {
					let e = i.netBurden < r.netBurden ? "배당" : "급여", t = e === "배당" ? "배당이" : "급여가";
					d.push({
						tone: "maybe",
						headline: `대표가 1억 더 가져간다면 — ${e} 쪽이 세금이 덜 나와요`,
						short: `세후 1억이면 ${t} 약 ${X(a)} 덜 냄`,
						amount: `세후 1억 기준 약 ${X(a)} 덜 냄`,
						action: null,
						openPath: u("tax-cash-1e"),
						openLabel: "1억 가져오기 설계",
						note: `급여 올리기 순부담 ${X(r.netBurden) || "0원"} · 배당 순부담 ${X(i.netBurden) || "0원"} · 주식 · 퇴직금까지 견주면 더 싼 길이 있을 수 있어요`
					});
				}
			}
			for (let t of xx(e, {
				loan: String(s.loanBalance ?? "").trim() !== "",
				shares: a,
				salary: l.monthlySalary > 0,
				ceoStart: !!l.ceoStartDate && (l.monthlySalary > 0 || !c.includes("ceoStartDate")),
				statements: Kt(e, "재무제표", n)
			})) d.push({
				tone: "maybe",
				headline: t.headline,
				short: `말씀하신 ${t.label}`,
				amount: "",
				action: null,
				openPath: OS(t, e),
				openLabel: "상황 예시로 보기",
				note: t.detail,
				heard: t
			});
			let f = d[0];
			if (!f) {
				let t = [a ? "" : "주주명부", l.monthlySalary > 0 ? "" : "대표 급여"].filter(Boolean), n = !!r && (!!l.ceoStartDate && l.monthlySalary > 0 || l.monthlySalary > 0 && a && l.retainedEarnings > 0);
				return {
					key: "tax",
					label: "절세 설계",
					tone: t.length && !n ? "need" : "maybe",
					headline: `절세 현황 ${o}칸${a ? ` · 주주 ${e.shareholderRegister.length}명` : ""} — ${t.length ? `${P(t.join(" · "), "을/를")} 알면 절세 금액을 계산해요` : "원하는 결과로 절세 방법을 찾아볼 수 있어요"}`,
					detail: "",
					missing: t,
					openPath: i,
					openLabel: "절세 설계 열기",
					action: null
				};
			}
			let p = d.slice(1).map((e) => e.short);
			return {
				key: "tax",
				label: "절세 설계",
				tone: f.tone,
				headline: f.headline,
				detail: [
					p.length ? `그 밖에 · ${p.join(" · ")}` : "",
					f.note,
					f.heard ? "실행 전 세무사 검토" : "세금 계산기 식 그대로 · 실행 전 세무사 검토"
				].filter(Boolean).join(" · "),
				missing: f.heard ? f.heard.missing : [a ? "" : "주주명부", l.monthlySalary > 0 ? "" : "대표 급여"].filter(Boolean),
				openPath: f.openPath,
				openLabel: f.openLabel,
				action: f.action,
				amount: f.amount || void 0,
				...f.heard ? { heard: f.heard.say } : {}
			};
		}
	}
], IS = {
	good: 0,
	maybe: 1,
	done: 2,
	need: 3,
	no: 4
}, LS = (e) => IS[e.tone] + (e.busy && BS(e) ? 1.5 : 0);
function RS(e, t) {
	if (e.key === "grants") return e;
	let n = Ts(t, e.key);
	if (!n) return e;
	let r = (n.verdictLabel || n.title).trim();
	return !r || r === e.headline.trim() ? e : {
		...e,
		last: {
			label: r,
			at: n.createdAt
		}
	};
}
function zS(e, t, n, r = () => !0, i = !1) {
	let a = Wa(e, /* @__PURE__ */ new Date(`${t}T00:00:00`)), o = {
		record: e,
		today: t,
		facts: a.industryText ? a : {
			...a,
			industryText: [e.businessCategory, e.businessItem].map((e) => (e ?? "").trim()).filter(Boolean).join(" · ")
		},
		notices: n,
		light: i
	}, s = [];
	for (let t of FS) if (r(t.key)) try {
		let n = t.run(o);
		n && s.push(RS(n, e));
	} catch {}
	return s.map((e, t) => ({
		x: e,
		i: t
	})).sort((e, t) => LS(e.x) - LS(t.x) || e.i - t.i).map((e) => e.x);
}
var BS = (e) => e.tone === "good" || e.tone === "maybe";
//#endregion
//#region src/services/grants/grantFeed.ts
function VS(e, t) {
	let { drafts: n } = Sm(JSON.stringify({ jsonArray: e }));
	return n.map((e, n) => ({
		...e,
		id: `biz_${e.externalId || `n${n}`}`,
		published: !0,
		createdAt: t,
		updatedAt: t
	}));
}
//#endregion
//#region src/services/yearDates.ts
function HS(e, t) {
	return `${e + 6}-${t === "individual" ? "05-31" : "03-31"}`;
}
//#endregion
//#region src/services/growth/companySize.ts
function US(e, t, n = .1, r = .2) {
	if (!e || !t || e.amount == null || t.amount == null) return {
		event: "unknown",
		rate: null,
		reason: "비교할 매출이 없음"
	};
	if (e.amount <= 0) return {
		event: "unknown",
		rate: null,
		reason: "전년 동기간 매출이 0 — 증가율을 확정하지 않음"
	};
	if (e.final !== t.final) return {
		event: "unknown",
		rate: null,
		reason: "가결산과 확정 매출을 섞어 비교하지 않음"
	};
	let i = (e) => {
		let [t, n] = e.split("-").map(Number);
		return `${t + 1}-${String(n).padStart(2, "0")}`;
	};
	if (!/^\d{4}-\d{2}$/.test(e.from + "") || i(e.from) !== t.from || i(e.to) !== t.to) return {
		event: "unknown",
		rate: null,
		reason: "전년 동기간이 아님(기간 불일치)"
	};
	let a = (t.amount - e.amount) / e.amount;
	return {
		event: a >= r ? "priority20" : a >= n ? "candidate10" : "none",
		rate: a,
		reason: `전년 동기간 대비 ${Math.round(a * 1e3) / 10}%`
	};
}
//#endregion
//#region src/services/growth/itemState.ts
function WS(e, t) {
	let n = Date.parse(`${e}T00:00:00Z`) + t * 864e5;
	return new Date(n).toISOString().slice(0, 10);
}
//#endregion
//#region src/services/growth/engine.ts
var GS = (e, t) => Array.from(e).length > t ? Array.from(e).slice(0, t - 1).join("") + "…" : e, KS = (e) => Number(e.slice(5, 7)), qS = (e) => Number(e.slice(8, 10)), JS = (e) => Number(e.slice(0, 4)), YS = (e, t) => {
	let n = JS(e), r = KS(e) - 1 + t, i = n + Math.floor(r / 12), a = (r % 12 + 12) % 12, o = new Date(Date.UTC(i, a + 1, 0)).getUTCDate();
	return `${i}-${String(a + 1).padStart(2, "0")}-${String(Math.min(qS(e), o)).padStart(2, "0")}`;
}, XS = (e, t) => Math.round((Date.parse(`${t}T00:00:00Z`) - Date.parse(`${e}T00:00:00Z`)) / 864e5), ZS = /(20\d{2})[-.년\s]+(\d{1,2})[-.월\s]+(\d{1,2})/, QS = (e) => {
	let t = ZS.exec(e || "");
	return t ? `${t[1]}-${t[2].padStart(2, "0")}-${t[3].padStart(2, "0")}` : "";
};
function $S(e, t) {
	return e.factMeta?.[t]?.status === "confirmed";
}
var eC = [
	[/스마트\s*공장|스마트\s*제조/, "GOV03"],
	[/바우처/, "GOV04"],
	[/수출|해외\s*진출|해외\s*마케팅/, "SALES05"],
	[/R\s*&\s*D|연구\s*개발|기술\s*개발/, "RD06"],
	[/기술\s*사업화|사업화\s*연계/, "RD07"],
	[/에너지|탄소|친환경\s*설비/, "SITE05"],
	[/고용\s*유지|장려금/, "LAB07"],
	[/채용|일자리|인력\s*지원/, "LAB06"],
	[/\bAX\b|AI|인공지능|디지털|데이터|클라우드|SW|소프트웨어/i, "GOV02"],
	[/시설|장비|설비/, "GOV06"],
	[/교육|멘토링|컨설팅|아카데미/, "GOV07"],
	[/입주|보육|공간/, "GOV08"],
	[/지역|특화|시[·\s]*군|도\s*특화/, "GOV05"]
];
function tC(e) {
	let t = `${e.title} ${e.summary ?? ""}`;
	for (let [e, n] of eC) if (e.test(t)) return n;
	return "GOV01";
}
function nC(e, t, n) {
	if (!t.notices.length) return;
	let r = Dm(e, t.today), i = rm(t.notices, r, t.today, { includeUpcoming: !0 });
	for (let e of i) {
		if (e.verdict === "no" || !(e.deadline.open || e.deadline.state === "upcoming")) continue;
		let r = e.notice, i = e.reasons.filter((e) => e.state === "ok").map((e) => e.label), a = e.reasons.filter((e) => e.state === "unknown"), o = tC(r), s = r.externalId || r.id, c = e.verdict === "fit";
		n.push({
			kind: "grant",
			serviceId: o,
			scopeKey: `notice:${s}`,
			title: GS(r.title, 80),
			reason: GS(c ? `${i.slice(0, 3).join(" · ") || "조건"}이 맞는 공고예요 — 신청 전에 세부 조건을 같이 확인해요` : "조건 몇 가지를 확인하면 신청을 검토할 수 있는 공고예요", 200),
			internalNote: GS(`매칭 ${e.verdict}${e.deadline.open ? "" : ` · ${e.deadline.label}`} · 맞음 ${i.join(", ") || "-"} · 확인 ${a.map((e) => `${e.label}(${e.text})`).join(", ") || "-"}`, 1e3),
			fit: c ? "HIGH" : "MEDIUM",
			customerFit: c ? "HIGH" : "MEDIUM",
			eligibility: c ? "precheck" : "unknown",
			deadline: r.applyEnd || null,
			noticeId: t.centralIdOf?.(r) ?? null,
			linkUrl: r.url || null,
			needs: a.map((e) => e.text),
			hard: !1
		});
	}
}
function rC(e, t, n, r, i) {
	let a = n.today, o = t.establishedAt, s = !!o && $S(e, "establishedAt"), c = $f(e), l = (e) => c.some((t) => t.key === e), u = Ba(e, a), d = Va(e);
	if (Ic(Lc(e.services?.venture, a, ie), a, c.find((e) => e.key === "venture") ?? null).on && !u) i.push({
		kind: "venture_cert",
		serviceId: "CERT01",
		ask: "벤처기업확인서(업무 탭 벤처인증 완료 뒤 아직 없음)",
		why: "받은 확인서가 들어와야 벤처 보유로 보고 다음 혜택을 계산할 수 있어요"
	});
	else if (!u && !l("venture")) if (!o) i.push({
		kind: "venture_cert",
		serviceId: "CERT01",
		ask: "설립일(사업자등록증 · 법인등기부)",
		why: "창업 3년 안 벤처확인 기한을 계산하려면"
	});
	else {
		let e = t.months ?? 0, n = YS(o, 36), i = e >= 30 && e < 36;
		r.push({
			kind: "venture_cert",
			serviceId: "CERT01",
			scopeKey: "cert:venture:none",
			title: "벤처기업 확인을 검토해 보세요",
			reason: e < 36 ? "창업 3년 안에 확인받으면 세액감면 같은 혜택을 함께 검토할 수 있어요" : "벤처확인이 있으면 지원사업 · 금융 심사에 도움이 될 수 있어요",
			internalNote: `미보유 · 업력 ${e}개월${e < 36 ? ` · 3년 도달 ${n}${i ? " · 기한 위험(2년 6개월 지남 — 확인 리드타임 1.5~2개월은 보장 아님)" : ""}` : ""} · 유형별 공식 요건 확인 필요`,
			fit: i ? "HIGH" : e < 36 ? "MEDIUM" : "LOW",
			customerFit: e < 36 ? i ? "HIGH" : "MEDIUM" : "LOW",
			eligibility: "precheck",
			deadline: e < 36 ? WS(n, -60) : null,
			noticeId: null,
			linkUrl: null,
			needs: [],
			hard: !1
		});
	}
	if (o && d && d <= YS(o, 36) && d <= "2027-12-31" && r.push({
		kind: "startup_venture_tax",
		serviceId: "TAX03",
		scopeKey: "once",
		title: "창업벤처 세액감면 적용을 확인해 보세요",
		reason: "창업 3년 안에 벤처확인을 받으셨어요 — 감면 대상인지 세무사와 함께 확인해요",
		internalNote: `설립 ${o} · 벤처 확인일 ${d}(3년 안 · 2027-12-31 전) — 기산 · 제1항 제외 · 업종 · 취소/만료 · 법인전환 확인`,
		fit: "HIGH",
		customerFit: "MEDIUM",
		eligibility: "precheck",
		deadline: null,
		noticeId: null,
		linkUrl: null,
		needs: [],
		hard: !0
	}), o) {
		let e = YS(o, 36), t = XS(a, e);
		for (let [n, i, a] of [[
			"mainbiz",
			"CERT02",
			"메인비즈"
		], [
			"innobiz",
			"CERT03",
			"이노비즈"
		]]) l(n) || t > 0 && t <= 90 && r.push({
			kind: "mainbiz_innobiz",
			serviceId: i,
			scopeKey: `cert:${n}:none`,
			title: `${a} 준비를 시작해 보세요`,
			reason: `업력 3년(${e})이 다가와요 — 그 전에 준비하면 바로 신청을 검토할 수 있어요`,
			internalNote: `업력 3년 도달 ${e}(${t}일 남음) · 업종 · 제외 조건${n === "innobiz" ? " · 기술 혁신 근거" : " · 경영혁신 실적"} 확인 · 강제 취득 아님`,
			fit: "MEDIUM",
			customerFit: "MEDIUM",
			eligibility: s ? "confirmed" : "precheck",
			deadline: e,
			noticeId: null,
			linkUrl: null,
			needs: s ? [] : ["설립일 확인(사업자등록증)"],
			hard: !1
		});
	}
	let f = {
		venture: "CERT01",
		mainbiz: "CERT02",
		innobiz: "CERT03",
		iso9001: "CERT04",
		iso14001: "CERT05"
	}, p = {
		venture: "벤처확인",
		mainbiz: "메인비즈",
		innobiz: "이노비즈",
		iso9001: "ISO9001",
		iso14001: "ISO14001"
	};
	for (let e of c) {
		let t = f[e.key];
		if (!t) continue;
		if (!e.validUntil) {
			i.push({
				kind: "cert_renewal",
				serviceId: t,
				ask: `${p[e.key]} 확인서(유효기간)`,
				why: "만료 · 갱신 일정을 걸려면"
			});
			continue;
		}
		let n = vc(e.key, e.validUntil, a);
		!n || n.phase === "ok" || n.phase === "expired" || r.push({
			kind: "cert_renewal",
			serviceId: t,
			scopeKey: `cert:${e.key}:${e.validUntil}`,
			title: `${p[e.key]} 유효기간이 다가와요`,
			reason: `${e.validUntil}까지예요 — 갱신 준비를 미리 시작해요`,
			internalNote: `${n.phase} · ${n.daysLeft}일 남음 · 준비 ${n.todoOn}${n.graceUntil ? ` · 연장 ${n.graceUntil}` : ""} · ${n.why}`,
			fit: n.phase === "todo" || n.phase === "grace" ? "HIGH" : "MEDIUM",
			customerFit: n.phase === "todo" || n.phase === "grace" ? "HIGH" : "MEDIUM",
			eligibility: "confirmed",
			deadline: n.phase === "grace" ? n.graceUntil : e.validUntil,
			noticeId: null,
			linkUrl: null,
			needs: [],
			hard: !1
		});
	}
}
function iC(e, t, n) {
	for (let r of e.insights ?? []) {
		let i = r.tone === "good" || r.tone === "maybe";
		if (r.key === "startup-tax" && i && t.push({
			kind: "startup_tax",
			serviceId: "TAX02",
			scopeKey: `tax:startup:${JS(e.today)}`,
			title: "창업중소기업 세액감면을 확인해 보세요",
			reason: "업력 · 업종 · 지역으로 보면 감면 대상일 수 있어요 — 세무사와 함께 확인해요",
			internalNote: GS(`맞춤 추천 판정(창업 감면): ${r.headline} — ${r.detail}`, 1e3),
			fit: r.tone === "good" ? "HIGH" : "MEDIUM",
			customerFit: "MEDIUM",
			eligibility: "precheck",
			deadline: null,
			noticeId: null,
			linkUrl: null,
			needs: r.missing,
			hard: !0
		}), r.key === "labcare" && i && t.push({
			kind: "rnd_org",
			serviceId: "RD01",
			scopeKey: "once",
			title: "기업부설연구소 · 전담부서를 검토해 보세요",
			reason: "실제 연구개발을 하고 계시다면 연구조직 인정을 검토할 수 있어요",
			internalNote: GS(`맞춤 추천 판정(연구소): ${r.headline} — ${r.detail} · 인정 ≠ 세액공제 자동 적용`, 1e3),
			fit: r.tone === "good" ? "HIGH" : "MEDIUM",
			customerFit: "MEDIUM",
			eligibility: "precheck",
			deadline: null,
			noticeId: null,
			linkUrl: null,
			needs: r.missing,
			hard: !1
		}), (r.key === "startup-tax" || r.key === "labcare" || r.key === "policy-funding") && $x(r) && r.tone === "need" && r.missing.length) {
			let e = r.key === "startup-tax" ? "TAX02" : r.key === "labcare" ? "RD01" : "FIN05";
			for (let t of r.missing.slice(0, 3)) n.push({
				kind: r.key === "labcare" ? "rnd_org" : r.key === "startup-tax" ? "startup_tax" : "funding_season",
				serviceId: e,
				ask: t,
				why: `${r.label} 판정에 필요`
			});
		}
	}
}
function aC(e, t, n, r, i) {
	let a = n.today, o = t.businessType, s = xS(e, t, a);
	s.length || o && i.push({
		kind: "correction_claim",
		serviceId: "TAX01",
		ask: o === "individual" ? "최근 5년 종합소득세 신고서" : "최근 5년 법인세 신고서",
		why: "실제 신고 이력이 있는 과세연도부터 경정청구를 검토하려면(신고 여부를 짐작하지 않음)"
	});
	for (let e of s) {
		let t = HS(e.year, o);
		r.push({
			kind: "correction_claim",
			serviceId: "TAX01",
			scopeKey: `tax:${o === "individual" ? "income" : "corp"}:${e.year}`,
			title: `${e.year}년 신고분 — 놓친 공제 · 감면이 있는지 확인해 보세요`,
			reason: "이미 낸 세금에서 놓친 혜택이 있는지 세무사와 함께 확인해요",
			internalNote: `신고서 기록 ${e.year}년 · 받은 것: ${[...e.groups].join(", ") || "없음"} · 청구 기한 ${t} — 환급 예상액 · 확정 표현 금지`,
			fit: "MEDIUM",
			customerFit: "MEDIUM",
			eligibility: "precheck",
			deadline: t,
			noticeId: null,
			linkUrl: null,
			needs: [],
			hard: !0
		});
	}
	let c = lf(e), l = `${String(KS(a)).padStart(2, "0")}-${String(qS(a)).padStart(2, "0")}`;
	if (o === "corporation" && (c == null ? l >= "09-01" && l <= "12-15" && i.push({
		kind: "provisional_closing",
		serviceId: "FIS01",
		ask: "결산월(법인 정관 · 결산서)",
		why: "가결산 시기를 결산월에 맞춰 계산하려면"
	}) : c === 12 && l >= "09-15" && l <= "12-15" && r.push({
		kind: "provisional_closing",
		serviceId: "FIS01",
		scopeKey: `year:${JS(a)}`,
		title: "올해 가결산을 같이 점검해요",
		reason: "연말 전에 올해 실적을 미리 보면 세금 · 자금 계획을 미리 세울 수 있어요",
		internalNote: `12월 결산 · ${l >= "10-01" && l <= "10-31" ? "10월 집중" : l < "10-01" ? "사전 안내" : "미완료 반복(14일)"} · 기장 준비 2~3주(보장 아님) · 법정 의무 아님`,
		fit: l >= "10-01" && l <= "10-31" ? "HIGH" : "MEDIUM",
		customerFit: "MEDIUM",
		eligibility: "confirmed",
		deadline: `${JS(a)}-12-15`,
		noticeId: null,
		linkUrl: null,
		needs: [],
		hard: !1
	}), c === 12 && KS(a) <= 3)) {
		let e = JS(a) - 1;
		r.push({
			kind: "post_closing",
			serviceId: "FIS02",
			scopeKey: `year:${e}`,
			title: `${e}년 결산 · 신고 일정을 챙겨요`,
			reason: "결산을 마친 뒤 재무제표로 자금 · 인증 · 세금 계획을 함께 다시 봐요",
			internalNote: `12월 결산 ${e} · 법인세 신고 ${JS(a)}-03-31(법정 일정은 국세청 자료로) · 확정 결산 뒤 재무 재검토`,
			fit: "MEDIUM",
			customerFit: "MEDIUM",
			eligibility: "confirmed",
			deadline: `${JS(a)}-03-31`,
			noticeId: null,
			linkUrl: null,
			needs: [],
			hard: !1
		});
	}
}
function oC(e, t, n, r, i) {
	let a = n.today, o = JS(a), s = KS(a) <= 10 ? "focus" : "prepare_next";
	r.push({
		kind: "funding_season",
		serviceId: "FIN05",
		scopeKey: s === "focus" ? `year:${o}` : `year:${o + 1}:prepare`,
		title: s === "focus" ? "올해 정책자금 검토 시기예요" : "내년 정책자금을 미리 준비해요",
		reason: s === "focus" ? "필요한 자금과 감당할 수 있는 상환 규모부터 함께 확인해요" : "연말에는 결산 · 재무를 정리하고 내년 공고에 맞춰 준비해요",
		internalNote: s === "focus" ? "1~10월 검토 집중(10월도 잔여 예산 부족 가능 · 지역 예산은 확인 전 모름)" : "11~12월 신규 조달 어려움 · 다음 해 자금 계획 · 전년 조건을 지금 접수 가능으로 표시 금지",
		fit: s === "focus" ? "MEDIUM" : "LOW",
		customerFit: "MEDIUM",
		eligibility: "unknown",
		deadline: s === "focus" ? `${o}-10-31` : null,
		noticeId: null,
		linkUrl: null,
		needs: ["자금 필요 · 목적", "기존 보증 · 대출 잔액과 만기"],
		hard: !0
	});
	let c = Il(I(e, "부가세 신고 추이")), l = null, u = "";
	if (c) l = US({
		amount: c.prev.base,
		from: c.prev.from,
		to: c.prev.to,
		final: !0
	}, {
		amount: c.cur.base,
		from: c.cur.from,
		to: c.cur.to,
		final: !0
	}), u = `부가세 ${c.cur.from}~${c.cur.to}`;
	else {
		let t = I(e, "매출 추이"), n = /(20\d{2})년[^(]*\([^)]*?(20\d{2})년보다\s*([+-]?\d+(?:\.\d+)?)%/.exec(t);
		if (n && Number(n[1]) === Number(n[2]) + 1) {
			let e = Number(n[3]) / 100;
			l = US({
				amount: 1e3,
				from: `${n[2]}-01`,
				to: `${n[2]}-12`,
				final: !0
			}, {
				amount: 1e3 * (1 + e),
				from: `${n[1]}-01`,
				to: `${n[1]}-12`,
				final: !0
			}), u = `결산 ${n[1]}년`;
		}
	}
	l && (l.event === "candidate10" || l.event === "priority20") ? r.push({
		kind: "revenue_growth",
		serviceId: "FIN01",
		scopeKey: `event:revenue:${u.replace(/\s+/g, "")}`,
		title: "매출이 늘어 자금 조건을 다시 볼 때예요",
		reason: "늘어난 매출로 보증 · 정책자금 조건을 다시 확인해 볼 수 있어요",
		internalNote: `${u} · ${l.reason} · ${l.event === "priority20" ? "20% 이상 — 우선 내부 검토" : "10% 이상 — 후보"} · 승인 예측 아님`,
		fit: l.event === "priority20" ? "HIGH" : "MEDIUM",
		customerFit: "MEDIUM",
		eligibility: "unknown",
		deadline: null,
		noticeId: null,
		linkUrl: null,
		needs: [],
		hard: !0
	}) : l || i.push({
		kind: "revenue_growth",
		serviceId: "FIN01",
		ask: "부가세 과세표준증명(올해 · 작년 같은 기간) 또는 2년치 재무제표",
		why: "전년 같은 기간 매출 증가를 보려면"
	});
	let d = e.taxProfile ?? {}, f = (e) => {
		if (!e || !e.trim()) return null;
		let t = Number(String(e).replace(/[^0-9-]/g, ""));
		return Number.isFinite(t) ? t : null;
	}, p = f(d.vInc1), m = f(d.vInc2);
	p != null && m != null && p < 0 && m > 0 && r.push({
		kind: "turnaround",
		serviceId: "FIN01",
		scopeKey: `event:turnaround:${o}`,
		title: "흑자로 돌아섰어요 — 자금 조건을 다시 봐요",
		reason: "실적이 좋아진 지금 보증 · 정책자금 조건을 다시 확인해 볼 수 있어요",
		internalNote: `순이익 직전 연도 ${p} → 결산 연도 ${m} · 확정 결산인지 확인`,
		fit: "HIGH",
		customerFit: "MEDIUM",
		eligibility: "unknown",
		deadline: null,
		noticeId: null,
		linkUrl: null,
		needs: [],
		hard: !0
	});
	let h = t.totalAssets?.won ?? null, g = t.totalLiabilities?.won ?? null;
	if (h != null && g != null) {
		let n = h <= g, i = /잠식/.test(I(e, "자본잠식")) || /"capitalErosion"\s*:\s*true/.test(JSON.stringify(e.toolResults ?? []));
		n ? r.push({
			kind: "impairment",
			serviceId: "FIS04",
			scopeKey: `event:impairment:${t.totalAssets?.asOf || o}`,
			title: "재무 구조를 같이 점검해요",
			reason: "자산과 부채 구성을 함께 보며 재무 구조 개선 방법을 찾아요",
			internalNote: `자산 ${h} ≤ 부채 ${g}(${t.totalAssets?.asOf || "기준 연도 모름"}) — 완전자본잠식 여부 확인 · 높은 위험 · 고객 문구는 담당자가`,
			fit: "HIGH",
			customerFit: null,
			eligibility: "unknown",
			deadline: null,
			noticeId: null,
			linkUrl: null,
			needs: [],
			hard: !0
		}) : i && r.push({
			kind: "impairment",
			serviceId: "FIN01",
			scopeKey: `event:impairment-resolved:${t.totalAssets?.asOf || o}`,
			title: "재무 구조가 좋아졌어요 — 자금 조건을 다시 봐요",
			reason: "개선된 재무로 보증 · 정책자금 조건을 다시 확인해 볼 수 있어요",
			internalNote: `예전 자본잠식 기록 → 지금 자산 ${h} > 부채 ${g} — 해소 시점 · 확정 결산 확인`,
			fit: "HIGH",
			customerFit: "MEDIUM",
			eligibility: "unknown",
			deadline: null,
			noticeId: null,
			linkUrl: null,
			needs: [],
			hard: !0
		});
	}
	let _ = [["보증 만기", "보증"], ["대출 만기", "대출"]], v = !1;
	for (let [t, n] of _) {
		let i = I(e, t);
		if (!i) continue;
		v = !0;
		let o = QS(i);
		if (!o) continue;
		let s = XS(a, o);
		s >= 0 && s <= 90 && r.push({
			kind: "loan_maturity",
			serviceId: "FIN08",
			scopeKey: `event:maturity:${n}:${o}`,
			title: `${n} 만기(${o})가 다가와요`,
			reason: "만기 전에 연장 · 상환 · 전환 방법을 함께 확인해요",
			internalNote: `${t} ${i} · ${s}일 남음 · 전환 · 병행 조건은 기관 확인 뒤 확정`,
			fit: "HIGH",
			customerFit: "HIGH",
			eligibility: "confirmed",
			deadline: o,
			noticeId: null,
			linkUrl: null,
			needs: [],
			hard: !0
		});
	}
	let y = I(e, "보증 상환일");
	if (y) {
		v = !0;
		let e = QS(y);
		e && e <= a && XS(e, a) <= 180 && r.push({
			kind: "guarantee_repaid",
			serviceId: "FIN01",
			scopeKey: `event:repaid:${e}`,
			title: "보증을 상환하셨어요 — 다음 자금 조건을 다시 봐요",
			reason: "상환 뒤 보증 여력이 생겼을 수 있어요 — 조건을 함께 확인해요",
			internalNote: `보증 상환 ${e} · 순증 · 전환 조건은 기관 확인 뒤`,
			fit: "MEDIUM",
			customerFit: "MEDIUM",
			eligibility: "unknown",
			deadline: null,
			noticeId: null,
			linkUrl: null,
			needs: [],
			hard: !0
		});
	}
	v || i.push({
		kind: "loan_maturity",
		serviceId: "FIN08",
		ask: "기존 보증 · 대출(기관 · 잔액 · 만기)",
		why: "만기 · 전환 · 상환 뒤 재검토를 챙기려면(있으면 그대로 고지)"
	});
}
function sC(e, t) {
	let n = [], r = [];
	if (e.archivedAt) return {
		candidates: n,
		asks: r
	};
	let i = Wa(e, /* @__PURE__ */ new Date(`${t.today}T00:00:00`)), a = [
		(e, t, n, r) => nC(e, n, r),
		rC,
		(e, t, n, r, i) => iC(n, r, i),
		aC,
		oC
	];
	for (let o of a) try {
		o(e, i, t, n, r);
	} catch {}
	let o = /* @__PURE__ */ new Set(), s = n.filter((e) => {
		let t = `${e.serviceId}|${e.scopeKey}`;
		return o.has(t) ? !1 : (o.add(t), !0);
	}), c = /* @__PURE__ */ new Set();
	return {
		candidates: s,
		asks: r.filter((e) => c.has(e.ask) ? !1 : (c.add(e.ask), !0))
	};
}
function cC(e, t, n, r = "0.1.0") {
	return {
		workspace_id: t,
		client_id: n,
		service_id: e.serviceId,
		scope_key: e.scopeKey,
		origin: "auto",
		title: e.title,
		reason: e.reason,
		deadline: e.deadline,
		link_url: e.linkUrl,
		notice_id: e.noticeId,
		internal_note: [
			e.internalNote,
			e.needs.length ? `받을 자료: ${e.needs.join(", ")}` : "",
			e.hard ? "담당자 판단 필요" : ""
		].filter(Boolean).join(" · ").slice(0, 1e3),
		fit: e.fit,
		customer_fit: e.customerFit,
		eligibility: e.eligibility,
		rule_version: r
	};
}
//#endregion
//#region src/services/growth/centerFlow.ts
function lC(e) {
	return {
		pblancId: e.source_id,
		pblancNm: e.title,
		jrsdInsttNm: e.agency ?? "",
		excInsttNm: e.executor ?? "",
		reqstBeginEndDe: e.period_text ?? "",
		pldirSportRealmLclasCodeNm: e.category ?? "",
		trgetNm: e.target ?? "",
		bsnsSumryCn: e.summary ?? "",
		pblancUrl: e.url ?? "",
		hashtags: e.hashtags ?? "",
		creatPnttm: e.posted_at ?? ""
	};
}
function uC(e, t) {
	let n = VS(e.map(lC), t), r = new Map(e.map((e) => [e.source_id, e.id]));
	return {
		notices: n,
		centralIdOf: (e) => e.externalId ? r.get(e.externalId) ?? null : null
	};
}
var dC = Object.keys({
	FIN: "정책금융",
	GOV: "정부지원사업",
	CERT: "기업인증",
	RD: "연구개발",
	IP: "지식재산",
	TAX: "세무",
	PAY: "대표자 보상",
	FIS: "재무 · 결산",
	CORP: "법인 관리",
	LAB: "노무 · 고용",
	RISK: "위험 관리",
	SALES: "판로 · 조달",
	AX: "AX · 신사업",
	SITE: "사업장 · 시설",
	VALUE: "기업가치 · 지분"
}), Z = "PUBLIC_AUTO", Q = "REVIEW_REQUIRED", fC = "EXPERT_ONLY", pC = {
	FIN: [
		[
			"신보 일반보증",
			Q,
			"event",
			"funding",
			"/tools/policy-funding"
		],
		[
			"신보 스타트업",
			Q,
			"event",
			"funding",
			"/tools/policy-funding"
		],
		[
			"기보 기술보증",
			Q,
			"event",
			"funding",
			"/tools/policy-funding"
		],
		[
			"지역신보",
			Q,
			"event",
			"funding",
			"/tools/policy-funding"
		],
		[
			"중진공 정책자금",
			Q,
			"event",
			"funding",
			"/tools/policy-funding"
		],
		[
			"소진공 정책자금",
			Q,
			"event",
			"funding",
			"/tools/policy-funding"
		],
		[
			"은행 금융 · 보증료/이차보전",
			Q,
			"event",
			"funding"
		],
		[
			"대출 만기 · 보증전환 검토",
			Q,
			"event",
			"funding"
		]
	],
	GOV: [
		[
			"사업화 지원",
			Z,
			"notice",
			"grant",
			"/grants"
		],
		[
			"AX · 디지털전환",
			Z,
			"notice",
			"grant",
			"/grants"
		],
		[
			"스마트공장",
			Z,
			"notice",
			"grant",
			"/grants"
		],
		[
			"혁신바우처",
			Z,
			"notice",
			"grant",
			"/grants"
		],
		[
			"지역특화사업",
			Z,
			"notice",
			"grant",
			"/grants"
		],
		[
			"시설 · 장비 지원",
			Z,
			"notice",
			"grant",
			"/grants"
		],
		[
			"교육 · 멘토링",
			Z,
			"notice",
			"grant",
			"/grants"
		],
		[
			"입주공간 · 창업보육",
			Z,
			"notice",
			"grant",
			"/grants"
		]
	],
	CERT: [
		[
			"벤처확인",
			Z,
			"cert_validity",
			"cert",
			"/tools/cert-os"
		],
		[
			"메인비즈",
			Z,
			"cert_validity",
			"cert",
			"/tools/cert-os"
		],
		[
			"이노비즈",
			Z,
			"cert_validity",
			"cert",
			"/tools/cert-os"
		],
		[
			"ISO9001",
			Z,
			"cert_validity",
			"cert"
		],
		[
			"ISO14001",
			Z,
			"cert_validity",
			"cert"
		],
		[
			"여성기업",
			Z,
			"cert_validity",
			"cert",
			"/tools/cert-os"
		],
		[
			"장애인기업",
			Z,
			"cert_validity",
			"cert"
		],
		[
			"NET/NEP 등 기술인증",
			Q,
			"cert_validity",
			"cert"
		]
	],
	RD: [
		[
			"기업부설연구소",
			Z,
			"once",
			"tax_save",
			"/tools/labcare"
		],
		[
			"연구개발전담부서",
			Z,
			"once",
			"tax_save",
			"/tools/labcare"
		],
		[
			"연구인력 요건",
			Q,
			"event",
			"tax_save",
			"/tools/labcare"
		],
		[
			"연구노트 · 비용 증빙",
			Z,
			"cycle_year",
			null,
			"/tools/labcare"
		],
		[
			"연구개발비 사전심사",
			Q,
			"tax_year",
			"tax_save"
		],
		[
			"R&D 공모",
			Z,
			"notice",
			"grant",
			"/grants"
		],
		[
			"기술사업화",
			Z,
			"notice",
			"grant",
			"/grants"
		],
		[
			"연구조직 변경 · 사후관리",
			Z,
			"event",
			null,
			"/tools/labcare"
		]
	],
	IP: [
		[
			"특허 출원",
			Z,
			"once",
			"cert",
			"/patent-venture"
		],
		[
			"특허 등록",
			Z,
			"once",
			"cert",
			"/patent-venture"
		],
		[
			"상표",
			Z,
			"once",
			"cert"
		],
		[
			"디자인",
			Z,
			"once",
			"cert"
		],
		[
			"실용신안",
			Z,
			"once",
			"cert"
		],
		[
			"권리 유지",
			Z,
			"event",
			"cert"
		],
		[
			"기술이전 · 라이선스",
			Q,
			"event",
			"ax"
		],
		[
			"IP금융",
			Q,
			"event",
			"funding"
		]
	],
	TAX: [
		[
			"경정청구",
			Z,
			"tax_year",
			"tax_refund"
		],
		[
			"창업중소기업 감면",
			Q,
			"tax_year",
			"tax_save",
			"/tools/startup-tax"
		],
		[
			"창업벤처 감면",
			Q,
			"tax_year",
			"tax_save",
			"/tools/startup-tax"
		],
		[
			"중소기업 특별세액감면",
			Q,
			"tax_year",
			"tax_save"
		],
		[
			"연구개발 세액공제",
			Q,
			"tax_year",
			"tax_save",
			"/tools/labcare"
		],
		[
			"고용 관련 세액공제",
			Q,
			"tax_year",
			"tax_save",
			"/tools/employment"
		],
		[
			"투자 세액공제",
			Q,
			"tax_year",
			"tax_save"
		],
		[
			"이월공제 · 결손금 검토",
			Q,
			"tax_year",
			"tax_refund"
		]
	],
	PAY: [
		[
			"대표 급여",
			Q,
			"cycle_year",
			"exec_pay",
			"/tools/tax"
		],
		[
			"임원 상여",
			Q,
			"cycle_year",
			"exec_pay",
			"/tools/tax"
		],
		[
			"배당",
			Q,
			"cycle_year",
			"dividend",
			"/tools/tax"
		],
		[
			"임원퇴직금",
			Q,
			"once",
			"exec_pay",
			"/tools/tax"
		],
		[
			"적법한 비용 정산",
			Q,
			"cycle_year",
			"corp_funds"
		],
		[
			"급여 · 배당 비교",
			Q,
			"cycle_year",
			"dividend",
			"/tools/tax"
		],
		[
			"보상규정 점검",
			Q,
			"once",
			"exec_pay"
		],
		[
			"법인자금 적법 활용 종합상담",
			Q,
			"once",
			"corp_funds"
		]
	],
	FIS: [
		[
			"가결산",
			Z,
			"cycle_year",
			"fin_structure"
		],
		[
			"확정 결산",
			Z,
			"cycle_year",
			"fin_structure"
		],
		[
			"부채 · 이자부담",
			Q,
			"event",
			"fin_structure"
		],
		[
			"자본잠식",
			Q,
			"event",
			"fin_structure"
		],
		[
			"가지급금",
			Q,
			"event",
			"corp_funds",
			"/tools/tax"
		],
		[
			"가수금",
			Q,
			"event",
			"corp_funds"
		],
		[
			"이익잉여금",
			Q,
			"cycle_year",
			"dividend",
			"/tools/tax"
		],
		[
			"매출채권 · 재고 관리",
			Z,
			"cycle_year",
			"fin_structure"
		]
	],
	CORP: [
		[
			"정관",
			Z,
			"once",
			null
		],
		[
			"변경등기",
			Z,
			"event",
			null
		],
		[
			"임원 임기",
			Z,
			"event",
			null
		],
		[
			"정기주주총회",
			Z,
			"cycle_year",
			null
		],
		[
			"주주명부",
			Z,
			"event",
			null
		],
		[
			"증자",
			Q,
			"event",
			"fin_structure"
		],
		[
			"사업목적 변경",
			Z,
			"event",
			null
		],
		[
			"계약 · 법인 기록 관리",
			Z,
			"once",
			null
		]
	],
	LAB: [
		[
			"근로계약",
			Z,
			"once",
			null,
			"/tools/employment"
		],
		[
			"급여 · 최저임금 점검",
			Z,
			"cycle_year",
			null,
			"/tools/employment"
		],
		[
			"4대보험",
			Z,
			"cycle_year",
			null,
			"/tools/employment"
		],
		[
			"원천세",
			Z,
			"cycle_year",
			null
		],
		[
			"퇴직연금",
			Z,
			"once",
			null
		],
		[
			"채용지원",
			Z,
			"notice",
			"grant",
			"/tools/employment"
		],
		[
			"고용유지 · 장려금",
			Z,
			"notice",
			"grant",
			"/tools/employment"
		],
		[
			"육아휴직 · 가족친화",
			Z,
			"once",
			"grant"
		]
	],
	RISK: [
		[
			"산업안전",
			Z,
			"once",
			null
		],
		[
			"개인정보",
			Z,
			"once",
			null
		],
		[
			"정보보안",
			Z,
			"once",
			null
		],
		[
			"계약 리스크",
			Q,
			"event",
			null
		],
		[
			"재난 · 복구",
			Z,
			"once",
			null
		],
		[
			"거래처 신용 · 채권보험",
			Q,
			"event",
			"fin_structure"
		],
		[
			"법적 의무 일정",
			Z,
			"cycle_year",
			null
		],
		[
			"보험 검토(내부 전문가 전용)",
			fC,
			"once",
			null,
			void 0,
			!0
		]
	],
	SALES: [
		[
			"공공조달 기초",
			Z,
			"once",
			"grant"
		],
		[
			"나라장터",
			Z,
			"once",
			"grant"
		],
		[
			"직접생산확인",
			Z,
			"cert_validity",
			"cert"
		],
		[
			"벤처나라",
			Z,
			"once",
			"grant"
		],
		[
			"수출바우처",
			Z,
			"notice",
			"grant",
			"/grants"
		],
		[
			"해외규격인증",
			Z,
			"once",
			"cert"
		],
		[
			"무역보험",
			Q,
			"event",
			"funding"
		],
		[
			"신규판로 · 마케팅",
			Z,
			"once",
			"ax",
			"/marketing"
		]
	],
	AX: [
		[
			"업무진단",
			Z,
			"once",
			"ax"
		],
		[
			"AX MVP",
			Z,
			"once",
			"ax"
		],
		[
			"본업 실증",
			Z,
			"once",
			"ax"
		],
		[
			"운영 안정화",
			Z,
			"once",
			"ax"
		],
		[
			"고객 플랫폼",
			Z,
			"once",
			"ax"
		],
		[
			"데이터 품질",
			Z,
			"once",
			"ax"
		],
		[
			"기술자산 · IP 증빙",
			Z,
			"once",
			"ax"
		],
		[
			"신사업 검증",
			Z,
			"once",
			"ax"
		]
	],
	SITE: [
		[
			"공장 매입",
			Q,
			"event",
			"funding"
		],
		[
			"공장 이전",
			Q,
			"event",
			"funding"
		],
		[
			"설비 증설",
			Q,
			"event",
			"funding"
		],
		[
			"시설자금",
			Q,
			"event",
			"funding",
			"/tools/policy-funding"
		],
		[
			"에너지효율",
			Z,
			"notice",
			"grant",
			"/grants"
		],
		[
			"안전시설",
			Z,
			"once",
			"grant"
		],
		[
			"사업용 부동산 세제 검토",
			fC,
			"once",
			"tax_save"
		],
		[
			"임대차 · 입주",
			Z,
			"event",
			null
		]
	],
	VALUE: [
		[
			"기업가치",
			Q,
			"once",
			"fin_structure"
		],
		[
			"투자유치",
			Q,
			"once",
			"funding"
		],
		[
			"지분구조",
			Q,
			"once",
			"fin_structure"
		],
		[
			"사업전환",
			Q,
			"once",
			"ax"
		],
		[
			"사업재편",
			Q,
			"once",
			"ax"
		],
		[
			"가업승계",
			fC,
			"once",
			null
		],
		[
			"주식소각 · 자본거래",
			fC,
			"once",
			null
		],
		[
			"M&A",
			fC,
			"once",
			null
		]
	]
}, mC = [
	...[
		1,
		2,
		3,
		4,
		5,
		6,
		7,
		8
	].map((e) => `FIN0${e}`),
	...[
		1,
		2,
		3,
		4,
		5,
		6
	].map((e) => `GOV0${e}`),
	"CERT01",
	"CERT02",
	"CERT03",
	"CERT06",
	"RD01",
	"RD02",
	"RD08",
	"IP01",
	"IP02",
	...[
		1,
		2,
		3,
		4,
		5,
		6,
		7,
		8
	].map((e) => `TAX0${e}`),
	"FIS01",
	"FIS02",
	"FIS05",
	"FIS06",
	"FIS07",
	"CORP03",
	"CORP04",
	"LAB03",
	"LAB04"
], hC = new Set(mC), gC = /* @__PURE__ */ new Set([
	"FIS02",
	"CORP02",
	"CORP03",
	"CORP04",
	"LAB03",
	"LAB04",
	"RD08",
	"RISK07"
]), _C = dC.flatMap((e) => pC[e].map(([t, n, r, i, a, o], s) => {
	let c = `${e}${String(s + 1).padStart(2, "0")}`, l = hC.has(c), u = n === "EXPERT_ONLY" ? "EXPERT_ONLY" : l ? "REVIEW_REQUIRED" : "DRAFT";
	return {
		id: c,
		category: e,
		seq: s + 1,
		label: t,
		publication: n,
		verification: u,
		priority: l,
		scope: r,
		consultTopic: i,
		...a ? { toolPath: a } : {},
		...o ? { insurance: o } : {},
		...gC.has(c) ? { obligation: !0 } : {}
	};
}));
new Map(_C.map((e) => [e.id, e]));
//#endregion
//#region src/services/growth/sources.ts
var vC = [
	{
		id: "L01",
		title: "조세특례제한법 제6조제2항(창업벤처 세액감면)",
		url: "https://www.law.go.kr/LSW/lsLinkProc.do?joLnkStr=%EC%A0%9C6%EC%A1%B0&lsNm=%EC%A1%B0%EC%84%B8%ED%8A%B9%EB%A1%80%EC%A0%9C%ED%95%9C%EB%B2%95&mode=11",
		scope: "partial",
		checkedAt: "2026-12-01",
		reviewDue: "2026-12-31",
		limits: "시행 2026-09-18 법률 제21467호 원문 확인 — 제6조②: 창업 후 3년 이내 · 2027-12-31까지 벤처 확인 · 100분의 50 · 확인 취소 · 유효기간 만료(재확인 제외) 시 끝. 업종 제외 · 시행령 · 제1항 겹침은 세무사 확인."
	},
	{
		id: "L02",
		title: "국세기본법 제45조의2(경정 등의 청구)",
		url: "https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=900034547",
		scope: "partial",
		checkedAt: "2026-12-01",
		reviewDue: "2026-12-31",
		limits: "시행 2026-10-02 법률 제21987호 원문 확인 — ① 법정신고기한이 지난 후 5년 이내 · 처분을 안 날부터 3개월(5년 한정) ② 후발적 사유를 안 날부터 3개월. 세목 · 개별 예외는 세무사 확인."
	},
	{
		id: "L03",
		title: "이노비즈 운영규정",
		url: "https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000280952&chrClsCd=010201",
		scope: "partial",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-31",
		limits: "2026-06-22 시행 · 업력 3년 · 업종 요건. 제외 · 평가 세부 검증 필요."
	},
	{
		id: "L04",
		title: "메인비즈 운영규정",
		url: "https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000280984",
		scope: "partial",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-31",
		limits: "업력 3년 기본. 제외 및 업력 산정 예외 확인 필요."
	},
	{
		id: "L05",
		title: "연구소 · 전담부서 신규신고 요건",
		url: "https://www.rnd.or.kr/user/newly/requirements.do",
		scope: "partial",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-31",
		limits: "인적 · 물적 요건 및 대표 · 학력 예외. 연구조직 인정과 세액공제는 별도."
	},
	{
		id: "L06",
		title: "2026 중진공 정책자금 변경공고(기업마당)",
		url: "https://bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=PBLN_000000000128114",
		scope: "existence",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-07",
		limits: "공고 존재 및 자금 구분 확인. 첨부 세부 조건 미검증."
	},
	{
		id: "L07",
		title: "2026 소진공 정책자금 변경공고(기업마당)",
		url: "https://www.bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=PBLN_000000000128098",
		scope: "existence",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-07",
		limits: "변경공고 존재 확인. 자금별 세부 조건 미검증."
	},
	{
		id: "L08",
		title: "기업마당 공고 API",
		url: "https://bizinfo.go.kr/apiList.do",
		scope: "existence",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-31",
		limits: "공식 공고 API 제공 확인. 실제 키 · 응답 · 이용조건 · 쪽 나눔 한계는 운영 키로 검증 필요."
	},
	{
		id: "L09",
		title: "세무사법 제2조의2(소개 · 알선 대가 금지)",
		url: "https://www.law.go.kr/lsInfoP.do?efYd=20260624&lsiSeq=280355",
		scope: "partial",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-31",
		limits: "세무대리 소개 · 알선 대가 금지. 업무 · 수익모델 별도 검토."
	},
	{
		id: "L10",
		title: "금융소비자보호법 제12조(판매업자 등록)",
		url: "https://law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1025059005",
		scope: "partial",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-31",
		limits: "판매 · 대리 · 중개 · 자문업 등록. 정책자금별 적용 · 허용 업무 별도 검토."
	},
	{
		id: "L11",
		title: "소상공인기본법 제2조",
		url: "https://law.go.kr/lsInfoP.do?ancYnChk=0&lsId=013671",
		scope: "partial",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-31",
		limits: "소기업 및 근로자 요건. 특례와 시행일 별도."
	},
	{
		id: "L12",
		title: "소상공인기본법 시행령 제3조",
		url: "https://law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lspttninfSeq=164825",
		scope: "partial",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-31",
		limits: "업종별 10/5명 미만 및 상시근로자 산정. 매출액 표 · 예외 전체는 후속 검증."
	},
	{
		id: "L13",
		title: "중진공 융자제한기업",
		url: "https://search.kosmes.or.kr/nsh/SH/SBI/SHSBI002M0.do",
		scope: "existence",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-07",
		limits: "소상공인 제조업 · 혁신성장 · 초격차 · 신산업 등 예외 및 자금별 조건. 개별 공고별 세부 적용 필요."
	},
	{
		id: "L14",
		title: "중진공 정책자금 절차",
		url: "https://hp.kosmes.or.kr/nsh/SH/SBI/SHSBI003M0.do",
		scope: "existence",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-31",
		limits: "정책우선도 · 평가 · 융자 결정 · 사후관리. 자기 신고와 기관 결정 구분."
	},
	{
		id: "L15",
		title: "신보 공식 FAQ(전환보증)",
		url: "https://www.kodit.or.kr/kodit/na/ntt/selectNttList.do?bbsId=77&mi=2611",
		scope: "existence",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-31",
		limits: "기보 보증 해지 후 신보 전환보증 가능 안내. 상품별 제한 · 실제 조건 별도 확인."
	},
	{
		id: "L16",
		title: "중기부 2026-11-24 중진공 변경공고(제2026-639호)",
		url: "https://www.mss.go.kr/site/smba/ex/bbs/View.do?bcIdx=1072735&cbIdx=310",
		scope: "existence",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-07",
		limits: "변경 공고 존재 확인. 첨부 전체 조건 미검증."
	},
	{
		id: "L17",
		title: "중기부 공식 공고 목록(소상공인 정책자금 변경 제2026-616호)",
		url: "https://www.mss.go.kr/site/smba/ex/bbs/List.do?cbIdx=310",
		scope: "existence",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-07",
		limits: "변경 공고 확인. 개별 조건 미검증."
	},
	{
		id: "L18",
		title: "중기부 2026-10-01 중진공 변경공고(혁신성장 공동기준 7차)",
		url: "https://mss.go.kr/site/smba/ex/bbs/View.do?bcIdx=1071549&cbIdx=310&parentSeq=1071549",
		scope: "existence",
		checkedAt: "2026-11-30",
		reviewDue: "2026-12-07",
		limits: "혁신성장 공동기준 7차 개편 반영 확인. 분야 코드 · 최신 별표 확인 필요."
	},
	{
		id: "L19",
		title: "벤처기업확인요령(중기부 고시 제2025-28호 · 2025-04-01 시행)",
		url: "https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000256932",
		scope: "existence",
		checkedAt: "2026-12-01",
		reviewDue: "2026-12-31",
		limits: "머리(시행 2025-04-01 · 고시 제2025-28호 · 일부개정)만 확인 · 본문이 접혀 조문 미확인. 지금 재확인 기준(만료 2개월 전 ~ 만료 후 1개월)은 기존 기록 — 원문 대조 필요."
	},
	{
		id: "L20",
		title: "벤처기업확인요령 개정(중기부 고시 제2026-68호 · 2026-08-20 시행)",
		url: "https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulSeq=2100000284090",
		scope: "existence",
		checkedAt: "2026-12-01",
		reviewDue: "2026-12-31",
		limits: "머리(시행 2026-08-20 · 일부개정) · 중기부 고시 공지(2026-08-20 · 붙임 hwpx · pdf) 확인. 본문 · 부칙 미확인 — 개정 제19조(재확인) 시행일(기존 기록 2027-02-21)은 원문 대조 필요."
	},
	{
		id: "M01",
		kind: "internal",
		title: "미래AI랩 경영관리 기준 — 가결산 · 결산 준비 권장 일정",
		url: "internal:mirae/management-calendar",
		scope: "existence",
		checkedAt: "2026-12-01",
		reviewDue: "2026-12-31",
		limits: "법령 아님(내부 기준 · 법정 의무로 표시하지 않음). 12월 결산 법인 9월 중순 ~ 12월 중순 가결산 안내(10월 집중) — 일반 안내만 자동 추천 가능. 구체 절세 · 재무개선 전략은 담당자 승인."
	}
], yC = "0.1.0", bC = "2026-11-30", $ = (e, t, n, r, i, a, o = null) => ({
	serviceId: e,
	version: yC,
	kinds: t,
	sourceIds: n,
	profileFields: r,
	trigger: i,
	verifyNeeded: a,
	effectiveFrom: bC,
	effectiveTo: o
}), xC = [
	"businessType",
	"establishedAt",
	"industry",
	"revenue",
	"employeeCount",
	"liabilities",
	"guarantees"
], SC = [
	"기관 · 상품별 최신 공고 전문",
	"중복 · 병행 · 전환 조건",
	"기존 보증 잔액 기록 방식"
], CC = [
	$("FIN01", ["legal", "practice"], ["L15"], xC, "매출 · 재무 이벤트(전년 동기간 대비 증가 · 흑자전환 · 보증 상환) 뒤 내부 검토 후보", SC),
	$("FIN02", ["legal", "practice"], [], xC, "기술 · 사업화 증빙이 있는 초기 기업 내부 검토 후보", ["신보 스타트업 프로그램 공식 조건", ...SC]),
	$("FIN03", ["legal", "practice"], [], xC, "기술 · 사업화 증빙(특허 · 실증 · 계약) 확인 뒤 내부 검토 후보", ["기보 상품별 공식 조건", ...SC]),
	$("FIN04", ["legal", "practice"], ["L11", "L12"], xC, "지역 · 상품별 자격 확인 대상(인원수만으로 제외 금지)", ["지역재단별 상품", ...SC]),
	$("FIN05", ["legal", "practice"], [
		"L06",
		"L13",
		"L14",
		"L16",
		"L18"
	], xC, "자금별 자격 · 소상공인 예외(제조 · 혁신성장 등) 확인 대상", ["자금별 별표 · 분야 코드", ...SC]),
	$("FIN06", ["legal", "practice"], [
		"L07",
		"L11",
		"L12",
		"L17"
	], xC, "소상공인 자격(업종별 상시근로자) 확인 대상", ["자금별 세부 조건", ...SC]),
	$("FIN07", ["practice"], [], xC, "인증 · 담보 · 금리 우대 검토 후보", ["은행 상품별 조건(공식 출처 없음)"]),
	$("FIN08", ["legal", "fact"], ["L15"], ["liabilities", "guarantees"], "보증 · 대출 만기 90일 전 · 전환 검토 요청 시", ["유형별 병행 제한 공식 확인"]),
	...[
		"GOV01",
		"GOV02",
		"GOV03",
		"GOV04",
		"GOV05",
		"GOV06"
	].map((e) => $(e, ["legal", "fact"], ["L08"], [
		"region",
		"industry",
		"establishedAt",
		"employeeCount",
		"revenue",
		"certs"
	], "기업마당 공고 중 지역 · 업종 · 업력 · 규모 조건이 명시적으로 맞는 공고(모르는 조건은 추가 확인)", ["기업마당 운영 키 응답 · 쪽 나눔 · 이용조건", "공고 글 조건 읽기 정확도"])),
	$("CERT01", ["legal", "policy"], ["L19", "L20"], [
		"establishedAt",
		"certs",
		"industry"
	], "미보유 · 창업 초기부터 안내 · 2년차 강화 · 3년 도달 전 기한 위험", ["벤처기업법 · 확인 유형별 공식 요건", "확인 리드타임(보장 아님)"]),
	$("CERT02", ["legal"], ["L04"], [
		"establishedAt",
		"certs",
		"industry"
	], "업력 3년 도달 90일 전 사전 준비", ["업력 산정 예외 · 제외 업종"]),
	$("CERT03", ["legal"], ["L03"], [
		"establishedAt",
		"certs",
		"industry"
	], "업력 3년 · 대상 업종 확인 뒤", ["평가 · 제외 세부"]),
	$("CERT06", ["legal"], [], ["representativeGender", "certs"], "여성 대표 · 미보유", ["여성기업 확인 공식 요건(대표 성별은 대표가 고른 값만)"]),
	$("RD01", ["legal"], ["L05"], [
		"employeeCount",
		"researchers",
		"certs"
	], "실제 R&D · 전담요원 · 전용 공간이 확인될 때 검토", ["기업유형별 인원 요건 · 예외"]),
	$("RD02", ["legal"], ["L05"], [
		"employeeCount",
		"researchers",
		"certs"
	], "연구소 요건 미달 · 전담부서 1명 요건 검토", ["기업유형별 예외"]),
	$("RD08", ["legal"], ["L05"], ["certs", "researchers"], "연구조직 보유 · 변경신고 · 사후관리 주기", ["변경신고 기한 · 취소 사유"]),
	$("IP01", ["policy"], [], ["industry"], "핵심 기술 · 제품과 연결된 아이디어가 있을 때(출원과 등록 구분)", ["IP 관련 지원사업 연결"]),
	$("IP02", ["policy"], [], ["industry"], "출원 뒤 심사 · 등록 단계", ["등록 유지 일정"]),
	$("TAX01", ["legal", "fact"], ["L02"], [
		"taxFilings",
		"businessType",
		"fiscalYearEnd"
	], "실제 신고 이력이 있는 과세연도(신고 여부 모르면 먼저 확인) · 과세연도별 한 번", ["세목별 기한 · 후발적 사유"]),
	$("TAX02", ["legal", "fact"], ["L01"], [
		"establishedAt",
		"industry",
		"region",
		"businessType"
	], "창업 후 5개 과세연도 안 · 업종 · 지역 확인", ["시행령 업종 · 지역 판정 전문"]),
	$("TAX03", ["legal", "fact"], ["L01"], [
		"establishedAt",
		"certs",
		"industry"
	], "창업 후 3년 안 벤처확인 · 2027-12-31 까지 확인(법정 일몰 별도 계산)", ["기산 · 제1항 제외 · 취소/만료 · 법인전환"], "2027-12-31"),
	$("TAX04", ["legal"], [], [
		"industry",
		"region",
		"revenue"
	], "중소기업 특별세액감면 업종 · 지역 확인 대상", ["조특법 제7조 전문"]),
	$("TAX05", ["legal"], [], ["certs", "researchers"], "연구조직 · 연구개발비 증빙이 있을 때", ["공제율 · 대상 비용 전문"]),
	$("TAX06", ["legal", "fact"], [], ["employeeCount", "hires"], "상시근로자 증가 · 청년 등 채용이 확인될 때", ["과세연도별 제도 전문"]),
	$("TAX07", ["legal"], [], ["investments"], "사업용 자산 투자가 확인될 때", ["투자 세액공제 전문"]),
	$("TAX08", ["legal", "fact"], [], ["taxFilings", "losses"], "결손 · 이월공제 기록이 있을 때", ["이월 기간 · 한도 전문"]),
	$("FIS01", ["policy"], ["M01"], ["fiscalYearEnd"], "결산월 기준 9월 중순 사전 안내 · 10월 집중 · 미완료 시 12월 중순까지(기본 14일 간격 · 조정 가능)", ["결산월이 12월이 아닌 기업의 상대 날짜"]),
	$("FIS02", ["policy"], [], ["fiscalYearEnd"], "결산월 뒤 확정 결산 · 신고 일정(법정 일정은 공식 자료로)", ["국세청 최신 신고 일정 · 공휴일"]),
	$("FIS05", ["practice"], [], ["taxProfile"], "가지급금 기록이 있을 때 내부 후보만(잔액 자체를 문제로 단정 금지)", ["내부 검토 기준 문서화"]),
	$("FIS06", ["practice"], [], ["taxProfile"], "가수금 기록이 있을 때 내부 후보만", ["내부 검토 기준 문서화"]),
	$("FIS07", ["practice"], [], ["taxProfile"], "이익잉여금 · 배당 가능 이익 기록이 있을 때 내부 후보만", ["적법 절차 · 세금 검토 체크리스트"]),
	$("CORP03", ["legal", "fact"], [], ["officerTermEnd"], "등기 임원 임기 만료 90일 전", ["상법 임기 · 변경등기 기한 전문"]),
	$("CORP04", ["legal", "fact"], [], ["fiscalYearEnd", "businessType"], "법인 · 결산월 뒤 정기주주총회 시기", ["상법 · 정관 기준 전문"]),
	$("LAB03", ["legal"], [], ["employeeCount"], "직원이 있을 때 월별 신고 · 정산 일정", ["4대보험 신고 일정 공식 자료"]),
	$("LAB04", ["legal"], [], ["employeeCount"], "원천세 신고 주기(월 · 반기) 확인", ["반기 납부 특례 요건"])
], wC = new Map(CC.map((e) => [e.serviceId, e]));
function TC(e) {
	return wC.get(e);
}
vC.map((e) => ({
	id: e.id,
	scope: e.scope,
	reviewDue: e.reviewDue,
	verifiedAt: e.scope === "full" ? e.checkedAt : null,
	verifiedBy: e.scope === "full" ? "code" : null
}));
//#endregion
//#region src/services/growth/serverEngine.ts
var EC = "3.0.0", DC = 60;
function OC(e) {
	return wr({
		...e.payload && typeof e.payload == "object" ? e.payload : {},
		id: String(e.id),
		workspaceId: e.workspace_id ? String(e.workspace_id) : null,
		companyName: String(e.company_name ?? ""),
		status: e.status ?? "active",
		nextAction: String(e.next_action ?? ""),
		nextActionDueDate: e.next_action_due_date ? String(e.next_action_due_date) : "",
		createdAt: String(e.created_at ?? ""),
		updatedAt: String(e.updated_at ?? "")
	});
}
function kC(e) {
	let t = 2166136261, n = 16777619;
	for (let r = 0; r < e.length; r += 1) {
		let i = e.charCodeAt(r);
		t = Math.imul(t ^ i, 16777619) >>> 0, n = Math.imul(n ^ i ^ r & 255, 1540483477) >>> 0;
	}
	return `${t.toString(16).padStart(8, "0")}${n.toString(16).padStart(8, "0")}${((t ^ n) >>> 0).toString(16).padStart(8, "0")}${(t + n >>> 0).toString(16).padStart(8, "0")}`;
}
var AC = (e) => {
	if (typeof e != "object" || !e) return JSON.stringify(e ?? null);
	if (Array.isArray(e)) return `[${e.map(AC).join(",")}]`;
	let t = e;
	return `{${Object.keys(t).sort().map((e) => `${JSON.stringify(e)}:${AC(t[e])}`).join(",")}}`;
};
function jC(e, t) {
	let n = Wa(e, /* @__PURE__ */ new Date(`${t}T00:00:00`)), r = {
		businessType: n.businessType,
		establishedAt: n.establishedAt,
		industry: n.industry,
		industryText: n.industryText,
		employeeCount: n.employeeCount,
		address: n.address,
		revenue: n.revenue,
		operatingProfit: n.operatingProfit,
		netIncome: n.netIncome,
		totalAssets: n.totalAssets,
		totalLiabilities: n.totalLiabilities,
		ventureConfirmedAt: n.ventureConfirmedAt ?? ""
	}, i = $f(e).map((e) => `${e.key}:${e.validUntil ?? ""}`).sort(), a = Ei(e).sort((e, t) => e[0].localeCompare(t[0]));
	return kC(AC({
		facts: r,
		certs: i,
		settle: lf(e),
		custom: a
	}));
}
var MC = 60;
function NC(e, t) {
	let n = WS(t, 60);
	return e.deadline && e.deadline >= t && e.deadline < n ? e.deadline : n;
}
function PC(e, t, n) {
	let r = OC(e), i = jC(r, n), a = (r.updatedAt || "").slice(0, 10) || n;
	if (r.archivedAt) return {
		clientId: r.id,
		rows: [],
		asks: [],
		profileHash: i,
		basisDate: a
	};
	let { notices: o, centralIdOf: s } = uC(t, `${n}T00:00:00.000Z`), c = [];
	try {
		c = zS(r, n, o);
	} catch {
		c = [];
	}
	let { candidates: l, asks: u } = sC(r, {
		today: n,
		notices: o,
		centralIdOf: s,
		insights: c
	}), d = l.slice(0, MC).map((t) => {
		let o = TC(t.serviceId)?.version ?? "0.1.0";
		return {
			...cC(t, r.workspaceId ?? e.workspace_id, r.id, o),
			eligibility_rule_version: o,
			eligibility_basis_date: a > n ? n : a,
			eligibility_valid_until: NC(t, n),
			eligibility_evidence: {
				kind: t.kind,
				needs: t.needs.slice(0, 5).map((e) => e.slice(0, 80)),
				hard: t.hard
			},
			profile_hash: i
		};
	});
	return {
		clientId: r.id,
		rows: d,
		asks: u.slice(0, 20).map((e) => ({
			serviceId: e.serviceId,
			ask: e.ask.slice(0, 120)
		})),
		profileHash: i,
		basisDate: a
	};
}
//#endregion
export { DC as ELIGIBILITY_TTL_DAYS, EC as ENGINE_VERSION, PC as evaluateClient, jC as profileHash, OC as recordFromRow, kC as shortHash };
