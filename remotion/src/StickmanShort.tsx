import React from 'react';
import { Audio, Easing, Sequence, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import type {
  CameraShot,
  CharacterAppearance,
  EpisodeRenderProps,
  SceneRenderSegment,
} from '@stickman/shared';
import { getListenerReactionEmotion } from './assets/characterAssets';
import { resolveCharacter } from './characters/registry';
import { getMouthShapeAtMs } from './utils/lipSync';
import { BackgroundLayer, ForegroundFurniture } from './components/BackgroundLayer';
import { StickmanPuppet } from './components/StickmanPuppet';
import { Overlays } from './components/Overlays';

interface SceneViewProps {
  scene: SceneRenderSegment;
  characters: CharacterAppearance[];
  partNumber: number;
  title: string;
  povHeader: string;
}

function getCameraTransform(
  shot: CameraShot,
  localFrame: number,
  durationInFrames: number
): { scale: number; translateX: number; translateY: number } {
  const cutPunch = interpolate(localFrame, [0, 10], [1.032, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const slowSettle = interpolate(localFrame, [0, Math.max(30, durationInFrames)], [1, 1.028], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });

  if (shot === 'wide') {
    return { scale: 1 * cutPunch, translateX: 0, translateY: 0 };
  }

  if (shot === 'medium') {
    return { scale: 1.11 * cutPunch * (1 + (slowSettle - 1) * 0.5), translateX: 0, translateY: 36 };
  }

  // closeup_speaker adds a gentle organic drift + slow push-in so holds feel alive
  const gentleDrift = Math.sin(localFrame * 0.036) * 5.5;
  return { scale: 1.23 * cutPunch * slowSettle, translateX: gentleDrift, translateY: 75 };
}

const SceneStage: React.FC<SceneViewProps> = ({
  scene,
  characters,
  partNumber,
  title,
  povHeader,
}) => {
  const localFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localMs = (localFrame / fps) * 1000;

  const present = (scene.characters_present.length > 0
    ? scene.characters_present
    : [scene.active_speaker]
  ).slice(0, 3);

  const activeIdx = Math.max(
    0,
    present.findIndex((n) => n.toLowerCase() === scene.active_speaker.toLowerCase())
  );
  const { mouth } = getMouthShapeAtMs(scene, localMs, fps);

  if (scene.camera_shot === 'phone_split_cut') {
    const speakerName = present[activeIdx] || scene.active_speaker;
    const listenerName = present.find((n) => n !== speakerName) || present[0];
    const speakerChar = resolveCharacter(speakerName, characters);
    const listenerChar = resolveCharacter(listenerName, characters);

    return (
      <div style={{ position: 'relative', width: 1080, height: 1920, overflow: 'hidden' }}>
        {/* Left Split Pane: Active Speaker */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: 535,
            height: 1920,
            overflow: 'hidden',
          }}
        >
          <div style={{ transform: 'translate(-290px, 0px)', width: 1080, height: 1920 }}>
            <BackgroundLayer background={scene.background === 'living_room_sofa' ? 'office_desk' : scene.background} />
          </div>
          <svg
            width={535}
            height={1920}
            viewBox="0 0 535 1920"
            style={{ position: 'absolute', inset: 0 }}
          >
            <StickmanPuppet
              character={speakerChar}
              x={268}
              y={1405}
              scale={1.26}
              facing={1}
              frame={localFrame}
              durationInFrames={scene.durationInFrames}
              action={scene.action === 'idle' ? 'talk_on_phone' : scene.action}
              emotion={scene.emotion}
              mouth={mouth}
              prop={scene.prop === 'none' ? 'phone' : scene.prop}
              propLabel={scene.prop_label}
              isSpeaking={true}
              seated={scene.background === 'living_room_sofa' || scene.background === 'office_desk'}
            />
          </svg>
        </div>

        {/* Right Split Pane: Listener */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            width: 535,
            height: 1920,
            overflow: 'hidden',
          }}
        >
          <div style={{ transform: 'translate(-295px, 0px)', width: 1080, height: 1920 }}>
            <BackgroundLayer background="living_room_sofa" />
          </div>
          <svg
            width={535}
            height={1920}
            viewBox="0 0 535 1920"
            style={{ position: 'absolute', inset: 0 }}
          >
            <StickmanPuppet
              character={listenerChar}
              x={268}
              y={1405}
              scale={1.26}
              facing={-1}
              frame={localFrame}
              durationInFrames={scene.durationInFrames}
              action="talk_on_phone"
              emotion={getListenerReactionEmotion(scene.emotion)}
              mouth="closed"
              prop="phone"
              isSpeaking={false}
              seated={true}
            />
          </svg>
        </div>

        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 535,
            width: 10,
            backgroundColor: '#1E293B',
            boxShadow: '0 0 18px rgba(15,23,42,0.35)',
          }}
        />

        <Overlays
          partNumber={partNumber}
          title={title}
          povHeader={povHeader}
          scene={scene}
          localMs={localMs}
          fps={fps}
        />
      </div>
    );
  }

  const cam = getCameraTransform(scene.camera_shot, localFrame, scene.durationInFrames);
  const isCloseup = scene.camera_shot === 'closeup_speaker';

  // In closeup_speaker, render only the active speaker centered cleanly (no clipped bystander limbs!)
  const visibleNames = isCloseup ? [present[activeIdx] || scene.active_speaker] : present;

  const isReception = scene.background === 'reception_counter';
  const isOffice = scene.background === 'office_desk';
  const isLivingRoom = scene.background === 'living_room_sofa';

  const getSlot = (idx: number, total: number) => {
    if (isCloseup || total === 1) {
      if (isOffice) {
        return {
          x: 560,
          y: 1320,
          facing: 1 as const,
          behindDesk: true,
          seated: true,
          scale: isCloseup ? 1.24 : 1.18,
        };
      }
      if (isLivingRoom) {
        return {
          x: 540,
          y: 1405,
          facing: 1 as const,
          behindDesk: false,
          seated: true,
          scale: isCloseup ? 1.24 : 1.18,
        };
      }
      return {
        x: 540,
        y: 1395,
        facing: 1 as const,
        behindDesk: false,
        seated: false,
        scale: isCloseup ? 1.22 : 1.12,
      };
    }
    if (total === 2) {
      if (isReception) {
        return idx === 0
          ? { x: 310, y: 1295, facing: 1 as const, behindDesk: true, seated: false, scale: 1.1 }
          : { x: 760, y: 1445, facing: -1 as const, behindDesk: false, seated: false, scale: 1.08 };
      }
      if (isOffice) {
        return idx === 0
          ? { x: 560, y: 1315, facing: -1 as const, behindDesk: true, seated: true, scale: 1.14 }
          : { x: 845, y: 1455, facing: -1 as const, behindDesk: false, seated: false, scale: 1.08 };
      }
      if (isLivingRoom) {
        return idx === 0
          ? { x: 375, y: 1405, facing: 1 as const, behindDesk: false, seated: true, scale: 1.12 }
          : { x: 785, y: 1425, facing: -1 as const, behindDesk: false, seated: false, scale: 1.08 };
      }
      return idx === 0
        ? { x: 320, y: 1410, facing: 1 as const, behindDesk: false, seated: false, scale: 1.1 }
        : { x: 760, y: 1410, facing: -1 as const, behindDesk: false, seated: false, scale: 1.1 };
    }
    return idx === 0
      ? { x: 240, y: 1395, facing: 1 as const, behindDesk: false, seated: false, scale: 1.05 }
      : idx === 1
        ? { x: 540, y: 1395, facing: 1 as const, behindDesk: false, seated: false, scale: 1.05 }
        : { x: 840, y: 1395, facing: -1 as const, behindDesk: false, seated: false, scale: 1.05 };
  };

  const renderCast = (filterBehindDesk: boolean) => (
    <svg
      width={1080}
      height={1920}
      viewBox="0 0 1080 1920"
      style={{ position: 'absolute', inset: 0 }}
    >
      {visibleNames.map((name, idx) => {
        const slot = getSlot(idx, visibleNames.length);
        if (slot.behindDesk !== filterBehindDesk) return null;

        const char = resolveCharacter(name, characters);
        const isSpeaker = name.toLowerCase() === scene.active_speaker.toLowerCase();

        return (
          <StickmanPuppet
            key={char.id + idx}
            character={char}
            x={slot.x}
            y={slot.y}
            scale={slot.scale}
            facing={slot.facing}
            frame={localFrame}
            durationInFrames={scene.durationInFrames}
            action={isSpeaker ? scene.action : 'idle'}
            emotion={isSpeaker ? scene.emotion : getListenerReactionEmotion(scene.emotion)}
            mouth={isSpeaker ? mouth : 'closed'}
            prop={isSpeaker ? scene.prop : 'none'}
            propLabel={isSpeaker ? scene.prop_label : undefined}
            isSpeaking={isSpeaker}
            seated={slot.seated}
          />
        );
      })}
    </svg>
  );

  return (
    <div style={{ position: 'relative', width: 1080, height: 1920, overflow: 'hidden' }}>
      <div
        style={{
          width: 1080,
          height: 1920,
          transform: `translate(${cam.translateX}px, ${cam.translateY}px) scale(${cam.scale})`,
          transformOrigin: '540px 960px',
        }}
      >
        <BackgroundLayer background={scene.background} />
        {/* Characters standing behind counter/desk */}
        {renderCast(true)}
        {/* Counter / office desk foreground layer */}
        <ForegroundFurniture background={scene.background} />
        {/* Characters standing in front of counter/desk or open rooms */}
        {renderCast(false)}
      </div>

      <Overlays
        partNumber={partNumber}
        title={title}
        povHeader={povHeader}
        scene={scene}
        localMs={localMs}
        fps={fps}
      />
    </div>
  );
};

export const StickmanShort: React.FC<EpisodeRenderProps> = (props) => {
  return (
    <div style={{ width: props.width, height: props.height, backgroundColor: '#F5F1E8' }}>
      {props.scenes.map((scene) => (
        <Sequence
          key={scene.scene_id}
          from={scene.startFrame}
          durationInFrames={scene.durationInFrames}
        >
          {scene.audioPath ? <Audio src={scene.audioPath} /> : null}
          <SceneStage
            scene={scene}
            characters={props.characters}
            partNumber={props.partNumber}
            title={props.title}
            povHeader={props.povHeader}
          />
        </Sequence>
      ))}
    </div>
  );
};
