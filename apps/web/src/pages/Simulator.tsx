import { useMemo, useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Dna, Calculator, AlertCircle, ExternalLink, Save, ArrowRight } from 'lucide-react';
import {
  get,
  post,
  type GeneticsResult,
  type BirdSummary,
  type BirdDetail,
  type Paginated,
} from '../lib/api';
import { SectionHeader, Loading, ErrorBlock } from '../components/Common';
import { useCurrentUser } from '../lib/useCurrentUser';
type Rule = {
  id: string;
  ruleKey: string;
  title: string;
  description: string;
  sourceUrl: string;
  species: { name: string };
};
const genotypeChoices: Record<string, { sire: string[]; dam: string[] }> = {
  'recessive-red': {
    sire: ['unknown', 'E/E', 'E/e', 'e/e'],
    dam: ['unknown', 'E/E', 'E/e', 'e/e'],
  },
  dilute: { sire: ['unknown', 'D/D', 'D/d', 'd/d'], dam: ['unknown', 'D/W', 'd/W'] },
};
export default function Simulator() {
  const {
    data: ruleData,
    isLoading,
    error,
  } = useQuery({ queryKey: ['rules'], queryFn: () => get<{ items: Rule[] }>('/genetics/rules') });
  const { data: me } = useCurrentUser();
  const [rule, setRule] = useState('recessive-red');
  // A genotype picked by hand; null means "use the linked bird's verified genotype".
  const [sireOverride, setSire] = useState<string | null>(null);
  const [damOverride, setDam] = useState<string | null>(null);
  const [save, setSave] = useState(false);
  const [birdSearch, setBirdSearch] = useState(''),
    [sireBirdId, setSireBirdId] = useState(''),
    [damBirdId, setDamBirdId] = useState('');
  const { data: publicBirds } = useQuery({
    queryKey: ['sim-birds', birdSearch],
    queryFn: () =>
      get<Paginated<BirdSummary>>(`/birds?pageSize=48&q=${encodeURIComponent(birdSearch)}`),
  });
  const { data: ownBirds } = useQuery({
    queryKey: ['mine'],
    queryFn: () => get<{ items: BirdSummary[] }>('/birds/mine'),
    enabled: !!me?.user,
  });
  const { data: sireBird } = useQuery({
    queryKey: ['bird', sireBirdId],
    queryFn: () => get<BirdDetail>(`/birds/${sireBirdId}`),
    enabled: !!sireBirdId,
  });
  const { data: damBird } = useQuery({
    queryKey: ['bird', damBirdId],
    queryFn: () => get<BirdDetail>(`/birds/${damBirdId}`),
    enabled: !!damBirdId,
  });
  const birdChoices = [...(ownBirds?.items || []), ...(publicBirds?.items || [])].filter(
    (b, i, a) => a.findIndex((x) => x.id === b.id) === i,
  );
  const verifiedGenotype = (bird: BirdDetail | undefined, birdId: string) =>
    (birdId && bird?.id === birdId
      ? bird.genotypes?.find((g) => g.ruleKey === rule && g.verified)?.genotype
      : undefined) || 'unknown';
  const sire = sireOverride ?? verifiedGenotype(sireBird, sireBirdId);
  const dam = damOverride ?? verifiedGenotype(damBird, damBirdId);
  const choices = useMemo(
    () => genotypeChoices[rule] || { sire: ['unknown'], dam: ['unknown'] },
    [rule],
  );
  const active = ruleData?.items.find((x) => x.ruleKey === rule);
  const mutation = useMutation({
    mutationFn: () =>
      post<GeneticsResult>('/genetics/simulate', {
        ruleKey: rule,
        sireGenotype: sire,
        damGenotype: dam,
        save: save && !!me?.user,
      }),
  });
  return (
    <div className="page">
      <SectionHeader
        eyebrow="Pairing lab"
        title="Predict a pairing"
        description="Calculate documented single-gene inheritance for a sire and dam. Results keep visual birds, carriers and unknowns apart."
      />
      <div className="sim-grid">
        <section className="sim-config">
          <div className="sim-card-title">
            <Dna />
            <div>
              <h2>Configure your pairing</h2>
              <p>Species: Rock pigeon (Columba livia)</p>
            </div>
          </div>
          {isLoading ? (
            <Loading />
          ) : error ? (
            <ErrorBlock error={error} />
          ) : (
            <>
              <div className="form-field">
                <label htmlFor="rule">Genetic inheritance rule</label>
                <select
                  id="rule"
                  value={rule}
                  onChange={(e) => {
                    setRule(e.target.value);
                    setSire(null);
                    setDam(null);
                    mutation.reset();
                  }}
                >
                  {ruleData?.items.map((r) => (
                    <option key={r.id} value={r.ruleKey}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="rule-description">{active?.description}</div>
              <div className="sim-bird-lookup">
                <h3>Select real birds (optional)</h3>
                <p>
                  Only administrator-verified genotypes are filled automatically. Birds without
                  documented genotypes remain unknown.
                </p>
                <input
                  aria-label="Search source birds"
                  placeholder="Search directory by name or ring number…"
                  value={birdSearch}
                  onChange={(e) => setBirdSearch(e.target.value)}
                />
                <div className="sim-linked-birds">
                  <label>
                    Sire bird
                    <select
                      value={sireBirdId}
                      onChange={(e) => {
                        setSireBirdId(e.target.value);
                        setSire(null);
                        mutation.reset();
                      }}
                    >
                      <option value="">Manual genetic input</option>
                      {birdChoices
                        .filter((b) => b.sex === 'MALE')
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name} · {b.ringNumber}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Dam bird
                    <select
                      value={damBirdId}
                      onChange={(e) => {
                        setDamBirdId(e.target.value);
                        setDam(null);
                        mutation.reset();
                      }}
                    >
                      <option value="">Manual genetic input</option>
                      {birdChoices
                        .filter((b) => b.sex === 'FEMALE')
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name} · {b.ringNumber}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
                {(sireBirdId || damBirdId) && (
                  <div className="genotype-indicator">
                    Sire:{' '}
                    {sireBird?.genotypes?.some((g) => g.ruleKey === rule && g.verified)
                      ? 'Verified genotype available'
                      : 'No verified genotype'}{' '}
                    · Dam:{' '}
                    {damBird?.genotypes?.some((g) => g.ruleKey === rule && g.verified)
                      ? 'Verified genotype available'
                      : 'No verified genotype'}
                  </div>
                )}
              </div>
              <div className="sim-parents">
                <div className="sim-parent">
                  <span className="gender-symbol">♂</span>
                  <label htmlFor="sire">Sire genotype (male · ZZ)</label>
                  <select
                    id="sire"
                    value={sire}
                    onChange={(e) => {
                      setSire(e.target.value);
                      mutation.reset();
                    }}
                  >
                    {choices.sire.map((g) => (
                      <option value={g} key={g}>
                        {g === 'unknown' ? 'Unknown / not tested' : g}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sim-parent">
                  <span className="gender-symbol female-symbol">♀</span>
                  <label htmlFor="dam">Dam genotype (female · ZW)</label>
                  <select
                    id="dam"
                    value={dam}
                    onChange={(e) => {
                      setDam(e.target.value);
                      mutation.reset();
                    }}
                  >
                    {choices.dam.map((g) => (
                      <option value={g} key={g}>
                        {g === 'unknown' ? 'Unknown / not tested' : g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={save}
                  onChange={(e) => setSave(e.target.checked)}
                  disabled={!me?.user}
                />{' '}
                <Save size={16} /> Save result to my account {!me?.user && '(sign in required)'}
              </label>
              <button
                className="button button-dark full-width"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate()}
              >
                <Calculator size={19} />{' '}
                {mutation.isPending ? 'Calculating…' : 'Calculate offspring possibilities'}{' '}
                <ArrowRight size={18} />
              </button>
            </>
          )}
        </section>
        <section className="sim-results">
          <div className="sim-results-top">
            <span>GENETIC OUTPUT</span>
            <Dna size={20} />
          </div>
          <h2>Possible offspring</h2>
          {mutation.isError ? (
            <ErrorBlock error={mutation.error} />
          ) : mutation.data ? (
            <>
              <div
                className={`result-status ${mutation.data.status === 'insufficient' ? 'result-unknown' : ''}`}
              >
                {mutation.data.status === 'insufficient' ? (
                  <>
                    <AlertCircle size={19} /> Insufficient information
                  </>
                ) : (
                  <>✓ Calculated — {mutation.data.title}</>
                )}
              </div>
              {mutation.data.reasons?.map((x, i) => (
                <p key={i} className="muted">
                  {x}
                </p>
              ))}
              {mutation.data.outcomes.length > 0 && (
                <div className="outcomes">
                  {mutation.data.outcomes.map((o, i) => (
                    <div className="outcome" key={i}>
                      <div>
                        <span>
                          {o.sex === 'MALE' ? '♂ Male' : '♀ Female'} · {o.genotype}
                        </span>
                        <strong>{o.phenotype}</strong>
                        <small>
                          {o.carrier
                            ? 'Carrier of the recessive allele'
                            : 'Genotype-specific outcome'}
                        </small>
                      </div>
                      <strong className="outcome-number">{o.probability}%</strong>
                    </div>
                  ))}
                </div>
              )}
              <div className="sim-notes">
                <h3>Method and limitations</h3>
                {mutation.data.assumptions.map((a, i) => (
                  <p key={i}>• {a}</p>
                ))}
                {mutation.data.sources.map((s) => (
                  <a href={s.url} target="_blank" rel="noreferrer" key={s.url}>
                    {s.title} <ExternalLink size={14} />
                  </a>
                ))}
              </div>
            </>
          ) : (
            <div className="sim-placeholder">
              <Dna size={63} strokeWidth={1} />
              <strong>Evidence before predictions.</strong>
              <p>
                Choose a verified rule and both parental genotypes, then calculate the possible
                outcomes.
              </p>
              <span>Unverified traits will never produce invented odds.</span>
            </div>
          )}
        </section>
      </div>
      <div className="home-disclaimer">
        <strong>Important:</strong> Probabilities are theoretical Mendelian expectations, not
        guaranteed clutch counts. Pigeon color is influenced by multiple loci, including linked
        sex-chromosome loci; this calculator only reports the explicitly selected locus.
      </div>
    </div>
  );
}
