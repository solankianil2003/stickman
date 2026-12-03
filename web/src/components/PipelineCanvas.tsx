import React, { useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  BackgroundVariant,
  MarkerType,
  type Edge,
  type Node,
} from '@xyflow/react';
import type { NodeStateSnapshot, PipelineNodeId } from '@stickman/shared';
import { StageGroupNode, type StageGroupNodeType } from './StageGroupNode';
import { StageNode, type PipelineStageNodeType } from './StageNode';

interface PipelineCanvasProps {
  nodesSnapshot: NodeStateSnapshot[];
  selectedNodeId: PipelineNodeId | null;
  onSelectNode: (nodeId: PipelineNodeId) => void;
}

const nodeTypes = {
  stageGroup: StageGroupNode,
  pipelineNode: StageNode,
};

const NODE_POSITIONS: Record<PipelineNodeId, { x: number; y: number; parentId: string }> = {
  research_idea: { x: 24, y: 58, parentId: 'stage_1' },
  script_directing: { x: 24, y: 208, parentId: 'stage_1' },

  tts_lipsync: { x: 24, y: 58, parentId: 'stage_2' },
  remotion_render: { x: 300, y: 58, parentId: 'stage_2' },
  vision_check: { x: 576, y: 58, parentId: 'stage_2' },
  title_description: { x: 162, y: 208, parentId: 'stage_2' },
  telegram_approval: { x: 454, y: 208, parentId: 'stage_2' },

  youtube_post: { x: 24, y: 58, parentId: 'stage_3' },
  analytics_lessons: { x: 24, y: 208, parentId: 'stage_3' },
};

export const PipelineCanvas: React.FC<PipelineCanvasProps> = ({
  nodesSnapshot,
  selectedNodeId,
  onSelectNode,
}) => {
  const flowNodes = useMemo<Array<StageGroupNodeType | PipelineStageNodeType>>(() => {
    const groups: StageGroupNodeType[] = [
      {
        id: 'stage_1',
        type: 'stageGroup',
        position: { x: 20, y: 24 },
        style: { width: 292, height: 356 },
        draggable: false,
        selectable: false,
        data: {
          stageNumber: 1,
          title: 'Story & Script Engine',
          accent: 'sky',
        },
      },
      {
        id: 'stage_2',
        type: 'stageGroup',
        position: { x: 344, y: 24 },
        style: { width: 842, height: 356 },
        draggable: false,
        selectable: false,
        data: {
          stageNumber: 2,
          title: '2D Animation, Lip-Sync & Approval',
          accent: 'violet',
        },
      },
      {
        id: 'stage_3',
        type: 'stageGroup',
        position: { x: 1218, y: 24 },
        style: { width: 292, height: 356 },
        draggable: false,
        selectable: false,
        data: {
          stageNumber: 3,
          title: 'Publish & Learn',
          accent: 'emerald',
        },
      },
    ];

    const stageNodes: PipelineStageNodeType[] = nodesSnapshot.map((snap) => {
      const pos = NODE_POSITIONS[snap.node_id];
      return {
        id: snap.node_id,
        type: 'pipelineNode',
        parentId: pos.parentId,
        extent: 'parent',
        position: { x: pos.x, y: pos.y },
        data: {
          snapshot: snap,
          selected: selectedNodeId === snap.node_id,
        },
      };
    });

    return [...groups, ...stageNodes];
  }, [nodesSnapshot, selectedNodeId]);

  const edges = useMemo<Edge[]>(() => {
    const activeIds = new Set(
      nodesSnapshot
        .filter((n) => n.status === 'running' || n.status === 'queued')
        .map((n) => n.node_id)
    );

    const makeEdge = (
      id: string,
      source: PipelineNodeId,
      target: PipelineNodeId,
      label?: string,
      dashed = false,
      color = '#6366f1'
    ): Edge => ({
      id,
      source,
      target,
      label,
      type: 'smoothstep',
      animated: activeIds.has(source) || activeIds.has(target),
      style: {
        stroke: color,
        strokeWidth: 2,
        strokeDasharray: dashed ? '6 4' : undefined,
      },
      labelStyle: { fill: '#94a3b8', fontSize: 10, fontWeight: 600 },
      labelBgStyle: { fill: '#0f172a', fillOpacity: 0.9 },
      markerEnd: { type: MarkerType.ArrowClosed, color },
    });

    return [
      makeEdge('e1', 'research_idea', 'script_directing'),
      makeEdge('e2', 'script_directing', 'tts_lipsync'),
      makeEdge('e3', 'tts_lipsync', 'remotion_render'),
      makeEdge('e4', 'remotion_render', 'vision_check'),
      makeEdge('e5', 'vision_check', 'title_description'),
      makeEdge('e6', 'title_description', 'telegram_approval'),
      makeEdge('e7', 'telegram_approval', 'youtube_post', 'Approve', false, '#10b981'),
      makeEdge('e8', 'youtube_post', 'analytics_lessons'),
      makeEdge(
        'e_deny_loop',
        'telegram_approval',
        'script_directing',
        'Deny & Improve',
        true,
        '#f59e0b'
      ),
      makeEdge(
        'e_lesson_loop',
        'analytics_lessons',
        'research_idea',
        'Hit / Flop Lessons',
        true,
        '#34d399'
      ),
    ];
  }, [nodesSnapshot]);

  return (
    <div className="relative h-full w-full bg-[#090d16]">
      <ReactFlow
        nodes={flowNodes as Node[]}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.12 }}
        minZoom={0.45}
        maxZoom={1.6}
        onNodeClick={(_evt, node) => {
          if (node.type === 'pipelineNode') {
            onSelectNode(node.id as PipelineNodeId);
          }
        }}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.2}
          color="#1e293b"
        />
        <Controls />
        <MiniMap
          nodeColor={(n) => {
            if (n.type === 'stageGroup') return '#1e293b';
            return '#4f46e5';
          }}
          maskColor="rgba(9, 13, 22, 0.72)"
        />
      </ReactFlow>
    </div>
  );
};
