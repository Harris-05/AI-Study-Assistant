/* A row of short facts ("Computer Networks", "47 min") separated by thin
   rules. Empty values are dropped, so callers can pass optional fields. */
export default function MetaList({ items, className = "" }) {
  const shown = items.filter(Boolean);
  if (shown.length === 0) return null;
  return (
    <div className={`meta-list ${className}`.trim()}>
      {shown.map((item, i) => (
        <span key={i}>{item}</span>
      ))}
    </div>
  );
}
