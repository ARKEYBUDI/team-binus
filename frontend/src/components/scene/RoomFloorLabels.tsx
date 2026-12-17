import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { ROOMS } from '../../config/officeLayout.ts';

function createFloorLabelTexture(title: string, subtitle: string, accentColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle grounded architectural pill plate
    ctx.fillStyle = 'rgba(24, 24, 27, 0.1)';
    ctx.beginPath();
    ctx.roundRect(16, 16, canvas.width - 32, canvas.height - 32, 16);
    ctx.fill();

    // Accent bar on left
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(36, 40, 8, 64, 4);
    ctx.fill();

    // Room title
    ctx.fillStyle = '#27272A';
    ctx.font = '600 32px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(title.toUpperCase(), 62, 58);

    // Room subtitle
    ctx.fillStyle = '#52525B';
    ctx.font = '500 20px Inter, system-ui, sans-serif';
    ctx.fillText(subtitle, 62, 96);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function FloorLabelPlaque({
  name,
  subtitle,
  accentColor,
  position,
}: {
  name: string;
  subtitle: string;
  accentColor: string;
  position: [number, number, number];
}) {
  const texture = useMemo(
    () => createFloorLabelTexture(name, subtitle, accentColor),
    [name, subtitle, accentColor],
  );

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <mesh position={[position[0], 0.018, position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[3.4, 0.96]} />
      <meshBasicMaterial
        map={texture}
        transparent
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
      />
    </mesh>
  );
}

export function RoomFloorLabels() {
  return (
    <group>
      {ROOMS.map((room) => (
        <FloorLabelPlaque
          key={room.id}
          name={room.name}
          subtitle={room.subtitle}
          accentColor={room.accentColor}
          position={room.labelPosition}
        />
      ))}
    </group>
  );
}
