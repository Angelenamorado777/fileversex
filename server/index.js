// API de correo de FileVerseX: envía el correo de confirmación de cuenta
// y el de restablecimiento de contraseña usando SMTP (nodemailer).
// Configuración en .env (ver .env.example).
import express from 'express'
import nodemailer from 'nodemailer'

const {
  PORT = 3001,
  APP_URL = 'http://localhost:5173',
  SMTP_HOST, SMTP_PORT = 587, SMTP_USER, SMTP_PASS,
  MAIL_FROM,
  MAIL_DRY_RUN, // "true" = no envía, solo imprime el enlace en la consola (para pruebas)
} = process.env

const dryRun = MAIL_DRY_RUN === 'true'
const transporter = !dryRun && SMTP_HOST
  ? nodemailer.createTransport({
      host: SMTP_HOST, port: Number(SMTP_PORT), secure: Number(SMTP_PORT) === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    })
  : null

// Explica en español la causa más común según el error que devuelve el SMTP
const hint = (err) => {
  const m = `${err.code || ''} ${err.responseCode || ''} ${err.message}`
  if (/EAUTH|535|534|Invalid login|Username and Password/i.test(m))
    return 'Usuario o contraseña SMTP incorrectos. En Gmail debes usar una "contraseña de aplicación" (16 letras, requiere verificación en 2 pasos), NO tu contraseña normal.'
  if (/ECONNREFUSED|ETIMEDOUT|ENOTFOUND|ESOCKET|ECONNECTION/i.test(m))
    return 'No se pudo conectar al servidor SMTP. Revisa SMTP_HOST y SMTP_PORT (587 para Gmail) y que tu red/antivirus no bloquee el puerto.'
  if (/EENVELOPE|550|553/i.test(m))
    return 'El servidor rechazó el remitente o el destinatario. Revisa MAIL_FROM (debe ser tu mismo correo) y el correo de destino.'
  return 'Revisa la configuración SMTP en .env.'
}

if (transporter) {
  transporter.verify()
    .then(() => console.log('✔ SMTP listo: se pueden enviar correos.'))
    .catch((err) => console.error(`✖ SMTP no funciona (${err.code || err.responseCode || 'error'}): ${err.message}\n  → ${hint(err)}`))
} else if (!dryRun) {
  console.error('✖ Falta configurar SMTP_HOST / SMTP_USER / SMTP_PASS en el archivo .env (copia .env.example como .env).')
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

const TEMPLATES = {
  verify: {
    subject: 'Confirma tu cuenta de FileVerseX',
    intro: 'Gracias por registrarte en FileVerseX. Confirma tu correo para activar tu cuenta.',
    button: 'Confirmar mi cuenta',
    note: 'Si no creaste esta cuenta, ignora este mensaje.',
  },
  reset: {
    subject: 'Restablece tu contraseña de FileVerseX',
    intro: 'Recibimos una solicitud para restablecer tu contraseña. El enlace es válido por 1 hora.',
    button: 'Restablecer contraseña',
    note: 'Si no lo solicitaste, ignora este mensaje: tu contraseña no cambiará.',
  },
}

const html = (t, name, link) => `
<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#222">
  <h2>FileVerseX</h2>
  <p>Hola ${esc(name)},</p>
  <p>${t.intro}</p>
  <p><a href="${esc(link)}" style="display:inline-block;background:#3b3b98;color:#fff;padding:10px 18px;border-radius:4px;text-decoration:none">${t.button}</a></p>
  <p style="font-size:12px;color:#666">Si el botón no funciona, copia este enlace en tu navegador:<br>${esc(link)}</p>
  <p style="font-size:12px;color:#666">${t.note}</p>
</div>`

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const lastSent = new Map() // evita que se use la API para spamear a un mismo correo

const app = express()
app.use(express.json({ limit: '10kb' }))

app.post('/api/send-email', async (req, res) => {
  const { type, to, name, link } = req.body || {}
  const t = TEMPLATES[type]
  if (!t) return res.status(400).json({ error: 'Tipo de correo no válido.' })
  if (!EMAIL_RE.test(to || '')) return res.status(400).json({ error: 'Correo no válido.' })
  // El enlace debe apuntar a esta aplicación (evita usar la API para enviar enlaces ajenos)
  if (typeof link !== 'string' || !link.startsWith(APP_URL + '/'))
    return res.status(400).json({ error: 'Enlace no permitido.' })

  const key = `${type}:${to}`
  if (Date.now() - (lastSent.get(key) || 0) < 30_000)
    return res.status(429).json({ error: 'Espera unos segundos antes de pedir otro correo.' })

  if (dryRun) {
    console.log(`[DRY RUN] ${type} → ${to}\n  ${link}`)
    lastSent.set(key, Date.now())
    return res.json({ ok: true, dryRun: true })
  }
  if (!transporter)
    return res.status(500).json({ error: 'El servidor de correo no está configurado (revisa el archivo .env).' })

  try {
    await transporter.sendMail({
      from: MAIL_FROM || SMTP_USER, to, subject: t.subject,
      text: `${t.intro}\n\n${link}\n\n${t.note}`,
      html: html(t, name || '', link),
    })
    lastSent.set(key, Date.now())
    res.json({ ok: true })
  } catch (err) {
    console.error(`Error enviando correo (${err.code || err.responseCode || 'error'}): ${err.message}\n  → ${hint(err)}`)
    res.status(502).json({ error: `No se pudo enviar el correo. ${hint(err)}` })
  }
})

app.listen(PORT, () => console.log(`API de correo en http://localhost:${PORT}`))
