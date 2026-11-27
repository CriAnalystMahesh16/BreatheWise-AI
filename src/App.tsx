import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { AirQualityMap } from './components/AirQualityMap.tsx';
import { AppHeader, type ActiveTab } from './components/AppHeader.tsx';
import { ExposureCalculator } from './components/ExposureCalculator.tsx';
import { OverviewHeroCard } from './components/OverviewHeroCard.tsx';
import { PollutantBreakdownSection } from './components/PollutantBreakdownSection.tsx';
import { SavedLocationsSection } from './components/SavedLocationsSection.tsx';
import {
  WorkspaceToolbar,
  type CityPreset,
} from './components/WorkspaceToolbar.tsx';
import { useFirebase } from './contexts/FirebaseContext.tsx';
import { useLocationTelemetry } from './hooks/useLocationTelemetry.ts';
import {
  classifyAqi,
  extractPm25Value,
  findBestOutdoorWindows,
  getHealthRecommendationForProfile,
  hasMeasuredPm25,
  isNearCoordinates,
  selectPrimaryIndex,
} from './shared/airQualityUtils.ts';
import type { AqiStandard, SensitivityProfile } from './shared/types.ts';

const ForecastPanel = lazy(() =>
  import('./components/ForecastPanel.tsx').then((m) => ({ default: m.ForecastPanel })),
);
const DailyPlanPanel = lazy(() =>
  import('./components/DailyPlanPanel.tsx').then((m) => ({ default: m.DailyPlanPanel })),
);
const AssistantPanel = lazy(() =>
  import('./components/AssistantPanel.tsx').then((m) => ({ default: m.AssistantPanel })),
);

const QUICK_CITIES: readonly CityPreset[] = [
  { label: 'San Francisco, CA', latitude: 37.7749, longitude: -122.4194 },
  { label: 'Los Angeles, CA', latitude: 34.0522, longitude: -118.2437 },
  { label: 'New York, NY', latitude: 40.7128, longitude: -74.006 },
  { label: 'London, UK', latitude: 51.5072, longitude: -0.1276 },
  { label: 'Tokyo, Japan', latitude: 35.6762, longitude: 139.6503 },
];

function TabLoadingFallback({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600"
    >
      {message}
    </div>
  );
}

export default function App() {
  const {
    user,
    profile,
    savedLocations,
    authError,
    signInWithGoogle,
    signOutUser,
    updatePreferences,
    saveLocation,
    removeLocation,
  } = useFirebase();

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [sensitivityProfile, setSensitivityProfile] =
    useState<SensitivityProfile>('general');
  const [aqiStandard, setAqiStandard] = useState<AqiStandard>('uaqi');
  const [savingLocation, setSavingLocation] = useState(false);

  const {
    coords,
    setCoords,
    mapsQuotaExceeded,
    searchInput,
    setSearchInput,
    searchError,
    geoMessage,
    isSearching,
    snapshot,
    forecast,
    history,
    solarUv,
    isLoadingData,
    loadError,
    handleSearchSubmit,
    handleUseMyLocation,
    handleMapSelectCoordinates,
  } = useLocationTelemetry();

  // Sync preferences when Firestore user profile loads
  useEffect(() => {
    if (profile) {
      setSensitivityProfile(profile.sensitivityProfile);
      setAqiStandard(profile.aqiStandard);
    }
  }, [profile]);

  const handleSensitivityChange = (next: SensitivityProfile) => {
    setSensitivityProfile(next);
    if (user) {
      void updatePreferences({ sensitivityProfile: next });
    }
  };

  const handleStandardChange = (next: AqiStandard) => {
    setAqiStandard(next);
    if (user) {
      void updatePreferences({ aqiStandard: next });
    }
  };

  const primaryIndexInfo = useMemo(() => {
    if (!snapshot) return null;
    return selectPrimaryIndex(snapshot.indexes, aqiStandard);
  }, [snapshot, aqiStandard]);

  const primaryClassification = useMemo(() => {
    if (!primaryIndexInfo) return null;
    return classifyAqi(
      primaryIndexInfo.index.aqi,
      primaryIndexInfo.matchedStandard,
    );
  }, [primaryIndexInfo]);

  const windowSummary = useMemo(
    () => findBestOutdoorWindows(forecast?.hourlyForecasts ?? [], aqiStandard),
    [forecast, aqiStandard],
  );

  const profileGuidance = useMemo(() => {
    if (!snapshot) return '';
    return getHealthRecommendationForProfile(
      snapshot.healthRecommendations,
      sensitivityProfile,
    );
  }, [snapshot, sensitivityProfile]);

  const isCurrentLocationSaved = useMemo(
    () =>
      savedLocations.some((loc) =>
        isNearCoordinates(loc.latitude, loc.longitude, coords.latitude, coords.longitude, 0.015),
      ),
    [savedLocations, coords.latitude, coords.longitude],
  );

  const handleSaveCurrentLocation = async () => {
    if (!user || isCurrentLocationSaved || savingLocation) return;
    setSavingLocation(true);
    try {
      await saveLocation({
        label: coords.label,
        formattedAddress: coords.formattedAddress,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
    } finally {
      setSavingLocation(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-teal-700 focus:text-white focus:rounded-lg focus:text-sm focus:font-medium"
      >
        Skip to main content
      </a>

      {mapsQuotaExceeded && (
        <div
          role="status"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <AppHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        onSignIn={signInWithGoogle}
        onSignOut={signOutUser}
      />

      <main
        id="main-content"
        className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6"
      >
        {authError && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-950"
          >
            Authentication notice: {authError}
          </div>
        )}

        {/* Workspace Controls Toolbar (Below Header) */}
        <WorkspaceToolbar
          quickCities={QUICK_CITIES}
          activeLatitude={coords.latitude}
          activeLongitude={coords.longitude}
          searchInput={searchInput}
          isSearching={isSearching}
          searchError={searchError}
          geoMessage={geoMessage}
          sensitivityProfile={sensitivityProfile}
          aqiStandard={aqiStandard}
          snapshot={snapshot}
          onSearchInputChange={setSearchInput}
          onSearchSubmit={handleSearchSubmit}
          onUseMyLocation={handleUseMyLocation}
          onSensitivityChange={handleSensitivityChange}
          onStandardChange={handleStandardChange}
          onSelectPresetCity={(city) =>
            setCoords({
              latitude: city.latitude,
              longitude: city.longitude,
              label: city.label,
              formattedAddress: city.label,
            })
          }
        />

        {loadError && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-900"
          >
            {loadError}
          </div>
        )}

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Hero 2-column split with items-stretch */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <OverviewHeroCard
                label={coords.label}
                latitude={coords.latitude}
                longitude={coords.longitude}
                snapshot={snapshot}
                primaryIndex={primaryIndexInfo?.index ?? null}
                primaryClassification={primaryClassification}
                sensitivityProfile={sensitivityProfile}
                profileGuidance={profileGuidance}
                bestWindowLabel={windowSummary.bestWindowLabel}
                isLoadingData={isLoadingData}
                canSaveLocation={Boolean(user)}
                isCurrentLocationSaved={isCurrentLocationSaved}
                savingLocation={savingLocation}
                onSaveCurrentLocation={handleSaveCurrentLocation}
                onOpenPlanTab={() => setActiveTab('plan')}
                onOpenForecastTab={() => setActiveTab('forecast')}
              />

              <div className="lg:col-span-7 flex flex-col">
                <AirQualityMap
                  latitude={coords.latitude}
                  longitude={coords.longitude}
                  locationLabel={coords.label}
                  aqiScore={primaryIndexInfo?.index.aqi ?? 0}
                  aqiLabel={primaryClassification?.label ?? 'Loading'}
                  savedLocations={savedLocations}
                  onSelectCoordinates={handleMapSelectCoordinates}
                />
              </div>
            </div>

            {/* Saved Locations Strip (Firestore Real-Time Sync) */}
            {user && (
              <SavedLocationsSection
                savedLocations={savedLocations}
                onSelectLocation={(loc) =>
                  setCoords({
                    latitude: loc.latitude,
                    longitude: loc.longitude,
                    label: loc.label,
                    formattedAddress: loc.formattedAddress,
                  })
                }
                onRemoveLocation={removeLocation}
              />
            )}

            {/* Pollutants, UV Index & Solar Exposure Breakdown */}
            <PollutantBreakdownSection
              snapshot={snapshot}
              solarUv={solarUv}
              isLoadingData={isLoadingData}
            />

            <ExposureCalculator
              pm25Value={extractPm25Value(snapshot)}
              isEstimated={!hasMeasuredPm25(snapshot)}
            />
          </div>
        )}

        {/* TAB 2: FORECAST & TRENDS */}
        {activeTab === 'forecast' && (
          <Suspense
            fallback={
              <TabLoadingFallback message="Loading 48-hour forecast and historical trends..." />
            }
          >
            <ForecastPanel
              forecast={forecast}
              history={history}
              aqiStandard={aqiStandard}
              loading={isLoadingData}
              locationLabel={coords.label}
            />
          </Suspense>
        )}

        {/* TAB 3: DAILY PLAN */}
        {activeTab === 'plan' && (
          <Suspense
            fallback={
              <TabLoadingFallback message="Loading personalized daily exposure planner..." />
            }
          >
            <DailyPlanPanel
              snapshot={snapshot}
              uvIndex={solarUv?.uvIndex}
              sensitivityProfile={sensitivityProfile}
              aqiStandard={aqiStandard}
              bestWindow={windowSummary.bestWindowLabel}
            />
          </Suspense>
        )}

        {/* TAB 4: ASSISTANT */}
        {activeTab === 'assistant' && (
          <Suspense
            fallback={
              <TabLoadingFallback message="Loading BreatheWise Air Quality Advisor..." />
            }
          >
            <AssistantPanel
              snapshot={snapshot}
              uvIndex={solarUv?.uvIndex}
              sensitivityProfile={sensitivityProfile}
              aqiStandard={aqiStandard}
              bestWindow={windowSummary.bestWindowLabel}
            />
          </Suspense>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-600">
          <p>
            BreatheWise AI · Environmental planning tool (not a substitute for
            professional medical advice).
          </p>
          <p>
            Powered by Google Maps Platform Air Quality, Solar, Weather &amp;
            Geocoding APIs, Gemini, and Firebase.
          </p>
        </div>
      </footer>
    </div>
  );
}
