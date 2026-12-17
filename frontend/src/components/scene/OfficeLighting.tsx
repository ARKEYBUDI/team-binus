export function OfficeLighting() {
  return (
    <>
      <color attach="background" args={['#141417']} />
      <hemisphereLight args={['#F5F0E8', '#26262B', 0.88]} />
      <directionalLight
        position={[14, 28, 18]}
        intensity={1.35}
        color="#FFF8EE"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-camera-near={4}
        shadow-camera-far={75}
        shadow-bias={-0.0002}
        shadow-normalBias={0.04}
      />
      <directionalLight position={[-16, 14, -12]} intensity={0.34} color="#D6E0EA" />
    </>
  );
}
