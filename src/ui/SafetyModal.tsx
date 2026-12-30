import type { Disclaimer } from '../core/types';
import { DisclaimerModal } from './DisclaimerModal';

export function SafetyModal({
  disclaimer,
  onClose,
}: {
  disclaimer: Disclaimer;
  onClose: () => void;
}) {
  return <DisclaimerModal disclaimer={disclaimer} readOnly onAccept={onClose} onClose={onClose} />;
}
