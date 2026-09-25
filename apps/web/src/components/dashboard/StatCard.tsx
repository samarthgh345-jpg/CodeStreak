export interface StatCardProps {
  title: string;
  value: string | number;
}

export function StatCard({ title, value }: StatCardProps) {
  return (
    <div className="bg-surface border border-border p-4 rounded-md shadow-sm">
      <h3 className="text-sm font-medium text-textMuted mb-2">{title}</h3>
      <p className="text-2xl font-bold text-text">{value}</p>
    </div>
  );
}
