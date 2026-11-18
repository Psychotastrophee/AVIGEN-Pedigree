import { useQuery } from '@tanstack/react-query';
import { useParams, Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Share2,
  GitBranch,
  BookOpen,
  MapPin,
  CalendarDays,
  ShieldCheck,
  Medal,
} from 'lucide-react';
import { get, photoUrl, type BirdDetail } from '../lib/api';
import { Loading, ErrorBlock, Status } from '../components/Common';
import '../components/ProfilePortrait.css';
import PedigreeGraph from '../components/PedigreeGraph';
import { BirdArtwork } from '../components/BirdArtwork';
export default function BirdProfile() {
  const { id = '' } = useParams();
  const location = useLocation();
  const pedigree = location.pathname.endsWith('/pedigree');
  const { data, error, isLoading } = useQuery({
    queryKey: ['bird', id],
    queryFn: () => get<BirdDetail>(`/birds/${id}`),
    enabled: !!id,
  });
  if (isLoading) return <Loading />;
  if (error)
    return (
      <div className="page">
        <ErrorBlock error={error} />
      </div>
    );
  if (!data) return null;
  const b = data;
  return (
    <div className="page profile-page">
      <Link to="/birds" className="back-link">
        <ArrowLeft size={16} /> Back to directory
      </Link>
      <div className="profile-header">
        <div className="profile-identity">
          <div className="av-profile-portrait">
            <BirdArtwork bird={b} showLabel />
          </div>
          <div>
            <div className="eyebrow">REGISTERED PIGEON RECORD</div>
            <h1>{b.name}</h1>
            <p className="profile-ring">{b.ringNumber}</p>
            <div className="profile-badges">
              <Status status={b.verificationStatus} />
              <span>
                {b.sex === 'MALE' ? '♂ Male' : b.sex === 'FEMALE' ? '♀ Female' : 'Sex unknown'}
              </span>
              {b.color && <span>{b.color}</span>}
            </div>
          </div>
        </div>
        <button
          className="button button-outline button-sm"
          onClick={async () => {
            await navigator.clipboard.writeText(window.location.href);
            alert('Profile URL copied to clipboard.');
          }}
        >
          <Share2 size={16} /> Share
        </button>
      </div>
      <div className="tabs">
        <Link to={`/birds/${id}`} className={!pedigree ? 'tab active' : 'tab'}>
          <BookOpen size={17} /> Full article
        </Link>
        <Link to={`/birds/${id}/pedigree`} className={pedigree ? 'tab active' : 'tab'}>
          <GitBranch size={17} /> Pedigree tree
        </Link>
      </div>
      {pedigree ? (
        <PedigreeGraph id={id} />
      ) : (
        <div className="article-layout">
          <article className="article-card">
            <div className="eyebrow">BIRD ENCYCLOPEDIA</div>
            <div className="article-bird-hero">
              <BirdArtwork bird={b} showLabel />
            </div>
            <h2>Overview</h2>
            <p>
              {b.notes ||
                'This bird is part of the AVIGEN pedigree archive. Further biographical and breeding details will be added as verified documentation becomes available.'}
            </p>
            {b.images && b.images.length > 0 && (
              <>
                <h2>Photo gallery</h2>
                <div className="photo-gallery">
                  {b.images.map((i) => (
                    <a key={i.id} href={photoUrl(i.id)} target="_blank" rel="noreferrer">
                      <img src={photoUrl(i.id)} alt={i.alt || b.name} />
                    </a>
                  ))}
                </div>
              </>
            )}
            <h2>Characteristics</h2>
            <div className="trait-grid">
              {[
                ['Ring number', b.ringNumber],
                ['Sex', b.sex],
                ['Species', b.species?.name],
                ['Breed', b.breed],
                ['Color', b.color],
                ['Pattern', b.pattern],
                ['Bloodline', b.bloodline],
                ['Country', b.country],
                ['Region', b.region],
                ['Loft', b.loft],
                ['Year', b.birthYear],
              ].map(([label, value]) => (
                <div key={label || ''}>
                  <small>{label}</small>
                  <strong>{value || 'Not recorded'}</strong>
                </div>
              ))}
            </div>
            <h2>Parentage</h2>
            <div className="parent-grid">
              {(
                [
                  ['Sire', b.father],
                  ['Dam', b.mother],
                ] as const
              ).map(([label, p]) => (
                <div className="parent-card" key={label}>
                  <small>{label}</small>
                  {p ? (
                    <Link to={`/birds/${p.id}`}>
                      <strong>{p.name}</strong>
                      <span>{p.ringNumber}</span>
                    </Link>
                  ) : (
                    <span className="muted">Not recorded</span>
                  )}
                </div>
              ))}
            </div>
            <Link className="text-link" to={`/birds/${id}/pedigree`}>
              Explore full ancestry →
            </Link>
            <h2>Racing history</h2>
            {b.raceResults?.length ? (
              <div className="results-list">
                {b.raceResults.map((r) => (
                  <div key={r.id}>
                    <Medal size={17} />
                    <div>
                      <strong>{r.eventName}</strong>
                      <small>
                        {r.position ? `Position ${r.position}` : 'Position unrecorded'}
                        {r.totalEntrants ? ` / ${r.totalEntrants} entrants` : ''}
                        {r.distanceKm ? ` · ${r.distanceKm} km` : ''}
                      </small>
                      {r.notes && <p>{r.notes}</p>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">No verified race result has been entered for this bird.</p>
            )}
            <h2>Documents and sources</h2>
            {b.sources?.length ? (
              <div className="sources-list">
                {b.sources.map((s) => (
                  <div key={s.id}>
                    <ShieldCheck size={16} />
                    <span>
                      <strong>{s.fileName}</strong> — Page {s.page}
                      {s.sourceNote && <small>{s.sourceNote}</small>}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p>No attached pedigree documents.</p>
            )}
          </article>
          <aside className="profile-sidebar">
            <div className="sidebar-card">
              <h3>Record snapshot</h3>
              <div>
                <MapPin size={16} /> {b.country || 'Region unknown'}
                {b.region ? `, ${b.region}` : ''}
              </div>
              <div>
                <CalendarDays size={16} /> {b.birthYear || 'Birth year unknown'}
              </div>
              <div>
                <ShieldCheck size={16} /> Administrator-reviewed source
              </div>
            </div>
            <div className="sidebar-card sidebar-accent">
              <h3>Trace this lineage</h3>
              <p>Explore paternal and maternal lines through four or five generations.</p>
              <Link to={`/birds/${id}/pedigree`} className="button button-dark">
                View family tree <GitBranch size={15} />
              </Link>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
