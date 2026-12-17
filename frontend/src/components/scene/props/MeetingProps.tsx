import { useEffect, useMemo, useState } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  MEETING_CHAIRS,
  type MeetingChairSpec,
} from '../../../config/officeLayout.ts';
import { useOfficeStore } from '../../../store/useOfficeStore.ts';

function createPresentationScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 288;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#2E2E34';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32);

    ctx.fillStyle = '#3F7D58';
    ctx.fillRect(46, 48, 72, 8);

    ctx.fillStyle = '#F4F4F5';
    ctx.font = '600 32px Inter, system-ui, sans-serif';
    ctx.fillText('RUANG MEETING — TEAM SYNC', 46, 98);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '400 18px Inter, system-ui, sans-serif';
    ctx.fillText('Live room chat, shared agenda notes, and audio status', 46, 138);

    for (let i = 0; i < 3; i += 1) {
      const x = 46 + i * 232;
      ctx.fillStyle = '#202024';
      ctx.fillRect(x, 174, 210, 68);
      ctx.fillStyle = '#529970';
      ctx.fillRect(x, 174, 210, 4);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function MeetingChair({
  chair,
  isSeatedBySelf,
  isOccupiedByOther,
  canInteract,
  onSelect,
}: {
  chair: MeetingChairSpec;
  isSeatedBySelf: boolean;
  isOccupiedByOther: boolean;
  canInteract: boolean;
  onSelect: (chair: MeetingChairSpec) => void;
}) {
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hovered]);

  const backrestColor = isOccupiedByOther
    ? '#2B3B32'
    : hovered || isSeatedBySelf
      ? '#529970'
      : '#3F7D58';

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (!canInteract || isOccupiedByOther) {
      return;
    }
    onSelect(chair);
  };

  return (
    <group
      position={chair.chairPosition}
      rotation={[0, chair.rotationY, 0]}
      onClick={handleClick}
      onPointerOver={(event) => {
        event.stopPropagation();
        if (canInteract && !isOccupiedByOther) {
          setHovered(true);
        }
      }}
      onPointerOut={(event) => {
        event.stopPropagation();
        setHovered(false);
      }}
    >
      <mesh position={[0, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 0.4, 8]} />
        <meshStandardMaterial color="#27272A" metalness={0.3} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <cylinderGeometry args={[0.26, 0.26, 0.04, 5]} />
        <meshStandardMaterial color="#27272A" metalness={0.3} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.52, 0.08, 0.5]} />
        <meshStandardMaterial color="#2E2E34" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.74, -0.22]} castShadow>
        <boxGeometry args={[0.48, 0.48, 0.07]} />
        <meshStandardMaterial color={backrestColor} roughness={0.7} />
      </mesh>
    </group>
  );
}

export function MeetingProps() {
  const screenTexture = useMemo(() => createPresentationScreenTexture(), []);
  const currentRoomId = useOfficeStore((state) => state.currentRoomId);
  const activeModal = useOfficeStore((state) => state.activeModal);
  const seatedChairId = useOfficeStore((state) => state.seatedChairId);
  const remotePlayers = useOfficeStore((state) => state.remotePlayers);
  const sitOnChair = useOfficeStore((state) => state.sitOnChair);
  const standUpFromChair = useOfficeStore((state) => state.standUpFromChair);

  useEffect(() => {
    return () => {
      screenTexture.dispose();
    };
  }, [screenTexture]);

  const occupiedSeatIds = useMemo(() => {
    const ids = new Set<string>();
    for (const player of Object.values(remotePlayers)) {
      if (player.seatId) {
        ids.add(player.seatId);
      }
    }
    return ids;
  }, [remotePlayers]);

  const canInteract = currentRoomId === 'meeting' && activeModal === null;

  const handleSelectChair = (chair: MeetingChairSpec) => {
    if (seatedChairId === chair.id) {
      standUpFromChair();
      return;
    }
    sitOnChair(chair.id);
  };

  return (
    <group>
      {/* Large central conference table */}
      <group position={[0, 0, -8.0]}>
        <mesh position={[0, 0.74, 0]} castShadow receiveShadow>
          <boxGeometry args={[5.0, 0.08, 2.0]} />
          <meshStandardMaterial color="#A88968" roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.788, 0]} receiveShadow>
          <boxGeometry args={[3.4, 0.012, 0.96]} />
          <meshStandardMaterial color="#232329" roughness={0.8} />
        </mesh>
        <mesh position={[-1.9, 0.36, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.14, 0.72, 1.4]} />
          <meshStandardMaterial color="#26262B" roughness={0.55} metalness={0.25} />
        </mesh>
        <mesh position={[1.9, 0.36, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.14, 0.72, 1.4]} />
          <meshStandardMaterial color="#26262B" roughness={0.55} metalness={0.25} />
        </mesh>
      </group>

      {/* 8 surrounding conference chairs */}
      {MEETING_CHAIRS.map((chair) => (
        <MeetingChair
          key={chair.id}
          chair={chair}
          isSeatedBySelf={seatedChairId === chair.id}
          isOccupiedByOther={occupiedSeatIds.has(chair.id)}
          canInteract={canInteract}
          onSelect={handleSelectChair}
        />
      ))}

      {/* Large wall-mounted presentation screen on North wall */}
      <group position={[0, 1.5, -12.82]}>
        <mesh castShadow>
          <boxGeometry args={[5.4, 1.78, 0.08]} />
          <meshStandardMaterial color="#242429" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.052]}>
          <planeGeometry args={[5.18, 1.6]} />
          <meshBasicMaterial map={screenTexture} />
        </mesh>
      </group>

      {/* West side credenza */}
      <group position={[-5.3, 0, -11.4]}>
        <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.68, 0.84, 1.75]} />
          <meshStandardMaterial color="#323238" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0.85, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.74, 0.04, 1.82]} />
          <meshStandardMaterial color="#9C7E5E" roughness={0.65} />
        </mesh>
      </group>
    </group>
  );
}
