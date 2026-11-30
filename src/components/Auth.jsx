import { useEffect, useRef, useState } from 'react'
import {
  login, register, removeUser, renewVerifyToken, verifyEmail, requestReset, resetPassword,
} from '../lib/store'
import { sendEmail } from '../lib/api'
import { imageToDataUrl } from '../lib/utils'
import Logo from './Logo'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const TITLES = {
  login: ['Iniciar sesión', 'Accede a tu espacio de archivos.'],
  register: ['Crear cuenta', 'Regístrate para gestionar tus archivos.'],
  forgot: ['Recuperar contraseña', 'Te enviaremos un enlace para restablecerla.'],
  reset: ['Nueva contraseña', 'Elige una contraseña nueva para tu cuenta.'],
}

// link: { verify?: token, reset?: token } leído de la URL (enlaces enviados por correo)
export default function Auth({ onAuth, link = {} }) {
  const [mode, setMode] = useState(link.reset ? 'reset' : 'login')
  const [form, setForm] = useState({
    name: '', email: '', password: '', confirm: '', description: '', photo: null,
  })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [unverified, setUnverified] = useState(false)
  const [loading, setLoading] = useState(false)
  const verified = useRef(false)

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const go = (m) => { setMode(m); setError(''); setNotice(''); setUnverified(false) }

  // Enlace de confirmación de cuenta recibido por correo
  useEffect(() => {
    if (!link.verify || verified.current) return
    verified.current = true
    try {
      verifyEmail(link.verify)
      setNotice('¡Correo confirmado! Ya puedes iniciar sesión.')
    } catch (err) { setError(err.message) }
    window.history.replaceState({}, '', '/')
  }, [link.verify])

  const onPhoto = async (e) => {
    const f = e.target.files[0]
    if (!f) return
    try { setForm({ ...form, photo: await imageToDataUrl(f) }) }
    catch { setError('No se pudo leer la imagen.') }
  }

  const resend = async () => {
    setError(''); setNotice(''); setLoading(true)
    try {
      const u = renewVerifyToken(form.email)
      if (!u) throw new Error('Esta cuenta ya está confirmada.')
      await sendEmail('verify', u, u.verifyToken)
      setUnverified(false)
      setNotice('Te enviamos de nuevo el correo de confirmación.')
    } catch (err) { setError(err.message) }
    finally { setLoading(false) }
  }

  const submit = async (e) => {
    e.preventDefault()
    setError(''); setNotice(''); setUnverified(false)

    if (mode !== 'reset' && !EMAIL_RE.test(form.email)) return setError('Ingresa un correo válido.')
    if (mode === 'register' && form.name.trim().length < 2) return setError('Ingresa tu nombre.')
    if (mode === 'register' || mode === 'reset') {
      if (form.password.length < 6)
        return setError('La contraseña debe tener al menos 6 caracteres.')
      if (form.password !== form.confirm) return setError('Las contraseñas no coinciden.')
    }

    setLoading(true)
    try {
      if (mode === 'login') {
        onAuth(await login(form.email, form.password))
      } else if (mode === 'register') {
        const user = await register(form)
        try {
          await sendEmail('verify', user, user.verifyToken)
        } catch (err) {
          removeUser(user.id) // sin correo no hay cuenta: así puede reintentar
          throw err
        }
        go('login')
        setNotice(`Cuenta creada. Enviamos un correo de confirmación a ${user.email}. Confírmalo para poder entrar.`)
      } else if (mode === 'forgot') {
        const user = requestReset(form.email)
        // Los usuarios viven en este navegador (sin backend), así que aquí sí se avisa si no existe
        if (!user) throw new Error('No hay ninguna cuenta registrada con ese correo en este navegador.')
        await sendEmail('reset', user, user.resetToken)
        go('login')
        setNotice(`Te enviamos un enlace para restablecer tu contraseña a ${user.email}. Revisa también spam.`)
      } else if (mode === 'reset') {
        await resetPassword(link.reset, form.password)
        window.history.replaceState({}, '', '/')
        go('login')
        setNotice('Contraseña actualizada. Ya puedes iniciar sesión.')
      }
    } catch (err) {
      setError(err.message)
      if (err.code === 'UNVERIFIED') setUnverified(true)
    } finally {
      setLoading(false)
    }
  }

  const [title, subtitle] = TITLES[mode]
  const needsEmail = mode !== 'reset'
  const needsPass = mode !== 'forgot'
  const confirmPass = mode === 'register' || mode === 'reset'

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit} noValidate>
        <Logo />
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>

        {mode === 'register' && (
          <>
            <div className="photo-pick">
              {form.photo ? <img className="avatar" src={form.photo} alt="" style={{ width: 56, height: 56 }} />
                          : <span className="avatar" style={{ width: 56, height: 56 }} />}
              <label className="btn btn-sm">
                Foto de perfil
                <input type="file" accept="image/*" hidden onChange={onPhoto} />
              </label>
            </div>
            <label>Nombre
              <input value={form.name} onChange={set('name')} autoComplete="name" />
            </label>
          </>
        )}

        {needsEmail && (
          <label>Correo electrónico
            <input type="email" value={form.email} onChange={set('email')} autoComplete="email" />
          </label>
        )}
        {needsPass && (
          <label>{mode === 'reset' ? 'Nueva contraseña' : 'Contraseña'}
            <input type="password" value={form.password} onChange={set('password')}
                   autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </label>
        )}
        {confirmPass && (
          <label>Confirmar contraseña
            <input type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" />
          </label>
        )}
        {mode === 'register' && (
          <label>Descripción personal (opcional)
            <textarea rows={2} maxLength={160} value={form.description} onChange={set('description')} />
          </label>
        )}

        {notice && <div className="toast">{notice}</div>}
        {error && <div className="error">{error}</div>}
        {unverified && (
          <button type="button" className="btn btn-sm" disabled={loading} onClick={resend}
                  style={{ marginBottom: 12 }}>
            Reenviar correo de confirmación
          </button>
        )}

        <button className="btn btn-primary" disabled={loading}>
          {loading ? 'Procesando…' : { login: 'Entrar', register: 'Registrarme', forgot: 'Enviar enlace', reset: 'Guardar contraseña' }[mode]}
        </button>

        {mode === 'login' && (
          <>
            <button type="button" className="link" onClick={() => go('forgot')}>¿Olvidaste tu contraseña?</button>
            <button type="button" className="link" onClick={() => go('register')}>¿No tienes cuenta? Regístrate</button>
          </>
        )}
        {mode === 'register' && (
          <button type="button" className="link" onClick={() => go('login')}>¿Ya tienes cuenta? Inicia sesión</button>
        )}
        {(mode === 'forgot' || mode === 'reset') && (
          <button type="button" className="link" onClick={() => go('login')}>Volver a iniciar sesión</button>
        )}
      </form>
    </div>
  )
}
