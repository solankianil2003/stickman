import React from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import {
  Sparkles,
  FileCode2,
  Mic,
  Film,
  Eye,
  Tag,
  Send,
  Youtube,
  TrendingUp,
  CheckCircle2,
  Clock,
  Loader2,
  AlertTriangle,
  CircleDashed,
} from 'lucide-react';
import type { NodeRunStatus, NodeStateSnapshot, PipelineNodeId } from '@stickman/shared';

export interface StageNodeData extends Record<string, unknown> {
  snapshot: NodeStateSnapshot;
  selected: boolean;
}

export type PipelineStageNodeType = Node<StageNodeData, 'pipelineNode'>;

const NODE_ICONS: Record<PipelineNodeId, React.ReactNode> = {
  research_idea: <Sparkles className="h-4 w-4 text-sky-400" />,
  script_directing: <FileCode2 className="h-4 w-4 text-sky-300" />,
  tts_lipsync: <Mic className="h-4 w-4 text-violet-400" />,
  remotion_render: <Film className="h-4 w-4 text-fuchsia-400" />,
  vision_check: <Eye className="h-4 w-4 text-indigo-400" />,
  title_description: <Tag className="h-4 w-4 text-purple-400" />,
  telegram_approval: <Send className="h-4 w-4 text-amber-400" />,
  youtube_post: <Youtube className="h-4 w-4 text-rose-400" />,
  analytics_lessons: <TrendingUp className="h-4 w-4 text-emerald-400" />,
};

const STATUS_STYLE: Record<
  NodeRunStatus,
  { text: string; border: string; icon: React.ReactNode; label: string }
> = {
  idle: {
    text: 'text-slate-400',
    border: 'border-slate-800',
    icon: <CircleDashed className="h-3.5 w-3.5 text-slate-500" />,
    label: 'Idle',
  },
  queued: {
    text: 'text-sky-300',
    border: 'border-sky-500/45',
    icon: <Clock className="h-3.5 w-3.5 text-sky-400" />,
    label: 'Queued',
  },
  running: {
    text: 'text-indigo-300',
    border: 'border-indigo-400 shadow-[0_0_24px_rgba(99,102,241,0.22)]',
    icon: <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />,
    label: 'Running',
  },
  waiting_approval: {
    text: 'text-amber-300',
    border: 'border-amber-400/70 shadow-[0_0_20px_rgba(251,191,36,0.16)]',
    icon: <Clock className="h-3.5 w-3.5 text-amber-400" />,
    label: 'Awaiting Approval',
  },
  completed: {
    text: 'text-emerald-300',
    border: 'border-emerald-500/50',
    icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />,
    label: 'Done',
  },
  needs_revision: {
    text: 'text-orange-300',
    border: 'border-orange-500/60',
    icon: <AlertTriangle className="h-3.5 w-3.5 text-orange-400" />,
    label: 'Revise',
  },
  failed: {
    text: 'text-rose-300',
    border: 'border-rose-500/75',
    icon: <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />,
    label: 'Failed',
  },
};

export const StageNode: React.FC<NodeProps<PipelineStageNodeType>> = ({ data }) => {
  const { snapshot, selected } = data;
  const st = STATUS_STYLE[snapshot.status];

  return (
    <div
      className={`w-[264px] rounded-xl border bg-[#111827]/95 p-4 shadow-lg backdrop-blur transition ${
        st.border
      } ${selected ? 'ring-2 ring-indigo-400/80' : 'hover:border-slate-600'}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-indigo-400"
      />

      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800/90 ring-1 ring-slate-700/70">
          {NODE_ICONS[snapshot.node_id]}
        </div>
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold leading-snug text-slate-100">
            {snapshot.label}
          </div>
          <div className="mt-0.5 truncate text-[11px] leading-snug text-slate-400">
            {snapshot.subtitle}
          </div>
        </div>
      </div>

      <p className="mt-3 line-clamp-2 min-h-[32px] text-[11.5px] leading-relaxed text-slate-300/90">
        {snapshot.summary}
      </p>

      <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5">
        <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap ${st.text}`}>
          {st.icon}
          <span>{st.label}</span>
        </span>
        <span className="tabular-nums text-[11px] text-slate-500">Attempt #{snapshot.attempt}</span>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-indigo-400"
      />
    </div>
  );
};
