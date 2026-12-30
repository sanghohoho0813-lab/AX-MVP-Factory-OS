import { Component, type ErrorInfo, type ReactNode } from 'react'

/**
 * D-1062 화면 조각을 못 받았을 때 — 엘리베이터 · 지하에서 링크를 열면 글자 하나 없는 흰 화면이 남고 다시 여는 단추도 없었다.
 * 고객이 여는 화면(/ask · /up)과 앱 맨 바깥이 같이 쓴다 — OS 이름을 적지 않는다. 앱 안의 화면 오류는 예전처럼 안쪽 울타리(ContentErrorBoundary)가 받는다.
 */
export class PublicBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('화면을 열지 못했습니다', error, info.componentStack)
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <Card testId="page-not-loaded" title="잠깐 연결이 안 됐어요" text="인터넷 연결을 확인하고 다시 열어 주세요.">
        <button type="button" onClick={() => window.location.reload()} className="tap min-h-12 rounded-(--radius-control) border border-slate-300 bg-white px-4 text-base font-semibold text-slate-800 hover:bg-slate-50" data-testid="page-reopen">
          다시 열기
        </button>
      </Card>
    )
  }
}

/** 고객이 여는 주소인데 자릿수가 모자라다 — 로그인 화면 대신 */
export function BrokenPublicLink() {
  return <Card testId="link-broken" title="주소가 잘린 것 같아요" text="받으신 글에서 주소를 끝까지 눌러 다시 열어 주세요. 그래도 안 되면 주소를 보내 준 분께 알려 주세요." />
}

function Card({ testId, title, text, children }: { testId: string; title: string; text: string; children?: ReactNode }) {
  return (
    <main className="min-h-dvh bg-slate-50 px-4 py-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4 rounded-(--radius-panel) border border-slate-200 bg-white p-5 sm:p-7" role="alert" data-testid={testId}>
        <h1 className="text-xl font-bold break-keep text-slate-900">{title}</h1>
        <p className="text-base break-keep text-slate-700">{text}</p>
        {children}
      </div>
    </main>
  )
}
