/** API adresi: tek kaynak (ana site, stok sitesi ve vitrin buradan okur). */
export const API: string = (() => {
  const env = import.meta.env.VITE_API_URL
  if (env && env.startsWith('http')) return env.replace(/\/$/, '')
  // VITE_API_URL verilmemişse: yerelde yerel backend, yayında Render'daki API.
  const host = typeof window !== 'undefined' ? window.location.hostname : ''
  return !host || host === 'localhost' || /^[\d.]+$/.test(host)
    ? 'http://127.0.0.1:8000'
    : 'https://klup-envanter-api.onrender.com'
})()

/** `/api/v1` öneki zaten adresin içindeyse ikinci kez eklenmez. */
export const API_BASE = API.endsWith('/api/v1') ? API : `${API}/api/v1`
