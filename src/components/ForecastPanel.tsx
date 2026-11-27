import React, { useMemo, useState } from 'react';
import { AlertTriangle, BarChart3, Clock, Table as TableIcon } from 'lucide-react';
import {
  classifyAqi,
  findBestOutdoorWindows,
  formatFullTimestamp,
  formatShortHour,
  selectPrimaryIndex,
} from '../shared/airQualityUtils.ts';
import type {
  AirQualityForecast,
  AirQualityHistory,
  AqiStandard,
} from '../shared/types.ts';
import { getSegmentedButtonClasses } from '../lib/uiClasses.ts';
import { AqiStatusBadge } from './AqiStatusBadge.tsx';
import {
  buildChartGeometry,
  ForecastDataTable,
  ForecastTrendChart,
} from './ForecastTrendViews.tsx';

interface ForecastPanelProps {
  forecast: AirQualityForecast | null;
  history: AirQualityHistory | null;
  aqiStandard: AqiStandard;
  loading: boolean;
  locationLabel: string;
}

export const ForecastPanel: React.FC<ForecastPanelProps> = ({
  forecast,
  history,
  aqiStandard,
  loading,
  locationLabel,
}) => {
  const [seriesMode, setSeriesMode] = useState<'forecast' | 'history'>('forecast');
  const [viewMode, setViewMode] = useState<'chart' | 'table'>('chart');
  const [focusedIndex, setFocusedIndex] = useState<number>(0);

  const points = useMemo(() => {
    const raw =
      seriesMode === 'forecast'
        ? forecast?.hourlyForecasts ?? []
        : history?.hoursInfo ?? [];
    return raw.slice(0, 48).map((pt) => {
      const { index, matchedStandard } = selectPrimaryIndex(
        pt.indexes ?? [],
        aqiStandard,
      );
      return {
        dateTime: pt.dateTime,
        shortLabel: formatShortHour(pt.dateTime),
        aqi: index.aqi,
        standard: matchedStandard,
        category: index.category,
        dominantPollutant: index.dominantPollutant || 'pm25',
        classification: classifyAqi(index.aqi, matchedStandard),
      };
    });
  }, [forecast, history, seriesMode, aqiStandard]);

  const windowSummary = useMemo(
    () => findBestOutdoorWindows(forecast?.hourlyForecasts ?? [], aqiStandard),
    [forecast, aqiStandard],
  );

  const chartGeometry = useMemo(
    () => buildChartGeometry(points),
    [points],
  );

  const activeDataObj = seriesMode === 'forecast' ? forecast : history;

  if (loading && points.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-slate-200 rounded w-1/3" />
          <div className="h-64 bg-slate-100 rounded-lg" />
        </div>
      </div>
    );
  }

  const safeFocusIdx = Math.min(focusedIndex, Math.max(0, points.length - 1));
  const selectedPoint = points[safeFocusIdx];

  if (!selectedPoint) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <h1 className="text-base font-semibold text-slate-900">
          No hourly trend data available
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Select a city or coordinates to load 48–96 hour air quality forecasts.
        </p>
      </div>
    );
  }

  const isPeakAlert =
    windowSummary.standardUsed === 'uaqi'
      ? windowSummary.peakRiskScore < 50
      : windowSummary.peakRiskScore > 100;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-800">
            <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Cleanest 2-Hour Outdoor Window</span>
          </div>
          <p className="text-lg font-semibold text-slate-900 mt-1.5">
            {windowSummary.bestWindowLabel}
          </p>
          <p className="font-mono tabular-nums text-xs text-slate-600 mt-1">
            Projected average AQI: {windowSummary.bestWindowScore} (
            {windowSummary.standardUsed.toUpperCase()})
          </p>
        </div>

        <div
          className={`rounded-xl p-5 border ${
            isPeakAlert
              ? 'bg-amber-50 border-amber-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${
                isPeakAlert ? 'text-amber-700' : 'text-slate-600'
              }`}
              aria-hidden="true"
            />
            <span>Peak Pollution Window</span>
          </div>
          <p className="text-lg font-semibold text-slate-900 mt-1.5">
            {windowSummary.peakRiskLabel}
          </p>
          <p className="font-mono tabular-nums text-xs text-slate-700 mt-1">
            Peak AQI: {windowSummary.peakRiskScore} ·{' '}
            {isPeakAlert
              ? 'Elevated exposure risk — schedule strenuous exercise outside this hour.'
              : 'Moderate variation expected across the forecast window.'}
          </p>
        </div>
      </div>

      <section
        aria-labelledby="forecast-chart-heading"
        className="bg-white border border-slate-200 rounded-xl p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h1
              id="forecast-chart-heading"
              className="text-lg font-semibold text-slate-900"
            >
              Hourly Air Quality Trajectory — {locationLabel}
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">
              {activeDataObj?.isDemoFallback
                ? 'Sample Baseline Projection'
                : 'Live Google Air Quality API'}{' '}
              · Updated{' '}
              {activeDataObj ? formatFullTimestamp(activeDataObj.fetchedAt) : 'now'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Time horizon"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                onClick={() => {
                  setSeriesMode('forecast');
                  setFocusedIndex(0);
                }}
                aria-pressed={seriesMode === 'forecast'}
                className={getSegmentedButtonClasses(seriesMode === 'forecast')}
              >
                Next 48h Forecast
              </button>
              <button
                type="button"
                onClick={() => {
                  setSeriesMode('history');
                  setFocusedIndex(0);
                }}
                aria-pressed={seriesMode === 'history'}
                className={getSegmentedButtonClasses(seriesMode === 'history')}
              >
                Past 24h History
              </button>
            </div>

            <div
              role="group"
              aria-label="Display format"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                onClick={() => setViewMode('chart')}
                aria-pressed={viewMode === 'chart'}
                className={getSegmentedButtonClasses(viewMode === 'chart', true)}
              >
                <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                Chart
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-pressed={viewMode === 'table'}
                className={getSegmentedButtonClasses(viewMode === 'table', true)}
              >
                <TableIcon className="w-3.5 h-3.5" aria-hidden="true" />
                Table
              </button>
            </div>
          </div>
        </div>

        {/* Accessible text readout for currently selected hour */}
        <div
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 mb-4 rounded-lg bg-slate-50 border border-slate-200"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-slate-900">
              {selectedPoint.shortLabel}
            </span>
            <span className="font-mono tabular-nums text-sm font-semibold text-slate-900">
              AQI {selectedPoint.aqi} ({selectedPoint.standard.toUpperCase()})
            </span>
            <AqiStatusBadge classification={selectedPoint.classification} compact />
          </div>
          <span className="text-xs text-slate-600">
            Dominant pollutant:{' '}
            <strong className="font-mono uppercase text-slate-900">
              {selectedPoint.dominantPollutant}
            </strong>
          </span>
        </div>

        {viewMode === 'chart' ? (
          <ForecastTrendChart
            points={points}
            geometry={chartGeometry}
            seriesMode={seriesMode}
            locationLabel={locationLabel}
            windowSummary={windowSummary}
            safeFocusIdx={safeFocusIdx}
            onFocusIndexChange={setFocusedIndex}
          />
        ) : (
          <ForecastDataTable
            points={points}
            standardUsed={windowSummary.standardUsed}
          />
        )}
      </section>
    </div>
  );
};
