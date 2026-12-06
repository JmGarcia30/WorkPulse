'use client';

import { Check, Plus, X } from 'lucide-react';
import { useState } from 'react';

export function SelectableOptionList({
  name,
  label,
  description,
  placeholder,
  suggestions,
  values,
  limit,
  onChange,
  variant = 'pills',
  blockedValues = [],
}: {
  name: string;
  label: string;
  description?: string;
  placeholder?: string;
  suggestions: string[];
  values: string[];
  limit: number;
  onChange(values: string[]): void;
  variant?: 'pills' | 'checklist';
  blockedValues?: string[];
}) {
  const [item, setItem] = useState('');
  const [duplicateNotice, setDuplicateNotice] = useState('');

  const hasValue = (candidate: string) =>
    values.some(saved => saved.toLowerCase() === candidate.toLowerCase());

  const customValues = values.filter(
    saved => !suggestions.some(option => option.toLowerCase() === saved.toLowerCase())
  );

  function toggle(option: string) {
    setDuplicateNotice('');
    if (hasValue(option)) {
      onChange(values.filter(saved => saved.toLowerCase() !== option.toLowerCase()));
      return;
    }
    if (blockedValues.some(blocked => blocked.toLowerCase() === option.toLowerCase())) {
      setDuplicateNotice(`"${option}" is already listed in the other leave group.`);
      return;
    }
    if (values.length >= 30) return;
    onChange([...values, option]);
  }

  function addCustom() {
    const value = item.trim();
    if (!value) return;
    if (blockedValues.some(blocked => blocked.toLowerCase() === value.toLowerCase())) {
      setDuplicateNotice(`"${value}" is already listed in the other leave group.`);
      return;
    }
    if (values.length >= 30) return;
    if (hasValue(value)) {
      setItem('');
      setDuplicateNotice('');
      return;
    }
    onChange([...values, value]);
    setItem('');
    setDuplicateNotice('');
  }

  return (
    <fieldset className="space-y-2.5">
      <div>
        <legend className="text-sm font-semibold text-slate-900">{label}</legend>
        {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
      </div>

      {values.map(value => (
        <input key={value} type="hidden" name={name} value={value} />
      ))}

      {variant === 'pills' ? (
        <div className="flex flex-wrap gap-2">
          {suggestions.map(option => {
            const active = hasValue(option);
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() => toggle(option)}
                className={
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ' +
                  (active
                    ? 'border-[#7A0000] bg-[#7A0000] text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50')
                }
              >
                {active ? (
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Plus className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                )}
                <span>{option}</span>
              </button>
            );
          })}
          {customValues.map(value => (
            <span
              key={value}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#7A0000] bg-[#7A0000] px-3 py-1.5 text-xs font-medium text-white"
            >
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{value}</span>
              <button
                type="button"
                aria-label={'Remove ' + value}
                className="rounded-full p-0.5 text-white/85 hover:bg-white/20 hover:text-white"
                onClick={() => toggle(value)}
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <div className="grid gap-1.5 sm:grid-cols-2">
          {suggestions.map(option => {
            const active = hasValue(option);
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() => toggle(option)}
                className={
                  'flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors ' +
                  (active ? 'font-medium text-slate-950' : 'text-slate-700 hover:bg-slate-50')
                }
              >
                <span
                  className={
                    'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ' +
                    (active
                      ? 'border-[#7A0000] bg-[#7A0000] text-white'
                      : 'border-slate-300 bg-white')
                  }
                >
                  {active && <Check className="h-3 w-3" aria-hidden="true" />}
                </span>
                <span>{option}</span>
              </button>
            );
          })}
          {customValues.map(value => (
            <div
              key={value}
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-950"
            >
              <span className="flex items-center gap-2.5">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[#7A0000] bg-[#7A0000] text-white">
                  <Check className="h-3 w-3" aria-hidden="true" />
                </span>
                <span>{value}</span>
              </span>
              <button
                type="button"
                aria-label={'Remove ' + value}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                onClick={() => toggle(value)}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <input
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#7A0000] focus:outline-none"
          aria-label={'Add to ' + label}
          placeholder={placeholder ?? `Add custom ${label.toLowerCase().replace(/s$/, '')}`}
          value={item}
          maxLength={limit}
          onChange={event => setItem(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              addCustom();
            }
          }}
        />
        <button
          type="button"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          onClick={addCustom}
        >
          Add
        </button>
      </div>

      {duplicateNotice && (
        <p role="alert" className="text-xs font-medium text-amber-700">
          {duplicateNotice}
        </p>
      )}
    </fieldset>
  );
}

export function ItemList({
  name,
  label,
  placeholder,
  values,
  limit,
  onChange,
}: {
  name: string;
  label: string;
  placeholder?: string;
  values: string[];
  limit: number;
  onChange(values: string[]): void;
}) {
  const [item, setItem] = useState('');
  function add() {
    const value = item.trim();
    if (!value || values.length >= 30 || values.some(saved => saved.toLowerCase() === value.toLowerCase())) return;
    onChange([...values, value]);
    setItem('');
  }
  return (
    <fieldset className="space-y-2.5">
      <legend className="text-sm font-medium text-slate-900">{label}</legend>
      <div className="flex gap-2">
        <input
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#7A0000] focus:outline-none"
          aria-label={'Add to ' + label}
          placeholder={placeholder ?? `Add ${label.toLowerCase().replace(/s$/, '')}`}
          value={item}
          maxLength={limit}
          onChange={event => setItem(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              add();
            }
          }}
        />
        <button
          type="button"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          onClick={add}
        >
          Add
        </button>
      </div>
      {values.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {values.map(value => (
            <li
              key={value}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#F8F6F4] px-3 py-1 text-xs font-medium text-slate-800"
            >
              <input type="hidden" name={name} value={value} />
              <span>{value}</span>
              <button
                type="button"
                aria-label={'Remove ' + value}
                className="rounded-full p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                onClick={() => onChange(values.filter(saved => saved !== value))}
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
