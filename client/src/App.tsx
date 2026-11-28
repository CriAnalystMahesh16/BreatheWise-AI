import React, { useState, useEffect } from 'react';
import { Header } from './components/Layout/Header';
import { DataReliabilityBanner } from './components/Layout/DataReliabilityBanner';
import { AQIGauge } from './components/AQIDisplay/AQIGauge';
import { PollutantCard } from './components/AQIDisplay/PollutantCard';
import { ExposureCalculator } from './components/Exposure/ExposureCalculator';
import { HealthRecommendationsList } from './components/AQIDisplay/HealthRecommendationsList';
import { ForecastTimeline } from './components/Forecast/ForecastTimeline';
import { InteractiveAirMap } from './components/MapView/InteractiveAirMap';
import { PersonalizedPlanView } from './components/Planner/PersonalizedPlanView';
import { ChatAssistant } from './components/Assistant/ChatAssistant';
import { ProfileModal } from './components/HealthProfile/ProfileModal';
import { Footer } from './components/Layout/Footer';
import { ErrorBoundary } from './components/Layout/ErrorBoundary';
import { useGeolocation, getDefaultLocation } from './hooks/useGeolocation';
import { useHealthProfile } from './hooks/useHealthProfile';
import { useAirQuality } from './hooks/useAirQuality';
import { GeocodeResult, LocationCoords } from './types';
import { AlertCircle, RefreshCw } from 'lucide-react';

export const App: React.FC = () => {
  const initialLoc = getDefaultLocation();

  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('breathewise_dark_mode');
      if (saved !== null) return JSON.parse(saved);
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  const [activeCoords, setActiveCoords] = useState<LocationCoords>(initialLoc.coords);
  const [activeLocationName, setActiveLocationName] = useState(initialLoc.name);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  // Sync dark mode class
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('breathewise_dark_mode', JSON.stringify(isDarkMode));
    } catch {
      // Ignored
    }
  }, [isDarkMode]);

  // Geolocation hook
  const { coords: geoCoords, requestPosition } = useGeolocation();

  // If geolocation provides coords on initial mount, use them
  useEffect(() => {
    if (geoCoords) {
      setActiveCoords(geoCoords);
    }
  }, [geoCoords]);

  // Health Profile hook
  const { profile, updateProfile, isSensitive } = useHealthProfile();

  // Air Quality & Forecast Data hook
  const { current, forecast, loading, error, refetch } = useAirQuality(
    activeCoords,
    activeLocationName
  );

  // Update active location name if current returns specific location name
  useEffect(() => {
    if (current?.locationName) {
      setActiveLocationName(current.locationName);
    }
  }, [current]);

  const handleLocationSelect = (geo: GeocodeResult) => {
    setActiveCoords({
      latitude: geo.latitude,
      longitude: geo.longitude,
    });
    setActiveLocationName(geo.formattedAddress);
  };

  const handleDetectLocation = () => {
    requestPosition();
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-900 transition-colors">
      <Header
        locationName={activeLocationName}
        onLocationSelect={handleLocationSelect}
        onRequestGeolocation={handleDetectLocation}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        isSensitiveProfile={isSensitive}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
      />

      <DataReliabilityBanner
        airData={current}
        onRefresh={refetch}
        isRefreshing={loading}
      />

      <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8" role="main">
        <ErrorBoundary>
        {loading && !current ? (
          <div className="py-24 flex flex-col items-center justify-center text-center" aria-live="polite">
            <div className="w-16 h-16 rounded-2xl bg-teal-100 dark:bg-teal-950/70 text-teal-600 dark:text-teal-400 flex items-center justify-center animate-spin mb-4">
              <RefreshCw className="w-8 h-8" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold text-slate-800 dark:text-slate-200">
              Fetching Real-Time Atmospheric Conditions...
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
              Querying Google Maps Air Quality API with coordinate caching and sensitivity analysis.
            </p>
          </div>
        ) : error ? (
          <div className="p-6 rounded-3xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 flex items-start gap-3 my-8" role="alert">
            <AlertCircle className="w-6 h-6 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h1 className="font-bold text-base">Air Quality Fetch Error</h1>
              <p className="text-sm mt-1">{error}</p>
              <button
                onClick={refetch}
                className="mt-3 px-4 py-1.5 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 transition"
              >
                Retry
              </button>
            </div>
          </div>
        ) : current ? (
          <div className="space-y-8 animate-in fade-in duration-500">
            {/* Current Air Quality Gauge */}
            <AQIGauge data={current} />

            {/* Pollutants Breakdown */}
            <PollutantCard pollutants={current.pollutants} />

            {/* Personal Exposure & Inhalation Dose Calculator */}
            <ExposureCalculator
              pm25Value={
                current.pollutants.find((p) => p.code.toLowerCase() === 'pm25')?.concentration ?? 25
              }
            />

            {/* Health Guidance by Population Segment */}
            <HealthRecommendationsList
              recommendations={current.healthRecommendations}
              profile={profile}
            />

            {/* Hourly Forecast Timeline (Visual + Accessible Table) */}
            {forecast && <ForecastTimeline forecast={forecast} />}

            {/* Google Maps Geographic Context & Quick Cities */}
            <InteractiveAirMap
              currentLat={activeCoords.latitude}
              currentLng={activeCoords.longitude}
              currentAqi={current.aqi}
              locationName={activeLocationName}
              onSelectCity={handleLocationSelect}
            />

            {/* Gemini AI Personalized Action Plan */}
            <PersonalizedPlanView
              latitude={activeCoords.latitude}
              longitude={activeCoords.longitude}
              profile={profile}
              locationName={activeLocationName}
            />

            {/* Conversational Assistant */}
            <ChatAssistant
              currentAqi={current.aqi}
              locationName={activeLocationName}
              dominantPollutant={current.dominantPollutant}
              profile={profile}
            />
          </div>
        ) : null}
        </ErrorBoundary>
      </main>

      <Footer />

      {/* Health Profile Configuration Dialog */}
      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        currentProfile={profile}
        onSave={updateProfile}
      />
    </div>
  );
};

export default App;
