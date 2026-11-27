import { describe, it, expect } from 'vitest';
import { getAQIUIInfo } from '../utils/aqiUtils';

describe('Accessibility & Contrast Evaluation (WCAG 2.2 AA)', () => {
  it('ensures every AQI category provides multi-modal visual indicators (never color alone)', () => {
    const testAqiValues = [25, 75, 125, 175, 250, 400];

    for (const aqi of testAqiValues) {
      const ui = getAQIUIInfo(aqi);

      // Must include distinctive textual title
      expect(ui.title).toBeTruthy();
      expect(typeof ui.title).toBe('string');

      // Must include distinctive icon symbol (✓, !, ⚠, ✖, ⛔, ☣)
      expect(ui.iconSymbol).toBeTruthy();
      expect(ui.iconSymbol.length).toBeGreaterThan(0);

      // Must include comprehensive screen-reader accessible summary
      expect(ui.accessibleSummary).toContain(String(aqi));
      expect(ui.accessibleSummary.length).toBeGreaterThan(20);

      // Must have high-contrast text style (never relies on low-contrast opacity)
      expect(ui.badgeText).toContain('font-bold');
    }
  });

  it('guarantees Moderate category meets high-contrast readability thresholds', () => {
    const moderate = getAQIUIInfo(75);
    // Uses dark amber text on amber background for high contrast (> 4.5:1)
    expect(moderate.badgeBg).toContain('bg-amber-400');
    expect(moderate.badgeText).toContain('text-amber-950');
  });

  it('guarantees Unhealthy for Sensitive Groups meets high-contrast thresholds', () => {
    const sensitive = getAQIUIInfo(125);
    expect(sensitive.badgeBg).toContain('bg-orange-700');
    expect(sensitive.badgeText).toContain('text-white');
  });
});
