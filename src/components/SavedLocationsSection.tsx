import React from 'react';
import { MapPin, Trash2 } from 'lucide-react';
import type { SavedLocationDoc } from '../shared/types.ts';

interface SavedLocationsSectionProps {
  savedLocations: SavedLocationDoc[];
  onSelectLocation: (loc: SavedLocationDoc) => void;
  onRemoveLocation: (locationId: string) => void;
}

/**
 * Renders the user's Firestore-synced saved monitoring pins with quick-select and delete actions.
 */
export const SavedLocationsSection: React.FC<SavedLocationsSectionProps> = ({
  savedLocations,
  onSelectLocation,
  onRemoveLocation,
}) => {
  return (
    <section
      aria-labelledby="saved-locations-heading"
      className="bg-white border border-slate-200 rounded-xl p-5"
    >
      <div className="flex items-center justify-between gap-4 mb-3">
        <h2
          id="saved-locations-heading"
          className="text-sm font-semibold text-slate-900"
        >
          Saved Monitoring Locations ({savedLocations.length})
        </h2>
        <span className="text-xs text-slate-500">
          Synced with Firebase Firestore
        </span>
      </div>
      {savedLocations.length === 0 ? (
        <p className="text-xs text-slate-600">
          No saved pins yet. Click &ldquo;Save Pin&rdquo; on any active location
          to monitor it across sessions.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2.5">
          {savedLocations.map((loc) => (
            <div
              key={loc.locationId}
              className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => onSelectLocation(loc)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-white transition-colors cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                {loc.label}
              </button>
              <button
                type="button"
                onClick={() => onRemoveLocation(loc.locationId)}
                aria-label={`Remove ${loc.label} from saved locations`}
                className="px-2 py-1.5 text-slate-400 hover:text-rose-700 hover:bg-white border-l border-slate-200 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
