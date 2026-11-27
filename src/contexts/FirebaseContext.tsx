import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase.ts';
import {
  buildPreferencePatch,
  buildSavedLocationPayload,
  buildSavedPlanPayload,
  makeValidDocId,
  parseSavedLocationDoc,
  parseSavedPlanDoc,
  parseUserProfileDoc,
  type PreferenceUpdates,
  type SaveLocationInput,
  type SavePlanInput,
} from '../lib/firestoreMappers.ts';
import { getErrorMessage } from '../shared/errorUtils.ts';
import type {
  AqiStandard,
  SavedLocationDoc,
  SavedPlanDoc,
  SensitivityProfile,
  UserProfileDoc,
} from '../shared/types.ts';
import { BLUEPRINT_LIMITS, sanitizePlainText } from '../shared/validation.ts';

export type { PreferenceUpdates, SaveLocationInput, SavePlanInput };

interface FirebaseContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfileDoc | null;
  savedLocations: SavedLocationDoc[];
  savedPlans: SavedPlanDoc[];
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  updatePreferences: (prefs: PreferenceUpdates) => Promise<void>;
  saveLocation: (loc: SaveLocationInput) => Promise<void>;
  removeLocation: (locationId: string) => Promise<void>;
  savePlan: (plan: SavePlanInput) => Promise<void>;
  removePlan: (planId: string) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [savedLocations, setSavedLocations] = useState<SavedLocationDoc[]>([]);
  const [savedPlans, setSavedPlans] = useState<SavedPlanDoc[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  const ensureUserProfile = useCallback(async (firebaseUser: User) => {
    const profilePath = `users/${firebaseUser.uid}`;
    const userRef = doc(db, 'users', firebaseUser.uid);

    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const parsedProfile = parseUserProfileDoc(snap.data());
        if (parsedProfile) {
          setProfile(parsedProfile);
        }
        return;
      }

      const displayName =
        sanitizePlainText(
          firebaseUser.displayName || 'BreatheWise Member',
          BLUEPRINT_LIMITS.DISPLAY_NAME_MAX_LEN,
        ) || 'BreatheWise Member';

      const defaultSensitivity: SensitivityProfile = 'general';
      const defaultStandard: AqiStandard = 'uaqi';

      const newProfile = {
        userId: firebaseUser.uid,
        displayName,
        sensitivityProfile: defaultSensitivity,
        aqiStandard: defaultStandard,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(userRef, newProfile);
      setProfile({
        ...newProfile,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, profilePath);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setSavedLocations([]);
        setSavedPlans([]);
      } else {
        void ensureUserProfile(nextUser).catch((err) => {
          setAuthError(getErrorMessage(err, 'Failed to load user profile.'));
        });
      }
    });
    return unsubscribe;
  }, [ensureUserProfile]);

  useEffect(() => {
    if (!authReady || !user) return;

    const locPath = `users/${user.uid}/locations`;
    const locQuery = query(
      collection(db, 'users', user.uid, 'locations'),
      orderBy('createdAt', 'desc'),
    );

    const unsubLocations = onSnapshot(
      locQuery,
      (snapshot) => {
        const items: SavedLocationDoc[] = [];
        snapshot.forEach((docSnap) => {
          const parsed = parseSavedLocationDoc(docSnap.data());
          if (parsed) {
            items.push(parsed);
          }
        });
        setSavedLocations(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, locPath);
      },
    );

    const planPath = `users/${user.uid}/plans`;
    const planQuery = query(
      collection(db, 'users', user.uid, 'plans'),
      orderBy('createdAt', 'desc'),
    );

    const unsubPlans = onSnapshot(
      planQuery,
      (snapshot) => {
        const items: SavedPlanDoc[] = [];
        snapshot.forEach((docSnap) => {
          const parsed = parseSavedPlanDoc(docSnap.data());
          if (parsed) {
            items.push(parsed);
          }
        });
        setSavedPlans(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, planPath);
      },
    );

    return () => {
      unsubLocations();
      unsubPlans();
    };
  }, [authReady, user]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(getErrorMessage(error, 'Google Sign-In failed.'));
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const updatePreferences = useCallback(
    async (prefs: PreferenceUpdates) => {
      if (!user) return;
      const path = `users/${user.uid}`;
      const patch = buildPreferencePatch(prefs);
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user],
  );

  const saveLocation = useCallback(
    async (loc: SaveLocationInput) => {
      if (!user) return;
      const locationId = makeValidDocId('loc');
      const path = `users/${user.uid}/locations/${locationId}`;
      const payload = buildSavedLocationPayload(
        user.uid,
        locationId,
        loc,
        serverTimestamp(),
      );

      try {
        await setDoc(doc(db, 'users', user.uid, 'locations', locationId), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user],
  );

  const removeLocation = useCallback(
    async (locationId: string) => {
      if (!user || !BLUEPRINT_LIMITS.ID_PATTERN.test(locationId)) return;
      const path = `users/${user.uid}/locations/${locationId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'locations', locationId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user],
  );

  const savePlan = useCallback(
    async (plan: SavePlanInput) => {
      if (!user) return;
      const planId = makeValidDocId('plan');
      const path = `users/${user.uid}/plans/${planId}`;
      const payload = buildSavedPlanPayload(
        user.uid,
        planId,
        plan,
        serverTimestamp(),
      );

      try {
        await setDoc(doc(db, 'users', user.uid, 'plans', planId), payload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [user],
  );

  const removePlan = useCallback(
    async (planId: string) => {
      if (!user || !BLUEPRINT_LIMITS.ID_PATTERN.test(planId)) return;
      const path = `users/${user.uid}/plans/${planId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'plans', planId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [user],
  );

  const contextValue = useMemo<FirebaseContextValue>(
    () => ({
      authReady,
      user,
      profile,
      savedLocations,
      savedPlans,
      authError,
      signInWithGoogle,
      signOutUser,
      updatePreferences,
      saveLocation,
      removeLocation,
      savePlan,
      removePlan,
    }),
    [
      authReady,
      user,
      profile,
      savedLocations,
      savedPlans,
      authError,
      signInWithGoogle,
      signOutUser,
      updatePreferences,
      saveLocation,
      removeLocation,
      savePlan,
      removePlan,
    ],
  );

  return (
    <FirebaseContext.Provider value={contextValue}>
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider.');
  }
  return ctx;
}
