import { ROOMS, WALL_HEIGHT, WALL_SEGMENTS } from '../../config/officeLayout.ts';
import { useOfficeStore } from '../../store/useOfficeStore.ts';

export function OfficeArchitecture() {
  const cameraMode = useOfficeStore((state) => state.cameraMode);
  const specializedRooms = ROOMS.filter((room) => room.id !== 'lobby');
  const isFpp = cameraMode === 'fpp';

  return (
    <group>
      {/* Grounded architectural foundation plinth (36.6m x 36.1m, top at y = -0.05) */}
      <mesh position={[0, -0.25, 4.75]} receiveShadow>
        <boxGeometry args={[36.6, 0.4, 36.1]} />
        <meshStandardMaterial color="#222227" roughness={0.92} />
      </mesh>

      {/* Central Lobby floors: North Concourse + Lounge + Workspace Hallway (disjoint at y = 0) */}
      <mesh position={[0, 0, -0.75]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[36, 4.5]} />
        <meshStandardMaterial color="#D8D5CE" roughness={0.86} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0, 6.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12, 10]} />
        <meshStandardMaterial color="#D8D5CE" roughness={0.86} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0, 13.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[36, 3.0]} />
        <meshStandardMaterial color="#D4D1C9" roughness={0.86} metalness={0.04} />
      </mesh>

      {/* 8 Specialized Room Floors (disjoint from Lobby at y = 0) */}
      {specializedRooms.map((room) => {
        const width = room.bounds.maxX - room.bounds.minX;
        const depth = room.bounds.maxZ - room.bounds.minZ;
        const centerX = (room.bounds.minX + room.bounds.maxX) / 2;
        const centerZ = (room.bounds.minZ + room.bounds.maxZ) / 2;

        return (
          <mesh
            key={room.id}
            position={[centerX, 0, centerZ]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <planeGeometry args={[width, depth]} />
            <meshStandardMaterial color={room.floorColor} roughness={0.86} metalness={0.04} />
          </mesh>
        );
      })}

      {/* Doorway threshold strips */}
      <mesh position={[-12, 0.008, -3]} receiveShadow>
        <boxGeometry args={[3.2, 0.006, 0.32]} />
        <meshStandardMaterial color="#B5B1A8" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.008, -3]} receiveShadow>
        <boxGeometry args={[3.6, 0.006, 0.32]} />
        <meshStandardMaterial color="#B5B1A8" roughness={0.75} />
      </mesh>
      <mesh position={[12, 0.008, -3]} receiveShadow>
        <boxGeometry args={[3.2, 0.006, 0.32]} />
        <meshStandardMaterial color="#B5B1A8" roughness={0.75} />
      </mesh>
      <mesh position={[-12, 0.008, 1.5]} receiveShadow>
        <boxGeometry args={[3.2, 0.006, 0.32]} />
        <meshStandardMaterial color="#B5B1A8" roughness={0.75} />
      </mesh>
      <mesh position={[12, 0.008, 1.5]} receiveShadow>
        <boxGeometry args={[3.2, 0.006, 0.32]} />
        <meshStandardMaterial color="#B5B1A8" roughness={0.75} />
      </mesh>
      <mesh position={[-6, 0.008, 6.4]} receiveShadow>
        <boxGeometry args={[0.32, 0.006, 3.2]} />
        <meshStandardMaterial color="#B5B1A8" roughness={0.75} />
      </mesh>
      <mesh position={[6, 0.008, 6.4]} receiveShadow>
        <boxGeometry args={[0.32, 0.006, 3.2]} />
        <meshStandardMaterial color="#B5B1A8" roughness={0.75} />
      </mesh>
      {/* Workspace Hallway & Private Office thresholds */}
      <mesh position={[0, 0.008, 11.5]} receiveShadow>
        <boxGeometry args={[3.6, 0.006, 0.32]} />
        <meshStandardMaterial color="#B5B1A8" roughness={0.75} />
      </mesh>
      <mesh position={[-12, 0.008, 14.5]} receiveShadow>
        <boxGeometry args={[3.2, 0.006, 0.32]} />
        <meshStandardMaterial color="#B5B1A8" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.008, 14.5]} receiveShadow>
        <boxGeometry args={[3.6, 0.006, 0.32]} />
        <meshStandardMaterial color="#B5B1A8" roughness={0.75} />
      </mesh>
      <mesh position={[12, 0.008, 14.5]} receiveShadow>
        <boxGeometry args={[3.2, 0.006, 0.32]} />
        <meshStandardMaterial color="#B5B1A8" roughness={0.75} />
      </mesh>

      {/* Walls & Glass Partitions */}
      {WALL_SEGMENTS.map((wall) => {
        if (wall.isGlassPartition) {
          const [wx, , wz] = wall.position;
          const [width, , depth] = wall.size;
          return (
            <group key={wall.id}>
              {/* Lower solid plaster wainscot */}
              <mesh position={[wx, 0.425, wz]} castShadow receiveShadow>
                <boxGeometry args={[width, 0.85, depth]} />
                <meshStandardMaterial color="#E8E5DF" roughness={0.82} />
              </mesh>
              {/* Charcoal steel sill trim */}
              <mesh position={[wx, 0.87, wz]} receiveShadow>
                <boxGeometry args={[width, 0.04, depth]} />
                <meshStandardMaterial color="#2B2B30" roughness={0.65} />
              </mesh>
              {/* Frosted architectural glass panel */}
              <mesh position={[wx, 1.6, wz]}>
                <boxGeometry args={[Math.max(0.2, width - 0.12), 1.42, 0.06]} />
                <meshStandardMaterial
                  color="#CFE0DA"
                  transparent
                  opacity={0.3}
                  roughness={0.18}
                  metalness={0.08}
                  depthWrite={false}
                />
              </mesh>
              {/* Left & Right charcoal frame mullions */}
              <mesh position={[wx - width / 2 + 0.04, 1.6, wz]} castShadow>
                <boxGeometry args={[0.08, 1.42, depth]} />
                <meshStandardMaterial color="#2B2B30" roughness={0.65} />
              </mesh>
              <mesh position={[wx + width / 2 - 0.04, 1.6, wz]} castShadow>
                <boxGeometry args={[0.08, 1.42, depth]} />
                <meshStandardMaterial color="#2B2B30" roughness={0.65} />
              </mesh>
              {/* Top charcoal header beam */}
              <mesh position={[wx, 2.38, wz]} castShadow receiveShadow>
                <boxGeometry args={[width, 0.14, depth]} />
                <meshStandardMaterial color="#2B2B30" roughness={0.7} />
              </mesh>
            </group>
          );
        }

        const wallHeight = wall.isCutaway && isFpp ? WALL_HEIGHT : wall.size[1];
        const wallY = wall.isCutaway && isFpp ? WALL_HEIGHT / 2 : wall.position[1];
        const capY = wallY + wallHeight / 2 + 0.03;
        return (
          <group key={wall.id}>
            <mesh position={[wall.position[0], wallY, wall.position[2]]} castShadow receiveShadow>
              <boxGeometry args={[wall.size[0], wallHeight, wall.size[2]]} />
              <meshStandardMaterial color="#E8E5DF" roughness={0.82} />
            </mesh>
            <mesh position={[wall.position[0], capY, wall.position[2]]} receiveShadow>
              <boxGeometry args={[wall.size[0], 0.06, wall.size[2]]} />
              <meshStandardMaterial color="#2B2B30" roughness={0.7} />
            </mesh>
          </group>
        );
      })}

      {/* Enclosed Interior Ceiling & Architectural LED Beams (FPP Mode Only) */}
      {isFpp && (
        <group>
          <mesh position={[0, 2.95, 4.75]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[36.2, 35.7]} />
            <meshStandardMaterial color="#EAE7E1" roughness={0.92} />
          </mesh>
          {[-8.0, -0.75, 6.5, 13.0, 18.5].map((beamZ) => (
            <group key={beamZ}>
              <mesh position={[0, 2.88, beamZ]}>
                <boxGeometry args={[35.8, 0.1, 0.18]} />
                <meshStandardMaterial color="#2B2B30" roughness={0.7} />
              </mesh>
              {[-12, 0, 12].map((lx) => (
                <mesh key={lx} position={[lx, 2.91, beamZ + 0.28]}>
                  <boxGeometry args={[2.6, 0.03, 0.16]} />
                  <meshBasicMaterial color="#F8F6F0" />
                </mesh>
              ))}
            </group>
          ))}
        </group>
      )}
    </group>
  );
}
