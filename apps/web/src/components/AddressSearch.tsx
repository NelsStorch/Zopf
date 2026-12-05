'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { translator, type AddressSuggestion, type Locale } from '@zopf/shared';

export const formatAddress = (a: Pick<AddressSuggestion, 'street' | 'houseNumber' | 'zip' | 'city'>) =>
  `${`${a.street} ${a.houseNumber}`.trim()}, ${a.zip} ${a.city}`;

/**
 * Address field with suggestions (ARIA combobox): type, pick with the arrow
 * keys and Enter or by tapping. Asks the given endpoint 250 ms after the last
 * keystroke; only our own API, which searches the imported directory.
 */
export function AddressSearch({
  locale,
  endpoint,
  onSelect,
  inputClassName,
  showLabel = false,
}: {
  locale: Locale;
  endpoint: string;
  onSelect: (address: AddressSuggestion) => void;
  inputClassName: string;
  showLabel?: boolean;
}) {
  const t = translator(locale);
  const id = useId();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const latest = useRef(0);

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) {
      setResults([]);
      setSearched(false);
      setLoading(false);
      return;
    }
    const ticket = ++latest.current;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`${endpoint}?q=${encodeURIComponent(text)}`);
        const data = res.ok ? ((await res.json()) as AddressSuggestion[]) : [];
        if (ticket !== latest.current) return;
        setResults(data);
        setActive(data.length ? 0 : -1);
        setSearched(true);
        setLoading(false);
      } catch {
        if (ticket === latest.current) {
          setResults([]);
          setLoading(false);
        }
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query, endpoint]);

  const choose = (address: AddressSuggestion) => {
    setQuery(formatAddress(address));
    setOpen(false);
    setResults([]);
    setSearched(false);
    onSelect(address);
  };

  const inputId = `${id}-input`;
  const listId = `${id}-list`;
  const showList = open && (results.length > 0 || searched || loading);

  return (
    <div className={`relative ${showLabel ? 'space-y-1.5' : ''}`}>
      <label htmlFor={inputId} className={showLabel ? 'block text-xs font-semibold text-stone-800' : 'sr-only'}>
        {t('addresses.label')}
        {showLabel ? ' *' : ''}
      </label>
      <div className="relative">
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder={t('addresses.placeholder')}
          value={query}
          className={`${inputClassName} pr-10`}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 180)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
              setActive((i) => Math.min(i + 1, results.length - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            } else if (e.key === 'Enter' && open && active >= 0 && results[active]) {
              e.preventDefault();
              choose(results[active]);
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
        />
        {query && (
          <button
            type="button"
            aria-label={t('ui.clearSearch')}
            onClick={() => {
              setQuery('');
              setResults([]);
              setSearched(false);
            }}
            className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            ✕
          </button>
        )}
      </div>

      {showList && (
        <div
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1.5 max-h-72 w-full overflow-auto rounded-2xl border border-stone-200/95 bg-white py-1.5 shadow-[0_20px_40px_-14px_rgba(28,25,23,0.18)]"
        >
          {loading && results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-stone-500">{t('common.loading')}</p>
          ) : results.length === 0 ? (
            <p className="px-4 py-3 text-sm text-stone-500">{t('addresses.none')}</p>
          ) : (
            results.map((address, index) => (
              <div
                key={address.id}
                tabIndex={-1}
                id={`${id}-opt-${index}`}
                role="option"
                aria-selected={index === active}
                className={`cursor-pointer px-4 py-3 text-base transition-colors sm:text-sm ${
                  index === active ? 'bg-brand/10 text-stone-950' : 'hover:bg-stone-50'
                }`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(address);
                }}
                onMouseEnter={() => setActive(index)}
              >
                <span className="font-semibold text-stone-900">{`${address.street} ${address.houseNumber}`.trim()}</span>
                <span className="text-stone-500">
                  , {address.zip} {address.city}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
