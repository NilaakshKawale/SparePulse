import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Database,
  Languages,
  Moon,
  Sun,
  Wrench,
} from 'lucide-react';
import { api, ApiError, type DemoAccountInfo, type PublicStats } from '../api/client';
import {
  TRANSLATIONS,
  translateNodeType,
  translateZone,
  type Language,
} from '../i18n/translations';
import type { AuthUser, IndustrialZone, NodeType } from '../types/spare';

interface AuthGateProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  lang,
  onChangeLang,
  theme,
  onToggleTheme,
  onAuthenticated,
}) => {
  const t = TRANSLATIONS[lang];
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [storeType, setStoreType] = useState<NodeType>('Factory Store');
  const [storeZone, setStoreZone] = useState<IndustrialZone>('Hingna MIDC');
  const [storePlot, setStorePlot] = useState('');
  const [storePhone, setStorePhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getPublicStats()
      .then((data) => {
        if (active) setStats(data);
      })
      .catch(() => {
        // Ignore preview stats errors until user submits
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await api.login(email, password);
        onAuthenticated(res.user);
      } else {
        const res = await api.register({
          email,
          password,
          name,
          storeName,
          storeType,
          storeZone,
          storePlot,
          storePhone,
        });
        onAuthenticated(res.user);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach SparePulse API server. Ensure the backend is running.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoSignIn = async (account: DemoAccountInfo) => {
    setEmail(account.email);
    setPassword(account.passwordHint);
    if (account.passwordHint.startsWith('(')) {
      setError('Password is configured via server environment variable.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.login(account.email, account.passwordHint);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4 sm:p-6 transition-colors">
      {/* Top-right Language & Theme Controls (flows above card on mobile, fixed top-right on desktop) */}
      <div className="w-full max-w-4xl flex items-center justify-end gap-2.5 mb-3 lg:mb-0 lg:w-auto lg:fixed lg:top-6 lg:right-6 z-20">
        <div
          className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 shadow-md"
          role="group"
          aria-label="Language selector"
        >
          <span className="px-2 text-slate-500 dark:text-slate-400 inline-flex items-center">
            <Languages className="h-4 w-4" />
          </span>
          <button
            type="button"
            onClick={() => onChangeLang('en')}
            className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
              lang === 'en'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => onChangeLang('mr')}
            className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
              lang === 'mr'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            मराठी
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? t.theme.toLight : t.theme.toDark}
          aria-label={theme === 'dark' ? t.theme.toLight : t.theme.toDark}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 shadow-md transition cursor-pointer"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="h-4 w-4 text-amber-400" />
              <span>{t.theme.light}</span>
            </>
          ) : (
            <>
              <Moon className="h-4 w-4 text-indigo-600" />
              <span>{t.theme.dark}</span>
            </>
          )}
        </button>
      </div>

      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        {/* Left panel: Brand & Live Network Status */}
        <div className="lg:col-span-2 bg-slate-900 dark:bg-slate-950/90 text-white p-6 sm:p-8 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-slate-800">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500 text-white">
                <Wrench className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight">{t.appName}</h1>
                <p className="text-[11px] text-slate-300">MIDC · MIHAN · Butibori</p>
              </div>
            </div>

            <div>
              <h2 className="text-xl font-bold leading-snug">{t.auth.title}</h2>
              <p className="text-sm text-slate-300 mt-2">{t.auth.subtitle}</p>
            </div>

            <div className="space-y-2.5 text-xs text-slate-200">
              <div className="flex items-center gap-2 rounded-xl bg-slate-800/80 px-3 py-2.5">
                <Database className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>
                  {stats
                    ? t.auth.networkStats(stats.nodes, stats.listings, stats.orders)
                    : lang === 'mr'
                      ? 'लाइव्ह स्टॉक · त्वरित अपडेट्स · स्थानिक नेटवर्क'
                      : 'Live Stock · Instant Updates · Local Network'}
                </span>
              </div>
            </div>
          </div>

          {stats && stats.demoAccounts.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                {t.auth.demoTitle}
              </div>
              <div className="space-y-1.5">
                {stats.demoAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDemoSignIn(acc)}
                    className="w-full text-left rounded-xl border border-slate-700 bg-slate-800/70 hover:bg-slate-800 px-3 py-2 transition cursor-pointer disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">
                        {acc.name}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                          acc.role === 'admin'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {acc.role === 'admin' ? t.auth.roleAdmin : t.auth.roleMember}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {acc.email}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right panel: Sign In / Register Form */}
        <div className="lg:col-span-3 p-6 sm:p-8 flex flex-col justify-center">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 mb-5 self-start">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg px-4 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.auth.tabSignIn}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-lg px-4 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                mode === 'register'
                  ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.auth.tabRegister}
            </button>
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/60 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:text-red-300">
              <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.auth.nameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.auth.storeNameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.auth.storeTypeLabel}
                    </label>
                    <select
                      value={storeType}
                      onChange={(e) => setStoreType(e.target.value as NodeType)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    >
                      <option value="Factory Store">
                        {translateNodeType(lang, 'Factory Store')}
                      </option>
                      <option value="Local Dealer">
                        {translateNodeType(lang, 'Local Dealer')}
                      </option>
                      <option value="Repair Shop">
                        {translateNodeType(lang, 'Repair Shop')}
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.auth.storeAreaLabel}
                    </label>
                    <select
                      value={storeZone}
                      onChange={(e) => setStoreZone(e.target.value as IndustrialZone)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    >
                      <option value="Hingna MIDC">
                        {translateZone(lang, 'Hingna MIDC')}
                      </option>
                      <option value="MIHAN SEZ">
                        {translateZone(lang, 'MIHAN SEZ')}
                      </option>
                      <option value="Butibori MIDC">
                        {translateZone(lang, 'Butibori MIDC')}
                      </option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.auth.storePlotLabel}
                    </label>
                    <input
                      type="text"
                      value={storePlot}
                      onChange={(e) => setStorePlot(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.auth.storePhoneLabel}
                    </label>
                    <input
                      type="text"
                      value={storePhone}
                      onChange={(e) => setStorePhone(e.target.value)}
                      placeholder="+91 98230 00000"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t.auth.emailLabel}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="store@factory.in"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t.auth.passwordLabel}
              </label>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition cursor-pointer mt-2"
            >
              <Building2 className="h-4 w-4" />
              {submitting
                ? t.auth.submitting
                : mode === 'login'
                  ? t.auth.submitSignIn
                  : t.auth.submitRegister}
            </button>
          </form>

          <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Quick Buyer Access (No Login)
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Enter your name to browse parts..."
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                disabled={!buyerName.trim()}
                onClick={() =>
                  onAuthenticated({
                    id: `buyer-${Date.now()}`,
                    email: '',
                    name: buyerName.trim(),
                    role: 'buyer',
                    tenantId: null,
                    tenantName: null,
                    privacyMode: false,
                  })
                }
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition cursor-pointer shrink-0"
              >
                Surf as Buyer
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
