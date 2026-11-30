import { useState } from 'react'
import { listUsers, updateUser, loadItems, saveItems, hashForReset, deleteLinksOf } from '../lib/store'
import { delBlob } from '../lib/db'
import { formatSize, formatDate, fileKind } from '../lib/utils'
import Modal from './Modal'

export default function Admin() {
  const [tab, setTab] = useState('users')
  const [, refresh] = useState(0)
  const [modal, setModal] = useState(null)
  const [msg, setMsg] = useState('')
  const reload = () => refresh((n) => n + 1)
  const flash = (t) => { setMsg(t); setTimeout(() => setMsg(''), 3000) }

  const users = listUsers().filter((u) => u.role !== 'admin')

  // Todos los elementos de todos los usuarios (sin los que ya están en papelera)
  const all = users.flatMap((u) =>
    loadItems(u.id).filter((i) => !i.deletedAt).map((i) => ({ ...i, owner: u })))

  const toggleBlock = (u) => {
    updateUser(u.id, { blocked: !u.blocked })
    flash(u.blocked ? 'Usuario desbloqueado.' : 'Usuario bloqueado.')
    reload()
  }

  const resetPassword = async (u, pw) => {
    updateUser(u.id, { password: await hashForReset(pw) })
    setModal(null)
    flash(`Contraseña de ${u.name} restablecida.`)
  }

  const toggleRestrict = (it) => {
    const items = loadItems(it.owner.id).map((i) =>
      i.id === it.id ? { ...i, restricted: !i.restricted } : i)
    saveItems(it.owner.id, items)
    reload()
  }

  const remove = async (it) => {
    let items = loadItems(it.owner.id)
    deleteLinksOf([it.id])
    if (it.type === 'file') await delBlob(it.id)
    // al eliminar una carpeta, sus archivos permanecen en la cuenta del usuario
    items = items
      .filter((i) => i.id !== it.id)
      .map((i) => (i.parentId === it.id ? { ...i, parentId: it.parentId } : i))
    saveItems(it.owner.id, items)
    setModal(null)
    flash(`"${it.name}" eliminado.`)
    reload()
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Administración</h1>
          <div className="crumbs muted">Modera usuarios, archivos y carpetas de la plataforma.</div>
        </div>
      </header>

      <div className="tabs">
        <button className={tab === 'users' ? 'active' : ''} onClick={() => setTab('users')}>
          Usuarios ({users.length})
        </button>
        <button className={tab === 'files' ? 'active' : ''} onClick={() => setTab('files')}>
          Archivos y carpetas ({all.length})
        </button>
      </div>

      {msg && <div className="toast">{msg}</div>}

      {tab === 'users' ? (
        <table className="table">
          <thead><tr><th>Usuario</th><th>Correo</th><th>Registro</th><th>Estado</th><th className="right">Acciones</th></tr></thead>
          <tbody>
            {users.length === 0 && <tr><td colSpan={5} className="empty">Aún no hay usuarios registrados.</td></tr>}
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>{formatDate(u.createdAt)}</td>
                <td>{u.blocked ? <span className="tag red">Bloqueado</span> : 'Activo'}</td>
                <td className="actions right">
                  <button className="link act" onClick={() => toggleBlock(u)}>{u.blocked ? 'Desbloquear' : 'Bloquear'}</button>
                  {' · '}
                  <button className="link act" onClick={() => setModal({ type: 'pw', user: u })}>Restablecer contraseña</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table className="table">
          <thead><tr><th>Nombre</th><th>Propietario</th><th>Tipo</th><th>Tamaño</th><th>Fecha</th><th className="right">Acciones</th></tr></thead>
          <tbody>
            {all.length === 0 && <tr><td colSpan={6} className="empty">No hay archivos ni carpetas.</td></tr>}
            {all.map((it) => (
              <tr key={it.id}>
                <td>
                  <span className={'icon' + (it.type === 'folder' ? ' folder' : '')} />
                  {it.name}{it.restricted && <span className="tag red">Restringido</span>}
                </td>
                <td>{it.owner.name}</td>
                <td>{fileKind(it)}</td>
                <td>{it.type === 'folder' ? '—' : formatSize(it.size)}</td>
                <td>{formatDate(it.createdAt)}</td>
                <td className="actions right">
                  <button className="link act" onClick={() => toggleRestrict(it)}>{it.restricted ? 'Quitar restricción' : 'Restringir'}</button>
                  {' · '}
                  <button className="link act" onClick={() => setModal({ type: 'del', item: it })}>Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {modal?.type === 'pw' && <ResetModal user={modal.user} onClose={() => setModal(null)} onSubmit={(pw) => resetPassword(modal.user, pw)} />}
      {modal?.type === 'del' && (
        <Modal title="Confirmar" onClose={() => setModal(null)}>
          <p>¿Eliminar "{modal.item.name}" de {modal.item.owner.name}? Esta acción no se puede deshacer.</p>
          <div className="modal-foot">
            <button className="btn" onClick={() => setModal(null)}>Cancelar</button>
            <button className="btn btn-primary danger" onClick={() => remove(modal.item)}>Eliminar</button>
          </div>
        </Modal>
      )}
    </>
  )
}

function ResetModal({ user, onSubmit, onClose }) {
  const [pw, setPw] = useState('')
  return (
    <Modal title={`Restablecer contraseña de ${user.name}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); pw.length >= 6 && onSubmit(pw) }}>
        <label>Nueva contraseña (mínimo 6 caracteres)
          <input autoFocus type="text" value={pw} onChange={(e) => setPw(e.target.value)} />
        </label>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" disabled={pw.length < 6}>Guardar</button>
        </div>
      </form>
    </Modal>
  )
}
