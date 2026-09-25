import type { Session } from '../../types/session';
import { formatDuration } from '../../utils/format';
import { parseISO, format } from 'date-fns';

export interface SessionTableProps {
  sessions: Session[];
}

export function SessionTable({ sessions }: SessionTableProps) {
  if (sessions.length === 0) {
    return (
      <div className="bg-surface border border-border p-8 rounded-md text-textMuted text-center">
        <p className="mb-2">No coding sessions yet.</p>
        <p className="text-sm">Start coding in VS Code and your sessions will appear here.</p>
      </div>
    );
  }

  return (
    <div className="bg-surface border border-border rounded-md overflow-x-auto shadow-sm">
      <table className="w-full text-left border-collapse whitespace-nowrap min-w-max">
        <thead>
          <tr className="bg-background/50 border-b border-border">
            <th className="py-3 px-4 text-sm font-medium text-textMuted">Date</th>
            <th className="py-3 px-4 text-sm font-medium text-textMuted">Time</th>
            <th className="py-3 px-4 text-sm font-medium text-textMuted">Project</th>
            <th className="py-3 px-4 text-sm font-medium text-textMuted">Language</th>
            <th className="py-3 px-4 text-sm font-medium text-textMuted text-right">Duration</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((session) => (
            <tr 
              key={session.sessionId} 
              className="border-b border-border last:border-b-0 hover:bg-background/30 transition-colors"
            >
              <td className="py-3 px-4 text-sm text-text">
                {format(parseISO(session.startTime), 'MMM d, yyyy')}
              </td>
              <td className="py-3 px-4 text-sm text-textMuted">
                {format(parseISO(session.startTime), 'h:mm a')} - {format(parseISO(session.endTime), 'h:mm a')}
              </td>
              <td className="py-3 px-4 text-sm text-text font-medium">
                {session.projectName || 'Unknown project'}
                {session.workspaceName && session.workspaceName !== session.projectName && (
                  <span className="block text-xs text-textMuted font-normal mt-0.5">
                    {session.workspaceName}
                  </span>
                )}
              </td>
              <td className="py-3 px-4 text-sm text-text">
                {session.language || 'Unknown'}
              </td>
              <td className="py-3 px-4 text-sm text-text font-mono text-right">
                {formatDuration(session.durationSeconds)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
