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
import { SceneCalloutLayer } from './components/SceneCalloutLayer';
import { Overlays } from './components/Overlays';

interface SceneViewProps {
  scene: SceneRenderSegment;
  characters: CharacterAppearance[];
  partNumber: number;
  isFinalPart?: boolean;
  isLastScene?: boolean;
  title: string;
  povHeader: string;
}

interface SlotLayout {
  x: number;
  y: number;
  facing: 1 | -1;
  behindDesk: boolean;
  seated: boolean;
  seatMode: 'chair' | 'sofa';
  scale: number;
}

function getCameraTransform(
  shot: CameraShot,
  localFrame: number,
  durationInFrames: number,
  focusX: number,
  focusY: number,
  background: SceneRenderSegment['background']
): { scale: number; translateX: number; translateY: number } {
  const cutPunch = interpolate(localFrame, [0, 8], [1.024, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const slowSettle = interpolate(localFrame, [0, Math.max(24, durationInFrames)], [1, 1.018], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });

  if (shot === 'wide') {
    return { scale: 1 * cutPunch, translateX: 0, translateY: 0 };
  }

  if (shot === 'medium') {
    if (background === 'office_desk' || background === 'living_room_sofa') {
      return {
        scale: 1.05 * cutPunch * slowSettle,
        translateX: 0,
        translateY: 16,
      };
    }
    return {
      scale: 1.09 * cutPunch * (1 + (slowSettle - 1) * 0.5),
      translateX: 0,
      translateY: 28,
    };
  }

  // closeup_speaker / closeup_listener: frame tightly around focus character's head/chest above captions
  const targetScale =
    background === 'office_desk' || background === 'living_room_sofa' ? 1.2 : 1.4;
  const finalScale = targetScale * cutPunch * slowSettle;
  const rawShiftX = (540 - focusX) * 0.56;
  const clampedShiftX = Math.max(-190, Math.min(190, rawShiftX));
  const targetYShift = background === 'reception_counter' ? 120 : focusY < 1410 ? 95 : 135;
  const gentleDrift = Math.sin(localFrame * 0.032) * 3.0;

  return {
    scale: finalScale,
    translateX: clampedShiftX + gentleDrift,
    translateY: targetYShift,
  };
}

const SceneStage: React.FC<SceneViewProps> = ({
  scene,
  characters,
  partNumber,
  isFinalPart,
  isLastScene,
  title,
  povHeader,
}) => {
  const localFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localMs = (localFrame / fps) * 1000;

  const present = (scene.characters_present.length > 0
    ? scene.characters_present
    : [scene.active_speaker]
  ).slice(0, 4);

  const activeIdx = Math.max(
    0,
    present.findIndex((n) => n.toLowerCase() === scene.active_speaker.toLowerCase())
  );
  const listenerIdx = present.findIndex((_, i) => i !== activeIdx);
  const { mouth } = getMouthShapeAtMs(scene, localMs, fps);

  const isReception = scene.background === 'reception_counter' || scene.background === 'retail_counter';
  const isOffice = scene.background === 'office_desk' || scene.background === 'courtroom_desk';
  const isLivingRoom = scene.background === 'living_room_sofa';
  const isConference = scene.background === 'office_conference' || scene.background === 'suburban_porch';
  const isTableSet = scene.background === 'coffee_shop' || scene.background === 'apartment_kitchen';

  const getSlot = (idx: number, total: number, isSoloFrame: boolean): SlotLayout => {
    if (isSoloFrame || total === 1) {
      if (isOffice) {
        return {
          x: 535,
          y: 1445,
          facing: -1,
          behindDesk: true,
          seated: true,
          seatMode: 'chair',
          scale: 1.24,
        };
      }
      if (isLivingRoom) {
        return {
          x: 545,
          y: 1465,
          facing: -1,
          behindDesk: false,
          seated: true,
          seatMode: 'sofa',
          scale: 1.18,
        };
      }
      if (isReception) {
        return idx === 0
          ? {
              x: 325,
              y: 1352,
              facing: 1,
              behindDesk: true,
              seated: false,
              seatMode: 'chair',
              scale: 1.18,
            }
          : {
              x: 685,
              y: 1485,
              facing: -1,
              behindDesk: false,
              seated: false,
              seatMode: 'chair',
              scale: 1.18,
            };
      }
      if (isTableSet) {
        return idx === 0
          ? {
              x: 390,
              y: 1420,
              facing: 1,
              behindDesk: true,
              seated: false,
              seatMode: 'chair',
              scale: 1.18,
            }
          : {
              x: 690,
              y: 1420,
              facing: -1,
              behindDesk: true,
              seated: false,
              seatMode: 'chair',
              scale: 1.18,
            };
      }
      if (isConference) {
        return idx === 0
          ? {
              x: 420,
              y: 1480,
              facing: 1,
              behindDesk: false,
              seated: false,
              seatMode: 'chair',
              scale: 1.18,
            }
          : {
              x: 660,
              y: 1480,
              facing: -1,
              behindDesk: false,
              seated: false,
              seatMode: 'chair',
              scale: 1.18,
            };
      }
      return {
        x: 540,
        y: 1475,
        facing: 1,
        behindDesk: false,
        seated: false,
        seatMode: 'chair',
        scale: 1.16,
      };
    }

    if (total === 2) {
      if (isReception) {
        return idx === 0
          ? { x: 325, y: 1352, facing: 1, behindDesk: true, seated: false, seatMode: 'chair', scale: 1.16 }
          : { x: 765, y: 1480, facing: -1, behindDesk: false, seated: false, seatMode: 'chair', scale: 1.14 };
      }
      if (isOffice) {
        return idx === 0
          ? { x: 535, y: 1445, facing: -1, behindDesk: true, seated: true, seatMode: 'chair', scale: 1.2 }
          : { x: 865, y: 1495, facing: -1, behindDesk: false, seated: false, seatMode: 'chair', scale: 1.12 };
      }
      if (isLivingRoom) {
        return idx === 0
          ? { x: 390, y: 1465, facing: 1, behindDesk: false, seated: true, seatMode: 'sofa', scale: 1.14 }
          : { x: 805, y: 1485, facing: -1, behindDesk: false, seated: false, seatMode: 'chair', scale: 1.12 };
      }
      if (isTableSet) {
        return idx === 0
          ? { x: 340, y: 1420, facing: 1, behindDesk: true, seated: false, seatMode: 'chair', scale: 1.15 }
          : { x: 745, y: 1420, facing: -1, behindDesk: true, seated: false, seatMode: 'chair', scale: 1.15 };
      }
      if (isConference) {
        return idx === 0
          ? { x: 335, y: 1480, facing: 1, behindDesk: false, seated: false, seatMode: 'chair', scale: 1.15 }
          : { x: 760, y: 1480, facing: -1, behindDesk: false, seated: false, seatMode: 'chair', scale: 1.15 };
      }
      return idx === 0
        ? { x: 325, y: 1475, facing: 1, behindDesk: false, seated: false, seatMode: 'chair', scale: 1.12 }
        : { x: 755, y: 1475, facing: -1, behindDesk: false, seated: false, seatMode: 'chair', scale: 1.12 };
    }

    if (total >= 4) {
      return idx === 0
        ? { x: 185, y: 1475, facing: 1, behindDesk: false, seated: false, seatMode: 'chair', scale: 0.96 }
        : idx === 1
          ? { x: 420, y: 1475, facing: 1, behindDesk: false, seated: false, seatMode: 'chair', scale: 0.96 }
          : idx === 2
            ? { x: 660, y: 1475, facing: -1, behindDesk: false, seated: false, seatMode: 'chair', scale: 0.96 }
            : { x: 895, y: 1475, facing: -1, behindDesk: false, seated: false, seatMode: 'chair', scale: 0.96 };
    }

    return idx === 0
      ? { x: 245, y: 1475, facing: 1, behindDesk: false, seated: false, seatMode: 'chair', scale: 1.06 }
      : idx === 1
        ? { x: 540, y: 1475, facing: 1, behindDesk: false, seated: false, seatMode: 'chair', scale: 1.06 }
        : { x: 835, y: 1475, facing: -1, behindDesk: false, seated: false, seatMode: 'chair', scale: 1.06 };
  };

  if (scene.camera_shot === 'phone_split_cut') {
    const speakerName = present[activeIdx] || scene.active_speaker;
    const listenerName = present.find((n) => n !== speakerName) || present[0];
    const speakerChar = resolveCharacter(speakerName, characters);
    const listenerChar = resolveCharacter(listenerName, characters);

    return (
      <div style={{ position: 'relative', width: 1080, height: 1920, overflow: 'hidden' }}>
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
          <div style={{ transform: 'translate(-280px, 0px)', width: 1080, height: 1920 }}>
            <BackgroundLayer background="office_desk" />
          </div>
          <svg width={535} height={1920} viewBox="0 0 535 1920" style={{ position: 'absolute', inset: 0 }}>
            <StickmanPuppet
              character={speakerChar}
              x={270}
              y={1445}
              scale={1.22}
              facing={-1}
              frame={localFrame}
              durationInFrames={scene.durationInFrames}
              action={scene.action === 'idle' ? 'talk_on_phone' : scene.action}
              emotion={scene.emotion}
              mouth={mouth}
              prop={scene.prop === 'none' ? 'phone' : scene.prop}
              propLabel={scene.prop_label}
              isSpeaking={!scene.is_reaction_beat}
              isReactionBeat={scene.is_reaction_beat}
              seated={true}
              seatMode="chair"
              behindDesk={true}
            />
          </svg>
          <div style={{ transform: 'translate(-280px, 0px)', width: 1080, height: 1920 }}>
            <ForegroundFurniture background="office_desk" />
          </div>
        </div>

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
          <div style={{ transform: 'translate(-278px, 0px)', width: 1080, height: 1920 }}>
            <BackgroundLayer background="living_room_sofa" />
          </div>
          <svg width={535} height={1920} viewBox="0 0 535 1920" style={{ position: 'absolute', inset: 0 }}>
            <StickmanPuppet
              character={listenerChar}
              x={268}
              y={1465}
              scale={1.16}
              facing={1}
              frame={localFrame}
              durationInFrames={scene.durationInFrames}
              action="talk_on_phone"
              emotion={getListenerReactionEmotion(scene.emotion)}
              mouth="closed"
              prop="phone"
              isSpeaking={false}
              seated={true}
              seatMode="sofa"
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
          isFinalPart={isFinalPart}
          isLastScene={isLastScene}
          title={title}
          povHeader={povHeader}
          scene={scene}
          localMs={localMs}
          fps={fps}
        />
      </div>
    );
  }

  const isCloseupSpeaker = scene.camera_shot === 'closeup_speaker';
  const isCloseupListener = scene.camera_shot === 'closeup_listener';
  const isSoloShot = isCloseupSpeaker || isCloseupListener;

  const focusIndex = isCloseupListener && listenerIdx >= 0 ? listenerIdx : activeIdx;
  const visibleEntries = isSoloShot
    ? [{ name: present[focusIndex] || scene.active_speaker, originalIdx: focusIndex }]
    : present.map((name, idx) => ({ name, originalIdx: idx }));

  const focusSlot = getSlot(focusIndex, present.length, isSoloShot);
  const cam = getCameraTransform(
    scene.camera_shot,
    localFrame,
    scene.durationInFrames,
    focusSlot.x,
    focusSlot.y,
    scene.background
  );

  const renderCast = (filterBehindDesk: boolean) => (
    <svg
      width={1080}
      height={1920}
      viewBox="0 0 1080 1920"
      style={{ position: 'absolute', inset: 0 }}
    >
      {visibleEntries.map(({ name, originalIdx }) => {
        const slot = getSlot(originalIdx, present.length, isSoloShot);
        if (slot.behindDesk !== filterBehindDesk) return null;

        const char = resolveCharacter(name, characters);
        const isSpeaker = name.toLowerCase() === scene.active_speaker.toLowerCase();
        const actingSpeaker = !scene.is_reaction_beat && isSpeaker;

        return (
          <StickmanPuppet
            key={`${char.id}_${originalIdx}`}
            character={char}
            x={slot.x}
            y={slot.y}
            scale={slot.scale}
            facing={slot.facing}
            frame={localFrame}
            durationInFrames={scene.durationInFrames}
            action={
              isSpeaker
                ? scene.action
                : isCloseupListener
                  ? scene.action
                  : 'idle'
            }
            emotion={
              isSpeaker
                ? scene.emotion
                : isCloseupListener
                  ? scene.emotion
                  : getListenerReactionEmotion(scene.emotion)
            }
            mouth={actingSpeaker ? mouth : 'closed'}
            prop={isSpeaker || isCloseupListener ? scene.prop : 'none'}
            propLabel={isSpeaker || isCloseupListener ? scene.prop_label : undefined}
            isSpeaking={actingSpeaker}
            isReactionBeat={scene.is_reaction_beat}
            seated={slot.seated}
            seatMode={slot.seatMode}
            behindDesk={slot.behindDesk}
          />
        );
      })}
    </svg>
  );

  const isBoom = scene.sfx === 'vine_boom';
  const boomDecay = isBoom && localFrame < 14 ? Math.max(0, 1 - localFrame / 14) : 0;
  const boomShakeX = boomDecay > 0 ? Math.sin(localFrame * 2.4) * 9 * boomDecay : 0;
  const boomShakeY = boomDecay > 0 ? Math.cos(localFrame * 2.9) * 6 * boomDecay : 0;
  const whooshSlideX =
    scene.sfx === 'whoosh'
      ? interpolate(localFrame, [0, 7], [48, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.out(Easing.cubic),
        })
      : 0;

  return (
    <div style={{ position: 'relative', width: 1080, height: 1920, overflow: 'hidden' }}>
      <div
        style={{
          width: 1080,
          height: 1920,
          transform: `translate(${cam.translateX + boomShakeX + whooshSlideX}px, ${cam.translateY + boomShakeY}px) scale(${cam.scale})`,
          transformOrigin: '540px 960px',
        }}
      >
        <BackgroundLayer background={scene.background} />
        {renderCast(true)}
        <ForegroundFurniture background={scene.background} />
        {renderCast(false)}
      </div>

      {/* Subtle clean vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background:
            'radial-gradient(ellipse at 50% 45%, rgba(15,23,42,0) 54%, rgba(15,23,42,0.12) 100%)',
        }}
      />

      {isBoom && boomDecay > 0 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background:
              'radial-gradient(circle, rgba(15,23,42,0) 48%, rgba(15,23,42,0.28) 100%)',
            opacity: boomDecay,
          }}
        />
      )}

      <SceneCalloutLayer callout={scene.callout} frame={localFrame} fps={fps} />

      <Overlays
        partNumber={partNumber}
        isFinalPart={isFinalPart}
        isLastScene={isLastScene}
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
      {props.bgmPath ? <Audio src={props.bgmPath} volume={0.13} loop /> : null}
      {props.scenes.map((scene, idx) => (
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
            isFinalPart={props.isFinalPart}
            isLastScene={idx === props.scenes.length - 1}
            title={props.title}
            povHeader={props.povHeader}
          />
        </Sequence>
      ))}
    </div>
  );
};
