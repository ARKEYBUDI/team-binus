function CornerPlanter({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.38, 0.3, 0.5, 16]} />
        <meshStandardMaterial color="#E5E1D8" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.51, 0]}>
        <cylinderGeometry args={[0.33, 0.33, 0.04, 16]} />
        <meshStandardMaterial color="#3B322C" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.85, 0]} castShadow>
        <dodecahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial color="#3F7D58" roughness={0.78} />
      </mesh>
      <mesh position={[-0.18, 1.06, 0.12]} castShadow>
        <dodecahedronGeometry args={[0.26, 0]} />
        <meshStandardMaterial color="#529970" roughness={0.78} />
      </mesh>
    </group>
  );
}

function SideLoungeBench({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.3, 0.12, 0.92]} />
        <meshStandardMaterial color="#9C7E5E" roughness={0.65} />
      </mesh>
      <mesh position={[-0.9, 0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.12, 0.4, 0.78]} />
        <meshStandardMaterial color="#26262B" roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh position={[0.9, 0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.12, 0.4, 0.78]} />
        <meshStandardMaterial color="#26262B" roughness={0.6} metalness={0.2} />
      </mesh>
    </group>
  );
}

export function LobbyProps() {
  return (
    <group>
      {/* Central muted sage rug (non-overlapping border + inner layers) */}
      <mesh position={[0, 0.006, 5.8]} receiveShadow>
        <boxGeometry args={[5.66, 0.008, 3.86]} />
        <meshStandardMaterial color="#3D5948" roughness={0.92} />
      </mesh>
      <mesh position={[0, 0.014, 5.8]} receiveShadow>
        <boxGeometry args={[5.4, 0.008, 3.6]} />
        <meshStandardMaterial color="#4E6E5B" roughness={0.92} />
      </mesh>

      {/* Flanking lounge benches leaving center doorway to Workspace Wing open */}
      <SideLoungeBench position={[-3.8, 0, 9.6]} />
      <SideLoungeBench position={[3.8, 0, 9.6]} />

      {/* Corner planters */}
      <CornerPlanter position={[-4.8, 0, 10.6]} />
      <CornerPlanter position={[4.8, 0, 10.6]} />
    </group>
  );
}
