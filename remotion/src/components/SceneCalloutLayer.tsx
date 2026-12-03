import React from 'react';
import { Easing, interpolate, spring } from 'remotion';
import type { SceneCallout } from '@stickman/shared';

interface SceneCalloutLayerProps {
  callout?: SceneCallout;
  frame: number;
  fps: number;
}

export const SceneCalloutLayer: React.FC<SceneCalloutLayerProps> = ({
  callout,
  frame,
  fps,
}) => {
  if (!callout || !callout.title) return null;

  const popScale = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 190, mass: 0.7 },
    from: 0.72,
    to: 1,
  });

  const opacity = interpolate(frame, [0, 6], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.quad),
  });

  if (callout.type === 'security_cam') {
    const blink = Math.floor(frame / 12) % 2 === 0 ? 1 : 0.2;
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          opacity,
        }}
      >
        {/* Subtle CCTV framing brackets */}
        <svg width={1080} height={1920} viewBox="0 0 1080 1920">
          <rect
            x={42}
            y={286}
            width={996}
            height={1350}
            fill="rgba(15, 23, 42, 0.05)"
            stroke="rgba(15, 23, 42, 0.35)"
            strokeWidth={3}
            strokeDasharray="16 14"
            rx={14}
          />
          {/* Corner viewfinders */}
          <path d="M 65 348 L 65 304 L 110 304" fill="none" stroke="#0F172A" strokeWidth={6} />
          <path d="M 1015 348 L 1015 304 L 970 304" fill="none" stroke="#0F172A" strokeWidth={6} />
          <path d="M 65 1570 L 65 1615 L 110 1615" fill="none" stroke="#0F172A" strokeWidth={6} />
          <path d="M 1015 1570 L 1015 1615 L 970 1615" fill="none" stroke="#0F172A" strokeWidth={6} />
        </svg>
        <div
          style={{
            position: 'absolute',
            top: 314,
            left: 78,
            maxWidth: 910,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 10,
            backgroundColor: 'rgba(15, 23, 42, 0.88)',
            color: '#F8FAFC',
            padding: '10px 18px',
            borderRadius: 12,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 21,
            fontWeight: 700,
            letterSpacing: '0.03em',
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.25)',
          }}
        >
          <span
            style={{
              width: 14,
              height: 14,
              borderRadius: '50%',
              backgroundColor: '#EF4444',
              opacity: blink,
              display: 'inline-block',
              flexShrink: 0,
            }}
          />
          <span>{callout.title}</span>
          {callout.body && (
            <span style={{ color: '#CBD5E1', fontWeight: 500 }}>• {callout.body}</span>
          )}
        </div>
      </div>
    );
  }

  if (callout.type === 'text_message') {
    return (
      <div
        style={{
          position: 'absolute',
          top: 288,
          right: 54,
          maxWidth: 500,
          opacity,
          transform: `scale(${popScale})`,
          transformOrigin: 'top right',
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '3px solid #1E293B',
            borderRadius: 24,
            padding: '18px 24px',
            boxShadow: '0 16px 38px rgba(15, 23, 42, 0.2)',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              marginBottom: 8,
            }}
          >
            <span
              style={{
                fontSize: 19,
                fontWeight: 800,
                color: '#2563EB',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              {callout.title}
            </span>
            <span style={{ fontSize: 16, fontWeight: 700, color: '#64748B' }}>
              {callout.badge || 'NOW'}
            </span>
          </div>
          <div style={{ fontSize: 27, fontWeight: 700, color: '#0F172A', lineHeight: 1.25 }}>
            {callout.body}
          </div>
        </div>
      </div>
    );
  }

  if (callout.type === 'bank_alert') {
    const isNegative = callout.body.includes('-') || /fee|charge|overdue/i.test(callout.title + callout.body);
    return (
      <div
        style={{
          position: 'absolute',
          top: 290,
          left: '50%',
          transform: `translateX(-50%) scale(${popScale})`,
          opacity,
          pointerEvents: 'none',
          width: 640,
          maxWidth: '86%',
        }}
      >
        <div
          style={{
            backgroundColor: '#0F172A',
            color: '#F8FAFC',
            border: '3px solid #334155',
            borderRadius: 22,
            padding: '18px 24px',
            boxShadow: '0 20px 44px rgba(15, 23, 42, 0.34)',
            fontFamily: 'system-ui, -apple-system, sans-serif',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 18,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 800,
                color: isNegative ? '#FCA5A5' : '#86EFAC',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
              }}
            >
              {callout.title}
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>{callout.body}</div>
          </div>
          {callout.badge && (
            <div
              style={{
                backgroundColor: isNegative ? '#DC2626' : '#16A34A',
                color: '#FFFFFF',
                padding: '8px 16px',
                borderRadius: 12,
                fontSize: 20,
                fontWeight: 900,
                whiteSpace: 'nowrap',
              }}
            >
              {callout.badge}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (callout.type === 'calendar_badge') {
    return (
      <div
        style={{
          position: 'absolute',
          top: 290,
          left: 58,
          transform: `scale(${popScale})`,
          transformOrigin: 'top left',
          opacity,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '3px solid #1E293B',
            borderRadius: 20,
            overflow: 'hidden',
            boxShadow: '0 14px 30px rgba(15, 23, 42, 0.2)',
            fontFamily: 'system-ui, -apple-system, sans-serif',
            minWidth: 230,
          }}
        >
          <div
            style={{
              backgroundColor: '#DC2626',
              color: '#FFFFFF',
              padding: '7px 18px',
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
            }}
          >
            {callout.title}
          </div>
          <div style={{ padding: '12px 18px', fontSize: 28, fontWeight: 900, color: '#0F172A' }}>
            {callout.body}
          </div>
        </div>
      </div>
    );
  }

  // document_stamp
  const stampScale = spring({
    frame: Math.max(0, frame - 5),
    fps,
    config: { damping: 11, stiffness: 240, mass: 0.6 },
    from: 1.9,
    to: 1,
  });
  return (
    <div
      style={{
        position: 'absolute',
        top: 295,
        right: 56,
        transform: `scale(${popScale})`,
        transformOrigin: 'top right',
        opacity,
        pointerEvents: 'none',
        width: 440,
      }}
    >
      <div
        style={{
          backgroundColor: '#FFFBEB',
          border: '3px solid #1E293B',
          borderRadius: 18,
          padding: '18px 22px',
          boxShadow: '0 16px 36px rgba(15, 23, 42, 0.2)',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          position: 'relative',
        }}
      >
        <div style={{ fontSize: 18, fontWeight: 800, color: '#475569', letterSpacing: '0.05em' }}>
          {callout.title}
        </div>
        <div style={{ fontSize: 25, fontWeight: 700, color: '#0F172A', marginTop: 6 }}>
          {callout.body}
        </div>
        {callout.badge && (
          <div
            style={{
              marginTop: 10,
              display: 'inline-block',
              border: '3.5px solid #DC2626',
              color: '#DC2626',
              padding: '3px 12px',
              borderRadius: 8,
              fontSize: 20,
              fontWeight: 900,
              letterSpacing: '0.08em',
              transform: `rotate(-6deg) scale(${stampScale})`,
            }}
          >
            {callout.badge}
          </div>
        )}
      </div>
    </div>
  );
};
