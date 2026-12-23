<<<<<<< HEAD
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
=======
import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import logo from './assets/rtgs-logo.png';
import { useI18n, type Key } from './i18n';
import Access from './pages/Access';
import Account from './pages/Account';
import Attendees from './pages/Attendees';
import Audit from './pages/Audit';
import Dashboard from './pages/Dashboard';
import Employees from './pages/Employees';
import Login, { ResetPassword } from './pages/Login';
import { MeetingDetail, MeetingForm, Meetings } from './pages/Meetings';
import Reports from './pages/Reports';
import Submission from './pages/Submission';
import Submissions from './pages/Submissions';
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
import Submit from './pages/Submit';

interface NavItem { to: string; label: Key; show: boolean }

<<<<<<< HEAD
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
=======
function NavList({ items, onPick }: { items: NavItem[]; onPick?: () => void }): JSX.Element {
  const { t } = useI18n();
  const loc = useLocation();
  const here = `${loc.pathname}${loc.search}`;
  const active = (to: string): boolean => (to.includes('?') ? here === to : to === '/' ? loc.pathname === '/' : loc.pathname === to && !loc.search);
  return (
    <nav className="flex flex-col gap-1 px-2 pb-4" aria-label="Main">
      {items.filter((i) => i.show).map((i) => (
        <NavLink key={i.to} to={i.to} onClick={onPick} className={`rounded-md px-3 py-3 text-sm md:py-2 ${active(i.to) ? 'bg-white/20 font-semibold' : 'hover:bg-white/10'}`}>{t(i.label)}</NavLink>
      ))}
    </nav>
  );
}

function Layout(): JSX.Element {
  const { user, perms, isReviewer, logout } = useAuth();
  const { t, toggle } = useI18n();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const loc = useLocation();

  useEffect(() => setOpen(false), [loc.pathname, loc.search]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  const admin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
  const approver = user?.role === 'SUPER_ADMIN';
  const items: NavItem[] = [
    { to: '/', label: 'dashboard', show: true },
    { to: '/submit', label: 'submitList', show: Boolean(perms.SUBMIT_INVITATIONS) },
    { to: '/submissions', label: isReviewer ? 'allSubmissions' : 'mySubmissions', show: true },
    { to: '/submissions?status=PENDING_VERIFICATION', label: 'pendingApproval', show: approver },
    { to: '/meetings', label: 'meetings', show: true },
    { to: '/meetings/new', label: 'newMeeting', show: admin },
    { to: '/attendees', label: 'attendees', show: true },
    { to: '/employees', label: 'employees', show: admin },
    { to: '/access', label: 'access', show: admin },
    { to: '/reports', label: 'reports', show: admin || (user?.role === 'MANAGER' && Boolean(perms.DOWNLOAD_REPORTS)) },
    { to: '/audit', label: 'audit', show: user?.role === 'SUPER_ADMIN' },
    { to: '/account', label: 'account', show: true },
  ];
  const brand = (
    <div className="flex items-center gap-3 px-4 py-4">
      <img src={logo} alt="RTGS" className="h-10 w-10 rounded-md bg-white p-0.5" />
      <div className="text-sm font-semibold leading-tight">{t('appName')}</div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar (collapsible) */}
      <aside className={`no-print hidden shrink-0 overflow-y-auto bg-brand-dark text-white transition-all md:block ${collapsed ? 'md:w-0' : 'md:w-64'}`}>
        <div className="w-64">{brand}<NavList items={items} /></div>
      </aside>

      {/* Mobile slide-out drawer */}
      {open && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label={t('menu')}>
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-0 flex h-full w-72 max-w-[85%] flex-col overflow-y-auto bg-brand-dark text-white shadow-xl">
            <div className="flex items-center justify-between pr-2">{brand}<button className="btn-ghost h-11 w-11 !px-0 text-slate-800" onClick={() => setOpen(false)} aria-label={t('close')}>✕</button></div>
            <NavList items={items} onPick={() => setOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center gap-2 border-b bg-white px-3 py-2">
          <button className="btn-ghost h-11 w-11 !px-0 md:hidden" onClick={() => setOpen(true)} aria-label={t('menu')} aria-expanded={open}>☰</button>
          <button className="btn-ghost hidden h-10 w-10 !px-0 md:inline-flex" onClick={() => setCollapsed(!collapsed)} aria-label="Toggle sidebar">☰</button>
          <span className="hidden truncate text-sm text-slate-500 lg:block">{t('org')}</span>
          <div className="ml-auto flex items-center gap-2">
            <button className="btn-ghost" onClick={toggle} aria-label="Change language">{t('language')}</button>
            <span className="hidden max-w-[10rem] truncate text-sm text-slate-700 sm:block">{user?.name}</span>
            <button className="btn-ghost" onClick={() => void logout()}>{t('signOut')}</button>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-3 sm:p-4 md:p-6">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/submit" element={<Submit />} />
            <Route path="/submissions" element={<Submissions />} />
            <Route path="/submissions/:id" element={<Submission />} />
            <Route path="/meetings" element={<Meetings />} />
            <Route path="/meetings/new" element={admin ? <MeetingForm /> : <Navigate to="/meetings" />} />
            <Route path="/meetings/:id" element={<MeetingDetail />} />
            <Route path="/meetings/:id/edit" element={admin ? <MeetingForm /> : <Navigate to="/meetings" />} />
            <Route path="/attendees" element={<Attendees />} />
            <Route path="/employees" element={admin ? <Employees /> : <Navigate to="/" />} />
            <Route path="/access" element={admin ? <Access /> : <Navigate to="/" />} />
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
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
