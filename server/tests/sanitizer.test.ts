import { describe, it, expect } from 'vitest';
import {
  sanitizeText,
  locationQuerySchema,
  geocodeSearchSchema,
  dailyPlanRequestSchema,
  chatRequestSchema
} from '../src/utils/sanitizer.js';

describe('Sanitizer and Input Validation Schemas', () => {
  it('strips HTML and script tags from text inputs', () => {
    const malicious = '<script>alert("xss")</script>Hello <b>World</b>';
    const clean = sanitizeText(malicious);
    expect(clean).toBe('Hello World');
    expect(clean).not.toContain('<script>');
    expect(clean).not.toContain('alert');
  });

  it('clamps excessive input lengths', () => {
    const long = 'A'.repeat(600);
    const clamped = sanitizeText(long, 50);
    expect(clamped.length).toBe(50);
  });

  describe('Location Query Schema', () => {
    it('accepts valid geographic coordinates', () => {
      const valid = { latitude: '37.7749', longitude: '-122.4194' };
      const parsed = locationQuerySchema.safeParse(valid);
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.latitude).toBe(37.7749);
        expect(parsed.data.longitude).toBe(-122.4194);
      }
    });

    it('rejects coordinates out of bounds', () => {
      expect(locationQuerySchema.safeParse({ latitude: 95, longitude: 0 }).success).toBe(false);
      expect(locationQuerySchema.safeParse({ latitude: 0, longitude: -200 }).success).toBe(false);
      expect(locationQuerySchema.safeParse({ latitude: 'invalid', longitude: 10 }).success).toBe(false);
    });
  });

  describe('Geocode Search Schema', () => {
    it('validates non-empty search query', () => {
      expect(geocodeSearchSchema.safeParse({ query: 'San Francisco' }).success).toBe(true);
      expect(geocodeSearchSchema.safeParse({ query: '' }).success).toBe(false);
    });
  });

  describe('Daily Plan Schema', () => {
    it('validates complete health profile payload', () => {
      const payload = {
        latitude: 37.77,
        longitude: -122.41,
        profile: {
          conditions: ['asthma'],
          lifestyle: ['athlete_outdoor'],
          sensitivityLevel: 'high'
        }
      };
      expect(dailyPlanRequestSchema.safeParse(payload).success).toBe(true);
    });

    it('rejects unrecognized health conditions or lifestyle items', () => {
      const invalid = {
        latitude: 37.77,
        longitude: -122.41,
        profile: {
          conditions: ['unrecognized_illness'],
          lifestyle: ['athlete_outdoor'],
          sensitivityLevel: 'high'
        }
      };
      expect(dailyPlanRequestSchema.safeParse(invalid).success).toBe(false);
    });
  });

  describe('Chat Request Schema', () => {
    it('accepts valid message with history and context', () => {
      const chat = {
        message: 'Can I exercise outside today?',
        history: [{ role: 'user', content: 'Hello' }],
        context: {
          aqi: 55,
          locationName: 'SF'
        }
      };
      expect(chatRequestSchema.safeParse(chat).success).toBe(true);
    });

    it('rejects empty message strings', () => {
      expect(chatRequestSchema.safeParse({ message: '' }).success).toBe(false);
    });
  });
});
