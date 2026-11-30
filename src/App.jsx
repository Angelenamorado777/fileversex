import { useState } from 'react'
import { currentUser, logout } from './lib/store'
import Auth from './components/Auth'
import Sidebar from './components/Sidebar'
import Files from './components/Files'
import Admin from './components/Admin'
import Download from './components/Download'

// Enlaces que llegan por correo: /?verify=TOKEN  o  /?reset=TOKEN
const params = new URLSearchParams(window.location.search)
const downloadToken = params.get('dl') // /?dl=TOKEN&k=CONTRASEÑA
const emailLink = { verify: params.get('verify'), reset: params.get('reset') }

export default function App() {
  const [user, setUser] = useState(currentUser)
  const [view, setView] = useState('files') // 'files' | 'trash'
  const [used, setUsed] = useState(0)

  // Enlace de descarga público: no requiere iniciar sesión
  if (downloadToken) return <Download token={downloadToken} presetPassword={params.get('k')} />

  if (!user) return <Auth onAuth={setUser} link={emailLink} />

  return (
    <div className="app">
      <Sidebar
        user={user}
        view={view}
        setView={setView}
        used={used}
        onLogout={() => { logout(); setUser(null); setView('files') }}
      />
      <main className="main">
        {user.role === 'admin'
          ? <Admin />
          : <Files key={user.id} user={user} view={view} onUsedChange={setUsed} />}
      </main>
    </div>
  )
}
