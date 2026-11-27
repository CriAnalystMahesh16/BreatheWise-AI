import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  airQualityLookupRequestSchema,
  geocodeQuerySchema,
  sanitizePlainText,
  tileParamsSchema,
} from '../src/shared/validation.ts';
import {
  hardenAssistantReply,
  redactSecrets,
  STANDARD_CLINICAL_DISCLAIMER,
  summarizeErrorForLog,
  validateAndHardenPlanOutput,
} from '../src/server/security.ts';

describe('validation and security guardrails', () => {
  it('sanitizes angle brackets and control characters from user input', () => {
    const clean = sanitizePlainText('<script>alert(1)</script>  Seattle\n\tWA ', 80);
    assert.equal(clean, 'scriptalert(1)/script Seattle WA');
  });

  it('rejects out-of-range coordinates and non-finite inputs', () => {
    assert.equal(
      airQualityLookupRequestSchema.safeParse({ latitude: 95, longitude: 0 }).success,
      false,
    );
    assert.equal(
      airQualityLookupRequestSchema.safeParse({ latitude: 37.7, longitude: -185 }).success,
      false,
    );
    assert.equal(
      airQualityLookupRequestSchema.safeParse({ latitude: 37.77, longitude: -122.41 }).success,
      true,
    );
  });

  it('validates geocode query minimum length and tile zoom range', () => {
    assert.equal(geocodeQuerySchema.safeParse({ query: 'a' }).success, false);
    assert.equal(geocodeQuerySchema.safeParse({ query: 'San Francisco' }).success, true);
    assert.equal(
      tileParamsSchema.safeParse({ mapType: 'US_AQI', z: 17, x: 0, y: 0 }).success,
      false,
    );
    assert.equal(
      tileParamsSchema.safeParse({ mapType: 'US_AQI', z: 4, x: 3, y: 5 }).success,
      true,
    );
  });

  it('redacts Google API keys and bearer tokens from error messages', () => {
    const leaked =
      'Fetch failed at https://airquality.googleapis.com/v1?key=AIzaSyTestKey12345678901234567890 with Bearer secretTokenValue';
    const safe = redactSecrets(leaked);
    assert.equal(safe.includes('AIzaSyTestKey'), false);
    assert.equal(safe.includes('secretTokenValue'), false);
    assert.ok(safe.includes('[REDACTED]'));
  });

  it('summarizes Google RPC ErrorInfo JSON payloads into clean single-line messages', () => {
    const rpcJson = JSON.stringify(
      {
        error: {
          code: 403,
          message: 'Permission denied on the service.',
          status: 'PERMISSION_DENIED',
          details: [
            {
              '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
              reason: 'API_KEY_SERVICE_BLOCKED',
            },
          ],
        },
      },
      null,
      2,
    );
    const summarized = summarizeErrorForLog(rpcJson);
    assert.equal(summarized, 'HTTP 403 - PERMISSION_DENIED - Permission denied on the service.');
    assert.equal(summarized.includes('google.rpc.ErrorInfo'), false);
  });

  it('blocks unsafe AI-generated medical advice in daily plans and enforces disclaimer', () => {
    const unsafePlan = {
      headline: 'Daily Plan',
      summary: 'Moderate particulate conditions expected today.',
      bestWindow: '8:00 AM - 10:00 AM',
      riskLevelLabel: 'Moderate',
      timeBlocks: [
        {
          timeRange: 'Morning',
          activity: 'Walk',
          guidance: 'Stop taking your inhaler before going outdoors.',
          precaution: 'Carry water',
        },
        {
          timeRange: 'Afternoon',
          activity: 'Work indoors',
          guidance: 'Keep windows closed.',
          precaution: 'Run HEPA filter',
        },
      ],
      recommendations: ['Monitor AQI hourly.', 'Wear a mask if needed.'],
      indoorAirActions: ['Use MERV-13 or HEPA filtration indoors.'],
      safetyDisclaimer: 'Custom text',
      generatedAt: new Date().toISOString(),
      model: 'gemini-4-hydrogen',
    };

    const blocked = validateAndHardenPlanOutput(unsafePlan);
    assert.equal(blocked.ok, false);

    const safePlan = {
      ...unsafePlan,
      timeBlocks: [
        {
          timeRange: 'Morning',
          activity: 'Walk',
          guidance: 'Keep outdoor walks short and stick to lower-traffic streets.',
          precaution: 'Carry your prescribed reliever inhaler per your clinician plan.',
        },
        unsafePlan.timeBlocks[1],
      ],
    };

    const allowed = validateAndHardenPlanOutput(safePlan);
    assert.equal(allowed.ok, true);
    if (allowed.ok) {
      assert.equal(allowed.plan.safetyDisclaimer, STANDARD_CLINICAL_DISCLAIMER);
    }
  });

  it('hardens unsafe assistant responses', () => {
    const unsafe = hardenAssistantReply('You should stop taking your medication today.');
    assert.equal(unsafe.safe, false);
    assert.ok(unsafe.reply.includes('consult your clinician'));

    const safe = hardenAssistantReply('Current PM2.5 is 9.2 ug/m3, which is within WHO guidelines.');
    assert.equal(safe.safe, true);
  });
});
