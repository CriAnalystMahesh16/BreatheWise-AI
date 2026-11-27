import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchAirQualityForecast,
  fetchAirQualityHistory,
  fetchCurrentAirQuality,
  fetchSolarUvTelemetry,
  geocodeLocation,
  reverseGeocodeCoords,
} from '../lib/apiClient.ts';
import { getErrorMessage } from '../shared/errorUtils.ts';
import type {
  AirQualityForecast,
  AirQualityHistory,
  AirQualitySnapshot,
  SolarUvTelemetry,
} from '../shared/types.ts';

export interface SelectedLocation {
  latitude: number;
  longitude: number;
  label: string;
  formattedAddress: string;
}

const DEFAULT_LOCATION: SelectedLocation = {
  latitude: 37.7749,
  longitude: -122.4194,
  label: 'San Francisco, CA',
  formattedAddress: 'San Francisco, CA, USA',
};

/**
 * Manages active monitoring coordinates, geocoding/geolocation search,
 * Google Maps quota notifications, and parallel environmental telemetry loading.
 */
export function useLocationTelemetry() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [coords, setCoords] = useState<SelectedLocation>(DEFAULT_LOCATION);

  const [searchInput, setSearchInput] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const [snapshot, setSnapshot] = useState<AirQualitySnapshot | null>(null);
  const [forecast, setForecast] = useState<AirQualityForecast | null>(null);
  const [history, setHistory] = useState<AirQualityHistory | null>(null);
  const [solarUv, setSolarUv] = useState<SolarUvTelemetry | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const loadLocationTelemetry = useCallback(
    async (latitude: number, longitude: number, label: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsLoadingData(true);
      setLoadError(null);

      try {
        const [currentRes, forecastRes, historyRes, solarUvRes] = await Promise.all([
          fetchCurrentAirQuality(latitude, longitude, label, controller.signal),
          fetchAirQualityForecast(latitude, longitude, controller.signal),
          fetchAirQualityHistory(latitude, longitude, controller.signal),
          fetchSolarUvTelemetry(latitude, longitude, controller.signal).catch(
            () => null,
          ),
        ]);

        if (controller.signal.aborted) return;
        setSnapshot(currentRes);
        setForecast(forecastRes);
        setHistory(historyRes);
        setSolarUv(solarUvRes);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setLoadError(
          getErrorMessage(err, 'Unable to fetch air quality conditions right now.'),
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingData(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    void loadLocationTelemetry(coords.latitude, coords.longitude, coords.label);
    return () => abortRef.current?.abort();
  }, [coords.latitude, coords.longitude, coords.label, loadLocationTelemetry]);

  const handleSearchSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = searchInput.trim();
      if (trimmed.length < 2) {
        setSearchError('Enter at least 2 characters to search a city or address.');
        return;
      }

      setIsSearching(true);
      setSearchError(null);
      setGeoMessage(null);

      try {
        const result = await geocodeLocation(trimmed);
        setCoords({
          latitude: result.latitude,
          longitude: result.longitude,
          label: result.label,
          formattedAddress: result.formattedAddress,
        });
        setSearchInput('');
      } catch (err) {
        setSearchError(getErrorMessage(err, 'Unable to locate that address.'));
      } finally {
        setIsSearching(false);
      }
    },
    [searchInput],
  );

  const applyReverseGeocodedLocation = useCallback(
    async (lat: number, lng: number) => {
      try {
        const rev = await reverseGeocodeCoords(lat, lng);
        setCoords({
          latitude: lat,
          longitude: lng,
          label: rev.label,
          formattedAddress: rev.formattedAddress,
        });
      } catch {
        setCoords({
          latitude: lat,
          longitude: lng,
          label: `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
          formattedAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        });
      }
    },
    [],
  );

  const handleUseMyLocation = useCallback(() => {
    setGeoMessage(null);
    setSearchError(null);
    if (!('geolocation' in navigator)) {
      setGeoMessage('Browser geolocation is unavailable on this device.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        void applyReverseGeocodedLocation(lat, lng);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGeoMessage(
            'Location permission was denied. You can search any city above or pick a preset.',
          );
        } else {
          setGeoMessage('Unable to acquire GPS coordinates right now.');
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 120_000 },
    );
  }, [applyReverseGeocodedLocation]);

  const handleMapSelectCoordinates = useCallback(
    async (lat: number, lng: number, knownLabel?: string) => {
      setGeoMessage(null);
      if (knownLabel) {
        setCoords({
          latitude: lat,
          longitude: lng,
          label: knownLabel,
          formattedAddress: knownLabel,
        });
        return;
      }
      await applyReverseGeocodedLocation(lat, lng);
    },
    [applyReverseGeocodedLocation],
  );

  return {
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
  };
}
