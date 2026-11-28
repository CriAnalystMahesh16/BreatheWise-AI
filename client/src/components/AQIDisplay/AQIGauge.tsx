import React from 'react';
import { AirQualityData } from '../../types';
import { getAQIUIInfo } from '../../utils/aqiUtils';
import { Activity, Sparkles } from 'lucide-react';

interface AQIGaugeProps {
  data: AirQualityData;
}

export const AQIGauge: React.FC<AQIGaugeProps> = ({ data }) => {
  const ui = getAQIUIInfo(data.aqi);

  // SVG Gauge calculations
  // Gauge arc from 180 to 0 degrees (radius 80, stroke 14)
  const radius = 80;
  const strokeWidth = 14;
  const normalizedValue = Math.min(Math.max(data.aqi, 0), 350);
  const percentage = normalizedValue / 350;
  const circumference = Math.PI * radius;
  const strokeDashoffset = circumference * (1 - percentage);

  return (
    <article
      className="bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-700/80 relative overflow-hidden transition-all"
      aria-labelledby="aqi-card-heading"
      aria-label={ui.accessibleSummary}
    >
      <div className="flex flex-col md:flex-row items-center justify-between gap-6">
        {/* Left Side: Score & Gauge */}
        <div className="flex flex-col items-center text-center">
          <div className="relative w-52 h-32 flex items-end justify-center mb-2">
            <svg
              className="w-52 h-44 -rotate-180 transform overflow-visible"
              viewBox="0 0 200 110"
              aria-hidden="true"
            >
              {/* Background Arc */}
              <path
                d="M 20 100 A 80 80 0 0 1 180 100"
                fill="none"
                stroke="currentColor"
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                className="text-slate-100 dark:text-slate-700"
              />
              {/* Value Arc */}
              <path
                d="M 20 100 A 80 80 0 0 1 180 100"
                fill="none"
                stroke="currentColor"
                strokeWidth={strokeWidth}
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                className={`${ui.badgeBg} transition-all duration-1000 ease-out`}
              />
            </svg>

            {/* Inner Content */}
            <div className="absolute inset-0 flex flex-col items-center justify-end pb-1">
              <span className="text-5xl sm:text-6xl font-black tracking-tight text-slate-900 dark:text-white">
                {data.aqi}
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Universal AQI
              </span>
            </div>
          </div>

          {/* Accessible Category Badge */}
          <div
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-bold shadow-sm ${ui.badgeBg} ${ui.badgeText}`}
            role="status"
            aria-live="polite"
          >
            <span aria-hidden="true">{ui.iconSymbol}</span>
            <span>{ui.title}</span>
          </div>
        </div>

        {/* Right Side: Details & Health Summary */}
        <div className="flex-1 space-y-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400 flex items-center gap-1">
                <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                Live Real-Time Conditions
              </span>
            </div>
            <h1 id="aqi-card-heading" className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {data.locationName}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {ui.description}
            </p>
          </div>

          {/* Dominant Pollutant Callout */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-750/50 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
            <div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                Dominant Air Contaminant
              </span>
              <span className="text-base font-bold text-slate-900 dark:text-white uppercase">
                {data.dominantPollutant}
              </span>
            </div>
            <div className="text-right">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                Health Impact Status
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                {data.aqi > 100 ? 'Exertion Warning' : 'Normal Exposure Safe'}
              </span>
            </div>
          </div>

          {/* Accessible Screen Reader Narrative */}
          <div className="p-3 rounded-xl bg-teal-50/60 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/60 text-xs text-teal-900 dark:text-teal-200 flex items-start gap-2">
            <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              <strong>Accessibility Note: </strong>
              {ui.accessibleSummary}
            </p>
          </div>
        </div>
      </div>
    </article>
  );
};
