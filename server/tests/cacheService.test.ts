import { describe, it, expect, beforeEach } from 'vitest';
import { CacheService } from '../src/services/cacheService.js';

describe('CacheService (Efficiency & Quota Optimization)', () => {
  let cache: CacheService;

  beforeEach(() => {
    cache = new CacheService(1000); // 1 sec TTL for testing
  });

  it('stores and retrieves cached items before expiration', () => {
    cache.set('key1', { aqi: 45 });
    const result = cache.get<{ aqi: number }>('key1');
    expect(result).not.toBeNull();
    expect(result?.aqi).toBe(45);
  });

  it('returns null for missing or expired items', async () => {
    cache.set('short_lived', 'value', 50); // 50ms TTL
    await new Promise(resolve => setTimeout(resolve, 80));
    const result = cache.get('short_lived');
    expect(result).toBeNull();
  });

  it('formats coordinate keys with precision rounding to maximize hit rates', () => {
    const key1 = CacheService.formatCoordKey(37.77492, -122.41941, 'aqi');
    const key2 = CacheService.formatCoordKey(37.77123, -122.41876, 'aqi');
    expect(key1).toBe('aqi:37.77,-122.42');
    expect(key2).toBe('aqi:37.77,-122.42');
    expect(key1).toBe(key2); // Nearby coordinates resolve to identical cache entry
  });

  it('tracks cache hit and miss statistics accurately', () => {
    cache.set('hitKey', 123);
    cache.get('hitKey'); // hit
    cache.get('hitKey'); // hit
    cache.get('missKey'); // miss

    const stats = cache.getStats();
    expect(stats.hits).toBe(2);
    expect(stats.misses).toBe(1);
    expect(stats.hitRatio).toBe('0.67');
  });
});
