import { useEffect } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { authApi, galleryApi, meetingApi, tasksApi } from '../services/api.ts';
import { supabase } from '../services/supabaseClient.ts';
import {
  localAvatarRef,
  remoteAvatarsRef,
  useOfficeStore,
} from '../store/useOfficeStore.ts';
import type {
  ClientWsMessage,
  MeetingMessage,
  MeetingNotes,
  PlayerState,
  RoomId,
  RoomSlot,
  Vec3,
} from '../types/office.ts';

let activeChannel: RealtimeChannel | null = null;
let localClientId: string | null = null;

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

export function broadcastOfficeEvent(event: string, payload?: unknown): void {
  if (!activeChannel) {
    return;
  }
  void activeChannel.send({
    type: 'broadcast',
    event,
    payload: payload ?? {},
  });
}

function buildPresencePayload(clientId: string): PlayerState | null {
  const state = useOfficeStore.getState();
  const profile = state.profile;
  if (!profile) {
    return null;
  }
  return {
    id: clientId,
    userId: profile.id,
    username: profile.username,
    name: profile.full_name,
    color: profile.avatar_color,
    role: profile.role,
    division: profile.division,
    avatarUrl: profile.avatar_url,
    position: {
      x: Number(localAvatarRef.x.toFixed(3)),
      y: Number(localAvatarRef.y.toFixed(3)),
      z: Number(localAvatarRef.z.toFixed(3)),
    },
    rotationY: Number(localAvatarRef.rotationY.toFixed(3)),
    roomId: state.currentRoomId,
    isMoving: localAvatarRef.isMoving,
    isMuted: state.isMicMuted,
    seatId: localAvatarRef.seatId,
  };
}

export function sendOfficeMessage(message: ClientWsMessage): boolean {
  if (!activeChannel || !localClientId) {
    return false;
  }

  const state = useOfficeStore.getState();
  const profile = state.profile;

  switch (message.type) {
    case 'move':
      void activeChannel.send({
        type: 'broadcast',
        event: 'move',
        payload: {
          id: localClientId,
          ...message.payload,
        },
      });
      return true;

    case 'voice_status': {
      void activeChannel.send({
        type: 'broadcast',
        event: 'voice_status',
        payload: {
          id: localClientId,
          isMuted: message.payload.isMuted,
        },
      });
      const presence = buildPresencePayload(localClientId);
      if (presence) {
        void activeChannel.track(presence);
      }
      return true;
    }

    case 'meeting_chat': {
      const content = message.payload.content.trim();
      if (!content || state.currentRoomId !== 'meeting') {
        return false;
      }
      void meetingApi
        .postMessage(content)
        .then((saved) => {
          useOfficeStore.getState().appendMeetingMessage(saved);
          broadcastOfficeEvent('meeting_chat_message', { message: saved });
        })
        .catch(() => {
          // fallback handled cleanly if DB write fails
        });
      return true;
    }

    case 'meeting_notes_update':
      if (state.currentRoomId !== 'meeting' || !profile) {
        return false;
      }
      void activeChannel.send({
        type: 'broadcast',
        event: 'meeting_notes_updated',
        payload: {
          notes: {
            room_id: 'meeting',
            content: message.payload.content,
            profiles: {
              full_name: profile.full_name,
              username: profile.username,
            },
          },
        },
      });
      return true;

    case 'webrtc_offer':
    case 'webrtc_answer':
    case 'webrtc_ice':
      void activeChannel.send({
        type: 'broadcast',
        event: 'webrtc_signal',
        payload: {
          type: message.type,
          targetId: message.payload.targetId,
          fromId: localClientId,
          data: message.payload.data,
        },
      });
      return true;

    case 'ping':
      return true;
  }
}

export function useMultiplayerSocket(): void {
  const isAuthenticated = useOfficeStore((state) => state.isAuthenticated);
  const authInitialized = useOfficeStore((state) => state.authInitialized);
  const accessToken = useOfficeStore((state) => state.accessToken);
  const profileId = useOfficeStore((state) => state.profile?.id ?? null);

  useEffect(() => {
    if (!isAuthenticated || !authInitialized || !accessToken || !profileId) {
      return;
    }

    let isDisposed = false;
    const clientId = `conn_${profileId.slice(0, 8)}_${Math.random().toString(36).slice(2, 8)}`;
    localClientId = clientId;

    let lastSent = {
      x: Number.NaN,
      y: Number.NaN,
      z: Number.NaN,
      rotationY: Number.NaN,
      roomId: '' as RoomId | '',
      isMoving: false,
      seatId: null as string | null,
    };
    let lastPresenceTrackedAt = 0;

    supabase.realtime.setAuth(accessToken);

    const store = useOfficeStore.getState();
    store.setSelfId(clientId);
    store.setConnectionStatus('connecting');

    const channel = supabase.channel('virtual-office-main', {
      config: {
        broadcast: { self: false },
        presence: { key: clientId },
      },
    });
    activeChannel = channel;

    channel.on('presence', { event: 'sync' }, () => {
      if (isDisposed) return;
      const presenceMap = channel.presenceState<PlayerState>();
      const seenIds = new Set<string>();
      const players: PlayerState[] = [];

      for (const entries of Object.values(presenceMap)) {
        for (const meta of entries) {
          if (!meta || !meta.id || meta.id === clientId || seenIds.has(meta.id)) {
            continue;
          }
          seenIds.add(meta.id);
          const live = remoteAvatarsRef.get(meta.id);
          players.push({
            ...meta,
            position: live ? { x: live.x, y: live.y, z: live.z } : meta.position,
            rotationY: live ? live.rotationY : meta.rotationY,
            isMoving: live ? live.isMoving : meta.isMoving,
            seatId: live ? live.seatId : (meta.seatId ?? null),
          });
        }
      }

      useOfficeStore.getState().syncWelcomePlayers(clientId, players);
    });

    channel.on('broadcast', { event: 'move' }, ({ payload }) => {
      if (isDisposed || !payload || typeof payload !== 'object') return;
      const p = payload as {
        id?: string;
        position?: Vec3;
        rotationY?: number;
        roomId?: RoomId;
        isMoving?: boolean;
        seatId?: string | null;
      };
      if (!p.id || p.id === clientId || !p.position) return;

      const s = useOfficeStore.getState();
      if (!s.remotePlayers[p.id]) {
        const presencePayload = channel.presenceState<PlayerState>();
        const found = Object.values(presencePayload)
          .flat()
          .find((item) => item?.id === p.id);
        if (found) {
          s.upsertRemotePlayer(found);
        }
      }

      let safeSeatId = p.roomId === 'meeting' ? (p.seatId ?? null) : null;
      if (safeSeatId) {
        const takenBySelf = localAvatarRef.seatId === safeSeatId;
        const takenByOther = Object.values(s.remotePlayers).some(
          (other) => other.id !== p.id && other.seatId === safeSeatId,
        );
        if (takenBySelf || takenByOther) {
          safeSeatId = null;
        }
      }

      s.updateRemotePlayerTransform(
        p.id,
        p.position,
        Number(p.rotationY ?? Math.PI),
        p.roomId ?? 'lobby',
        Boolean(p.isMoving),
        safeSeatId,
      );
    });

    channel.on('broadcast', { event: 'voice_status' }, ({ payload }) => {
      if (isDisposed || !payload || typeof payload !== 'object') return;
      const p = payload as { id?: string; isMuted?: boolean };
      if (!p.id || p.id === clientId) return;
      useOfficeStore.getState().updateRemotePlayerVoice(p.id, Boolean(p.isMuted));
    });

    channel.on('broadcast', { event: 'meeting_chat_message' }, ({ payload }) => {
      if (isDisposed || !payload || typeof payload !== 'object') return;
      const msg = (payload as { message?: MeetingMessage }).message;
      if (msg) {
        useOfficeStore.getState().appendMeetingMessage(msg);
      }
    });

    channel.on('broadcast', { event: 'meeting_notes_updated' }, ({ payload }) => {
      if (isDisposed || !payload || typeof payload !== 'object') return;
      const notes = (payload as { notes?: MeetingNotes }).notes;
      if (notes) {
        useOfficeStore
          .getState()
          .setMeetingNotes(notes.content, notes.profiles?.full_name ?? '');
      }
    });

    channel.on('broadcast', { event: 'gallery_updated' }, () => {
      if (isDisposed) return;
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
    });

    channel.on('broadcast', { event: 'tasks_updated' }, () => {
      if (isDisposed) return;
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
    });

    channel.on('broadcast', { event: 'room_access_updated' }, ({ payload }) => {
      if (isDisposed) return;
      const p = (payload ?? {}) as { userId?: string; roomSlot?: RoomSlot | null };
      const currentProfile = useOfficeStore.getState().profile;
      const isTargeted =
        !p.userId ||
        currentProfile?.id === p.userId ||
        (Boolean(p.roomSlot) && currentProfile?.room_slot === p.roomSlot);

      if (!isTargeted) {
        return;
      }

      authApi
        .me()
        .then((freshProfile) => {
          if (isDisposed) return;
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
    });

    channel.on('broadcast', { event: 'webrtc_signal' }, ({ payload }) => {
      if (isDisposed || !payload || typeof payload !== 'object') return;
      const sig = payload as {
        type?: 'webrtc_offer' | 'webrtc_answer' | 'webrtc_ice';
        targetId?: string;
        fromId?: string;
        data?: unknown;
      };
      if (!sig.type || !sig.fromId || sig.targetId !== clientId) {
        return;
      }
      const evt: WebRtcSignalEvent = {
        type: sig.type,
        fromId: sig.fromId,
        data: sig.data,
      };
      webrtcSignalListeners.forEach((listener) => listener(evt));
    });

    channel.subscribe((status) => {
      if (isDisposed) return;
      const state = useOfficeStore.getState();
      if (status === 'SUBSCRIBED') {
        state.setConnectionStatus('connected');
        const initial = buildPresencePayload(clientId);
        if (initial) {
          void channel.track(initial);
          lastPresenceTrackedAt = Date.now();
        }
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        state.setConnectionStatus('reconnecting');
      } else if (status === 'CLOSED') {
        state.setConnectionStatus('disconnected');
      }
    });

    const moveTimer = window.setInterval(() => {
      if (isDisposed || activeChannel !== channel) {
        return;
      }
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

      const now = Date.now();
      if (roomChanged || seatChanged || now - lastPresenceTrackedAt > 4000) {
        const presence = buildPresencePayload(clientId);
        if (presence) {
          void channel.track(presence);
          lastPresenceTrackedAt = now;
        }
      }
    }, 60);

    return () => {
      isDisposed = true;
      window.clearInterval(moveTimer);
      if (activeChannel === channel) {
        activeChannel = null;
      }
      if (localClientId === clientId) {
        localClientId = null;
      }
      void channel.untrack().finally(() => {
        void supabase.removeChannel(channel);
      });
      const current = useOfficeStore.getState();
      current.clearRemotePlayers();
      current.setSelfId(null);
      current.setConnectionStatus('disconnected');
    };
  }, [isAuthenticated, authInitialized, accessToken, profileId]);
}
