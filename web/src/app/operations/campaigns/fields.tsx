export const controls = "min-h-10 w-full min-w-0 rounded-lg border border-[#C7CDD6] bg-white px-3 py-2 text-sm text-[#0A1A3F]";
export const fields = "grid min-w-0 gap-3 sm:grid-cols-2";

export function Input({ label, name = label, value, required, type = "text", max = 2000 }: {
  label: string; name?: string; value?: string; required?: boolean; type?: "text" | "date"; max?: number;
}) {
  return <label className="grid min-w-0 gap-1 text-sm font-semibold">
    {label}<input className={controls} name={name} defaultValue={value} required={required} type={type} maxLength={max} />
  </label>;
}

export function TextArea({ label, name, value, required }: { label: string; name: string; value?: string; required?: boolean }) {
  return <label className="grid min-w-0 gap-1 text-sm font-semibold">
    {label}<textarea className={controls} name={name} defaultValue={value} required={required} maxLength={2000} rows={3} />
  </label>;
}

export function Select({ label, name, value, values }: { label: string; name: string; value?: string; values: readonly string[] }) {
  return <label className="grid min-w-0 gap-1 text-sm font-semibold">
    {label}<select className={controls} name={name} defaultValue={value}>
      {values.map(option => <option key={option} value={option}>{option}</option>)}
    </select>
  </label>;
}

export function Notice({ error, saved }: { error?: string; saved?: string }) {
  if (error) return <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">{error}</p>;
  return saved === "1" ? <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm font-semibold text-green-800">Campaign updated.</p> : null;
}

export function dollars(cents: number | null) {
  return cents === null ? "Amount not recorded" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}
