import { useEffect, useRef, useState } from 'react';
import {
  Armchair,
  Briefcase,
  Code2,
  Compass,
  Cpu,
  Eye,
  FolderArchive,
  Frame,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Shield,
  Users,
  Wifi,
  WifiOff,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ROOMS } from '../../config/officeLayout.ts';
import {
  localAvatarRef,
  remoteAvatarsRef,
  useOfficeStore,
} from '../../store/useOfficeStore.ts';
import type { ConnectionStatus, RemotePlayerMeta, RoomId } from '../../types/office.ts';

function getRoomIcon(roomId: RoomId) {
  switch (roomId) {
    case 'meeting':
      return MessageSquare;
    case 'dokumen':
      return FolderArchive;
    case 'robotik':
      return Cpu;
    case 'software':
      return Code2;
    case 'galeri':
      return Frame;
    case 'admin_room':
      return Briefcase;
    case 'member_room_1':
    case 'member_room_2':
      return Laptop;
    case 'lobby':
    default:
      return Compass;
  }
}

function getRoomLabel(roomId: RoomId): string {
  return ROOMS.find((room) => room.id === roomId)?.name ?? 'Central Lobby';
}

function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  if (status === 'connected') {
    return (
      <div className="hidden items-center gap-2 rounded-lg border border-[#2E2E34] bg-[#18181B]/95 px-3 py-2 text-xs font-medium text-[#F4F4F5] shadow-lg sm:flex">
        <Wifi className="h-3.5 w-3.5 text-[#529970]" aria-hidden="true" />
        <span>Connected</span>
      </div>
    );
  }
  if (status === 'connecting' || status === 'reconnecting') {
    return (
      <div className="hidden items-center gap-2 rounded-lg border border-[#2E2E34] bg-[#18181B]/95 px-3 py-2 text-xs font-medium text-[#F4F4F5] shadow-lg sm:flex">
        <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#B08A3E]" aria-hidden="true" />
        <span>{status === 'connecting' ? 'Connecting' : 'Reconnecting'}</span>
      </div>
    );
  }
  return (
    <div className="hidden items-center gap-2 rounded-lg border border-[#2E2E34] bg-[#18181B]/95 px-3 py-2 text-xs font-medium text-[#A1A1AA] shadow-lg sm:flex">
      <WifiOff className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
      <span>Offline</span>
    </div>
  );
}

function Minimap({
  currentRoomId,
  localColor,
  remoteList,
}: {
  currentRoomId: RoomId;
  localColor: string;
  remoteList: RemotePlayerMeta[];
}) {
  const dotRef = useRef<SVGCircleElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  const remoteDotRefs = useRef<Map<string, SVGCircleElement>>(new Map());

  useEffect(() => {
    let frameId = 0;
    const syncPositions = () => {
      if (dotRef.current && ringRef.current) {
        const cx = localAvatarRef.x.toFixed(2);
        const cy = localAvatarRef.z.toFixed(2);
        dotRef.current.setAttribute('cx', cx);
        dotRef.current.setAttribute('cy', cy);
        ringRef.current.setAttribute('cx', cx);
        ringRef.current.setAttribute('cy', cy);
      }
      remoteDotRefs.current.forEach((circleEl, id) => {
        const transform = remoteAvatarsRef.get(id);
        if (transform) {
          circleEl.setAttribute('cx', transform.x.toFixed(2));
          circleEl.setAttribute('cy', transform.z.toFixed(2));
        }
      });
      frameId = window.requestAnimationFrame(syncPositions);
    };
    frameId = window.requestAnimationFrame(syncPositions);
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, []);

  const specialized = ROOMS.filter((r) => r.id !== 'lobby');

  return (
    <div className="rounded-lg border border-[#2E2E34] bg-[#18181B]/95 p-3 shadow-lg">
      <div className="mb-2 flex items-center justify-between gap-4">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA]">
          Floorplan
        </span>
        <span className="text-[11px] font-medium text-[#529970]">
          {getRoomLabel(currentRoomId)}
        </span>
      </div>
      <svg
        viewBox="-19 -14 38 37.5"
        className="h-44 w-52 rounded border border-[#2E2E34] bg-[#141417]"
        aria-label="8-Room Office architectural minimap"
      >
        {/* Central Lobby & Workspace Hallway background */}
        <rect
          x={-18}
          y={-3}
          width={36}
          height={4.5}
          fill={currentRoomId === 'lobby' ? 'rgba(63, 125, 88, 0.2)' : '#202024'}
          stroke={currentRoomId === 'lobby' ? '#529970' : '#2E2E34'}
          strokeWidth={0.2}
        />
        <rect
          x={-6}
          y={1.5}
          width={12}
          height={10}
          fill={currentRoomId === 'lobby' ? 'rgba(63, 125, 88, 0.2)' : '#202024'}
          stroke={currentRoomId === 'lobby' ? '#529970' : '#2E2E34'}
          strokeWidth={0.2}
        />
        <rect
          x={-18}
          y={11.5}
          width={36}
          height={3.0}
          fill={currentRoomId === 'lobby' ? 'rgba(63, 125, 88, 0.2)' : '#202024'}
          stroke={currentRoomId === 'lobby' ? '#529970' : '#2E2E34'}
          strokeWidth={0.2}
        />

        {/* 8 Specialized rooms */}
        {specialized.map((room) => {
          const width = room.bounds.maxX - room.bounds.minX;
          const height = room.bounds.maxZ - room.bounds.minZ;
          const isActive = room.id === currentRoomId;
          return (
            <rect
              key={room.id}
              x={room.bounds.minX}
              y={room.bounds.minZ}
              width={width}
              height={height}
              fill={isActive ? 'rgba(63, 125, 88, 0.25)' : '#202024'}
              stroke={isActive ? '#529970' : '#2E2E34'}
              strokeWidth={isActive ? 0.3 : 0.2}
            />
          );
        })}

        {/* Doorways */}
        <line x1={-13.6} y1={-3} x2={-10.4} y2={-3} stroke="#141417" strokeWidth={0.42} />
        <line x1={-1.8} y1={-3} x2={1.8} y2={-3} stroke="#141417" strokeWidth={0.42} />
        <line x1={10.4} y1={-3} x2={13.6} y2={-3} stroke="#141417" strokeWidth={0.42} />
        <line x1={-13.6} y1={1.5} x2={-10.4} y2={1.5} stroke="#141417" strokeWidth={0.42} />
        <line x1={10.4} y1={1.5} x2={13.6} y2={1.5} stroke="#141417" strokeWidth={0.42} />
        <line x1={-6} y1={4.8} x2={-6} y2={8.0} stroke="#141417" strokeWidth={0.42} />
        <line x1={6} y1={4.8} x2={6} y2={8.0} stroke="#141417" strokeWidth={0.42} />
        <line x1={-1.8} y1={11.5} x2={1.8} y2={11.5} stroke="#141417" strokeWidth={0.42} />
        <line x1={-13.6} y1={14.5} x2={-10.4} y2={14.5} stroke="#141417" strokeWidth={0.42} />
        <line x1={-1.8} y1={14.5} x2={1.8} y2={14.5} stroke="#141417" strokeWidth={0.42} />
        <line x1={10.4} y1={14.5} x2={13.6} y2={14.5} stroke="#141417" strokeWidth={0.42} />

        {/* Room short labels */}
        <text x={-12} y={-7.5} fill="#A1A1AA" fontSize="1.35" textAnchor="middle">
          ROBOTIK
        </text>
        <text x={0} y={-7.5} fill="#A1A1AA" fontSize="1.35" textAnchor="middle">
          MEETING
        </text>
        <text x={12} y={-7.5} fill="#A1A1AA" fontSize="1.35" textAnchor="middle">
          SOFTWARE
        </text>
        <text x={-12} y={6.8} fill="#A1A1AA" fontSize="1.35" textAnchor="middle">
          GALERI
        </text>
        <text x={0} y={6.8} fill="#A1A1AA" fontSize="1.35" textAnchor="middle">
          LOBBY
        </text>
        <text x={12} y={6.8} fill="#A1A1AA" fontSize="1.35" textAnchor="middle">
          DOKUMEN
        </text>
        <text x={-12} y={19.0} fill="#A1A1AA" fontSize="1.25" textAnchor="middle">
          MEMBER 1
        </text>
        <text x={0} y={19.0} fill="#A1A1AA" fontSize="1.25" textAnchor="middle">
          ADMIN
        </text>
        <text x={12} y={19.0} fill="#A1A1AA" fontSize="1.25" textAnchor="middle">
          MEMBER 2
        </text>

        {/* Remote avatars */}
        {remoteList.map((player) => (
          <circle
            key={player.id}
            ref={(el) => {
              if (el) {
                remoteDotRefs.current.set(player.id, el);
              } else {
                remoteDotRefs.current.delete(player.id);
              }
            }}
            cx={0}
            cy={5.8}
            r={0.5}
            fill={player.color}
            stroke="#18181B"
            strokeWidth={0.18}
          />
        ))}

        {/* Local avatar */}
        <circle ref={ringRef} cx={0} cy={5.8} r={1.05} fill="rgba(82, 153, 112, 0.28)" />
        <circle
          ref={dotRef}
          cx={0}
          cy={5.8}
          r={0.55}
          fill={localColor}
          stroke="#F4F4F5"
          strokeWidth={0.2}
        />
      </svg>
    </div>
  );
}

export function OfficeHud() {
  const isAuthenticated = useOfficeStore((state) => state.isAuthenticated);
  const profile = useOfficeStore((state) => state.profile);
  const currentRoomId = useOfficeStore((state) => state.currentRoomId);
  const connectionStatus = useOfficeStore((state) => state.connectionStatus);
  const remotePlayers = useOfficeStore((state) => state.remotePlayers);
  const cameraZoom = useOfficeStore((state) => state.cameraZoom);
  const cameraMode = useOfficeStore((state) => state.cameraMode);
  const isPointerLocked = useOfficeStore((state) => state.isPointerLocked);
  const activeModal = useOfficeStore((state) => state.activeModal);
  const showMinimap = useOfficeStore((state) => state.showMinimap);
  const showPresencePanel = useOfficeStore((state) => state.showPresencePanel);
  const proximityPrompt = useOfficeStore((state) => state.proximityPrompt);
  const activeSidePanel = useOfficeStore((state) => state.activeSidePanel);

  const adjustCameraZoom = useOfficeStore((state) => state.adjustCameraZoom);
  const resetCameraZoom = useOfficeStore((state) => state.resetCameraZoom);
  const toggleCameraMode = useOfficeStore((state) => state.toggleCameraMode);
  const toggleMinimap = useOfficeStore((state) => state.toggleMinimap);
  const togglePresencePanel = useOfficeStore((state) => state.togglePresencePanel);
  const setActiveModal = useOfficeStore((state) => state.setActiveModal);
  const setActiveSidePanel = useOfficeStore((state) => state.setActiveSidePanel);
  const openGalleryProfileModal = useOfficeStore((state) => state.openGalleryProfileModal);
  const openRoomUnlockModal = useOfficeStore((state) => state.openRoomUnlockModal);
  const sitOnChair = useOfficeStore((state) => state.sitOnChair);
  const standUpFromChair = useOfficeStore((state) => state.standUpFromChair);
  const logout = useOfficeStore((state) => state.logout);

  const [cameraSwitchNotice, setCameraSwitchNotice] = useState<string | null>(null);
  const mountedCameraRef = useRef(false);

  useEffect(() => {
    if (!mountedCameraRef.current) {
      mountedCameraRef.current = true;
      return;
    }
    setCameraSwitchNotice(
      cameraMode === 'fpp'
        ? 'Mode Kamera: First Person (FPP)'
        : 'Mode Kamera: Third Person (TPP)',
    );
    const timer = window.setTimeout(() => {
      setCameraSwitchNotice(null);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [cameraMode]);

  if (!isAuthenticated || !profile) {
    return null;
  }

  const remoteList = Object.values(remotePlayers);
  const onlineCount = 1 + remoteList.length;
  const activeRoom = ROOMS.find((room) => room.id === currentRoomId) ?? ROOMS[ROOMS.length - 1];
  const RoomIcon = getRoomIcon(activeRoom.id);

  const handlePromptClick = () => {
    if (!proximityPrompt) return;
    if (proximityPrompt.kind === 'dokumen') {
      setActiveModal('dokumen');
    } else if (proximityPrompt.kind === 'robotik') {
      setActiveSidePanel('robotik');
    } else if (proximityPrompt.kind === 'software') {
      setActiveSidePanel('software');
    } else if (proximityPrompt.kind === 'admin_desk') {
      setActiveModal('admin_desk');
    } else if (proximityPrompt.kind === 'member_desk_1') {
      setActiveModal('member_desk_1');
    } else if (proximityPrompt.kind === 'member_desk_2') {
      setActiveModal('member_desk_2');
    } else if (proximityPrompt.kind === 'room_door_locked' && proximityPrompt.roomSlot) {
      openRoomUnlockModal(proximityPrompt.roomSlot);
    } else if (proximityPrompt.kind === 'meeting_chair_sit' && proximityPrompt.seatId) {
      sitOnChair(proximityPrompt.seatId);
    } else if (proximityPrompt.kind === 'meeting_chair_stand') {
      standUpFromChair();
    } else if (proximityPrompt.kind === 'gallery_frame' && proximityPrompt.profile) {
      openGalleryProfileModal(proximityPrompt.profile);
    }
  };

  const canReopenRoomPanel =
    (currentRoomId === 'meeting' ||
      currentRoomId === 'robotik' ||
      currentRoomId === 'software') &&
    activeSidePanel === null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5">
      {/* Minimalist Center Crosshair for FPP Mode */}
      {cameraMode === 'fpp' && activeModal === null && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-1/2 top-1/2 z-10 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F4F4F5]/75 ring-1 ring-[#18181B]/70"
        />
      )}

      {/* Camera Switch Status Toast */}
      {cameraSwitchNotice && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-[#3F7D58] bg-[#18181B]/95 px-3.5 py-1.5 text-xs font-medium text-[#F4F4F5] shadow-xl">
          <Eye className="h-3.5 w-3.5 text-[#529970]" aria-hidden="true" />
          <span>{cameraSwitchNotice}</span>
        </div>
      )}

      {/* Top Bar */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left Room Indicator */}
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-[#2E2E34] bg-[#18181B]/95 px-3.5 py-2.5 shadow-lg">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[#2E2E34] bg-[#202024] text-[#529970]">
            <RoomIcon className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-[#F4F4F5]">
                {activeRoom.name}
              </h1>
              <span className="h-1.5 w-1.5 rounded-full bg-[#529970]" aria-hidden="true" />
            </div>
            <p className="text-xs text-[#A1A1AA]">{activeRoom.subtitle}</p>
          </div>

          {canReopenRoomPanel && (
            <button
              type="button"
              onClick={() =>
                setActiveSidePanel(
                  currentRoomId === 'meeting'
                    ? 'meeting'
                    : currentRoomId === 'robotik'
                      ? 'robotik'
                      : 'software',
                )
              }
              className="ml-2 rounded-md border border-[#3F7D58] bg-[#3F7D58]/20 px-2.5 py-1 text-[11px] font-medium text-[#F4F4F5] hover:bg-[#3F7D58]/35"
            >
              Buka Panel
            </button>
          )}
        </div>

        {/* Top-Right Utility Bar */}
        <div className="pointer-events-auto relative flex flex-wrap items-center justify-end gap-2">
          <ConnectionBadge status={connectionStatus} />

          {profile.role === 'admin' && (
            <button
              type="button"
              onClick={() => setActiveModal('admin')}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-[#3F7D58] bg-[#202024] px-3 text-xs font-medium text-[#F4F4F5] shadow-lg transition-colors hover:bg-[#3F7D58]/25"
            >
              <Shield className="h-3.5 w-3.5 text-[#529970]" aria-hidden="true" />
              <span>Admin</span>
            </button>
          )}

          <button
            type="button"
            onClick={togglePresencePanel}
            aria-expanded={showPresencePanel}
            aria-label="Toggle online team members"
            className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium shadow-lg transition-colors ${
              showPresencePanel
                ? 'border-[#3F7D58] bg-[#202024] text-[#F4F4F5]'
                : 'border-[#2E2E34] bg-[#18181B]/95 text-[#F4F4F5] hover:border-[#3F7D58]'
            }`}
          >
            <Users className="h-3.5 w-3.5 text-[#529970]" aria-hidden="true" />
            <span className="tabular-nums">{onlineCount} Online</span>
          </button>

          <div className="flex items-center rounded-lg border border-[#2E2E34] bg-[#18181B]/95 p-1 shadow-lg">
            <button
              type="button"
              onClick={() => adjustCameraZoom(-0.1)}
              aria-label="Zoom in"
              title="Zoom in"
              className="flex h-7 w-7 items-center justify-center rounded text-[#A1A1AA] transition-colors hover:bg-[#202024] hover:text-[#F4F4F5]"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={resetCameraZoom}
              aria-label="Reset camera zoom"
              title="Reset zoom"
              className="flex h-7 items-center gap-1 rounded px-2 text-xs font-medium tabular-nums text-[#F4F4F5] transition-colors hover:bg-[#202024]"
            >
              <RotateCcw className="h-3 w-3 text-[#A1A1AA]" aria-hidden="true" />
              <span>{Math.round((1 / cameraZoom) * 100)}%</span>
            </button>
            <button
              type="button"
              onClick={() => adjustCameraZoom(0.1)}
              aria-label="Zoom out"
              title="Zoom out"
              className="flex h-7 w-7 items-center justify-center rounded text-[#A1A1AA] transition-colors hover:bg-[#202024] hover:text-[#F4F4F5]"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (cameraMode === 'tpp') {
                localAvatarRef.lookYaw = localAvatarRef.rotationY;
                localAvatarRef.lookPitch = -0.04;
              }
              toggleCameraMode();
            }}
            aria-label={cameraMode === 'fpp' ? 'Ganti ke 3rd Person' : 'Ganti ke First Person (FPP)'}
            title="Tekan Q untuk mengganti mode kamera (FPP / TPP)"
            className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium shadow-lg transition-colors ${
              cameraMode === 'fpp'
                ? 'border-[#3F7D58] bg-[#202024] text-[#F4F4F5]'
                : 'border-[#2E2E34] bg-[#18181B]/95 text-[#A1A1AA] hover:text-[#F4F4F5]'
            }`}
          >
            <Eye className="h-3.5 w-3.5 text-[#529970]" aria-hidden="true" />
            <span>{cameraMode === 'fpp' ? 'FPP (Q)' : 'TPP (Q)'}</span>
          </button>

          <button
            type="button"
            onClick={toggleMinimap}
            aria-label={showMinimap ? 'Hide floorplan minimap' : 'Show floorplan minimap'}
            aria-pressed={showMinimap}
            className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium shadow-lg transition-colors ${
              showMinimap
                ? 'border-[#3F7D58] bg-[#202024] text-[#F4F4F5]'
                : 'border-[#2E2E34] bg-[#18181B]/95 text-[#A1A1AA] hover:text-[#F4F4F5]'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5 text-[#529970]" aria-hidden="true" />
            <span className="hidden sm:inline">Map</span>
          </button>

          <button
            type="button"
            onClick={() => logout()}
            aria-label="Sign out"
            title="Sign out"
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[#2E2E34] bg-[#18181B]/95 px-2.5 text-xs font-medium text-[#A1A1AA] shadow-lg transition-colors hover:border-[#7F3A3A] hover:text-[#F2B8B5]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Online Roster Popover */}
          {showPresencePanel && (
            <div className="absolute right-0 top-11 w-68 rounded-lg border border-[#2E2E34] bg-[#18181B]/95 p-3 shadow-2xl">
              <div className="mb-2 flex items-center justify-between border-b border-[#2E2E34] pb-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                  Team Presence
                </span>
                <span className="text-[11px] font-medium text-[#529970]">
                  {onlineCount} Active
                </span>
              </div>
              <ul className="max-h-56 space-y-1.5 overflow-y-auto">
                <li className="flex items-center justify-between rounded-md bg-[#202024] px-2.5 py-1.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: profile.avatar_color }}
                    />
                    <span className="truncate text-xs font-medium text-[#F4F4F5]">
                      {profile.full_name} (You)
                    </span>
                  </div>
                  <span className="ml-2 shrink-0 text-[11px] text-[#529970]">
                    {getRoomLabel(currentRoomId)}
                  </span>
                </li>
                {remoteList.map((player) => (
                  <li
                    key={player.id}
                    className="flex items-center justify-between rounded-md px-2.5 py-1.5 hover:bg-[#202024]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: player.color }}
                      />
                      <span className="truncate text-xs text-[#F4F4F5]">{player.name}</span>
                    </div>
                    <span className="ml-2 shrink-0 text-[11px] text-[#A1A1AA]">
                      {getRoomLabel(player.roomId)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="flex items-end justify-between gap-4">
        <div className="hidden sm:block sm:w-52" aria-hidden="true" />

        {/* Proximity Prompt or Controls Legend */}
        <div className="pointer-events-auto mx-auto">
          {proximityPrompt ? (
            proximityPrompt.kind === 'room_door_denied' ? (
              <div className="flex items-center gap-2 rounded-lg border border-[#7F3A3A] bg-[#18181B]/95 px-4 py-2 text-xs font-medium text-[#F2B8B5] shadow-xl">
                <Lock className="h-3.5 w-3.5 shrink-0 text-[#F2B8B5]" aria-hidden="true" />
                <span>{proximityPrompt.promptText}</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handlePromptClick}
                className="flex items-center gap-2.5 rounded-lg border border-[#529970] bg-[#18181B]/95 px-4 py-2 text-xs font-medium text-[#F4F4F5] shadow-xl transition-colors hover:bg-[#202024]"
              >
                <kbd className="inline-flex h-5 min-w-[22px] items-center justify-center rounded border border-[#3F7D58] bg-[#3F7D58] px-1.5 text-[11px] font-semibold text-[#F4F4F5]">
                  E
                </kbd>
                {proximityPrompt.kind === 'room_door_locked' && (
                  <KeyRound
                    className="h-3.5 w-3.5 shrink-0 text-[#529970]"
                    aria-hidden="true"
                  />
                )}
                {(proximityPrompt.kind === 'meeting_chair_sit' ||
                  proximityPrompt.kind === 'meeting_chair_stand') && (
                  <Armchair
                    className="h-3.5 w-3.5 shrink-0 text-[#529970]"
                    aria-hidden="true"
                  />
                )}
                <span>{proximityPrompt.promptText}</span>
              </button>
            )
          ) : (
            <div
              className={`items-center gap-3 rounded-lg border border-[#2E2E34] bg-[#18181B]/95 px-3.5 py-2 text-xs text-[#A1A1AA] shadow-lg ${
                activeSidePanel ? 'hidden sm:flex' : 'flex'
              }`}
            >
              <div className="flex items-center gap-1">
                {['W', 'A', 'S', 'D'].map((key) => (
                  <kbd
                    key={key}
                    className="inline-flex h-5 min-w-[20px] items-center justify-center rounded border border-[#2E2E34] bg-[#202024] px-1 text-[10px] font-semibold text-[#F4F4F5]"
                  >
                    {key}
                  </kbd>
                ))}
                <span className="ml-1 text-[#A1A1AA]">Jalan</span>
              </div>
              <span className="h-3.5 w-px bg-[#2E2E34]" aria-hidden="true" />
              {cameraMode === 'fpp' ? (
                <span>
                  {isPointerLocked
                    ? 'Mouse Lihat Sekeliling · ESC Lepas Kursor · Q Ganti FPP/TPP'
                    : 'Tahan & Geser Mouse / Klik 2x Lihat Sekeliling · Q Ganti FPP/TPP'}
                </span>
              ) : (
                <span>Scroll Zoom · Q Ganti ke FPP</span>
              )}
            </div>
          )}
        </div>

        {/* Bottom-Right Compact Minimap */}
        <div className="pointer-events-auto hidden md:block">
          {showMinimap && !activeSidePanel ? (
            <Minimap
              currentRoomId={currentRoomId}
              localColor={profile.avatar_color}
              remoteList={remoteList}
            />
          ) : (
            <div className="w-52" />
          )}
        </div>
      </div>
    </div>
  );
}
