import React, { useState } from 'react';
import ThemeToggle from './ThemeToggle.jsx';
import { API_BASE_URL } from '../config/api.js';

const API_URL = `${API_BASE_URL}/api/auth`;
const DEMO_CREDENTIALS = {
  name: 'Alex Student',
  email: 'alex@student.dev',
  password: 'Demo@1234',
};

const features = [
  {
    title: 'AI Skill Diagnostics',
    description: 'Know exactly where to focus next.',
    icon: (
      <>
        <path d="M12 3v2m0 14v2M5.64 5.64l1.42 1.42m9.88 9.88 1.42 1.42M3 12h2m14 0h2M5.64 18.36l1.42-1.42m9.88-9.88 1.42-1.42" />
        <circle cx="12" cy="12" r="4" />
      </>
    ),
  },
  {
    title: '90-Minute Micro-Proofs',
    description: 'Turn learning into evidence of your skills.',
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
  },
  {
    title: 'Dynamic Career Roadmap',
    description: 'Build momentum with a plan made for you.',
    icon: (
      <>
        <path d="M4 19V5m0 14h16" />
        <path d="m7 15 4-4 3 2 5-6" />
      </>
    ),
  },
];

function AuthPage({ onAuthSuccess, theme, onToggleTheme }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const requestAuth = async (endpoint, credentials) => {
    const response = await fetch(`${API_URL}/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const requestError = new Error(data.error || 'Unable to authenticate. Please try again.');
      requestError.status = response.status;
      throw requestError;
    }
    if (!data.token || !data.user) {
      throw new Error('The server returned an incomplete authentication response.');
    }

    onAuthSuccess({ token: data.token, user: data.user });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await requestAuth(mode, { name, email, password });
    } catch (requestError) {
      setError(requestError.message || 'Unable to authenticate. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError('');
    setLoading(true);
    setEmail(DEMO_CREDENTIALS.email);
    setPassword(DEMO_CREDENTIALS.password);
    try {
      await requestAuth('login', DEMO_CREDENTIALS);
    } catch (loginError) {
      if (loginError.status !== 401) {
        setError(loginError.message || 'Unable to sign in to the demo account.');
      } else {
        try {
          await requestAuth('register', DEMO_CREDENTIALS);
        } catch (registerError) {
          if (registerError.status === 409) {
            try {
              await requestAuth('login', DEMO_CREDENTIALS);
            } catch (retryError) {
              setError(retryError.message || 'Unable to sign in to the demo account.');
            }
          } else {
            setError(registerError.message || 'Unable to create the demo account.');
          }
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  return (
    <main className="relative grid min-h-screen bg-slate-950 text-slate-100 lg:grid-cols-12">
      <div className="absolute right-4 top-4 z-20 sm:right-6 sm:top-6">
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>
      <section className="relative overflow-hidden px-6 py-10 sm:px-10 lg:col-span-5 lg:px-14 lg:py-14">
        <div className="pointer-events-none absolute -left-28 top-24 h-72 w-72 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="relative mx-auto flex h-full max-w-xl flex-col justify-center">
          <a href="/" className="inline-flex w-fit items-center gap-3" aria-label="Gap-to-Proof AI home">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-inset ring-indigo-400/20">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-6 w-6" aria-hidden="true">
                <path d="M5 18V6h14M5 12h9m-3-3 3 3-3 3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="text-lg font-semibold tracking-tight">Gap-to-Proof AI</span>
          </a>

          <div className="mt-12 sm:mt-16">
            <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-indigo-300">
              Make your next move count
            </p>
            <h1 className="max-w-lg text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
              Turn Skill Gaps Into{' '}
              <span className="bg-gradient-to-r, from-indigo-300 to-emerald-300 bg-clip-text text-transparent">
                Verified Proof of Work
              </span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-slate-400">
              A clearer path from what you know today to the role you want tomorrow.
            </p>
          </div>

          <ul className="mt-9 space-y-5">
            {features.map((feature) => (
              <li key={feature.title} className="flex gap-4">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-300 ring-1 ring-inset ring-slate-800">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-5 w-5" aria-hidden="true">
                    {feature.icon}
                  </svg>
                </span>
                <span>
                  <span className="block font-medium text-slate-100">{feature.title}</span>
                  <span className="mt-1 block text-sm text-slate-400">{feature.description}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-10 max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl shadow-black/20">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-slate-400">Sample readiness</p>
                <p className="mt-1 text-2xl font-semibold">72<span className="text-base text-slate-400">%</span></p>
              </div>
              <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300">
                +12 this week
              </span>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-800">
              <div className="h-full w-[72%] rounded-full bg-gradient-to-r, from-indigo-500 to-emerald-400" />
            </div>
            <p className="mt-3 text-xs text-slate-500">A portfolio built on demonstrated skills.</p>
          </div>
        </div>
      </section>

      <section className="flex items-center justify-center border-t border-slate-800/80 bg-slate-950 px-5 py-10 sm:px-8 lg:col-span-7 lg:border-l lg:border-t-0 lg:px-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl shadow-black/40 sm:p-8">
          <div className="mb-7">
            <p className="text-sm font-medium text-indigo-300">Welcome to Gap-to-Proof</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">
              {mode === 'login' ? 'Sign in to your account' : 'Create your account'}
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              {mode === 'login'
                ? 'Pick up where your career journey left off.'
                : 'Start turning your learning into proof.'}
            </p>
          </div>

          <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-950 p-1" role="tablist" aria-label="Authentication mode">
            {[
              { key: 'login', label: 'Sign In' },
              { key: 'register', label: 'Create Account' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={mode === tab.key}
                onClick={() => switchMode(tab.key)}
                className={`rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  mode === tab.key
                    ? 'bg-slate-800 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {error && (
            <div role="alert" className="mb-5 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="mb-1.5 block text-sm font-medium text-slate-200">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500"
                  placeholder="Your name"
                />
              </div>
            )}
            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-sm font-medium text-slate-200">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500"
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-sm font-medium text-slate-200">
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={mode === 'register' ? 6 : undefined}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 pr-16 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500"
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute inset-y-0 right-3 text-xs font-medium text-slate-400 hover:text-slate-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center rounded-xl bg-indigo-500 px-4 py-3 font-semibold text-white transition hover:bg-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 focus:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-slate-800" />
            <span className="text-xs uppercase tracking-wider text-slate-500">or</span>
            <span className="h-px flex-1 bg-slate-800" />
          </div>
          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={loading}
            className="w-full rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-3 text-sm font-medium text-slate-200 transition hover:border-emerald-400/50 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Quick Demo Login
          </button>
          <p className="mt-4 text-center text-xs leading-5 text-slate-500">
            Demo account: alex@student.dev
          </p>
        </div>
      </section>
    </main>
  );
}

export default AuthPage;
