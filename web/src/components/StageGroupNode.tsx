import React from 'react';
import type { Node, NodeProps } from '@xyflow/react';

export interface StageGroupData extends Record<string, unknown> {
  stageNumber: 1 | 2 | 3;
  title: string;
  accent: string;
}

export type StageGroupNodeType = Node<StageGroupData, 'stageGroup'>;

const ACCENT_MAP: Record<1 | 2 | 3, string> = {
  1: 'border-sky-500/25 bg-sky-950/10 text-sky-300',
  2: 'border-violet-500/25 bg-violet-950/10 text-violet-300',
  3: 'border-emerald-500/25 bg-emerald-950/10 text-emerald-300',
};

export const StageGroupNode: React.FC<NodeProps<StageGroupNodeType>> = ({ data }) => {
  return (
    <div
      className={`h-full w-full rounded-2xl border border-dashed p-3 ${ACCENT_MAP[data.stageNumber]}`}
    >
      <div className="inline-flex items-center gap-2 rounded-full border border-current/20 bg-slate-950/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider">
        <span>Stage {data.stageNumber}</span>
        <span className="opacity-60">•</span>
        <span>{data.title}</span>
      </div>
    </div>
  );
};
