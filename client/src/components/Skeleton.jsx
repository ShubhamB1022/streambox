// Grey shimmering placeholders shown while data loads, so the page doesn't jump around.

export function RowSkeleton({ count = 7 }) {
  return (
    <div className="row" aria-hidden="true">
      <div className="skeleton skeleton-heading" />
      <div className="row-track">
        {Array.from({ length: count }, (_, i) => <div key={i} className="card skeleton skeleton-card" />)}
      </div>
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <main aria-busy="true" aria-label="Loading">
      <div className="hero skeleton" />
      <div className="rows">
        <RowSkeleton />
        <RowSkeleton />
        <RowSkeleton />
      </div>
    </main>
  );
}

export function GridSkeleton({ count = 12 }) {
  return (
    <div className="grid" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => <div key={i} className="card skeleton skeleton-card" />)}
    </div>
  );
}
