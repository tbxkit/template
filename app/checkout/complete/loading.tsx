export default function CheckoutCompleteLoading() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-6 py-16">
      <div className="h-9 w-72 animate-pulse rounded-lg bg-muted" />
      <div className="mt-3 h-4 w-96 max-w-full animate-pulse rounded-lg bg-muted" />
      <div className="mt-6 h-24 w-full animate-pulse rounded-lg border border-border bg-card" />
    </div>
  );
}
