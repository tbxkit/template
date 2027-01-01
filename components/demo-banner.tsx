export function DemoBanner() {
  return (
    <aside
      aria-label="Demo notice"
      className="bg-primary px-6 py-3 text-center text-sm font-medium text-primary-foreground"
    >
      This is a demo with invented sample data. Nothing is for sale. Set{" "}
      <code>TEBEX_PUBLIC_TOKEN</code> to show a real store.
    </aside>
  );
}
