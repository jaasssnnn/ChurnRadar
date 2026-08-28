'use client';
import { useState, useEffect, useCallback } from 'react';
import { FlaskConical, ChevronDown, ChevronUp, Check, Copy, Trash2, Loader2, Sparkles, ArrowRight, RotateCcw, Clock, Users } from 'lucide-react';
import { getExperimentPlan } from '../lib/claudeApi';
import { calcSampleSize, calcDuration, generateId, loadExperiments, saveExperiment, updateExperiment, deleteExperiment } from '../lib/abTest';

const METRIC_OPTIONS = [
  'Activation rate',
  'Day-7 retention',
  'Day-30 retention',
  'Feature adoption rate',
  'Support ticket volume',
  'Login frequency',
  'Conversion rate',
  'Custom',
];

const STATUS_OPTIONS = ['Draft', 'Running', 'Concluded'];
const RESULT_OPTIONS = ['Shipped', 'Rejected', 'Inconclusive'];

const STATUS_STYLE = {
  Draft:     'bg-white/5 text-white/40',
  Running:   'bg-blue-500/15 text-blue-400',
  Concluded: 'bg-white/10 text-white/50',
};

const RESULT_STYLE = {
  Shipped:     'bg-green-500/15 text-green-400',
  Rejected:    'bg-red-500/15 text-red-400',
  Inconclusive:'bg-orange-500/15 text-orange-400',
};

function SectionLabel({ children }) {
  return <p className="text-[11px] font-bold uppercase tracking-widest text-white/30 mb-3">{children}</p>;
}

function Card({ children, className = '' }) {
  return (
    <div className={`bg-[#1c1c1e] border border-white/[0.08] rounded-2xl p-6 ${className}`}>
      {children}
    </div>
  );
}

function CheckItem({ children, checked, onToggle }) {
  return (
    <button
      onClick={onToggle}
      className="flex items-start gap-3 text-left w-full group"
    >
      <span className={`mt-0.5 w-4 h-4 rounded flex-shrink-0 border flex items-center justify-center transition-all ${
        checked ? 'bg-white border-white' : 'border-white/20 group-hover:border-white/40'
      }`}>
        {checked && <Check size={10} className="text-black" strokeWidth={3} />}
      </span>
      <span className={`text-sm font-medium leading-snug transition-colors ${checked ? 'text-white/30 line-through' : 'text-white/70'}`}>
        {children}
      </span>
    </button>
  );
}

function ExperimentCard({ exp, onSelect, onDelete }) {
  return (
    <div
      className="flex items-start gap-4 p-4 rounded-2xl border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04] cursor-pointer transition-all group"
      onClick={() => onSelect(exp)}
    >
      <FlaskConical size={15} className="text-white/25 mt-0.5 flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-white/80 truncate leading-snug">{exp.feature}</p>
        <p className="text-xs text-white/30 font-medium mt-0.5">{new Date(exp.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</p>
        <div className="flex items-center gap-2 mt-2">
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_STYLE[exp.status]}`}>{exp.status}</span>
          {exp.result && (
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${RESULT_STYLE[exp.result]}`}>{exp.result}</span>
          )}
          {exp.linkedAccountName && (
            <span className="text-[10px] text-white/20 font-medium">· {exp.linkedAccountName}</span>
          )}
        </div>
      </div>
      <button
        onClick={e => { e.stopPropagation(); onDelete(exp.id); }}
        className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-red-500/10 text-white/20 hover:text-red-400 transition-all"
      >
        <Trash2 size={13} />
      </button>
    </div>
  );
}

function PlanOutput({ plan, sampleSize, estimatedDays, numVariants, metric, baseline, mde, significance, onSave, saved, onUpdateStatus, onUpdateResult, currentStatus, currentResult }) {
  const [checklist, setChecklist] = useState(() => (plan.implementationChecklist || []).map(() => false));
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [copied, setCopied]           = useState(false);

  function copyPlan() {
    const text = [
      `# AB Test Plan: ${metric}`,
      '',
      `## Hypothesis`,
      plan.hypothesis,
      '',
      `## Variants`,
      ...(plan.variantDescriptions || []).map((v, i) => `${i + 1}. ${v}`),
      '',
      `## Primary Metric`,
      plan.metricDefinition,
      '',
      `## Guardrail Metrics`,
      ...(plan.guardrailMetrics || []).map(g => `- ${g}`),
      '',
      `## Sample Size`,
      `Required per variant: ${sampleSize?.toLocaleString() ?? '—'} users`,
      estimatedDays ? `Estimated duration: ${estimatedDays} days` : '',
      plan.durationNote,
      '',
      `## Decision Framework`,
      `Ship: ${plan.decisionFramework?.ship}`,
      `Don't Ship: ${plan.decisionFramework?.dontShip}`,
      `Investigate: ${plan.decisionFramework?.investigate}`,
      `Re-run: ${plan.decisionFramework?.rerun}`,
      '',
      `## Implementation Checklist`,
      ...(plan.implementationChecklist || []).map(item => `- [ ] ${item}`),
      '',
      `## Pre-mortem`,
      `Invalidation risk: ${plan.invalidationRisks}`,
      `If inconclusive: ${plan.inconclusivePlaybook}`,
    ].filter(l => l !== undefined).join('\n');

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const trafficSplit = Math.round(100 / parseInt(numVariants || '2'));

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-widest text-white/30">Generated Plan</p>
        <div className="flex items-center gap-2">
          {saved && (
            <div className="flex items-center gap-2 bg-white/5 rounded-xl px-3 py-1.5">
              <select
                value={currentStatus}
                onChange={e => onUpdateStatus(e.target.value)}
                className="text-xs font-bold bg-transparent text-white/60 outline-none cursor-pointer"
              >
                {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              {currentStatus === 'Concluded' && (
                <>
                  <span className="text-white/20 text-xs">·</span>
                  <select
                    value={currentResult || ''}
                    onChange={e => onUpdateResult(e.target.value)}
                    className="text-xs font-bold bg-transparent text-white/60 outline-none cursor-pointer"
                  >
                    <option value="">Result…</option>
                    {RESULT_OPTIONS.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </>
              )}
            </div>
          )}
          <button
            onClick={copyPlan}
            className="flex items-center gap-1.5 text-xs font-bold text-white/40 hover:text-white/70 px-3 py-1.5 rounded-xl border border-white/10 hover:border-white/20 transition-all"
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
            {copied ? 'Copied' : 'Copy markdown'}
          </button>
          {!saved && (
            <button
              onClick={onSave}
              className="text-xs font-bold text-black bg-white px-4 py-1.5 rounded-xl hover:bg-white/90 transition-colors"
            >
              Save experiment
            </button>
          )}
        </div>
      </div>

      {/* 1. Hypothesis */}
      <Card>
        <SectionLabel>1 · Hypothesis</SectionLabel>
        <p className="text-sm text-white/70 leading-relaxed font-medium border-l-2 border-white/15 pl-4">
          {plan.hypothesis}
        </p>
      </Card>

      {/* 2. Variants */}
      <Card>
        <SectionLabel>2 · Variants</SectionLabel>
        <div className="space-y-2">
          <div className="grid grid-cols-[auto_1fr_auto] gap-x-4 text-[10px] font-bold uppercase tracking-widest text-white/25 mb-3 px-1">
            <span>Variant</span><span>Description</span><span>Traffic</span>
          </div>
          {(plan.variantDescriptions || []).map((desc, i) => (
            <div key={i} className="grid grid-cols-[auto_1fr_auto] gap-x-4 items-start p-3 rounded-xl bg-white/[0.03]">
              <span className="text-xs font-bold text-white/50 pt-0.5 w-6">{String.fromCharCode(65 + i)}</span>
              <p className="text-sm text-white/70 font-medium leading-snug">{desc}</p>
              <span className="text-sm font-bold text-white/40 tabular-nums">{trafficSplit}%</span>
            </div>
          ))}
        </div>
      </Card>

      {/* 3. Metrics */}
      <Card>
        <SectionLabel>3 · Metrics</SectionLabel>
        <div className="space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/20 mb-1.5">Primary — {metric}</p>
            <p className="text-sm text-white/70 font-medium leading-snug">{plan.metricDefinition}</p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/20 mb-2">Guardrail Metrics</p>
            <div className="space-y-2">
              {(plan.guardrailMetrics || []).map((g, i) => (
                <div key={i} className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-400/60 mt-1.5 flex-shrink-0" />
                  <p className="text-sm text-white/60 font-medium leading-snug">{g}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* 4. Sample Size */}
      <Card>
        <SectionLabel>4 · Sample Size & Duration</SectionLabel>
        <div className="grid grid-cols-2 gap-4 mb-5">
          <div className="bg-white/[0.04] rounded-xl p-4 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 mb-1">
              <Users size={12} className="text-white/25" />
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/25">Per variant</p>
            </div>
            <p className="text-3xl font-bold text-white tabular-nums">{sampleSize?.toLocaleString() ?? '—'}</p>
            <p className="text-xs text-white/30 font-medium">users required</p>
          </div>
          <div className="bg-white/[0.04] rounded-xl p-4 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 mb-1">
              <Clock size={12} className="text-white/25" />
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/25">Duration</p>
            </div>
            {estimatedDays ? (
              <>
                <p className="text-3xl font-bold text-white tabular-nums">{estimatedDays}</p>
                <p className="text-xs text-white/30 font-medium">days estimated</p>
              </>
            ) : (
              <>
                <p className="text-base font-bold text-white/40 mt-1">No DAU provided</p>
                <p className="text-xs text-white/20 font-medium">divide sample × variants by your DAU</p>
              </>
            )}
          </div>
        </div>

        {estimatedDays && estimatedDays < 14 && (
          <div className="flex items-start gap-2.5 bg-orange-500/10 border border-orange-500/20 rounded-xl p-3 mb-4">
            <span className="text-orange-400 text-xs font-bold mt-0.5">!</span>
            <p className="text-xs text-orange-300/80 font-medium leading-snug">
              Math suggests &lt;14 days — always run for at least 2 weeks to account for day-of-week effects regardless of the sample size calculation.
            </p>
          </div>
        )}

        <p className="text-sm text-white/60 font-medium leading-relaxed">{plan.durationNote}</p>

        <button
          onClick={() => setFormulaOpen(o => !o)}
          className="flex items-center gap-1.5 text-xs text-white/25 hover:text-white/40 font-semibold mt-4 transition-colors"
        >
          {formulaOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          How we calculated this
        </button>
        {formulaOpen && (
          <div className="mt-3 bg-white/[0.03] rounded-xl p-4 font-mono text-xs text-white/40 space-y-1.5 leading-relaxed">
            <p>p₁ = {baseline} / 100 = {parseFloat(baseline)/100}</p>
            <p>p₂ = ({baseline} + {mde}) / 100 = {(parseFloat(baseline)+parseFloat(mde))/100}</p>
            <p>p̄  = (p₁ + p₂) / 2 = {((parseFloat(baseline)/100 + (parseFloat(baseline)+parseFloat(mde))/100)/2).toFixed(4)}</p>
            <p>z_α = {significance === '90' ? '1.645' : significance === '99' ? '2.576' : '1.96'} ({significance}% two-tailed)</p>
            <p>z_β = 0.842 (80% power)</p>
            <p>n = (z_α + z_β)² × 2p̄(1-p̄) / (p₂-p₁)²</p>
            <p>n = {sampleSize?.toLocaleString() ?? '—'} per variant</p>
          </div>
        )}
      </Card>

      {/* 5. Decision Framework */}
      <Card>
        <SectionLabel>5 · Decision Framework</SectionLabel>
        <div className="space-y-2">
          {[
            { key: 'ship',       label: 'Ship it',       color: 'text-green-400',  bg: 'bg-green-500/10' },
            { key: 'dontShip',   label: "Don't ship",    color: 'text-red-400',    bg: 'bg-red-500/10' },
            { key: 'investigate',label: 'Investigate',   color: 'text-orange-400', bg: 'bg-orange-500/10' },
            { key: 'rerun',      label: 'Re-run',        color: 'text-white/40',   bg: 'bg-white/5' },
          ].map(({ key, label, color, bg }) => (
            <div key={key} className={`flex items-start gap-3 p-3.5 rounded-xl ${bg}`}>
              <span className={`text-xs font-bold w-20 flex-shrink-0 pt-0.5 ${color}`}>{label}</span>
              <p className="text-sm text-white/60 font-medium leading-snug">{plan.decisionFramework?.[key]}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* 6. Implementation Checklist */}
      <Card>
        <SectionLabel>6 · Implementation Checklist</SectionLabel>
        <div className="space-y-3.5">
          {(plan.implementationChecklist || []).map((item, i) => (
            <CheckItem
              key={i}
              checked={checklist[i]}
              onToggle={() => setChecklist(c => { const n = [...c]; n[i] = !n[i]; return n; })}
            >
              {item}
            </CheckItem>
          ))}
        </div>
      </Card>

      {/* 7. Pre-mortem */}
      <Card>
        <SectionLabel>7 · Pre-mortem</SectionLabel>
        <div className="space-y-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/20 mb-1.5">What would make this test invalid?</p>
            <p className="text-sm text-white/60 font-medium leading-snug">{plan.invalidationRisks}</p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/20 mb-1.5">If inconclusive, we will…</p>
            <p className="text-sm text-white/60 font-medium leading-snug">{plan.inconclusivePlaybook}</p>
          </div>
        </div>
      </Card>
    </div>
  );
}

function ExperimentForm({ initialValues, onSubmit, loading }) {
  const [form, setForm] = useState({
    feature: '',
    problem: '',
    metric: 'Day-30 retention',
    metricCustom: '',
    baseline: '',
    mde: '',
    dailySubjects: '',
    significance: '95',
    numVariants: '2',
    ...initialValues,
  });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [errors, setErrors] = useState({});

  function set(key, val) { setForm(f => ({ ...f, [key]: val })); }

  function validate() {
    const e = {};
    if (!form.feature.trim()) e.feature = 'Required';
    if (!form.problem.trim()) e.problem = 'Required';
    if (!form.metric)         e.metric  = 'Required';
    if (form.metric === 'Custom' && !form.metricCustom.trim()) e.metricCustom = 'Required';
    const b = parseFloat(form.baseline);
    if (!form.baseline || isNaN(b) || b <= 0 || b >= 100) e.baseline = 'Enter a value between 0 and 100';
    const m = parseFloat(form.mde);
    if (!form.mde || isNaN(m) || m <= 0) e.mde = 'Must be a positive number';
    if (b + m > 100) e.mde = 'Baseline + MDE cannot exceed 100%';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!validate()) return;
    onSubmit(form);
  }

  const previewN = (() => {
    const b = parseFloat(form.baseline);
    const m = parseFloat(form.mde);
    if (!isNaN(b) && !isNaN(m) && b > 0 && b + m <= 100 && m > 0) {
      return calcSampleSize(b, m, form.significance);
    }
    return null;
  })();

  const previewDays = (() => {
    if (!previewN) return null;
    const d = parseFloat(form.dailySubjects);
    return isNaN(d) || d <= 0 ? null : calcDuration(previewN, parseInt(form.numVariants), d);
  })();

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* What are you testing */}
      <div>
        <label className="text-[11px] font-bold uppercase tracking-widest text-white/40 block mb-2">
          What are you testing? <span className="text-red-400">*</span>
        </label>
        <textarea
          value={form.feature}
          onChange={e => set('feature', e.target.value)}
          placeholder="e.g. Changing our onboarding email from generic to personalized based on the user's job title"
          className={`w-full bg-white/5 border rounded-xl px-4 py-3 text-sm text-white/80 placeholder:text-white/20 font-medium resize-none focus:outline-none focus:ring-1 focus:ring-white/20 transition-all ${errors.feature ? 'border-red-500/50' : 'border-white/10'}`}
          rows={2}
        />
        {errors.feature && <p className="text-xs text-red-400 mt-1 font-medium">{errors.feature}</p>}
      </div>

      {/* Problem */}
      <div>
        <label className="text-[11px] font-bold uppercase tracking-widest text-white/40 block mb-2">
          What problem are you solving? <span className="text-red-400">*</span>
        </label>
        <textarea
          value={form.problem}
          onChange={e => set('problem', e.target.value)}
          placeholder="e.g. Activation rate is 34% — we think personalization will improve it"
          className={`w-full bg-white/5 border rounded-xl px-4 py-3 text-sm text-white/80 placeholder:text-white/20 font-medium resize-none focus:outline-none focus:ring-1 focus:ring-white/20 transition-all ${errors.problem ? 'border-red-500/50' : 'border-white/10'}`}
          rows={2}
        />
        {errors.problem && <p className="text-xs text-red-400 mt-1 font-medium">{errors.problem}</p>}
      </div>

      {/* Metric + Baseline + MDE */}
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className="text-[11px] font-bold uppercase tracking-widest text-white/40 block mb-2">
            Primary success metric <span className="text-red-400">*</span>
          </label>
          <select
            value={form.metric}
            onChange={e => set('metric', e.target.value)}
            className={`w-full bg-white/5 border rounded-xl px-4 py-3 text-sm text-white/70 font-medium focus:outline-none focus:ring-1 focus:ring-white/20 transition-all ${errors.metric ? 'border-red-500/50' : 'border-white/10'}`}
          >
            {METRIC_OPTIONS.map(m => <option key={m} value={m} className="bg-[#1c1c1e]">{m}</option>)}
          </select>
          {form.metric === 'Custom' && (
            <input
              type="text"
              value={form.metricCustom}
              onChange={e => set('metricCustom', e.target.value)}
              placeholder="Describe your metric…"
              className={`mt-2 w-full bg-white/5 border rounded-xl px-4 py-3 text-sm text-white/80 placeholder:text-white/20 font-medium focus:outline-none focus:ring-1 focus:ring-white/20 transition-all ${errors.metricCustom ? 'border-red-500/50' : 'border-white/10'}`}
            />
          )}
        </div>

        <div>
          <label className="text-[11px] font-bold uppercase tracking-widest text-white/40 block mb-2">
            Current baseline (%) <span className="text-red-400">*</span>
          </label>
          <div className="relative">
            <input
              type="number"
              value={form.baseline}
              onChange={e => set('baseline', e.target.value)}
              placeholder="34"
              min="0.1" max="99.9" step="0.1"
              className={`w-full bg-white/5 border rounded-xl px-4 py-3 pr-8 text-sm text-white/80 placeholder:text-white/20 font-medium focus:outline-none focus:ring-1 focus:ring-white/20 transition-all ${errors.baseline ? 'border-red-500/50' : 'border-white/10'}`}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-white/25 text-sm font-bold">%</span>
          </div>
          {errors.baseline && <p className="text-xs text-red-400 mt-1 font-medium">{errors.baseline}</p>}
        </div>

        <div>
          <label className="text-[11px] font-bold uppercase tracking-widest text-white/40 block mb-2">
            Minimum detectable effect (pp) <span className="text-red-400">*</span>
            <span title="The smallest improvement that would justify shipping this change" className="ml-1 text-white/20 cursor-help">?</span>
          </label>
          <div className="relative">
            <input
              type="number"
              value={form.mde}
              onChange={e => set('mde', e.target.value)}
              placeholder="5"
              min="0.1" step="0.1"
              className={`w-full bg-white/5 border rounded-xl px-4 py-3 pr-10 text-sm text-white/80 placeholder:text-white/20 font-medium focus:outline-none focus:ring-1 focus:ring-white/20 transition-all ${errors.mde ? 'border-red-500/50' : 'border-white/10'}`}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-white/25 text-xs font-bold">pp</span>
          </div>
          {errors.mde && <p className="text-xs text-red-400 mt-1 font-medium">{errors.mde}</p>}
        </div>
      </div>

      {/* Live preview */}
      {previewN && (
        <div className="flex items-center gap-4 bg-white/[0.03] border border-white/[0.06] rounded-xl px-5 py-3">
          <span className="text-xs text-white/25 font-medium">Quick estimate →</span>
          <span className="text-sm font-bold text-white/60">
            {previewN.toLocaleString()} users/variant
          </span>
          {previewDays && (
            <>
              <span className="text-white/15">·</span>
              <span className="text-sm font-bold text-white/60">~{previewDays} days</span>
            </>
          )}
          {previewDays && previewDays < 14 && (
            <span className="text-xs text-orange-400 font-bold">(run ≥14 days min)</span>
          )}
        </div>
      )}

      {/* Advanced */}
      <div>
        <button
          type="button"
          onClick={() => setShowAdvanced(a => !a)}
          className="flex items-center gap-1.5 text-xs text-white/30 hover:text-white/50 font-semibold transition-colors"
        >
          {showAdvanced ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          Advanced options
        </button>

        {showAdvanced && (
          <div className="mt-4 grid grid-cols-3 gap-4">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-widest text-white/30 block mb-2">Daily subjects</label>
              <input
                type="number"
                value={form.dailySubjects}
                onChange={e => set('dailySubjects', e.target.value)}
                placeholder="200"
                min="1"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white/70 placeholder:text-white/20 font-medium focus:outline-none focus:ring-1 focus:ring-white/20"
              />
              <p className="text-[10px] text-white/20 font-medium mt-1">For duration estimate</p>
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-widest text-white/30 block mb-2">Significance</label>
              <select
                value={form.significance}
                onChange={e => set('significance', e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white/70 font-medium focus:outline-none focus:ring-1 focus:ring-white/20"
              >
                <option value="90" className="bg-[#1c1c1e]">90%</option>
                <option value="95" className="bg-[#1c1c1e]">95% (default)</option>
                <option value="99" className="bg-[#1c1c1e]">99%</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold uppercase tracking-widest text-white/30 block mb-2">Variants</label>
              <select
                value={form.numVariants}
                onChange={e => set('numVariants', e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white/70 font-medium focus:outline-none focus:ring-1 focus:ring-white/20"
              >
                <option value="2" className="bg-[#1c1c1e]">2 (A/B)</option>
                <option value="3" className="bg-[#1c1c1e]">3 (A/B/C)</option>
                <option value="4" className="bg-[#1c1c1e]">4 (A/B/C/D)</option>
              </select>
            </div>
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full py-4 bg-white text-black text-sm font-bold rounded-full hover:bg-white/90 transition-colors tracking-wide disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        {loading ? (
          <><Loader2 size={16} className="animate-spin" /> Generating plan…</>
        ) : (
          <><Sparkles size={15} /> Generate experiment plan</>
        )}
      </button>
    </form>
  );
}

export default function ABTestPage() {
  const [experiments,    setExperiments]    = useState([]);
  const [plan,           setPlan]           = useState(null);
  const [currentForm,    setCurrentForm]    = useState(null);
  const [currentSampleN, setCurrentSampleN] = useState(null);
  const [currentDays,    setCurrentDays]    = useState(null);
  const [loading,        setLoading]        = useState(false);
  const [error,          setError]          = useState(null);
  const [savedId,        setSavedId]        = useState(null);
  const [prefill,        setPrefill]        = useState({});
  const [activeView,     setActiveView]     = useState('form'); // 'form' | 'saved-detail'
  const [selectedExp,    setSelectedExp]    = useState(null);

  useEffect(() => {
    setExperiments(loadExperiments());
    // Read pre-fill from URL params
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const pf = {};
      if (params.get('feature'))     pf.feature  = params.get('feature');
      if (params.get('problem'))     pf.problem  = params.get('problem');
      if (params.get('metric'))      pf.metric   = params.get('metric');
      if (params.get('accountId'))   pf._accountId   = params.get('accountId');
      if (params.get('accountName')) pf._accountName = params.get('accountName');
      if (Object.keys(pf).length)    setPrefill(pf);
    }
  }, []);

  const refreshExperiments = useCallback(() => setExperiments(loadExperiments()), []);

  async function handleSubmit(form) {
    setError(null);
    setLoading(true);
    setSavedId(null);

    const effectiveMetric = form.metric === 'Custom' ? form.metricCustom : form.metric;
    const b = parseFloat(form.baseline);
    const m = parseFloat(form.mde);
    const nv = parseInt(form.numVariants || '2');
    const ds = parseFloat(form.dailySubjects);

    const n    = calcSampleSize(b, m, form.significance);
    const days = isNaN(ds) || ds <= 0 ? null : calcDuration(n, nv, ds);

    setCurrentForm(form);
    setCurrentSampleN(n);
    setCurrentDays(days);

    try {
      const result = await getExperimentPlan({
        feature:       form.feature,
        problem:       form.problem,
        metric:        effectiveMetric,
        baseline:      form.baseline,
        mde:           form.mde,
        significance:  form.significance,
        numVariants:   form.numVariants,
        dailySubjects: form.dailySubjects || null,
        requiredN:     n,
        estimatedDays: days,
      });
      setPlan(result);
      setActiveView('form');
    } catch (e) {
      setError('Failed to generate plan. Check your API key or try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleSave() {
    const effectiveMetric = currentForm.metric === 'Custom' ? currentForm.metricCustom : currentForm.metric;
    const exp = {
      id:                generateId(),
      createdAt:         new Date().toISOString(),
      linkedAccountId:   prefill._accountId   || null,
      linkedAccountName: prefill._accountName || null,
      feature:           currentForm.feature,
      problem:           currentForm.problem,
      metric:            effectiveMetric,
      baseline:          currentForm.baseline,
      mde:               currentForm.mde,
      significance:      currentForm.significance,
      numVariants:       currentForm.numVariants,
      dailySubjects:     currentForm.dailySubjects || null,
      sampleN:           currentSampleN,
      estimatedDays:     currentDays,
      status:            'Draft',
      result:            null,
      plan,
    };
    saveExperiment(exp);
    setSavedId(exp.id);
    refreshExperiments();
  }

  function handleSelectExp(exp) {
    setSelectedExp(exp);
    setActiveView('saved-detail');
    setPlan(exp.plan);
    setCurrentForm({ feature: exp.feature, problem: exp.problem, metric: exp.metric, baseline: exp.baseline, mde: exp.mde, significance: exp.significance, numVariants: exp.numVariants });
    setCurrentSampleN(exp.sampleN);
    setCurrentDays(exp.estimatedDays);
    setSavedId(exp.id);
  }

  function handleDeleteExp(id) {
    deleteExperiment(id);
    refreshExperiments();
    if (selectedExp?.id === id) {
      setActiveView('form');
      setSelectedExp(null);
    }
  }

  function handleUpdateStatus(status) {
    if (!savedId) return;
    updateExperiment(savedId, { status });
    refreshExperiments();
    setSelectedExp(e => e ? { ...e, status } : e);
  }

  function handleUpdateResult(result) {
    if (!savedId) return;
    updateExperiment(savedId, { result });
    refreshExperiments();
    setSelectedExp(e => e ? { ...e, result } : e);
  }

  function resetToNewForm() {
    setPlan(null);
    setSavedId(null);
    setSelectedExp(null);
    setActiveView('form');
    setError(null);
  }

  const currentStatus = selectedExp?.status || (savedId ? experiments.find(e => e.id === savedId)?.status : 'Draft') || 'Draft';
  const currentResult = selectedExp?.result || (savedId ? experiments.find(e => e.id === savedId)?.result : null);

  return (
    <div className="min-h-full bg-black p-8">
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <FlaskConical size={20} className="text-white/40" />
              <h2 className="text-3xl font-extrabold text-white tracking-tight">Experiment Designer</h2>
            </div>
            <p className="text-sm text-white/40 font-medium">Describe any product decision — get a complete, ready-to-run AB test plan.</p>
          </div>
          {plan && (
            <button
              onClick={resetToNewForm}
              className="flex items-center gap-1.5 text-xs font-bold text-white/30 hover:text-white/60 px-3 py-2 rounded-xl border border-white/10 hover:border-white/20 transition-all"
            >
              <RotateCcw size={12} />
              New experiment
            </button>
          )}
        </div>

        {/* Saved experiments */}
        {experiments.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-[11px] font-bold uppercase tracking-widest text-white/25">Saved experiments ({experiments.length})</p>
              {activeView === 'saved-detail' && (
                <button onClick={resetToNewForm} className="text-xs text-white/30 hover:text-white/60 font-semibold transition-colors">
                  ← New experiment
                </button>
              )}
            </div>
            <div className="space-y-2">
              {experiments.map(exp => (
                <ExperimentCard
                  key={exp.id}
                  exp={exp}
                  onSelect={handleSelectExp}
                  onDelete={handleDeleteExp}
                />
              ))}
            </div>
          </div>
        )}

        {/* Pre-fill notice */}
        {prefill._accountName && !plan && (
          <div className="flex items-center gap-3 bg-white/[0.04] border border-white/[0.08] rounded-2xl px-5 py-3">
            <ArrowRight size={13} className="text-white/30 flex-shrink-0" />
            <p className="text-xs text-white/50 font-medium">
              Pre-filled from <span className="text-white/70 font-bold">{prefill._accountName}</span> — review and adjust any field before generating.
            </p>
          </div>
        )}

        {/* Main content */}
        {!plan ? (
          <div className="bg-[#1c1c1e] border border-white/[0.08] rounded-2xl p-7">
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/30 mb-6">New Experiment</p>
            <ExperimentForm
              initialValues={prefill}
              onSubmit={handleSubmit}
              loading={loading}
            />
            {error && (
              <div className="mt-4 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
                <p className="text-sm text-red-400 font-medium">{error}</p>
              </div>
            )}
          </div>
        ) : (
          <PlanOutput
            plan={plan}
            sampleSize={currentSampleN}
            estimatedDays={currentDays}
            numVariants={currentForm?.numVariants || '2'}
            metric={currentForm?.metric === 'Custom' ? currentForm?.metricCustom : currentForm?.metric}
            baseline={currentForm?.baseline}
            mde={currentForm?.mde}
            significance={currentForm?.significance || '95'}
            onSave={handleSave}
            saved={!!savedId}
            onUpdateStatus={handleUpdateStatus}
            onUpdateResult={handleUpdateResult}
            currentStatus={currentStatus}
            currentResult={currentResult}
          />

        )}
      </div>
    </div>
  );
}
