import React from 'react';
import { HealthRecommendations, HealthProfile } from '../../types';
import { Shield, Heart, Activity, Baby, Users } from 'lucide-react';

interface HealthRecommendationsListProps {
  recommendations: HealthRecommendations;
  profile: HealthProfile;
}

export const HealthRecommendationsList: React.FC<HealthRecommendationsListProps> = ({
  recommendations,
  profile,
}) => {
  const isAsthmaUser = profile.conditions.includes('asthma') || profile.conditions.includes('copd');
  const isHeartUser = profile.conditions.includes('heart_disease');
  const isAthleteUser = profile.lifestyle.includes('athlete_outdoor');
  const isParentOrChild = profile.lifestyle.includes('parent_child');
  const isElderly = profile.lifestyle.includes('elderly');

  const groups = [
    {
      title: 'General Population',
      text: recommendations.generalPopulation,
      icon: Users,
      isRelevant: true,
      color: 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
    },
    {
      title: 'Respiratory & Lung Sensitivity (Asthma / COPD)',
      text: recommendations.lungDiseasePopulation,
      icon: Shield,
      isRelevant: isAsthmaUser,
      color: isAsthmaUser
        ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/40 ring-1 ring-teal-500'
        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
    },
    {
      title: 'Cardiovascular / Heart Disease',
      text: recommendations.heartDiseasePopulation,
      icon: Heart,
      isRelevant: isHeartUser,
      color: isHeartUser
        ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/40 ring-1 ring-rose-500'
        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
    },
    {
      title: 'Athletes & Outdoor Runners',
      text: recommendations.athletes,
      icon: Activity,
      isRelevant: isAthleteUser,
      color: isAthleteUser
        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-500'
        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
    },
    {
      title: 'Children & Schools',
      text: recommendations.children,
      icon: Baby,
      isRelevant: isParentOrChild,
      color: isParentOrChild
        ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/40 ring-1 ring-amber-500'
        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
    },
    {
      title: 'Older Adults & Elderly',
      text: recommendations.elderly,
      icon: Users,
      isRelevant: isElderly,
      color: isElderly
        ? 'border-purple-500 bg-purple-50/70 dark:bg-purple-950/40 ring-1 ring-purple-500'
        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
    }
  ];

  return (
    <section className="mt-6" aria-labelledby="health-advisories-heading">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 id="health-advisories-heading" className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="w-5 h-5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            Official Health Guidance by Population Segment
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Google Maps Platform health recommendations tailored to sensitive medical conditions
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {groups.map((g) => {
          const Icon = g.icon;
          return (
            <div
              key={g.title}
              className={`p-4 rounded-2xl border transition-all ${g.color}`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-xs text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Icon className="w-4 h-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  {g.title}
                </span>
                {g.isRelevant && g.title !== 'General Population' && (
                  <span className="text-[10px] uppercase tracking-wider font-bold px-1.5 py-0.5 rounded bg-teal-600 text-white">
                    Matched Profile
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {g.text}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
};
