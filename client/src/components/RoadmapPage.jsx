import React, { useState } from 'react';
import { API_BASE_URL } from '../config/api.js';

function RoadmapPage({ studentId, planData, onProofEvaluated, onGoToTracker }) {
  const roadmap = Array.isArray(planData.roadmap) ? planData.roadmap : [];
  const microProof = planData.microProof || {};
  const acceptanceCriteria = Array.isArray(microProof.acceptanceCriteria) ? microProof.acceptanceCriteria : [];
  const [completedTasks, setCompletedTasks] = useState({});
  const [submission, setSubmission] = useState('');
  const [loading, setLoading] = useState(false);
  const [evaluation, setEvaluation] = useState(null);
  const [error, setError] = useState('');
  const taskCount = roadmap.reduce((count, item) => count + (item.tasks?.length || 0), 0);
  const completedCount = Object.values(completedTasks).reduce(
    (count, tasks) => count + tasks.size,
    0,
  );
  const readinessScore = Math.max(0, Math.min(100, Number(planData.readinessScore) || 0));

  const toggleTask = (roadmapIndex, taskIndex) => {
    setCompletedTasks((previous) => {
      const current = new Set(previous[roadmapIndex] || []);
      if (current.has(taskIndex)) current.delete(taskIndex);
      else current.add(taskIndex);
      return { ...previous, [roadmapIndex]: current };
    });
  };

  const handleSubmitProof = async () => {
    if (!submission.trim()) return;
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/career/evaluate-proof`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ studentId, submission }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Proof evaluation failed.');
      setEvaluation(data);
      onProofEvaluated(data);
    } catch (requestError) {
      console.error('Proof evaluation failed:', requestError);
      setError(requestError.message || 'Could not evaluate your proof. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-indigo-300">Step 3 · Put your plan into action</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Your roadmap &amp; proof</h1>
          <p className="mt-3 max-w-2xl leading-6 text-slate-400">Make steady progress through the roadmap, then submit a small piece of work to demonstrate what you’ve learned.</p>
        </div>
        <div className="w-full rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:w-64">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-400">Readiness</span>
            <span className="tabular-nums font-semibold text-white">{readinessScore}%</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${readinessScore}%` }} />
          </div>
        </div>
      </header>

      <section className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-white">Roadmap timeline</h2>
              <p className="mt-1 text-sm text-slate-400">Check off tasks as you complete them.</p>
            </div>
            {taskCount > 0 && (
              <span className="shrink-0 rounded-full border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs tabular-nums text-slate-400">
                {completedCount} / {taskCount} done
              </span>
            )}
          </div>

          {roadmap.length > 0 ? roadmap.map((item, roadmapIndex) => (
            <article key={`${item.weekRange}-${roadmapIndex}`} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-indigo-300">{item.weekRange || `Phase ${roadmapIndex + 1}`}</p>
                  <h3 className="mt-1 text-lg font-semibold text-white">{item.focus || 'Learning focus'}</h3>
                </div>
                <span className="w-fit rounded-full border border-slate-700 bg-slate-950/70 px-3 py-1 text-xs text-slate-300">
                  {item.tasks?.length || 0} tasks
                </span>
              </div>
              <ul className="mt-5 space-y-3">
                {(item.tasks || []).map((task, taskIndex) => {
                  const checked = completedTasks[roadmapIndex]?.has(taskIndex) || false;
                  return (
                    <li key={`${task}-${taskIndex}`}>
                      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800/80 bg-slate-950/40 p-3.5 transition hover:border-slate-700">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTask(roadmapIndex, taskIndex)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-400"
                        />
                        <span className={`text-sm leading-6 ${checked ? 'text-slate-500 line-through' : 'text-slate-300'}`}>{task}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </article>
          )) : (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
              Your roadmap will appear here after it has been generated.
            </div>
          )}
        </div>

        <aside className="lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
            <div className="border-b border-slate-800 bg-gradient-to-r. from-indigo-500/10 to-transparent p-5 sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-300">Micro-proof challenge</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold tracking-tight text-white">{microProof.title || 'Show what you can do'}</h2>
                {microProof.gapTargeted && (
                  <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300">{microProof.gapTargeted}</span>
                )}
              </div>
            </div>
            <div className="space-y-5 p-5 sm:p-6">
              <p className="whitespace-pre-line text-sm leading-6 text-slate-300">{microProof.prompt || 'Complete the challenge described in your personalized roadmap.'}</p>

              {acceptanceCriteria.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-200">What good looks like</h3>
                  <ul className="mt-3 space-y-2.5">
                    {acceptanceCriteria.map((criterion, index) => (
                      <li key={`${criterion}-${index}`} className="flex items-start gap-2.5 text-sm leading-5 text-slate-400">
                        <svg viewBox="0 0 20 20" fill="currentColor" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true">
                          <path fillRule="evenodd" d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.2 7.26a1 1 0 0 1-1.42.003l-3.8-3.8a1 1 0 1 1 1.414-1.414l3.09 3.09 6.493-6.546a1 1 0 0 1 1.417-.007Z" clipRule="evenodd" />
                        </svg>
                        {criterion}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <label htmlFor="proof-submission" className="mb-2 block text-sm font-medium text-slate-200">Your submission</label>
                <textarea
                  id="proof-submission"
                  rows={7}
                  value={submission}
                  onChange={(event) => setSubmission(event.target.value)}
                  placeholder="Paste a code snippet, project link, or explain your approach..."
                  className={inputClass}
                />
                <p className="mt-2 text-xs text-slate-500">Share enough detail for a useful review.</p>
              </div>

              {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</p>}
              <button
                type="button"
                onClick={handleSubmitProof}
                disabled={loading || !submission.trim()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? <Spinner /> : null}
                {loading ? 'Evaluating your proof...' : 'Submit for AI review'}
              </button>
              {loading && (
                <div className="animate-pulse space-y-2" aria-label="Evaluating your proof">
                  <div className="h-3 w-1/3 rounded bg-slate-800" />
                  <div className="h-3 w-full rounded bg-slate-800" />
                  <div className="h-3 w-4/5 rounded bg-slate-800" />
                </div>
              )}
            </div>
          </div>
        </aside>
      </section>

      {evaluation && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8" aria-live="polite">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.14em] text-indigo-300">AI review complete</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">Your proof feedback</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className={`rounded-full border px-3 py-1.5 text-xs font-semibold uppercase ${
                evaluation.status === 'passed'
                  ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'
                  : 'border-amber-400/20 bg-amber-400/10 text-amber-300'
              }`}>
                {evaluation.status === 'passed' ? 'Passed' : 'Needs revision'}
              </span>
              {evaluation.scoreGain !== undefined && (
                <span className="rounded-full border border-indigo-400/20 bg-indigo-400/10 px-3 py-1.5 text-xs font-semibold text-indigo-200">
                  +{evaluation.scoreGain} readiness points
                </span>
              )}
            </div>
          </div>
          <div className="mt-5 grid gap-5 md:grid-cols-[1fr_auto]">
            <p className="text-sm leading-6 text-slate-300">{evaluation.feedback || 'Your submission has been evaluated.'}</p>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-5 py-3 text-center">
              <p className="text-xs text-slate-500">Readiness</p>
              <p className="mt-1 tabular-nums text-xl font-semibold text-white">{evaluation.readinessScore ?? readinessScore}%</p>
            </div>
          </div>
          {evaluation.missingDetails?.length > 0 && (
            <div className="mt-5 rounded-xl border border-amber-400/15 bg-amber-400/5 p-4">
              <h3 className="text-sm font-medium text-amber-200">Areas to strengthen</h3>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-400">
                {evaluation.missingDetails.map((detail, index) => <li key={`${detail}-${index}`}>{detail}</li>)}
              </ul>
            </div>
          )}
          <button type="button" onClick={onGoToTracker} className="mt-6 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500">
            View progress tracker
          </button>
        </section>
      )}
    </div>
  );
}

function Spinner() {
  return <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />;
}

const inputClass = 'w-full rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500';

export default RoadmapPage;
