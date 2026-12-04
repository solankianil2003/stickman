import React from 'react';
import type { PropId } from '@stickman/shared';

export interface PropAssetDefinition {
  id: Exclude<PropId, 'none'>;
  defaultAnchor: { dx: number; dy: number; rot: number };
  render: (label?: string, frame?: number, isRinging?: boolean) => React.ReactNode;
}

export const PROP_ASSET_REGISTRY: Record<Exclude<PropId, 'none'>, PropAssetDefinition> = {
  phone: {
    id: 'phone',
    defaultAnchor: { dx: 2, dy: -4, rot: -14 },
    render: (_label, frame = 0, isRinging = false) => {
      const vibX = isRinging ? Math.sin(frame * 1.9) * 3.2 : 0;
      const vibRot = isRinging ? Math.sin(frame * 1.5) * 6 : 0;
      const pulse = isRinging ? 0.45 + 0.55 * Math.abs(Math.sin(frame * 0.45)) : 0;

      return (
        <g transform={`translate(${vibX}, 0) rotate(${vibRot}) translate(-19, -54)`}>
          {isRinging && (
            <g stroke="#111827" strokeWidth={3} fill="none" strokeLinecap="round" opacity={pulse}>
              <path d="M -8 12 Q -17 30 -8 48" />
              <path d="M -16 6 Q -28 30 -16 54" />
              <path d="M 46 12 Q 55 30 46 48" />
              <path d="M 54 6 Q 66 30 54 54" />
            </g>
          )}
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
            opacity={0.55}
          />
          <rect
            x={5}
            y={5}
            width={16}
            height={17}
            rx={4.5}
            fill="#C2410C"
            stroke="#111827"
            strokeWidth={1.8}
          />
          <circle cx={9.5} cy={10} r={2.5} fill="#0F172A" />
          <circle cx={16} cy={16} r={2.5} fill="#0F172A" />
          <circle cx={16} cy={9.5} r={1.5} fill="#FEF3C7" />
        </g>
      );
    },
  },
  check_receipt: {
    id: 'check_receipt',
    defaultAnchor: { dx: 0, dy: -2, rot: -10 },
    render: (label) => {
      const displayLabel = (label || '').trim().slice(0, 10);
      const hasExplicitDollar = /^\$|[0-9]/.test(displayLabel);
      return (
        <g transform="translate(-4, -72)">
          <path
            d="M 0 0 L 54 0 L 54 74 L 45 68 L 36 74 L 27 68 L 18 74 L 9 68 L 0 74 Z"
            fill="#FFFFFF"
            stroke="#111827"
            strokeWidth={2.9}
            strokeLinejoin="round"
          />
          <line x1={8} y1={11} x2={46} y2={11} stroke="#475569" strokeWidth={2.6} strokeLinecap="round" />
          <line x1={8} y1={21} x2={46} y2={21} stroke="#94A3B8" strokeWidth={2.4} strokeLinecap="round" />
          <line x1={8} y1={31} x2={41} y2={31} stroke="#94A3B8" strokeWidth={2.4} strokeLinecap="round" />
          <line x1={8} y1={41} x2={45} y2={41} stroke="#94A3B8" strokeWidth={2.4} strokeLinecap="round" />
          {hasExplicitDollar ? (
            <>
              <rect
                x={6}
                y={48}
                width={42}
                height={16}
                rx={3.5}
                fill="#FEE2E2"
                stroke="#EF4444"
                strokeWidth={1.8}
              />
              <text
                x={27}
                y={59.5}
                textAnchor="middle"
                fontSize={displayLabel.length <= 5 ? 11.5 : 9}
                fontWeight="900"
                fill="#B91C1C"
                fontFamily="system-ui, sans-serif"
              >
                {displayLabel}
              </text>
            </>
          ) : (
            <>
              <line x1={8} y1={51} x2={43} y2={51} stroke="#94A3B8" strokeWidth={2.4} strokeLinecap="round" />
              <line x1={8} y1={60} x2={34} y2={60} stroke="#CBD5E1" strokeWidth={2.4} strokeLinecap="round" />
            </>
          )}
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
            strokeWidth={2.8}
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
            strokeWidth={2.5}
          />
          <rect x={16} y={27} width={36} height={14} rx={3} fill="#FEF3C7" stroke="#92400E" strokeWidth={1.3} />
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
          strokeWidth={2.8}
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
          strokeWidth={2.4}
        />
        <path
          d="M 13 -2 Q 10 -10 15 -16"
          stroke="#94A3B8"
          strokeWidth={2.2}
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M 23 -2 Q 20 -10 25 -16"
          stroke="#94A3B8"
          strokeWidth={2.2}
          fill="none"
          strokeLinecap="round"
        />
      </g>
    ),
  },
  laptop: {
    id: 'laptop',
    defaultAnchor: { dx: 12, dy: -6, rot: -4 },
    render: () => (
      <g transform="translate(-14, -44)">
        <rect x={8} y={0} width={66} height={42} rx={5} fill="#CBD5E1" stroke="#111827" strokeWidth={2.8} />
        <rect x={13} y={5} width={56} height={32} rx={2} fill="#38BDF8" stroke="#1E293B" strokeWidth={1.6} />
        <circle cx={41} cy={2.8} r={1.3} fill="#0F172A" />
        <polygon points="4,42 78,42 86,52 -4,52" fill="#94A3B8" stroke="#111827" strokeWidth={2.6} strokeLinejoin="round" />
      </g>
    ),
  },
  clipboard: {
    id: 'clipboard',
    defaultAnchor: { dx: 0, dy: -4, rot: -8 },
    render: (label) => {
      const txt = (label || 'CHECK').trim().slice(0, 7);
      return (
        <g transform="translate(-8, -68)">
          <rect x={0} y={8} width={54} height={68} rx={6} fill="#B45309" stroke="#111827" strokeWidth={2.8} />
          <rect x={6} y={15} width={42} height={54} rx={2} fill="#FFFFFF" stroke="#111827" strokeWidth={1.8} />
          <rect x={16} y={2} width={22} height={12} rx={3} fill="#94A3B8" stroke="#111827" strokeWidth={2.4} />
          <path d="M 11 26 L 15 30 L 21 23" fill="none" stroke="#16A34A" strokeWidth={2.4} strokeLinecap="round" />
          <line x1={25} y1={27} x2={42} y2={27} stroke="#475569" strokeWidth={2.3} strokeLinecap="round" />
          <path d="M 11 38 L 15 42 L 21 35" fill="none" stroke="#16A34A" strokeWidth={2.4} strokeLinecap="round" />
          <line x1={25} y1={39} x2={42} y2={39} stroke="#475569" strokeWidth={2.3} strokeLinecap="round" />
          <rect x={11} y={49} width={32} height={14} rx={3} fill="#FEF3C7" stroke="#D97706" strokeWidth={1.4} />
          <text x={27} y={59} textAnchor="middle" fontSize={8.5} fontWeight="900" fill="#92400E" fontFamily="system-ui, sans-serif">
            {txt}
          </text>
        </g>
      );
    },
  },
  keys: {
    id: 'keys',
    defaultAnchor: { dx: 4, dy: 4, rot: 14 },
    render: () => (
      <g transform="translate(-14, -18)">
        <circle cx={14} cy={14} r={11} fill="none" stroke="#475569" strokeWidth={3.6} />
        <rect x={2} y={22} width={16} height={24} rx={4} fill="#1E293B" stroke="#111827" strokeWidth={2.2} />
        <circle cx={10} cy={30} r={2.2} fill="#EF4444" />
        <g transform="translate(18, 16) rotate(22)">
          <circle cx={8} cy={8} r={7} fill="#FBBF24" stroke="#111827" strokeWidth={2.2} />
          <rect x={13} y={6} width={22} height={5} rx={1.5} fill="#FBBF24" stroke="#111827" strokeWidth={2} />
          <path d="M 24 11 L 24 16 M 30 11 L 30 15" stroke="#111827" strokeWidth={2.2} />
        </g>
      </g>
    ),
  },
  credit_card: {
    id: 'credit_card',
    defaultAnchor: { dx: 2, dy: -6, rot: -12 },
    render: () => (
      <g transform="translate(-4, -36)">
        <rect x={0} y={0} width={58} height={36} rx={5} fill="#1D4ED8" stroke="#111827" strokeWidth={2.8} />
        <rect x={0} y={8} width={58} height={7} fill="#1E293B" />
        <rect x={8} y={19} width={12} height={9} rx={2} fill="#FBBF24" stroke="#111827" strokeWidth={1.4} />
        <line x1={26} y1={24} x2={50} y2={24} stroke="#93C5FD" strokeWidth={2.4} strokeLinecap="round" />
      </g>
    ),
  },
  camera_tablet: {
    id: 'camera_tablet',
    defaultAnchor: { dx: 0, dy: -6, rot: -6 },
    render: (label) => (
      <g transform="translate(-6, -58)">
        <rect x={0} y={0} width={68} height={52} rx={6} fill="#1E293B" stroke="#111827" strokeWidth={2.8} />
        <rect x={5} y={5} width={58} height={42} rx={3} fill="#0F172A" />
        <rect x={9} y={9} width={50} height={34} fill="#334155" />
        <circle cx={15} cy={15} r={3.5} fill="#EF4444" />
        <text x={22} y={18} fontSize={8} fontWeight="900" fill="#F8FAFC" fontFamily="monospace">
          {label || 'CAM 01'}
        </text>
        <circle cx={38} cy={29} r={6} fill="#94A3B8" />
        <path d="M 30 42 Q 38 34 46 42" fill="#94A3B8" />
      </g>
    ),
  },
  envelope: {
    id: 'envelope',
    defaultAnchor: { dx: 0, dy: -4, rot: -8 },
    render: (label) => (
      <g transform="translate(-4, -40)">
        <rect x={0} y={0} width={62} height={42} rx={3} fill="#FEF3C7" stroke="#111827" strokeWidth={2.8} />
        <path d="M 0 2 L 31 24 L 62 2" fill="none" stroke="#111827" strokeWidth={2.6} strokeLinejoin="round" />
        <circle cx={31} cy={23} r={7} fill="#DC2626" stroke="#111827" strokeWidth={2} />
        {label && (
          <text x={31} y={37} textAnchor="middle" fontSize={7.5} fontWeight="900" fill="#991B1B" fontFamily="system-ui, sans-serif">
            {label.slice(0, 8)}
          </text>
        )}
      </g>
    ),
  },
  package_box: {
    id: 'package_box',
    defaultAnchor: { dx: 8, dy: -8, rot: -3 },
    render: () => (
      <g transform="translate(-14, -48)">
        <rect x={0} y={8} width={62} height={48} rx={4} fill="#D97706" stroke="#111827" strokeWidth={2.8} />
        <rect x={24} y={8} width={14} height={48} fill="#FCD34D" opacity={0.75} />
        <rect x={8} y={24} width={22} height={16} rx={2} fill="#FFFFFF" stroke="#111827" strokeWidth={1.6} />
        <line x1={12} y1={29} x2={26} y2={29} stroke="#475569" strokeWidth={2} />
        <line x1={12} y1={34} x2={24} y2={34} stroke="#94A3B8" strokeWidth={2} />
      </g>
    ),
  },
  bag: {
    id: 'bag',
    defaultAnchor: { dx: 4, dy: 8, rot: 4 },
    render: () => (
      <g transform="translate(-20, -4)">
        <path d="M 10 10 Q 22 -8 34 10" fill="none" stroke="#111827" strokeWidth={3.2} />
        <polygon points="4,10 40,10 44,56 0,56" fill="#C28E5C" stroke="#111827" strokeWidth={2.8} strokeLinejoin="round" />
        <rect x={12} y={26} width={20} height={14} rx={2} fill="#FEF3C7" stroke="#78350F" strokeWidth={1.4} />
      </g>
    ),
  },
  id_card: {
    id: 'id_card',
    defaultAnchor: { dx: 2, dy: -4, rot: -10 },
    render: (label) => (
      <g transform="translate(-4, -38)">
        <rect x={0} y={0} width={58} height={38} rx={5} fill="#FFFFFF" stroke="#111827" strokeWidth={2.8} />
        <rect x={0} y={0} width={58} height={10} rx={4} fill="#2563EB" />
        <rect x={7} y={14} width={14} height={17} rx={2} fill="#CBD5E1" stroke="#475569" strokeWidth={1.4} />
        <line x1={26} y1={18} x2={50} y2={18} stroke="#1E293B" strokeWidth={2.5} strokeLinecap="round" />
        <text x={38} y={29} textAnchor="middle" fontSize={7.5} fontWeight="800" fill="#2563EB" fontFamily="system-ui, sans-serif">
          {(label || 'VERIFIED').slice(0, 8)}
        </text>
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
  frame?: number;
  isRinging?: boolean;
}

export const PropLayer: React.FC<PropLayerProps> = ({
  prop,
  propLabel,
  x,
  y,
  rotation = 0,
  facing = 1,
  frame = 0,
  isRinging = false,
}) => {
  if (prop === 'none') return null;
  const asset = PROP_ASSET_REGISTRY[prop];
  if (!asset) return null;

  return (
    <g transform={`translate(${x}, ${y}) rotate(${rotation}) scale(${facing}, 1)`}>
      {asset.render(propLabel, frame, isRinging)}
    </g>
  );
};
