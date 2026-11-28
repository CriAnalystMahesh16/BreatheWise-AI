import React, { useState, useEffect, useCallback } from 'react';
import { Sparkles, ShieldAlert, CheckCircle2, RefreshCw, Wind, Home, AlertCircle } from 'lucide-react';
import { DailyHealthPlan, HealthProfile } from '../../types';
import { clientApi } from '../../api/clientApi';

interface PersonalizedPlanViewProps {
  latitude: number;
  longitude: number;
  profile: HealthProfile;
  locationName: string;
}

export const PersonalizedPlanView: React.FC<PersonalizedPlanViewProps> = ({
  latitude,
  longitude,
  profile,
  locationName,
}) => {
  const [plan, setPlan] = useState<DailyHealthPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPlan = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await clientApi.generateDailyPlan(latitude, longitude, profile, locationName);
      setPlan(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate personalized plan.');
    } finally {
      setLoading(false);
    }
  }, [latitude, longitude, profile, locationName]);

  useEffect(() => {
    fetchPlan();
  }, [fetchPlan]);

  const getRiskBadge = (level: DailyHealthPlan['riskLevel']) => {
    switch (level) {
      case 'LOW':
        return 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800';
      case 'MODERATE':
        return 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800';
      case 'HIGH':
        return 'bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-300 border-orange-300 dark:border-orange-800';
      case 'CRITICAL':
        return 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800';
    }
  };

  const getActivityBadge = (rating: string) => {
    switch (rating) {
      case 'OPTIMAL':
        return 'bg-emerald-600 text-white';
      case 'ACCEPTABLE':
        return 'bg-blue-600 text-white';
      case 'RESTRICTED':
        return 'bg-amber-600 text-white';
      case 'AVOID':
        return 'bg-rose-600 text-white';
      default:
        return 'bg-slate-600 text-white';
    }
  };

  return (
    <section className="mt-8 bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-700/80" aria-labelledby="plan-heading">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-700/60">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-purple-600 dark:text-purple-400" aria-hidden="true" />
            <h2 id="plan-heading" className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Gemini AI Personalized Daily Health Plan
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time environmental synthesis customized to your personal respiratory sensitivity profile
          </p>
        </div>

        <button
          onClick={fetchPlan}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white shadow-sm disabled:opacity-50 transition"
          aria-label="Regenerate action plan with Gemini"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{loading ? 'Synthesizing with Gemini...' : 'Regenerate Plan'}</span>
        </button>
      </div>

      {loading && !plan ? (
        <div className="py-12 flex flex-col items-center justify-center text-center">
          <div className="w-12 h-12 rounded-2xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center animate-pulse mb-3">
            <Sparkles className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Synthesizing air quality & health variables with Gemini...
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Analyzing {locationName} forecast against asthma, allergies, and lifestyle factors.
          </p>
        </div>
      ) : error ? (
        <div className="my-6 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <p>{error}</p>
        </div>
      ) : plan ? (
        <div className="mt-6 space-y-6">
          {/* Executive Summary & Risk Badge */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-750/50 border border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Clinical Health Outlook
              </span>
              <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white leading-relaxed">
                {plan.summary}
              </p>
            </div>
            <div className="shrink-0">
              <span className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider border ${getRiskBadge(plan.riskLevel)}`}>
                <ShieldAlert className="w-4 h-4" />
                Risk Level: {plan.riskLevel}
              </span>
            </div>
          </div>

          {/* Personalized Specific Warnings */}
          {plan.personalizedWarnings.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Personalized Risk Alerts for Your Profile
              </h3>
              <div className="space-y-2">
                {plan.personalizedWarnings.map((warning, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{warning}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Hourly Activity Windows */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
              Targeted Daily Activity Windows
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {plan.hourlySchedule.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                      {item.timeWindow}
                    </span>
                    <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${getActivityBadge(item.activityRating)}`}>
                      {item.activityRating}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-normal">
                    {item.guidance}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Action Cards (Outdoor, Indoor, Masks, Purifiers) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-850">
              <span className="text-xs font-bold text-teal-700 dark:text-teal-300 flex items-center gap-1.5 mb-1.5">
                <Wind className="w-4 h-4" />
                Outdoor Activity Guidance
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {plan.outdoorGuidance}
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-850">
              <span className="text-xs font-bold text-teal-700 dark:text-teal-300 flex items-center gap-1.5 mb-1.5">
                <Home className="w-4 h-4" />
                Indoor Ventilation Protocol
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {plan.indoorVentilation}
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-850">
              <span className="text-xs font-bold text-teal-700 dark:text-teal-300 flex items-center gap-1.5 mb-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Respirator Mask Guidance (N95 / KN95)
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {plan.maskAdvice}
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-850">
              <span className="text-xs font-bold text-teal-700 dark:text-teal-300 flex items-center gap-1.5 mb-1.5">
                <Wind className="w-4 h-4" />
                HEPA Purifier Operation Mode
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {plan.purifierGuidance}
              </p>
            </div>
          </div>

          {/* Engine Source Badge & Legal Disclaimer */}
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-750/40 text-[11px] text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border border-slate-200 dark:border-slate-700/60">
            <span>
              Engine: <strong>{plan.source === 'GEMINI_AI_LIVE' ? 'Google Gemini 1.5 Flash (Live Inference)' : 'Deterministic Safety Engine (Offline Standard)'}</strong>
            </span>
            <span className="italic">
              {plan.medicalDisclaimer}
            </span>
          </div>
        </div>
      ) : null}
    </section>
  );
};
