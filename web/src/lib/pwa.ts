/** Registra el service worker (solo en producción). Sin él la app funciona igual, pero no offline. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Navegador sin soporte, modo privado o contexto no seguro: se ignora.
    })
  })
}
