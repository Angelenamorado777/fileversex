export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`
}

export function formatDate(ts) {
  const d = new Date(ts)
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}`
}

export function fileKind(item) {
  if (item.type === 'folder') return 'Carpeta'
  const m = item.mime || ''
  const n = item.name.toLowerCase()
  if (m.startsWith('image/')) return 'Imagen'
  if (m.startsWith('video/')) return 'Video'
  if (m.startsWith('audio/')) return 'Audio'
  if (m === 'application/pdf' || n.endsWith('.pdf')) return 'PDF'
  if (m.startsWith('text/')) return 'Texto'
  if (n.endsWith('.docx')) return 'Documento'
  return 'Archivo'
}

export async function hashPassword(pw) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pw))
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
  } catch {
    return pw // fallback si crypto.subtle no está disponible
  }
}

// Reduce la foto de perfil para que quepa en localStorage
export function imageToDataUrl(file, max = 160) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = img.width * scale
      c.height = img.height * scale
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', 0.8))
    }
    img.onerror = reject
    img.src = url
  })
}
