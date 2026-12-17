import { ROOMS, WALL_SEGMENTS } from '../../config/officeLayout.ts';

export function OfficeArchitecture() {
  const specializedRooms = ROOMS.filter((room) => room.id !== 'lobby');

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

        const capY = wall.position[1] + wall.size[1] / 2 + 0.03;
        return (
          <group key={wall.id}>
            <mesh position={wall.position} castShadow receiveShadow>
              <boxGeometry args={wall.size} />
              <meshStandardMaterial color="#E8E5DF" roughness={0.82} />
            </mesh>
            <mesh position={[wall.position[0], capY, wall.position[2]]} receiveShadow>
              <boxGeometry args={[wall.size[0], 0.06, wall.size[2]]} />
              <meshStandardMaterial color="#2B2B30" roughness={0.7} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
