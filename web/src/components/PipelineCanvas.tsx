import React, { useEffect, useMemo, useRef } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  BackgroundVariant,
  MarkerType,
  useNodesState,
  useEdgesState,
  useReactFlow,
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

// Absolute canvas coordinates (no parentId/extent clamping so React Flow v12 never drops nodes on update)
const STAGE_BOXES: Array<{
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  stageNumber: 1 | 2 | 3;
  title: string;
  accent: string;
}> = [
  {
    id: 'stage_1',
    x: 24,
    y: 24,
    width: 320,
    height: 432,
    stageNumber: 1,
    title: 'Story & Script Engine',
    accent: 'sky',
  },
  {
    id: 'stage_2',
    x: 404,
    y: 24,
    width: 952,
    height: 432,
    stageNumber: 2,
    title: '2D Animation, SEO & Approval',
    accent: 'violet',
  },
  {
    id: 'stage_3',
    x: 1416,
    y: 24,
    width: 320,
    height: 432,
    stageNumber: 3,
    title: 'Publish & Learn',
    accent: 'emerald',
  },
];

const NODE_POSITIONS: Record<PipelineNodeId, { x: number; y: number }> = {
  research_idea: { x: 52, y: 92 },
  script_directing: { x: 52, y: 280 },

  tts_lipsync: { x: 432, y: 92 },
  remotion_render: { x: 748, y: 92 },
  vision_check: { x: 1064, y: 92 },
  title_description: { x: 590, y: 280 },
  telegram_approval: { x: 906, y: 280 },

  youtube_post: { x: 1444, y: 92 },
  analytics_lessons: { x: 1444, y: 280 },
};

const PipelineCanvasInner: React.FC<PipelineCanvasProps> = ({
  nodesSnapshot,
  selectedNodeId,
  onSelectNode,
}) => {
  const { fitView } = useReactFlow();
  const initialFitDoneRef = useRef(false);

  const computedNodes = useMemo<Array<StageGroupNodeType | PipelineStageNodeType>>(() => {
    const groups: StageGroupNodeType[] = STAGE_BOXES.map((box) => ({
      id: box.id,
      type: 'stageGroup',
      position: { x: box.x, y: box.y },
      width: box.width,
      height: box.height,
      style: { width: box.width, height: box.height, pointerEvents: 'none' },
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: -1,
      data: {
        stageNumber: box.stageNumber,
        title: box.title,
        accent: box.accent,
      },
    }));

    const stageNodes: PipelineStageNodeType[] = nodesSnapshot.map((snap) => {
      const pos = NODE_POSITIONS[snap.node_id];
      return {
        id: snap.node_id,
        type: 'pipelineNode',
        position: { x: pos.x, y: pos.y },
        width: 264,
        zIndex: 2,
        draggable: false,
        data: {
          snapshot: snap,
          selected: selectedNodeId === snap.node_id,
        },
      };
    });

    return [...groups, ...stageNodes];
  }, [nodesSnapshot, selectedNodeId]);

  const computedEdges = useMemo<Edge[]>(() => {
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
      zIndex: 1,
      style: {
        stroke: color,
        strokeWidth: 2,
        strokeDasharray: dashed ? '6 4' : undefined,
      },
      labelStyle: { fill: '#cbd5e1', fontSize: 10.5, fontWeight: 600 },
      labelBgStyle: { fill: '#0d1322', fillOpacity: 0.92 },
      labelBgPadding: [6, 3],
      labelBgBorderRadius: 4,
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

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(computedNodes as Node[]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(computedEdges);

  useEffect(() => {
    setNodes(computedNodes as Node[]);
    if (!initialFitDoneRef.current && nodesSnapshot.length > 0) {
      initialFitDoneRef.current = true;
      requestAnimationFrame(() => {
        void fitView({ padding: 0.12, duration: 200 });
      });
    }
  }, [computedNodes, nodesSnapshot.length, setNodes, fitView]);

  useEffect(() => {
    setEdges(computedEdges);
  }, [computedEdges, setEdges]);

  return (
    <div className="relative h-full w-full bg-[#090d16]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.12 }}
        minZoom={0.35}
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
          gap={24}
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

export const PipelineCanvas: React.FC<PipelineCanvasProps> = (props) => (
  <ReactFlowProvider>
    <PipelineCanvasInner {...props} />
  </ReactFlowProvider>
);
