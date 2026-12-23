import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

const en = {
  appName: 'RTGS Meeting Intelligence', org: 'Real Time Governance Society, Government of Andhra Pradesh',
  dashboard: 'Dashboard', submit: 'Submit Invitation', meetings: 'Meeting Register', attendees: 'Attendee Register',
  extraction: 'AI Extraction', pending: 'Pending Verification', mySubmissions: 'My Submissions', employees: 'Employee Management',
  bulkUpload: 'Bulk Employee Upload', access: 'Submission Access Control', reports: 'Reports & Excel Downloads',
  audit: 'Audit Logs', account: 'My Account', signIn: 'Sign in', signOut: 'Sign out', username: 'Username or email',
  password: 'Password', forgot: 'Forgot password?', search: 'Search', save: 'Save', approve: 'Approve', reject: 'Reject',
  requestCorrection: 'Request correction', status: 'Status', date: 'Date', loading: 'Loading…', noData: 'No records found.',
  total: 'Total', verified: 'Verified', pendingVerification: 'Pending verification', rejected: 'Rejected', today: 'Today',
  language: 'తెలుగు', next: 'Next', prev: 'Previous', download: 'Download', cancel: 'Cancel',
<<<<<<< HEAD
=======
  submitList: 'Submit Attendee List', allSubmissions: 'All Submissions', pendingApproval: 'Pending Approval', newMeeting: 'Create Meeting', menu: 'Menu', close: 'Close',
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
};
const te: typeof en = {
  appName: 'RTGS సమావేశ ఇంటెలిజెన్స్', org: 'రియల్ టైమ్ గవర్నెన్స్ సొసైటీ, ఆంధ్రప్రదేశ్ ప్రభుత్వం',
  dashboard: 'డాష్‌బోర్డ్', submit: 'ఆహ్వానాన్ని సమర్పించండి', meetings: 'సమావేశ రిజిస్టర్', attendees: 'హాజరీల రిజిస్టర్',
  extraction: 'AI సమాచార సేకరణ', pending: 'ధృవీకరణ పెండింగ్', mySubmissions: 'నా సమర్పణలు', employees: 'ఉద్యోగుల నిర్వహణ',
  bulkUpload: 'ఉద్యోగుల బల్క్ అప్‌లోడ్', access: 'సమర్పణ అనుమతుల నియంత్రణ', reports: 'నివేదికలు & Excel డౌన్‌లోడ్‌లు',
  audit: 'ఆడిట్ లాగ్‌లు', account: 'నా ఖాతా', signIn: 'సైన్ ఇన్', signOut: 'సైన్ అవుట్', username: 'వినియోగదారు పేరు లేదా ఇమెయిల్',
  password: 'పాస్‌వర్డ్', forgot: 'పాస్‌వర్డ్ మర్చిపోయారా?', search: 'వెతకండి', save: 'సేవ్ చేయండి', approve: 'ఆమోదించండి', reject: 'తిరస్కరించండి',
  requestCorrection: 'సవరణ కోరండి', status: 'స్థితి', date: 'తేదీ', loading: 'లోడ్ అవుతోంది…', noData: 'రికార్డులు లేవు.',
  total: 'మొత్తం', verified: 'ధృవీకరించినవి', pendingVerification: 'ధృవీకరణ పెండింగ్', rejected: 'తిరస్కరించినవి', today: 'ఈరోజు',
  language: 'English', next: 'తదుపరి', prev: 'మునుపటి', download: 'డౌన్‌లోడ్', cancel: 'రద్దు',
<<<<<<< HEAD
=======
  submitList: 'హాజరీల జాబితా సమర్పించండి', allSubmissions: 'అన్ని సమర్పణలు', pendingApproval: 'ఆమోదం పెండింగ్', newMeeting: 'సమావేశాన్ని సృష్టించండి', menu: 'మెనూ', close: 'మూసివేయి',
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
};

export type Key = keyof typeof en;
type Lang = 'en' | 'te';
interface Ctx { lang: Lang; toggle: () => void; t: (k: Key) => string }
const I18n = createContext<Ctx>({ lang: 'en', toggle: () => undefined, t: (k) => en[k] });

export function I18nProvider({ children }: { children: ReactNode }): JSX.Element {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('rtgs_lang') === 'te' ? 'te' : 'en'));
  const value = useMemo<Ctx>(
    () => ({
      lang,
      toggle: () => setLang((l) => { const n = l === 'en' ? 'te' : 'en'; localStorage.setItem('rtgs_lang', n); document.documentElement.lang = n; return n; }),
      t: (k) => (lang === 'te' ? te[k] : en[k]),
    }),
    [lang],
  );
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}
export const useI18n = (): Ctx => useContext(I18n);
