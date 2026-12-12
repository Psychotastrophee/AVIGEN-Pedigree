import { requestStatusText, type BirdRequestStatus } from '../lib/requests';

export default function RequestStatusPill({ status }: { status: BirdRequestStatus }) {
  return (
    <span className={`status request-status request-status-${status.toLowerCase()}`}>
      {requestStatusText[status]}
    </span>
  );
}
