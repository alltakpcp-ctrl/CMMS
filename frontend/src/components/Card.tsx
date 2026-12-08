export function Card({
  children,
  className = "",
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`rounded-lg border bg-card p-4 text-card-foreground shadow-sm ${className}`} style={style}>
      {children}
    </div>
  );
}
