/** The opening of every inner page: its name, and one paragraph on what it is for. */
export function PageHead({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-3 pt-[clamp(1.75rem,4vw,3.25rem)] pb-[clamp(1rem,2.5vw,1.75rem)] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-end lg:gap-10">
      <h1 id={id} className="font-head text-h2 font-bold tracking-[-0.02em]">
        {title}
      </h1>
      <p className="max-w-[58ch] text-mist">{children}</p>
    </div>
  );
}
