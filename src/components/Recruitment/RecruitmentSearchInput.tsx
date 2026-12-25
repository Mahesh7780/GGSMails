import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as api from '@/lib/api';
import type { RecruitmentSearchSuggestion } from '@/types';

interface RecruitmentSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelectSuggestion?: (suggestion: RecruitmentSearchSuggestion) => void;
  placeholder: string;
  submitLabel?: string;
}

export function RecruitmentSearchInput({
  value,
  onChange,
  onSelectSuggestion,
  placeholder,
  submitLabel,
}: RecruitmentSearchInputProps) {
  const { t } = useTranslation(['recruitment']);
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<RecruitmentSearchSuggestion[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !Object.keys(api).includes('getRecruitmentSearchSuggestions')) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      api
        .getRecruitmentSearchSuggestions(value, 10)
        .then((rows) => {
          if (!cancelled) setSuggestions(rows ?? []);
        })
        .catch(() => {
          if (!cancelled) setSuggestions([]);
        });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, open]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handlePick = (item: RecruitmentSearchSuggestion) => {
    onChange(item.value);
    setOpen(false);
    onSelectSuggestion?.(item);
  };

  return (
    <div ref={containerRef} className="relative flex-1 flex gap-2">
      <div className="relative flex-1">
        <input
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-primary-500 pr-16"
        />
        {value.trim().length > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setOpen(false);
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-500 hover:text-gray-800 px-1.5 py-0.5 rounded bg-gray-100"
          >
            {t('recruitment:emails.clearSearch')}
          </button>
        )}

        {open && suggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-lg border border-gray-200 bg-white shadow-lg max-h-72 overflow-auto">
            <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400 border-b border-gray-100">
              {t('recruitment:emails.suggestionsHeading')}
            </div>
            <ul className="divide-y divide-gray-100">
              {suggestions.map((s) => (
                <li key={`${s.kind}:${s.value}`}>
                  <button
                    type="button"
                    onClick={() => handlePick(s)}
                    className="w-full text-left px-3 py-2 hover:bg-gray-50 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-gray-900">{s.label}</span>
                      {s.subtitle && <span className="ml-2 text-xs text-gray-500 truncate">{s.subtitle}</span>}
                    </div>
                    <span className="text-[11px] uppercase px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 flex-shrink-0">
                      {s.kind}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {submitLabel && (
        <button
          type="submit"
          className="px-4 py-2 text-sm font-medium rounded-lg bg-primary-600 text-white hover:bg-primary-700 transition-colors"
        >
          {submitLabel}
        </button>
      )}
    </div>
  );
}
