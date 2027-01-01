/**
 * 공유 라우트 정의 — local·supabase 두 라우터가 재사용한다.
 * (App.tsx 에서 추출; 도메인 페이지는 route-level lazy loading 유지)
 */
import { RouteErrorScreen } from '../components/layout/RouteErrorScreen'
import { Suspense, lazy, type ReactElement } from 'react'
import { Navigate } from 'react-router-dom'
import { soonPage } from './soonPage'
import { MODULE_PAGES } from '../data/modules'

/*
 * D-590 화면 목록은 가볍게 — 로그인 화면(supabase 모드)도 이 파일을 받는다(주소 표가 라우터에 들어가야 해서).
 * 그래서 화면을 감싸는 틀(업체로 열기 · 모듈 목차 · 대화창 먼저)과 작은 화면들도 화면들처럼 필요할 때 받는다.
 * 이 틀들은 앱 뼈대와 함께 미리 받아 둔다(app/shellChunks) — 화면을 열 때 한 번 더 기다리지 않게.
 */
const ChatFirst = lazy(() => import('../components/chat/ChatFirst').then((m) => ({ default: m.ChatFirst })))
// D-628 특허 · 벤처 다른 화면에서 오른쪽 대화창 이어 보이기 — 이것도 필요할 때 받는다(로그인 화면이 받지 않게)
const PvChatGate = lazy(() => import('../pages/patent/PvChatGate').then((m) => ({ default: m.PvChatGate })))
const AxOpenPage = lazy(() => import('../pages/AxOpenPage').then((m) => ({ default: m.AxOpenPage })))
const ToolClientFrame = lazy(() => import('../tools/shared/toolClientContext').then((m) => ({ default: m.ToolClientFrame })))
const ModuleRoute = lazy(() => import('../tools/shared/ModuleRoute').then((m) => ({ default: m.ModuleRoute })))
const EmptyModulePage = lazy(() => import('../pages/EmptyModulePage').then((m) => ({ default: m.EmptyModulePage })))
const ReportsRedirectPage = lazy(() => import('../pages/ReportsRedirectPage').then((m) => ({ default: m.ReportsRedirectPage })))

// D-188: 개발자에게 피드백(팀장) · 받은 피드백함(대표)
const FeedbackPage = lazy(() => import('../pages/FeedbackPage').then((m) => ({ default: m.FeedbackPage })))
const FeedbackInboxPage = lazy(() => import('../pages/FeedbackInboxPage').then((m) => ({ default: m.FeedbackInboxPage })))
const SupportPage = lazy(() => import('../pages/SupportPage').then((m) => ({ default: m.SupportPage })))
// D-754 내 정보(왼쪽 아래 이름 → 나 · 내 회사 · AI 에게 바라는 것 · AI 가 기억할 것)
const MePage = lazy(() => import('../pages/MePage').then((m) => ({ default: m.MePage })))
const BillingReturnPage = lazy(() => import('../pages/BillingReturnPage').then((m) => ({ default: m.BillingReturnPage })))
const TrialSurveyPage = lazy(() => import('../pages/billing/TrialSurveyPage').then((m) => ({ default: m.TrialSurveyPage })))
const ClientsListPage = lazy(() =>
  import('../pages/ClientsListPage').then((m) => ({ default: m.ClientsListPage })),
)
const OrganizationDetailPage = lazy(() =>
  import('../pages/OrganizationDetailPage').then((m) => ({ default: m.OrganizationDetailPage })),
)
const OrganizationFormPage = lazy(() =>
  import('../pages/OrganizationFormPage').then((m) => ({ default: m.OrganizationFormPage })),
)
const ProjectDetailPage = lazy(() =>
  import('../pages/ProjectDetailPage').then((m) => ({ default: m.ProjectDetailPage })),
)
const ProjectFormPage = lazy(() =>
  import('../pages/ProjectFormPage').then((m) => ({ default: m.ProjectFormPage })),
)
const SettingsPage = lazy(() =>
  import('../pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
)
const TodayOpsPage = lazy(() =>
  import('../pages/TodayOpsPage').then((m) => ({ default: m.TodayOpsPage })),
)
const OperationsHubPage = soonPage('hub', () => import('../pages/OperationsHubPage').then((m) => ({ default: m.OperationsHubPage })))
const OperationsClientDetailPage = soonPage('client', () => import('../pages/OperationsClientDetailPage').then((m) => ({ default: m.OperationsClientDetailPage })))
// D-683 고객 화면 보기(대표만 — 화면 안에서 막는다)
const CustomerViewPage = lazy(() => import('../pages/CustomerViewPage').then((m) => ({ default: m.CustomerViewPage })))
// 중앙 성장관리 센터(G6-6) — 대표만(화면 · 서버 둘 다 막음)
const GrowthCenterPage = lazy(() => import('../pages/GrowthCenterPage').then((m) => ({ default: m.GrowthCenterPage })))
const OpsCalendarPage = soonPage('calendar', () => import('../pages/OpsCalendarPage').then((m) => ({ default: m.OpsCalendarPage })))
const OpsDecidePage = lazy(() => import('../pages/OpsDecidePage').then((m) => ({ default: m.OpsDecidePage })))
// D-711 AI 비서 — Claude 처럼 대화 · 모든 대화가 같이 쓰는 기억 · 업체 자료를 보고 답(구독 고객에게는 닫힘)
const AssistantPage = lazy(() => import('../pages/AssistantPage').then((m) => ({ default: m.AssistantPage })))
const AgentSettlementPage = lazy(() => import('../pages/AgentSettlementPage').then((m) => ({ default: m.AgentSettlementPage })))
// D-141: 지원사업 알림(내부) · 지원사업 찾기(가망고객 공개 화면, 로그인 없음)
const GrantsPage = lazy(() => import('../pages/GrantsPage'))
const GrantFinderPage = lazy(() => import('../pages/public/GrantFinderPage'))
// D-142: 매출 · 비용
const MoneyPage = lazy(() => import('../pages/MoneyPage'))
const UpcomingPage = lazy(() => import('../pages/UpcomingPage'))
const MarketingSoonPage = lazy(() => import('../pages/MarketingSoonPage'))
const YoutubeBenchPage = lazy(() => import('../pages/marketing/YoutubeBenchPage'))
const ThreadsPage = lazy(() => import('../pages/marketing/ThreadsPage'))
const ShortsPage = lazy(() => import('../pages/marketing/ShortsPage'))
const MarketingBasicsPage = lazy(() => import('../pages/marketing/MarketingBasicsPage').then((m) => ({ default: m.MarketingBasicsPage })))
// 대표 AI 전략실(Company Case Intelligence · V1) — 대표 전용(기능 권한 can_use_owner_ai_workspace)
const OwnerAiHomePage = lazy(() => import('../pages/ownerAi/OwnerAiHomePage'))
const OwnerAiCasePage = lazy(() => import('../pages/ownerAi/OwnerAiCasePage'))
const OwnerAiUsagePage = lazy(() => import('../pages/ownerAi/OwnerAiUsagePage'))
const ProposalStudioPage = lazy(() => import('../pages/ownerAi/ProposalStudioPage'))
const FrontStudioPage = lazy(() => import('../pages/ownerAi/FrontStudioPage'))
const OwnerAiTalkPage = lazy(() => import('../pages/ownerAi/TalkPage')) // D-626 기획 대화
// D-103: 영업자용 1차 미팅 체크리스트가 들어올 자리
const SalesIntakePage = lazy(() => import('../pages/sales/SalesIntakePage').then((m) => ({ default: m.SalesIntakePage })))
const StrategyLibraryPage = lazy(() => import('../pages/sales/StrategyLibraryPage').then((m) => ({ default: m.StrategyLibraryPage })))
const ProposalPage = lazy(() => import('../pages/sales/ProposalPage').then((m) => ({ default: m.ProposalPage })))
const MeetingPrepPage = lazy(() => import('../pages/sales/MeetingPrepPage').then((m) => ({ default: m.MeetingPrepPage })))
const SalesBoardPage = lazy(() => import('../pages/sales/SalesBoardPage').then((m) => ({ default: m.SalesBoardPage })))
const FirstMeetingChecklistPage = lazy(() => import('../pages/sales/FirstMeetingChecklistPage').then((m) => ({ default: m.FirstMeetingChecklistPage })))
const TaxCalculatorsPage = lazy(() => import('../pages/TaxCalculatorsPage').then((m) => ({ default: m.TaxCalculatorsPage })))
const ToolsHubPage = lazy(() => import('../pages/ToolsHubPage').then((m) => ({ default: m.ToolsHubPage })))
const ModuleOverviewPage = lazy(() => import('../pages/ModuleOverviewPage').then((m) => ({ default: m.ModuleOverviewPage })))
const ToolsReviewPage = lazy(() => import('../pages/ToolsReviewPage').then((m) => ({ default: m.ToolsReviewPage })))
// 도구함 — 대표가 따로 만들어 둔 OS 들에서 핵심만 옮긴 것 (D-88). 규칙은 원본 그대로, 화면만 이 OS 것.
const StartupTaxPage = lazy(() => import('../tools/startupTax/StartupTaxPage').then((m) => ({ default: m.StartupTaxPage })))
const CretopPage = lazy(() => import('../tools/cretop/CretopPage').then((m) => ({ default: m.CretopPage })))
const EmploymentPage = lazy(() => import('../tools/employment/EmploymentPage').then((m) => ({ default: m.EmploymentPage })))
const LabcarePage = lazy(() => import('../tools/labcare/LabcarePage').then((m) => ({ default: m.LabcarePage })))
const CertPage = lazy(() => import('../certification/ui/CertPage'))
const PolicyFundingPage = lazy(() => import('../tools/policyFunding/PolicyFundingPage').then((m) => ({ default: m.PolicyFundingPage })))
const HomepagePage = lazy(() => import('../tools/homepage/HomepagePage').then((m) => ({ default: m.HomepagePage })))
const ContentPage = lazy(() => import('../tools/content/ContentPage').then((m) => ({ default: m.ContentPage })))
const SalesKitPage = lazy(() => import('../tools/salesKit/SalesKitPage').then((m) => ({ default: m.SalesKitPage })))
const TodayCommandCenterPage = soonPage('today', () => import('../pages/TodayCommandCenterPage').then((m) => ({ default: m.TodayCommandCenterPage })))
const WhyAxPage = lazy(() => import('../pages/WhyAxPage').then((m) => ({ default: m.WhyAxPage })))
const KpiPage = lazy(() => import('../pages/KpiPage').then((m) => ({ default: m.KpiPage })))
const RoadmapPage = lazy(() => import('../pages/RoadmapPage').then((m) => ({ default: m.RoadmapPage })))
const GuidePage = lazy(() => import('../pages/GuidePage').then((m) => ({ default: m.GuidePage })))
const JournalPage = lazy(() => import('../pages/JournalPage').then((m) => ({ default: m.JournalPage })))
const CustomerInboxPage = lazy(() => import('../pages/CustomerInboxPage').then((m) => ({ default: m.CustomerInboxPage })))
const PatentSpecCheckPage = lazy(() => import('../pages/PatentSpecCheckPage').then((m) => ({ default: m.PatentSpecCheckPage })))
const PatentVentureHomePage = lazy(() => import('../pages/PatentVenturePage').then((m) => ({ default: m.PatentVentureHomePage })))
const PatentVentureChatPage = lazy(() => import('../pages/patent/PatentVentureChat').then((m) => ({ default: m.PatentVentureChatPage })))
const VenturePlanPage = lazy(() => import('../pages/PatentVenturePage').then((m) => ({ default: m.VenturePlanPage })))
const SpecWritePage = lazy(() => import('../pages/patent/SpecWritePage').then((m) => ({ default: m.SpecWritePage })))
const ConsultingStudioPage = lazy(() => import('../pages/ConsultingStudioPage').then((m) => ({ default: m.ConsultingStudioPage })))
const ConsultingProjectPage = lazy(() => import('../pages/ConsultingProjectPage').then((m) => ({ default: m.ConsultingProjectPage })))

// 진단 관리·공개 설문은 route-level lazy loading으로 초기 번들을 줄인다
const DiagnosisStudioPage = lazy(() =>
  import('../pages/diagnosis/DiagnosisStudioPage').then((m) => ({ default: m.DiagnosisStudioPage })),
)
const QuestionBankPage = lazy(() =>
  import('../pages/diagnosis/QuestionBankPage').then((m) => ({ default: m.QuestionBankPage })),
)
const QuestionFormPage = lazy(() =>
  import('../pages/diagnosis/QuestionFormPage').then((m) => ({ default: m.QuestionFormPage })),
)
const ModulesPage = lazy(() =>
  import('../pages/diagnosis/ModulesPage').then((m) => ({ default: m.ModulesPage })),
)
const ModuleFormPage = lazy(() =>
  import('../pages/diagnosis/ModuleFormPage').then((m) => ({ default: m.ModuleFormPage })),
)
const TemplatesPage = lazy(() =>
  import('../pages/diagnosis/TemplatesPage').then((m) => ({ default: m.TemplatesPage })),
)
const TemplateBuilderPage = lazy(() =>
  import('../pages/diagnosis/TemplateBuilderPage').then((m) => ({ default: m.TemplateBuilderPage })),
)
const TemplatePreviewPage = lazy(() =>
  import('../pages/diagnosis/TemplatePreviewPage').then((m) => ({ default: m.TemplatePreviewPage })),
)
const ProjectSurveySetupPage = lazy(() =>
  import('../pages/diagnosis/ProjectSurveySetupPage').then((m) => ({ default: m.ProjectSurveySetupPage })),
)
const SurveysMainPage = lazy(() =>
  import('../pages/diagnosis/SurveysMainPage').then((m) => ({ default: m.SurveysMainPage })),
)
const ProjectSurveysPage = lazy(() =>
  import('../pages/diagnosis/ProjectSurveysPage').then((m) => ({ default: m.ProjectSurveysPage })),
)
const DistributionDetailPage = lazy(() =>
  import('../pages/diagnosis/DistributionDetailPage').then((m) => ({ default: m.DistributionDetailPage })),
)
const ResponseDetailPage = lazy(() =>
  import('../pages/diagnosis/ResponseDetailPage').then((m) => ({ default: m.ResponseDetailPage })),
)
const PublicSurveyPage = lazy(() =>
  import('../pages/public/PublicSurveyPage').then((m) => ({ default: m.PublicSurveyPage })),
)
const AssessmentsListPage = lazy(() =>
  import('../pages/diagnosis/AssessmentsListPage').then((m) => ({ default: m.AssessmentsListPage })),
)
const AnalysisMainPage = lazy(() =>
  import('../pages/diagnosis/analysis/AnalysisMainPage').then((m) => ({ default: m.AnalysisMainPage })),
)
const ResponseComparePage = lazy(() =>
  import('../pages/diagnosis/analysis/ResponseComparePage').then((m) => ({ default: m.ResponseComparePage })),
)
const AnalysisIssuesPage = lazy(() =>
  import('../pages/diagnosis/analysis/AnalysisIssuesPage').then((m) => ({ default: m.AnalysisIssuesPage })),
)
const InterviewQuestionsPage = lazy(() =>
  import('../pages/diagnosis/analysis/InterviewQuestionsPage').then((m) => ({ default: m.InterviewQuestionsPage })),
)
const ScoreDetailPage = lazy(() =>
  import('../pages/diagnosis/analysis/ScoreDetailPage').then((m) => ({ default: m.ScoreDetailPage })),
)
const AssessmentResultPage = lazy(() =>
  import('../pages/diagnosis/analysis/AssessmentResultPage').then((m) => ({ default: m.AssessmentResultPage })),
)
const SelectionMainPage = lazy(() =>
  import('../pages/selection/SelectionMainPage').then((m) => ({ default: m.SelectionMainPage })),
)
const SelectionProjectPage = lazy(() =>
  import('../pages/selection/SelectionProjectPage').then((m) => ({ default: m.SelectionProjectPage })),
)
const CandidateBoardPage = lazy(() =>
  import('../pages/selection/CandidateBoardPage').then((m) => ({ default: m.CandidateBoardPage })),
)
const CandidateDetailPage = lazy(() =>
  import('../pages/selection/CandidateDetailPage').then((m) => ({ default: m.CandidateDetailPage })),
)
const PriorityMatrixPage = lazy(() =>
  import('../pages/selection/PriorityMatrixPage').then((m) => ({ default: m.PriorityMatrixPage })),
)
const SelectionDecisionPage = lazy(() =>
  import('../pages/selection/SelectionDecisionPage').then((m) => ({ default: m.SelectionDecisionPage })),
)
const SelectionResultsPage = lazy(() =>
  import('../pages/selection/SelectionResultsPage').then((m) => ({ default: m.SelectionResultsPage })),
)
const MvpDesignMainPage = lazy(() =>
  import('../pages/mvpDesign/MvpDesignMainPage').then((m) => ({ default: m.MvpDesignMainPage })),
)
const MvpDesignResultsPage = lazy(() =>
  import('../pages/mvpDesign/MvpDesignResultsPage').then((m) => ({ default: m.MvpDesignResultsPage })),
)
const DesignProjectPage = lazy(() =>
  import('../pages/mvpDesign/DesignProjectPage').then((m) => ({ default: m.DesignProjectPage })),
)
const DesignWorkflowPage = lazy(() =>
  import('../pages/mvpDesign/DesignWorkflowPage').then((m) => ({ default: m.DesignWorkflowPage })),
)
const DesignFeaturesPage = lazy(() =>
  import('../pages/mvpDesign/DesignFeaturesPage').then((m) => ({ default: m.DesignFeaturesPage })),
)
const DesignScreensPage = lazy(() =>
  import('../pages/mvpDesign/DesignScreensPage').then((m) => ({ default: m.DesignScreensPage })),
)
const DesignDataPage = lazy(() =>
  import('../pages/mvpDesign/DesignDataPage').then((m) => ({ default: m.DesignDataPage })),
)
const DesignPermissionsPage = lazy(() =>
  import('../pages/mvpDesign/DesignPermissionsPage').then((m) => ({ default: m.DesignPermissionsPage })),
)
const DesignRulesPage = lazy(() =>
  import('../pages/mvpDesign/DesignRulesPage').then((m) => ({ default: m.DesignRulesPage })),
)
const DesignValidationPage = lazy(() =>
  import('../pages/mvpDesign/DesignValidationPage').then((m) => ({ default: m.DesignValidationPage })),
)
const DesignReviewPage = lazy(() =>
  import('../pages/mvpDesign/DesignReviewPage').then((m) => ({ default: m.DesignReviewPage })),
)
const WebsiteStudioMainPage = lazy(() =>
  import('../pages/websiteStudio/WebsiteStudioMainPage').then((m) => ({ default: m.WebsiteStudioMainPage })),
)
const WebsiteResultsPage = lazy(() =>
  import('../pages/websiteStudio/WebsiteResultsPage').then((m) => ({ default: m.WebsiteResultsPage })),
)
const WebsiteProjectPage = lazy(() =>
  import('../pages/websiteStudio/WebsiteProjectPage').then((m) => ({ default: m.WebsiteProjectPage })),
)
const WebsiteStrategyPage = lazy(() =>
  import('../pages/websiteStudio/WebsiteStrategyPage').then((m) => ({ default: m.WebsiteStrategyPage })),
)
const WebsiteSitemapPage = lazy(() =>
  import('../pages/websiteStudio/WebsiteSitemapPage').then((m) => ({ default: m.WebsiteSitemapPage })),
)
const WebsitePagesPage = lazy(() =>
  import('../pages/websiteStudio/WebsitePagesPage').then((m) => ({ default: m.WebsitePagesPage })),
)
const WebsiteContentPage = lazy(() =>
  import('../pages/websiteStudio/WebsiteContentPage').then((m) => ({ default: m.WebsiteContentPage })),
)
const WebsiteDesignDirectionPage = lazy(() =>
  import('../pages/websiteStudio/WebsiteDesignDirectionPage').then((m) => ({ default: m.WebsiteDesignDirectionPage })),
)
const WebsitePromptPage = lazy(() =>
  import('../pages/websiteStudio/WebsitePromptPage').then((m) => ({ default: m.WebsitePromptPage })),
)
const WebsiteReviewPage = lazy(() =>
  import('../pages/websiteStudio/WebsiteReviewPage').then((m) => ({ default: m.WebsiteReviewPage })),
)
const ValidationMainPage = lazy(() =>
  import('../pages/validation/ValidationMainPage').then((m) => ({ default: m.ValidationMainPage })),
)
const ValidationResultsPage = lazy(() =>
  import('../pages/validation/ValidationResultsPage').then((m) => ({ default: m.ValidationResultsPage })),
)
const ValidationProjectPage = lazy(() =>
  import('../pages/validation/ValidationProjectPage').then((m) => ({ default: m.ValidationProjectPage })),
)
const TrackOverviewPage = lazy(() =>
  import('../pages/validation/TrackOverviewPage').then((m) => ({ default: m.TrackOverviewPage })),
)
const TrackPlanPage = lazy(() =>
  import('../pages/validation/TrackPlanPage').then((m) => ({ default: m.TrackPlanPage })),
)
const TrackBuildPage = lazy(() =>
  import('../pages/validation/TrackBuildPage').then((m) => ({ default: m.TrackBuildPage })),
)
const TrackScenariosPage = lazy(() =>
  import('../pages/validation/TrackScenariosPage').then((m) => ({ default: m.TrackScenariosPage })),
)
const TrackRoundsPage = lazy(() =>
  import('../pages/validation/TrackRoundsPage').then((m) => ({ default: m.TrackRoundsPage })),
)
const RoundDetailPage = lazy(() =>
  import('../pages/validation/RoundDetailPage').then((m) => ({ default: m.RoundDetailPage })),
)
const TrackFeedbackPage = lazy(() =>
  import('../pages/validation/TrackFeedbackPage').then((m) => ({ default: m.TrackFeedbackPage })),
)
const TrackMetricsPage = lazy(() =>
  import('../pages/validation/TrackMetricsPage').then((m) => ({ default: m.TrackMetricsPage })),
)
const TrackGatesPage = lazy(() =>
  import('../pages/validation/TrackGatesPage').then((m) => ({ default: m.TrackGatesPage })),
)
const TrackDecisionPage = lazy(() =>
  import('../pages/validation/TrackDecisionPage').then((m) => ({ default: m.TrackDecisionPage })),
)
const LocalTestPage = lazy(() =>
  import('../pages/validation/LocalTestPage').then((m) => ({ default: m.LocalTestPage })),
)
const DeliverablesMainPage = lazy(() =>
  import('../pages/deliverables/DeliverablesMainPage').then((m) => ({ default: m.DeliverablesMainPage })),
)
const DeliverableResultsPage = lazy(() =>
  import('../pages/deliverables/DeliverableResultsPage').then((m) => ({ default: m.DeliverableResultsPage })),
)
const ProjectDeliverablesPage = lazy(() =>
  import('../pages/deliverables/ProjectDeliverablesPage').then((m) => ({ default: m.ProjectDeliverablesPage })),
)
const CreatePackagePage = lazy(() =>
  import('../pages/deliverables/CreatePackagePage').then((m) => ({ default: m.CreatePackagePage })),
)
const PackageDetailPage = lazy(() =>
  import('../pages/deliverables/PackageDetailPage').then((m) => ({ default: m.PackageDetailPage })),
)
const PackageContentsPage = lazy(() =>
  import('../pages/deliverables/PackageContentsPage').then((m) => ({ default: m.PackageContentsPage })),
)
const PackageReportsPage = lazy(() =>
  import('../pages/deliverables/PackageReportsPage').then((m) => ({ default: m.PackageReportsPage })),
)
const PackageSpecificationPage = lazy(() =>
  import('../pages/deliverables/PackageSpecificationPage').then((m) => ({ default: m.PackageSpecificationPage })),
)
const PackageRoadmapPage = lazy(() =>
  import('../pages/deliverables/PackageRoadmapPage').then((m) => ({ default: m.PackageRoadmapPage })),
)
const PackagePromptsPage = lazy(() =>
  import('../pages/deliverables/PackagePromptsPage').then((m) => ({ default: m.PackagePromptsPage })),
)
const PackageEvidencePage = lazy(() =>
  import('../pages/deliverables/PackageEvidencePage').then((m) => ({ default: m.PackageEvidencePage })),
)
const PackagePreviewPage = lazy(() =>
  import('../pages/deliverables/PackagePreviewPage').then((m) => ({ default: m.PackagePreviewPage })),
)
const PackageReviewPage = lazy(() =>
  import('../pages/deliverables/PackageReviewPage').then((m) => ({ default: m.PackageReviewPage })),
)
const FundingMainPage = lazy(() =>
  import('../pages/funding/FundingMainPage').then((m) => ({ default: m.FundingMainPage })),
)
const FundingCatalogPage = lazy(() =>
  import('../pages/funding/FundingCatalogPage').then((m) => ({ default: m.FundingCatalogPage })),
)
const InstitutionDetailPage = lazy(() =>
  import('../pages/funding/InstitutionDetailPage').then((m) => ({ default: m.InstitutionDetailPage })),
)
const ProgramDetailPage = lazy(() =>
  import('../pages/funding/ProgramDetailPage').then((m) => ({ default: m.ProgramDetailPage })),
)
const FundingResultsPage = lazy(() =>
  import('../pages/funding/FundingResultsPage').then((m) => ({ default: m.FundingResultsPage })),
)
const ProjectFundingPage = lazy(() =>
  import('../pages/funding/ProjectFundingPage').then((m) => ({ default: m.ProjectFundingPage })),
)
const FundingMatchesPage = lazy(() =>
  import('../pages/funding/FundingMatchesPage').then((m) => ({ default: m.FundingMatchesPage })),
)
const FundingGapsPage = lazy(() =>
  import('../pages/funding/FundingGapsPage').then((m) => ({ default: m.FundingGapsPage })),
)
const FundingOutreachPage = lazy(() =>
  import('../pages/funding/FundingOutreachPage').then((m) => ({ default: m.FundingOutreachPage })),
)
const FundingChecklistPage = lazy(() =>
  import('../pages/funding/FundingChecklistPage').then((m) => ({ default: m.FundingChecklistPage })),
)
const FundingPipelinePage = lazy(() =>
  import('../pages/funding/FundingPipelinePage').then((m) => ({ default: m.FundingPipelinePage })),
)
const FundingOutcomePage = lazy(() =>
  import('../pages/funding/FundingOutcomePage').then((m) => ({ default: m.FundingOutcomePage })),
)
const FundingCasePage = lazy(() =>
  import('../pages/funding/FundingCasePage').then((m) => ({ default: m.FundingCasePage })),
)
const FundingReviewPage = lazy(() =>
  import('../pages/funding/FundingReviewPage').then((m) => ({ default: m.FundingReviewPage })),
)
const CasesLibraryPage = lazy(() =>
  import('../pages/funding/CasesLibraryPage').then((m) => ({ default: m.CasesLibraryPage })),
)
const CaseDetailPage = lazy(() =>
  import('../pages/funding/CaseDetailPage').then((m) => ({ default: m.CaseDetailPage })),
)

/** 진단 스튜디오는 실제 기능으로 대체되므로 빈 상태 페이지에서 제외 */
const EMPTY_MODULE_KEYS = new Set(['clients', 'diagnosis', 'selection', 'mvp-design', 'website-studio', 'validation', 'deliverables', 'settings'])

export function RouteFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <span className="text-sm text-slate-400">불러오는 중…</span>
    </div>
  )
}

/**
 * 도구 화면 한 벌을 같은 틀로 감싼다 (D-89).
 * 새 도구를 더할 때도 이 함수로 감싸면 '업체에서 열기' 가 그냥 따라온다.
 */
function toolRoute(element: ReactElement): ReactElement {
  return <ToolClientFrame>{element}</ToolClientFrame>
}

/**
 * D-628 특허 · 벤처의 다른 화면 — 화면 + (열어 둔 대화창이 있으면) 같은 대화창.
 * D-636 대화창 조각을 따로 Suspense 로 감싸지 않는다 — 새 경계는 조각을 받는 동안 빈칸(null)을 먼저 그려 앞 화면의 대화창이 빠지고
 *   오른쪽 판이 잠깐 사라졌다. 감싸지 않으면 화면 이동(전환)이 앞 화면을 띄운 채 화면 + 대화창이 다 준비될 때까지 기다렸다가 한 번에 바꾼다.
 *   (대화창 조각은 첫 화면에서 이미 받아 둔 것이라 거의 기다리지 않는다 · 열어 두지 않았으면 아무것도 받지 않는다)
 */
function pvRoute(element: ReactElement): ReactElement {
  return toolRoute(
    <>
      {element}
      <PvChatGate />
    </>,
  )
}

/**
 * 모듈 한 벌 = 주소 두 줄 (D-91).
 * `/tools/<key>` 는 그 모듈의 첫 화면, `/tools/<key>/<화면>` 은 목차에서 고른 화면이다.
 * 2단 목차는 여기서 한 번만 붙는다 — 모듈 화면마다 다시 짜지 않는다.
 */
/** D-552 첫 주소가 대화창인 모듈(메뉴로 들어오면 대화창 · 목차 화면 · 업체 주소는 예전 화면) */
const CHAT_FIRST_TOOLS = new Set(['policy-funding', 'employment', 'labcare', 'startup-tax', 'cretop', 'content', 'homepage'])

function moduleRoutes(toolKey: string, element: ReactElement): { path: string; element: ReactElement }[] {
  const inner = <ModuleRoute toolKey={toolKey}>{element}</ModuleRoute>
  const wrapped = toolRoute(CHAT_FIRST_TOOLS.has(toolKey) ? <ChatFirst k={toolKey as 'policy-funding'}>{inner}</ChatFirst> : inner)
  return [
    { path: `tools/${toolKey}`, element: wrapped },
    { path: `tools/${toolKey}/:section`, element: wrapped },
  ]
}

export const appRouteChildren = [
      // 홈 = 오늘의 Command Center. 예전 /today 는 홈으로 안내한다(주소 호환).
      { index: true, element: <TodayCommandCenterPage /> },
      { path: 'clients', element: <ClientsListPage /> },
      { path: 'clients/new', element: <OrganizationFormPage /> },
      // D-135: 업체에서 AX 스튜디오 열기 — 그 업체의 AX 고객사로(없으면 업체 정보로 만든다)
      { path: 'ax/open', element: toolRoute(<AxOpenPage />) },
      { path: 'clients/:organizationId', element: <OrganizationDetailPage /> },
      { path: 'clients/:organizationId/edit', element: <OrganizationFormPage /> },
      { path: 'projects/new', element: <ProjectFormPage /> },
      { path: 'projects/:projectId', element: <ProjectDetailPage /> },
      { path: 'projects/:projectId/edit', element: <ProjectFormPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'feedback', element: <FeedbackPage /> },
      { path: 'feedback/inbox', element: <FeedbackInboxPage /> },
      { path: 'support', element: <SupportPage /> }, // D-568 문의하기(팀장 · 구독 고객 → 운영자)
      { path: 'me', element: <MePage /> }, // D-754 내 정보(모든 계정 — AI 가 기억하고 씀)
      // D-749 토스 카드 등록 창에서 돌아오는 화면(성공 · 그만둠)
      { path: 'billing/done', element: <BillingReturnPage /> },
      { path: 'billing/fail', element: <BillingReturnPage /> },
      { path: 'billing/survey', element: <TrialSurveyPage /> },
      // D-185: 처음 사용 가이드는 없앴다(대표 지시) — 예전 주소는 오늘로
      { path: 'getting-started', element: <Navigate to="/" replace /> },
      { path: 'today', element: <Navigate to="/" replace /> },
      { path: 'today/legacy', element: <TodayOpsPage /> },
      { path: 'journal', element: <JournalPage /> },
      { path: 'journal/:range', element: <JournalPage /> },
      { path: 'ops/inbox', element: <CustomerInboxPage /> },
      { path: 'ops/clients', element: <OperationsHubPage /> },
      { path: 'ops/calendar', element: <OpsCalendarPage /> },
      { path: 'ops/decide', element: <OpsDecidePage /> },
      { path: 'assistant', element: <AssistantPage /> },
      // 영업자 정산 — 누구한테 지금 얼마를 줘야 하는가 (D-78)
      { path: 'ops/agents', element: <AgentSettlementPage /> },
      // D-552 메뉴로 들어오면 대화창 · 뒤에 무엇이 붙은 주소(?view= · ?client=)는 예전 화면 그대로
      { path: 'grants', element: <ChatFirst k="grants"><GrantsPage /></ChatFirst> },
      { path: 'money', element: <MoneyPage /> },
      { path: 'upcoming', element: <UpcomingPage /> },
      { path: 'upcoming/:key', element: <UpcomingPage /> },
      // D-231 대표 "마케팅 · 브랜딩을 누르면 바로 콘텐츠 레이더" — 예전 안내(바로 쓰기 · 도입 예정) 화면은 /marketing/more
      { path: 'marketing', element: <YoutubeBenchPage /> },
      { path: 'marketing/more', element: <MarketingSoonPage /> },
      // D-273 스레드 — 마케팅 · 브랜딩 목차 안(주소가 /marketing 아래라 권한 · 대표 전용은 마케팅 모듈 그대로)
      { path: 'marketing/threads', element: <ThreadsPage /> },
      { path: 'marketing/shorts', element: <ShortsPage /> },
      { path: 'marketing/basics', element: <MarketingBasicsPage /> }, // D-571 고객 모으기 기초 7가지
      // D-193: 유튜브 벤치마킹(대표가 예전에 만든 대시보드 — AI 대본만 빼고)
      { path: 'marketing/youtube', element: <YoutubeBenchPage /> },
      { path: 'ai', element: <OwnerAiHomePage /> },
      { path: 'ai/new', element: <OwnerAiHomePage /> },
      { path: 'ai/usage', element: <OwnerAiUsagePage /> },
      { path: 'ai/cases/:caseId', element: <OwnerAiCasePage /> },
      { path: 'ai/cases/:caseId/proposal/:runId', element: <ProposalStudioPage /> },
      { path: 'ai/cases/:caseId/front/:runId', element: <FrontStudioPage /> },
      { path: 'ai/cases/:caseId/talk', element: <OwnerAiTalkPage /> },
      { path: 'sales/first-meeting', element: <FirstMeetingChecklistPage /> },
      // 영업 관리 (D-114) — 기업컨설팅 OS 를 고객 관리 한 장부 위로. 사이드바 한 줄, 안에서는 탭
      { path: 'sales', element: <Navigate to="/sales/board" replace /> },
      { path: 'sales/board', element: <SalesBoardPage /> },
      { path: 'sales/meeting', element: <MeetingPrepPage /> },
      { path: 'sales/proposal', element: <ProposalPage /> },
      { path: 'sales/strategy', element: <StrategyLibraryPage /> },
      { path: 'sales/new', element: <SalesIntakePage /> },
      { path: 'ops/clients/:clientId', element: <OperationsClientDetailPage /> },
      { path: 'customer-view', element: <CustomerViewPage /> },
      { path: 'growth-center', element: <GrowthCenterPage /> },
      // 컨설팅 작업실 — 특허 × 벤처 × MVP 단계 엔진
      { path: 'studio', element: <ConsultingStudioPage /> },
      // D-245: 명세서 점검(규칙 · AI 없음) — /studio 밑이라 팀장 화면에는 없다
      { path: 'studio/spec-check', element: <PatentSpecCheckPage /> },
      // D-247 대표 "기업인증 밖으로" — 특허 · 벤처 한 곳(대표만: 메뉴 표 ownerOnly 가 팀장 주소도 막는다). 기업인증 › 벤처 안 입구도 그대로
      // D-250 첫 화면은 대화창 — 예전 진행판 · 도구 카드는 /more([자세히])
      { path: 'patent-venture', element: toolRoute(<PatentVentureChatPage />) },
      // D-628 PvChatGate — 첫 화면에서 오른쪽 대화창을 연 채 답 단추로 넘어왔으면 같은 대화창이 따라온다(안 열려 있으면 아무것도 안 그림)
      { path: 'patent-venture/more', element: pvRoute(<PatentVentureHomePage />) },
      { path: 'patent-venture/plan', element: pvRoute(<VenturePlanPage />) },
      // D-248 특허 명세서 쓰기(?draft= · ?client=) — 아이디어 → 구성요소 → 도면 → 청구항 → 본문 → 점검 · MD · 벤처 재료로
      { path: 'patent-venture/write', element: pvRoute(<SpecWritePage />) },
      { path: 'patent-venture/spec-check', element: <PatentSpecCheckPage back={{ to: '/patent-venture', label: '특허 · 벤처' }} /> },
      { path: 'studio/:projectId', element: <ConsultingProjectPage /> },
      { path: 'tools', element: <ToolsHubPage /> },
      // D-127: 모듈 살펴보기 — 잠겨 있어도 늘 열린다. 업체에서 왔으면(?client=) 그 업체 띠가 뜬다
      { path: 'modules', element: <Navigate to="/tools" replace /> },
      { path: 'modules/:moduleKey', element: toolRoute(<ModuleOverviewPage />) },
      // 세금 계산기 9종 — 배포본 HTML 의 계산식을 그대로 옮긴 것 (D-85)
      // 도구 화면은 모두 같은 틀로 감싼다 — 업체에서 열었으면(`?client=`) 띠가 뜨고 결과가 그 업체로 간다 (D-89)
      { path: 'tools/tax', element: toolRoute(<ChatFirst k="tax"><TaxCalculatorsPage /></ChatFirst>) },
      // D-142: 예전 · 손으로 친 '/tools/tax/계산기' 주소가 오늘 화면으로 튕기지 않게
      { path: 'tools/tax/:section', element: <Navigate to="/tools/tax" replace /> },
      { path: 'tools/review', element: <ToolsReviewPage /> },
      ...moduleRoutes('startup-tax', <StartupTaxPage />),
      ...moduleRoutes('homepage', <HomepagePage />),
      ...moduleRoutes('content', <ContentPage />),
      ...moduleRoutes('cretop', <CretopPage />),
      ...moduleRoutes('employment', <EmploymentPage />),
      ...moduleRoutes('labcare', <LabcarePage />),
      ...moduleRoutes('cert-os', <CertPage />),
      ...moduleRoutes('policy-funding', <PolicyFundingPage />),
      ...moduleRoutes('sales-kit', <SalesKitPage />),
      { path: 'why', element: <WhyAxPage /> },
      { path: 'kpi', element: <KpiPage /> },
      { path: 'roadmap', element: <RoadmapPage /> },
      // D-565 사용법 안내(메뉴마다 설명 · 영상 자리) — 예전에는 오늘로 넘기던 주소
      { path: 'guide', element: <GuidePage /> },

      { path: 'diagnosis', element: <DiagnosisStudioPage /> },
      { path: 'diagnosis/questions', element: <QuestionBankPage /> },
      { path: 'diagnosis/questions/new', element: <QuestionFormPage /> },
      { path: 'diagnosis/questions/:questionId/edit', element: <QuestionFormPage /> },
      { path: 'diagnosis/modules', element: <ModulesPage /> },
      { path: 'diagnosis/modules/new', element: <ModuleFormPage /> },
      { path: 'diagnosis/modules/:moduleId/edit', element: <ModuleFormPage /> },
      { path: 'diagnosis/templates', element: <TemplatesPage /> },
      { path: 'diagnosis/templates/new', element: <TemplateBuilderPage /> },
      { path: 'diagnosis/templates/:templateId/edit', element: <TemplateBuilderPage /> },
      { path: 'diagnosis/templates/:templateId/preview', element: <TemplatePreviewPage /> },
      { path: 'diagnosis/surveys', element: <SurveysMainPage /> },
      { path: 'diagnosis/surveys/:distributionId', element: <DistributionDetailPage /> },
      { path: 'diagnosis/surveys/:distributionId/response', element: <ResponseDetailPage /> },
      { path: 'diagnosis/assessments', element: <AssessmentsListPage /> },
      { path: 'diagnosis/projects/:projectId/setup', element: <ProjectSurveySetupPage /> },
      { path: 'diagnosis/projects/:projectId/surveys', element: <ProjectSurveysPage /> },
      { path: 'diagnosis/projects/:projectId/analysis', element: <AnalysisMainPage /> },
      { path: 'diagnosis/projects/:projectId/analysis/compare', element: <ResponseComparePage /> },
      { path: 'diagnosis/projects/:projectId/analysis/issues', element: <AnalysisIssuesPage /> },
      { path: 'diagnosis/projects/:projectId/analysis/interview', element: <InterviewQuestionsPage /> },
      { path: 'diagnosis/projects/:projectId/analysis/score', element: <ScoreDetailPage /> },
      { path: 'diagnosis/projects/:projectId/analysis/result', element: <AssessmentResultPage /> },

      { path: 'selection', element: <SelectionMainPage /> },
      { path: 'selection/results', element: <SelectionResultsPage /> },
      { path: 'selection/projects/:projectId', element: <SelectionProjectPage /> },
      { path: 'selection/projects/:projectId/candidates', element: <CandidateBoardPage /> },
      { path: 'selection/projects/:projectId/candidates/:candidateId', element: <CandidateDetailPage /> },
      { path: 'selection/projects/:projectId/matrix', element: <PriorityMatrixPage /> },
      { path: 'selection/projects/:projectId/decision', element: <SelectionDecisionPage /> },

      { path: 'mvp-design', element: <MvpDesignMainPage /> },
      { path: 'mvp-design/results', element: <MvpDesignResultsPage /> },
      { path: 'mvp-design/projects/:projectId', element: <DesignProjectPage /> },
      { path: 'mvp-design/projects/:projectId/workflow', element: <DesignWorkflowPage /> },
      { path: 'mvp-design/projects/:projectId/features', element: <DesignFeaturesPage /> },
      { path: 'mvp-design/projects/:projectId/screens', element: <DesignScreensPage /> },
      { path: 'mvp-design/projects/:projectId/data', element: <DesignDataPage /> },
      { path: 'mvp-design/projects/:projectId/permissions', element: <DesignPermissionsPage /> },
      { path: 'mvp-design/projects/:projectId/rules', element: <DesignRulesPage /> },
      { path: 'mvp-design/projects/:projectId/validation', element: <DesignValidationPage /> },
      { path: 'mvp-design/projects/:projectId/review', element: <DesignReviewPage /> },

      { path: 'website-studio', element: <WebsiteStudioMainPage /> },
      { path: 'website-studio/results', element: <WebsiteResultsPage /> },
      { path: 'website-studio/projects/:projectId', element: <WebsiteProjectPage /> },
      { path: 'website-studio/projects/:projectId/strategy', element: <WebsiteStrategyPage /> },
      { path: 'website-studio/projects/:projectId/sitemap', element: <WebsiteSitemapPage /> },
      { path: 'website-studio/projects/:projectId/pages', element: <WebsitePagesPage /> },
      { path: 'website-studio/projects/:projectId/content', element: <WebsiteContentPage /> },
      { path: 'website-studio/projects/:projectId/design', element: <WebsiteDesignDirectionPage /> },
      { path: 'website-studio/projects/:projectId/prompt', element: <WebsitePromptPage /> },
      { path: 'website-studio/projects/:projectId/review', element: <WebsiteReviewPage /> },

      { path: 'validation', element: <ValidationMainPage /> },
      { path: 'validation/results', element: <ValidationResultsPage /> },
      { path: 'validation/projects/:projectId', element: <ValidationProjectPage /> },
      { path: 'validation/projects/:projectId/:trackType', element: <TrackOverviewPage /> },
      { path: 'validation/projects/:projectId/:trackType/plan', element: <TrackPlanPage /> },
      { path: 'validation/projects/:projectId/:trackType/build', element: <TrackBuildPage /> },
      { path: 'validation/projects/:projectId/:trackType/scenarios', element: <TrackScenariosPage /> },
      { path: 'validation/projects/:projectId/:trackType/rounds', element: <TrackRoundsPage /> },
      { path: 'validation/projects/:projectId/:trackType/rounds/:roundId', element: <RoundDetailPage /> },
      { path: 'validation/projects/:projectId/:trackType/feedback', element: <TrackFeedbackPage /> },
      { path: 'validation/projects/:projectId/:trackType/metrics', element: <TrackMetricsPage /> },
      { path: 'validation/projects/:projectId/:trackType/gates', element: <TrackGatesPage /> },
      { path: 'validation/projects/:projectId/:trackType/decision', element: <TrackDecisionPage /> },

      { path: 'deliverables', element: <DeliverablesMainPage /> },
      { path: 'deliverables/results', element: <DeliverableResultsPage /> },
      { path: 'deliverables/projects/:projectId', element: <ProjectDeliverablesPage /> },
      { path: 'deliverables/projects/:projectId/create', element: <CreatePackagePage /> },
      { path: 'deliverables/projects/:projectId/packages/:packageId', element: <PackageDetailPage /> },
      { path: 'deliverables/projects/:projectId/packages/:packageId/contents', element: <PackageContentsPage /> },
      { path: 'deliverables/projects/:projectId/packages/:packageId/reports', element: <PackageReportsPage /> },
      { path: 'deliverables/projects/:projectId/packages/:packageId/specification', element: <PackageSpecificationPage /> },
      { path: 'deliverables/projects/:projectId/packages/:packageId/roadmap', element: <PackageRoadmapPage /> },
      { path: 'deliverables/projects/:projectId/packages/:packageId/prompts', element: <PackagePromptsPage /> },
      { path: 'deliverables/projects/:projectId/packages/:packageId/evidence', element: <PackageEvidencePage /> },
      { path: 'deliverables/projects/:projectId/packages/:packageId/preview', element: <PackagePreviewPage /> },
      { path: 'deliverables/projects/:projectId/packages/:packageId/review', element: <PackageReviewPage /> },

      { path: 'funding', element: <FundingMainPage /> },
      { path: 'funding/catalog', element: <FundingCatalogPage /> },
      { path: 'funding/catalog/institutions/:institutionId', element: <InstitutionDetailPage /> },
      { path: 'funding/catalog/programs/:programId', element: <ProgramDetailPage /> },
      { path: 'funding/results', element: <FundingResultsPage /> },
      { path: 'funding/projects/:projectId', element: <ProjectFundingPage /> },
      { path: 'funding/projects/:projectId/matches', element: <FundingMatchesPage /> },
      { path: 'funding/projects/:projectId/gaps', element: <FundingGapsPage /> },
      { path: 'funding/projects/:projectId/outreach', element: <FundingOutreachPage /> },
      { path: 'funding/projects/:projectId/checklist', element: <FundingChecklistPage /> },
      { path: 'funding/projects/:projectId/pipeline', element: <FundingPipelinePage /> },
      { path: 'funding/projects/:projectId/outcome', element: <FundingOutcomePage /> },
      { path: 'funding/projects/:projectId/case', element: <FundingCasePage /> },
      { path: 'funding/projects/:projectId/review', element: <FundingReviewPage /> },
      { path: 'cases', element: <CasesLibraryPage /> },
      { path: 'cases/:caseId', element: <CaseDetailPage /> },
      // /reports 스텁은 결과자료로 안내한다 (라우트 보존)
      { path: 'reports', element: <ReportsRedirectPage /> },

      ...MODULE_PAGES.filter((config) => !EMPTY_MODULE_KEYS.has(config.key)).map(
        (config) => ({
          path: config.path,
          element: <EmptyModulePage config={config} />,
        }),
      ),
      { path: '*', element: <Navigate to="/" replace /> },
]

// D-120: 고객이 여는 공개 화면에도 오류 화면(기본 라우터 오류 화면 대신)
export const publicSurveyRoute = {
  path: '/survey/:accessToken',
  errorElement: <RouteErrorScreen />,
  element: (
    <Suspense fallback={<RouteFallback />}>
      <PublicSurveyPage />
    </Suspense>
  ),
}

// D-141: 가망고객이 로그인 없이 자기 회사 조건으로 지원사업을 찾는 화면 — 내부 표는 읽지 않는다(공개 함수만)
export function PublicGrantFinder() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <GrantFinderPage />
    </Suspense>
  )
}

// 출시 목록 L-5: 이용약관 · 개인정보처리방침 + D-751 환불 정책(로그인 없이 · 정해진 글만)
const LegalPage = lazy(() => import('../pages/public/LegalPage'))
export const legalRoutes = (['terms', 'privacy', 'refund'] as const).map((doc) => ({
  path: `/${doc}`,
  errorElement: <RouteErrorScreen />,
  element: (
    <Suspense fallback={<RouteFallback />}>
      <LegalPage doc={doc} />
    </Suspense>
  ),
}))

export const publicTestRoute = {
  path: '/test/:accessToken',
  errorElement: <RouteErrorScreen />,
  element: (
    <Suspense fallback={<RouteFallback />}>
      <LocalTestPage />
    </Suspense>
  ),
}
