import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Dna, ShieldCheck } from 'lucide-react';
import { get, post, type BirdDetail } from '../lib/api';
import { ErrorBlock, Loading } from './Common';
export default function GenotypeEditor({
  birdId,
  onClose,
}: {
  birdId: string;
  onClose: () => void;
}) {
  const cache = useQueryClient();
  const { data: bird, isLoading } = useQuery({
    queryKey: ['bird', birdId],
    queryFn: () => get<BirdDetail>(`/birds/${birdId}`),
  });
  const [rule, setRule] = useState('recessive-red'),
    [genotype, setGenotype] = useState(''),
    [evidence, setEvidence] = useState(''),
    [error, setError] = useState(''),
    [success, setSuccess] = useState(''),
    [saving, setSaving] = useState(false);
  const choices =
    rule === 'recessive-red'
      ? ['E/E', 'E/e', 'e/e']
      : bird?.sex === 'MALE'
        ? ['D/D', 'D/d', 'd/d']
        : bird?.sex === 'FEMALE'
          ? ['D/W', 'd/W']
          : [];
  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await post(`/birds/${birdId}/genotypes`, { ruleKey: rule, genotype, evidence });
      await cache.invalidateQueries({ queryKey: ['bird', birdId] });
      setSuccess(
        'Genotype recorded. A breeder-entered genotype is not verified unless an administrator records it.',
      );
      setEvidence('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }
  if (isLoading) return <Loading />;
  return (
    <div className="genotype-editor">
      <div className="dashboard-section-heading">
        <h3>
          <Dna size={21} /> Genotype evidence: {bird?.name}
        </h3>
        <button className="button button-outline button-sm" onClick={onClose}>
          Close
        </button>
      </div>
      {bird?.genotypes?.length ? (
        bird.genotypes.map((g) => (
          <div key={g.id} className="genotype-record">
            <strong>
              {g.ruleKey}: {g.genotype}
            </strong>
            <span>
              {g.verified ? (
                <>
                  <ShieldCheck size={14} /> Admin verified
                </>
              ) : (
                'Breeder-entered · unverified'
              )}
            </span>
            <p>{g.evidence || 'No evidence note.'}</p>
          </div>
        ))
      ) : (
        <p className="muted small">
          No genetic test or pedigree genotype has been recorded. Visible color is not sufficient to
          infer a genotype.
        </p>
      )}
      <form onSubmit={submit} className="stack-form">
        <label>
          Inheritance rule
          <select
            value={rule}
            onChange={(e) => {
              setRule(e.target.value);
              setGenotype('');
            }}
          >
            <option value="recessive-red">Autosomal recessive red</option>
            <option value="dilute">Z-linked dilute</option>
          </select>
        </label>
        <label>
          Genotype
          <select required value={genotype} onChange={(e) => setGenotype(e.target.value)}>
            <option value="">Select known genotype</option>
            {choices.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Evidence or supporting observation *
          <textarea
            required
            minLength={6}
            rows={2}
            maxLength={1200}
            value={evidence}
            onChange={(e) => setEvidence(e.target.value)}
            placeholder="Genetic test, documented breeding result, or explicitly labeled hypothesis"
          />
        </label>
        {error && <ErrorBlock error={new Error(error)} />}
        <button className="button button-dark button-sm" disabled={saving || !choices.length}>
          {saving ? 'Saving…' : 'Record genotype'}
        </button>
        {success && <div className="alert alert-ok">{success}</div>}
      </form>
    </div>
  );
}
