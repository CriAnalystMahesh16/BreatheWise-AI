import { describe, it, expect } from 'vitest';
import { enforceHealthGuardrails, MANDATORY_MEDICAL_DISCLAIMER } from '../src/utils/healthFilter.js';

describe('Health Guardrails and Medical Safety Filter', () => {
  it('detects acute emergency respiratory symptoms', () => {
    const input = 'I have severe chest pain and lips turning blue, what should I do?';
    const result = enforceHealthGuardrails(input);

    expect(result.hasEmergencyWarning).toBe(true);
    expect(result.warningsDetected.length).toBeGreaterThan(0);
    expect(result.warningsDetected[0]).toContain('Emergency respiratory distress signals');
  });

  it('neutralizes hazardous unauthorized medication alterations', () => {
    const unsafeRecommendation = 'You should increase your inhaler dose immediately to 4 puffs.';
    const result = enforceHealthGuardrails(unsafeRecommendation);

    expect(result.filteredContent).not.toContain('increase your inhaler dose');
    expect(result.filteredContent).toContain('Consult your prescribing physician');
    expect(result.warningsDetected).toContain('Unsafe medication modification detected.');
  });

  it('passes standard safe environmental guidance intact', () => {
    const safeContent = 'Air quality is moderate today. Keep windows closed during rush hour.';
    const result = enforceHealthGuardrails(safeContent);

    expect(result.hasEmergencyWarning).toBe(false);
    expect(result.warningsDetected).toHaveLength(0);
    expect(result.filteredContent).toBe(safeContent);
  });

  it('contains comprehensive medical disclaimer constant', () => {
    expect(MANDATORY_MEDICAL_DISCLAIMER).toContain('decision-support tool');
    expect(MANDATORY_MEDICAL_DISCLAIMER).toContain('emergency medical services');
  });
});
