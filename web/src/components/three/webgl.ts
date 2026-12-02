/**
 * Comprueba si el navegador puede crear un contexto WebGL 2 (el mínimo de `three` actual) sin
 * importar `three`. El contexto de prueba se libera de inmediato.
 */
export function supportsWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}
