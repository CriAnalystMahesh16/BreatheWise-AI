import React, { useState, useEffect } from 'react';
import { X, User, Check, Shield } from 'lucide-react';
import { HealthProfile } from '../../types';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentProfile: HealthProfile;
  onSave: (profile: HealthProfile) => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  onClose,
  currentProfile,
  onSave,
}) => {
  const [conditions, setConditions] = useState(currentProfile.conditions);
  const [lifestyle, setLifestyle] = useState(currentProfile.lifestyle);
  const [sensitivity, setSensitivity] = useState(currentProfile.sensitivityLevel);

  useEffect(() => {
    setConditions(currentProfile.conditions);
    setLifestyle(currentProfile.lifestyle);
    setSensitivity(currentProfile.sensitivityLevel);
  }, [currentProfile, isOpen]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleCondition = (val: HealthProfile['conditions'][number]) => {
    if (val === 'none') {
      setConditions(['none']);
      return;
    }

    setConditions(prev => {
      const filtered = prev.filter(c => c !== 'none');
      if (filtered.includes(val)) {
        const next = filtered.filter(c => c !== val);
        return next.length === 0 ? ['none'] : next;
      } else {
        return [...filtered, val];
      }
    });
  };

  const toggleLifestyle = (val: HealthProfile['lifestyle'][number]) => {
    setLifestyle(prev => {
      if (prev.includes(val)) {
        return prev.filter(l => l !== val);
      } else {
        return [...prev, val];
      }
    });
  };

  const handleSave = () => {
    onSave({
      conditions,
      lifestyle,
      sensitivityLevel: sensitivity,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="bg-white dark:bg-slate-800 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-700 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 id="profile-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
                Personal Respiratory Health Profile
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tailors Gemini AI action plans & safety triggers
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Security / Privacy notice */}
        <div className="my-4 p-3 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-xs text-teal-900 dark:text-teal-200 flex items-start gap-2">
          <Shield className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
          <p>
            <strong>Privacy Guarantee: </strong>
            Health profile data remains stored solely in your local browser cache. We never sell, track, or share individual medical identifiers.
          </p>
        </div>

        <div className="space-y-5 text-xs sm:text-sm">
          {/* Medical Conditions */}
          <div>
            <span className="font-bold text-slate-800 dark:text-slate-200 block mb-2">
              Respiratory & Cardiovascular Conditions
            </span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Respiratory and cardiovascular conditions">
              {[
                { id: 'none', label: 'No Known Conditions' },
                { id: 'asthma', label: 'Asthma (Bronchial)' },
                { id: 'copd', label: 'COPD / Emphysema' },
                { id: 'allergies', label: 'Seasonal Allergies' },
                { id: 'heart_disease', label: 'Heart / Coronary Disease' },
              ].map(item => {
                const selected = conditions.includes(item.id as HealthProfile['conditions'][number]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="checkbox"
                    aria-checked={selected}
                    aria-pressed={selected}
                    onClick={() => toggleCondition(item.id as HealthProfile['conditions'][number])}
                    className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition ${
                      selected
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-100 font-semibold ring-1 ring-teal-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750'
                    }`}
                  >
                    <span>{item.label}</span>
                    {selected && <Check className="w-4 h-4 text-teal-600" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lifestyle Vulnerabilities */}
          <div>
            <span className="font-bold text-slate-800 dark:text-slate-200 block mb-2">
              Lifestyle & Vulnerability Factors
            </span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Lifestyle vulnerability factors">
              {[
                { id: 'athlete_outdoor', label: 'Outdoor Athlete / Runner' },
                { id: 'parent_child', label: 'Parent / Caring for Child' },
                { id: 'commuter', label: 'Daily Urban Commuter' },
                { id: 'elderly', label: 'Senior (65+ Years)' },
                { id: 'pregnancy', label: 'Pregnancy' },
              ].map(item => {
                const selected = lifestyle.includes(item.id as HealthProfile['lifestyle'][number]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="checkbox"
                    aria-checked={selected}
                    aria-pressed={selected}
                    onClick={() => toggleLifestyle(item.id as HealthProfile['lifestyle'][number])}
                    className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition ${
                      selected
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-100 font-semibold ring-1 ring-teal-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750'
                    }`}
                  >
                    <span>{item.label}</span>
                    {selected && <Check className="w-4 h-4 text-teal-600" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sensitivity Rating */}
          <div>
            <span className="font-bold text-slate-800 dark:text-slate-200 block mb-2">
              Subjective Sensitivity to Air Pollution
            </span>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Subjective sensitivity level">
              {(['low', 'moderate', 'high'] as const).map(lvl => (
                <button
                  key={lvl}
                  type="button"
                  role="radio"
                  aria-checked={sensitivity === lvl}
                  onClick={() => setSensitivity(lvl)}
                  className={`p-2.5 rounded-xl border text-center capitalize transition ${
                    sensitivity === lvl
                      ? 'border-teal-600 bg-teal-600 text-white font-bold'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750'
                  }`}
                >
                  {lvl} Sensitivity
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 text-xs font-bold rounded-xl bg-teal-600 hover:bg-teal-700 text-white shadow-md transition"
          >
            Save Health Profile
          </button>
        </div>
      </div>
    </div>
  );
};
