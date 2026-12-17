import { useEffect, useMemo } from 'react';
import { useOfficeStore } from '../store/useOfficeStore.ts';
import {
  sendOfficeMessage,
  subscribeWebRtcSignal,
  type WebRtcSignalEvent,
} from './useMultiplayerSocket.ts';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

let localStream: MediaStream | null = null;
const peerConnections = new Map<string, RTCPeerConnection>();
const audioSenders = new Map<string, RTCRtpSender>();
const pendingIceCandidates = new Map<string, RTCIceCandidateInit[]>();
const remoteAudioEls = new Map<string, HTMLAudioElement>();

function syncConnectedPeers(): void {
  const connected: string[] = [];
  peerConnections.forEach((pc, peerId) => {
    if (pc.connectionState === 'connected') {
      connected.push(peerId);
    }
  });
  useOfficeStore.getState().setConnectedVoicePeerIds(connected);
}

function closePeer(peerId: string): void {
  const pc = peerConnections.get(peerId);
  if (pc) {
    pc.onicecandidate = null;
    pc.ontrack = null;
    pc.onconnectionstatechange = null;
    pc.close();
    peerConnections.delete(peerId);
  }
  audioSenders.delete(peerId);
  pendingIceCandidates.delete(peerId);

  const audioEl = remoteAudioEls.get(peerId);
  if (audioEl) {
    audioEl.pause();
    audioEl.srcObject = null;
    remoteAudioEls.delete(peerId);
  }
  syncConnectedPeers();
}

function teardownAllVoice(): void {
  for (const peerId of Array.from(peerConnections.keys())) {
    closePeer(peerId);
  }
  if (localStream) {
    localStream.getTracks().forEach((track) => track.stop());
    localStream = null;
  }
  const store = useOfficeStore.getState();
  store.setConnectedVoicePeerIds([]);
  store.setNeedsAudioUnlock(false);
}

async function flushPendingIce(peerId: string, pc: RTCPeerConnection): Promise<void> {
  const queued = pendingIceCandidates.get(peerId);
  if (!queued || queued.length === 0) {
    return;
  }
  pendingIceCandidates.delete(peerId);
  for (const candidate of queued) {
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // ignore stale ICE candidate
    }
  }
}

function ensurePeerConnection(peerId: string): RTCPeerConnection {
  const existing = peerConnections.get(peerId);
  if (existing) {
    return existing;
  }

  const pc = new RTCPeerConnection(RTC_CONFIG);
  peerConnections.set(peerId, pc);

  const activeTrack =
    localStream?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
  const transceiver = activeTrack
    ? pc.addTransceiver(activeTrack, { direction: 'sendrecv' })
    : pc.addTransceiver('audio', { direction: 'sendrecv' });
  audioSenders.set(peerId, transceiver.sender);

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      sendOfficeMessage({
        type: 'webrtc_ice',
        payload: {
          targetId: peerId,
          data: event.candidate.toJSON(),
        },
      });
    }
  };

  pc.ontrack = (event) => {
    const remoteStream = event.streams[0] ?? new MediaStream([event.track]);
    let audioEl = remoteAudioEls.get(peerId);
    if (!audioEl) {
      audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.setAttribute('playsinline', 'true');
      remoteAudioEls.set(peerId, audioEl);
    }
    audioEl.srcObject = remoteStream;
    audioEl.muted = useOfficeStore.getState().isSpeakerMuted;
    audioEl
      .play()
      .then(() => {
        useOfficeStore.getState().setNeedsAudioUnlock(false);
      })
      .catch(() => {
        useOfficeStore.getState().setNeedsAudioUnlock(true);
      });
  };

  pc.onconnectionstatechange = () => {
    syncConnectedPeers();
  };

  return pc;
}

async function handleIncomingSignal(event: WebRtcSignalEvent): Promise<void> {
  const { currentRoomId, isAuthenticated } = useOfficeStore.getState();
  if (!isAuthenticated || currentRoomId !== 'meeting') {
    return;
  }

  if (event.type === 'webrtc_offer') {
    const pc = ensurePeerConnection(event.fromId);
    try {
      await pc.setRemoteDescription(
        new RTCSessionDescription(event.data as RTCSessionDescriptionInit),
      );
      await flushPendingIce(event.fromId, pc);

      const sender = audioSenders.get(event.fromId);
      const activeTrack =
        localStream?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
      if (sender && activeTrack && sender.track !== activeTrack) {
        await sender.replaceTrack(activeTrack);
      }

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendOfficeMessage({
        type: 'webrtc_answer',
        payload: {
          targetId: event.fromId,
          data: answer,
        },
      });
    } catch {
      useOfficeStore
        .getState()
        .setVoiceError('Gagal menyambungkan panggilan suara WebRTC.');
    }
    return;
  }

  if (event.type === 'webrtc_answer') {
    const pc = peerConnections.get(event.fromId);
    if (!pc) {
      return;
    }
    try {
      await pc.setRemoteDescription(
        new RTCSessionDescription(event.data as RTCSessionDescriptionInit),
      );
      await flushPendingIce(event.fromId, pc);
    } catch {
      // ignore mismatched answer state
    }
    return;
  }

  if (event.type === 'webrtc_ice') {
    const candidate = event.data as RTCIceCandidateInit | null;
    if (!candidate) {
      return;
    }
    const pc = peerConnections.get(event.fromId);
    if (pc && pc.remoteDescription) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore bad ICE candidate
      }
    } else {
      const queued = pendingIceCandidates.get(event.fromId) ?? [];
      queued.push(candidate);
      pendingIceCandidates.set(event.fromId, queued);
    }
  }
}

export async function resumeMeetingAudioPlayback(): Promise<void> {
  const speakerMuted = useOfficeStore.getState().isSpeakerMuted;
  let anyBlocked = false;
  for (const audioEl of remoteAudioEls.values()) {
    audioEl.muted = speakerMuted;
    try {
      await audioEl.play();
    } catch {
      anyBlocked = true;
    }
  }
  useOfficeStore.getState().setNeedsAudioUnlock(anyBlocked);
}

export async function toggleMeetingMicrophone(): Promise<void> {
  const store = useOfficeStore.getState();
  if (store.currentRoomId !== 'meeting') {
    return;
  }

  if (store.isMicMuted) {
    store.setVoiceError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      store.setVoiceError('Browser ini tidak mendukung akses mikrofon WebRTC.');
      return;
    }

    try {
      let track =
        localStream?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
      if (!track) {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        track = localStream.getAudioTracks()[0] ?? null;
      }

      if (!track) {
        store.setVoiceError('Perangkat mikrofon tidak ditemukan.');
        return;
      }

      track.enabled = true;
      await Promise.allSettled(
        Array.from(audioSenders.values()).map((sender) => sender.replaceTrack(track)),
      );
      await resumeMeetingAudioPlayback();

      store.setMicMuted(false);
      sendOfficeMessage({
        type: 'voice_status',
        payload: { isMuted: false },
      });
    } catch {
      store.setMicMuted(true);
      store.setVoiceError(
        'Izin mikrofon ditolak atau tidak tersedia. Aktifkan izin mikrofon di browser.',
      );
    }
  } else {
    if (localStream) {
      localStream.getAudioTracks().forEach((track) => {
        track.enabled = false;
      });
    }
    store.setMicMuted(true);
    sendOfficeMessage({
      type: 'voice_status',
      payload: { isMuted: true },
    });
  }
}

export function useMeetingVoice(): void {
  const isAuthenticated = useOfficeStore((state) => state.isAuthenticated);
  const currentRoomId = useOfficeStore((state) => state.currentRoomId);
  const selfId = useOfficeStore((state) => state.selfId);
  const remotePlayers = useOfficeStore((state) => state.remotePlayers);
  const isSpeakerMuted = useOfficeStore((state) => state.isSpeakerMuted);

  const isVoiceActive = isAuthenticated && currentRoomId === 'meeting' && selfId !== null;

  const meetingPeerKey = useMemo(() => {
    const ids = Object.values(remotePlayers)
      .filter((p) => p.roomId === 'meeting')
      .map((p) => p.id)
      .sort();
    return ids.join('|');
  }, [remotePlayers]);

  // Subscribe to incoming WebRTC signaling while in Ruang Meeting
  useEffect(() => {
    if (!isVoiceActive) {
      teardownAllVoice();
      if (isAuthenticated) {
        sendOfficeMessage({
          type: 'voice_status',
          payload: { isMuted: true },
        });
      }
      return;
    }

    const unsubscribe = subscribeWebRtcSignal((event) => {
      void handleIncomingSignal(event);
    });

    return () => {
      unsubscribe();
      teardownAllVoice();
    };
  }, [isVoiceActive, isAuthenticated]);

  // Sync peer connections for every peer inside Ruang Meeting
  useEffect(() => {
    if (!isVoiceActive || !selfId) {
      return;
    }

    const activeIds = meetingPeerKey ? meetingPeerKey.split('|') : [];
    const activeSet = new Set(activeIds);

    for (const existingPeerId of Array.from(peerConnections.keys())) {
      if (!activeSet.has(existingPeerId)) {
        closePeer(existingPeerId);
      }
    }

    for (const peerId of activeIds) {
      if (!peerConnections.has(peerId)) {
        const pc = ensurePeerConnection(peerId);
        if (selfId < peerId) {
          pc.createOffer()
            .then(async (offer) => {
              await pc.setLocalDescription(offer);
              sendOfficeMessage({
                type: 'webrtc_offer',
                payload: {
                  targetId: peerId,
                  data: offer,
                },
              });
            })
            .catch(() => {
              // ignore offer failure on teardown
            });
        }
      }
    }
  }, [isVoiceActive, selfId, meetingPeerKey]);

  // Sync speaker mute across all active remote audio elements
  useEffect(() => {
    remoteAudioEls.forEach((audioEl) => {
      audioEl.muted = isSpeakerMuted;
    });
  }, [isSpeakerMuted]);
}
