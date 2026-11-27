import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Moon,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { classifyUvIndex } from '../shared/airQualityUtils.ts';
import type { SolarUvTelemetry } from '../shared/types.ts';

interface SolarUvCardProps {
  telemetry: SolarUvTelemetry | null;
  loading: boolean;
}

function getUvRiskIcon(riskLabel: string, isDaytime: boolean): React.ReactNode {
  if (!isDaytime && riskLabel === 'Low') {
    return <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  }
  switch (riskLabel) {
    case 'Extreme':
    case 'Very High':
      return <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case 'High':
      return <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    case 'Moderate':
      return <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    default:
      return <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  }
}

export const SolarUvCard: React.FC<SolarUvCardProps> = ({ telemetry, loading }) => {
  const [showDetails, setShowDetails] = useState(false);

  if (loading && !telemetry) {
    return (
      <div
        aria-label="Loading UV index and solar irradiance telemetry"
        className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 animate-pulse space-y-3"
      >
        <div className="h-4 bg-slate-200 rounded w-1/3" />
        <div className="h-8 bg-slate-200 rounded w-1/4" />
        <div className="h-3 bg-slate-200 rounded w-3/4" />
      </div>
    );
  }

  if (!telemetry) {
    return null;
  }

  const uvInfo = classifyUvIndex(telemetry.uvIndex);
  const uvMeterPercent = Math.min(100, Math.round((telemetry.uvIndex / 11) * 100));

  const weatherDetails: string[] = [
    telemetry.isDaytime ? 'Daytime' : 'Nighttime',
  ];
  if (telemetry.weatherSummary) {
    weatherDetails.push(telemetry.weatherSummary);
  }
  if (typeof telemetry.temperatureC === 'number') {
    weatherDetails.push(`${Math.round(telemetry.temperatureC)}°C`);
  }
  if (typeof telemetry.cloudCoverPercent === 'number') {
    weatherDetails.push(`${Math.round(telemetry.cloudCoverPercent)}% cloud`);
  }
  if (typeof telemetry.relativeHumidityPercent === 'number') {
    weatherDetails.push(`${Math.round(telemetry.relativeHumidityPercent)}% RH`);
  }

  return (
    <div
      data-testid="solar-uv-panel"
      className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
    >
      {/* Left: Live UV Index & Weather Conditions */}
      <div className="lg:col-span-6 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Sun className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900">
                UV Index &amp; Solar Exposure
              </h3>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {weatherDetails.join(' · ')}
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${uvInfo.badgeClasses}`}
          >
            {getUvRiskIcon(uvInfo.riskLabel, telemetry.isDaytime)}
            <span>
              {uvInfo.riskLabel} Risk · UV {telemetry.uvIndex}
            </span>
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-4">
          <p className="font-mono tabular-nums text-2xl font-semibold text-slate-900">
            {telemetry.uvIndex}{' '}
            <span className="text-xs font-normal text-slate-600">
              WHO UV Index (0–11+)
            </span>
          </p>
          <span className="text-[11px] font-medium text-slate-600 whitespace-nowrap">
            {telemetry.uvIsDemoFallback
              ? 'Source: Sample Baseline'
              : 'Source: Live Google Weather API'}
          </span>
        </div>

        <div>
          <div
            role="progressbar"
            aria-label="UV index exposure scale from 0 to 11 plus"
            aria-valuenow={telemetry.uvIndex}
            aria-valuemin={0}
            aria-valuemax={12}
            className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden"
          >
            <div
              className={`h-full rounded-full ${uvInfo.barClasses}`}
              style={{ width: `${Math.max(4, uvMeterPercent)}%` }}
            />
          </div>
          <p className="text-xs text-slate-700 mt-2 leading-relaxed">
            {uvInfo.guidance}
          </p>
        </div>
      </div>

      {/* Right: Google Solar API Rooftop & Area Sunshine Potential */}
      <div className="lg:col-span-6 lg:border-l lg:border-slate-200 lg:pl-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Annual Sunshine &amp; Irradiance Context
            </h4>
            <p className="text-xs text-slate-600 mt-0.5">
              Site solar flux via Google Solar API buildingInsights
            </p>
          </div>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded border border-slate-200 bg-white text-slate-700 whitespace-nowrap shrink-0">
            {telemetry.solarIsDemoFallback ? 'Sample Baseline' : 'Live Google Solar API'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="p-2.5 rounded-md bg-white border border-slate-200">
            <p className="text-[11px] text-slate-600">Peak Sunshine / Yr</p>
            <p className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-0.5">
              {telemetry.maxSunshineHoursPerYear !== undefined
                ? `${telemetry.maxSunshineHoursPerYear.toLocaleString()} hrs`
                : 'N/A'}
            </p>
          </div>

          <div className="p-2.5 rounded-md bg-white border border-slate-200">
            <p className="text-[11px] text-slate-600">Median Site Sunshine</p>
            <p className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-0.5">
              {telemetry.medianSunshineHoursPerYear !== undefined
                ? `${telemetry.medianSunshineHoursPerYear.toLocaleString()} hrs`
                : 'N/A'}
            </p>
          </div>

          <div className="p-2.5 rounded-md bg-white border border-slate-200 col-span-2 sm:col-span-1">
            <p className="text-[11px] text-slate-600">Imagery Quality</p>
            <p className="font-mono tabular-nums text-base font-semibold text-slate-900 mt-0.5">
              {telemetry.imageryQuality ?? 'BASE'}
            </p>
          </div>
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowDetails((prev) => !prev)}
            aria-expanded={showDetails}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-950 cursor-pointer"
          >
            {showDetails ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                Hide Solar &amp; UV source details
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                Solar &amp; UV source details
              </>
            )}
          </button>

          {showDetails && (
            <div className="mt-2 space-y-1.5 text-xs text-slate-700 leading-relaxed bg-white border border-slate-200 rounded-md p-3">
              <p>
                Google Solar API (<code className="font-mono text-[11px]">buildingInsights:findClosest</code>) provides
                annual roof sunshine capacity, imagery quality, and grid carbon offset metrics, while real-time hourly{' '}
                <strong className="font-medium text-slate-900">UV Index</strong> is retrieved from Google Weather API (
                <code className="font-mono text-[11px]">currentConditions:lookup</code>).
              </p>
              {telemetry.carbonOffsetKgPerMwh !== undefined && (
                <p className="font-mono tabular-nums text-[11px] text-slate-600">
                  Local Grid Carbon Offset Factor: {telemetry.carbonOffsetKgPerMwh} kg CO₂/MWh
                  {telemetry.imageryDate ? ` · Imagery Date: ${telemetry.imageryDate}` : ''}
                </p>
              )}
              {telemetry.uvFallbackReason && (
                <p className="text-amber-900 font-medium">
                  UV Note: {telemetry.uvFallbackReason}
                </p>
              )}
              {telemetry.solarFallbackReason && (
                <p className="text-amber-900 font-medium">
                  Solar Note: {telemetry.solarFallbackReason}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
