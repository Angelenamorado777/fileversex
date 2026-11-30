import { useEffect, useState } from 'react'
import {
  findLinkByToken, linkStatus, loadItems, checkLinkPassword, registerDownload,
} from '../lib/store'
import { getBlob } from '../lib/db'
import { formatSize } from '../lib/utils'
import Logo from './Logo'

// Página pública de un enlace de descarga: /?dl=TOKEN[&k=CONTRASEÑA]
function resolve(token) {
  const link = findLinkByToken(token)
  if (!link) return { error: 'Este enlace no existe.' }
  const st = linkStatus(link)
  if (st === 'revoked') return { error: 'Este enlace fue revocado por su propietario.' }
  if (st === 'expired') return { error: 'Este enlace ya expiró.' }
  const items = loadItems(link.ownerId)
  const item = items.find((i) => i.id === link.itemId)
  if (!item || item.deletedAt) return { error: 'El archivo o carpeta ya no está disponible.' }
  if (item.restricted) return { error: 'Este contenido fue restringido por el administrador.' }
  return { link, item, items }
}

// Archivos de una carpeta (recursivo), con su ruta dentro del zip
function collect(items, folderId, prefix = '') {
  return items
    .filter((i) => i.parentId === folderId && !i.deletedAt && !i.restricted)
    .flatMap((i) => i.type === 'folder'
      ? collect(items, i.id, `${prefix}${i.name}/`)
      : [{ ...i, path: prefix + i.name }])
}

const save = (blob, name) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export default function Download({ token, presetPassword }) {
  const [state] = useState(() => resolve(token))
  const { link, item, items } = state
  const [unlocked, setUnlocked] = useState(!link?.passwordHash)
  const [pw, setPw] = useState(presetPassword || '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const unlock = async (e) => {
    e?.preventDefault()
    if (await checkLinkPassword(link, pw)) { setUnlocked(true); setError('') }
    else setError('Contraseña incorrecta.')
  }

  // si la contraseña viene dentro del enlace, se prueba automáticamente
  useEffect(() => {
    if (link?.passwordHash && presetPassword) unlock()
  }, []) // eslint-disable-line

  const download = async () => {
    setBusy(true); setError('')
    try {
      // se vuelve a validar por si el enlace cambió desde que se abrió la página
      const fresh = resolve(token)
      if (fresh.error) return setError(fresh.error)
      if (item.type === 'file') {
        const blob = await getBlob(item.id)
        if (!blob) return setError('No se encontró el contenido del archivo en este navegador.')
        save(blob, item.name)
      } else {
        const { default: JSZip } = await import('jszip')
        const zip = new JSZip()
        const files = collect(fresh.items, item.id)
        if (!files.length) return setError('La carpeta está vacía.')
        for (const f of files) {
          const blob = await getBlob(f.id)
          if (blob) zip.file(f.path, blob)
        }
        save(await zip.generateAsync({ type: 'blob' }), `${item.name}.zip`)
      }
      registerDownload(link.id)
    } finally { setBusy(false) }
  }

  const count = item?.type === 'folder' ? collect(items, item.id).length : 0

  return (
    <div className="auth-page">
      <div className="auth-card">
        <Logo />
        {state.error ? (
          <>
            <h1>Enlace no disponible</h1>
            <div className="error" style={{ marginTop: 14 }}>{state.error}</div>
          </>
        ) : (
          <>
            <h1>Descarga compartida</h1>
            <p className="muted">
              <strong>{item.name}</strong><br />
              {item.type === 'folder' ? `Carpeta · ${count} archivo(s), se descarga como .zip` : formatSize(item.size)}
            </p>
            {!unlocked ? (
              <form onSubmit={unlock}>
                <label>Este enlace está protegido con contraseña
                  <input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} />
                </label>
                {error && <div className="error">{error}</div>}
                <button className="btn btn-primary">Desbloquear</button>
              </form>
            ) : (
              <>
                {error && <div className="error">{error}</div>}
                <button className="btn btn-primary" disabled={busy} onClick={download}>
                  {busy ? 'Preparando…' : 'Descargar'}
                </button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
