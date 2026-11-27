import { z } from 'zod';
import type {
  AqiStandard,
  DataSourceKind,
  SavedLocationDoc,
  SavedPlanDoc,
  SensitivityProfile,
  UserProfileDoc,
} from '../shared/types.ts';
import {
  aqiStandardSchema,
  BLUEPRINT_LIMITS,
  dataSourceSchema,
  sanitizePlainText,
  sensitivityProfileSchema,
} from '../shared/validation.ts';

export interface PreferenceUpdates {
  sensitivityProfile?: SensitivityProfile;
  aqiStandard?: AqiStandard;
}

export interface SaveLocationInput {
  label: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
}

export interface SavePlanInput {
  locationLabel: string;
  aqiSnapshot: number;
  sensitivityProfile: SensitivityProfile;
  summary: string;
  bestWindow: string;
  recommendations: string[];
  dataSource: DataSourceKind;
}

const firestoreUserProfileSchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  sensitivityProfile: sensitivityProfileSchema,
  aqiStandard: aqiStandardSchema,
  createdAt: z.unknown(),
  updatedAt: z.unknown(),
});

const firestoreSavedLocationSchema = z.object({
  locationId: z.string(),
  userId: z.string(),
  label: z.string(),
  formattedAddress: z.string(),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  createdAt: z.unknown(),
  updatedAt: z.unknown(),
});

const firestoreSavedPlanSchema = z.object({
  planId: z.string(),
  userId: z.string(),
  locationLabel: z.string(),
  aqiSnapshot: z.number().finite(),
  sensitivityProfile: sensitivityProfileSchema,
  summary: z.string(),
  bestWindow: z.string(),
  recommendations: z.array(z.string()),
  dataSource: dataSourceSchema,
  createdAt: z.unknown(),
});

/**
 * Validates and normalizes a raw Firestore user profile document.
 */
export function parseUserProfileDoc(raw: unknown): UserProfileDoc | null {
  const parsed = firestoreUserProfileSchema.safeParse(raw);
  if (!parsed.success) {
    console.warn('Ignored malformed Firestore user profile document.');
    return null;
  }
  return {
    ...parsed.data,
    createdAt: parsed.data.createdAt ?? null,
    updatedAt: parsed.data.updatedAt ?? null,
  };
}

/**
 * Validates and normalizes a raw Firestore saved location document.
 */
export function parseSavedLocationDoc(raw: unknown): SavedLocationDoc | null {
  const parsed = firestoreSavedLocationSchema.safeParse(raw);
  if (!parsed.success) {
    console.warn('Ignored malformed Firestore saved location document.');
    return null;
  }
  return {
    ...parsed.data,
    createdAt: parsed.data.createdAt ?? null,
    updatedAt: parsed.data.updatedAt ?? null,
  };
}

/**
 * Validates and normalizes a raw Firestore saved daily plan document.
 */
export function parseSavedPlanDoc(raw: unknown): SavedPlanDoc | null {
  const parsed = firestoreSavedPlanSchema.safeParse(raw);
  if (!parsed.success) {
    console.warn('Ignored malformed Firestore saved plan document.');
    return null;
  }
  return {
    ...parsed.data,
    createdAt: parsed.data.createdAt ?? null,
  };
}

/**
 * Builds a minimal preference update patch containing only defined fields.
 */
export function buildPreferencePatch(prefs: PreferenceUpdates): PreferenceUpdates {
  return {
    ...(prefs.sensitivityProfile
      ? { sensitivityProfile: prefs.sensitivityProfile }
      : {}),
    ...(prefs.aqiStandard ? { aqiStandard: prefs.aqiStandard } : {}),
  };
}

/**
 * Generates a blueprint-compliant Firestore document ID (`^[a-zA-Z0-9_-]+$`).
 */
export function makeValidDocId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`.slice(0, BLUEPRINT_LIMITS.ID_MAX_LEN);
}

/**
 * Builds a sanitized, blueprint-aligned saved location write payload.
 */
export function buildSavedLocationPayload<TTimestamp>(
  userId: string,
  locationId: string,
  loc: SaveLocationInput,
  timestamp: TTimestamp,
) {
  const safeLat = Math.max(-90, Math.min(90, Number(loc.latitude)));
  const safeLng = Math.max(-180, Math.min(180, Number(loc.longitude)));

  return {
    locationId,
    userId,
    label:
      sanitizePlainText(loc.label, BLUEPRINT_LIMITS.LOCATION_LABEL_MAX_LEN) ||
      'Saved Location',
    formattedAddress:
      sanitizePlainText(
        loc.formattedAddress,
        BLUEPRINT_LIMITS.FORMATTED_ADDRESS_MAX_LEN,
      ) || `${safeLat.toFixed(3)}, ${safeLng.toFixed(3)}`,
    latitude: safeLat,
    longitude: safeLng,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

/**
 * Builds a sanitized, blueprint-aligned saved daily plan write payload.
 */
export function buildSavedPlanPayload<TTimestamp>(
  userId: string,
  planId: string,
  plan: SavePlanInput,
  timestamp: TTimestamp,
) {
  const cleanRecs = plan.recommendations
    .slice(0, BLUEPRINT_LIMITS.PLAN_RECOMMENDATIONS_MAX_ITEMS)
    .map((r) => sanitizePlainText(r, 200))
    .filter(Boolean);

  return {
    planId,
    userId,
    locationLabel:
      sanitizePlainText(
        plan.locationLabel,
        BLUEPRINT_LIMITS.PLAN_LOCATION_LABEL_MAX_LEN,
      ) || 'Selected Location',
    aqiSnapshot: Math.max(0, Math.min(500, Math.round(plan.aqiSnapshot))),
    sensitivityProfile: plan.sensitivityProfile,
    summary:
      sanitizePlainText(plan.summary, BLUEPRINT_LIMITS.PLAN_SUMMARY_MAX_LEN) ||
      'Daily exposure plan.',
    bestWindow:
      sanitizePlainText(
        plan.bestWindow,
        BLUEPRINT_LIMITS.PLAN_BEST_WINDOW_MAX_LEN,
      ) || 'Morning window',
    recommendations:
      cleanRecs.length > 0 ? cleanRecs : ['Follow local air quality guidance.'],
    dataSource: plan.dataSource,
    createdAt: timestamp,
  };
}
