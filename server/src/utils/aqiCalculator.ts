import { AQICategory } from '../types/index.js';

export interface AQIMeta {
  category: AQICategory;
  displayName: string;
  colorHex: string;
  badgeTextColor: string;
  description: string;
  healthImplications: string;
  accessibleSummary: string;
}

export function getAQICategory(aqi: number): AQICategory {
  if (aqi <= 50) return 'GOOD';
  if (aqi <= 100) return 'MODERATE';
  if (aqi <= 150) return 'UNHEALTHY_SENSITIVE';
  if (aqi <= 200) return 'UNHEALTHY';
  if (aqi <= 300) return 'VERY_UNHEALTHY';
  return 'HAZARDOUS';
}

export function getAQIMeta(aqi: number): AQIMeta {
  const category = getAQICategory(aqi);

  switch (category) {
    case 'GOOD':
      return {
        category,
        displayName: 'Good Air Quality',
        colorHex: '#059669', // Emerald 600 - High contrast WCAG AA
        badgeTextColor: '#FFFFFF',
        description: 'Air quality is satisfactory and poses little or no health risk.',
        healthImplications: 'Air pollution poses little or no risk. Safe for outdoor physical activities for all groups.',
        accessibleSummary: `Air Quality Index is ${aqi}, rated Good. It is safe for all outdoor activities.`
      };

    case 'MODERATE':
      return {
        category,
        displayName: 'Moderate Air Quality',
        colorHex: '#D97706', // Amber 600
        badgeTextColor: '#FFFFFF',
        description: 'Air quality is acceptable; however, some pollutants may affect unusually sensitive individuals.',
        healthImplications: 'Extremely sensitive individuals may experience minor irritation. General public is not affected.',
        accessibleSummary: `Air Quality Index is ${aqi}, rated Moderate. Sensitive individuals should consider reducing prolonged outdoor exertion.`
      };

    case 'UNHEALTHY_SENSITIVE':
      return {
        category,
        displayName: 'Unhealthy for Sensitive Groups',
        colorHex: '#EA580C', // Orange 600
        badgeTextColor: '#FFFFFF',
        description: 'Members of sensitive groups may experience health effects. General public is less likely to be affected.',
        healthImplications: 'People with respiratory or heart conditions, children, and older adults should limit heavy outdoor exertion.',
        accessibleSummary: `Air Quality Index is ${aqi}, rated Unhealthy for Sensitive Groups. Individuals with asthma or heart conditions should limit strenuous outdoor activity.`
      };

    case 'UNHEALTHY':
      return {
        category,
        displayName: 'Unhealthy',
        colorHex: '#DC2626', // Red 600
        badgeTextColor: '#FFFFFF',
        description: 'Everyone may begin to experience adverse health effects; sensitive groups may experience more serious effects.',
        healthImplications: 'Increased risk of adverse respiratory effects in general public; significant exacerbation for sensitive groups.',
        accessibleSummary: `Air Quality Index is ${aqi}, rated Unhealthy. Everyone should reduce prolonged outdoor exertion.`
      };

    case 'VERY_UNHEALTHY':
      return {
        category,
        displayName: 'Very Unhealthy',
        colorHex: '#7C3AED', // Purple 600
        badgeTextColor: '#FFFFFF',
        description: 'Health alert: the risk of health effects is substantially increased for everyone.',
        healthImplications: 'Active children and adults, and people with respiratory illness, should avoid all outdoor exertion.',
        accessibleSummary: `Air Quality Index is ${aqi}, rated Very Unhealthy. Health alert in effect. Avoid outdoor activities.`
      };

    case 'HAZARDOUS':
      return {
        category,
        displayName: 'Hazardous',
        colorHex: '#991B1B', // Dark Maroon 800
        badgeTextColor: '#FFFFFF',
        description: 'Health warning of emergency conditions: everyone is more likely to be affected.',
        healthImplications: 'Serious risk of respiratory distress and systemic effects across the entire population.',
        accessibleSummary: `Air Quality Index is ${aqi}, rated Hazardous. Emergency conditions: remain indoors with air filtration.`
      };
  }
}

export function formatPollutantName(code: string): string {
  const map: Record<string, string> = {
    pm25: 'PM2.5 (Fine Particles)',
    pm10: 'PM10 (Respirable Dust)',
    o3: 'Ozone (O₃)',
    no2: 'Nitrogen Dioxide (NO₂)',
    so2: 'Sulfur Dioxide (SO₂)',
    co: 'Carbon Monoxide (CO)',
  };
  return map[code.toLowerCase()] || code.toUpperCase();
}
