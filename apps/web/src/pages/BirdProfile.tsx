import { lazy, Suspense, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Share2,
  Check,
  GitBranch,
  BookOpen,
  MapPin,
  CalendarDays,
  ShieldCheck,
  Clock,
  Medal,
  FileText,
} from 'lucide-react';
import { get, photoUrl, type BirdDetail, type BirdSummary } from '../lib/api';
import { sexPillClass, sexText } from '../lib/format';
import { usePedigree } from '../lib/usePedigree';
import { useTabDirection } from '../lib/motion';
import { Loading, ErrorBlock, Status } from '../components/Common';
import { BirdArtwork } from '../components/BirdArtwork';
import { sampleFor } from '../lib/samplePhotos';
import PedigreeInsights from '../components/PedigreeInsights';
import TabIndicator from '../components/TabIndicator';

// React Flow is only needed on the Pedigree tab, so it loads on demand.
const PedigreeTree = lazy(() => import('../components/PedigreeTree'));

const REVIEW_NOTE: Record<string, { text: string; ok: boolean }> = {
  VERIFIED: { text: 'Reviewed and published by an administrator', ok: true },
  PENDING: { text: 'Submitted — awaiting administrator review', ok: false },
  REJECTED: { text: 'Returned by an administrator for changes', ok: false },
  DRAFT: { text: 'Private draft — not yet submitted for review', ok: false },
};

function ParentCard({ label, bird }: { label: string; bird?: BirdSummary | null }) {
  if (!bird)
    return (
      <div className="parent-card">
        <div>
          <small>{label}</small>
          <span>Not recorded</span>
        </div>
      </div>
    );
  return (
    <Link to={`/birds/${bird.id}`} className="parent-card">
      <div className="parent-card-photo">
        <BirdArtwork bird={bird} showLabel={false} />
      </div>
      <div>
        <small>{label}</small>
        <strong title={bird.name}>{bird.name}</strong>
        <span>{bird.ringNumber}</span>
      </div>
    </Link>
  );
}

function SampleCredit({ bird }: { bird: Parameters<typeof sampleFor>[0] }) {
  const sample = sampleFor(bird);
  if (!sample) return null;
  return (
    <p className="profile-photo-credit">
      Sample photo, not this bird. No photograph of {bird.name || 'this bird'} has been added yet.{' '}
      <span>
        Photo:{' '}
        <a href={sample.source} target="_blank" rel="noreferrer">
          {sample.author}
        </a>
        ,{' '}
        <a href={sample.licenseUrl} target="_blank" rel="noreferrer">
          {sample.license}
        </a>{' '}
        (cropped) · <Link to="/credits">All photo credits</Link>
      </span>
    </p>
  );
}

function PedigreeSummaryCard({ id }: { id: string }) {
  const { data } = usePedigree(id);
  return (
    <div className="sidebar-card">
      <h3>Pedigree analysis</h3>
      {data ? <PedigreeInsights data={data} compact /> : <Loading label="Analysing pedigree…" />}
      <Link
        to={`/birds/${id}/pedigree`}
        className="button button-outline button-sm full-width"
        style={{ marginTop: 16 }}
      >
        <GitBranch size={15} /> Open family tree
      </Link>
    </div>
  );
}

function ShareButton({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = window.location.href.replace(/\/pedigree$/, '');
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: `${name} · AVIGEN`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // The user dismissed the share sheet or clipboard access was denied: nothing to report.
    }
  }
  return (
    <button className="button button-outline button-sm" onClick={share} aria-live="polite">
      {copied ? <Check size={15} /> : <Share2 size={15} />}
      {copied ? 'Link copied' : 'Share'}
    </button>
  );
}

export default function BirdProfile() {
  const { id = '' } = useParams();
  const { pathname } = useLocation();
  const pedigree = pathname.endsWith('/pedigree');
  const direction = useTabDirection(pedigree ? 1 : 0);
  const {
    data: b,
    error,
    isLoading,
  } = useQuery({
    queryKey: ['bird', id],
    queryFn: () => get<BirdDetail>(`/birds/${id}`),
    enabled: !!id,
  });

  if (isLoading) return <Loading />;
  if (error)
    return (
      <div className="page">
        <Link to="/birds" className="back-link">
          <ArrowLeft size={16} /> Back to directory
        </Link>
        <ErrorBlock error={error} />
      </div>
    );
  if (!b) return null;

  const review = REVIEW_NOTE[b.verificationStatus] ?? REVIEW_NOTE.DRAFT;
  const origin = [b.region, b.country].filter(Boolean).join(', ');
  const traits: Array<[string, string | number | null | undefined]> = [
    ['Ring number', b.ringNumber],
    ['Ring authority', b.ringAuthority],
    ['Sex', b.sex === 'UNKNOWN' ? null : sexText(b.sex)],
    ['Colour', b.color],
    ['Pattern', b.pattern],
    ['Breed', b.breed],
    ['Bloodline', b.bloodline],
    ['Loft', b.loft],
    ['Hatched', b.birthYear],
    ['Country', b.country],
    ['Region', b.region],
    ['Species', b.species?.name],
  ];

  return (
    <div className="page profile-page">
      <Link to="/birds" className="back-link">
        <ArrowLeft size={16} /> Back to directory
      </Link>
      <div className="profile-header">
        <div className="profile-identity">
          <div className="av-profile-portrait">
            <BirdArtwork bird={b} />
          </div>
          <div>
            <span className="eyebrow">Pigeon record</span>
            <h1>{b.name}</h1>
            <p className="profile-ring">{b.ringNumber}</p>
            <div className="profile-badges">
              <Status status={b.verificationStatus} />
              <span className={sexPillClass(b.sex)}>{sexText(b.sex)}</span>
              {b.color && <span>{b.color}</span>}
            </div>
            <SampleCredit bird={b} />
          </div>
        </div>
        <div className="profile-actions">
          <ShareButton name={b.name} />
        </div>
      </div>

      <nav className="tabs" aria-label="Record sections">
        <Link
          to={`/birds/${id}`}
          className={!pedigree ? 'tab active' : 'tab'}
          aria-current={!pedigree ? 'page' : undefined}
        >
          <BookOpen size={17} /> Overview
        </Link>
        <Link
          to={`/birds/${id}/pedigree`}
          className={pedigree ? 'tab active' : 'tab'}
          aria-current={pedigree ? 'page' : undefined}
        >
          <GitBranch size={17} /> Pedigree
        </Link>
        <TabIndicator activeKey={pedigree ? 'pedigree' : 'overview'} />
      </nav>

      <div
        key={pedigree ? 'pedigree' : 'overview'}
        className="tab-panel"
        data-direction={direction > 0 ? 'forward' : direction < 0 ? 'back' : undefined}
      >
        {pedigree ? (
          <Suspense fallback={<Loading label="Loading family tree…" />}>
            <PedigreeTree key={id} id={id} />
          </Suspense>
        ) : (
          <div className="article-layout">
            <article className="article-card">
              <h2>About {b.name}</h2>
              <p>
                {b.notes ||
                  'No biography has been recorded for this bird yet. Details are added as verified documentation becomes available.'}
              </p>

              {!!b.images?.length && (
                <>
                  <h2>Photos</h2>
                  <div className="photo-gallery">
                    {b.images.map((i) => (
                      <a key={i.id} href={photoUrl(i.id)} target="_blank" rel="noreferrer">
                        <img
                          src={photoUrl(i.id)}
                          alt={i.alt || `Photograph of ${b.name}`}
                          loading="lazy"
                        />
                      </a>
                    ))}
                  </div>
                </>
              )}

              <h2>Characteristics</h2>
              <div className="trait-grid">
                {traits.map(([label, value]) => (
                  <div key={label}>
                    <small>{label}</small>
                    <strong className={value ? '' : 'not-recorded'}>
                      {value || 'Not recorded'}
                    </strong>
                  </div>
                ))}
              </div>

              <h2>Parents</h2>
              <div className="parent-grid">
                <ParentCard label="Sire" bird={b.father} />
                <ParentCard label="Dam" bird={b.mother} />
              </div>

              <h2>Race results</h2>
              {b.raceResults?.length ? (
                <div className="results-list">
                  {b.raceResults.map((r) => (
                    <div key={r.id}>
                      <Medal size={17} />
                      <div>
                        <strong>{r.eventName}</strong>
                        <small>
                          {r.position ? `Position ${r.position}` : 'Position not recorded'}
                          {r.totalEntrants ? ` of ${r.totalEntrants}` : ''}
                          {r.distanceKm ? ` · ${r.distanceKm} km` : ''}
                          {r.date ? ` · ${new Date(r.date).toLocaleDateString()}` : ''}
                        </small>
                        {r.notes && <p>{r.notes}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">No race results have been recorded.</p>
              )}

              <h2>Sources</h2>
              {b.sources?.length ? (
                <div className="sources-list">
                  {b.sources.map((s) => (
                    <div key={s.id}>
                      <FileText size={16} />
                      <span>
                        <strong>{s.fileName}</strong> · page {s.page}
                        {s.verified ? ' · verified' : ''}
                        {s.sourceNote && <small>{s.sourceNote}</small>}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">No source documents are attached.</p>
              )}
            </article>

            <aside className="profile-sidebar">
              <div className="sidebar-card">
                <h3>Record</h3>
                <ul className="fact-list">
                  <li className={review.ok ? 'fact-ok' : 'fact-warn'}>
                    {review.ok ? <ShieldCheck size={16} /> : <Clock size={16} />} {review.text}
                  </li>
                  <li>
                    <MapPin size={16} /> {origin || 'Origin not recorded'}
                  </li>
                  <li>
                    <CalendarDays size={16} />{' '}
                    {b.birthYear ? `Hatched ${b.birthYear}` : 'Hatch year not recorded'}
                  </li>
                </ul>
              </div>
              <PedigreeSummaryCard id={id} />
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
