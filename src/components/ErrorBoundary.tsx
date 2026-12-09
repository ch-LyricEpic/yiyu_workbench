import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Workbench error:', error, info)
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="error-screen">
        <div className="error-card">
          <div className="page-eyebrow">Something went wrong</div>
          <h1>工作台暂时走神了</h1>
          <p>你的本地数据仍然保留。刷新页面通常就能恢复。</p>
          <pre>{this.state.message || '未知错误'}</pre>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            重新载入
          </button>
        </div>
      </div>
    )
  }
}
