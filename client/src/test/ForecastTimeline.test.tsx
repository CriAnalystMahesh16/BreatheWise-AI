import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ForecastTimeline } from '../components/Forecast/ForecastTimeline';
import { ForecastResponse } from '../types';

const mockForecast: ForecastResponse = {
  locationName: 'San Francisco, CA, USA',
  latitude: 37.77,
  longitude: -122.41,
  hourly: [
    {
      dateTime: '2026-11-18T12:00:00Z',
      hour: '12:00 PM',
      aqi: 35,
      category: 'GOOD',
      categoryDisplayName: 'Good Air Quality',
      dominantPollutant: 'pm25'
    },
    {
      dateTime: '2026-11-18T13:00:00Z',
      hour: '01:00 PM',
      aqi: 45,
      category: 'GOOD',
      categoryDisplayName: 'Good Air Quality',
      dominantPollutant: 'pm25'
    }
  ],
  source: 'GOOGLE_AIR_QUALITY_API_LIVE',
  isDemoData: false,
  generatedAt: new Date().toISOString()
};

describe('ForecastTimeline Component', () => {
  it('renders visual forecast and toggles to accessible WCAG table view', () => {
    render(<ForecastTimeline forecast={mockForecast} />);

    expect(screen.getByText('24-Hour Air Quality Forecast')).toBeInTheDocument();
    expect(screen.getByText('12:00 PM')).toBeInTheDocument();

    // Click toggle to switch to Accessible Table View
    const toggleButton = screen.getByRole('button', { name: /Accessible Table View/i });
    fireEvent.click(toggleButton);

    // Verify table appears
    expect(screen.getByRole('table', { name: /Hourly Air Quality Forecast Data/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Hour' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'AQI Score' })).toBeInTheDocument();
  });
});
