import { useState, useEffect, useCallback } from 'react';
import { AirQualityData, ForecastResponse, LocationCoords } from '../types';
import { clientApi } from '../api/clientApi';

export function useAirQuality(coords: LocationCoords | null, locationName?: string) {
  const [current, setCurrent] = useState<AirQualityData | null>(null);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!coords) return;

    setLoading(true);
    setError(null);

    try {
      const [aqiResult, forecastResult] = await Promise.all([
        clientApi.getAirQuality(coords.latitude, coords.longitude, locationName),
        clientApi.getForecast(coords.latitude, coords.longitude, locationName),
      ]);

      setCurrent(aqiResult);
      setForecast(forecastResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load air quality data.');
    } finally {
      setLoading(false);
    }
  }, [coords, locationName]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return {
    current,
    forecast,
    loading,
    error,
    refetch: fetchData,
  };
}
