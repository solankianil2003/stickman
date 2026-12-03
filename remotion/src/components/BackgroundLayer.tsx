import React from 'react';
import type { BackgroundId } from '@stickman/shared';

interface BackgroundLayerProps {
  background: BackgroundId;
}

export const BackgroundLayer: React.FC<BackgroundLayerProps> = ({ background }) => {
  if (background === 'office_desk') {
    return (
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        {/* Soft warm office walls */}
        <rect width={1080} height={1380} fill="#F5F3EE" />
        {/* Panoramic window with soft city skyline */}
        <rect x={90} y={240} width={900} height={740} fill="#E0F2FE" stroke="#334155" strokeWidth={5} />
        {/* Skyline buildings */}
        <rect x={120} y={560} width={110} height={420} fill="#CBD5E1" />
        <rect x={250} y={480} width={140} height={500} fill="#94A3B8" opacity={0.55} />
        <rect x={420} y={610} width={120} height={370} fill="#CBD5E1" />
        <rect x={570} y={450} width={150} height={530} fill="#94A3B8" opacity={0.5} />
        <rect x={750} y={540} width={110} height={440} fill="#CBD5E1" />
        <rect x={880} y={620} width={90} height={360} fill="#94A3B8" opacity={0.45} />
        {/* Window mullions */}
        <line x1={390} y1={240} x2={390} y2={980} stroke="#475569" strokeWidth={6} />
        <line x1={690} y1={240} x2={690} y2={980} stroke="#475569" strokeWidth={6} />
        {/* Window blinds at top */}
        <rect x={90} y={240} width={900} height={110} fill="#E2E8F0" stroke="#475569" strokeWidth={4} />
        <line x1={90} y1={275} x2={990} y2={275} stroke="#94A3B8" strokeWidth={3} />
        <line x1={90} y1={310} x2={990} y2={310} stroke="#94A3B8" strokeWidth={3} />
        {/* Floor */}
        <rect x={0} y={1380} width={1080} height={540} fill="#D6D3CD" />
        <rect x={0} y={1360} width={1080} height={22} fill="#B8B2A6" />
        {/* Ergonomic rolling office chair behind desk */}
        <rect x={450} y={840} width={220} height={290} rx={36} fill="#64748B" stroke="#1E293B" strokeWidth={5} />
        <rect x={478} y={868} width={164} height={235} rx={24} fill="#475569" />
        <line x1={560} y1={1130} x2={560} y2={1370} stroke="#1E293B" strokeWidth={12} />
        <path d="M 460 1370 L 660 1370" stroke="#1E293B" strokeWidth={10} strokeLinecap="round" />
        <circle cx={465} cy={1382} r={12} fill="#1E293B" />
        <circle cx={655} cy={1382} r={12} fill="#1E293B" />
      </svg>
    );
  }

  if (background === 'living_room_sofa') {
    return (
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        {/* Warm cream apartment wall */}
        <rect width={1080} height={1340} fill="#FAF7F0" />
        {/* Kitchen pass-through backdrop */}
        <rect x={140} y={240} width={880} height={680} fill="#F1EFEA" stroke="#334155" strokeWidth={4} />
        {/* Upper cabinets */}
        <rect x={420} y={240} width={300} height={180} fill="#D6B892" stroke="#334155" strokeWidth={4} />
        <line x1={570} y1={240} x2={570} y2={420} stroke="#334155" strokeWidth={4} />
        <line x1={552} y1={350} x2={552} y2={382} stroke="#475569" strokeWidth={4} strokeLinecap="round" />
        <line x1={588} y1={350} x2={588} y2={382} stroke="#475569" strokeWidth={4} strokeLinecap="round" />
        <rect x={760} y={240} width={220} height={180} fill="#D6B892" stroke="#334155" strokeWidth={4} />
        <line x1={782} y1={350} x2={782} y2={382} stroke="#475569" strokeWidth={4} strokeLinecap="round" />
        {/* Fridge */}
        <rect x={440} y={440} width={240} height={460} fill="#FFFFFF" stroke="#334155" strokeWidth={4} />
        <line x1={440} y1={590} x2={680} y2={590} stroke="#CBD5E1" strokeWidth={3} />
        <line x1={462} y1={505} x2={462} y2={565} stroke="#64748B" strokeWidth={5} strokeLinecap="round" />
        <line x1={462} y1={630} x2={462} y2={715} stroke="#64748B" strokeWidth={5} strokeLinecap="round" />
        {/* Counter */}
        <rect x={120} y={760} width={920} height={30} fill="#B8926A" stroke="#334155" strokeWidth={4} />
        <rect x={140} y={790} width={880} height={140} fill="#E7E2D8" stroke="#334155" strokeWidth={4} />
        {/* Bottles / mug decor on counter */}
        <rect x={220} y={675} width={26} height={85} rx={6} fill="#84CC16" stroke="#334155" strokeWidth={3} />
        <rect x={265} y={695} width={24} height={65} rx={6} fill="#16A34A" stroke="#334155" strokeWidth={3} />
        {/* Framed picture on left */}
        <rect x={-10} y={470} width={85} height={190} rx={4} fill="#FEF3C7" stroke="#78350F" strokeWidth={5} />
        <circle cx={38} cy={535} r={18} fill="#F59E0B" opacity={0.75} />
        <path d="M -5 645 L 25 585 L 55 645 Z" fill="#84CC16" opacity={0.75} />
        {/* Pendant light */}
        <line x1={540} y1={0} x2={540} y2={150} stroke="#1E293B" strokeWidth={5} />
        <path d="M 495 190 Q 540 135 585 190 Z" fill="#F8FAFC" stroke="#1E293B" strokeWidth={4} />
        {/* Plush cream sofa */}
        <rect x={80} y={960} width={920} height={310} rx={42} fill="#F5F0E6" stroke="#1E293B" strokeWidth={5} />
        <rect x={110} y={1135} width={860} height={150} rx={24} fill="#EAE2D3" stroke="#1E293B" strokeWidth={4} />
        {/* Throw pillows */}
        <rect
          x={135}
          y={1010}
          width={130}
          height={130}
          rx={18}
          transform="rotate(-8 200 1075)"
          fill="#E2C2A4"
          stroke="#1E293B"
          strokeWidth={4}
        />
        <rect
          x={220}
          y={1035}
          width={145}
          height={120}
          rx={18}
          transform="rotate(6 290 1095)"
          fill="#93C5FD"
          stroke="#1E293B"
          strokeWidth={4}
        />
        {/* Floor & pastel rug */}
        <rect x={0} y={1340} width={1080} height={580} fill="#E5E0D5" />
        <rect x={60} y={1395} width={960} height={240} rx={18} fill="#BAE6FD" stroke="#64748B" strokeWidth={3} />
      </svg>
    );
  }

  if (background === 'reception_counter') {
    return (
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        {/* Warm marble lobby wall matching video_1 */}
        <rect width={1080} height={1360} fill="#F5F1E8" />
        {/* Subtle vertical paneling */}
        <rect x={200} y={0} width={340} height={1120} fill="#FAF7F0" stroke="#D6CFC2" strokeWidth={3} />
        <rect x={540} y={0} width={340} height={1120} fill="#F3EFE6" stroke="#D6CFC2" strokeWidth={3} />
        <rect x={880} y={0} width={200} height={1120} fill="#8FA89B" opacity={0.35} />
        {/* Marble vein accents */}
        <path d="M 220 420 Q 380 480 510 410" stroke="#D6CFC2" strokeWidth={3} fill="none" />
        <path d="M 570 590 Q 700 660 850 610" stroke="#D6CFC2" strokeWidth={3} fill="none" />
        {/* Brass table lamp on right side of counter */}
        <rect x={855} y={760} width={115} height={145} rx={8} fill="#FEF9C3" stroke="#78350F" strokeWidth={4} />
        <rect x={900} y={905} width={25} height={150} fill="#B45309" stroke="#334155" strokeWidth={3} />
        <rect x={870} y={1045} width={85} height={18} rx={4} fill="#92400E" stroke="#334155" strokeWidth={3} />
        {/* Polished lobby floor */}
        <rect x={0} y={1360} width={1080} height={560} fill="#EFECE4" />
        <line x1={0} y1={1540} x2={1080} y2={1640} stroke="#D6CFC2" strokeWidth={4} />
      </svg>
    );
  }

  // hallway
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920">
      <rect width={1080} height={1340} fill="#F4F1EA" />
      <polygon points="0,0 170,300 170,1340 0,1520" fill="#E7E2D8" stroke="#94A3B8" strokeWidth={3} />
      <polygon points="1080,0 910,300 910,1340 1080,1520" fill="#E7E2D8" stroke="#94A3B8" strokeWidth={3} />
      {/* Warm doors */}
      <rect x={235} y={540} width={225} height={800} rx={6} fill="#9A6B4C" stroke="#1E293B" strokeWidth={5} />
      <rect x={265} y={600} width={165} height={240} rx={4} fill="#865B3F" stroke="#1E293B" strokeWidth={3} />
      <circle cx={426} cy={975} r={11} fill="#FBBF24" stroke="#1E293B" strokeWidth={3} />

      <rect x={620} y={540} width={225} height={800} rx={6} fill="#9A6B4C" stroke="#1E293B" strokeWidth={5} />
      <rect x={650} y={600} width={165} height={240} rx={4} fill="#865B3F" stroke="#1E293B" strokeWidth={3} />
      <circle cx={654} cy={975} r={11} fill="#FBBF24" stroke="#1E293B" strokeWidth={3} />

      {/* Wall sconce & corner potted plant (clear of center character) */}
      <rect x={515} y={520} width={50} height={75} rx={10} fill="#FEF3C7" stroke="#334155" strokeWidth={4} />
      <rect x={90} y={1210} width={96} height={135} rx={10} fill="#B45309" stroke="#1E293B" strokeWidth={4} />
      <ellipse cx={138} cy={1155} rx={42} ry={64} fill="#16A34A" stroke="#1E293B" strokeWidth={4} />

      <rect x={0} y={1340} width={1080} height={580} fill="#D6D3CD" />
      <polygon points="220,1340 860,1340 1000,1920 80,1920" fill="#94A3B8" opacity={0.55} />
    </svg>
  );
};

export const ForegroundFurniture: React.FC<{ background: BackgroundId }> = ({ background }) => {
  if (background === 'reception_counter') {
    return (
      <svg
        width={1080}
        height={1920}
        viewBox="0 0 1080 1920"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        {/* Sleek monitor on counter */}
        <rect x={410} y={1025} width={160} height={46} rx={4} fill="#475569" stroke="#1E293B" strokeWidth={4} />
        {/* Counter top */}
        <rect x={0} y={1068} width={1080} height={28} fill="#CBD5E1" stroke="#1E293B" strokeWidth={4} />
        {/* Cream paneled counter front */}
        <rect x={0} y={1096} width={1080} height={264} fill="#F5F1E8" stroke="#1E293B" strokeWidth={4} />
        <rect x={40} y={1130} width={440} height={190} rx={6} fill="#FAF7F0" stroke="#C2B59B" strokeWidth={4} />
        <rect x={520} y={1130} width={520} height={190} rx={6} fill="#FAF7F0" stroke="#C2B59B" strokeWidth={4} />
        <rect x={0} y={1340} width={1080} height={22} fill="#785A3C" />
      </svg>
    );
  }

  if (background === 'office_desk') {
    return (
      <svg
        width={1080}
        height={1920}
        viewBox="0 0 1080 1920"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        {/* Left side desktop monitor */}
        <polygon points="0,785 260,835 260,1045 0,1070" fill="#64748B" stroke="#1E293B" strokeWidth={5} />
        <rect x={75} y={1050} width={80} height={40} fill="#334155" stroke="#1E293B" strokeWidth={4} />
        {/* Wood desk front */}
        <rect x={0} y={1085} width={1080} height={36} fill="#A16244" stroke="#1E293B" strokeWidth={5} />
        <rect x={0} y={1121} width={1080} height={280} fill="#8C5339" stroke="#1E293B" strokeWidth={5} />
        <rect x={180} y={1155} width={720} height={210} rx={4} fill="#7B4730" stroke="#451A03" strokeWidth={3} />
      </svg>
    );
  }

  return null;
};
