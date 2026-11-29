import React, { useState } from 'react';
import { API_BASE_URL } from '../config/api.js';

const roleOptions = [
  'Full Stack Developer',
  'AI/ML Engineer',
  'Backend Engineer',
  'Frontend Engineer',
  'Data Analyst',
  'Custom...',
];

function OnboardingPage({ studentId, onSuccess }) {
  const [education, setEducation] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [customRole, setCustomRole] = useState('');
  const [currentSkills, setCurrentSkills] = useState([]);
  const [skillInput, setSkillInput] = useState('');
  const [weeklyHours, setWeeklyHours] = useState(10);
  const [projectSummary, setProjectSummary] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fallbackAnalysis, setFallbackAnalysis] = useState(false);

  const addSkill = (skill) => {
    const normalized = skill.trim();
    if (normalized && !currentSkills.some((item) => item.toLowerCase() === normalized.toLowerCase())) {
      setCurrentSkills((previous) => [...previous, normalized]);
    }
    setSkillInput('');
  };

  const removeSkill = (skill) => {
    setCurrentSkills((previous) => previous.filter((item) => item !== skill));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/career/analyze-gaps`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          studentId,
          education,
          currentSkills,
          targetRole: targetRole === 'Custom...' ? customRole.trim() : targetRole,
          weeklyHours: Number(weeklyHours),
          projectSummary,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to analyze your profile.');
      setFallbackAnalysis(!!data.fallback);
      onSuccess({ ...data, profile: data.profile || {
        education,
        currentSkills,
        targetRole: targetRole === 'Custom...' ? customRole.trim() : targetRole,
        weeklyHours: Number(weeklyHours),
        projectSummary,
      } });
    } catch (requestError) {
      console.error('Profile analysis failed:', requestError);
      setError(requestError.message || 'Could not analyze your profile. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-7 max-w-2xl">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-indigo-300">Step 1 · Your starting point</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Build your career profile</h1>
        <p className="mt-3 leading-6 text-slate-400">Tell us where you are and where you want to go. We’ll map the skills between the two.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
        <aside className="rounded-2xl border border-slate-800 bg-gradient-to-br from-indigo-500/10 via-slate-900 to-slate-900 p-6 sm:p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-inset ring-indigo-400/20">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-6 w-6" aria-hidden="true">
              <path d="M4 19V5m0 14h16" />
              <path d="m7 15 4-4 3 2 5-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h2 className="mt-6 text-xl font-semibold tracking-tight text-white">A plan shaped around you</h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">Your profile helps us focus recommendations on the role, experience, and time you actually have.</p>
          <div className="mt-8 space-y-4">
            {['Identify high-impact skill gaps', 'Get a realistic weekly roadmap', 'Prove your progress with projects'].map((item, index) => (
              <div key={item} className="flex items-center gap-3 text-sm text-slate-300">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-400/10 text-xs font-semibold text-emerald-300">{index + 1}</span>
                {item}
              </div>
            ))}
          </div>
          <div className="mt-8 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Your information</p>
            <p className="mt-2 text-sm leading-5 text-slate-400">Used to personalize your learning plan and kept with your account.</p>
          </div>
        </aside>

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="text-xl font-semibold tracking-tight text-white">Your profile</h2>
            <p className="mt-1 text-sm text-slate-400">A few details are all we need to get started.</p>
          </div>
          {error && <div role="alert" className="mb-5 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</div>}
          {fallbackAnalysis && <div className="mb-5 rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
            Analysis generated using built-in career rules (AI service temporarily unavailable). Your profile was evaluated with standard skill-matching logic.
          </div>}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Education" htmlFor="education">
                <input id="education" required value={education} onChange={(event) => setEducation(event.target.value)} placeholder="e.g. Computer Science student" className={inputClass} />
              </Field>
              <Field label="Target role" htmlFor="target-role">
                <select id="target-role" required value={targetRole} onChange={(event) => setTargetRole(event.target.value)} className={inputClass}>
                  <option value="" disabled>Select a role</option>
                  {roleOptions.map((role) => <option key={role} value={role} className="bg-slate-900">{role}</option>)}
                </select>
              </Field>
            </div>
            {targetRole === 'Custom...' && (
              <Field label="Custom role" htmlFor="custom-role">
                <input id="custom-role" required value={customRole} onChange={(event) => setCustomRole(event.target.value)} placeholder="Enter your target role" className={inputClass} />
              </Field>
            )}

            <Field label="Current skills" htmlFor="current-skills">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="current-skills"
                  value={skillInput}
                  onChange={(event) => setSkillInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ',') {
                      event.preventDefault();
                      addSkill(skillInput);
                    }
                  }}
                  placeholder="Type a skill and press Enter"
                  className={`${inputClass} flex-1`}
                />
                <button type="button" onClick={() => addSkill(skillInput)} className="rounded-xl border border-slate-700 px-4 py-3 text-sm font-medium text-slate-200 transition hover:bg-slate-800">Add skill</button>
              </div>
              {currentSkills.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {currentSkills.map((skill) => (
                    <span key={skill} className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-sm text-emerald-200">
                      {skill}
                      <button type="button" onClick={() => removeSkill(skill)} aria-label={`Remove ${skill}`} className="text-emerald-300/70 hover:text-white">×</button>
                    </span>
                  ))}
                </div>
              )}
            </Field>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Hours available per week" htmlFor="weekly-hours">
                <input id="weekly-hours" type="number" min="1" max="80" required value={weeklyHours} onChange={(event) => setWeeklyHours(event.target.value)} className={inputClass} />
              </Field>
              <Field label="Relevant project (optional)" htmlFor="project-summary">
                <input id="project-summary" value={projectSummary} onChange={(event) => setProjectSummary(event.target.value)} placeholder="A project you’ve worked on" className={inputClass} />
              </Field>
            </div>

            {loading && <LoadingHint label="Analyzing your skills..." />}
            <button type="submit" disabled={loading || currentSkills.length === 0} className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50">
              {loading ? <Spinner /> : null}
              {loading ? 'Analyzing your skills...' : 'Analyze my skill gaps'}
            </button>
            {currentSkills.length === 0 && <p className="text-center text-xs text-slate-500">Add at least one current skill to continue.</p>}
          </form>
        </section>
      </div>
    </div>
  );
}

function Field({ label, htmlFor, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-2 block text-sm font-medium text-slate-200">{label}</label>
      {children}
    </div>
  );
}

function LoadingHint({ label }) {
  return <p className="flex items-center gap-2 text-sm text-indigo-200" aria-live="polite"><Spinner />{label}</p>;
}

function Spinner() {
  return <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />;
}

const inputClass = 'w-full rounded-xl border border-slate-700 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500';

export default OnboardingPage;
