import React from 'react';
import { MapPin, Navigation, Compass, Layers } from 'lucide-react';
import { GeocodeResult } from '../../types';
import { getAQIUIInfo } from '../../utils/aqiUtils';

interface InteractiveAirMapProps {
  currentLat: number;
  currentLng: number;
  currentAqi: number;
  locationName: string;
  onSelectCity: (geo: GeocodeResult) => void;
}

const PRESET_CITIES: GeocodeResult[] = [
  { formattedAddress: 'Pune, Maharashtra, India', city: 'Pune', country: 'India', latitude: 18.5204, longitude: 73.8567, source: 'OFFLINE_GEO_INDEX' },
  { formattedAddress: 'Mumbai, Maharashtra, India', city: 'Mumbai', country: 'India', latitude: 19.0760, longitude: 72.8777, source: 'OFFLINE_GEO_INDEX' },
  { formattedAddress: 'New Delhi, Delhi, India', city: 'Delhi', country: 'India', latitude: 28.6139, longitude: 77.2090, source: 'OFFLINE_GEO_INDEX' },
  { formattedAddress: 'Bengaluru, Karnataka, India', city: 'Bengaluru', country: 'India', latitude: 12.9716, longitude: 77.5946, source: 'OFFLINE_GEO_INDEX' },
  { formattedAddress: 'Hyderabad, Telangana, India', city: 'Hyderabad', country: 'India', latitude: 17.3850, longitude: 78.4867, source: 'OFFLINE_GEO_INDEX' },
  { formattedAddress: 'Kolkata, West Bengal, India', city: 'Kolkata', country: 'India', latitude: 22.5726, longitude: 88.3639, source: 'OFFLINE_GEO_INDEX' },
  { formattedAddress: 'Chennai, Tamil Nadu, India', city: 'Chennai', country: 'India', latitude: 13.0827, longitude: 80.2707, source: 'OFFLINE_GEO_INDEX' },
  { formattedAddress: 'London, UK', city: 'London', country: 'UK', latitude: 51.5074, longitude: -0.1278, source: 'OFFLINE_GEO_INDEX' },
  { formattedAddress: 'Tokyo, Japan', city: 'Tokyo', country: 'Japan', latitude: 35.6762, longitude: 139.6503, source: 'OFFLINE_GEO_INDEX' },
  { formattedAddress: 'New York, NY, USA', city: 'New York', country: 'USA', latitude: 40.7128, longitude: -74.0060, source: 'OFFLINE_GEO_INDEX' }
];

export const InteractiveAirMap: React.FC<InteractiveAirMapProps> = ({
  currentLat,
  currentLng,
  currentAqi,
  locationName,
  onSelectCity,
}) => {
  const ui = getAQIUIInfo(currentAqi);

  return (
    <section className="mt-8 bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-700/80" aria-labelledby="map-heading">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <Compass className="w-5 h-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            <h2 id="map-heading" className="text-xl font-bold text-slate-900 dark:text-white">
              Google Maps Air Quality Coordinate Context
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Geographic pin: {Math.abs(currentLat).toFixed(4)}° {currentLat >= 0 ? 'N' : 'S'}, {Math.abs(currentLng).toFixed(4)}° {currentLng >= 0 ? 'E' : 'W'}
          </p>
        </div>

        {/* Global Cities Quick Switcher */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-semibold text-slate-500 mr-1 hidden lg:inline">Quick Jump:</span>
          {PRESET_CITIES.map((city) => (
            <button
              key={city.city}
              type="button"
              onClick={() => onSelectCity(city)}
              className="px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-teal-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition"
              aria-label={`Jump to ${city.city}`}
            >
              {city.city}
            </button>
          ))}
        </div>
      </div>

      {/* Stylized Air Quality Map Container */}
      <div className="relative w-full h-80 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 overflow-hidden border border-slate-700/60 flex items-center justify-center p-6 text-white shadow-inner">
        {/* Geographic grid lines */}
        <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:24px_24px]" />

        {/* Dynamic Air Quality Heat Rings */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className={`w-96 h-96 rounded-full opacity-20 filter blur-3xl ${ui.badgeBg}`} />
          <div className={`w-56 h-56 rounded-full opacity-30 filter blur-2xl ${ui.badgeBg}`} />
        </div>

        {/* Center Target Marker */}
        <div className="relative z-10 flex flex-col items-center">
          <div className="relative flex items-center justify-center">
            <span className={`absolute w-16 h-16 rounded-full animate-ping opacity-30 ${ui.badgeBg}`} />
            <div className={`w-12 h-12 rounded-2xl ${ui.badgeBg} flex items-center justify-center shadow-lg text-white font-black text-lg border-2 border-white`}>
              <MapPin className="w-6 h-6" />
            </div>
          </div>

          <div className="mt-3 text-center bg-slate-900/90 backdrop-blur-md px-4 py-2 rounded-xl border border-slate-700 shadow-xl max-w-sm">
            <p className="text-sm font-bold text-white truncate">{locationName}</p>
            <div className="flex items-center justify-center gap-2 mt-0.5 text-xs">
              <span className="font-semibold text-teal-400">AQI {currentAqi}</span>
              <span className="text-slate-400">•</span>
              <span className="text-slate-300 font-medium">{ui.title}</span>
            </div>
          </div>
        </div>

        {/* Map Legend Overlay */}
        <div className="absolute bottom-3 left-3 bg-slate-900/90 backdrop-blur-md p-3 rounded-xl border border-slate-700 text-[11px] space-y-1.5 shadow-lg">
          <div className="flex items-center gap-1.5 text-slate-400 font-semibold mb-1">
            <Layers className="w-3.5 h-3.5 text-teal-400" />
            AQI Exposure Scale
          </div>
          <div className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-sm bg-emerald-500" title="0-50 Good" />
            <span className="w-3 h-3 rounded-sm bg-amber-500" title="51-100 Moderate" />
            <span className="w-3 h-3 rounded-sm bg-orange-500" title="101-150 Sensitive" />
            <span className="w-3 h-3 rounded-sm bg-red-500" title="151-200 Unhealthy" />
            <span className="w-3 h-3 rounded-sm bg-purple-600" title="201-300 Very Unhealthy" />
            <span className="w-3 h-3 rounded-sm bg-rose-900" title="301+ Hazardous" />
            <span className="text-[10px] text-slate-400 ml-1">0 to 500</span>
          </div>
        </div>

        {/* Coords pill */}
        <div className="absolute top-3 right-3 bg-slate-900/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-700 text-[11px] font-mono text-slate-300 flex items-center gap-1.5">
          <Navigation className="w-3 h-3 text-teal-400" />
          <span>{currentLat.toFixed(3)}°, {currentLng.toFixed(3)}°</span>
        </div>
      </div>
    </section>
  );
};
