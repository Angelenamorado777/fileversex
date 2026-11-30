// Cliente de la API de correo (server/index.js). type: 'verify' | 'reset'
export async function sendEmail(type, user, token) {
  const param = type === 'verify' ? 'verify' : 'reset'
  const link = `${window.location.origin}/?${param}=${token}`
  let res
  try {
    res = await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, to: user.email, name: user.name, link }),
    })
  } catch {
    throw new Error('No se pudo conectar con el servidor de correo. ¿Está corriendo "npm run dev"?')
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || 'No se pudo enviar el correo.')
  }
}
