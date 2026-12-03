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
  { badge: string; border: string; icon: React.ReactNode; label: string }
> = {
  idle: {
    badge: 'bg-slate-800 text-slate-400 border-slate-700',
    border: 'border-slate-700/80',
    icon: <CircleDashed className="h-3 w-3" />,
    label: 'Idle',
  },
  queued: {
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    border: 'border-sky-500/50',
    icon: <Clock className="h-3 w-3" />,
    label: 'Queued',
  },
  running: {
    badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40',
    border: 'border-indigo-400 shadow-[0_0_20px_rgba(99,102,241,0.25)]',
    icon: <Loader2 className="h-3 w-3 animate-spin" />,
    label: 'Running',
  },
  waiting_approval: {
    badge: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
    border: 'border-amber-400/80 shadow-[0_0_18px_rgba(251,191,36,0.18)]',
    icon: <Clock className="h-3 w-3" />,
    label: 'Approval',
  },
  completed: {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    border: 'border-emerald-500/60',
    icon: <CheckCircle2 className="h-3 w-3" />,
    label: 'Done',
  },
  needs_revision: {
    badge: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    border: 'border-orange-500/70',
    icon: <AlertTriangle className="h-3 w-3" />,
    label: 'Revise',
  },
  failed: {
    badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    border: 'border-rose-500/80',
    icon: <AlertTriangle className="h-3 w-3" />,
    label: 'Failed',
  },
};

export const StageNode: React.FC<NodeProps<PipelineStageNodeType>> = ({ data }) => {
  const { snapshot, selected } = data;
  const st = STATUS_STYLE[snapshot.status];

  return (
    <div
      className={`w-[242px] rounded-xl border bg-[#111827]/95 p-3 shadow-lg backdrop-blur transition ${
        st.border
      } ${selected ? 'ring-2 ring-indigo-400/80' : 'hover:border-slate-500'}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-indigo-400"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800/90 ring-1 ring-slate-700/80">
            {NODE_ICONS[snapshot.node_id]}
          </div>
          <div>
            <div className="text-xs font-semibold leading-tight text-slate-100">
              {snapshot.label}
            </div>
            <div className="text-[10px] leading-tight text-slate-400">
              {snapshot.subtitle}
            </div>
          </div>
        </div>
      </div>

      <p className="mt-2.5 line-clamp-2 min-h-[28px] text-[11px] leading-snug text-slate-300/90">
        {snapshot.summary}
      </p>

      <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/80 pt-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${st.badge}`}
        >
          {st.icon}
          <span>{st.label}</span>
        </span>
        <span className="text-[10px] text-slate-500">Attempt #{snapshot.attempt}</span>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-indigo-400"
      />
    </div>
  );
};
