import type { AqiStandard } from './types.ts';

export interface AqiClassification {
  tier: 'good' | 'moderate' | 'sensitive' | 'unhealthy' | 'very_unhealthy' | 'hazardous';
  label: string;
  shortTag: string;
  accessibleSymbol: string;
  badgeClasses: string;
  accentBarClass: string;
  guidance: string;
}

export interface UvClassification {
  riskLabel: 'Low' | 'Moderate' | 'High' | 'Very High' | 'Extreme';
  badgeClasses: string;
  barClasses: string;
  guidance: string;
}

interface UaqiBand {
  minAqi: number;
  classification: AqiClassification;
}

interface EpaBand {
  maxAqi: number;
  classification: AqiClassification;
}

interface UvBand {
  maxUv: number;
  classification: UvClassification;
}

const UAQI_BANDS: readonly UaqiBand[] = [
  {
    minAqi: 80,
    classification: {
      tier: 'good',
      label: 'Excellent Air Quality',
      shortTag: 'EXCELLENT',
      accessibleSymbol: 'Check',
      badgeClasses: 'bg-emerald-50 text-emerald-900 border-emerald-300',
      accentBarClass: 'bg-emerald-600',
      guidance: 'Ideal conditions for outdoor exercise, open-window ventilation, and commuting.',
    },
  },
  {
    minAqi: 60,
    classification: {
      tier: 'moderate',
      label: 'Good Air Quality',
      shortTag: 'GOOD',
      accessibleSymbol: 'Circle',
      badgeClasses: 'bg-teal-50 text-teal-900 border-teal-300',
      accentBarClass: 'bg-teal-600',
      guidance: 'Favorable air quality for most outdoor routines with low pollutant burden.',
    },
  },
  {
    minAqi: 40,
    classification: {
      tier: 'sensitive',
      label: 'Moderate Air Quality',
      shortTag: 'MODERATE',
      accessibleSymbol: 'Minus',
      badgeClasses: 'bg-amber-50 text-amber-950 border-amber-300',
      accentBarClass: 'bg-amber-600',
      guidance: 'Sensitive groups should monitor symptoms during prolonged outdoor exertion.',
    },
  },
  {
    minAqi: 20,
    classification: {
      tier: 'unhealthy',
      label: 'Low Air Quality',
      shortTag: 'LOW',
      accessibleSymbol: 'AlertTriangle',
      badgeClasses: 'bg-orange-50 text-orange-950 border-orange-300',
      accentBarClass: 'bg-orange-600',
      guidance: 'Reduce intense outdoor activity and prefer indoor filtered spaces.',
    },
  },
];

const UAQI_POOR_FALLBACK: AqiClassification = {
  tier: 'hazardous',
  label: 'Poor Air Quality',
  shortTag: 'POOR',
  accessibleSymbol: 'ShieldAlert',
  badgeClasses: 'bg-rose-50 text-rose-950 border-rose-300',
  accentBarClass: 'bg-rose-700',
  guidance: 'Keep windows closed, run HEPA filtration, and avoid outdoor exertion.',
};

const EPA_BANDS: readonly EpaBand[] = [
  {
    maxAqi: 50,
    classification: {
      tier: 'good',
      label: 'Good (US EPA)',
      shortTag: 'GOOD',
      accessibleSymbol: 'Check',
      badgeClasses: 'bg-emerald-50 text-emerald-900 border-emerald-300',
      accentBarClass: 'bg-emerald-600',
      guidance: 'Air quality poses little or no risk. Great conditions for outdoor activity.',
    },
  },
  {
    maxAqi: 100,
    classification: {
      tier: 'moderate',
      label: 'Moderate (US EPA)',
      shortTag: 'MODERATE',
      accessibleSymbol: 'Minus',
      badgeClasses: 'bg-amber-50 text-amber-950 border-amber-300',
      accentBarClass: 'bg-amber-600',
      guidance: 'Acceptable air quality; unusually sensitive individuals should pace prolonged exertion.',
    },
  },
  {
    maxAqi: 150,
    classification: {
      tier: 'sensitive',
      label: 'Unhealthy for Sensitive Groups',
      shortTag: 'SENSITIVE',
      accessibleSymbol: 'AlertTriangle',
      badgeClasses: 'bg-orange-50 text-orange-950 border-orange-300',
      accentBarClass: 'bg-orange-600',
      guidance: 'Sensitive groups should shorten outdoor exertion and carry rescue plans if applicable.',
    },
  },
  {
    maxAqi: 200,
    classification: {
      tier: 'unhealthy',
      label: 'Unhealthy (US EPA)',
      shortTag: 'UNHEALTHY',
      accessibleSymbol: 'AlertOctagon',
      badgeClasses: 'bg-rose-50 text-rose-950 border-rose-300',
      accentBarClass: 'bg-rose-700',
      guidance: 'Everyone should limit prolonged outdoor exertion; move workouts indoors.',
    },
  },
  {
    maxAqi: 300,
    classification: {
      tier: 'very_unhealthy',
      label: 'Very Unhealthy (US EPA)',
      shortTag: 'VERY UNHEALTHY',
      accessibleSymbol: 'ShieldAlert',
      badgeClasses: 'bg-purple-50 text-purple-950 border-purple-300',
      accentBarClass: 'bg-purple-700',
      guidance: 'Health alert: avoid outdoor exertion, close windows, and run indoor air purification.',
    },
  },
];

const EPA_HAZARDOUS_FALLBACK: AqiClassification = {
  tier: 'hazardous',
  label: 'Hazardous (US EPA)',
  shortTag: 'HAZARDOUS',
  accessibleSymbol: 'ShieldAlert',
  badgeClasses: 'bg-red-100 text-red-950 border-red-400',
  accentBarClass: 'bg-red-800',
  guidance: 'Emergency conditions: stay indoors with clean filtered air and wear N95/KN95 if travel is unavoidable.',
};

const UV_BANDS: readonly UvBand[] = [
  {
    maxUv: 2,
    classification: {
      riskLabel: 'Low',
      badgeClasses: 'bg-emerald-50 text-emerald-900 border-emerald-300',
      barClasses: 'bg-emerald-600',
      guidance: 'Minimal UV hazard. Standard sunglasses outdoors; SPF 30+ if on snow or water.',
    },
  },
  {
    maxUv: 5,
    classification: {
      riskLabel: 'Moderate',
      badgeClasses: 'bg-amber-50 text-amber-950 border-amber-300',
      barClasses: 'bg-amber-600',
      guidance: 'Wear broad-spectrum SPF 30+ sunscreen, sunglasses, and seek midday shade.',
    },
  },
  {
    maxUv: 7,
    classification: {
      riskLabel: 'High',
      badgeClasses: 'bg-orange-50 text-orange-950 border-orange-300',
      barClasses: 'bg-orange-600',
      guidance: 'Protection required: SPF 30+, wide-brimmed hat, UV-blocking eyewear, and shade 10 AM–4 PM.',
    },
  },
  {
    maxUv: 10,
    classification: {
      riskLabel: 'Very High',
      badgeClasses: 'bg-rose-50 text-rose-950 border-rose-300',
      barClasses: 'bg-rose-700',
      guidance: 'Extra protection essential: minimize midday sun exposure and wear UPF protective clothing.',
    },
  },
];

const UV_EXTREME_FALLBACK: UvClassification = {
  riskLabel: 'Extreme',
  badgeClasses: 'bg-purple-50 text-purple-950 border-purple-300',
  barClasses: 'bg-purple-700',
  guidance: 'Avoid direct sun between late morning and mid-afternoon; seek full shade and SPF 50+.',
};

/**
 * Classifies AQI values with explicit non-color text labels and accessible symbols.
 * Supports Universal AQI (UAQI: 0-100 where higher is cleaner) and US EPA AQI (0-500 where lower is cleaner).
 */
export function classifyAqi(aqi: number, standard: AqiStandard): AqiClassification {
  const safeAqi = Number.isFinite(aqi) ? Math.max(0, aqi) : 0;

  if (standard === 'uaqi') {
    const matched = UAQI_BANDS.find((band) => safeAqi >= band.minAqi);
    return matched ? matched.classification : UAQI_POOR_FALLBACK;
  }

  const matched = EPA_BANDS.find((band) => safeAqi <= band.maxAqi);
  return matched ? matched.classification : EPA_HAZARDOUS_FALLBACK;
}

/**
 * Classifies WHO UV Index (0-11+) with explicit text labels and accessible protection guidance.
 */
export function classifyUvIndex(uvIndex: number): UvClassification {
  const safeUv = Number.isFinite(uvIndex) ? Math.max(0, Math.round(uvIndex)) : 0;
  const matched = UV_BANDS.find((band) => safeUv <= band.maxUv);
  return matched ? matched.classification : UV_EXTREME_FALLBACK;
}
