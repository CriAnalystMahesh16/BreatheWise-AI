/// <reference types="google.maps" />
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMapCanvas,
  Pin,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { Compass, Layers, MapPin } from 'lucide-react';
import type { HeatmapType, SavedLocationDoc } from '../shared/types.ts';

interface AirQualityMapProps {
  latitude: number;
  longitude: number;
  locationLabel: string;
  aqiScore: number;
  aqiLabel: string;
  savedLocations: SavedLocationDoc[];
  onSelectCoordinates: (lat: number, lng: number, label?: string) => void;
}

type HeatmapSelection = 'NONE' | HeatmapType;

const HEATMAP_OPTIONS: ReadonlyArray<{ value: HeatmapSelection; label: string }> = [
  { value: 'NONE', label: 'Map Only' },
  { value: 'US_AQI', label: 'US AQI Layer' },
  { value: 'UAQI_RED_GREEN', label: 'Universal AQI' },
  { value: 'PM25_INDIGO_PERSIAN', label: 'PM2.5 Plume' },
];

function isHeatmapSelection(value: string): value is HeatmapSelection {
  return HEATMAP_OPTIONS.some((option) => option.value === value);
}

function detachOverlay(
  map: google.maps.Map,
  overlayRef: React.MutableRefObject<google.maps.ImageMapType | null>,
): void {
  if (!overlayRef.current) return;
  const idx = map.overlayMapTypes.getArray().indexOf(overlayRef.current);
  if (idx !== -1) {
    map.overlayMapTypes.removeAt(idx);
  }
  overlayRef.current = null;
}

const HeatmapTileOverlay: React.FC<{ mode: HeatmapSelection }> = ({ mode }) => {
  const map = useMap();
  const overlayRef = useRef<google.maps.ImageMapType | null>(null);

  useEffect(() => {
    if (!map) return;

    detachOverlay(map, overlayRef);

    if (mode === 'NONE' || typeof google === 'undefined' || !google.maps?.ImageMapType) {
      return;
    }

    const tileOverlay = new google.maps.ImageMapType({
      getTileUrl: (coord, zoom) => {
        if (zoom < 0 || zoom > 16) return null;
        const numTiles = 1 << zoom;
        if (coord.y < 0 || coord.y >= numTiles) return null;
        const normalizedX = ((coord.x % numTiles) + numTiles) % numTiles;
        return `/api/air-quality/tiles/${mode}/${zoom}/${normalizedX}/${coord.y}`;
      },
      tileSize: new google.maps.Size(256, 256),
      maxZoom: 16,
      minZoom: 0,
      name: `Air Quality (${mode})`,
      opacity: 0.58,
    });

    map.overlayMapTypes.insertAt(0, tileOverlay);
    overlayRef.current = tileOverlay;

    return () => {
      detachOverlay(map, overlayRef);
    };
  }, [map, mode]);

  return null;
};

const MapCameraSynchronizer: React.FC<{ latitude: number; longitude: number }> = ({
  latitude,
  longitude,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    map.panTo({ lat: latitude, lng: longitude });
  }, [map, latitude, longitude]);

  return null;
};

function formatHemisphereCoordinates(latitude: number, longitude: number): string {
  const latDir = latitude >= 0 ? 'N' : 'S';
  const lngDir = longitude >= 0 ? 'E' : 'W';
  return `${Math.abs(latitude).toFixed(4)}° ${latDir}, ${Math.abs(longitude).toFixed(4)}° ${lngDir}`;
}

const FallbackCoordinateView: React.FC<
  AirQualityMapProps & { statusNote: string }
> = ({
  latitude,
  longitude,
  locationLabel,
  aqiScore,
  aqiLabel,
  savedLocations,
  onSelectCoordinates,
  statusNote,
}) => {
  return (
    <div
      className="relative w-full h-full min-h-[380px] bg-slate-100 rounded-xl border border-slate-200 flex flex-col justify-between p-5"
      role="region"
      aria-label={`Location coordinates and saved stations near ${locationLabel}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-600">Geospatial Context</p>
          <h3 className="text-base font-semibold text-slate-900 mt-0.5">
            {locationLabel}
          </h3>
          <p className="font-mono tabular-nums text-xs text-slate-600 mt-1">
            {formatHemisphereCoordinates(latitude, longitude)}
          </p>
        </div>
        <div className="text-right">
          <span className="font-mono tabular-nums text-lg font-semibold text-slate-900">
            AQI {Math.round(aqiScore)}
          </span>
          <p className="text-xs text-slate-600">{aqiLabel}</p>
        </div>
      </div>

      <div className="my-4 flex-1 flex items-center justify-center border border-dashed border-slate-300 rounded-lg bg-white/80 p-4">
        <div className="text-center max-w-sm">
          <Compass className="w-8 h-8 text-teal-700 mx-auto mb-2" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-800">
            Interactive Map Canvas Unavailable
          </p>
          <p className="text-xs text-slate-600 mt-1">{statusNote}</p>
        </div>
      </div>

      {savedLocations.length > 0 && (
        <div>
          <p className="text-xs font-medium text-slate-600 mb-2">
            Saved Monitoring Pins
          </p>
          <div className="flex flex-wrap gap-2">
            {savedLocations.slice(0, 4).map((loc) => (
              <button
                key={loc.locationId}
                type="button"
                onClick={() =>
                  onSelectCoordinates(loc.latitude, loc.longitude, loc.label)
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 hover:border-teal-600 hover:text-teal-800 transition-colors whitespace-nowrap"
              >
                <MapPin className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                {loc.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const InteractiveGoogleMapInner: React.FC<AirQualityMapProps> = (props) => {
  const {
    latitude,
    longitude,
    locationLabel,
    aqiScore,
    aqiLabel,
    savedLocations,
    onSelectCoordinates,
  } = props;

  const loadingStatus = useApiLoadingStatus();
  const [heatmapMode, setHeatmapMode] = useState<HeatmapSelection>('NONE');
  const [infoOpen, setInfoOpen] = useState(true);
  const [markerEl, setMarkerEl] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);

  const markerRef = useCallback(
    (node: google.maps.marker.AdvancedMarkerElement | null) => {
      setMarkerEl(node);
    },
    [],
  );

  if (
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <FallbackCoordinateView
        {...props}
        statusNote="Interactive map tiles could not authenticate right now; server-side Air Quality telemetry and forecasts remain active."
      />
    );
  }

  return (
    <div className="relative w-full h-full min-h-[380px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
      <div className="absolute top-3 left-3 z-10 flex items-center gap-1 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg p-1 shadow-sm">
        <Layers className="w-4 h-4 text-slate-600 ml-1.5 mr-0.5 shrink-0" aria-hidden="true" />
        <label htmlFor="heatmap-layer-select" className="sr-only">
          Air quality heatmap layer
        </label>
        <select
          id="heatmap-layer-select"
          value={heatmapMode}
          onChange={(e) => {
            if (isHeatmapSelection(e.target.value)) {
              setHeatmapMode(e.target.value);
            }
          }}
          className="text-xs font-medium text-slate-800 bg-transparent pr-2 py-1 rounded focus-visible:ring-2 focus-visible:ring-teal-700 cursor-pointer"
        >
          {HEATMAP_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <GoogleMapCanvas
        defaultCenter={{ lat: latitude, lng: longitude }}
        defaultZoom={11}
        mapId="DEMO_MAP_ID"
        gestureHandling="greedy"
        disableDefaultUI={false}
        mapTypeControl={false}
        streetViewControl={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        className="w-full h-full min-h-[380px]"
        onClick={(ev) => {
          const latLng = ev.detail?.latLng;
          if (latLng) {
            onSelectCoordinates(latLng.lat, latLng.lng);
            setInfoOpen(true);
          }
        }}
      >
        <MapCameraSynchronizer latitude={latitude} longitude={longitude} />
        <HeatmapTileOverlay mode={heatmapMode} />

        <AdvancedMarker
          ref={markerRef}
          position={{ lat: latitude, lng: longitude }}
          onClick={() => setInfoOpen((prev) => !prev)}
          title={locationLabel}
        >
          <Pin background="#0F766E" borderColor="#115E59" glyphColor="#FFFFFF" />
        </AdvancedMarker>

        {savedLocations
          .filter(
            (loc) =>
              Math.abs(loc.latitude - latitude) > 0.01 ||
              Math.abs(loc.longitude - longitude) > 0.01,
          )
          .slice(0, 10)
          .map((loc) => (
            <AdvancedMarker
              key={loc.locationId}
              position={{ lat: loc.latitude, lng: loc.longitude }}
              title={loc.label}
              onClick={() =>
                onSelectCoordinates(loc.latitude, loc.longitude, loc.label)
              }
            >
              <Pin background="#334155" borderColor="#0F172A" glyphColor="#FFFFFF" />
            </AdvancedMarker>
          ))}

        {infoOpen && markerEl && (
          <InfoWindow anchor={markerEl} onCloseClick={() => setInfoOpen(false)}>
            <div className="p-1 max-w-[210px] text-slate-900">
              <p className="text-xs font-semibold truncate">{locationLabel}</p>
              <p className="font-mono tabular-nums text-xs text-slate-700 mt-0.5">
                AQI {Math.round(aqiScore)} · {aqiLabel}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Click anywhere on the map to sample another point.
              </p>
            </div>
          </InfoWindow>
        )}
      </GoogleMapCanvas>
    </div>
  );
};

function readBrowserMapsKey(): string | undefined {
  const env: Partial<ImportMetaEnv> | undefined = import.meta.env;
  const rawKey = env?.VITE_GOOGLE_MAPS_API_KEY;
  return typeof rawKey === 'string' && rawKey.length > 0 ? rawKey : undefined;
}

export const AirQualityMap: React.FC<AirQualityMapProps> = (props) => {
  const browserMapsKey = readBrowserMapsKey();

  if (!browserMapsKey || browserMapsKey === 'MY_VITE_GOOGLE_MAPS_API_KEY') {
    return (
      <FallbackCoordinateView
        {...props}
        statusNote="Browser Maps JS key (VITE_GOOGLE_MAPS_API_KEY) is not configured in this build; server-side Google Air Quality and Geocoding telemetry remain active."
      />
    );
  }

  return (
    <APIProvider apiKey={browserMapsKey} language="en" region="US">
      <InteractiveGoogleMapInner {...props} />
    </APIProvider>
  );
};
