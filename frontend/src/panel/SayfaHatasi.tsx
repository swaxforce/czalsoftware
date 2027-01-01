import { Component, type ReactNode } from 'react'

/**
 * Bir sayfa beklenmedik veriyle çökerse yalnız o sayfa düşer; menü ve üst bar
 * çalışmaya devam eder. App'te `key={view}` ile kullanılır: başka sayfaya
 * geçince hata kendiliğinden temizlenir. `yedek` verilirse hata kutusu yerine o
 * çizilir (ör. cihaz 3B desteklemiyorsa yalnız sahne düşer, sayfa kalır).
 */
export class SayfaHatasi extends Component<{ children: ReactNode; yedek?: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    if (this.props.yedek !== undefined) return this.props.yedek
    return (
      <section className="panel cz-sayfa-hatasi" role="alert">
        <h2>Bu sayfa açılamadı</h2>
        <p className="muted">
          Bir kayıt beklenmedik biçimde geldi. Tekrar dene; olmazsa menüden başka bir sayfaya geçebilirsin.
        </p>
        <button className="primary-button" onClick={() => this.setState({ failed: false })}>Tekrar dene</button>
      </section>
    )
  }
}
