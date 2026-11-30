// Guarda el contenido real de los archivos (Blob) en IndexedDB.
// Los datos (nombre, carpeta, etc.) se guardan en localStorage (ver store.js).
const DB = 'fileversex'
const STORE = 'blobs'

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run(mode, fn) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(req?.result)
    tx.onerror = () => reject(tx.error)
  })
}

export const putBlob = (key, blob) => run('readwrite', (s) => s.put(blob, key))
export const getBlob = (key) => run('readonly', (s) => s.get(key))
export const delBlob = (key) => run('readwrite', (s) => s.delete(key))
