import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Save, ShieldCheck } from 'lucide-react';
import {
  get,
  post,
  patch,
  request,
  type BirdDetail,
  type BirdSummary,
  type Paginated,
} from '../lib/api';
import { ErrorBlock } from './Common';
type Props = {
  existing?: BirdDetail | BirdSummary | null;
  onDone: () => void;
  onCancel: () => void;
};
type Species = { id: string; name: string; breeds: { id: string; name: string }[] };
const empty = (s: string | null | undefined) => s || '';
export default function BirdForm({ existing, onDone, onCancel }: Props) {
  const cache = useQueryClient();
  const { data: meta } = useQuery({
    queryKey: ['meta'],
    queryFn: () => get<{ species: Species[] }>('/meta'),
  });
  const { data: mine } = useQuery({
    queryKey: ['mine'],
    queryFn: () => get<{ items: BirdSummary[] }>('/birds/mine'),
  });
  const { data: publicBirds } = useQuery({
    queryKey: ['bird-options'],
    queryFn: () => get<Paginated<BirdSummary>>('/birds?pageSize=48'),
  });
  const allBirds = [...(mine?.items || []), ...(publicBirds?.items || [])].filter(
    (v, i, a) => a.findIndex((b) => b.id === v.id) === i && v.id !== existing?.id,
  );
  const [name, setName] = useState(existing?.name || ''),
    [ring, setRing] = useState(existing?.ringNumber || ''),
    [sex, setSex] = useState(existing?.sex || 'UNKNOWN'),
    [color, setColor] = useState(empty(existing?.color)),
    [pattern, setPattern] = useState(empty(existing?.pattern)),
    [country, setCountry] = useState(empty(existing?.country)),
    [region, setRegion] = useState(empty(existing?.region)),
    [breed, setBreed] = useState(empty(existing?.breed)),
    [loft, setLoft] = useState(
      'loft' in (existing || {}) ? empty((existing as BirdDetail)?.loft) : '',
    ),
    [fatherId, setFather] = useState(empty(existing?.fatherId)),
    [motherId, setMother] = useState(empty(existing?.motherId)),
    [notes, setNotes] = useState(
      'notes' in (existing || {}) ? empty((existing as BirdDetail)?.notes) : '',
    ),
    [aliases, setAliases] = useState(
      'aliases' in (existing || {})
        ? ((existing as BirdDetail).aliases || []).map((x) => x.name).join(', ')
        : '',
    ),
    [year, setYear] = useState(existing?.birthYear?.toString() || ''),
    [photos, setPhotos] = useState<File[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [species, setSpecies] = useState(existing?.species?.id || '');
  const speciesId = species || meta?.species[0]?.id || '';
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const payload = {
        name,
        ringNumber: ring,
        sex,
        color: color || null,
        pattern: pattern || null,
        country: country || null,
        region: region || null,
        breed: breed || null,
        loft: loft || null,
        fatherId: fatherId || null,
        motherId: motherId || null,
        notes: notes || null,
        birthYear: year ? Number(year) : null,
        speciesId,
        aliases: aliases
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const bird = existing
        ? await patch<{ id: string }>(`/birds/${existing.id}`, payload)
        : await post<{ id: string }>('/birds', payload);
      if (photos.length) {
        const f = new FormData();
        photos.forEach((photo) => f.append('images', photo));
        await request(`/media/birds/${bird.id}`, { method: 'POST', body: f });
      }
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['mine'] }),
        cache.invalidateQueries({ queryKey: ['birds'] }),
        cache.invalidateQueries({ queryKey: ['admin-birds'] }),
        cache.invalidateQueries({ queryKey: ['bird', bird.id] }),
      ]);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save bird.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="bird-form stack-form" onSubmit={save}>
      <h3>{existing ? 'Edit bird details' : 'Add a bird record'}</h3>
      <p className="muted small">
        Required fields are marked *. Unknown details can be added later. Publishing needs an
        administrator’s approval.
      </p>
      <div className="form-grid">
        <label>
          Bird name *
          <input
            required
            minLength={2}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Ring number *
          <input required maxLength={100} value={ring} onChange={(e) => setRing(e.target.value)} />
        </label>
        <label>
          Species *
          <select value={speciesId} required onChange={(e) => setSpecies(e.target.value)}>
            {meta?.species.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Sex
          <select
            value={sex}
            onChange={(e) => setSex(e.target.value as 'MALE' | 'FEMALE' | 'UNKNOWN')}
          >
            <option value="UNKNOWN">Unknown</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
          </select>
        </label>
        <label>
          Colour
          <input
            value={color}
            onChange={(e) => setColor(e.target.value)}
            placeholder="e.g. Blue checkered"
          />
        </label>
        <label>
          Wing pattern
          <input
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            placeholder="e.g. Checker pied"
          />
        </label>
        <label>
          Breed / race
          <input
            value={breed}
            onChange={(e) => setBreed(e.target.value)}
            placeholder="Racing homer"
          />
        </label>
        <label>
          Birth year
          <input
            type="number"
            min="1800"
            max="2200"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </label>
        <label>
          Country
          <input value={country} onChange={(e) => setCountry(e.target.value)} />
        </label>
        <label>
          Region
          <input value={region} onChange={(e) => setRegion(e.target.value)} />
        </label>
        <label>
          Loft
          <input value={loft} onChange={(e) => setLoft(e.target.value)} />
        </label>
        <label>
          Aliases (comma-separated)
          <input value={aliases} onChange={(e) => setAliases(e.target.value)} />
        </label>
        <label>
          Father (sire)
          <select value={fatherId} onChange={(e) => setFather(e.target.value)}>
            <option value="">Unknown</option>
            {allBirds
              .filter((b) => b.sex === 'MALE')
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.ringNumber} · {b.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Mother (dam)
          <select value={motherId} onChange={(e) => setMother(e.target.value)}>
            <option value="">Unknown</option>
            {allBirds
              .filter((b) => b.sex === 'FEMALE')
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.ringNumber} · {b.name}
                </option>
              ))}
          </select>
        </label>
      </div>
      <label>
        Notes / record article
        <textarea
          rows={4}
          maxLength={10000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Lineage information, achievements, breeding notes…"
        />
      </label>
      <label className="photo-upload">
        <ImagePlus size={19} />
        <span>Add bird photographs (up to 8 JPG, PNG or WebP files, 5 MB each)</span>
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => setPhotos(Array.from(e.target.files || []).slice(0, 8))}
        />
        {photos.length > 0 && <small>{photos.length} photos selected</small>}
      </label>
      {error && <ErrorBlock error={new Error(error)} />}
      <div className="form-actions">
        <button type="button" className="button button-outline" onClick={onCancel}>
          Cancel
        </button>
        <button className="button button-dark" disabled={busy || !speciesId}>
          <Save size={16} />
          {busy ? 'Saving…' : existing ? 'Update record' : 'Save bird'}
        </button>
      </div>
      {!existing && (
        <div className="subtle-note">
          <ShieldCheck size={15} /> Your new bird starts private. Use “Submit for review” to request
          publication.
        </div>
      )}
    </form>
  );
}
