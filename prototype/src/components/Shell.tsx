import { motion } from 'framer-motion'
import { BrandMark } from './BrandMark'
import {
  IconClock,
  IconHoliday,
  IconLeave,
  IconOverview,
  IconPeople,
  IconReport,
} from './Icons'

export type AdminTab =
  | 'Overview'
  | 'People'
  | 'Attendance'
  | 'Leave'
  | 'Holidays'
  | 'Payroll'
  | 'Sites'
  | 'Reports'

export type EmployeeTab = 'Home' | 'Attendance' | 'Leave' | 'Holidays' | 'Payslips' | 'Account'

const adminNav: { label: AdminTab; icon: typeof IconOverview }[] = [
  { label: 'Overview', icon: IconOverview },
  { label: 'People', icon: IconPeople },
  { label: 'Attendance', icon: IconClock },
  { label: 'Leave', icon: IconLeave },
  { label: 'Holidays', icon: IconHoliday },
  // Payroll & Sites hidden for now
  { label: 'Reports', icon: IconReport },
]

const employeeNav: { label: EmployeeTab; icon: typeof IconOverview }[] = [
  { label: 'Home', icon: IconOverview },
  { label: 'Attendance', icon: IconClock },
  { label: 'Leave', icon: IconLeave },
  { label: 'Holidays', icon: IconHoliday },
  // Payslips hidden for now
  { label: 'Account', icon: IconPeople },
]

export function Shell({
  role,
  name,
  active,
  onNavigate,
  onLogout,
  children,
}: {
  role: 'admin' | 'employee'
  name: string
  active: string
  onNavigate: (tab: string) => void
  onLogout?: () => void
  children: React.ReactNode
}) {
  const nav = role === 'admin' ? adminNav : employeeNav
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="side-brand">
          <BrandMark height={40} />
          <div className="brand-word">
            <span>HRMS</span>
          </div>
        </div>

        <nav className="nav">
          <div className="nav-label">{role === 'admin' ? 'Workspace' : 'My desk'}</div>
          {nav.map((item, i) => {
            const Icon = item.icon
            const isActive = active === item.label
            return (
              <motion.button
                key={item.label}
                type="button"
                className={`nav-item${isActive ? ' active' : ''}`}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.04 * i, duration: 0.3 }}
                whileHover={{ x: 2 }}
                onClick={() => onNavigate(item.label)}
              >
                <Icon />
                {item.label}
              </motion.button>
            )
          })}
        </nav>

        <div className="side-foot">
          <div className="side-user">
            <div className="avatar">{initials}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="name">{name}</div>
              <div className="role">{role === 'admin' ? 'Administrator' : 'Employee'}</div>
            </div>
          </div>
          {onLogout && (
            <button type="button" className="btn-ghost logout-btn" onClick={onLogout}>
              Sign out
            </button>
          )}
        </div>
      </aside>

      <main className="main">{children}</main>
    </div>
  )
}
