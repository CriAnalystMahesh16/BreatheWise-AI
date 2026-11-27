import React, { useMemo, useState } from 'react';
import { Activity, Home, ShieldCheck } from 'lucide-react';
import { getSegmentedButtonClasses } from '../lib/uiClasses.ts';
import { calculateInhalationImpact } from '../shared/airQualityUtils.ts';
import type { ActivityIntensity } from '../shared/types.ts';

interface ExposureCalculatorProps {
  pm25Value: number;
  isEstimated?: boolean;
}

const INTENSITIES: Array<{ value: ActivityIntensity; label: string }> = [
  { value: 'rest', label: 'Resting' },
  { value: 'moderate_walk', label: 'Brisk Walk' },
  { value: 'vigorous_run', label: 'Vigorous Run' },
];

export const ExposureCalculator: React.FC<ExposureCalculatorProps> = ({
  pm25Value,
  isEstimated = false,
}) => {
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [intensity, setIntensity] = useState<ActivityIntensity>('moderate_walk');

  const estimate = useMemo(
    () => calculateInhalationImpact(pm25Value, durationMinutes, intensity),
    [pm25Value, durationMinutes, intensity],
  );

  return (
    <section
      aria-labelledby="exposure-calc-heading"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <h2
            id="exposure-calc-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Personal Exposure Estimator
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Compare estimated PM2.5 inhalation dose at{' '}
            <span className="font-mono tabular-nums font-medium text-slate-900">
              {pm25Value.toFixed(1)} µg/m³
            </span>
            {isEstimated ? ' (reference estimate — no local PM2.5 sensor)' : ''}{' '}
            across indoor filtration and N95 protection.
          </p>
        </div>
        <div
          role="group"
          aria-label="Activity intensity"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          {INTENSITIES.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setIntensity(item.value)}
              aria-pressed={intensity === item.value}
              className={getSegmentedButtonClasses(intensity === item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-6">
        <div className="flex items-center justify-between text-sm mb-2">
          <label htmlFor="exposure-duration-slider" className="font-medium text-slate-700">
            Session Duration
          </label>
          <span className="font-mono tabular-nums text-slate-900 font-semibold">
            {durationMinutes} min ({estimate.ventilationLitersPerMin} L/min ventilation)
          </span>
        </div>
        <input
          id="exposure-duration-slider"
          type="range"
          min={15}
          max={120}
          step={15}
          value={durationMinutes}
          aria-valuetext={`${durationMinutes} minutes at ${estimate.ventilationLitersPerMin} liters per minute`}
          onChange={(e) => setDurationMinutes(Number(e.target.value))}
          className="w-full accent-teal-700 cursor-pointer h-2 bg-slate-200 rounded-lg"
        />
        <div className="flex justify-between text-xs font-mono tabular-nums text-slate-600 mt-1">
          <span>15m</span>
          <span>45m</span>
          <span>75m</span>
          <span>120m</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <Activity className="w-4 h-4 text-slate-700 shrink-0" aria-hidden="true" />
            <span>Unfiltered Outdoors</span>
          </div>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-2">
            {estimate.outdoorInhaledUg} <span className="text-sm font-normal text-slate-600">µg PM2.5</span>
          </p>
          <p className="text-xs text-slate-600 mt-1">
            Baseline inhaled dose during {durationMinutes}m session
          </p>
        </div>

        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <Home className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
            <span>Closed-Window Indoors</span>
          </div>
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-2">
            {estimate.indoorFilteredUg} <span className="text-sm font-normal text-slate-600">µg PM2.5</span>
          </p>
          <p className="text-xs text-slate-600 mt-1">
            ~55% lower exposure with standard building envelope
          </p>
        </div>

        <div className="p-4 rounded-lg bg-teal-50/60 border border-teal-200">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-900">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
            <span>Well-Fitted N95 / KN95</span>
          </div>
          <p className="font-mono tabular-nums text-2xl font-semibold text-teal-950 mt-2">
            {estimate.n95ProtectedUg} <span className="text-sm font-normal text-teal-800">µg PM2.5</span>
          </p>
          <p className="text-xs text-teal-900 mt-1">
            ~88% reduction in fine particulate intake outdoors
          </p>
        </div>
      </div>

      <p className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600 leading-relaxed">
        <strong className="font-medium text-slate-800">Modeling assumptions:</strong>{' '}
        Adult minute ventilation of 8 L/min (resting), 22 L/min (brisk walk), and 55 L/min (vigorous run);
        55% indoor envelope attenuation; 88% well-fitted N95/KN95 filtration.
        {estimate.equivalentCigaretteFraction > 0 && (
          <>
            {' '}
            Reference daily-rate equivalent: ~{estimate.equivalentCigaretteFraction} cigarettes/day
            at steady exposure (Berkeley Earth 22 µg/m³ benchmark).
          </>
        )}{' '}
        Educational planning estimate only — actual dose varies with mask seal, room HVAC/HEPA filtration, and individual physiology.
      </p>
    </section>
  );
};
