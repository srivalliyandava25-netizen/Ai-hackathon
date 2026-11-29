import React, { useEffect, useState } from 'react';
import OnboardingPage from './components/OnboardingPage.jsx';
import AssessGapsPage from './components/AssessGapsPage.jsx';
import RoadmapPage from './components/RoadmapPage.jsx';
import TrackerPage from './components/TrackerPage.jsx';
import AuthPage from './components/AuthPage.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import { API_BASE_URL } from './config/api.js';

async function fetchCareerPlan(userId, token) {
  const response = await fetch(`${API_BASE_URL}/api/career/${userId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 404) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Failed to load your career plan.');
  return data;
}

function App() {
  const [user, setUser] = useState(null);
  const [authLoading] = useState(false);
  const [planData, setPlanData] = useState(null);
  const [activeStep, setActiveStep] = useState(1);
  const [apiOnline, setApiOnline] = useState(null);
  const [theme, setTheme] = useState(() => (
    localStorage.getItem('gapToProofTheme') === 'dark' ? 'dark' : 'light'
  ));

  useEffect(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('user');
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('gapToProofTheme', theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    const checkApi = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/health`);
        if (active) setApiOnline(response.ok);
      } catch {
        if (active) setApiOnline(false);
      }
    };
    checkApi();
    const intervalId = window.setInterval(checkApi, 30000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const handleAuthSuccess = ({ token, user: authenticatedUser }) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(authenticatedUser));
    setUser(authenticatedUser);
    setPlanData(null);
    setActiveStep(1);
    fetchCareerPlan(authenticatedUser.id, token)
      .then((savedPlan) => {
        if (localStorage.getItem('token') === token) setPlanData(savedPlan);
      })
      .catch((error) => console.error('Failed to load career plan:', error));
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('user');
    setUser(null);
    setPlanData(null);
    setActiveStep(1);
  };

  const handleOnboardingSubmit = (analysis) => {
    setPlanData(analysis);
    setActiveStep(2);
  };

  const handleProofEvaluated = (evaluation) => {
    setPlanData((previous) => ({
      ...previous,
      readinessScore: evaluation.readinessScore,
      skillGaps: evaluation.skillGaps,
      proofSubmissions: evaluation.proofSubmissions,
    }));
  };

  const steps = [
    { id: 1, label: 'Profile' },
    { id: 2, label: 'Skill Gaps' },
    { id: 3, label: 'Roadmap & Proof' },
    { id: 4, label: 'Tracker' },
  ];

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        <div className="flex flex-col items-center gap-4" role="status" aria-live="polite">
          <span className="h-9 w-9 animate-spin rounded-full border-2 border-indigo-400 border-r-transparent" />
          <span className="text-sm">Checking your session...</span>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <AuthPage
        onAuthSuccess={handleAuthSuccess}
        theme={theme}
        onToggleTheme={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
      />
    );
  }

  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex shrink-0 items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-inset ring-indigo-400/20">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
                  <path d="M5 18V6h14M5 12h9m-3-3 3 3-3 3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <div>
                <p className="font-semibold tracking-tight">Gap-to-Proof AI</p>
                <p className="hidden text-xs text-slate-500 sm:block">Career readiness workspace</p>
              </div>
            </div>
            <div className="lg:hidden">
              <ApiStatus online={apiOnline} />
            </div>
          </div>

          <nav aria-label="Progress" className="-mx-1 overflow-x-auto pb-1 lg:mx-0 lg:flex-1 lg:px-5 lg:pb-0">
            <ol className="flex min-w-max items-center justify-center gap-1">
              {steps.map((step) => {
                const active = step.id === activeStep;
                const complete = step.id < activeStep;
                const available = step.id <= activeStep ||
                  (step.id === 2 && Boolean(planData)) ||
                  ((step.id === 3 || step.id === 4) && Boolean(planData?.roadmap?.length));
                return (
                  <li key={step.id}>
                    <button
                      type="button"
                      disabled={!available}
                      onClick={() => setActiveStep(step.id)}
                      aria-current={active ? 'step' : undefined}
                      className={`flex items-center gap-2 rounded-full px-3 py-2 text-xs font-medium transition sm:px-4 sm:text-sm ${
                        active
                          ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/40'
                          : complete
                            ? 'bg-slate-800 text-emerald-300 hover:bg-slate-700'
                            : available
                              ? 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                              : 'cursor-not-allowed text-slate-600'
                      }`}
                    >
                      <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                        active ? 'bg-white/15' : complete ? 'bg-emerald-400/10' : 'bg-slate-900'
                      }`}>
                        {complete ? '✓' : step.id}
                      </span>
                      <span>{step.id}. {step.label}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="flex items-center justify-between gap-3 border-t border-slate-800 pt-3 lg:border-0 lg:pt-0">
            <div className="hidden lg:block">
              <ApiStatus online={apiOnline} />
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <ThemeToggle theme={theme} onToggle={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')} />
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-sm font-semibold text-indigo-200 ring-1 ring-inset ring-indigo-400/20">
                {initials || 'U'}
              </span>
              <span className="max-w-32 truncate text-sm font-medium text-slate-300">{user.name}</span>
              <button
                type="button"
                onClick={handleLogout}
                className="ml-1 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-900 hover:text-white sm:text-sm"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {activeStep === 1 && (
          <OnboardingPage studentId={user.id} onSuccess={handleOnboardingSubmit} />
        )}
        {activeStep === 2 && planData && (
          <AssessGapsPage
            studentId={user.id}
            planData={planData}
            onPlanGenerated={(data) => {
              setPlanData((previous) => ({ ...previous, ...data }));
              setActiveStep(3);
            }}
          />
        )}
        {activeStep === 3 && planData && (
          <RoadmapPage
            studentId={user.id}
            planData={planData}
            onProofEvaluated={handleProofEvaluated}
            onGoToTracker={() => setActiveStep(4)}
          />
        )}
        {activeStep === 4 && planData && (
          <TrackerPage
            planData={planData}
            onBackToRoadmap={() => setActiveStep(3)}
            onStartNewPlan={() => {
              setPlanData(null);
              setActiveStep(1);
            }}
          />
        )}
        {!planData && activeStep > 1 && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center">
            <p className="text-slate-400">Start with your profile to build a personalized career plan.</p>
            <button
              type="button"
              onClick={() => setActiveStep(1)}
              className="mt-4 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              Go to profile
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

function ApiStatus({ online }) {
  const status = online === null
    ? { text: 'Checking API', color: 'bg-amber-400' }
    : online
      ? { text: 'API Online', color: 'bg-emerald-400' }
      : { text: 'API Offline', color: 'bg-rose-400' };

  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300">
      <span className={`h-1.5 w-1.5 rounded-full ${status.color}`} />
      {status.text}
    </span>
  );
}

export default App;
