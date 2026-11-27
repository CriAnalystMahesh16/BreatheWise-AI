import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AQIGauge } from '../components/AQIDisplay/AQIGauge';
import { AirQualityData } from '../types';

const mockData: AirQualityData = {
  aqi: 42,
  category: 'GOOD',
  categoryDisplayName: 'Good Air Quality',
  dominantPollutant: 'pm25',
  pollutants: [],
  healthRecommendations: {
    generalPopulation: 'Safe',
    elderly: 'Safe',
    lungDiseasePopulation: 'Safe',
    heartDiseasePopulation: 'Safe',
    athletes: 'Safe',
    pregnantWomen: 'Safe',
    children: 'Safe'
  },
  locationName: 'San Francisco, CA, USA',
  latitude: 37.77,
  longitude: -122.41,
  dateTime: new Date().toISOString(),
  source: 'GOOGLE_AIR_QUALITY_API_LIVE',
  isDemoData: false
};

describe('AQIGauge Component', () => {
  it('renders AQI score and accessible status', () => {
    render(<AQIGauge data={mockData} />);

    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('San Francisco, CA, USA')).toBeInTheDocument();
    expect(screen.getByText('pm25')).toBeInTheDocument();
    expect(screen.getByText(/Air Quality Index is 42, rated Good/i)).toBeInTheDocument();
  });
});
