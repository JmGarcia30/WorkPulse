'use client';

import { X } from 'lucide-react';
import { useState } from 'react';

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
