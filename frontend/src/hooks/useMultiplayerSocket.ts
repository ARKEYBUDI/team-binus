import { useEffect } from 'react';
import { API_BASE_URL, authApi, galleryApi, tasksApi } from '../services/api.ts';
import { localAvatarRef, useOfficeStore } from '../store/useOfficeStore.ts';
import type { ClientWsMessage, RoomId, ServerWsMessage } from '../types/office.ts';

function resolveDefaultWsUrl(): string {
  const explicit = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
  if (explicit) {
    return explicit;
  }
  if (API_BASE_URL.startsWith('https://')) {
    return `wss://${API_BASE_URL.slice('https://'.length)}/ws`;
  }
  if (API_BASE_URL.startsWith('http://')) {
    return `ws://${API_BASE_URL.slice('http://'.length)}/ws`;
  }
  return 'ws://127.0.0.1:8000/ws';
}

const DEFAULT_WS_URL = resolveDefaultWsUrl();

let activeSocket: WebSocket | null = null;

export interface WebRtcSignalEvent {
  type: 'webrtc_offer' | 'webrtc_answer' | 'webrtc_ice';
  fromId: string;
  data: unknown;
}

const webrtcSignalListeners = new Set<(event: WebRtcSignalEvent) => void>();

export function subscribeWebRtcSignal(
  listener: (event: WebRtcSignalEvent) => void,
): () => void {
  webrtcSignalListeners.add(listener);
  return () => {
    webrtcSignalListeners.delete(listener);
  };
}

export function sendOfficeMessage(message: ClientWsMessage): boolean {
  if (!activeSocket || activeSocket.readyState !== WebSocket.OPEN) {
    return false;
  }
  activeSocket.send(JSON.stringify(message));
  return true;
}

export function useMultiplayerSocket(): void {
  const isAuthenticated = useOfficeStore((state) => state.isAuthenticated);
  const authInitialized = useOfficeStore((state) => state.authInitialized);
  const accessToken = useOfficeStore((state) => state.accessToken);

  useEffect(() => {
    if (!isAuthenticated || !authInitialized || !accessToken) {
      return;
    }

    let isDisposed = false;
    let reconnectAttempt = 0;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let moveTimer: number | null = null;
    let socket: WebSocket | null = null;

    let lastSent = {
      x: Number.NaN,
      y: Number.NaN,
      z: Number.NaN,
      rotationY: Number.NaN,
      roomId: '' as RoomId | '',
      isMoving: false,
      seatId: null as string | null,
    };

    const clearSocketTimers = () => {
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
      if (moveTimer !== null) {
        window.clearInterval(moveTimer);
        moveTimer = null;
      }
    };

    const connect = () => {
      if (isDisposed) {
        return;
      }

      const store = useOfficeStore.getState();
      store.setConnectionStatus(reconnectAttempt === 0 ? 'connecting' : 'reconnecting');

      socket = new WebSocket(DEFAULT_WS_URL, ['office.v1', `jwt.${accessToken}`]);
      activeSocket = socket;

      socket.onopen = () => {
        if (isDisposed || !socket || socket.readyState !== WebSocket.OPEN) {
          return;
        }
        reconnectAttempt = 0;
        const state = useOfficeStore.getState();
        state.setConnectionStatus('connected');

        sendOfficeMessage({
          type: 'move',
          payload: {
            position: {
              x: Number(localAvatarRef.x.toFixed(3)),
              y: Number(localAvatarRef.y.toFixed(3)),
              z: Number(localAvatarRef.z.toFixed(3)),
            },
            rotationY: Number(localAvatarRef.rotationY.toFixed(3)),
            roomId: state.currentRoomId,
            isMoving: false,
            seatId: localAvatarRef.seatId,
          },
        });

        lastSent = {
          x: localAvatarRef.x,
          y: localAvatarRef.y,
          z: localAvatarRef.z,
          rotationY: localAvatarRef.rotationY,
          roomId: state.currentRoomId,
          isMoving: localAvatarRef.isMoving,
          seatId: localAvatarRef.seatId,
        };

        pingTimer = window.setInterval(() => {
          sendOfficeMessage({ type: 'ping' });
        }, 25000);

        moveTimer = window.setInterval(() => {
          const currentRoomId = useOfficeStore.getState().currentRoomId;
          const dx = Math.abs(localAvatarRef.x - lastSent.x);
          const dy = Math.abs(localAvatarRef.y - lastSent.y);
          const dz = Math.abs(localAvatarRef.z - lastSent.z);
          const dr = Math.abs(localAvatarRef.rotationY - lastSent.rotationY);
          const movedChanged = localAvatarRef.isMoving !== lastSent.isMoving;
          const roomChanged = currentRoomId !== lastSent.roomId;
          const seatChanged = localAvatarRef.seatId !== lastSent.seatId;

          if (
            dx > 0.015 ||
            dy > 0.01 ||
            dz > 0.015 ||
            dr > 0.03 ||
            movedChanged ||
            roomChanged ||
            seatChanged
          ) {
            const sent = sendOfficeMessage({
              type: 'move',
              payload: {
                position: {
                  x: Number(localAvatarRef.x.toFixed(3)),
                  y: Number(localAvatarRef.y.toFixed(3)),
                  z: Number(localAvatarRef.z.toFixed(3)),
                },
                rotationY: Number(localAvatarRef.rotationY.toFixed(3)),
                roomId: currentRoomId,
                isMoving: localAvatarRef.isMoving,
                seatId: localAvatarRef.seatId,
              },
            });
            if (sent) {
              lastSent = {
                x: localAvatarRef.x,
                y: localAvatarRef.y,
                z: localAvatarRef.z,
                rotationY: localAvatarRef.rotationY,
                roomId: currentRoomId,
                isMoving: localAvatarRef.isMoving,
                seatId: localAvatarRef.seatId,
              };
            }
          }
        }, 55);
      };

      socket.onmessage = (event: MessageEvent<string>) => {
        if (isDisposed) {
          return;
        }
        try {
          const message = JSON.parse(event.data) as ServerWsMessage;
          const state = useOfficeStore.getState();

          switch (message.type) {
            case 'welcome':
              state.syncWelcomePlayers(message.payload.selfId, message.payload.players);
              break;
            case 'player_joined':
              state.upsertRemotePlayer(message.payload.player);
              break;
            case 'player_moved':
              state.updateRemotePlayerTransform(
                message.payload.id,
                message.payload.position,
                message.payload.rotationY,
                message.payload.roomId,
                message.payload.isMoving,
                message.payload.seatId ?? null,
              );
              break;
            case 'player_left':
              state.removeRemotePlayer(message.payload.id);
              break;
            case 'player_voice_updated':
              state.updateRemotePlayerVoice(
                message.payload.id,
                message.payload.isMuted,
              );
              break;
            case 'meeting_chat_message':
              state.appendMeetingMessage(message.payload.message);
              break;
            case 'meeting_notes_updated':
              state.setMeetingNotes(
                message.payload.notes.content,
                message.payload.notes.profiles?.full_name ?? '',
              );
              break;
            case 'gallery_updated':
              galleryApi
                .listProfiles()
                .then((profiles) => {
                  if (!isDisposed) {
                    useOfficeStore.getState().setGalleryProfiles(profiles);
                  }
                })
                .catch(() => {
                  // ignore transient gallery refresh error
                });
              break;
            case 'tasks_updated':
              tasksApi
                .list()
                .then((tasks) => {
                  if (!isDisposed) {
                    useOfficeStore.getState().setDeskTasks(tasks);
                  }
                })
                .catch(() => {
                  // ignore transient task refresh error
                });
              break;
            case 'room_access_updated': {
              const currentStore = useOfficeStore.getState();
              const currentProfile = currentStore.profile;
              const targetUserId = message.payload?.userId;
              const targetSlot = message.payload?.roomSlot;
              const isTargeted =
                !targetUserId ||
                currentProfile?.id === targetUserId ||
                (Boolean(targetSlot) && currentProfile?.room_slot === targetSlot);

              if (!isTargeted) {
                break;
              }

              authApi
                .me()
                .then((freshProfile) => {
                  if (isDisposed) {
                    return;
                  }
                  const s = useOfficeStore.getState();
                  if (freshProfile.role !== 'admin') {
                    s.revokeAllUnlockedRooms();
                  }
                  s.updateOwnProfile(freshProfile);

                  if (
                    freshProfile.role === 'admin' ||
                    (freshProfile.room_access_enabled &&
                      (freshProfile.room_slot === 'member_room_1' ||
                        freshProfile.room_slot === 'member_room_2'))
                  ) {
                    tasksApi
                      .list()
                      .then((tasks) => {
                        if (!isDisposed) {
                          useOfficeStore.getState().setDeskTasks(tasks);
                        }
                      })
                      .catch(() => {
                        useOfficeStore.getState().setDeskTasks([]);
                      });
                  } else {
                    s.setDeskTasks([]);
                  }
                })
                .catch(() => {
                  // ignore transient auth refresh error
                });
              break;
            }
            case 'webrtc_offer':
            case 'webrtc_answer':
            case 'webrtc_ice': {
              const evt: WebRtcSignalEvent = {
                type: message.type,
                fromId: message.payload.fromId,
                data: message.payload.data,
              };
              webrtcSignalListeners.forEach((listener) => listener(evt));
              break;
            }
            case 'pong':
            case 'error':
              break;
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onerror = () => {
        // handled in onclose
      };

      socket.onclose = (event: CloseEvent) => {
        clearSocketTimers();
        if (activeSocket === socket) {
          activeSocket = null;
        }
        if (isDisposed) {
          useOfficeStore.getState().setConnectionStatus('disconnected');
          return;
        }

        if (event.code === 4001) {
          useOfficeStore
            .getState()
            .logout('Akses WebSocket ditolak. Sesi berakhir atau akun dinonaktifkan.');
          return;
        }

        const state = useOfficeStore.getState();
        state.clearRemotePlayers();
        state.setConnectionStatus('reconnecting');

        const delayMs = Math.min(8000, 1000 * 2 ** reconnectAttempt);
        reconnectAttempt += 1;
        reconnectTimer = window.setTimeout(connect, delayMs);
      };
    };

    connect();

    return () => {
      isDisposed = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      clearSocketTimers();
      if (socket) {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
        socket.close();
      }
      if (activeSocket === socket) {
        activeSocket = null;
      }
      useOfficeStore.getState().clearRemotePlayers();
      useOfficeStore.getState().setSelfId(null);
      useOfficeStore.getState().setConnectionStatus('disconnected');
    };
  }, [isAuthenticated, authInitialized, accessToken]);
}
