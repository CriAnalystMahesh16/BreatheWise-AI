import React, { useState } from 'react';
import { Bookmark, Check, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext.tsx';
import { useAbortableRequest } from '../hooks/useAbortableRequest.ts';
import { generateDailyPlan } from '../lib/apiClient.ts';
import {
  extractPm25Value,
  SENSITIVITY_LABELS,
  selectPrimaryIndex,
} from '../shared/airQualityUtils.ts';
import { getErrorMessage } from '../shared/errorUtils.ts';
import type {
  AirQualitySnapshot,
  AqiStandard,
  DailyPlanOutput,
  SensitivityProfile,
} from '../shared/types.ts';
import { SavedPlansSection } from './SavedPlansSection.tsx';

interface DailyPlanPanelProps {
  snapshot: AirQualitySnapshot | null;
  uvIndex?: number;
  sensitivityProfile: SensitivityProfile;
  aqiStandard: AqiStandard;
  bestWindow: string;
}

export const DailyPlanPanel: React.FC<DailyPlanPanelProps> = ({
  snapshot,
  uvIndex,
  sensitivityProfile,
  aqiStandard,
  bestWindow,
}) => {
  const { user, savedPlans, savePlan, removePlan, signInWithGoogle } = useFirebase();
  const [plannedActivities, setPlannedActivities] = useState(
    'Morning commute, 30-minute outdoor walk, evening groceries',
  );
  const [plan, setPlan] = useState<DailyPlanOutput | null>(null);
  const [cacheHit, setCacheHit] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const { start: startRequest, finish: finishRequest } = useAbortableRequest();

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snapshot || isGenerating) return;

    const controller = startRequest();
    setIsGenerating(true);
    setError(null);
    setSavedNotice(false);

    const { index, matchedStandard } = selectPrimaryIndex(
      snapshot.indexes,
      aqiStandard,
    );

    try {
      const res = await generateDailyPlan(
        {
          locationLabel: snapshot.location.label,
          latitude: snapshot.location.latitude,
          longitude: snapshot.location.longitude,
          sensitivityProfile,
          aqiStandard: matchedStandard,
          currentAqi: index.aqi,
          aqiCategory: index.category,
          dominantPollutant: index.dominantPollutant || 'pm25',
          pm25Value: extractPm25Value(snapshot),
          uvIndex,
          bestWindow,
          plannedActivities,
          dataSource: snapshot.dataSource,
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setPlan(res.plan);
      setCacheHit(res.cacheHit);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(getErrorMessage(err, 'Unable to generate personalized daily plan.'));
    } finally {
      if (finishRequest(controller)) {
        setIsGenerating(false);
      }
    }
  };

  const handleSavePlan = async () => {
    if (!plan || !snapshot || !user) return;
    const { index } = selectPrimaryIndex(snapshot.indexes, aqiStandard);
    await savePlan({
      locationLabel: snapshot.location.label,
      aqiSnapshot: index.aqi,
      sensitivityProfile,
      summary: plan.summary,
      bestWindow: plan.bestWindow,
      recommendations: plan.recommendations,
      dataSource: snapshot.dataSource,
    });
    setSavedNotice(true);
  };

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="daily-plan-heading"
        className="bg-white border border-slate-200 rounded-xl p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <h1
              id="daily-plan-heading"
              className="text-lg font-semibold text-slate-900"
            >
              Personalized Daily Exposure Plan
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Tailored schedule for{' '}
              <strong className="font-medium text-slate-900">
                {SENSITIVITY_LABELS[sensitivityProfile]}
              </strong>{' '}
              in {snapshot?.location.label ?? 'selected area'}, grounded in current
              pollutant readings and cleanest forecast windows.
            </p>
          </div>
        </div>

        <form onSubmit={handleGenerate} className="space-y-4">
          <div>
            <label
              htmlFor="planned-activities-input"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Planned Outdoor &amp; Commute Activities
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                id="planned-activities-input"
                type="text"
                maxLength={240}
                value={plannedActivities}
                onChange={(e) => setPlannedActivities(e.target.value)}
                placeholder="e.g., 5km morning jog, school pickup, bike commute"
                className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={isGenerating || !snapshot}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Generating Plan...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    Generate Plan
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="mt-4 p-4 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-900 flex items-start gap-2.5"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {plan && (
          <div className="mt-6 pt-6 border-t border-slate-200 space-y-6" aria-live="polite">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{plan.riskLevelLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>Model: {plan.model}</span>
                  {cacheHit && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Cached response</span>
                    </>
                  )}
                </div>
                <h2 className="text-xl font-semibold text-slate-900 mt-1">
                  {plan.headline}
                </h2>
                <p className="text-sm text-slate-700 mt-2 max-w-3xl leading-relaxed">
                  {plan.summary}
                </p>
              </div>

              {user ? (
                <button
                  type="button"
                  onClick={handleSavePlan}
                  disabled={savedNotice}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {savedNotice ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                      Saved to Profile
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-4 h-4 text-teal-700" aria-hidden="true" />
                      Save Plan
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Bookmark className="w-4 h-4 text-teal-700" aria-hidden="true" />
                  Sign in to Save Plan
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {plan.timeBlocks.map((block, idx) => (
                <div
                  key={`${block.timeRange}-${idx}`}
                  className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col justify-between"
                >
                  <div>
                    <p className="font-mono text-xs font-medium text-teal-800">
                      {block.timeRange}
                    </p>
                    <h3 className="text-sm font-semibold text-slate-900 mt-1">
                      {block.activity}
                    </h3>
                    <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                      {block.guidance}
                    </p>
                  </div>
                  <p className="text-xs text-slate-600 mt-3 pt-2.5 border-t border-slate-200">
                    Precaution: {block.precaution}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2.5">
                  Actionable Recommendations
                </h3>
                <ul className="space-y-2 text-sm text-slate-700 list-disc pl-5">
                  {plan.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2.5">
                  Indoor Air &amp; Filtration Checklist
                </h3>
                <ul className="space-y-2 text-sm text-slate-700 list-disc pl-5">
                  {plan.indoorAirActions.map((act, i) => (
                    <li key={i}>{act}</li>
                  ))}
                </ul>
              </div>
            </div>

            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
              {plan.safetyDisclaimer}
            </p>
          </div>
        )}
      </section>

      {user && (
        <SavedPlansSection
          savedPlans={savedPlans}
          onRemovePlan={removePlan}
        />
      )}
    </div>
  );
};
