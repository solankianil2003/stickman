import React, { useEffect, useRef, useState } from 'react';
import { Terminal, ChevronDown, ChevronUp, Radio } from 'lucide-react';
import type { LogEntry } from '@stickman/shared';

interface LiveConsoleProps {
  logs: LogEntry[];
  pollingActive: boolean;
}

const LEVEL_STYLES: Record<LogEntry['level'], string> = {
  info: 'text-sky-300',
  success: 'text-emerald-300',
  warn: 'text-amber-300',
  error: 'text-rose-400',
};

export const LiveConsole: React.FC<LiveConsoleProps> = ({ logs, pollingActive }) => {
  const [expanded, setExpanded] = useState(true);
  const [levelFilter, setLevelFilter] = useState<'all' | LogEntry['level']>('all');
  const [autoScroll, setAutoScroll] = useState(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const filtered = levelFilter === 'all' ? logs : logs.filter((l) => l.level === levelFilter);

  useEffect(() => {
    if (expanded && autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [filtered.length, expanded, autoScroll]);

  return (
    <section
      className={`flex flex-col border-t border-slate-800/90 bg-[#0b101d] transition-all ${
        expanded ? 'h-56' : 'h-10'
      }`}
    >
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-slate-800/80 px-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Terminal className="h-3.5 w-3.5 text-indigo-400" />
            <span>Activity Logs / Live Console</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
              {filtered.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <Radio
              className={`h-3 w-3 ${
                pollingActive ? 'animate-pulse text-sky-400' : 'text-slate-500'
              }`}
            />
            <span className={pollingActive ? 'text-sky-300' : 'text-slate-500'}>
              {pollingActive ? 'Approval polling active' : 'Polling standby'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {expanded && (
            <>
              <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900/70 p-0.5 text-[11px]">
                {(['all', 'info', 'success', 'warn', 'error'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className={`rounded px-2 py-0.5 capitalize transition ${
                      levelFilter === lvl
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setAutoScroll((v) => !v)}
                className={`rounded border px-2 py-0.5 text-[11px] transition ${
                  autoScroll
                    ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300'
                    : 'border-slate-700 text-slate-400'
                }`}
              >
                Auto-scroll
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center gap-1 rounded border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800"
          >
            {expanded ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Minimize</span>
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Expand</span>
              </>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="flex-1 overflow-y-auto px-4 py-2 font-mono text-[11.5px] leading-relaxed">
          {filtered.length === 0 ? (
            <div className="py-6 text-center text-slate-500">No log entries yet.</div>
          ) : (
            filtered.map((entry) => (
              <div
                key={entry.id}
                className="flex items-start gap-2.5 border-b border-slate-900/80 py-1 hover:bg-slate-900/40"
              >
                <span className="shrink-0 text-slate-500">
                  {entry.created_at.replace('T', ' ').slice(0, 19)}
                </span>
                <span className="w-32 shrink-0 truncate rounded bg-slate-800/80 px-1.5 py-0.2 text-center text-[10px] text-slate-300">
                  {entry.node_id}
                </span>
                <span className={LEVEL_STYLES[entry.level]}>{entry.message}</span>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>
      )}
    </section>
  );
};
