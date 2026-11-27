import React, { useMemo, useState } from 'react';
import { Activity, ShieldCheck, Home } from 'lucide-react';
import {
  calculateInhalationImpact,
  type ActivityIntensity,
} from '../../utils/exposureCalculator';

interface ExposureCalculatorProps {
  readonly pm25Value: number;
}

const INTENSITIES: readonly { value: ActivityIntensity; label: string; desc: string }[] = [
  { value: 'rest', label: 'Resting', desc: '8 L/min' },
  { value: 'moderate_walk', label: 'Brisk Walk', desc: '22 L/min' },
  { value: 'vigorous_run', label: 'Vigorous Run', desc: '55 L/min' },
];

/**
 * Personal Exposure Estimator Component
 *
 * Allows users to model their PM2.5 inhalation mass across varying activity levels
 * and compares unprotected outdoor exposure against indoor HEPA filtration and N95 masks.
 */
export const ExposureCalculator: React.FC<ExposureCalculatorProps> = ({ pm25Value }) => {
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [intensity, setIntensity] = useState<ActivityIntensity>('moderate_walk');

  const estimate = useMemo(
    () => calculateInhalationImpact(pm25Value, durationMinutes, intensity),
    [pm25Value, durationMinutes, intensity],
  );

  return (
    <section
      aria-labelledby="exposure-calc-heading"
      className="p-6 rounded-3xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-sm transition-colors"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/70 text-teal-600 dark:text-teal-400">
              <Activity className="w-5 h-5" aria-hidden="true" />
            </span>
            <h2
              id="exposure-calc-heading"
              className="text-lg font-bold text-slate-900 dark:text-white"
            >
              Personal Respiratory Inhalation Estimator
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Compare estimated PM2.5 inhalation dosage at{' '}
            <span className="font-semibold text-slate-900 dark:text-white">
              {pm25Value.toFixed(1)} µg/m³
            </span>{' '}
            across physical activity and protective barriers.
          </p>
        </div>

        {/* Activity Intensity Selector */}
        <div
          role="group"
          aria-label="Activity exertion intensity"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-700/60 rounded-2xl"
        >
          {INTENSITIES.map((item) => {
            const isSelected = intensity === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setIntensity(item.value)}
                aria-pressed={isSelected}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-all ${
                  isSelected
                    ? 'bg-white dark:bg-slate-800 text-teal-600 dark:text-teal-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Duration Range Slider */}
      <div className="mb-6">
        <div className="flex items-center justify-between text-sm mb-2">
          <label
            htmlFor="exposure-duration-slider"
            className="font-medium text-slate-700 dark:text-slate-300"
          >
            Activity Duration
          </label>
          <span className="font-mono tabular-nums text-slate-900 dark:text-white font-bold">
            {durationMinutes} min ({estimate.ventilationLitersPerMin} L/min ventilation)
          </span>
        </div>
        <input
          id="exposure-duration-slider"
          type="range"
          min="10"
          max="180"
          step="5"
          value={durationMinutes}
          onChange={(e) => setDurationMinutes(Number(e.target.value))}
          aria-valuemin={10}
          aria-valuemax={180}
          aria-valuenow={durationMinutes}
          aria-valuetext={`${durationMinutes} minutes`}
          className="w-full accent-teal-600 dark:accent-teal-400 cursor-pointer"
        />
        <div className="flex justify-between text-xs text-slate-400 mt-1" aria-hidden="true">
          <span>10 min</span>
          <span>60 min (1h)</span>
          <span>120 min (2h)</span>
          <span>180 min (3h)</span>
        </div>
      </div>

      {/* Inhalation Comparison Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Unprotected Outdoor */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Unprotected Outdoor
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" aria-hidden="true" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {estimate.outdoorInhaledUg}{' '}
            <span className="text-xs font-medium text-slate-500">µg inhaled</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Direct ambient respiratory intake without protective barrier.
          </p>
        </div>

        {/* Indoor HEPA Filtered */}
        <div className="p-4 rounded-2xl bg-teal-50/50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Indoor HEPA Filtered</span>
            </div>
            <span className="text-xs font-bold text-teal-600 dark:text-teal-400">-55%</span>
          </div>
          <div className="text-2xl font-black text-teal-700 dark:text-teal-300">
            {estimate.indoorFilteredUg}{' '}
            <span className="text-xs font-medium text-teal-600/70">µg inhaled</span>
          </div>
          <p className="text-xs text-teal-600/80 dark:text-teal-400/80 mt-1">
            Windows sealed with operational mechanical filtration.
          </p>
        </div>

        {/* N95 Respirator */}
        <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Fitted N95 Mask</span>
            </div>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">-88%</span>
          </div>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
            {estimate.n95ProtectedUg}{' '}
            <span className="text-xs font-medium text-emerald-600/70">µg inhaled</span>
          </div>
          <p className="text-xs text-emerald-600/80 dark:text-emerald-400/80 mt-1">
            Certified particulate respirator with airtight perimeter seal.
          </p>
        </div>
      </div>
    </section>
  );
};
