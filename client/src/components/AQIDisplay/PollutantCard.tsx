import React, { useState } from 'react';
import { PollutantDetail } from '../../types';
import { formatPollutantName } from '../../utils/aqiUtils';
import { Info, HelpCircle } from 'lucide-react';

interface PollutantCardProps {
  pollutants: PollutantDetail[];
}

export const PollutantCard: React.FC<PollutantCardProps> = ({ pollutants }) => {
  const [selectedPollutant, setSelectedPollutant] = useState<PollutantDetail | null>(null);

  const formatUnits = (units: string) => {
    switch (units) {
      case 'MICROGRAMS_PER_CUBIC_METER':
        return 'µg/m³';
      case 'PARTS_PER_BILLION':
        return 'ppb';
      case 'PARTS_PER_MILLION':
        return 'ppm';
      default:
        return units;
    }
  };

  return (
    <section className="mt-6" aria-labelledby="pollutants-heading">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 id="pollutants-heading" className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Info className="w-5 h-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            Key Atmospheric Pollutant Concentrations
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time pollutant breakdown per Google Maps Air Quality platform
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {pollutants.map((p) => {
          const { label, sub } = formatPollutantName(p.code);
          return (
            <button
              key={p.code}
              type="button"
              onClick={() => setSelectedPollutant(selectedPollutant?.code === p.code ? null : p)}
              aria-expanded={selectedPollutant?.code === p.code}
              className={`p-3.5 rounded-2xl border text-left transition-all ${
                selectedPollutant?.code === p.code
                  ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/40 shadow-sm ring-1 ring-teal-500'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-black text-sm text-slate-900 dark:text-white">
                  {label}
                </span>
                <HelpCircle className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mb-1">
                {sub}
              </p>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {p.concentration}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  {formatUnits(p.units)}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Expanded Pollutant Educational Details */}
      {selectedPollutant && (
        <div
          className="mt-3 p-4 rounded-2xl bg-teal-50/60 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs text-slate-700 dark:text-slate-200 space-y-2 animate-in fade-in"
          role="region"
          aria-label={`Details for ${selectedPollutant.displayName}`}
        >
          <div className="flex items-center justify-between font-bold text-teal-900 dark:text-teal-200">
            <span>{selectedPollutant.fullName || selectedPollutant.displayName}</span>
            <button
              onClick={() => setSelectedPollutant(null)}
              className="text-slate-500 hover:text-slate-800 dark:hover:text-white px-2 py-0.5 rounded text-xs"
            >
              Close
            </button>
          </div>
          {selectedPollutant.sources && (
            <p>
              <strong>Common Sources: </strong>
              {selectedPollutant.sources}
            </p>
          )}
          {selectedPollutant.healthEffects && (
            <p>
              <strong>Respiratory Health Impact: </strong>
              {selectedPollutant.healthEffects}
            </p>
          )}
        </div>
      )}
    </section>
  );
};
