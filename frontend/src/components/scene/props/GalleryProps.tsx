import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { GALLERY_FRAME_SLOTS } from '../../../config/officeLayout.ts';
import { useOfficeStore } from '../../../store/useOfficeStore.ts';
import type { UserProfile } from '../../../types/office.ts';

function createMonogramTexture(profile: UserProfile): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#202024';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = profile.avatar_color || '#3F7D58';
    ctx.beginPath();
    ctx.arc(128, 134, 62, 0, Math.PI * 2);
    ctx.fill();

    const initials = profile.full_name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');

    ctx.fillStyle = '#F4F4F5';
    ctx.font = '600 44px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials || 'TM', 128, 136);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '500 18px Inter, system-ui, sans-serif';
    ctx.fillText(profile.division.slice(0, 20), 128, 250);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createNameplateTexture(fullName: string, division: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 88;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#3F7D58';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

    ctx.fillStyle = '#F4F4F5';
    ctx.font = '600 24px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fullName.slice(0, 20), 160, 36);

    ctx.fillStyle = '#A1A1AA';
    ctx.font = '500 18px Inter, system-ui, sans-serif';
    ctx.fillText(division.slice(0, 24), 160, 66);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function MemberWallFrame({
  profile,
  position,
  rotationY,
  interactPosition,
  isHighlighted,
}: {
  profile: UserProfile;
  position: [number, number, number];
  rotationY: number;
  interactPosition: [number, number, number];
  isHighlighted: boolean;
}) {
  const fallbackTexture = useMemo(() => createMonogramTexture(profile), [profile]);
  const plaqueTexture = useMemo(
    () => createNameplateTexture(profile.full_name, profile.division),
    [profile.full_name, profile.division],
  );
  const [photoTexture, setPhotoTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let active = true;
    let loadedTex: THREE.Texture | null = null;
    if (!profile.avatar_url) {
      setPhotoTexture(null);
      return;
    }

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      profile.avatar_url,
      (tex) => {
        if (!active) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        loadedTex = tex;
        setPhotoTexture(tex);
      },
      undefined,
      () => {
        if (active) setPhotoTexture(null);
      },
    );

    return () => {
      active = false;
      if (loadedTex) {
        loadedTex.dispose();
      }
    };
  }, [profile.avatar_url]);

  useEffect(() => {
    return () => {
      fallbackTexture.dispose();
      plaqueTexture.dispose();
    };
  }, [fallbackTexture, plaqueTexture]);

  return (
    <group>
      <group position={position} rotation={[0, rotationY, 0]}>
        {/* Frame housing */}
        <mesh castShadow>
          <boxGeometry args={[1.04, 1.24, 0.08]} />
          <meshStandardMaterial
            color={isHighlighted ? '#3F7D58' : '#242429'}
            roughness={0.55}
          />
        </mesh>
        {/* Portrait canvas */}
        <mesh position={[0, 0, 0.052]}>
          <planeGeometry args={[0.88, 1.08]} />
          <meshBasicMaterial map={photoTexture ?? fallbackTexture} />
        </mesh>
        {/* Top gallery light bar */}
        <mesh position={[0, 0.7, 0.1]}>
          <boxGeometry args={[0.68, 0.04, 0.12]} />
          <meshStandardMaterial color="#E5E1D8" roughness={0.4} />
        </mesh>
        {/* Name & division plaque below frame */}
        <mesh position={[0, -0.82, 0.052]}>
          <planeGeometry args={[0.96, 0.26]} />
          <meshBasicMaterial map={plaqueTexture} />
        </mesh>
      </group>

      {/* Floor proximity ring when highlighted */}
      <mesh position={[interactPosition[0], 0.022, interactPosition[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.45, 0.52, 24]} />
        <meshBasicMaterial
          color={isHighlighted ? '#529970' : '#3F7D58'}
          transparent
          opacity={isHighlighted ? 0.7 : 0.22}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
    </group>
  );
}

export function GalleryProps() {
  const galleryProfiles = useOfficeStore((state) => state.galleryProfiles);
  const proximityPrompt = useOfficeStore((state) => state.proximityPrompt);

  const visibleProfiles = galleryProfiles.slice(0, GALLERY_FRAME_SLOTS.length);

  return (
    <group>
      {/* Center architectural sculpture pedestal */}
      <group position={[-12.0, 0, 6.8]}>
        <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.25, 0.96, 1.25]} />
          <meshStandardMaterial color="#2B2B32" roughness={0.7} />
        </mesh>
        <mesh position={[0, 1.24, 0]} castShadow>
          <octahedronGeometry args={[0.38, 0]} />
          <meshStandardMaterial color="#529970" roughness={0.42} metalness={0.25} />
        </mesh>
      </group>

      {/* Dynamic Team Portrait Frames */}
      {visibleProfiles.map((profile, idx) => {
        const slot = GALLERY_FRAME_SLOTS[idx];
        const isHighlighted = proximityPrompt?.id === `gallery-frame-${profile.id}`;
        return (
          <MemberWallFrame
            key={profile.id}
            profile={profile}
            position={slot.position}
            rotationY={slot.rotationY}
            interactPosition={slot.interactPosition}
            isHighlighted={isHighlighted}
          />
        );
      })}
    </group>
  );
}
