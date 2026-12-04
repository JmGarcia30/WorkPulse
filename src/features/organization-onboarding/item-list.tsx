'use client';

import { useState } from 'react';

export function ItemList({ name, label, values, limit, onChange }: {
  name: string; label: string; values: string[]; limit: number; onChange(values: string[]): void;
}) {
  const [item, setItem] = useState('');
  function add() {
    const value = item.trim();
    if (!value || values.length >= 30 || values.some(saved => saved.toLowerCase() === value.toLowerCase())) return;
    onChange([...values, value]);
    setItem('');
  }
  return <fieldset className="grid gap-2 rounded border p-3">
    <legend className="text-sm font-medium">{label}</legend>
    <ul className="space-y-2">
      {values.map(value => <li key={value} className="flex justify-between gap-2 text-sm">
        <input type="hidden" name={name} value={value} />
        <span>{value}</span>
        <button type="button" aria-label={'Remove ' + value} className="underline" onClick={() => onChange(values.filter(saved => saved !== value))}>Remove</button>
      </li>)}
    </ul>
    <div className="flex gap-2">
      <input className="min-w-0 flex-1 rounded border p-2" aria-label={'Add to ' + label} value={item}
        maxLength={limit} onChange={event => setItem(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add(); } }} />
      <button type="button" className="rounded border px-3" onClick={add}>Add</button>
    </div>
  </fieldset>;
}
