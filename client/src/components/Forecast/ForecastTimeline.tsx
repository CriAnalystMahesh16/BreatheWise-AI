import React, { useState } from 'react';
import { ForecastResponse } from '../../types';
import { getAQIUIInfo } from '../../utils/aqiUtils';
import { Clock, Table as TableIcon, BarChart2 } from 'lucide-react';

interface ForecastTimelineProps {
  forecast: ForecastResponse;
}

export const ForecastTimeline: React.FC<ForecastTimelineProps> = ({ forecast }) => {
  const [showTableView, setShowTableView] = useState(false);

  // Peak analysis for warnings
  const hourly = forecast.hourly.slice(0, 24);
  const maxAqi = Math.max(...hourly.map(h => h.aqi));
  const peakHour = hourly.find(h => h.aqi === maxAqi);

  return (
    <section className="mt-8 bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-700/80" aria-labelledby="forecast-heading">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            <h2 id="forecast-heading" className="text-xl font-bold text-slate-900 dark:text-white">
              24-Hour Air Quality Forecast
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Hourly projection calculated by Google Maps Platform Air Quality Forecast API
          </p>
        </div>

        {/* View mode toggle */}
        <button
          onClick={() => setShowTableView(!showTableView)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
          aria-pressed={showTableView}
        >
          {showTableView ? (
            <>
              <BarChart2 className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
              <span>Visual Chart View</span>
            </>
          ) : (
            <>
              <TableIcon className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
              <span>Accessible Table View (WCAG)</span>
            </>
          )}
        </button>
      </div>

      {/* Peak Warning Callout */}
      {peakHour && maxAqi > 100 && (
        <div className="mb-4 p-3 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800 text-xs text-orange-900 dark:text-orange-200 flex items-center justify-between">
          <span>
            <strong>Peak Pollution Advisory: </strong>
            AQI is projected to peak at <strong>{maxAqi}</strong> around <strong>{peakHour.hour}</strong> ({peakHour.categoryDisplayName}).
          </span>
          <span className="font-semibold uppercase text-[10px] px-2 py-0.5 rounded bg-orange-200 dark:bg-orange-900 text-orange-800 dark:text-orange-100">
            Reschedule Outdoor Workouts
          </span>
        </div>
      )}

      {/* Visual Bar Timeline View */}
      {!showTableView ? (
        <div className="overflow-x-auto pb-4 pt-2 -mx-2 px-2 scrollbar-thin">
          <div className="flex gap-2.5 min-w-[700px]">
            {hourly.map((item, idx) => {
              const ui = getAQIUIInfo(item.aqi);
              const barHeightPct = Math.min(Math.max((item.aqi / 300) * 100, 15), 100);

              return (
                <div
                  key={`${item.dateTime}-${idx}`}
                  className="flex-1 flex flex-col items-center p-2 rounded-xl border border-slate-100 dark:border-slate-750 bg-slate-50/50 dark:bg-slate-850 hover:border-slate-300 dark:hover:border-slate-600 transition"
                  tabIndex={0}
                  role="group"
                  aria-label={`${item.hour}: AQI ${item.aqi}, ${item.categoryDisplayName}`}
                >
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {item.hour}
                  </span>

                  {/* Vertical bar container */}
                  <div className="w-6 h-28 my-2 flex items-end justify-center rounded-lg bg-slate-200/50 dark:bg-slate-700/50 p-0.5">
                    <div
                      style={{ height: `${barHeightPct}%` }}
                      className={`w-full rounded-md ${ui.badgeBg} transition-all duration-500`}
                      title={`AQI ${item.aqi} - ${item.categoryDisplayName}`}
                    />
                  </div>

                  {/* Value */}
                  <span className="text-xs font-black text-slate-900 dark:text-white">
                    {item.aqi}
                  </span>
                  {/* Category initial badge so status is never conveyed by color alone */}
                  <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase mt-0.5">
                    {ui.title.slice(0, 3)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Accessible Table View for Screen Readers & High-Accessibility Users */
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300 border-collapse" aria-label="Hourly Air Quality Forecast Data">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-semibold">
                <th scope="col" className="py-2.5 px-3">Hour</th>
                <th scope="col" className="py-2.5 px-3">AQI Score</th>
                <th scope="col" className="py-2.5 px-3">Air Quality Category</th>
                <th scope="col" className="py-2.5 px-3">Dominant Pollutant</th>
                <th scope="col" className="py-2.5 px-3">Recommended Exposure</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-750">
              {hourly.map((h, i) => {
                const ui = getAQIUIInfo(h.aqi);
                return (
                  <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-750/50">
                    <th scope="row" className="py-2 px-3 font-semibold text-slate-900 dark:text-white">
                      {h.hour}
                    </th>
                    <td className="py-2 px-3 font-bold">
                      {h.aqi}
                    </td>
                    <td className="py-2 px-3">
                      <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${ui.badgeBg} text-white`}>
                        {h.categoryDisplayName}
                      </span>
                    </td>
                    <td className="py-2 px-3 uppercase font-medium">
                      {h.dominantPollutant}
                    </td>
                    <td className="py-2 px-3">
                      {h.aqi > 100 ? 'Limit heavy exertion' : 'Normal activities safe'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
