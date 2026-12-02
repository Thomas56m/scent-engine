/**
 * Ejecuta un cálculo puro y devuelve también cuánto tardó. El tiempo solo alimenta la métrica
 * informativa del hero; no influye en el resultado ni en lo que se renderiza a partir de él.
 */
export function measure<T>(run: () => T): { value: T; ms: number } {
  const started = performance.now()
  const value = run()
  return { value, ms: performance.now() - started }
}
