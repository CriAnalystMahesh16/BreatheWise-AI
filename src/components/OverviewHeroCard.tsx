import React from 'react';
import { Bookmark } from 'lucide-react';
import {
  SENSITIVITY_LABELS,
  type AqiClassification,
} from '../shared/airQualityUtils.ts';
import type {
  AirQualitySnapshot,
  AqiIndexInfo,
  SensitivityProfile,
} from '../shared/types.ts';
import { AqiStatusBadge } from './AqiStatusBadge.tsx';

interface OverviewHeroCardProps {
  label: string;
  latitude: number;
  longitude: number;
  snapshot: AirQualitySnapshot | null;
  primaryIndex: AqiIndexInfo | null;
  primaryClassification: AqiClassification | null;
  sensitivityProfile: SensitivityProfile;
  profileGuidance: string;
  bestWindowLabel: string;
  isLoadingData: boolean;
  canSaveLocation: boolean;
  isCurrentLocationSaved: boolean;
  savingLocation: boolean;
  onSaveCurrentLocation: () => void;
  onOpenPlanTab: () => void;
  onOpenForecastTab: () => void;
}

/**
 * Displays the active monitoring location summary, primary AQI reading,
 * sensitivity-specific health guidance, cleanest 2-hour window, and quick actions.
 */
export const OverviewHeroCard: React.FC<OverviewHeroCardProps> = ({
  label,
  latitude,
  longitude,
  snapshot,
  primaryIndex,
  primaryClassification,
  sensitivityProfile,
  profileGuidance,
  bestWindowLabel,
  isLoadingData,
  canSaveLocation,
  isCurrentLocationSaved,
  savingLocation,
  onSaveCurrentLocation,
  onOpenPlanTab,
  onOpenForecastTab,
}) => {
  return (
    <section
      aria-labelledby="current-aqi-heading"
      className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
    >
      {isLoadingData && !snapshot ? (
        <div className="animate-pulse space-y-4">
          <div className="h-5 bg-slate-200 rounded w-1/2" />
          <div className="h-14 bg-slate-200 rounded w-1/3" />
          <div className="h-20 bg-slate-100 rounded" />
        </div>
      ) : snapshot && primaryIndex && primaryClassification ? (
        <>
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Active Monitoring Point
                </p>
                <h1
                  id="current-aqi-heading"
                  className="text-2xl font-bold text-slate-900 mt-0.5"
                >
                  {label}
                </h1>
                <p className="font-mono tabular-nums text-xs text-slate-500 mt-1">
                  {latitude.toFixed(4)}°, {longitude.toFixed(4)}° ·{' '}
                  {snapshot.regionCode.toUpperCase()}
                </p>
              </div>

              {canSaveLocation && (
                <button
                  type="button"
                  onClick={onSaveCurrentLocation}
                  disabled={isCurrentLocationSaved || savingLocation}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Bookmark
                    className="w-3.5 h-3.5 text-teal-700"
                    aria-hidden="true"
                  />
                  {isCurrentLocationSaved ? 'Saved' : 'Save Pin'}
                </button>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <span className="text-xs font-medium text-slate-500 block">
                  {primaryIndex.displayName}
                </span>
                <span
                  aria-live="polite"
                  className="font-mono tabular-nums text-5xl font-bold tracking-tight text-slate-900"
                >
                  {Math.round(primaryIndex.aqi)}
                </span>
              </div>
              <div className="space-y-1.5 text-right">
                <AqiStatusBadge classification={primaryClassification} />
                <p className="text-xs text-slate-600">
                  Dominant:{' '}
                  <strong className="font-mono uppercase text-slate-900">
                    {primaryIndex.dominantPollutant || 'PM2.5'}
                  </strong>
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <div>
                <h2 className="text-xs font-semibold text-slate-700">
                  Guidance for {SENSITIVITY_LABELS[sensitivityProfile]}
                </h2>
                <p className="text-sm text-slate-700 mt-1 leading-relaxed">
                  {profileGuidance}
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs font-medium text-slate-600">
                  Next Cleanest 2-Hour Outdoor Window
                </p>
                <p className="text-sm font-semibold text-slate-900 mt-0.5">
                  {bestWindowLabel}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onOpenPlanTab}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Build Gemini Daily Plan
            </button>
            <button
              type="button"
              onClick={onOpenForecastTab}
              className="px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Explore 48h Forecast
            </button>
          </div>
        </>
      ) : (
        <p className="text-sm text-slate-600">
          Select a location to view live air quality readings.
        </p>
      )}
    </section>
  );
};
