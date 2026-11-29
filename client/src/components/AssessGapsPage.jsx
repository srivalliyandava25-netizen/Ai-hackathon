import React, { useState } from 'react';
import { API_BASE_URL } from '../config/api.js';

const severityStyles = {
  low: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300',
  medium: 'border-amber-400/20 bg-amber-400/10 text-amber-300',
  high: 'border-rose-400/20 bg-rose-400/10 text-rose-300',
};

function AssessGapsPage({ studentId, planData, onPlanGenerated }) {
  const {
    readinessScore = 0,
    strengths = [],
    skillGaps = [],
    verificationQuestions = [],
    profile = {},
  } = planData;
  const [timelineWeeks, setTimelineWeeks] = useState(8);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revealedQuestions, setRevealedQuestions] = useState({});
  const score = Math.max(0, Math.min(100, Number(readinessScore) || 0));

  const toggleReveal = (index) => {
    setRevealedQuestions((previous) => ({ ...previous, [index]: !previous[index] }));
  };

  const handleGenerate = async () => {
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/career/generate-plan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ studentId, timelineWeeks: Number(timelineWeeks) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to build your roadmap.');
      onPlanGenerated(data);
    } catch (requestError) {
      console.error('Roadmap generation failed:', requestError);
      setError(requestError.message || 'Could not build your roadmap. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header className="max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-indigo-300">Step 2 · Your skill assessment</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Your skills, clearly mapped</h1>
        <p className="mt-3 leading-6 text-slate-400">
          We’ve assessed your fit for <span className="font-medium text-slate-200">{profile.targetRole || 'your target role'}</span>.
          Use this snapshot to shape a practical, focused learning path.
        </p>
      </header>

      {planData.fallback && (
        <div className="mb-4 rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          Analysis generated using built-in career rules (AI service temporarily unavailable). Your profile was evaluated with standard skill-matching logic.
        </div>
      )}

      <section className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
            <div>
              <p className="text-sm text-slate-400">Current readiness</p>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="tabular-nums text-5xl font-semibold tracking-tight text-white">{score}</span>
                <span className="text-xl text-slate-500">%</span>
              </div>
            </div>
            <span className="rounded-full border border-indigo-400/20 bg-indigo-400/10 px-3 py-1.5 text-xs font-medium text-indigo-200">
              {profile.targetRole || 'Career readiness'}
            </span>
          </div>
          <div
            className="mt-6 h-2.5 overflow-hidden rounded-full bg-slate-800"
            role="progressbar"
            aria-label="Career readiness"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={score}
          >
            <div className="h-full rounded-full bg-gradient-to-r, from-indigo-500 to-emerald-400 transition-all duration-700" style={{ width: `${score}%` }} />
          </div>
          <p className="mt-3 text-sm text-slate-500">A baseline to measure your progress against.</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8">
          <p className="text-sm font-medium text-slate-400">Strengths to build on</p>
          {strengths.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {strengths.map((strength, index) => (
                <span key={`${strength}-${index}`} className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-200">
                  {strength}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">Your strengths will appear here as your assessment develops.</p>
          )}
        </div>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-white">Skill gaps</h2>
            <p className="mt-1 text-sm text-slate-400">Prioritized areas to move you closer to your target role.</p>
          </div>
          <span className="rounded-full border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-400">
            {skillGaps.length} {skillGaps.length === 1 ? 'area' : 'areas'} identified
          </span>
        </div>
        {skillGaps.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {skillGaps.map((gap, index) => {
              const severity = ['low', 'medium', 'high'].includes(gap.severity) ? gap.severity : 'medium';
              return (
                <article key={`${gap.skill || 'skill'}-${index}`} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Skill area</p>
                      <h3 className="mt-1 text-lg font-semibold text-white">{gap.skill || 'Skill gap'}</h3>
                    </div>
                    <span className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${severityStyles[severity]}`}>
                      {severity === 'low' ? 'Addressed' : severity}
                    </span>
                  </div>
                  <p className="mt-4 text-sm leading-6 text-slate-400">{gap.reason || 'Focus on building practical experience in this area.'}</p>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
            No skill gaps were returned for this assessment.
          </div>
        )}
      </section>

      {verificationQuestions.length > 0 && (
        <section>
          <div className="mb-4">
            <h2 className="text-xl font-semibold tracking-tight text-white">Knowledge checkpoints</h2>
            <p className="mt-1 text-sm text-slate-400">Use these prompts to reflect on what you already know.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {verificationQuestions.map((item, index) => (
              <article key={`${item.question}-${index}`} className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                <p className="font-medium leading-6 text-slate-200">{item.question}</p>
                <textarea rows={3} placeholder="Jot down what you know..." className={`${inputClass} mt-4 resize-y`} />
                <button type="button" onClick={() => toggleReveal(index)} className="mt-3 text-sm font-medium text-indigo-300 transition hover:text-indigo-200">
                  {revealedQuestions[index] ? 'Hide suggested concept' : 'Reveal suggested concept'}
                </button>
                {revealedQuestions[index] && (
                  <p className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm leading-6 text-amber-100/80">
                    {item.expectedConcept}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-indigo-300">Next step</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">Turn insights into a plan</h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">Choose a timeline and we’ll build a personalized roadmap with a hands-on micro-proof challenge.</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label htmlFor="timeline" className="text-sm font-medium text-slate-300">
              Timeline
              <select id="timeline" value={timelineWeeks} onChange={(event) => setTimelineWeeks(event.target.value)} className={`${inputClass} mt-2 sm:w-40`}>
                <option value={4} className="bg-slate-900">4 weeks</option>
                <option value={8} className="bg-slate-900">8 weeks</option>
                <option value={12} className="bg-slate-900">12 weeks</option>
              </select>
            </label>
            <button type="button" onClick={handleGenerate} disabled={loading} className="flex min-h-[48px], items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60">
              {loading ? <Spinner /> : null}
              {loading ? 'Building personalized roadmap...' : 'Build my roadmap'}
            </button>
          </div>
        </div>
        {error && <p role="alert" className="mt-5 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</p>}
        {loading && (
          <div className="mt-6 grid animate-pulse gap-4 sm:grid-cols-2" aria-label="Building personalized roadmap">
            <div className="h-24 rounded-xl bg-slate-800" />
            <div className="h-24 rounded-xl bg-slate-800" />
          </div>
        )}
      </section>
    </div>
  );
}

function Spinner() {
  return <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />;
}

const inputClass = 'w-full rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500';

export default AssessGapsPage;
