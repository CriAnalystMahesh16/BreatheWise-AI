import { useState, useEffect, useCallback } from 'react';
import { LocationCoords } from '../types';

export interface GeolocationState {
  coords: LocationCoords | null;
  loading: boolean;
  error: string | null;
  permissionStatus: 'prompt' | 'granted' | 'denied' | 'unsupported';
  defaultLocationName: string;
}

export function getDefaultLocation(): { coords: LocationCoords; name: string } {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const offset = new Date().getTimezoneOffset(); // IST is -330 minutes
    const isIndia = tz.includes('Calcutta') || tz.includes('Kolkata') || tz.includes('India') || offset === -330;

    if (isIndia) {
      return {
        coords: { latitude: 18.5204, longitude: 73.8567 }, // Pune, Maharashtra
        name: 'Pune, Maharashtra, India'
      };
    }
  } catch {
    // Fallback to default
  }

  return {
    coords: { latitude: 28.6139, longitude: 77.2090 }, // New Delhi
    name: 'New Delhi, Delhi, India'
  };
}

export function useGeolocation() {
  const defaultLoc = getDefaultLocation();
  const [state, setState] = useState<GeolocationState>({
    coords: defaultLoc.coords,
    loading: true,
    error: null,
    permissionStatus: 'prompt',
    defaultLocationName: defaultLoc.name,
  });

  const requestPosition = useCallback(() => {
    const fallback = getDefaultLocation();
    if (!('geolocation' in navigator)) {
      setState({
        coords: fallback.coords,
        loading: false,
        error: 'Geolocation is not supported by your browser.',
        permissionStatus: 'unsupported',
        defaultLocationName: fallback.name,
      });
      return;
    }

    setState(prev => ({ ...prev, loading: true, error: null }));

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setState({
          coords: {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          },
          loading: false,
          error: null,
          permissionStatus: 'granted',
          defaultLocationName: 'Current Detected Location',
        });
      },
      (error) => {
        let errorMsg = 'Failed to retrieve GPS location.';
        let permStatus: GeolocationState['permissionStatus'] = 'denied';

        if (error.code === error.PERMISSION_DENIED) {
          errorMsg = 'Location permission was denied. Showing regional default.';
          permStatus = 'denied';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          errorMsg = 'Location information is unavailable.';
        } else if (error.code === error.TIMEOUT) {
          errorMsg = 'Location request timed out.';
        }

        setState({
          coords: fallback.coords,
          loading: false,
          error: errorMsg,
          permissionStatus: permStatus,
          defaultLocationName: fallback.name,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000,
      }
    );
  }, []);

  const setManualCoords = useCallback((coords: LocationCoords) => {
    setState(prev => ({
      ...prev,
      coords,
      loading: false,
      error: null,
      permissionStatus: 'granted',
    }));
  }, []);

  useEffect(() => {
    requestPosition();
  }, [requestPosition]);

  return {
    ...state,
    requestPosition,
    setManualCoords,
  };
}
