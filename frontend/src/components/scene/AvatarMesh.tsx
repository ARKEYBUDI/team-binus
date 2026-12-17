import { Html } from '@react-three/drei';
import type * as THREE from 'three';

interface AvatarMeshProps {
  name: string;
  color: string;
  isLocal?: boolean;
  isSitting?: boolean;
  leftLegRef: React.RefObject<THREE.Mesh | null>;
  rightLegRef: React.RefObject<THREE.Mesh | null>;
  leftArmRef: React.RefObject<THREE.Mesh | null>;
  rightArmRef: React.RefObject<THREE.Mesh | null>;
}

export function AvatarMesh({
  name,
  color,
  isLocal = false,
  isSitting = false,
  leftLegRef,
  rightLegRef,
  leftArmRef,
  rightArmRef,
}: AvatarMeshProps) {
  const torsoY = isSitting ? 0.72 : 0.84;
  const collarY = isSitting ? 1.03 : 1.15;
  const armY = isSitting ? 0.72 : 0.84;
  const headY = isSitting ? 1.3 : 1.42;
  const labelY = isSitting ? 1.94 : 2.08;
  const legY = isSitting ? 0.38 : 0.28;
  const legZ = isSitting ? 0.2 : 0;

  return (
    <>
      {/* Ground presence ring */}
      <mesh position={[0, 0.024, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.36, 0.45, 32]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={isSitting ? 0.24 : isLocal ? 0.72 : 0.48}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>

      {/* Left & Right Legs */}
      <mesh ref={leftLegRef} position={[-0.12, legY, legZ]} castShadow>
        <capsuleGeometry args={[0.08, 0.3, 6, 10]} />
        <meshStandardMaterial color="#27272C" roughness={0.8} />
      </mesh>
      <mesh ref={rightLegRef} position={[0.12, legY, legZ]} castShadow>
        <capsuleGeometry args={[0.08, 0.3, 6, 10]} />
        <meshStandardMaterial color="#27272C" roughness={0.8} />
      </mesh>

      {/* Torso */}
      <mesh position={[0, torsoY, 0]} castShadow>
        <capsuleGeometry args={[0.24, 0.42, 8, 14]} />
        <meshStandardMaterial color={color} roughness={0.65} />
      </mesh>

      {/* Subtle collar detail */}
      <mesh position={[0, collarY, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.17, 0.08, 12]} />
        <meshStandardMaterial color="#242429" roughness={0.7} />
      </mesh>

      {/* Left & Right Arms */}
      <mesh ref={leftArmRef} position={[-0.31, armY, 0]} castShadow>
        <capsuleGeometry args={[0.065, 0.34, 6, 10]} />
        <meshStandardMaterial color={color} roughness={0.68} />
      </mesh>
      <mesh ref={rightArmRef} position={[0.31, armY, 0]} castShadow>
        <capsuleGeometry args={[0.065, 0.34, 6, 10]} />
        <meshStandardMaterial color={color} roughness={0.68} />
      </mesh>

      {/* Head & directional visor */}
      <group position={[0, headY, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.21, 16, 16]} />
          <meshStandardMaterial color="#EFEAE2" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.02, 0.16]} castShadow>
          <boxGeometry args={[0.22, 0.07, 0.08]} />
          <meshStandardMaterial color="#202024" roughness={0.45} />
        </mesh>
      </group>

      {/* Floating name tag */}
      <Html position={[0, labelY, 0]} center zIndexRange={[10, 0]}>
        <div className="pointer-events-none flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#2E2E34] bg-[#18181B]/95 px-2.5 py-0.5 text-[11px] font-medium tracking-wide text-[#F4F4F5] shadow-md">
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: color }}
          />
          <span>{name || 'Guest'}</span>
        </div>
      </Html>
    </>
  );
}
