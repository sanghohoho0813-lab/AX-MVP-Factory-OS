import { CalendarClock, FileText, Lightbulb, ListChecks, Phone, Wallet } from 'lucide-react'
import type { SuggestIcon } from '../../services/homeAsk/homeAsk'

/** 오늘 대화창 질문 앞 그림 */
export const SUGGEST_ICON: Record<SuggestIcon, typeof CalendarClock> = { meeting: CalendarClock, docs: FileText, reco: Lightbulb, today: ListChecks, money: Wallet, call: Phone }
