import React from 'react';
import type { Node, NodeProps } from '@xyflow/react';

export interface StageGroupData extends Record<string, unknown> {
  stageNumber: 1 | 2 | 3;
  title: string;
  accent: string;
}

export type StageGroupNodeType = Node<StageGroupData, 'stageGroup'>;

const ACCENT_MAP: Record<1 | 2 | 3, { frame: string; bar: string; label: string }> = {
  1: {
    frame: 'border-sky-500/20 bg-sky-950/[0.08]',
    bar: 'bg-sky-400',
    label: 'text-sky-300',
  },
  2: {
    frame: 'border-violet-500/20 bg-violet-950/[0.08]',
    bar: 'bg-violet-400',
    label: 'text-violet-300',
  },
  3: {
    frame: 'border-emerald-500/20 bg-emerald-950/[0.08]',
    bar: 'bg-emerald-400',
    label: 'text-emerald-300',
  },
};

export const StageGroupNode: React.FC<NodeProps<StageGroupNodeType>> = ({ data }) => {
  const tone = ACCENT_MAP[data.stageNumber];
  return (
    <div className={`h-full w-full rounded-2xl border p-5 ${tone.frame}`}>
      <div className="flex items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.08em]">
        <span className={`h-2 w-2 rounded-full ${tone.bar}`} />
        <span className={tone.label}>Stage {data.stageNumber}</span>
        <span className="text-slate-600">/</span>
        <span className="text-slate-300">{data.title}</span>
      </div>
    </div>
  );
};
