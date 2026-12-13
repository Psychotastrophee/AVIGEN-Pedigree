import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  X,
  Filter,
  MessageSquarePlus,
} from 'lucide-react';
import { get, params, type Paginated, type BirdSummary } from '../lib/api';
import { BirdCard, Loading, ErrorBlock, Empty, SectionHeader } from '../components/Common';
import RequestBirdDialog from '../components/RequestBirdDialog';
export default function Birds() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [requesting, setRequesting] = useState(false);
  const { data: options } = useQuery({
    queryKey: ['bird-filters'],
    queryFn: () => get<{ countries: string[]; colors: string[] }>('/birds/filters'),
    staleTime: 10 * 60 * 1000,
  });
  /** The menu's choices, keeping a value from the address bar even if it is not listed. */
  const choices = (list: string[] | undefined, current: string) =>
    current && !list?.some((v) => v.toLowerCase() === current.toLowerCase())
      ? [current, ...(list ?? [])]
      : (list ?? []);
  const country = searchParams.get('country') || '';
  const color = searchParams.get('color') || '';
  const hasParents = searchParams.get('hasPedigree') === 'true';
  // Open the filter panel when the page is loaded with a filter already applied.
  const [filtersOpen, setFiltersOpen] = useState(() =>
    ['sex', 'country', 'color', 'hasPedigree'].some((k) => !!searchParams.get(k)),
  );
  const filter = (key: string, value: string) => {
    const u = new URLSearchParams(searchParams);
    if (value) u.set(key, value);
    else u.delete(key);
    if (key !== 'page') u.delete('page');
    setSearchParams(u);
  };
  const page = Number(searchParams.get('page') || 1);
  const query = params({
    page,
    pageSize: 12,
    q: searchParams.get('q') || '',
    sex: searchParams.get('sex') || '',
    country: searchParams.get('country') || '',
    color: searchParams.get('color') || '',
    hasPedigree: searchParams.get('hasPedigree') === 'true',
  });
  const { data, isLoading, error } = useQuery({
    queryKey: ['birds', query],
    queryFn: () => get<Paginated<BirdSummary>>(`/birds?${query}`),
  });
  return (
    <div className="page">
      <SectionHeader
        eyebrow="Directory"
        title="Bird directory"
        description="Search verified racing pigeon records, compare traits and explore their ancestry."
      />
      <div className="toolbar">
        <form
          className="search-box"
          onSubmit={(e) => {
            e.preventDefault();
            filter('q', q);
          }}
        >
          <Search size={18} />
          <input
            aria-label="Search birds"
            placeholder="Search by ring number, name or alias…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ('');
                filter('q', '');
              }}
              aria-label="Clear search"
            >
              <X size={17} />
            </button>
          )}
          <button type="submit" className="button button-dark button-sm">
            Search
          </button>
        </form>
        <button
          className={`button button-outline button-sm ${filtersOpen ? 'button-highlight' : ''}`}
          onClick={() => setFiltersOpen(!filtersOpen)}
        >
          <SlidersHorizontal size={17} /> Filters
        </button>
      </div>
      {filtersOpen && (
        <div className="filters-panel">
          <label>
            Sex
            <select
              value={searchParams.get('sex') || ''}
              onChange={(e) => filter('sex', e.target.value)}
            >
              <option value="">All sexes</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="UNKNOWN">Unknown</option>
            </select>
          </label>
          <label>
            Country
            <select value={country} onChange={(e) => filter('country', e.target.value)}>
              <option value="">All countries</option>
              {choices(options?.countries, country).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label>
            Colour
            <select value={color} onChange={(e) => filter('color', e.target.value)}>
              <option value="">All colours</option>
              {choices(options?.colors, color).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="seg-field">
            <legend>Parents</legend>
            <div className={`segmented ${hasParents ? 'is-second' : ''}`}>
              {[
                ['', 'Any'],
                ['true', 'With parents'],
              ].map(([value, text]) => (
                <label key={text}>
                  <input
                    type="radio"
                    name="hasPedigree"
                    value={value}
                    checked={hasParents === (value === 'true')}
                    onChange={() => filter('hasPedigree', value)}
                  />
                  <span>{text}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button
            className="button button-ghost button-sm"
            onClick={() => {
              setQ('');
              setSearchParams(new URLSearchParams());
            }}
          >
            <X size={14} /> Reset
          </button>
        </div>
      )}
      <div className="directory-meta">
        <span>
          <Filter size={14} />{' '}
          {data ? `${data.total} ${data.total === 1 ? 'bird' : 'birds'}` : 'Loading records…'}
        </span>
        <span>
          Only administrator-verified records are listed ·{' '}
          <button type="button" className="link-button" onClick={() => setRequesting(true)}>
            Missing a bird? Request it
          </button>
        </span>
      </div>
      {isLoading ? (
        <Loading />
      ) : error ? (
        <ErrorBlock error={error} />
      ) : data?.items.length ? (
        <div className="directory-grid">
          {data.items.map((b) => (
            <BirdCard key={b.id} bird={b} />
          ))}
        </div>
      ) : (
        <div className="directory-empty">
          <Empty
            title="No birds match your search"
            description="Try removing a filter or searching by ring number. If the bird isn’t in the directory yet, ask us to add it."
          />
          <button className="button button-dark" onClick={() => setRequesting(true)}>
            <MessageSquarePlus size={17} /> Request this bird
          </button>
        </div>
      )}
      {!!data && data.totalPages > 1 && (
        <div className="pagination">
          <button
            disabled={page <= 1}
            className="button button-outline button-sm"
            onClick={() => filter('page', String(page - 1))}
          >
            <ChevronLeft size={16} /> Previous
          </button>
          <span>
            Page {page} of {data.totalPages}
          </span>
          <button
            disabled={page >= data.totalPages}
            className="button button-outline button-sm"
            onClick={() => filter('page', String(page + 1))}
          >
            Next <ChevronRight size={16} />
          </button>
        </div>
      )}
      <RequestBirdDialog
        open={requesting}
        initialName={searchParams.get('q') || ''}
        onClose={() => setRequesting(false)}
      />
    </div>
  );
}
