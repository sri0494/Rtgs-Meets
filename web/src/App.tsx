import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { useI18n, type Key } from './i18n';
import logo from './assets/rtgs-logo.png';
import Access from './pages/Access';
import Account from './pages/Account';
import Audit from './pages/Audit';
import Dashboard from './pages/Dashboard';
import Employees from './pages/Employees';
import Intakes from './pages/Intakes';
import Login, { ResetPassword } from './pages/Login';
import { MeetingDetail, Meetings, Attendees } from './pages/Registers';
import Reports from './pages/Reports';
import Review from './pages/Review';
import Submit from './pages/Submit';

interface NavItem { to: string; label: Key; show: boolean }

function Layout(): JSX.Element {
  const { user, perms, isReviewer, logout } = useAuth();
  const { t, toggle, lang } = useI18n();
  const items: NavItem[] = [
    { to: '/', label: 'dashboard', show: true },
    { to: '/submit', label: 'submit', show: Boolean(perms.SUBMIT_INVITATIONS) },
    { to: '/meetings', label: 'meetings', show: true },
    { to: '/attendees', label: 'attendees', show: true },
    { to: '/intakes?status=SUBMITTED', label: 'extraction', show: isReviewer },
    { to: '/intakes?status=PENDING_VERIFICATION', label: 'pending', show: isReviewer },
    { to: '/intakes', label: 'mySubmissions', show: !isReviewer },
    { to: '/employees', label: 'employees', show: isReviewer },
    { to: '/employees?tab=import', label: 'bulkUpload', show: isReviewer },
    { to: '/access', label: 'access', show: isReviewer },
    { to: '/reports', label: 'reports', show: isReviewer || Boolean(perms.DOWNLOAD_REPORTS) },
    { to: '/audit', label: 'audit', show: user?.role === 'SUPER_ADMIN' },
    { to: '/account', label: 'account', show: true },
  ];
  const loc = useLocation();
  const active = (to: string): boolean => `${loc.pathname}${loc.search}` === to || (!to.includes('?') && to !== '/' && loc.pathname.startsWith(to) && !loc.search) || (to === '/' && loc.pathname === '/');

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="no-print w-full shrink-0 bg-brand-dark text-white md:w-64">
        <div className="flex items-center gap-3 px-4 py-4">
          <img src={logo} alt="RTGS" className="h-10 w-10 rounded-md bg-white p-0.5" />
          <div className="text-sm font-semibold leading-tight">{t('appName')}</div>
        </div>
        <nav className="flex flex-row flex-wrap gap-1 px-2 pb-3 md:flex-col md:flex-nowrap">
          {items.filter((i) => i.show).map((i) => (
            <NavLink key={i.to} to={i.to} className={`rounded-md px-3 py-2 text-sm ${active(i.to) ? 'bg-white/20 font-semibold' : 'hover:bg-white/10'}`}>
              {t(i.label)}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex items-center justify-between border-b bg-white px-4 py-2 text-sm">
          <span className="hidden text-slate-500 md:block">{t('org')}</span>
          <div className="ml-auto flex items-center gap-3">
            <button className="btn-ghost" onClick={toggle} aria-label="Change language">{t('language')}</button>
            <span className="text-slate-700">{user?.name}</span>
            <button className="btn-ghost" onClick={() => void logout()}>{t('signOut')}</button>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/submit" element={<Submit />} />
            <Route path="/meetings" element={<Meetings />} />
            <Route path="/meetings/:id" element={<MeetingDetail />} />
            <Route path="/attendees" element={<Attendees />} />
            <Route path="/intakes" element={<Intakes />} />
            <Route path="/intakes/:id" element={<Review />} />
            <Route path="/employees" element={isReviewer ? <Employees /> : <Navigate to="/" />} />
            <Route path="/access" element={isReviewer ? <Access /> : <Navigate to="/" />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/audit" element={user?.role === 'SUPER_ADMIN' ? <Audit /> : <Navigate to="/" />} />
            <Route path="/account" element={<Account />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App(): JSX.Element {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  if (loading) return <div className="p-10 text-center text-slate-500">{t('loading')}</div>;
  return (
    <Routes>
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="*" element={user ? <Layout /> : <Login />} />
    </Routes>
  );
}
