import React from 'react';
import type {
  AqiClassification,
  OutdoorWindowSummary,
} from '../shared/airQualityUtils.ts';
import type { AqiStandard } from '../shared/types.ts';
import { AqiStatusBadge } from './AqiStatusBadge.tsx';

export interface ForecastChartPoint {
  dateTime: string;
  shortLabel: string;
  aqi: number;
  standard: AqiStandard;
  category: string;
  dominantPollutant: string;
  classification: AqiClassification;
}

export interface ForecastChartGeometry {
  minAqi: number;
  range: number;
  plotH: number;
  coords: Array<{ x: number; y: number; pt: ForecastChartPoint }>;
  polylinePoints: string;
}

export const CHART_WIDTH = 880;
export const CHART_HEIGHT = 240;
export const CHART_PAD_X = 36;
export const CHART_PAD_Y = 24;

const GRIDLINE_FRACTIONS = [0, 0.25, 0.5, 0.75, 1] as const;

export function buildChartGeometry(
  points: ForecastChartPoint[],
): ForecastChartGeometry {
  const maxAqi = Math.max(100, ...points.map((p) => p.aqi));
  const minAqi = Math.min(0, ...points.map((p) => p.aqi));
  const range = Math.max(10, maxAqi - minAqi);
  const plotW = CHART_WIDTH - CHART_PAD_X * 2;
  const plotH = CHART_HEIGHT - CHART_PAD_Y * 2;

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? CHART_PAD_X + plotW / 2
        : CHART_PAD_X + (idx / (points.length - 1)) * plotW;
    const y = CHART_PAD_Y + plotH - ((pt.aqi - minAqi) / range) * plotH;
    return { x, y, pt };
  });

  const polylinePoints = coords
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ');

  return { minAqi, range, plotH, coords, polylinePoints };
}

interface ForecastTrendChartProps {
  points: ForecastChartPoint[];
  geometry: ForecastChartGeometry;
  seriesMode: 'forecast' | 'history';
  locationLabel: string;
  windowSummary: OutdoorWindowSummary;
  safeFocusIdx: number;
  onFocusIndexChange: (index: number) => void;
}

/**
 * Accessible SVG polyline chart with keyboard-navigable hourly markers and range scrubber.
 */
export const ForecastTrendChart: React.FC<ForecastTrendChartProps> = ({
  points,
  geometry,
  seriesMode,
  locationLabel,
  windowSummary,
  safeFocusIdx,
  onFocusIndexChange,
}) => {
  if (points.length === 0) {
    return null;
  }

  const { minAqi, range, plotH, coords, polylinePoints } = geometry;
  const activePoint = points[Math.min(safeFocusIdx, points.length - 1)];

  return (
    <div>
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          className="w-full h-60 min-w-[600px]"
          role="img"
          aria-labelledby="svg-aqi-title svg-aqi-desc"
        >
          <title id="svg-aqi-title">
            {seriesMode === 'forecast'
              ? `48-hour air quality forecast for ${locationLabel}`
              : `24-hour historical air quality trend for ${locationLabel}`}
          </title>
          <desc id="svg-aqi-desc">
            Cleanest outdoor window is {windowSummary.bestWindowLabel} with
            projected AQI {windowSummary.bestWindowScore}. Peak pollution occurs
            around {windowSummary.peakRiskLabel} at AQI{' '}
            {windowSummary.peakRiskScore}. Switch to Table view for full hourly
            values.
          </desc>

          {/* Horizontal reference gridlines */}
          {GRIDLINE_FRACTIONS.map((frac) => {
            const yPos = CHART_PAD_Y + plotH * (1 - frac);
            const val = Math.round(minAqi + range * frac);
            return (
              <g key={frac}>
                <line
                  x1={CHART_PAD_X}
                  y1={yPos}
                  x2={CHART_WIDTH - CHART_PAD_X}
                  y2={yPos}
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                />
                <text
                  x={CHART_PAD_X - 8}
                  y={yPos + 4}
                  textAnchor="end"
                  className="fill-slate-500 text-[11px] font-mono"
                >
                  {val}
                </text>
              </g>
            );
          })}

          <polyline
            fill="none"
            stroke="#0F766E"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={polylinePoints}
          />

          {coords.map(({ x, y, pt }, idx) => {
            const isSelected = idx === safeFocusIdx;
            return (
              <g key={pt.dateTime}>
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 6 : 3.5}
                  fill={isSelected ? '#0F766E' : '#FFFFFF'}
                  stroke="#0F766E"
                  strokeWidth={isSelected ? 2.5 : 1.75}
                  className="cursor-pointer"
                  tabIndex={0}
                  role="button"
                  aria-label={`${pt.shortLabel}: AQI ${pt.aqi}, ${pt.classification.label}`}
                  onClick={() => onFocusIndexChange(idx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onFocusIndexChange(idx);
                    } else if (e.key === 'ArrowRight') {
                      onFocusIndexChange(Math.min(points.length - 1, idx + 1));
                    } else if (e.key === 'ArrowLeft') {
                      onFocusIndexChange(Math.max(0, idx - 1));
                    }
                  }}
                />
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-3">
        <label htmlFor="hourly-scrubber" className="sr-only">
          Inspect specific forecast hour
        </label>
        <input
          id="hourly-scrubber"
          type="range"
          min={0}
          max={Math.max(0, points.length - 1)}
          value={safeFocusIdx}
          aria-valuetext={
            activePoint
              ? `${activePoint.shortLabel}, AQI ${activePoint.aqi}, ${activePoint.classification.label}`
              : 'No hourly reading selected'
          }
          onChange={(e) => onFocusIndexChange(Number(e.target.value))}
          className="w-full accent-teal-700 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
        />
        <div className="flex justify-between text-xs text-slate-600 mt-1">
          <span>{points[0]?.shortLabel ?? ''}</span>
          <span>{points[Math.floor(points.length / 2)]?.shortLabel ?? ''}</span>
          <span>{points[points.length - 1]?.shortLabel ?? ''}</span>
        </div>
      </div>
    </div>
  );
};

interface ForecastDataTableProps {
  points: ForecastChartPoint[];
  standardUsed: AqiStandard;
}

/**
 * Accessible tabular view of hourly air quality trajectory readings.
 */
export const ForecastDataTable: React.FC<ForecastDataTableProps> = ({
  points,
  standardUsed,
}) => {
  return (
    <div className="overflow-x-auto max-h-80 border border-slate-200 rounded-lg">
      <table className="w-full text-left border-collapse text-sm">
        <thead className="bg-slate-50 sticky top-0 border-b border-slate-200">
          <tr>
            <th className="py-2.5 px-4 font-semibold text-slate-700">Time</th>
            <th className="py-2.5 px-4 font-semibold text-slate-700 text-right">
              AQI ({standardUsed.toUpperCase()})
            </th>
            <th className="py-2.5 px-4 font-semibold text-slate-700">
              Category Status
            </th>
            <th className="py-2.5 px-4 font-semibold text-slate-700">
              Dominant
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {points.map((pt) => (
            <tr key={pt.dateTime} className="hover:bg-slate-50">
              <td className="py-2.5 px-4 text-slate-800 whitespace-nowrap">
                {pt.shortLabel}
              </td>
              <td className="py-2.5 px-4 font-mono tabular-nums font-semibold text-slate-900 text-right">
                {pt.aqi}
              </td>
              <td className="py-2.5 px-4">
                <AqiStatusBadge classification={pt.classification} compact />
              </td>
              <td className="py-2.5 px-4 font-mono uppercase text-xs text-slate-700">
                {pt.dominantPollutant}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
