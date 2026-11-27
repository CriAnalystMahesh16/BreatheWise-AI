import React, { useState } from 'react';
import { Loader2, Send, ShieldAlert } from 'lucide-react';
import { useAbortableRequest } from '../hooks/useAbortableRequest.ts';
import { sendAssistantMessage } from '../lib/apiClient.ts';
import {
  formatFullTimestamp,
  selectPrimaryIndex,
} from '../shared/airQualityUtils.ts';
import { getErrorMessage } from '../shared/errorUtils.ts';
import type {
  AirQualitySnapshot,
  AqiStandard,
  AssistantTurn,
  SensitivityProfile,
} from '../shared/types.ts';

interface AssistantPanelProps {
  snapshot: AirQualitySnapshot | null;
  uvIndex?: number;
  sensitivityProfile: SensitivityProfile;
  aqiStandard: AqiStandard;
  bestWindow: string;
}

const SUGGESTED_QUESTIONS = [
  'Is it safe for a 45-minute outdoor run right now?',
  'Which pollutant is driving today’s AQI and where does it come from?',
  'When should I open windows for indoor ventilation today?',
  'Should I wear an N95 mask during my commute?',
];

export const AssistantPanel: React.FC<AssistantPanelProps> = ({
  snapshot,
  uvIndex,
  sensitivityProfile,
  aqiStandard,
  bestWindow,
}) => {
  const [turns, setTurns] = useState<AssistantTurn[]>([]);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [safetyNotice, setSafetyNotice] = useState(
    'Answers are grounded strictly in active air quality telemetry and are not medical advice.',
  );
  const { start: startRequest, finish: finishRequest } = useAbortableRequest();

  const submitQuestion = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean || !snapshot || isSending) return;

    const controller = startRequest();

    const { index, matchedStandard } = selectPrimaryIndex(
      snapshot.indexes,
      aqiStandard,
    );

    const pollutantsSummary = snapshot.pollutants
      .slice(0, 6)
      .map(
        (p) =>
          `${p.displayName}: ${p.concentration?.value ?? 'n/a'} ${
            p.concentration?.units === 'MICROGRAMS_PER_CUBIC_METER' ? 'ug/m3' : 'ppb'
          }`,
      )
      .join(', ');

    const userTurn: AssistantTurn = {
      role: 'user',
      content: clean,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...turns, userTurn];
    setTurns(nextHistory);
    setDraft('');
    setIsSending(true);
    setError(null);

    try {
      const reply = await sendAssistantMessage(
        {
          message: clean,
          history: turns.slice(-6).map((t) => ({ role: t.role, content: t.content })),
          context: {
            locationLabel: snapshot.location.label,
            dateTime: snapshot.dateTime,
            sensitivityProfile,
            aqiStandard: matchedStandard,
            aqiValue: index.aqi,
            aqiCategory: index.category,
            dominantPollutant: index.dominantPollutant || 'pm25',
            pollutantsSummary: pollutantsSummary || 'Pollutant breakdown unavailable',
            uvIndex,
            bestWindow,
            dataSource: snapshot.dataSource,
          },
        },
        controller.signal,
      );

      if (controller.signal.aborted) return;
      setSafetyNotice(reply.safetyNotice);
      setTurns((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: reply.reply,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(
        getErrorMessage(err, 'Unable to reach BreatheWise AI Advisor right now.'),
      );
    } finally {
      if (finishRequest(controller)) {
        setIsSending(false);
      }
    }
  };

  return (
    <section
      aria-labelledby="assistant-heading"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="mb-4">
        <h1 id="assistant-heading" className="text-lg font-semibold text-slate-900">
          Air Quality Advisor
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Ask questions grounded in {snapshot?.location.label ?? 'current'} readings (
          {snapshot?.isDemoFallback ? 'Sample Baseline' : 'Live Google Air Quality API'}
          {snapshot ? ` · ${formatFullTimestamp(snapshot.dateTime)}` : ''}).
        </p>
      </div>

      <div className="flex flex-wrap gap-2 mb-5">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={isSending || !snapshot}
            onClick={() => void submitQuestion(q)}
            className="text-left px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      <div
        role="log"
        aria-live="polite"
        aria-label="Conversation with BreatheWise AI Advisor"
        className="border border-slate-200 rounded-lg bg-slate-50 p-4 min-h-[260px] max-h-[420px] overflow-y-auto space-y-4 mb-4"
      >
        {turns.length === 0 ? (
          <div className="h-48 flex items-center justify-center text-center px-4">
            <p className="text-sm text-slate-600 max-w-md">
              Select a prompt above or ask about workout timing, mask filtration,
              indoor ventilation, or pollutant sources for this location.
            </p>
          </div>
        ) : (
          turns.map((turn, idx) => (
            <div
              key={`${turn.timestamp}-${idx}`}
              className={`flex flex-col ${
                turn.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <span className="text-[11px] text-slate-600 mb-1">
                {turn.role === 'user' ? 'You' : 'BreatheWise Advisor'}
              </span>
              <div
                className={`max-w-2xl rounded-lg px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                  turn.role === 'user'
                    ? 'bg-teal-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-800'
                }`}
              >
                {turn.content}
              </div>
            </div>
          ))
        )}

        {isSending && (
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
            <span>Analyzing grounded pollutant telemetry...</span>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(draft);
        }}
        className="flex gap-3"
      >
        <label htmlFor="assistant-message-input" className="sr-only">
          Ask the Air Quality Advisor
        </label>
        <input
          id="assistant-message-input"
          type="text"
          maxLength={800}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask about outdoor timing, pollutants, or indoor air steps..."
          className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400"
        />
        <button
          type="submit"
          disabled={isSending || !draft.trim() || !snapshot}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          Ask
        </button>
      </form>

      <p className="text-xs text-slate-600 mt-3">{safetyNotice}</p>
    </section>
  );
};
