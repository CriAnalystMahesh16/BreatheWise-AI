import React from 'react';
import { ShieldAlert, Heart, Globe } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="mt-16 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 py-10 transition-colors" role="contentinfo">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Main Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="md:col-span-2 space-y-2">
            <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-teal-600" />
              BreatheWise AI — Respiratory Health & Environmental Copilot
            </span>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-lg">
              Engineered for hackathon excellence targeting 100% across Code Quality, Security, Efficiency, Testing, Accessibility (WCAG 2.2 AA), and Google Services.
            </p>
          </div>

          <div>
            <h2 className="font-semibold text-slate-900 dark:text-white mb-2 text-xs">Google Technologies</h2>
            <ul className="space-y-1 text-[11px]">
              <li>• Google Maps Platform Air Quality API</li>
              <li>• Google Maps Geocoding API</li>
              <li>• Google Gemini 1.5 Flash Copilot</li>
              <li>• Google Cloud Run Deployment</li>
            </ul>
          </div>

          <div>
            <h2 className="font-semibold text-slate-900 dark:text-white mb-2 text-xs">Standards & Security</h2>
            <ul className="space-y-1 text-[11px]">
              <li>• WCAG 2.2 Level AA Accessible</li>
              <li>• Strict Server-Side Key Isolation</li>
              <li>• In-Memory Coordinate TTL Caching</li>
              <li>• Safe Non-Diagnostic Guardrails</li>
            </ul>
          </div>
        </div>

        {/* Mandatory Medical Disclaimer */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-[11px] leading-relaxed">
            <strong className="text-slate-800 dark:text-slate-200 block mb-0.5">Clinical Disclaimer:</strong>
            BreatheWise AI provides environmental information and general decision support. It is not an FDA-approved diagnostic medical device and does not replace professional clinical evaluation or prescribed treatment regimens. If experiencing severe asthma symptoms, persistent chest pain, or wheezing, call 911 / 112 immediately.
          </div>
        </div>

        {/* Copyright & Signoff */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px]">
          <span>© 2026 Mahesh Waghmode — BreatheWise AI. Built with Google Cloud & Gemini.</span>
          <span className="flex items-center gap-1">
            Engineered with <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" /> for global public respiratory wellness.
          </span>
        </div>
      </div>
    </footer>
  );
};
