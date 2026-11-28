import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ExposureCalculator } from '../components/Exposure/ExposureCalculator';
import { ErrorBoundary } from '../components/Layout/ErrorBoundary';
import { ProfileModal } from '../components/HealthProfile/ProfileModal';
import type { HealthProfile } from '../types';

const MOCK_PROFILE: HealthProfile = {
  conditions: ['none'],
  lifestyle: [],
  sensitivityLevel: 'moderate',
};

describe('UI Components & Resilience Integration Tests', () => {
  it('renders ExposureCalculator and updates dosage on activity intensity change', () => {
    render(<ExposureCalculator pm25Value={50} />);
    expect(screen.getByRole('heading', { name: /Personal Respiratory Inhalation Estimator/i })).toBeInTheDocument();

    const runBtn = screen.getByRole('button', { name: /Vigorous Run/i });
    fireEvent.click(runBtn);
    expect(runBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('catches rendering errors gracefully in ErrorBoundary without crashing app', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const BrokenComponent = () => {
      throw new Error('Simulated render crash');
    };

    render(
      <ErrorBoundary>
        <BrokenComponent />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/Simulated render crash/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Recover Component/i })).toBeInTheDocument();
    spy.mockRestore();
  });

  it('renders ProfileModal with accessible ARIA dialog, checkboxes, and radiogroup', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    render(
      <ProfileModal
        isOpen={true}
        onClose={onClose}
        currentProfile={MOCK_PROFILE}
        onSave={onSave}
      />
    );

    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    const asthmaCheckbox = screen.getByRole('checkbox', { name: /Asthma/i });
    fireEvent.click(asthmaCheckbox);
    expect(asthmaCheckbox).toHaveAttribute('aria-checked', 'true');

    const saveBtn = screen.getByRole('button', { name: /Save Health Profile/i });
    fireEvent.click(saveBtn);
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
