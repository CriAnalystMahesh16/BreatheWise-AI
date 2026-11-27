import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  MinusCircle,
  ShieldAlert,
} from 'lucide-react';
import type { AqiClassification } from '../shared/airQualityUtils.ts';

interface AqiStatusBadgeProps {
  classification: AqiClassification;
  compact?: boolean;
}

function renderAccessibleStatusIcon(symbol: string): React.ReactNode {
  switch (symbol) {
    case 'Check':
    case 'Circle':
      return <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'Minus':
      return <MinusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'AlertTriangle':
      return <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'AlertOctagon':
      return <AlertOctagon className="w-4 h-4 shrink-0" aria-hidden="true" />;
    default:
      return <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

export const AqiStatusBadge: React.FC<AqiStatusBadgeProps> = ({
  classification,
  compact = false,
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 border font-medium rounded-md whitespace-nowrap shrink-0 ${
        compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
      } ${classification.badgeClasses}`}
    >
      {renderAccessibleStatusIcon(classification.accessibleSymbol)}
      <span>{compact ? classification.shortTag : classification.label}</span>
    </span>
  );
};
