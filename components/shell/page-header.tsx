export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold tracking-tight text-balance sm:text-3xl">
          {title}
        </h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function ComingSoon({ title, description }: { title: string; description: string }) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <div className="grid place-items-center rounded-lg border border-dashed border-line bg-surface px-6 py-20 text-center">
        <p className="font-medium">{title} is not built yet.</p>
        <p className="mt-1 max-w-sm text-sm text-muted">
          This page is a placeholder so the navigation works end to end.
        </p>
      </div>
    </>
  );
}
