import { hashPassword, uid } from './utils'

const USERS = 'fvx_users'
const SESSION = 'fvx_session'
export const PLAN_LIMIT = 100 * 1024 * 1024 // Plan gratuito: 100 MB

const read = (k, d) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d }
}
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v))

const newToken = () =>
  [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('')
const RESET_TTL = 60 * 60 * 1000 // el enlace de restablecimiento dura 1 hora

const patchUser = (id, changes) =>
  write(USERS, read(USERS, []).map((u) => (u.id === id ? { ...u, ...changes } : u)))

/* ---------- HU-1: Registro (con confirmación por correo) ---------- */
// La cuenta se crea sin verificar y NO inicia sesión: primero hay que confirmar el correo.
export async function register({ name, email, password, description, photo }) {
  const users = read(USERS, [])
  email = email.trim().toLowerCase()
  if (users.some((u) => u.email === email))
    throw new Error('Ya existe una cuenta con ese correo.')
  const user = {
    id: uid(),
    name: name.trim(),
    email,
    password: await hashPassword(password),
    description: description.trim(),
    photo: photo || null,
    role: 'user',
    blocked: false,
    verified: false,
    verifyToken: newToken(),
    createdAt: Date.now(),
  }
  write(USERS, [...users, user])
  return user
}

// Si el correo no se pudo enviar, se deshace el registro para que pueda intentarlo de nuevo
export const removeUser = (id) => write(USERS, read(USERS, []).filter((u) => u.id !== id))

// Genera un token nuevo para reenviar el correo de confirmación
export function renewVerifyToken(email) {
  const user = read(USERS, []).find((u) => u.email === email.trim().toLowerCase())
  if (!user || user.verified !== false) return null
  const verifyToken = newToken()
  patchUser(user.id, { verifyToken })
  return { ...user, verifyToken }
}

export function verifyEmail(token) {
  const user = read(USERS, []).find((u) => u.verifyToken && u.verifyToken === token)
  if (!user) throw new Error('El enlace de confirmación no es válido o ya fue usado.')
  patchUser(user.id, { verified: true, verifyToken: null })
  return user
}

/* ---------- Recuperación de contraseña ---------- */
// Devuelve el usuario con su token, o null si el correo no existe (la UI no lo revela)
export function requestReset(email) {
  const user = read(USERS, []).find((u) => u.email === email.trim().toLowerCase())
  if (!user || user.role === 'admin') return null
  const changes = { resetToken: newToken(), resetExpires: Date.now() + RESET_TTL }
  patchUser(user.id, changes)
  return { ...user, ...changes }
}

export async function resetPassword(token, password) {
  const user = read(USERS, []).find((u) => u.resetToken && u.resetToken === token)
  if (!user || user.resetExpires < Date.now())
    throw new Error('El enlace de restablecimiento no es válido o ya expiró.')
  patchUser(user.id, {
    password: await hashPassword(password), resetToken: null, resetExpires: null,
    verified: true, // si llegó por el correo, también quedó comprobado
    verifyToken: null,
  })
}

/* ---------- HU-2: Inicio de sesión ---------- */
export async function login(email, password) {
  const users = read(USERS, [])
  const hash = await hashPassword(password)
  const user = users.find((u) => u.email === email.trim().toLowerCase())
  if (!user || user.password !== hash)
    throw new Error('Correo o contraseña incorrectos.')
  if (user.blocked) throw new Error('Tu cuenta ha sido bloqueada por el administrador.')
  if (user.verified === false) {
    const err = new Error('Debes confirmar tu correo antes de iniciar sesión. Revisa tu bandeja de entrada.')
    err.code = 'UNVERIFIED'
    throw err
  }
  write(SESSION, user.id)
  return user
}

export function currentUser() {
  const id = read(SESSION, null)
  const u = read(USERS, []).find((u) => u.id === id)
  return u && !u.blocked ? u : null
}

/* ---------- HU-5: Administrador ---------- */
export const ADMIN_EMAIL = 'admin@fileversex.com'
export const ADMIN_PASSWORD = 'admin123'

// Crea la cuenta de administrador la primera vez que se abre la app
export async function ensureAdmin() {
  const users = read(USERS, [])
  if (users.some((u) => u.role === 'admin')) return
  write(USERS, [...users, {
    id: uid(), name: 'Administrador', email: ADMIN_EMAIL,
    password: await hashPassword(ADMIN_PASSWORD),
    description: '', photo: null, role: 'admin', blocked: false, createdAt: Date.now(),
  }])
}

export const listUsers = () => read(USERS, [])

export function updateUser(id, changes) {
  write(USERS, read(USERS, []).map((u) => (u.id === id ? { ...u, ...changes } : u)))
}

export const hashForReset = hashPassword

export const logout = () => localStorage.removeItem(SESSION)

/* ---------- Archivos y carpetas (por usuario) ---------- */
export const loadItems = (userId) => read(`fvx_items_${userId}`, [])
export const saveItems = (userId, items) => write(`fvx_items_${userId}`, items)

/* ---------- HU-6: Enlaces de descarga ---------- */
// Un archivo o carpeta puede tener varios enlaces, cada uno con su contraseña y expiración.
const LINKS = 'fvx_links'
export const loadLinks = () => read(LINKS, [])
const saveLinks = (l) => write(LINKS, l)

export const linkStatus = (l) =>
  l.revokedAt ? 'revoked' : l.expiresAt && l.expiresAt < Date.now() ? 'expired' : 'active'

export const linksFor = (itemId) =>
  loadLinks().filter((l) => l.itemId === itemId).sort((a, b) => b.createdAt - a.createdAt)

export const findLinkByToken = (token) => loadLinks().find((l) => l.token === token)

export async function createLink({ ownerId, item, password, inUrl, expiresAt }) {
  const link = {
    id: uid(), token: newToken(), ownerId, itemId: item.id, itemType: item.type,
    itemName: item.name,
    passwordHash: password ? await hashPassword(password) : null,
    // solo se guarda en claro si el usuario decidió incluirla dentro del enlace
    passwordInUrl: password && inUrl ? password : null,
    expiresAt: expiresAt || null,
    createdAt: Date.now(), revokedAt: null, downloads: 0,
  }
  saveLinks([...loadLinks(), link])
  return link
}

export const revokeLink = (id) =>
  saveLinks(loadLinks().map((l) => (l.id === id && !l.revokedAt ? { ...l, revokedAt: Date.now() } : l)))

// Al eliminar definitivamente un archivo o carpeta se eliminan sus enlaces
export function deleteLinksOf(itemIds) {
  const ids = new Set(itemIds)
  saveLinks(loadLinks().filter((l) => !ids.has(l.itemId)))
}

export const registerDownload = (id) =>
  saveLinks(loadLinks().map((l) => (l.id === id ? { ...l, downloads: l.downloads + 1 } : l)))

export const checkLinkPassword = async (link, pw) =>
  !link.passwordHash || link.passwordHash === (await hashPassword(pw || ''))

export const linkUrl = (l) =>
  `${window.location.origin}/?dl=${l.token}` +
  (l.passwordInUrl ? `&k=${encodeURIComponent(l.passwordInUrl)}` : '')
