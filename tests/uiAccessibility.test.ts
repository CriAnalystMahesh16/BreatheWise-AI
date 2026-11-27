import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AirQualityMap } from '../src/components/AirQualityMap.tsx';
import { ErrorBoundary } from '../src/components/ErrorBoundary.tsx';
import { ExposureCalculator } from '../src/components/ExposureCalculator.tsx';
import { ForecastPanel } from '../src/components/ForecastPanel.tsx';
import { ForecastTrendChart, buildChartGeometry } from '../src/components/ForecastTrendViews.tsx';
import { OverviewHeroCard } from '../src/components/OverviewHeroCard.tsx';
import { PollutantBreakdownSection } from '../src/components/PollutantBreakdownSection.tsx';
import { WorkspaceToolbar } from '../src/components/WorkspaceToolbar.tsx';
import { classifyAqi, findBestOutdoorWindows } from '../src/shared/airQualityUtils.ts';
import type {
  AirQualityForecast,
  AirQualitySnapshot,
  SolarUvTelemetry,
} from '../src/shared/types.ts';

const SAMPLE_SNAPSHOT: AirQualitySnapshot = {
  location: {
    latitude: 37.7749,
    longitude: -122.4194,
    label: 'San Francisco, CA',
    formattedAddress: 'San Francisco, CA, USA',
  },
  dateTime: '2026-11-22T15:00:00Z',
  fetchedAt: '2026-11-22T15:01:00Z',
  regionCode: 'us',
  indexes: [
    {
      code: 'uaqi',
      displayName: 'Universal AQI',
      aqi: 82,
      aqiDisplay: '82',
      category: 'Excellent air quality',
      dominantPollutant: 'pm25',
    },
  ],
  pollutants: [
    {
      code: 'pm25',
      displayName: 'PM2.5',
      fullName: 'Fine particulate matter (<2.5µm)',
      concentration: { value: 9.2, units: 'MICROGRAMS_PER_CUBIC_METER' },
      additionalInfo: {
        sources: 'Urban traffic and combustion',
        effects: 'Can reach deep lung alveoli.',
      },
    },
  ],
  healthRecommendations: {
    generalPopulation: 'Air quality is clean for outdoor activity.',
  },
  dataSource: 'sample_baseline',
  isDemoFallback: true,
  fallbackReason: 'Google Air Quality API returned status 403; displaying labeled sample baseline.',
};

const SAMPLE_SOLAR_UV: SolarUvTelemetry = {
  location: { latitude: 37.7749, longitude: -122.4194 },
  fetchedAt: '2026-11-22T15:01:00Z',
  uvIndex: 5,
  isDaytime: true,
  cloudCoverPercent: 25,
  temperatureC: 19,
  relativeHumidityPercent: 58,
  weatherSummary: 'Partly cloudy',
  uvDataSource: 'live_google_weather',
  uvIsDemoFallback: false,
  solarDataSource: 'sample_baseline',
  solarIsDemoFallback: true,
  maxSunshineHoursPerYear: 1850,
  medianSunshineHoursPerYear: 1620,
  imageryQuality: 'HIGH',
};

const SAMPLE_FORECAST: AirQualityForecast = {
  location: { latitude: 37.7749, longitude: -122.4194 },
  regionCode: 'us',
  fetchedAt: '2026-11-22T15:01:00Z',
  hourlyForecasts: [
    {
      dateTime: '2026-11-22T16:00:00Z',
      indexes: [
        {
          code: 'uaqi',
          displayName: 'Universal AQI',
          aqi: 84,
          aqiDisplay: '84',
          category: 'Excellent air quality',
          dominantPollutant: 'o3',
        },
      ],
    },
    {
      dateTime: '2026-11-22T17:00:00Z',
      indexes: [
        {
          code: 'uaqi',
          displayName: 'Universal AQI',
          aqi: 78,
          aqiDisplay: '78',
          category: 'Good air quality',
          dominantPollutant: 'pm25',
        },
      ],
    },
  ],
  dataSource: 'live_google_aq',
  isDemoFallback: false,
};

describe('UI component rendering and WCAG 2.1 AA accessibility checks', () => {
  it('OverviewHeroCard renders h1 heading, aria-live score, and non-color AQI badge', () => {
    const html = renderToStaticMarkup(
      React.createElement(OverviewHeroCard, {
        label: 'San Francisco, CA',
        latitude: 37.7749,
        longitude: -122.4194,
        snapshot: SAMPLE_SNAPSHOT,
        primaryIndex: SAMPLE_SNAPSHOT.indexes[0],
        primaryClassification: classifyAqi(82, 'uaqi'),
        sensitivityProfile: 'general',
        profileGuidance: 'Air quality is clean for outdoor activity.',
        bestWindowLabel: '7:00 AM – 9:00 AM',
        isLoadingData: false,
        canSaveLocation: true,
        isCurrentLocationSaved: false,
        savingLocation: false,
        onSaveCurrentLocation: () => undefined,
        onOpenPlanTab: () => undefined,
        onOpenForecastTab: () => undefined,
      }),
    );

    assert.ok(html.includes('<h1 id="current-aqi-heading"'));
    assert.ok(html.includes('aria-live="polite"'));
    assert.ok(html.includes('Excellent Air Quality'));
    assert.ok(html.includes('San Francisco, CA'));
  });

  it('ExposureCalculator exposes aria-valuetext, modeling assumptions, and estimated PM2.5 note', () => {
    const html = renderToStaticMarkup(
      React.createElement(ExposureCalculator, {
        pm25Value: 18.4,
        isEstimated: true,
      }),
    );

    assert.ok(html.includes('aria-valuetext="45 minutes at 22 liters per minute"'));
    assert.ok(html.includes('aria-pressed="true"'));
    assert.ok(html.includes('Modeling assumptions:'));
    assert.ok(html.includes('reference estimate'));
    assert.ok(html.includes('Unfiltered Outdoors'));
    assert.ok(html.includes('Closed-Window Indoors'));
    assert.ok(html.includes('Well-Fitted N95 / KN95'));
  });

  it('PollutantBreakdownSection renders accessible progressbars and SolarUvCard provenance', () => {
    const html = renderToStaticMarkup(
      React.createElement(PollutantBreakdownSection, {
        snapshot: SAMPLE_SNAPSHOT,
        solarUv: SAMPLE_SOLAR_UV,
        isLoadingData: false,
      }),
    );

    assert.ok(html.includes('role="progressbar"'));
    assert.ok(html.includes('aria-label="PM2.5 relative to WHO guideline"'));
    assert.ok(html.includes('aria-label="UV index exposure scale from 0 to 11 plus"'));
    assert.ok(html.includes('Source: Live Google Weather API'));
    assert.ok(html.includes('Sample Baseline'));
  });

  it('ForecastPanel renders semantic h1, SVG title/desc, aria-valuetext scrubber, and safe empty state', () => {
    const html = renderToStaticMarkup(
      React.createElement(ForecastPanel, {
        forecast: SAMPLE_FORECAST,
        history: null,
        aqiStandard: 'uaqi',
        loading: false,
        locationLabel: 'San Francisco, CA',
      }),
    );

    assert.ok(html.includes('<h1 id="forecast-chart-heading"'));
    assert.ok(html.includes('<title id="svg-aqi-title">'));
    assert.ok(html.includes('<desc id="svg-aqi-desc">'));
    assert.ok(html.includes('id="hourly-scrubber"'));
    assert.ok(html.includes('aria-valuetext='));

    const emptyHtml = renderToStaticMarkup(
      React.createElement(ForecastPanel, {
        forecast: null,
        history: null,
        aqiStandard: 'uaqi',
        loading: false,
        locationLabel: 'San Francisco, CA',
      }),
    );
    assert.ok(emptyHtml.includes('<h1'));
    assert.ok(emptyHtml.includes('No hourly trend data available'));

    const emptyChart = renderToStaticMarkup(
      React.createElement(ForecastTrendChart, {
        points: [],
        geometry: buildChartGeometry([]),
        seriesMode: 'forecast',
        locationLabel: 'San Francisco, CA',
        windowSummary: findBestOutdoorWindows([], 'uaqi'),
        safeFocusIdx: 0,
        onFocusIndexChange: () => undefined,
      }),
    );
    assert.equal(emptyChart, '');
  });

  it('AirQualityMap fallback displays accurate N/S and E/W hemisphere labels', () => {
    const sfHtml = renderToStaticMarkup(
      React.createElement(AirQualityMap, {
        latitude: 37.7749,
        longitude: -122.4194,
        locationLabel: 'San Francisco, CA',
        aqiScore: 82,
        aqiLabel: 'Excellent',
        savedLocations: [],
        onSelectCoordinates: () => undefined,
      }),
    );
    assert.ok(sfHtml.includes('37.7749° N, 122.4194° W'));
    assert.ok(sfHtml.includes('role="region"'));

    const sydneyHtml = renderToStaticMarkup(
      React.createElement(AirQualityMap, {
        latitude: -33.8688,
        longitude: 151.2093,
        locationLabel: 'Sydney, AU',
        aqiScore: 88,
        aqiLabel: 'Excellent',
        savedLocations: [],
        onSelectCoordinates: () => undefined,
      }),
    );
    assert.ok(sydneyHtml.includes('33.8688° S, 151.2093° E'));
  });

  it('WorkspaceToolbar transparently surfaces sample baseline notice and accessible labels', () => {
    const html = renderToStaticMarkup(
      React.createElement(WorkspaceToolbar, {
        quickCities: [{ label: 'San Francisco, CA', latitude: 37.7749, longitude: -122.4194 }],
        activeLatitude: 37.7749,
        activeLongitude: -122.4194,
        searchInput: '',
        isSearching: false,
        searchError: null,
        geoMessage: null,
        sensitivityProfile: 'general',
        aqiStandard: 'uaqi',
        snapshot: SAMPLE_SNAPSHOT,
        onSearchInputChange: () => undefined,
        onSearchSubmit: () => undefined,
        onUseMyLocation: () => undefined,
        onSensitivityChange: () => undefined,
        onStandardChange: () => undefined,
        onSelectPresetCity: () => undefined,
      }),
    );

    assert.ok(html.includes('role="search"'));
    assert.ok(html.includes('Sample Baseline'));
    assert.ok(html.includes('for="sensitivity-select"'));
    assert.ok(html.includes('aria-label="Air Quality Index standard"'));
    assert.ok(html.includes('aria-pressed="true"'));
  });

  it('ErrorBoundary renders children cleanly when no runtime error occurs', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        ErrorBoundary,
        null,
        React.createElement('div', null, 'Telemetry Ready'),
      ),
    );
    assert.ok(html.includes('Telemetry Ready'));
  });
});
