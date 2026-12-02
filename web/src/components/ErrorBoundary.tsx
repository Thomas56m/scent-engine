import { Component, type ReactNode } from 'react'

interface Props {
  fallback: ReactNode
  onError?: () => void
  children: ReactNode
}

/** Si algo falla dentro (por ejemplo, no se pudo descargar el módulo 3D), muestra el respaldo. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  override componentDidCatch(): void {
    this.props.onError?.()
  }

  override render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
