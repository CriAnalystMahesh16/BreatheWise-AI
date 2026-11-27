import { AQICategory } from '../types';

export interface AQIUIInfo {
  category: AQICategory;
  title: string;
  badgeBg: string;
  badgeText: string;
  borderColor: string;
  glowColor: string;
  description: string;
  accessibleSummary: string;
  iconSymbol: string;
}

export function getAQIUIInfo(aqi: number): AQIUIInfo {
  if (aqi <= 50) {
    return {
      category: 'GOOD',
      title: 'Good',
      badgeBg: 'bg-emerald-700 dark:bg-emerald-600',
      badgeText: 'text-white font-bold',
      borderColor: 'border-emerald-600',
      glowColor: 'shadow-emerald-500/20',
      description: 'Air quality is satisfactory and poses little to no risk.',
      accessibleSummary: `Air Quality Index is ${aqi}, rated Good. It is safe for all outdoor activities.`,
      iconSymbol: '✓'
    };
  }

  if (aqi <= 100) {
    return {
      category: 'MODERATE',
      title: 'Moderate',
      badgeBg: 'bg-amber-400 dark:bg-amber-500',
      badgeText: 'text-amber-950 font-bold',
      borderColor: 'border-amber-500',
      glowColor: 'shadow-amber-500/20',
      description: 'Air quality is acceptable; unusually sensitive people may experience minor issues.',
      accessibleSummary: `Air Quality Index is ${aqi}, rated Moderate. Sensitive individuals should consider reducing heavy outdoor exertion.`,
      iconSymbol: '!'
    };
  }

  if (aqi <= 150) {
    return {
      category: 'UNHEALTHY_SENSITIVE',
      title: 'Unhealthy for Sensitive Groups',
      badgeBg: 'bg-orange-700 dark:bg-orange-600',
      badgeText: 'text-white font-bold',
      borderColor: 'border-orange-600',
      glowColor: 'shadow-orange-500/20',
      description: 'Sensitive groups (asthma, children, elderly) may experience health effects.',
      accessibleSummary: `Air Quality Index is ${aqi}, rated Unhealthy for Sensitive Groups. Sensitive individuals should limit prolonged outdoor exertion.`,
      iconSymbol: '⚠'
    };
  }

  if (aqi <= 200) {
    return {
      category: 'UNHEALTHY',
      title: 'Unhealthy',
      badgeBg: 'bg-red-700 dark:bg-red-600',
      badgeText: 'text-white font-bold',
      borderColor: 'border-red-600',
      glowColor: 'shadow-red-500/20',
      description: 'General public may experience health effects; sensitive groups more serious effects.',
      accessibleSummary: `Air Quality Index is ${aqi}, rated Unhealthy. Everyone should reduce prolonged outdoor exertion.`,
      iconSymbol: '✖'
    };
  }

  if (aqi <= 300) {
    return {
      category: 'VERY_UNHEALTHY',
      title: 'Very Unhealthy',
      badgeBg: 'bg-purple-800 dark:bg-purple-700',
      badgeText: 'text-white font-bold',
      borderColor: 'border-purple-700',
      glowColor: 'shadow-purple-500/20',
      description: 'Health alert: risk of health effects is substantially increased for everyone.',
      accessibleSummary: `Air Quality Index is ${aqi}, rated Very Unhealthy. Health alert. Active children and adults should avoid all outdoor exertion.`,
      iconSymbol: '⛔'
    };
  }

  return {
    category: 'HAZARDOUS',
    title: 'Hazardous',
    badgeBg: 'bg-rose-950 dark:bg-rose-950 border border-rose-700',
    badgeText: 'text-rose-100 font-bold',
    borderColor: 'border-rose-900',
    glowColor: 'shadow-rose-900/30',
    description: 'Health warning of emergency conditions. Entire population is more likely to be affected.',
    accessibleSummary: `Air Quality Index is ${aqi}, rated Hazardous. Emergency conditions: remain indoors with sealed air filtration.`,
    iconSymbol: '☣'
  };
}

export function formatPollutantName(code: string): { label: string; sub: string } {
  switch (code.toLowerCase()) {
    case 'pm25':
      return { label: 'PM2.5', sub: 'Fine Particles (< 2.5 µm)' };
    case 'pm10':
      return { label: 'PM10', sub: 'Respirable Dust (< 10 µm)' };
    case 'o3':
      return { label: 'Ozone', sub: 'Ground Level (O₃)' };
    case 'no2':
      return { label: 'NO₂', sub: 'Nitrogen Dioxide' };
    case 'so2':
      return { label: 'SO₂', sub: 'Sulfur Dioxide' };
    case 'co':
      return { label: 'CO', sub: 'Carbon Monoxide' };
    default:
      return { label: code.toUpperCase(), sub: 'Pollutant' };
  }
}
