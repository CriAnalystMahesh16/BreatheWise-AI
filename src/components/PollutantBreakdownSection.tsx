import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  computePollutantGuidelineRatio,
  type PollutantGuidelineCheck,
} from '../shared/airQualityUtils.ts';
import type { AirQualitySnapshot, SolarUvTelemetry } from '../shared/types.ts';
import { SolarUvCard } from './SolarUvCard.tsx';

interface PollutantBreakdownSectionProps {
  snapshot: AirQualitySnapshot | null;
  solarUv: SolarUvTelemetry | null;
  isLoadingData: boolean;
}

const STATUS_BADGE_CLASSES: Record<PollutantGuidelineCheck['statusLabel'], string> = {
  High: 'bg-rose-50 text-rose-900 border-rose-300',
  Elevated: 'bg-amber-50 text-amber-950 border-amber-300',
  'Within Guideline': 'bg-emerald-50 text-emerald-900 border-emerald-300',
};

const STATUS_BAR_CLASSES: Record<PollutantGuidelineCheck['statusLabel'], string> = {
  High: 'bg-rose-600',
  Elevated: 'bg-amber-600',
  'Within Guideline': 'bg-teal-600',
};

/**
 * Displays UV Index & Solar API irradiance alongside measured pollutant concentrations
 * benchmarked against WHO reference guidelines.
 */
export const PollutantBreakdownSection: React.FC<PollutantBreakdownSectionProps> = ({
  snapshot,
  solarUv,
  isLoadingData,
}) => {
  const [expandedPollutant, setExpandedPollutant] = useState<string | null>(null);

  if (!((snapshot && snapshot.pollutants.length > 0) || solarUv)) {
    return null;
  }

  return (
    <section
      aria-labelledby="pollutants-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="pollutants-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Pollutants, UV Index &amp; Solar Exposure
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Measured pollutant concentrations benchmarked against WHO guidelines
            alongside current UV index and Google Solar API annual sunshine
            potential.
          </p>
        </div>
      </div>

      <SolarUvCard telemetry={solarUv} loading={isLoadingData} />

      {snapshot && snapshot.pollutants.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {snapshot.pollutants.map((pol) => {
            const val = pol.concentration?.value ?? 0;
            const unit =
              pol.concentration?.units === 'MICROGRAMS_PER_CUBIC_METER'
                ? 'µg/m³'
                : 'ppb';
            const check = computePollutantGuidelineRatio(pol.code, val);
            const isExpanded = expandedPollutant === pol.code;

            return (
              <div
                key={pol.code}
                className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {pol.displayName}
                      </h3>
                      <p className="text-xs text-slate-600">{pol.fullName}</p>
                    </div>
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded border whitespace-nowrap shrink-0 ${STATUS_BADGE_CLASSES[check.statusLabel]}`}
                    >
                      {check.statusLabel}
                    </span>
                  </div>

                  <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900 mt-3">
                    {val.toFixed(1)}{' '}
                    <span className="text-xs font-normal text-slate-600">{unit}</span>
                  </p>

                  <div className="mt-2.5">
                    <div
                      role="progressbar"
                      aria-label={`${pol.displayName} relative to WHO guideline`}
                      aria-valuenow={Math.min(100, check.percentOfGuideline)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuetext={`${check.percentOfGuideline}% of ${check.guidelineValue} ${check.unitLabel}, ${check.statusLabel}`}
                      className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden"
                    >
                      <div
                        className={`h-full rounded-full ${STATUS_BAR_CLASSES[check.statusLabel]}`}
                        style={{
                          width: `${Math.min(100, check.percentOfGuideline)}%`,
                        }}
                      />
                    </div>
                    <p className="font-mono tabular-nums text-[11px] text-slate-600 mt-1">
                      {check.percentOfGuideline}% of {check.guidelineValue}{' '}
                      {check.unitLabel}
                    </p>
                  </div>
                </div>

                {pol.additionalInfo && (
                  <div className="mt-3 pt-2.5 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPollutant(isExpanded ? null : pol.code)
                      }
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-950 cursor-pointer"
                    >
                      {isExpanded ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                          Hide sources &amp; effects
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                          Sources &amp; health effects
                        </>
                      )}
                    </button>
                    {isExpanded && (
                      <div className="mt-2 space-y-1.5 text-xs text-slate-700 leading-relaxed">
                        {pol.additionalInfo.sources && (
                          <p>
                            <strong className="font-medium text-slate-900">
                              Sources:{' '}
                            </strong>
                            {pol.additionalInfo.sources}
                          </p>
                        )}
                        {pol.additionalInfo.effects && (
                          <p>
                            <strong className="font-medium text-slate-900">
                              Effects:{' '}
                            </strong>
                            {pol.additionalInfo.effects}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
