import React, { useState } from 'react';
import { Wind, Search, MapPin, User, Moon, Sun, ShieldCheck } from 'lucide-react';
import { GeocodeResult } from '../../types';
import { clientApi } from '../../api/clientApi';

interface HeaderProps {
  locationName: string;
  onLocationSelect: (geo: GeocodeResult) => void;
  onRequestGeolocation: () => void;
  onOpenProfile: () => void;
  isSensitiveProfile: boolean;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  locationName,
  onLocationSelect,
  onRequestGeolocation,
  onOpenProfile,
  isSensitiveProfile,
  isDarkMode,
  onToggleDarkMode,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setSearching(true);
    setSearchError(null);

    try {
      const geo = await clientApi.searchLocation(searchQuery);
      onLocationSelect(geo);
      setSearchQuery('');
    } catch {
      setSearchError('Location not found. Please try another city.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-sm" role="banner">
      {/* Skip to Main Content accessible link for keyboard / screen-reader users */}
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-teal-600 to-emerald-500 flex items-center justify-center text-white shadow-md shadow-teal-500/20" aria-hidden="true">
            <Wind className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                BreatheWise<span className="text-teal-600 dark:text-teal-400">.AI</span>
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 px-2 py-0.5 rounded-full">
                <ShieldCheck className="w-3 h-3" /> Copilot
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
              Hyper-local Air Quality & Respiratory Protection
            </p>
          </div>
        </div>

        {/* Search Bar */}
        <div className="flex-1 max-w-md mx-2">
          <form onSubmit={handleSearch} className="relative" role="search" aria-label="City and address search">
            <label htmlFor="city-search" className="sr-only">
              Search city or location
            </label>
            <input
              id="city-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search PIN code (e.g. 411001) or city (current: ${locationName.split(',')[0]})...`}
              aria-label="Search city or location"
              className="w-full pl-10 pr-24 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 transition-colors"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" aria-hidden="true" />
            <button
              type="submit"
              disabled={searching}
              aria-label={searching ? 'Searching location...' : 'Search'}
              className="absolute right-1.5 top-1.5 px-3 py-1 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-50 transition"
            >
              {searching ? 'Finding...' : 'Search'}
            </button>
          </form>
          {searchError && (
            <p className="absolute text-xs text-rose-600 dark:text-rose-400 mt-1" role="alert">
              {searchError}
            </p>
          )}
        </div>

        {/* Actions & Accessibility */}
        <div className="flex items-center gap-2">
          {/* Geolocation Button */}
          <button
            onClick={onRequestGeolocation}
            type="button"
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-750 transition"
            aria-label="Use current GPS location"
            title="Detect My Location"
          >
            <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            <span className="hidden md:inline">My Location</span>
          </button>

          {/* Health Profile Button */}
          <button
            onClick={onOpenProfile}
            type="button"
            className="relative flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition"
            aria-label="Open personal health profile and respiratory sensitivities settings"
          >
            <User className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Health Profile</span>
            {isSensitiveProfile && (
              <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" title="Active health sensitivities configured" />
            )}
          </button>

          {/* Dark / Light Toggle */}
          <button
            onClick={onToggleDarkMode}
            type="button"
            className="p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" /> : <Moon className="w-4 h-4 text-slate-600" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  );
};
