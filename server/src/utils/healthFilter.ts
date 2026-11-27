export const MANDATORY_MEDICAL_DISCLAIMER = 
  "BreatheWise AI is an informational decision-support tool and does not provide clinical diagnosis or prescribe medical treatments. If you experience shortness of breath, persistent chest pain, wheezing, or severe allergic reactions, contact local emergency medical services immediately.";

export function enforceHealthGuardrails(content: string): {
  filteredContent: string;
  hasEmergencyWarning: boolean;
  warningsDetected: string[];
} {
  const warningsDetected: string[] = [];
  let filteredContent = content;

  // Emergency symptoms detection
  const emergencyKeywords = [
    /chest pain/i,
    /cannot breathe|can't breathe|unable to breathe/i,
    /severe asthma attack/i,
    /lips turning blue|cyanosis/i,
    /loss of consciousness/i,
    /anaphylaxis/i,
    /gasping for air/i
  ];

  const hasEmergency = emergencyKeywords.some(pattern => pattern.test(content));
  if (hasEmergency) {
    warningsDetected.push('Emergency respiratory distress signals detected.');
  }

  // Prevent hazardous drug dosage suggestions or medical override
  const dangerousPrescriptionPatterns = [
    /increase your (inhaler|medication|steroid|prednisone) dose/i,
    /stop taking your (prescribed|inhaler|medicine)/i,
    /ignore your doctor/i,
    /take \d+ mg of/i
  ];

  for (const pattern of dangerousPrescriptionPatterns) {
    if (pattern.test(filteredContent)) {
      warningsDetected.push('Unsafe medication modification detected.');
      filteredContent = filteredContent.replace(
        pattern,
        '[Consult your prescribing physician before modifying any medication regimen]'
      );
    }
  }

  return {
    filteredContent,
    hasEmergencyWarning: hasEmergency,
    warningsDetected
  };
}
