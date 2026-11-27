import React from 'react';
import { Info, Navigation, Search } from 'lucide-react';
import {
  formatFullTimestamp,
  isNearCoordinates,
  SENSITIVITY_LABELS,
} from '../shared/airQualityUtils.ts';
import type {
  AirQualitySnapshot,
  AqiStandard,
  SensitivityProfile,
} from '../shared/types.ts';
import { getSegmentedButtonClasses } from '../lib/uiClasses.ts';
import { SENSITIVITY_PROFILES } from '../shared/types.ts';

export interface CityPreset {
  label: string;
  latitude: number;
  longitude: number;
}

function isSensitivityProfile(value: string): value is SensitivityProfile {
  return SENSITIVITY_PROFILES.some((profile) => profile === value);
}

interface WorkspaceToolbarProps {
  quickCities: readonly CityPreset[];
  activeLatitude: number;
  activeLongitude: number;
  searchInput: string;
  isSearching: boolean;
  searchError: string | null;
  geoMessage: string | null;
  sensitivityProfile: SensitivityProfile;
  aqiStandard: AqiStandard;
  snapshot: AirQualitySnapshot | null;
  onSearchInputChange: (next: string) => void;
  onSearchSubmit: (e: React.FormEvent) => void;
  onUseMyLocation: () => void;
  onSensitivityChange: (next: SensitivityProfile) => void;
  onStandardChange: (next: AqiStandard) => void;
  onSelectPresetCity: (city: CityPreset) => void;
}

/**
 * Renders the location search input, geolocation trigger, sensitivity profile selector,
 * AQI standard switch, quick-city presets, and data-source provenance bar.
 */
export const WorkspaceToolbar: React.FC<WorkspaceToolbarProps> = ({
  quickCities,
  activeLatitude,
  activeLongitude,
  searchInput,
  isSearching,
  searchError,
  geoMessage,
  sensitivityProfile,
  aqiStandard,
  snapshot,
  onSearchInputChange,
  onSearchSubmit,
  onUseMyLocation,
  onSensitivityChange,
  onStandardChange,
  onSelectPresetCity,
}) => {
  return (
    <section
      aria-label="Location and respiratory profile controls"
      className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <form
          role="search"
          aria-label="Search monitoring location"
          onSubmit={onSearchSubmit}
          className="flex-1 flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="location-search-input" className="sr-only">
              Search city, neighborhood, or street address
            </label>
            <input
              id="location-search-input"
              type="text"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              placeholder="Search city or address (e.g., Seattle, WA or Tokyo)"
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching}
            className="px-4 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSearching ? 'Searching...' : 'Check Air'}
          </button>
          <button
            type="button"
            onClick={onUseMyLocation}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Navigation className="w-4 h-4 text-teal-700" aria-hidden="true" />
            Use My Location
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2.5">
          <div>
            <label htmlFor="sensitivity-select" className="sr-only">
              Health sensitivity profile
            </label>
            <select
              id="sensitivity-select"
              value={sensitivityProfile}
              onChange={(e) => {
                if (isSensitivityProfile(e.target.value)) {
                  onSensitivityChange(e.target.value);
                }
              }}
              className="px-3 py-2.5 text-sm font-medium bg-white border border-slate-300 rounded-lg text-slate-800 cursor-pointer"
            >
              {SENSITIVITY_PROFILES.map((prof) => (
                <option key={prof} value={prof}>
                  Profile: {SENSITIVITY_LABELS[prof]}
                </option>
              ))}
            </select>
          </div>

          <div
            role="group"
            aria-label="Air Quality Index standard"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            <button
              type="button"
              onClick={() => onStandardChange('uaqi')}
              aria-pressed={aqiStandard === 'uaqi'}
              className={getSegmentedButtonClasses(aqiStandard === 'uaqi')}
            >
              Universal AQI
            </button>
            <button
              type="button"
              onClick={() => onStandardChange('usa_epa')}
              aria-pressed={aqiStandard === 'usa_epa'}
              className={getSegmentedButtonClasses(aqiStandard === 'usa_epa')}
            >
              US EPA AQI
            </button>
          </div>
        </div>
      </div>

      {/* Preset city strip + Data source transparency line */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Quick Cities:</span>
          {quickCities.map((city) => {
            const isSelected = isNearCoordinates(
              city.latitude,
              city.longitude,
              activeLatitude,
              activeLongitude,
              0.05,
            );
            return (
              <button
                key={city.label}
                type="button"
                onClick={() => onSelectPresetCity(city)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-teal-50 border-teal-300 text-teal-900'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                {city.label}
              </button>
            );
          })}
        </div>

        {snapshot && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="font-medium text-slate-800">
              {snapshot.isDemoFallback
                ? 'Source: Sample Baseline Data'
                : 'Source: Live Google Air Quality API'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatFullTimestamp(snapshot.dateTime)}
            </span>
          </div>
        )}
      </div>

      {(searchError || geoMessage || snapshot?.fallbackReason) && (
        <div className="space-y-2">
          {searchError && (
            <p role="alert" className="text-xs text-rose-800 font-medium">
              {searchError}
            </p>
          )}
          {geoMessage && (
            <p role="status" className="text-xs text-amber-900 font-medium">
              {geoMessage}
            </p>
          )}
          {snapshot?.isDemoFallback && snapshot.fallbackReason && (
            <p
              role="status"
              className="text-xs text-slate-700 bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 flex items-center gap-2"
            >
              <Info className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
              <span>{snapshot.fallbackReason}</span>
            </p>
          )}
        </div>
      )}
    </section>
  );
};
