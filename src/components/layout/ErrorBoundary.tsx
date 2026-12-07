import { Component, useEffect } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

interface BoundaryProps {
  children: ReactNode
}

interface BoundaryState {
  hasError: boolean
}

export class ErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false }

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('CINEMAX render error', error, info)
  }

  render() {
    if (this.state.hasError) {
      const arabic = document.documentElement.lang === 'ar'
      return (
        <div className="container" style={{ paddingTop: 180, paddingBottom: 120 }}>
          <div className="error-panel">
            <h2>{arabic ? 'توقّف العرض' : 'The projector stopped'}</h2>
            <p>
              {arabic
                ? 'قاطع خطأ غير متوقع هذه الصفحة. أعد التحميل للمحاولة مجدداً.'
                : 'An unexpected error interrupted this page. Reload to try again.'}
            </p>
            <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
              {arabic ? 'إعادة التحميل' : 'Reload'}
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

export function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pathname])
  return null
}
