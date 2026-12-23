"use client";

import { useState } from "react";

type Props = {
  /** Form field name; submitted once per non-empty row (read with formData.getAll). */
  name?: string;
  initialItems?: string[] | null;
};

/** Repeatable "things you might need" rows. Empty rows are ignored on save. */
export function NeededItemsField({ name = "needed_item", initialItems }: Props) {
  const [items, setItems] = useState<string[]>(() =>
    initialItems && initialItems.length > 0 ? initialItems : []
  );

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-stone-600">Things you might need</label>
      <p className="text-xs text-stone-500">
        One item per row. Listed under this mission in the preparation email so families can get ready.
      </p>
      <div className="space-y-2">
        {items.map((item, index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              name={name}
              type="text"
              value={item}
              onChange={(e) =>
                setItems((prev) => prev.map((v, i) => (i === index ? e.target.value : v)))
              }
              placeholder="e.g. A magnifying glass"
              className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-huntly-sage focus:outline-none focus:ring-1 focus:ring-huntly-sage"
            />
            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))}
              className="rounded-lg border border-stone-300 px-2.5 py-2 text-sm text-stone-600 hover:bg-stone-100 focus:outline-none focus:ring-1 focus:ring-huntly-sage"
              aria-label="Remove item"
            >
              ×
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setItems((prev) => [...prev, ""])}
          className="flex items-center gap-1 rounded-lg border border-dashed border-stone-400 px-3 py-2 text-sm text-stone-600 hover:border-huntly-sage hover:text-huntly-forest focus:outline-none focus:ring-1 focus:ring-huntly-sage"
        >
          + Add item
        </button>
      </div>
    </div>
  );
}
