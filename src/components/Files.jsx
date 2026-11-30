import { useEffect, useMemo, useRef, useState } from 'react'
import { loadItems, saveItems, deleteLinksOf, PLAN_LIMIT } from '../lib/store'
import { putBlob, getBlob, delBlob } from '../lib/db'
import { uid, formatSize, formatDate, fileKind } from '../lib/utils'
import Modal from './Modal'
import Preview from './Preview'
import Links from './Links'

export default function Files({ user, view, onUsedChange }) {
  const [items, setItems] = useState(() => loadItems(user.id))
  const [folderId, setFolderId] = useState(null)
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState(null) // { type, item? }
  const [msg, setMsg] = useState('')
  const [drag, setDrag] = useState(false)
  const inputRef = useRef()

  const isTrash = view === 'trash'

  // Persistencia + almacenamiento usado (la papelera también ocupa espacio)
  useEffect(() => { saveItems(user.id, items) }, [items, user.id])
  const used = useMemo(
    () => items.filter((i) => i.type === 'file').reduce((s, i) => s + i.size, 0), [items])
  useEffect(() => { onUsedChange(used) }, [used, onUsedChange])

  useEffect(() => { setQuery(''); setFolderId(null) }, [view])

  const flash = (t) => { setMsg(t); setTimeout(() => setMsg(''), 3000) }
  const patch = (id, changes) =>
    setItems((all) => all.map((i) => (i.id === id ? { ...i, ...changes } : i)))

  const active = items.filter((i) => !i.deletedAt)
  const folders = active.filter((i) => i.type === 'folder')

  /* ---------- Listado ---------- */
  const rows = useMemo(() => {
    if (isTrash) return items.filter((i) => i.deletedAt).sort((a, b) => b.deletedAt - a.deletedAt)
    const q = query.trim().toLowerCase()
    const list = q
      ? active.filter((i) => i.name.toLowerCase().includes(q))
      : active.filter((i) => i.parentId === folderId)
    return list.sort((a, b) =>
      a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'folder' ? -1 : 1)
  }, [items, folderId, query, isTrash]) // eslint-disable-line

  const crumbs = []
  for (let id = folderId; id; ) {
    const f = items.find((i) => i.id === id)
    if (!f) break
    crumbs.unshift(f)
    id = f.parentId
  }

  const countIn = (id) => active.filter((i) => i.parentId === id).length

  /* ---------- HU-3: archivos ---------- */
  const upload = async (fileList) => {
    const files = [...fileList]
    if (!files.length) return
    const total = files.reduce((s, f) => s + f.size, 0)
    if (used + total > PLAN_LIMIT)
      return flash('No hay espacio suficiente en tu plan. Libera espacio o vacía la papelera.')
    const created = []
    for (const f of files) {
      const id = uid()
      await putBlob(id, f)
      created.push({
        id, type: 'file', name: f.name, mime: f.type, size: f.size,
        parentId: folderId, createdAt: Date.now(), deletedAt: null,
      })
    }
    setItems((all) => [...all, ...created])
    flash(`${created.length} archivo(s) subido(s).`)
  }

  const blocked = (item) => {
    if (!item.restricted) return false
    flash('Este archivo fue restringido por el administrador.')
    return true
  }

  const download = async (item) => {
    if (blocked(item)) return
    const blob = await getBlob(item.id)
    if (!blob) return flash('No se encontró el contenido del archivo.')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = item.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const copyTo = async (item, destId) => {
    if (used + item.size > PLAN_LIMIT) return flash('No hay espacio suficiente para duplicar el archivo.')
    const blob = await getBlob(item.id)
    const id = uid()
    await putBlob(id, blob)
    const clash = active.some((i) => i.parentId === destId && i.name === item.name)
    setItems((all) => [...all, {
      ...item, id, parentId: destId, createdAt: Date.now(),
      name: clash ? item.name.replace(/(\.[^.]+)?$/, ' (copia)$1') : item.name,
    }])
    flash('Archivo copiado.')
  }

  /* ---------- HU-4: carpetas ---------- */
  const createFolder = (name) =>
    setItems((all) => [...all, {
      id: uid(), type: 'folder', name, parentId: folderId, createdAt: Date.now(), deletedAt: null,
    }])

  /* ---------- Papelera ---------- */
  const toTrash = (item) => {
    setItems((all) => all.map((i) => {
      if (i.id === item.id) return { ...i, deletedAt: Date.now() }
      // al borrar una carpeta, sus archivos permanecen en la cuenta (suben un nivel)
      if (item.type === 'folder' && i.parentId === item.id) return { ...i, parentId: item.parentId }
      return i
    }))
    flash(`"${item.name}" enviado a la papelera.`)
  }

  const restore = (item) => {
    const parent = items.find((i) => i.id === item.parentId)
    const parentOk = parent && !parent.deletedAt
    patch(item.id, { deletedAt: null, parentId: parentOk ? item.parentId : null })
    flash(`"${item.name}" restaurado.`)
  }

  const removeForever = async (list) => {
    for (const i of list) if (i.type === 'file') await delBlob(i.id)
    const ids = new Set(list.map((i) => i.id))
    deleteLinksOf([...ids])
    setItems((all) => all.filter((i) => !ids.has(i.id)))
  }

  /* ---------- Render ---------- */
  const title = isTrash ? 'Papelera' : 'Mis archivos'

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{title}</h1>
          {!isTrash && (
            <div className="crumbs">
              <button className="link" onClick={() => setFolderId(null)}>Inicio</button>
              {crumbs.map((c) => (
                <span key={c.id}> / <button className="link" onClick={() => setFolderId(c.id)}>{c.name}</button></span>
              ))}
            </div>
          )}
          {isTrash && <div className="crumbs muted">Restaura o elimina definitivamente tus elementos.</div>}
        </div>
        <div className="head-actions">
          {isTrash ? (
            <button className="btn" disabled={!rows.length}
              onClick={() => setModal({ type: 'empty' })}>Vaciar papelera</button>
          ) : (
            <>
              <button className="btn" onClick={() => setModal({ type: 'newFolder' })}>+ Nueva carpeta</button>
              <button className="btn btn-primary" onClick={() => inputRef.current.click()}>Subir archivos</button>
              <input ref={inputRef} type="file" multiple hidden
                onChange={(e) => { upload(e.target.files); e.target.value = '' }} />
            </>
          )}
        </div>
      </header>

      {!isTrash && (
        <>
          <div
            className={'dropzone' + (drag ? ' drag' : '')}
            onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files) }}
          >
            Arrastra archivos aquí para subirlos
          </div>
          <input className="search" placeholder="Buscar…" value={query}
            onChange={(e) => setQuery(e.target.value)} />
        </>
      )}

      {msg && <div className="toast">{msg}</div>}

      <table className="table">
        <thead>
          <tr>
            <th>Nombre</th><th>Tipo</th><th>Tamaño</th>
            <th>{isTrash ? 'Eliminado' : 'Fecha'}</th>
            <th className="right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td colSpan={5} className="empty">
              {isTrash ? 'La papelera está vacía.' : query ? 'Sin resultados.' : 'Esta carpeta está vacía.'}
            </td></tr>
          )}
          {rows.map((item) => {
            const isFolder = item.type === 'folder'
            return (
              <tr key={item.id}>
                <td>
                  <span className={'icon' + (isFolder ? ' folder' : '')} />
                  {isTrash ? item.name : isFolder
                    ? <button className="link name" onClick={() => { setFolderId(item.id); setQuery('') }}>{item.name}</button>
                    : <button className="link name" onClick={() => !blocked(item) && setModal({ type: 'preview', item })}>{item.name}</button>}
                  {item.restricted && <span className="tag">Restringido</span>}
                </td>
                <td>{fileKind(item)}</td>
                <td>{isFolder ? `${countIn(item.id)} elem.` : formatSize(item.size)}</td>
                <td>{formatDate(isTrash ? item.deletedAt : item.createdAt)}</td>
                <td className="actions right">
                  {isTrash ? (
                    <Actions list={[
                      ['Restaurar', () => restore(item)],
                      ['Eliminar definitivamente', () => setModal({ type: 'forever', item })],
                    ]} />
                  ) : isFolder ? (
                    <Actions list={[
                      ['Enlace', () => setModal({ type: 'links', item })],
                      ['Renombrar', () => setModal({ type: 'rename', item })],
                      ['Borrar', () => setModal({ type: 'trash', item })],
                    ]} />
                  ) : (
                    <Actions list={[
                      ['Ver', () => !blocked(item) && setModal({ type: 'preview', item })],
                      ['Bajar', () => download(item)],
                      ['Enlace', () => setModal({ type: 'links', item })],
                      ['Info', () => setModal({ type: 'info', item })],
                      ['Mover', () => setModal({ type: 'move', item })],
                      ['Copiar', () => setModal({ type: 'copy', item })],
                      ['Borrar', () => setModal({ type: 'trash', item })],
                    ]} />
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {/* ---------- Modales ---------- */}
      {modal?.type === 'preview' && <Preview item={modal.item} onClose={() => setModal(null)} />}

      {modal?.type === 'links' && <Links user={user} item={modal.item} onClose={() => setModal(null)} />}

      {modal?.type === 'newFolder' && (
        <NameModal title="Nueva carpeta" confirm="Crear" onClose={() => setModal(null)}
          onSubmit={(n) => { createFolder(n); setModal(null) }} />
      )}
      {modal?.type === 'rename' && (
        <NameModal title="Renombrar carpeta" confirm="Guardar" initial={modal.item.name}
          onClose={() => setModal(null)}
          onSubmit={(n) => { patch(modal.item.id, { name: n }); setModal(null) }} />
      )}

      {modal?.type === 'info' && (
        <Modal title="Información del archivo" onClose={() => setModal(null)}>
          <dl className="info">
            <dt>Nombre</dt><dd>{modal.item.name}</dd>
            <dt>Tipo</dt><dd>{fileKind(modal.item)}</dd>
            <dt>Tamaño</dt><dd>{formatSize(modal.item.size)}</dd>
            <dt>Fecha de subida</dt><dd>{formatDate(modal.item.createdAt)}</dd>
            <dt>Ubicación</dt>
            <dd>Inicio{pathOf(items, modal.item.parentId).map((f) => ` / ${f.name}`)}</dd>
          </dl>
        </Modal>
      )}

      {(modal?.type === 'move' || modal?.type === 'copy') && (
        <FolderPicker
          title={modal.type === 'move' ? 'Mover a…' : 'Copiar a…'}
          confirm={modal.type === 'move' ? 'Mover' : 'Copiar'}
          folders={folders} current={modal.item.parentId}
          allowSame={modal.type === 'copy'}
          onClose={() => setModal(null)}
          onSubmit={(dest) => {
            if (modal.type === 'move') { patch(modal.item.id, { parentId: dest }); flash('Archivo movido.') }
            else copyTo(modal.item, dest)
            setModal(null)
          }} />
      )}

      {modal?.type === 'trash' && (
        <Confirm onClose={() => setModal(null)} confirm="Enviar a la papelera"
          onConfirm={() => { toTrash(modal.item); setModal(null) }}
          text={modal.item.type === 'folder'
            ? `La carpeta "${modal.item.name}" irá a la papelera. Los archivos que contiene permanecerán en tu cuenta.`
            : `"${modal.item.name}" irá a la papelera. Podrás restaurarlo cuando quieras.`} />
      )}
      {modal?.type === 'forever' && (
        <Confirm danger onClose={() => setModal(null)} confirm="Eliminar definitivamente"
          onConfirm={() => { removeForever([modal.item]); setModal(null) }}
          text={`"${modal.item.name}" se eliminará para siempre. Esta acción no se puede deshacer.`} />
      )}
      {modal?.type === 'empty' && (
        <Confirm danger onClose={() => setModal(null)} confirm="Vaciar papelera"
          onConfirm={() => { removeForever(rows); setModal(null) }}
          text="Se eliminarán definitivamente todos los elementos de la papelera." />
      )}
    </>
  )
}

/* ---------- Componentes auxiliares ---------- */

function pathOf(items, id) {
  const out = []
  while (id) {
    const f = items.find((i) => i.id === id)
    if (!f) break
    out.unshift(f)
    id = f.parentId
  }
  return out
}

function Actions({ list }) {
  return (
    <span>
      {list.map(([label, fn], i) => (
        <span key={label}>
          {i > 0 && ' · '}
          <button className="link act" disabled={!fn}
            title={fn ? '' : 'Disponible en una próxima HU'} onClick={fn}>{label}</button>
        </span>
      ))}
    </span>
  )
}

function NameModal({ title, confirm, initial = '', onSubmit, onClose }) {
  const [name, setName] = useState(initial)
  const ok = name.trim().length > 0
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); ok && onSubmit(name.trim()) }}>
        <label>Nombre
          <input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" disabled={!ok}>{confirm}</button>
        </div>
      </form>
    </Modal>
  )
}

function FolderPicker({ title, confirm, folders, current, allowSame, onSubmit, onClose }) {
  const [dest, setDest] = useState(current)
  const options = [{ id: null, name: 'Inicio (raíz)' }, ...folders]
  return (
    <Modal title={title} onClose={onClose}>
      <div className="picker">
        {options.map((f) => (
          <label key={f.id ?? 'root'} className="pick">
            <input type="radio" checked={dest === f.id} onChange={() => setDest(f.id)} />
            {f.name}
          </label>
        ))}
      </div>
      <div className="modal-foot">
        <button className="btn" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" disabled={!allowSame && dest === current}
          onClick={() => onSubmit(dest)}>{confirm}</button>
      </div>
    </Modal>
  )
}

function Confirm({ text, confirm, danger, onConfirm, onClose }) {
  return (
    <Modal title="Confirmar" onClose={onClose}>
      <p>{text}</p>
      <div className="modal-foot">
        <button className="btn" onClick={onClose}>Cancelar</button>
        <button className={'btn btn-primary' + (danger ? ' danger' : '')} onClick={onConfirm}>{confirm}</button>
      </div>
    </Modal>
  )
}
