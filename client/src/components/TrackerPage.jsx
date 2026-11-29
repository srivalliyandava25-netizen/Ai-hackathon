import React from 'react';

const severityStyles = {
  low: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300',
  medium: 'border-amber-400/20 bg-amber-400/10 text-amber-300',
  high: 'border-rose-400/20 bg-rose-400/10 text-rose-300',
};

function TrackerPage({ planData = {}, onBackToRoadmap, onStartNewPlan }) {
  const readinessScore = Math.max(0, Math.min(100, Number(planData.readinessScore) || 0));
  const skillGaps = Array.isArray(planData.skillGaps) ? planData.skillGaps : [];
  const proofSubmissions = Array.isArray(planData.proofSubmissions)
    ? [...planData.proofSubmissions].sort((a, b) => {
        const dateA = Date.parse(a.submittedAt) || 0;
        const dateB = Date.parse(b.submittedAt) || 0;
        return dateB - dateA;
      })
    : [];
  const completedGaps = skillGaps.filter((gap) => gap.severity === 'low').length;
  const activeGaps = skillGaps.filter((gap) => gap.severity === 'high' || gap.severity === 'medium').length;
  const recommendedProject = planData.recommendedProject || {};

  return (
    <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex flex-col justify-between gap-6 rounded-2xl border border-slate-800 bg-gradient-to-br, from-indigo-500/10 via-slate-900 to-slate-900 p-6 sm:p-8 lg:flex-row lg:items-center">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-indigo-300">Step 4 · Your progress</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            {planData.profile?.targetRole || 'Career readiness tracker'}
          </h1>
          <p className="mt-3 text-slate-400">
            <span className="font-medium text-emerald-300">{completedGaps} completed</span>
            <span className="mx-2 text-slate-600">·</span>
            <span className="font-medium text-amber-300">{activeGaps} active skill gaps</span>
          </p>
        </div>
        <div className="w-full rounded-xl border border-slate-800 bg-slate-950/60 p-5 sm:w-72">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-400">Readiness score</span>
            <span className="tabular-nums text-3xl font-semibold tracking-tight text-white">{readinessScore}<span className="text-lg text-slate-500">%</span></span>
          </div>
          <div
            className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-800"
            role="progressbar"
            aria-label="Readiness score"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={readinessScore}
          >
            <div className="h-full rounded-full bg-gradient-to-r, from-indigo-500 to-emerald-400 transition-all duration-700" style={{ width: `${readinessScore}%` }} />
          </div>
          <p className="mt-2 text-xs text-slate-500">Your progress, backed by proof.</p>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-300">Growth areas</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-white">Skill gap status</h2>
          </div>
          {skillGaps.length > 0 ? (
            <ul className="space-y-3">
              {skillGaps.map((gap, index) => {
                const severity = ['low', 'medium', 'high'].includes(gap.severity) ? gap.severity : 'medium';
                return (
                  <li key={`${gap.skill || 'skill'}-${index}`} className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-semibold text-slate-100">{gap.skill || 'Skill area'}</h3>
                      <span className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${severityStyles[severity]}`}>
                        {severity === 'low' ? 'Addressed' : severity}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-400">{gap.reason || 'Keep building practical experience in this area.'}</p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyMessage>No skill gap data is available yet.</EmptyMessage>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-300">Build your portfolio</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-white">Recommended project</h2>
          </div>
          {recommendedProject.title ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h3 className="max-w-sm text-lg font-semibold text-slate-100">{recommendedProject.title}</h3>
                {recommendedProject.difficulty && (
                  <span className="rounded-full border border-indigo-400/20 bg-indigo-400/10 px-3 py-1 text-sm font-medium text-indigo-200">
                    {String(recommendedProject.difficulty).toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())}
                  </span>
                )}
              </div>
              {Array.isArray(recommendedProject.techStack) && recommendedProject.techStack.length > 0 && (
                <div className="mt-5">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Tech stack</p>
                  <div className="flex flex-wrap gap-2">
                    {recommendedProject.techStack.map((technology, index) => (
                      <span key={`${technology}-${index}`} className="rounded-full border border-slate-700 bg-slate-950/60 px-3 py-1.5 text-xs font-medium text-slate-300">{technology}</span>
                    ))}
                  </div>
                </div>
              )}
              {recommendedProject.whyItFits && (
                <p className="mt-5 border-t border-slate-800 pt-4 text-sm leading-6 text-slate-400">{recommendedProject.whyItFits}</p>
              )}
            </>
          ) : (
            <EmptyMessage>Your portfolio project recommendation will appear here when your roadmap is ready.</EmptyMessage>
          )}
        </div>
      </section>

      <section>
        <div className="mb-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-300">Your work, reviewed</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-white">Micro-proof history</h2>
        </div>
        {proofSubmissions.length > 0 ? (
          <div className="space-y-4">
            {proofSubmissions.map((proof, index) => {
              const passed = proof.status?.toLowerCase() === 'passed';
              const scoreGain = Number(proof.scoreGain);
              const submittedAt = proof.submittedAt ? new Date(proof.submittedAt) : null;
              const validDate = submittedAt && !Number.isNaN(submittedAt.getTime());
              return (
                <article key={`${proof.submittedAt || 'proof'}-${index}`} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div>
                      <h3 className="text-lg font-semibold text-white">{proof.microProofTitle || 'Micro-proof submission'}</h3>
                      {validDate && <time dateTime={submittedAt.toISOString()} className="mt-1 block text-xs text-slate-500">{submittedAt.toLocaleString()}</time>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                        passed ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300' : 'border-amber-400/20 bg-amber-400/10 text-amber-300'
                      }`}>
                        {passed ? 'PASSED' : 'NEEDS REVISION'}
                      </span>
                      {Number.isFinite(scoreGain) && (
                        <span className="rounded-full border border-indigo-400/20 bg-indigo-400/10 px-3 py-1.5 text-xs font-semibold tabular-nums text-indigo-200">
                          {scoreGain >= 0 ? '+' : ''}{scoreGain} pts
                        </span>
                      )}
                    </div>
                  </div>
                  {proof.feedback && (
                    <p className="mt-4 text-sm leading-6 text-slate-300">
                      <span className="font-medium text-slate-100">AI feedback: </span>{proof.feedback}
                    </p>
                  )}
                  {proof.submission && (
                    <p className="mt-4 whitespace-pre-wrap break-words, rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-sm leading-6 text-slate-400">
                      {proof.submission.length > 240 ? `${proof.submission.slice(0, 240)}…` : proof.submission}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 px-6 py-12 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-500/10 text-indigo-300">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-6 w-6" aria-hidden="true">
                <path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
                <path d="M14 3v6h5M9 14h6m-6 3h6" strokeLinecap="round" />
              </svg>
            </span>
            <h3 className="mt-4 font-semibold text-white">Your proof journey starts here</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">Complete a micro-proof challenge and your submissions, score gains, and AI feedback will collect here.</p>
          </div>
        )}
      </section>

      <div className="flex flex-wrap gap-3 border-t border-slate-800 pt-6">
        <button type="button" onClick={onBackToRoadmap} className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500">
          Back to roadmap
        </button>
        {onStartNewPlan && (
          <button type="button" onClick={onStartNewPlan} className="rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-sm font-medium text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white">
            Start a new assessment
          </button>
        )}
      </div>
    </div>
  );
}

function EmptyMessage({ children }) {
  return <p className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 p-5 text-sm leading-6 text-slate-500">{children}</p>;
}

export default TrackerPage;
