import Logo from './Logo'
import Avatar from './Avatar'
import { formatSize } from '../lib/utils'
import { PLAN_LIMIT } from '../lib/store'

// Secciones del wireframe. Las que aún no tienen HU quedan deshabilitadas.
const NAV = [
  { id: 'files', label: 'Mis archivos' },
  { id: 'trash', label: 'Papelera' },
  { id: 'chat', label: 'Chat', soon: true },
  { id: 'plans', label: 'Planes', soon: true },
  { id: 'stats', label: 'Estadísticas', soon: true },
  { id: 'reports', label: 'Reportes', soon: true },
  { id: 'profile', label: 'Mi perfil', soon: true },
]

export default function Sidebar({ user, view, setView, used, onLogout }) {
  const isAdmin = user.role === 'admin'
  const pct = Math.min(100, (used / PLAN_LIMIT) * 100)
  return (
    <aside className="sidebar">
      <Logo />
      <nav>
        {(isAdmin ? [{ id: 'files', label: 'Administración' }] : NAV).map((n) => (
          <button
            key={n.id}
            className={'nav-item' + (view === n.id ? ' active' : '')}
            disabled={n.soon}
            title={n.soon ? 'Próximamente' : ''}
            onClick={() => setView(n.id)}
          >
            {n.label}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        {!isAdmin && (
          <>
            <div className="plan-text">Plan Gratuito · {formatSize(used)} / 100 MB</div>
            <div className="bar"><div style={{ width: `${pct}%` }} /></div>
          </>
        )}
        <div className="user-row">
          <Avatar user={user} />
          <span className="user-name">{user.name}</span>
          <button className="link" onClick={onLogout}>Salir</button>
        </div>
      </div>
    </aside>
  )
}
