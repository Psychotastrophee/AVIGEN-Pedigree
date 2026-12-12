import { Bird as BirdIcon, ChevronRight, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { BirdSummary } from '../lib/api';
import { sexPillClass, sexText } from '../lib/format';
import { BirdArtwork } from './BirdArtwork';

export function Avatar({
  bird,
  large = false,
}: {
  bird?: Partial<BirdSummary> | null;
  large?: boolean;
}) {
  return (
    <div className={`bird-avatar ${large ? 'bird-avatar-lg' : ''}`}>
      {bird ? <BirdArtwork bird={bird} /> : <BirdIcon strokeWidth={1.35} size={large ? 48 : 29} />}
    </div>
  );
}

export function BirdCard({ bird }: { bird: BirdSummary }) {
  return (
    <Link to={`/birds/${bird.id}`} className="bird-card">
      <Avatar bird={bird} />
      <div className="bird-card-info">
        <div className="bird-title">{bird.name}</div>
        <div className="bird-ring">{bird.ringNumber}</div>
        <div className="bird-pills">
          <span className={sexPillClass(bird.sex)}>{sexText(bird.sex)}</span>
          {bird.color && <span>{bird.color}</span>}
          {(bird.fatherId || bird.motherId) && <span>Pedigree on file</span>}
        </div>
      </div>
      <ChevronRight size={18} className="bird-more" aria-hidden="true" />
    </Link>
  );
}

export function Status({ status }: { status: string }) {
  return (
    <span className={`status status-${status.toLowerCase()}`}>
      {status === 'VERIFIED' && <ShieldCheck size={13} />}
      {status.toLowerCase()}
    </span>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="empty-state" role="status">
      <div className="loader" />
      {label}
    </div>
  );
}

export function ErrorBlock({ error }: { error: unknown }) {
  return (
    <div role="alert" className="alert alert-error">
      {error instanceof Error ? error.message : 'Something went wrong.'}
    </div>
  );
}

export function Empty({
  title = 'Nothing here yet',
  description,
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="empty-state">
      <BirdIcon size={30} strokeWidth={1.2} aria-hidden="true" />
      <strong>{title}</strong>
      {description && <span>{description}</span>}
    </div>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="section-header">
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
  );
}
