import { Component, type ReactNode } from 'react'

/**
 * Bir sayfa beklenmedik veriyle çökerse yalnız o sayfa düşer; menü ve üst bar
 * çalışmaya devam eder. App'te `key={view}` ile kullanılır: başka sayfaya
 * geçince hata kendiliğinden temizlenir.
 */
export class SayfaHatasi extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <section className="panel" role="alert">
        <h2>Bu sayfa açılamadı</h2>
        <p className="muted">
          Bir kayıt beklenmedik biçimde geldi. Tekrar dene; olmazsa menüden başka bir sayfaya geçebilirsin.
        </p>
        <button className="primary-button" onClick={() => this.setState({ failed: false })}>Tekrar dene</button>
      </section>
    )
  }
}
