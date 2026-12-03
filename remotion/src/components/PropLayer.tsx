import React from 'react';
import type { PropId } from '@stickman/shared';

export interface PropAssetDefinition {
  id: Exclude<PropId, 'none'>;
  defaultAnchor: { dx: number; dy: number; rot: number };
  render: (label?: string) => React.ReactNode;
}

/**
 * Modular prop asset registry (`phone`, `check_receipt`, `folder`, `coffee`).
 * Supports dynamic story-specific labels (e.g. `$1,500`, `FINE`, `LOG`)
 * while staying anchored to the character's right hand grip origin `(0, 0)`.
 */
export const PROP_ASSET_REGISTRY: Record<Exclude<PropId, 'none'>, PropAssetDefinition> = {
  phone: {
    id: 'phone',
    defaultAnchor: { dx: 2, dy: -4, rot: -16 },
    render: () => (
      <g transform="translate(-19, -54)">
        <rect
          x={0}
          y={0}
          width={38}
          height={68}
          rx={9}
          fill="#F97316"
          stroke="#111827"
          strokeWidth={3.2}
        />
        <rect
          x={4}
          y={4}
          width={30}
          height={60}
          rx={6}
          fill="none"
          stroke="#FED7AA"
          strokeWidth={1.2}
          opacity={0.5}
        />
        <rect
          x={5}
          y={5}
          width={15}
          height={16}
          rx={4}
          fill="#C2410C"
          stroke="#111827"
          strokeWidth={1.8}
        />
        <circle cx={9.5} cy={10} r={2.4} fill="#0F172A" />
        <circle cx={15} cy={15} r={2.4} fill="#0F172A" />
        <circle cx={15} cy={9.5} r={1.4} fill="#FEF3C7" />
      </g>
    ),
  },
  check_receipt: {
    id: 'check_receipt',
    defaultAnchor: { dx: 0, dy: -2, rot: -6 },
    render: (label) => {
      const displayLabel = (label || 'NOTICE').trim().slice(0, 10);
      const fontSize = displayLabel.length <= 5 ? 12.5 : displayLabel.length <= 7 ? 10.5 : 8.5;
      return (
        <g transform="translate(-4, -74)">
          <path
            d="M 0 0 L 58 0 L 58 76 L 49 69 L 40 76 L 30 69 L 20 76 L 10 69 L 0 76 Z"
            fill="#FFFFFF"
            stroke="#111827"
            strokeWidth={3}
            strokeLinejoin="round"
          />
          <rect x={8} y={8} width={22} height={4.5} rx={2} fill="#1E293B" opacity={0.75} />
          <line x1={8} y1={20} x2={50} y2={20} stroke="#94A3B8" strokeWidth={3} strokeLinecap="round" />
          <line x1={8} y1={30} x2={44} y2={30} stroke="#94A3B8" strokeWidth={2.8} strokeLinecap="round" />
          <line x1={8} y1={40} x2={47} y2={40} stroke="#94A3B8" strokeWidth={2.8} strokeLinecap="round" />
          <rect
            x={7}
            y={47}
            width={44}
            height={17}
            rx={4}
            fill="#FEE2E2"
            stroke="#EF4444"
            strokeWidth={2.2}
          />
          <text
            x={29}
            y={59.5}
            textAnchor="middle"
            fontSize={fontSize}
            fontWeight="900"
            fill="#B91C1C"
            fontFamily="system-ui, sans-serif"
          >
            {displayLabel}
          </text>
        </g>
      );
    },
  },
  folder: {
    id: 'folder',
    defaultAnchor: { dx: 0, dy: -2, rot: -4 },
    render: (label) => {
      const tabText = (label || 'FILE').trim().slice(0, 8);
      return (
        <g transform="translate(-2, -44)">
          <path
            d="M 0 9 L 22 9 L 28 0 L 68 0 L 68 52 L 0 52 Z"
            fill="#FBBF24"
            stroke="#111827"
            strokeWidth={3}
            strokeLinejoin="round"
          />
          <rect x={8} y={11} width={52} height={9} rx={1} fill="#FFFFFF" stroke="#CBD5E1" strokeWidth={1.2} />
          <rect
            x={2}
            y={16}
            width={64}
            height={36}
            rx={4}
            fill="#F59E0B"
            stroke="#111827"
            strokeWidth={2.6}
          />
          <rect x={16} y={27} width={36} height={14} rx={3} fill="#FEF3C7" stroke="#92400E" strokeWidth={1.4} />
          <text
            x={34}
            y={37}
            textAnchor="middle"
            fontSize={9}
            fontWeight="800"
            fill="#78350F"
            fontFamily="system-ui, sans-serif"
          >
            {tabText}
          </text>
        </g>
      );
    },
  },
  coffee: {
    id: 'coffee',
    defaultAnchor: { dx: 2, dy: -4, rot: 0 },
    render: () => (
      <g transform="translate(-17, -34)">
        <path
          d="M 4 13 L 32 13 L 28 54 L 8 54 Z"
          fill="#FFFFFF"
          stroke="#111827"
          strokeWidth={3}
          strokeLinejoin="round"
        />
        <path d="M 6 25 L 30 25 L 28.5 41 L 7.5 41 Z" fill="#D97706" stroke="#111827" strokeWidth={1.5} />
        <rect
          x={1}
          y={5}
          width={34}
          height={9}
          rx={4}
          fill="#334155"
          stroke="#111827"
          strokeWidth={2.5}
        />
        <path
          d="M 13 -2 Q 10 -10 15 -16"
          stroke="#94A3B8"
          strokeWidth={2.4}
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M 23 -2 Q 20 -10 25 -16"
          stroke="#94A3B8"
          strokeWidth={2.4}
          fill="none"
          strokeLinecap="round"
        />
      </g>
    ),
  },
};

interface PropLayerProps {
  prop: PropId;
  propLabel?: string;
  x: number;
  y: number;
  rotation?: number;
  facing?: 1 | -1;
}

export const PropLayer: React.FC<PropLayerProps> = ({
  prop,
  propLabel,
  x,
  y,
  rotation = 0,
  facing = 1,
}) => {
  if (prop === 'none') return null;
  const asset = PROP_ASSET_REGISTRY[prop];
  if (!asset) return null;

  return (
    <g transform={`translate(${x}, ${y}) rotate(${rotation}) scale(${facing}, 1)`}>
      {asset.render(propLabel)}
    </g>
  );
};
