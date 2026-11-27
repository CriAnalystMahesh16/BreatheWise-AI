import { config } from '../config/environment.js';
import { AirQualityData, DailyHealthPlan, HealthProfile, ChatMessage } from '../types/index.js';
import { enforceHealthGuardrails, MANDATORY_MEDICAL_DISCLAIMER } from '../utils/healthFilter.js';
import { sanitizeText } from '../utils/sanitizer.js';

export class GeminiService {
  private static readonly GEMINI_API_URL = 
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';

  public static async generateDailyPlan(
    aqiData: AirQualityData,
    profile: HealthProfile
  ): Promise<DailyHealthPlan> {
    if (!config.hasGeminiKey) {
      return this.generateDeterministicPlan(aqiData, profile);
    }

    try {
      const prompt = `
You are the BreatheWise AI Respiratory Health Copilot.
Create a personalized daily air quality action plan based on the following real-time environmental and personal context:

CURRENT AIR QUALITY:
- Location: ${aqiData.locationName}
- Air Quality Index (AQI): ${aqiData.aqi} (${aqiData.categoryDisplayName})
- Dominant Pollutant: ${aqiData.dominantPollutant}
- Pollutants: ${aqiData.pollutants.map(p => `${p.displayName}: ${p.concentration} ${p.units}`).join(', ')}

USER HEALTH PROFILE:
- Conditions: ${profile.conditions.join(', ')}
- Lifestyle / Vulnerabilities: ${profile.lifestyle.join(', ')}
- Sensitivity Level: ${profile.sensitivityLevel}

INSTRUCTIONS:
1. Provide a concise 2-sentence summary of today's health outlook.
2. Determine risk level: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL'.
3. 2-3 specific personalized warnings for this profile.
4. Hourly schedule across 4 time windows ("06:00 - 10:00", "10:00 - 14:00", "14:00 - 18:00", "18:00 - 22:00") with activity rating ('OPTIMAL' | 'ACCEPTABLE' | 'RESTRICTED' | 'AVOID') and clear advice.
5. Specific actionable advice for:
   - outdoorGuidance
   - indoorVentilation
   - maskAdvice (e.g. N95/KF94 when PM2.5 is high)
   - purifierGuidance

CRITICAL MEDICAL SAFETY:
- Do not prescribe medication dosages or override physician instructions.
- If conditions indicate danger, emphasize staying indoors with HEPA filtration.

Return ONLY a valid JSON object with this exact shape:
{
  "summary": "...",
  "riskLevel": "LOW" | "MODERATE" | "HIGH" | "CRITICAL",
  "personalizedWarnings": ["..."],
  "hourlySchedule": [
    { "timeWindow": "06:00 - 10:00", "activityRating": "OPTIMAL", "guidance": "..." }
  ],
  "outdoorGuidance": "...",
  "indoorVentilation": "...",
  "maskAdvice": "...",
  "purifierGuidance": "..."
}
`;

      const url = `${this.GEMINI_API_URL}?key=${encodeURIComponent(config.geminiApiKey)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
            maxOutputTokens: 1000
          }
        })
      });

      if (!response.ok) {
        console.warn(`[GeminiService] API returned ${response.status}. Using deterministic engine.`);
        return this.generateDeterministicPlan(aqiData, profile);
      }

      const resData = await response.json() as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
        }>;
      };

      const rawText = resData.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        return this.generateDeterministicPlan(aqiData, profile);
      }

      const parsed = JSON.parse(rawText) as Partial<DailyHealthPlan>;
      const { filteredContent } = enforceHealthGuardrails(parsed.summary || '');

      return {
        summary: filteredContent || 'Plan generated for current air conditions.',
        riskLevel: parsed.riskLevel || (aqiData.aqi > 150 ? 'HIGH' : aqiData.aqi > 100 ? 'MODERATE' : 'LOW'),
        personalizedWarnings: (parsed.personalizedWarnings || []).map(w => enforceHealthGuardrails(w).filteredContent),
        hourlySchedule: parsed.hourlySchedule || this.generateDeterministicPlan(aqiData, profile).hourlySchedule,
        outdoorGuidance: enforceHealthGuardrails(parsed.outdoorGuidance || '').filteredContent,
        indoorVentilation: enforceHealthGuardrails(parsed.indoorVentilation || '').filteredContent,
        maskAdvice: enforceHealthGuardrails(parsed.maskAdvice || '').filteredContent,
        purifierGuidance: enforceHealthGuardrails(parsed.purifierGuidance || '').filteredContent,
        medicalDisclaimer: MANDATORY_MEDICAL_DISCLAIMER,
        source: 'GEMINI_AI_LIVE',
        isAiGenerated: true,
        generatedAt: new Date().toISOString()
      };
    } catch (err) {
      console.error('[GeminiService] Daily plan error, fallback invoked.', err);
      return this.generateDeterministicPlan(aqiData, profile);
    }
  }

  public static async chatWithAssistant(
    userMessage: string,
    history: ChatMessage[] = [],
    context?: {
      aqi?: number;
      locationName?: string;
      dominantPollutant?: string;
      profile?: HealthProfile;
    }
  ): Promise<{ reply: string; hasEmergencyWarning: boolean; source: 'GEMINI_AI_LIVE' | 'DETERMINISTIC_SAFETY_ENGINE' }> {
    const cleanUserMessage = sanitizeText(userMessage, 1000);
    const { hasEmergencyWarning } = enforceHealthGuardrails(cleanUserMessage);

    if (hasEmergencyWarning) {
      return {
        reply: `⚠️ EMERGENCY WARNING: Your message indicates severe or acute respiratory distress symptoms. Please call local emergency services immediately (911 / 112 / 999) or proceed to the nearest emergency room. BreatheWise AI cannot provide emergency clinical interventions.`,
        hasEmergencyWarning: true,
        source: 'DETERMINISTIC_SAFETY_ENGINE'
      };
    }

    if (!config.hasGeminiKey) {
      return this.generateDeterministicChatReply(cleanUserMessage, context);
    }

    try {
      const systemInstruction = `
You are BreatheWise AI, an expert, empathetic respiratory health and air quality assistant.
Context:
- Current Location: ${context?.locationName || 'Unknown'}
- AQI: ${context?.aqi ?? 'Unknown'}
- Dominant Pollutant: ${context?.dominantPollutant || 'PM2.5'}
- User Conditions: ${context?.profile?.conditions.join(', ') || 'None specified'}
- User Lifestyle: ${context?.profile?.lifestyle.join(', ') || 'General'}

Safety Guidelines:
1. Always prioritize user respiratory safety based on current AQI.
2. If AQI > 100, advise sensitive individuals to reduce or reschedule outdoor aerobic exercise.
3. If PM2.5 or PM10 is elevated, suggest well-fitted N95/KF94 masks for prolonged outdoor exposure.
4. Never prescribe drugs or tell users to adjust prescription inhaler doses.
5. Provide actionable, concise advice (under 180 words).
6. Always maintain a professional, reassuring tone.
`;

      const contents = [
        ...history.slice(-6).map(h => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: sanitizeText(h.content, 1000) }]
        })),
        {
          role: 'user',
          parts: [{ text: `${systemInstruction}\n\nUser Question: ${cleanUserMessage}` }]
        }
      ];

      const url = `${this.GEMINI_API_URL}?key=${encodeURIComponent(config.geminiApiKey)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents,
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 350
          }
        })
      });

      if (!response.ok) {
        return this.generateDeterministicChatReply(cleanUserMessage, context);
      }

      const resData = await response.json() as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
        }>;
      };

      const replyRaw = resData.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const { filteredContent } = enforceHealthGuardrails(replyRaw);

      return {
        reply: filteredContent + `\n\n*Note: ${MANDATORY_MEDICAL_DISCLAIMER}*`,
        hasEmergencyWarning: false,
        source: 'GEMINI_AI_LIVE'
      };
    } catch (err) {
      console.error('[GeminiService] Chat error:', err);
      return this.generateDeterministicChatReply(cleanUserMessage, context);
    }
  }

  private static generateDeterministicPlan(
    aqiData: AirQualityData,
    profile: HealthProfile
  ): DailyHealthPlan {
    const isSensitive = profile.conditions.some(c => c !== 'none') || 
      profile.lifestyle.some(l => ['elderly', 'pregnancy', 'parent_child'].includes(l));

    let riskLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' = 'LOW';
    if (aqiData.aqi > 200) riskLevel = 'CRITICAL';
    else if (aqiData.aqi > 150 || (aqiData.aqi > 100 && isSensitive)) riskLevel = 'HIGH';
    else if (aqiData.aqi > 50) riskLevel = 'MODERATE';

    const warnings: string[] = [];
    if (profile.conditions.includes('asthma')) {
      warnings.push('Asthma trigger alert: Keep rapid-relief bronchodilator accessible.');
    }
    if (profile.conditions.includes('allergies')) {
      warnings.push('Particulate irritation: Rinse eyes and nasal passages after returning from outdoors.');
    }
    if (profile.lifestyle.includes('athlete_outdoor')) {
      warnings.push('Athlete advisory: Deep rapid breathing increases total particulate deposition by up to 400%.');
    }

    return {
      summary: `Air quality in ${aqiData.locationName} is ${aqiData.categoryDisplayName} (AQI ${aqiData.aqi}). ${
        riskLevel === 'HIGH' || riskLevel === 'CRITICAL' 
          ? 'Protective measures are strongly advised for sensitive respiratory profiles.' 
          : 'Conditions are generally manageable with standard awareness.'
      }`,
      riskLevel,
      personalizedWarnings: warnings.length > 0 ? warnings : ['Standard seasonal air quality precautions apply.'],
      hourlySchedule: [
        {
          timeWindow: '06:00 - 10:00',
          activityRating: aqiData.aqi > 100 ? 'RESTRICTED' : 'OPTIMAL',
          guidance: aqiData.aqi > 100 ? 'Avoid morning outdoor running during ground-level particulate accumulation.' : 'Good window for outdoor morning walk or commute.'
        },
        {
          timeWindow: '10:00 - 14:00',
          activityRating: aqiData.dominantPollutant === 'o3' && aqiData.aqi > 90 ? 'RESTRICTED' : 'ACCEPTABLE',
          guidance: 'Midday sunlight can accelerate ground ozone formation. Stay in shade or air-conditioned spaces.'
        },
        {
          timeWindow: '14:00 - 18:00',
          activityRating: aqiData.aqi > 150 ? 'AVOID' : 'ACCEPTABLE',
          guidance: 'Peak traffic hours increase particulate density near arterial roads.'
        },
        {
          timeWindow: '18:00 - 22:00',
          activityRating: aqiData.aqi > 120 ? 'RESTRICTED' : 'OPTIMAL',
          guidance: 'Evening cool-down allows gradual air settlement. Keep bedroom windows sealed if outdoor AQI is poor.'
        }
      ],
      outdoorGuidance: aqiData.aqi > 100 
        ? 'Limit prolonged or heavy exertion outdoors. Take frequent rest breaks.' 
        : 'Outdoor activities are safe. Enjoy the fresh air.',
      indoorVentilation: aqiData.aqi > 80 
        ? 'Keep windows closed and run HVAC on recirculate mode with a MERV 13 or HEPA filter.' 
        : 'Natural ventilation is safe today. Open windows for fresh air exchange.',
      maskAdvice: aqiData.aqi > 120 
        ? 'Wear a certified N95 or KN95 respirator for outdoor activities longer than 20 minutes.' 
        : 'Respirator mask not required for general population.',
      purifierGuidance: aqiData.aqi > 70 
        ? 'Operate true HEPA air purifiers in primary living and sleeping quarters.' 
        : 'Run air purifiers on eco/low mode as needed.',
      medicalDisclaimer: MANDATORY_MEDICAL_DISCLAIMER,
      source: 'DETERMINISTIC_SAFETY_ENGINE',
      isAiGenerated: false,
      generatedAt: new Date().toISOString()
    };
  }

  private static generateDeterministicChatReply(
    message: string,
    context?: { aqi?: number; locationName?: string; profile?: HealthProfile }
  ): { reply: string; hasEmergencyWarning: boolean; source: 'DETERMINISTIC_SAFETY_ENGINE' } {
    const lower = message.toLowerCase();
    const aqi = context?.aqi || 45;
    const loc = context?.locationName || 'your area';

    let advice = '';
    if (lower.includes('run') || lower.includes('exercise') || lower.includes('jog') || lower.includes('cycling')) {
      if (aqi <= 50) {
        advice = `The air quality in ${loc} is Good (AQI ${aqi}). It is a fantastic time for outdoor running and high-intensity exercise!`;
      } else if (aqi <= 100) {
        advice = `The air quality in ${loc} is Moderate (AQI ${aqi}). Safe for most workouts, but if you have asthma or allergies, listen to your body and hydrate well.`;
      } else {
        advice = `With an AQI of ${aqi} in ${loc}, strenuous outdoor exercise like running or cycling is not advised. Heavy respiration causes deep lung deposition of particulates. Consider an indoor treadmill session or gym workout today.`;
      }
    } else if (lower.includes('mask') || lower.includes('n95')) {
      if (aqi > 100) {
        advice = `Yes, with an AQI of ${aqi}, wearing a well-fitted N95 or KN95 mask is strongly recommended when spending extended time outdoors, as standard cloth or surgical masks do not filter fine PM2.5 particulates.`;
      } else {
        advice = `Current AQI (${aqi}) is within acceptable ranges; a protective respirator is generally not required today unless you are in heavy smoke or construction dust.`;
      }
    } else if (lower.includes('child') || lower.includes('kid') || lower.includes('school')) {
      if (aqi > 100) {
        advice = `Children breathe more air per pound of body weight than adults. With current AQI at ${aqi}, outdoor recess and prolonged sports should be restricted or moved indoors.`;
      } else {
        advice = `Current air quality in ${loc} (AQI ${aqi}) is safe for standard outdoor school activities and playground games.`;
      }
    } else if (lower.includes('window') || lower.includes('ventilation') || lower.includes('purifier')) {
      if (aqi > 80) {
        advice = `We recommend keeping windows closed today in ${loc} (AQI ${aqi}). Run your indoor HEPA air purifier and set your air conditioning or HVAC to recirculate mode.`;
      } else {
        advice = `Air quality in ${loc} is clean today (AQI ${aqi}). It is safe to open windows to air out your home and promote natural ventilation.`;
      }
    } else {
      advice = `Based on current conditions in ${loc} (AQI ${aqi}), remember to stay hydrated, monitor any sensitive symptoms, and check your hourly forecast before planning prolonged outdoor excursions.`;
    }

    return {
      reply: `${advice}\n\n*Note: ${MANDATORY_MEDICAL_DISCLAIMER}*`,
      hasEmergencyWarning: false,
      source: 'DETERMINISTIC_SAFETY_ENGINE'
    };
  }
}
