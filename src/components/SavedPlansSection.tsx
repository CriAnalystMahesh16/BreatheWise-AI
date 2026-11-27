import React from 'react';
import { Trash2 } from 'lucide-react';
import { SENSITIVITY_LABELS } from '../shared/airQualityUtils.ts';
import type { SavedPlanDoc } from '../shared/types.ts';

interface SavedPlansSectionProps {
  savedPlans: SavedPlanDoc[];
  onRemovePlan: (planId: string) => void;
}

/**
 * Displays the signed-in user's Firestore-synced daily air quality plans with delete controls.
 */
export const SavedPlansSection: React.FC<SavedPlansSectionProps> = ({
  savedPlans,
  onRemovePlan,
}) => {
  if (savedPlans.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="saved-plans-heading"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <h2
        id="saved-plans-heading"
        className="text-base font-semibold text-slate-900 mb-4"
      >
        Saved Daily Plans ({savedPlans.length})
      </h2>
      <div className="divide-y divide-slate-200">
        {savedPlans.map((item) => (
          <div
            key={item.planId}
            className="py-3.5 flex items-start justify-between gap-4"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-medium text-slate-900">
                  {item.locationLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  AQI {item.aqiSnapshot}
                </span>
                <span aria-hidden="true">·</span>
                <span>{SENSITIVITY_LABELS[item.sensitivityProfile]}</span>
              </div>
              <p className="text-sm text-slate-700 mt-1">{item.summary}</p>
              <p className="text-xs text-teal-800 mt-1">
                Best window: {item.bestWindow}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onRemovePlan(item.planId)}
              aria-label={`Delete saved plan for ${item.locationLabel}`}
              className="p-2 text-slate-500 hover:text-rose-700 rounded-lg hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
};
