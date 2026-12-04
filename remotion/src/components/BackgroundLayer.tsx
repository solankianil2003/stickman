import React from 'react';
import type { BackgroundId } from '@stickman/shared';

interface BackgroundLayerProps {
  background: BackgroundId;
}

export const BackgroundLayer: React.FC<BackgroundLayerProps> = ({ background }) => {
  if (background === 'office_desk') {
    return (
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        <defs>
          <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#DBEAFE" />
            <stop offset="100%" stopColor="#EFF6FF" />
          </linearGradient>
          <linearGradient id="officeWallGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F5F3EE" />
            <stop offset="100%" stopColor="#E6E1D6" />
          </linearGradient>
        </defs>

        {/* Warm office walls */}
        <rect width={1080} height={1440} fill="url(#officeWallGrad)" />

        {/* Panoramic city skyline window */}
        <rect x={0} y={245} width={1080} height={830} fill="url(#skyGrad)" />
        {/* Far hazy skyline buildings */}
        <rect x={30} y={530} width={135} height={545} fill="#CBD5E1" opacity={0.7} />
        <rect x={185} y={420} width={145} height={655} fill="#94A3B8" opacity={0.48} />
        <rect x={360} y={580} width={130} height={495} fill="#CBD5E1" opacity={0.72} />
        <rect x={520} y={395} width={165} height={680} fill="#94A3B8" opacity={0.45} />
        <rect x={715} y={500} width={140} height={575} fill="#CBD5E1" opacity={0.68} />
        <rect x={885} y={440} width={155} height={635} fill="#94A3B8" opacity={0.5} />
        {/* Window mullions */}
        <rect x={0} y={240} width={1080} height={18} fill="#64748B" />
        <line x1={355} y1={245} x2={355} y2={1075} stroke="#64748B" strokeWidth={10} />
        <line x1={725} y1={245} x2={725} y2={1075} stroke="#64748B" strokeWidth={10} />
        <line x1={0} y1={1075} x2={1080} y2={1075} stroke="#475569" strokeWidth={14} />

        {/* Floor */}
        <rect x={0} y={1440} width={1080} height={480} fill="#D6D3CD" />
        <rect x={0} y={1420} width={1080} height={24} fill="#BDB6AA" />

        {/* Large Plush Dark Charcoal Executive Swivel Chair behind character */}
        <g>
          {/* Left & Right cushioned armrests */}
          <rect x={368} y={1025} width={44} height={130} rx={18} fill="#334155" stroke="#1E293B" strokeWidth={4.5} />
          <rect x={688} y={1025} width={44} height={130} rx={18} fill="#334155" stroke="#1E293B" strokeWidth={4.5} />
          {/* Tall padded leather backrest */}
          <rect x={392} y={775} width={316} height={385} rx={52} fill="#475569" stroke="#1E293B" strokeWidth={5} />
          <rect x={420} y={806} width={260} height={320} rx={36} fill="#3B4859" />
          <path d="M 455 835 L 455 1105 M 645 835 L 645 1105" stroke="#334155" strokeWidth={3} opacity={0.65} />
          {/* Chair stem & caster legs */}
          <line x1={550} y1={1160} x2={550} y2={1415} stroke="#1E293B" strokeWidth={14} />
          <path d="M 445 1415 L 655 1415" stroke="#1E293B" strokeWidth={11} strokeLinecap="round" />
          <circle cx={448} cy={1428} r={12} fill="#1E293B" />
          <circle cx={652} cy={1428} r={12} fill="#1E293B" />
        </g>
      </svg>
    );
  }

  if (background === 'living_room_sofa') {
    return (
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        <defs>
          <linearGradient id="sofaWallGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FAF7F0" />
            <stop offset="100%" stopColor="#EFECE3" />
          </linearGradient>
        </defs>
        <rect width={1080} height={1400} fill="url(#sofaWallGrad)" />

        {/* Kitchen pass-through backdrop */}
        <rect x={145} y={250} width={935} height={700} fill="#F3F1EC" stroke="#334155" strokeWidth={4} />
        {/* Warm wood upper cabinets */}
        <rect x={410} y={250} width={300} height={195} fill="#C8A984" stroke="#334155" strokeWidth={4} />
        <line x1={560} y1={250} x2={560} y2={445} stroke="#334155" strokeWidth={4} />
        <line x1={542} y1={375} x2={542} y2={410} stroke="#475569" strokeWidth={4} strokeLinecap="round" />
        <line x1={578} y1={375} x2={578} y2={410} stroke="#475569" strokeWidth={4} strokeLinecap="round" />
        <rect x={755} y={250} width={250} height={195} fill="#C8A984" stroke="#334155" strokeWidth={4} />
        <line x1={775} y1={375} x2={775} y2={410} stroke="#475569" strokeWidth={4} strokeLinecap="round" />

        {/* Clean refrigerator */}
        <rect x={430} y={470} width={250} height={475} fill="#FFFFFF" stroke="#334155" strokeWidth={4} />
        <line x1={430} y1={635} x2={680} y2={635} stroke="#CBD5E1" strokeWidth={3} />
        <line x1={454} y1={540} x2={454} y2={605} stroke="#64748B" strokeWidth={5} strokeLinecap="round" />
        <line x1={454} y1={675} x2={454} y2={765} stroke="#64748B" strokeWidth={5} strokeLinecap="round" />

        {/* Pass-through counter bar + bottles */}
        <rect x={125} y={810} width={955} height={32} fill="#B8926A" stroke="#334155" strokeWidth={4} />
        <rect x={145} y={842} width={935} height={140} fill="#E6E0D4" stroke="#334155" strokeWidth={4} />
        <rect x={225} y={718} width={26} height={92} rx={7} fill="#84CC16" stroke="#334155" strokeWidth={3} />
        <rect x={270} y={740} width={24} height={70} rx={7} fill="#15803D" stroke="#334155" strokeWidth={3} />

        {/* Framed art on left wall */}
        <rect x={-12} y={490} width={88} height={210} rx={4} fill="#FEF3C7" stroke="#78350F" strokeWidth={5} />
        <circle cx={38} cy={560} r={18} fill="#F59E0B" opacity={0.78} />
        <path d="M -8 680 L 26 615 L 60 680 Z" fill="#65A30D" opacity={0.78} />

        {/* Hanging dome pendant light */}
        <line x1={545} y1={0} x2={545} y2={165} stroke="#1E293B" strokeWidth={4.5} />
        <path d="M 498 205 Q 545 148 592 205 Z" fill="#F8FAFC" stroke="#1E293B" strokeWidth={3.8} />

        {/* Plush Cream Multi-Cushion Sofa */}
        <rect x={45} y={995} width={990} height={355} rx={48} fill="#F4EFE5" stroke="#1E293B" strokeWidth={5} />
        <rect x={45} y={1150} width={95} height={215} rx={32} fill="#ECE4D5" stroke="#1E293B" strokeWidth={4.5} />
        <rect x={940} y={1150} width={95} height={215} rx={32} fill="#ECE4D5" stroke="#1E293B" strokeWidth={4.5} />
        {/* Seat cushion surface aligned cleanly around y=1215 */}
        <rect x={115} y={1205} width={850} height={155} rx={26} fill="#EAE1D0" stroke="#1E293B" strokeWidth={4.5} />
        {/* Cushion divider */}
        <line x1={540} y1={1205} x2={540} y2={1358} stroke="#C2B59B" strokeWidth={3} />

        {/* Throw pillows tucked nicely on left */}
        <rect
          x={95}
          y={1045}
          width={140}
          height={145}
          rx={20}
          transform="rotate(-9 165 1118)"
          fill="#DEC0A3"
          stroke="#1E293B"
          strokeWidth={4}
        />
        <rect
          x={175}
          y={1080}
          width={145}
          height={125}
          rx={20}
          transform="rotate(7 248 1142)"
          fill="#93C5FD"
          stroke="#1E293B"
          strokeWidth={4}
        />

        {/* Carpet Floor */}
        <rect x={0} y={1395} width={1080} height={525} fill="#E5E0D5" />
        <rect x={55} y={1420} width={970} height={305} rx={22} fill="#BAE6FD" stroke="#64748B" strokeWidth={3.5} />
      </svg>
    );
  }

  if (background === 'office_conference') {
    return (
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        <defs>
          <linearGradient id="confMarble" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FAF8F4" />
            <stop offset="55%" stopColor="#EFEBE2" />
            <stop offset="100%" stopColor="#E4DED2" />
          </linearGradient>
        </defs>

        {/* Warm marble lobby / conference room wall matching Video 1 0:59 */}
        <rect width={1080} height={1470} fill="url(#confMarble)" />
        {/* Architectural wall panel seams + subtle marble veins */}
        <line x1={260} y1={0} x2={260} y2={1320} stroke="#D5CEC0" strokeWidth={3} />
        <line x1={715} y1={0} x2={715} y2={1320} stroke="#D5CEC0" strokeWidth={3} />
        <path d="M 40 310 Q 190 420 295 360" stroke="#D1C9BA" strokeWidth={3} fill="none" />
        <path d="M 110 1080 Q 340 1200 580 1120" stroke="#D1C9BA" strokeWidth={3} fill="none" />
        <path d="M 520 1180 Q 670 1090 780 1190" stroke="#D1C9BA" strokeWidth={2.5} fill="none" />

        {/* Large crisp aluminum-framed whiteboard / presentation screen */}
        <rect x={-10} y={440} width={710} height={530} rx={6} fill="#334155" stroke="#1E293B" strokeWidth={5} />
        <rect x={14} y={464} width={662} height={482} rx={3} fill="#F8FAFC" stroke="#94A3B8" strokeWidth={4} />
        {/* Subtle marker tray */}
        <rect x={240} y={966} width={220} height={14} rx={4} fill="#64748B" stroke="#1E293B" strokeWidth={2.5} />

        {/* Wood-framed glass conference partition on right */}
        <rect x={785} y={425} width={295} height={1045} fill="#E6E0D4" stroke="#64748B" strokeWidth={4} />
        <rect x={818} y={460} width={250} height={470} fill="#F8FAFC" opacity={0.75} stroke="#94A3B8" strokeWidth={4} />
        <rect x={818} y={958} width={250} height={475} fill="#EAE4D7" stroke="#94A3B8" strokeWidth={4} />

        {/* Wainscoting & polished floor */}
        <rect x={0} y={1330} width={1080} height={140} fill="#E6E0D4" stroke="#C5BDB0" strokeWidth={3} />
        <rect x={0} y={1470} width={1080} height={450} fill="#DDD7CB" />
      </svg>
    );
  }

  if (background === 'reception_counter') {
    return (
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        <defs>
          <linearGradient id="lobbyMarble" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FAF8F3" />
            <stop offset="55%" stopColor="#F2EDE3" />
            <stop offset="100%" stopColor="#E6E0D3" />
          </linearGradient>
        </defs>
        {/* Warm marble lobby wall matching Video 1 0:00 */}
        <rect width={1080} height={1380} fill="url(#lobbyMarble)" />
        {/* Vertical architectural paneling */}
        <rect x={210} y={0} width={330} height={1100} fill="#FAF7F0" opacity={0.65} stroke="#D5CEC0" strokeWidth={3} />
        <rect x={540} y={0} width={340} height={1100} fill="#EFEBE2" opacity={0.75} stroke="#D5CEC0" strokeWidth={3} />
        <rect x={880} y={0} width={200} height={1100} fill="#8EA69B" opacity={0.42} stroke="#B5C2BB" strokeWidth={3} />
        {/* Organic soft marble vein lines */}
        <path d="M 225 415 Q 370 495 520 405" stroke="#D1C9BA" strokeWidth={3.2} fill="none" />
        <path d="M 310 660 Q 430 620 530 715" stroke="#D1C9BA" strokeWidth={2.4} fill="none" />
        <path d="M 565 595 Q 710 670 865 600" stroke="#D1C9BA" strokeWidth={3.2} fill="none" />
        {/* Warm brass table lamp on right side of counter */}
        <rect x={855} y={760} width={115} height={145} rx={8} fill="#FEF9C3" stroke="#78350F" strokeWidth={4} />
        <rect x={900} y={905} width={25} height={150} fill="#B45309" stroke="#334155" strokeWidth={3} />
        <rect x={870} y={1045} width={85} height={18} rx={4} fill="#92400E" stroke="#334155" strokeWidth={3} />
        {/* Polished lobby floor */}
        <rect x={0} y={1380} width={1080} height={540} fill="#EFECE4" />
        <line x1={0} y1={1555} x2={1080} y2={1645} stroke="#D6CFC2" strokeWidth={4} />
      </svg>
    );
  }

  if (background === 'coffee_shop') {
    return (
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        <defs>
          <linearGradient id="cafeWall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FDF6EC" />
            <stop offset="100%" stopColor="#F5E6D3" />
          </linearGradient>
        </defs>
        <rect width={1080} height={1420} fill="url(#cafeWall)" />
        {/* Warm cafe wainscoting */}
        <rect x={0} y={1020} width={1080} height={400} fill="#D9B99B" stroke="#78350F" strokeWidth={3} />
        {/* Menu chalkboard */}
        <rect x={95} y={385} width={450} height={360} rx={10} fill="#1E293B" stroke="#78350F" strokeWidth={8} />
        <text x={320} y={455} textAnchor="middle" fontSize={36} fontWeight="900" fill="#FDE68A" fontFamily="system-ui, sans-serif">
          CAFE MENU
        </text>
        <line x1={145} y1={495} x2={495} y2={495} stroke="#475569" strokeWidth={3} />
        <line x1={145} y1={550} x2={445} y2={550} stroke="#94A3B8" strokeWidth={4} strokeLinecap="round" />
        <line x1={145} y1={605} x2={465} y2={605} stroke="#94A3B8" strokeWidth={4} strokeLinecap="round" />
        <line x1={145} y1={660} x2={410} y2={660} stroke="#94A3B8" strokeWidth={4} strokeLinecap="round" />
        {/* Cafe window with street daylight */}
        <rect x={630} y={345} width={380} height={540} rx={8} fill="#E0F2FE" stroke="#475569" strokeWidth={7} />
        <line x1={820} y1={345} x2={820} y2={885} stroke="#475569" strokeWidth={6} />
        <line x1={630} y1={615} x2={1010} y2={615} stroke="#475569" strokeWidth={6} />
        {/* Hanging Edison pendant lamps */}
        <line x1={290} y1={0} x2={290} y2={245} stroke="#1E293B" strokeWidth={4} />
        <circle cx={290} cy={265} r={26} fill="#FEF08A" stroke="#1E293B" strokeWidth={3.5} />
        <line x1={760} y1={0} x2={760} y2={235} stroke="#1E293B" strokeWidth={4} />
        <circle cx={760} cy={255} r={26} fill="#FEF08A" stroke="#1E293B" strokeWidth={3.5} />
        {/* Wood floor */}
        <rect x={0} y={1420} width={1080} height={500} fill="#C8A984" />
      </svg>
    );
  }

  if (background === 'suburban_porch') {
    return (
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        {/* Crisp daytime US suburban sky + house exterior siding */}
        <rect width={1080} height={1440} fill="#E0F2FE" />
        <rect x={0} y={280} width={1080} height={1160} fill="#F1F5F9" stroke="#475569" strokeWidth={4} />
        {/* Horizontal house siding lines */}
        {[380, 460, 540, 620, 700, 780, 860, 940, 1020, 1100, 1180, 1260, 1340].map((sy) => (
          <line key={sy} x1={0} y1={sy} x2={1080} y2={sy} stroke="#CBD5E1" strokeWidth={2.5} />
        ))}
        {/* Front door with glass panes */}
        <rect x={125} y={470} width={330} height={850} rx={8} fill="#1E3A5F" stroke="#0F172A" strokeWidth={6} />
        <rect x={175} y={530} width={230} height={240} rx={6} fill="#BAE6FD" stroke="#0F172A" strokeWidth={4} />
        <circle cx={415} cy={920} r={14} fill="#FBBF24" stroke="#0F172A" strokeWidth={3} />
        {/* Porch lantern + house number */}
        <rect x={515} y={620} width={54} height={86} rx={8} fill="#FEF3C7" stroke="#1E293B" strokeWidth={4} />
        <rect x={515} y={530} width={115} height={48} rx={6} fill="#FFFFFF" stroke="#1E293B" strokeWidth={3.5} />
        <text x={572} y={562} textAnchor="middle" fontSize={26} fontWeight="900" fill="#1E293B" fontFamily="system-ui, sans-serif">
          412
        </text>
        {/* Front window + shutters */}
        <rect x={700} y={520} width={295} height={410} rx={6} fill="#DBEAFE" stroke="#1E293B" strokeWidth={5} />
        <line x1={848} y1={520} x2={848} y2={930} stroke="#1E293B" strokeWidth={4} />
        <line x1={700} y1={725} x2={995} y2={725} stroke="#1E293B" strokeWidth={4} />
        {/* Porch shrubs + concrete steps */}
        <ellipse cx={860} cy={1355} rx={155} ry={75} fill="#22C55E" stroke="#14532D" strokeWidth={4} />
        <rect x={0} y={1395} width={1080} height={525} fill="#CBD5E1" />
        <rect x={0} y={1375} width={1080} height={32} fill="#94A3B8" stroke="#334155" strokeWidth={3} />
      </svg>
    );
  }

  if (background === 'courtroom_desk') {
    return (
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        {/* Rich wood-paneled small-claims courtroom / HR hearing room */}
        <rect width={1080} height={1440} fill="#F3EFE6" />
        <rect x={0} y={320} width={1080} height={1120} fill="#8B5A3C" stroke="#451A03" strokeWidth={4} />
        <rect x={60} y={380} width={290} height={640} rx={6} fill="#784B30" stroke="#451A03" strokeWidth={4} />
        <rect x={395} y={380} width={290} height={640} rx={6} fill="#784B30" stroke="#451A03" strokeWidth={4} />
        <rect x={730} y={380} width={290} height={640} rx={6} fill="#784B30" stroke="#451A03" strokeWidth={4} />
        {/* Brass justice seal plaque */}
        <circle cx={540} cy={565} r={82} fill="#FBBF24" stroke="#451A03" strokeWidth={5} />
        <circle cx={540} cy={565} r={62} fill="#FDE68A" stroke="#92400E" strokeWidth={3} />
        <path d="M 505 565 L 575 565 M 540 525 L 540 605 M 508 588 L 522 565 L 536 588 Z M 544 588 L 558 565 L 572 588 Z" stroke="#78350F" strokeWidth={3.5} fill="none" />
        <rect x={0} y={1440} width={1080} height={480} fill="#64748B" />
      </svg>
    );
  }

  if (background === 'apartment_kitchen') {
    return (
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        <rect width={1080} height={1420} fill="#F8FAFC" />
        {/* Subway tile backsplash */}
        <rect x={0} y={760} width={1080} height={360} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={3} />
        {/* Upper shaker cabinets */}
        <rect x={55} y={290} width={300} height={390} fill="#475569" stroke="#1E293B" strokeWidth={4} />
        <rect x={395} y={290} width={290} height={310} fill="#CBD5E1" stroke="#1E293B" strokeWidth={4} />
        <rect x={725} y={290} width={300} height={390} fill="#475569" stroke="#1E293B" strokeWidth={4} />
        {/* Floor */}
        <rect x={0} y={1420} width={1080} height={500} fill="#D6CFC2" />
      </svg>
    );
  }

  if (background === 'retail_counter') {
    return (
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        <rect width={1080} height={1400} fill="#F1F5F9" />
        <rect x={90} y={320} width={900} height={390} rx={12} fill="#E2E8F0" stroke="#64748B" strokeWidth={4} />
        <rect x={280} y={390} width={520} height={120} rx={10} fill="#1E293B" />
        <text x={540} y={466} textAnchor="middle" fontSize={40} fontWeight="900" fill="#F8FAFC" fontFamily="system-ui, sans-serif">
          CUSTOMER SERVICE
        </text>
        <rect x={0} y={1400} width={1080} height={520} fill="#E2E8F0" />
      </svg>
    );
  }

  // hallway
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920">
      <rect width={1080} height={1360} fill="#F4F1EA" />
      <polygon points="0,0 170,300 170,1360 0,1540" fill="#E7E2D8" stroke="#94A3B8" strokeWidth={3} />
      <polygon points="1080,0 910,300 910,1360 1080,1540" fill="#E7E2D8" stroke="#94A3B8" strokeWidth={3} />
      <rect x={235} y={540} width={225} height={820} rx={6} fill="#9A6B4C" stroke="#1E293B" strokeWidth={5} />
      <rect x={265} y={600} width={165} height={240} rx={4} fill="#865B3F" stroke="#1E293B" strokeWidth={3} />
      <circle cx={426} cy={975} r={11} fill="#FBBF24" stroke="#1E293B" strokeWidth={3} />
      <rect x={620} y={540} width={225} height={820} rx={6} fill="#9A6B4C" stroke="#1E293B" strokeWidth={5} />
      <rect x={650} y={600} width={165} height={240} rx={4} fill="#865B3F" stroke="#1E293B" strokeWidth={3} />
      <circle cx={654} cy={975} r={11} fill="#FBBF24" stroke="#1E293B" strokeWidth={3} />
      <rect x={515} y={520} width={50} height={75} rx={10} fill="#FEF3C7" stroke="#334155" strokeWidth={4} />
      <rect x={90} y={1230} width={96} height={135} rx={10} fill="#B45309" stroke="#1E293B" strokeWidth={4} />
      <ellipse cx={138} cy={1175} rx={42} ry={64} fill="#16A34A" stroke="#1E293B" strokeWidth={4} />
      <rect x={0} y={1360} width={1080} height={560} fill="#D6D3CD" />
      <polygon points="220,1360 860,1360 1000,1920 80,1920" fill="#94A3B8" opacity={0.55} />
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
        {/* Sleek dark curved desktop monitor angled on counter */}
        <polygon points="468,1004 612,1018 612,1072 468,1072" fill="#475569" stroke="#1E293B" strokeWidth={4} />
        {/* Counter stone top */}
        <rect x={0} y={1070} width={1080} height={30} fill="#CBD5E1" stroke="#1E293B" strokeWidth={4} />
        {/* Warm cream paneled reception counter front extending down to floor baseboard */}
        <rect x={0} y={1100} width={1080} height={315} fill="#F5F1E8" stroke="#1E293B" strokeWidth={4} />
        <rect x={36} y={1136} width={445} height={228} rx={6} fill="#FAF7F0" stroke="#C2B59B" strokeWidth={4} />
        <rect x={515} y={1136} width={528} height={228} rx={6} fill="#FAF7F0" stroke="#C2B59B" strokeWidth={4} />
        <rect x={0} y={1395} width={1080} height={24} fill="#785A3C" />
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
        {/* Wide angled grey desktop monitor on left side matching Video 2 */}
        <polygon points="0,805 268,875 268,1100 0,1135" fill="#64748B" stroke="#1E293B" strokeWidth={5} />
        <polygon points="16,828 248,890 248,1084 16,1115" fill="#94A3B8" opacity={0.35} />
        <rect x={80} y={1098} width={90} height={46} fill="#334155" stroke="#1E293B" strokeWidth={4} />

        {/* Desk keyboard positioned cleanly under seated character's typing hands */}
        <polygon points="210,1128 430,1128 446,1145 194,1145" fill="#334155" stroke="#1E293B" strokeWidth={3.5} />
        <line x1={222} y1={1135} x2={422} y2={1135} stroke="#94A3B8" strokeWidth={2.2} strokeDasharray="8 5" />

        {/* Rich walnut executive desk front with recessed kneehole/shadow */}
        <rect x={0} y={1145} width={1080} height={38} fill="#B06C4D" stroke="#1E293B" strokeWidth={5} />
        <rect x={0} y={1183} width={1080} height={270} fill="#965A3E" stroke="#1E293B" strokeWidth={5} />
        {/* Desk drawer pedestal right + left + open knee recess showing chair base/feet cleanly */}
        <rect x={28} y={1208} width={220} height={225} rx={4} fill="#824B32" stroke="#451A03" strokeWidth={3.5} />
        <rect x={832} y={1208} width={220} height={225} rx={4} fill="#824B32" stroke="#451A03" strokeWidth={3.5} />
        <rect x={275} y={1208} width={530} height={240} rx={3} fill="#6F3E28" stroke="#451A03" strokeWidth={3} opacity={0.85} />
      </svg>
    );
  }

  if (background === 'coffee_shop') {
    return (
      <svg
        width={1080}
        height={1920}
        viewBox="0 0 1080 1920"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        <rect x={165} y={1155} width={750} height={26} rx={6} fill="#8B5A3C" stroke="#1E293B" strokeWidth={4} />
        <rect x={522} y={1181} width={36} height={250} fill="#334155" stroke="#1E293B" strokeWidth={3.5} />
        <rect x={430} y={1425} width={220} height={18} rx={6} fill="#1E293B" />
      </svg>
    );
  }

  if (background === 'courtroom_desk') {
    return (
      <svg
        width={1080}
        height={1920}
        viewBox="0 0 1080 1920"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        <rect x={0} y={1135} width={1080} height={32} fill="#78350F" stroke="#1E293B" strokeWidth={4} />
        <rect x={0} y={1167} width={1080} height={275} fill="#92400E" stroke="#1E293B" strokeWidth={4} />
        <rect x={60} y={1200} width={960} height={205} rx={6} fill="#78350F" stroke="#451A03" strokeWidth={3} />
      </svg>
    );
  }

  if (background === 'apartment_kitchen') {
    return (
      <svg
        width={1080}
        height={1920}
        viewBox="0 0 1080 1920"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        <rect x={80} y={1130} width={920} height={32} rx={6} fill="#FFFFFF" stroke="#1E293B" strokeWidth={4} />
        <rect x={100} y={1162} width={880} height={270} fill="#334155" stroke="#1E293B" strokeWidth={4} />
      </svg>
    );
  }

  if (background === 'retail_counter') {
    return (
      <svg
        width={1080}
        height={1920}
        viewBox="0 0 1080 1920"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        <rect x={470} y={995} width={135} height={76} rx={6} fill="#1E293B" stroke="#0F172A" strokeWidth={4} />
        <rect x={0} y={1070} width={1080} height={28} fill="#94A3B8" stroke="#1E293B" strokeWidth={4} />
        <rect x={0} y={1098} width={1080} height={312} fill="#CBD5E1" stroke="#1E293B" strokeWidth={4} />
      </svg>
    );
  }

  return null;
};
