import { useEffect, useRef, useState } from 'react';
import {
  FileText,
  MessageSquare,
  Mic,
  MicOff,
  Save,
  Send,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  resumeMeetingAudioPlayback,
  toggleMeetingMicrophone,
} from '../../hooks/useMeetingVoice.ts';
import { sendOfficeMessage } from '../../hooks/useMultiplayerSocket.ts';
import { meetingApi } from '../../services/api.ts';
import { useOfficeStore } from '../../store/useOfficeStore.ts';

export function MeetingPanel() {
  const activeSidePanel = useOfficeStore((state) => state.activeSidePanel);
  const profile = useOfficeStore((state) => state.profile);
  const remotePlayers = useOfficeStore((state) => state.remotePlayers);
  const meetingMessages = useOfficeStore((state) => state.meetingMessages);
  const meetingNotes = useOfficeStore((state) => state.meetingNotes);
  const meetingNotesUpdatedBy = useOfficeStore((state) => state.meetingNotesUpdatedBy);
  const isMicMuted = useOfficeStore((state) => state.isMicMuted);
  const isSpeakerMuted = useOfficeStore((state) => state.isSpeakerMuted);
  const voiceError = useOfficeStore((state) => state.voiceError);
  const connectedVoicePeerIds = useOfficeStore((state) => state.connectedVoicePeerIds);
  const needsAudioUnlock = useOfficeStore((state) => state.needsAudioUnlock);
  const setMeetingMessages = useOfficeStore((state) => state.setMeetingMessages);
  const setMeetingNotes = useOfficeStore((state) => state.setMeetingNotes);
  const toggleSpeakerMuted = useOfficeStore((state) => state.toggleSpeakerMuted);
  const setActiveSidePanel = useOfficeStore((state) => state.setActiveSidePanel);

  const [tab, setTab] = useState<'chat' | 'notes'>('chat');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const isOpen = activeSidePanel === 'meeting';

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([meetingApi.listMessages(), meetingApi.getNotes()])
      .then(([msgs, notes]) => {
        if (cancelled) return;
        setMeetingMessages(msgs);
        setMeetingNotes(notes.content || '', notes.profiles?.full_name ?? '');
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Gagal memuat data meeting.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, setMeetingMessages, setMeetingNotes]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [meetingMessages.length, tab]);

  if (!isOpen) {
    return null;
  }

  const peersInMeeting = Object.values(remotePlayers).filter(
    (player) => player.roomId === 'meeting',
  );

  const handleSendChat = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    const sentViaWs = sendOfficeMessage({
      type: 'meeting_chat',
      payload: { content: text },
    });
    if (!sentViaWs) {
      try {
        const saved = await meetingApi.postMessage(text);
        useOfficeStore.getState().appendMeetingMessage(saved);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal mengirim pesan.');
      }
    }
  };

  const handleNotesChange = (value: string) => {
    setMeetingNotes(value, profile?.full_name ?? '');
    sendOfficeMessage({
      type: 'meeting_notes_update',
      payload: { content: value },
    });
  };

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    setError(null);
    try {
      const saved = await meetingApi.saveNotes(meetingNotes);
      setMeetingNotes(saved.content, saved.profiles?.full_name ?? profile?.full_name ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan catatan.');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleToggleMic = () => {
    void toggleMeetingMicrophone();
  };

  const handleToggleSpeaker = () => {
    const nextSpeakerMuted = toggleSpeakerMuted();
    if (!nextSpeakerMuted) {
      void resumeMeetingAudioPlayback();
    }
  };

  return (
    <aside
      aria-label="Ruang Meeting Collaboration Panel"
      className="pointer-events-auto fixed bottom-4 right-4 top-20 z-30 flex w-[calc(100%-2rem)] max-w-sm flex-col rounded-xl border border-[#2E2E34] bg-[#18181B]/95 shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#2E2E34] px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[#F4F4F5]">Ruang Meeting</h2>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#A1A1AA]">
            <Users className="h-3 w-3 text-[#529970]" aria-hidden="true" />
            <span>{1 + peersInMeeting.length} di ruangan</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleSpeaker}
            aria-pressed={!isSpeakerMuted}
            title={isSpeakerMuted ? 'Nyalakan Speaker' : 'Bisukan Speaker'}
            className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
              isSpeakerMuted
                ? 'border-[#7F3A3A] bg-[#2A1C1C] text-[#F2B8B5]'
                : 'border-[#2E2E34] bg-[#202024] text-[#A1A1AA] hover:text-[#F4F4F5]'
            }`}
          >
            {isSpeakerMuted ? (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-[#529970]" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={handleToggleMic}
            aria-pressed={!isMicMuted}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              isMicMuted
                ? 'border-[#2E2E34] bg-[#202024] text-[#A1A1AA] hover:text-[#F4F4F5]'
                : 'border-[#3F7D58] bg-[#3F7D58]/20 text-[#529970]'
            }`}
          >
            {isMicMuted ? (
              <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isMicMuted ? 'Muted' : 'Mic On'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSidePanel(null)}
            aria-label="Tutup panel meeting"
            className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#202024] hover:text-[#F4F4F5]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Participant voice-status strip */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#2E2E34] bg-[#202024]/30 px-4 py-2">
        <div className="inline-flex items-center gap-1.5 rounded-md border border-[#2E2E34] bg-[#202024] px-2 py-1 text-[11px] text-[#F4F4F5]">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: profile?.avatar_color ?? '#3F7D58' }}
          />
          <span className="max-w-[96px] truncate">{profile?.full_name ?? 'You'}</span>
          {isMicMuted ? (
            <MicOff className="h-3 w-3 text-[#71717A]" aria-hidden="true" />
          ) : (
            <Mic className="h-3 w-3 text-[#529970]" aria-hidden="true" />
          )}
        </div>
        {peersInMeeting.map((peer) => {
          const isVoiceConnected = connectedVoicePeerIds.includes(peer.id);
          return (
            <div
              key={peer.id}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2E2E34] bg-[#18181B] px-2 py-1 text-[11px] text-[#D4D4D8]"
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: peer.color }}
              />
              <span className="max-w-[96px] truncate">{peer.name}</span>
              {peer.isMuted ? (
                <MicOff className="h-3 w-3 text-[#71717A]" aria-hidden="true" />
              ) : (
                <Mic className="h-3 w-3 text-[#529970]" aria-hidden="true" />
              )}
              {isVoiceConnected && (
                <Volume2 className="h-3 w-3 text-[#529970]" aria-hidden="true" />
              )}
            </div>
          );
        })}
      </div>

      {/* Live WebRTC Voice Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2E2E34] bg-[#18181B] px-4 py-1.5 text-[11px]">
        <span
          className={
            connectedVoicePeerIds.length > 0 ? 'text-[#529970]' : 'text-[#A1A1AA]'
          }
        >
          {connectedVoicePeerIds.length > 0
            ? `Suara WebRTC · ${connectedVoicePeerIds.length} terhubung`
            : 'Siap suara · Masuk Ruang Meeting di jendela lain'}
        </span>
        {needsAudioUnlock && (
          <button
            type="button"
            onClick={() => void resumeMeetingAudioPlayback()}
            className="rounded border border-[#3F7D58] bg-[#3F7D58]/20 px-2 py-0.5 text-[10px] font-medium text-[#529970] hover:bg-[#3F7D58]/30"
          >
            Aktifkan Suara Browser
          </button>
        )}
      </div>

      {voiceError && (
        <div className="border-b border-[#7F3A3A] bg-[#2A1C1C] px-4 py-2 text-xs text-[#F2B8B5]">
          {voiceError}
        </div>
      )}

      {/* Tabs */}
      <div className="grid grid-cols-2 border-b border-[#2E2E34] bg-[#202024]/50 p-1">
        <button
          type="button"
          onClick={() => setTab('chat')}
          className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
            tab === 'chat'
              ? 'bg-[#18181B] text-[#F4F4F5] shadow-sm'
              : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5 text-[#529970]" aria-hidden="true" />
          <span>Team Chat</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('notes')}
          className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
            tab === 'notes'
              ? 'bg-[#18181B] text-[#F4F4F5] shadow-sm'
              : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
          }`}
        >
          <FileText className="h-3.5 w-3.5 text-[#529970]" aria-hidden="true" />
          <span>Shared Notes</span>
        </button>
      </div>

      {error && (
        <div className="border-b border-[#7F3A3A] bg-[#2A1C1C] px-4 py-2 text-xs text-[#F2B8B5]">
          {error}
        </div>
      )}

      {tab === 'chat' ? (
        <>
          <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
            {loading && meetingMessages.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">Memuat percakapan...</p>
            ) : meetingMessages.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">
                Belum ada pesan di Ruang Meeting. Mulai diskusi tim di bawah.
              </p>
            ) : (
              meetingMessages.map((msg) => {
                const isSelf = msg.sender_id === profile?.id;
                const senderName = msg.profiles?.full_name ?? 'Member';
                const time = msg.created_at
                  ? new Date(msg.created_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '';
                return (
                  <div
                    key={msg.id}
                    className={`rounded-lg border px-3 py-2 ${
                      isSelf
                        ? 'border-[#3F7D58]/50 bg-[#3F7D58]/15'
                        : 'border-[#2E2E34] bg-[#202024]'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#F4F4F5]">
                        {senderName}
                      </span>
                      <span className="text-[10px] text-[#A1A1AA]">{time}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#E4E4E7]">
                      {msg.content}
                    </p>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={handleSendChat}
            className="flex items-center gap-2 border-t border-[#2E2E34] p-3"
          >
            <input
              type="text"
              value={draft}
              maxLength={1000}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Tulis pesan untuk Ruang Meeting..."
              className="flex-1 rounded-lg border border-[#2E2E34] bg-[#202024] px-3 py-2 text-xs text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-[#529970]"
            />
            <button
              type="submit"
              aria-label="Kirim pesan"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#3F7D58] text-[#F4F4F5] transition-colors hover:bg-[#529970]"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
        </>
      ) : (
        <div className="flex flex-1 flex-col p-4">
          <div className="mb-2 flex items-center justify-between text-[11px] text-[#A1A1AA]">
            <span>Agenda & Notulen Bersama</span>
            {meetingNotesUpdatedBy && (
              <span className="truncate">Diedit oleh {meetingNotesUpdatedBy}</span>
            )}
          </div>
          <textarea
            value={meetingNotes}
            onChange={(event) => handleNotesChange(event.target.value)}
            placeholder="Catat poin rapat, keputusan, dan action items..."
            className="flex-1 resize-none rounded-lg border border-[#2E2E34] bg-[#202024] p-3 text-xs leading-relaxed text-[#F4F4F5] placeholder-[#71717A] outline-none focus:border-[#529970]"
          />
          <button
            type="button"
            onClick={handleSaveNotes}
            disabled={savingNotes}
            className="mt-3 flex items-center justify-center gap-2 rounded-lg bg-[#3F7D58] px-3.5 py-2 text-xs font-medium text-[#F4F4F5] transition-colors hover:bg-[#529970] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{savingNotes ? 'Menyimpan...' : 'Simpan ke Supabase'}</span>
          </button>
        </div>
      )}
    </aside>
  );
}
