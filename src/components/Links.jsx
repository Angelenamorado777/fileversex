import { useState } from 'react'
import { createLink, linksFor, revokeLink, linkStatus, linkUrl } from '../lib/store'
import { formatDate } from '../lib/utils'
import Modal from './Modal'

const STATUS = { active: 'Activo', revoked: 'Revocado', expired: 'Expirado' }

export default function Links({ user, item, onClose }) {
  const [links, setLinks] = useState(() => linksFor(item.id))
  const [password, setPassword] = useState('')
  const [inUrl, setInUrl] = useState(false)
  const [expires, setExpires] = useState('')
  const [msg, setMsg] = useState('')
  const reload = () => setLinks(linksFor(item.id))
  const today = new Date().toISOString().slice(0, 10)

  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); setMsg('Enlace copiado.') }
    catch { window.prompt('Copia el enlace:', text) }
  }

  const create = async (e) => {
    e.preventDefault()
    const link = await createLink({
      ownerId: user.id, item, password: password.trim(), inUrl,
      expiresAt: expires ? new Date(`${expires}T23:59:59`).getTime() : null,
    })
    setPassword(''); setInUrl(false); setExpires('')
    reload()
    copy(linkUrl(link))
  }

  const revoke = (l) => { revokeLink(l.id); reload(); setMsg('Enlace revocado. Los demás enlaces siguen activos.') }

  return (
    <Modal title={`Enlaces de descarga · ${item.name}`} onClose={onClose} wide>
      <form onSubmit={create}>
        <label>Contraseña (opcional)
          <input value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
        </label>
        <label className="pick">
          <input type="checkbox" checked={inUrl} disabled={!password.trim()}
                 onChange={(e) => setInUrl(e.target.checked)} />
          Incluir la contraseña dentro del enlace (si no, compártela por separado)
        </label>
        <label>Fecha de expiración (opcional)
          <input type="date" min={today} value={expires} onChange={(e) => setExpires(e.target.value)} />
        </label>
        <div className="modal-foot">
          <button className="btn btn-primary">Generar enlace</button>
        </div>
      </form>

      {msg && <div className="toast">{msg}</div>}

      <h4 style={{ margin: '16px 0 6px' }}>Enlaces de {item.type === "folder" ? "esta carpeta" : "este archivo"} ({links.length})</h4>
      <table className="table">
        <thead><tr><th>Creado</th><th>Contraseña</th><th>Expira</th><th>Estado</th><th>Descargas</th><th className="right">Acciones</th></tr></thead>
        <tbody>
          {links.length === 0 && <tr><td colSpan={6} className="empty">Aún no hay enlaces.</td></tr>}
          {links.map((l) => {
            const st = linkStatus(l)
            return (
              <tr key={l.id}>
                <td>{formatDate(l.createdAt)}</td>
                <td>{l.passwordHash ? 'Sí' : 'No'}</td>
                <td>{l.expiresAt ? formatDate(l.expiresAt) : '—'}</td>
                <td>{st === 'active' ? STATUS[st] : <span className="tag red">{STATUS[st]}</span>}</td>
                <td>{l.downloads}</td>
                <td className="actions right">
                  <button className="link act" disabled={st !== 'active'} onClick={() => copy(linkUrl(l))}>Copiar</button>
                  {' · '}
                  <button className="link act" disabled={st === 'revoked'} onClick={() => revoke(l)}>Revocar</button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Modal>
  )
}
