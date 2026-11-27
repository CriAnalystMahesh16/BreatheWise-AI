import { useState, useEffect, useCallback } from 'react';
import { HealthProfile } from '../types';

const STORAGE_KEY = 'breathewise_health_profile_v1';

const DEFAULT_PROFILE: HealthProfile = {
  conditions: ['none'],
  lifestyle: ['commuter'],
  sensitivityLevel: 'low',
};

export function useHealthProfile() {
  const [profile, setProfile] = useState<HealthProfile>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored) as HealthProfile;
      }
    } catch {
      // LocalStorage access restricted or unavailable
    }
    return DEFAULT_PROFILE;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Silent error
    }
  }, [profile]);

  const updateProfile = useCallback((newProfile: Partial<HealthProfile>) => {
    setProfile(prev => ({
      ...prev,
      ...newProfile,
    }));
  }, []);

  const resetProfile = useCallback(() => {
    setProfile(DEFAULT_PROFILE);
  }, []);

  const isSensitive = profile.conditions.some(c => c !== 'none') ||
    profile.lifestyle.some(l => ['elderly', 'pregnancy', 'parent_child'].includes(l)) ||
    profile.sensitivityLevel !== 'low';

  return {
    profile,
    updateProfile,
    resetProfile,
    isSensitive,
  };
}
