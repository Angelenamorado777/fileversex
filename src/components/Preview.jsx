import { useEffect, useState } from 'react'
import { getBlob } from '../lib/db'
import { fileKind } from '../lib/utils'
import Modal from './Modal'

export default function Preview({ item, onClose }) {
  const [url, setUrl] = useState(null)
  const [text, setText] = useState(null)
  const [html, setHtml] = useState(null)
  const kind = fileKind(item)

  useEffect(() => {
    let u
    getBlob(item.id).then(async (blob) => {
      if (!blob) return
      if (kind === 'Texto') setText(await blob.text())
      if (kind === 'Documento') {
        const mammoth = (await import('mammoth')).default
        setHtml((await mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() })).value)
      }
      u = URL.createObjectURL(blob)
      setUrl(u)
    })
    return () => u && URL.revokeObjectURL(u)
  }, [item.id, kind])

  let body = <p className="muted">Cargando…</p>
  if (url && kind === 'Documento' && html !== null)
    body = <div className="prev doc" dangerouslySetInnerHTML={{ __html: html }} />
  else if (url && kind !== 'Documento') {
    if (kind === 'Imagen') body = <img className="prev" src={url} alt={item.name} />
    else if (kind === 'Video') body = <video className="prev" src={url} controls />
    else if (kind === 'Audio') body = <audio src={url} controls style={{ width: '100%' }} />
    else if (kind === 'PDF') body = <iframe className="prev pdf" src={url} title={item.name} />
    else if (kind === 'Texto') body = <pre className="prev txt">{text}</pre>
    else body = <p className="muted">No hay previsualización para este tipo de archivo. Puedes descargarlo.</p>
  }
  return <Modal title={item.name} onClose={onClose} wide>{body}</Modal>
}
