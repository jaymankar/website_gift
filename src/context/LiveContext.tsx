import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { useDiary } from './DiaryContext';
import { normalizeDiaryData } from '../services/diaryStorage';
import { getSupabaseClient } from '../services/supabaseClient';
import {
  createSessionResumeCode,
  fetchCreatorWorkspace,
  fetchGuestBootstrap,
  fetchServerCapabilities,
  patchCreatorEmojiSettings,
  postCreatorEmojiReaction,
  postCreatorMessage,
  postCreatorReaction,
  postGuestMessage,
  postGuestProgress,
  publishCreatorDiary,
  requestSandboxAiChat,
  revokeGuestSession,
  saveCreatorDraft,
  startOrRecoverGuestSession,
  submitGuestPinUnlock,
  triggerCreatorAiReply,
  updateCreatorControls,
  updateCreatorOpening,
} from '../services/liveApi';
import type { DiaryData, MascotExpression, SceneId } from '../types/diary';
import {
  DEFAULT_EMOJI_REACTION_SETTINGS,
  type CreatorDiarySummary,
  type DiaryGuestSessionSummary,
  type DiaryMascotEvent,
  type DiaryMessage,
  type DiaryRuntimeControls,
  type EmojiReactionIntensity,
  type EmojiReactionMode,
  type EmojiReactionPayload,
  type EmojiReactionSettings,
  type OpeningStatePayload,
  type PresenceEntry,
  type ServerCapabilities,
} from '../types/live';
import { emitCompanion } from '../utils/companionEvents';
import { emitEmojiReaction } from '../utils/emojiReactionEvents';

function mergeMessageIdempotent(list: DiaryMessage[], incoming: DiaryMessage): DiaryMessage[] {
  const existingIdx = list.findIndex(
    (m) =>
      m.id === incoming.id ||
      (incoming.client_message_id && m.client_message_id === incoming.client_message_id)
  );
  if (existingIdx >= 0) {
    const next = [...list];
    next[existingIdx] = incoming;
    return next;
  }
  return [...list, incoming].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
}

function getGuestUrlParams(): { slug: string; inviteToken: string } | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const slug = params.get('gift')?.trim() ?? '';
  const inviteToken = params.get('invite')?.trim() ?? '';
  if (!slug) return null;
  return { slug, inviteToken };
}

interface LiveContextValue {
  capabilities: ServerCapabilities;
  supabaseReady: boolean;
  realtimeStatus: 'disconnected' | 'connecting' | 'connected';

  // Creator Auth
  creatorUser: User | null;
  creatorAccessToken: string | null;
  authLoading: boolean;
  signInCreator: (email: string, password: string) => Promise<void>;
  signUpCreator: (email: string, password: string) => Promise<string | null>;
  signOutCreator: () => Promise<void>;

  // Creator Live Workspace
  activeDiary: CreatorDiarySummary | null;
  controls: DiaryRuntimeControls | null;
  sessions: DiaryGuestSessionSummary[];
  messages: DiaryMessage[];
  presence: PresenceEntry[];
  guestOnlineCount: number;
  lastShareUrl: string | null;
  liveBusy: boolean;
  liveError: string;
  clearLiveError: () => void;
  refreshCreatorWorkspace: () => Promise<void>;
  saveDraftToCloud: (slug?: string) => Promise<CreatorDiarySummary | null>;
  publishToCloud: (rotateInvite?: boolean, slug?: string) => Promise<string | null>;
  patchControls: (
    partial: Partial<Pick<DiaryRuntimeControls, 'chat_enabled' | 'ai_enabled' | 'chat_mode' | 'auto_react_enabled'>>
  ) => Promise<void>;
  updateOpeningControls: (partial: {
    enabled?: boolean;
    openDate?: string;
    openTime?: string;
    timezone?: string;
    manualOverride?: 'auto' | 'open' | 'closed';
    countdownChatEnabled?: boolean;
  }) => Promise<OpeningStatePayload | null>;
  sendCreatorChat: (content: string, replyToId?: string | null, expression?: MascotExpression) => Promise<void>;
  runCreatorAiReply: (replyToId: string) => Promise<void>;
  sendMascotReaction: (params: {
    expression: MascotExpression;
    message?: string;
    popCracker?: boolean;
  }) => Promise<void>;
  reactionSettings: EmojiReactionSettings;
  updateEmojiSettings: (partial: Partial<EmojiReactionSettings>) => Promise<void>;
  sendEmojiReaction: (params: {
    emoji: string;
    mode: EmojiReactionMode;
    intensity: EmojiReactionIntensity;
    message?: string;
  }) => Promise<{ ok: boolean; deliveredSessions: number; error?: string }>;
  generateResumeCodeForSession: (sessionId: string) => Promise<{ resumeCode: string; expiresAt: string } | null>;
  revokeSession: (sessionId: string) => Promise<void>;

  // Guest Cloud Session & Authoritative Opening State
  isCloudGuest: boolean;
  guestSlug: string | null;
  guestSessionId: string | null;
  guestPinVerified: boolean;
  guestLoading: boolean;
  guestError: string;
  openingState: OpeningStatePayload | null;
  getAuthoritativeNowMs: () => number;
  refreshGuestOpeningState: () => Promise<OpeningStatePayload | null>;
  recoverGuestWithCode: (slug: string, code: string) => Promise<boolean>;
  unlockCloudGuestPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  sendGuestChat: (content: string, sceneIndex: number) => Promise<{ aiError?: string }>;

  // Sandbox AI (Live Preview inside creator dashboard)
  sendSandboxPreviewChat: (
    message: string,
    sceneIndex: number,
    previewData: DiaryData,
    history: { sender_role: string; content: string }[]
  ) => Promise<{ reply: string; expression: MascotExpression }>;
}

const LiveContext = createContext<LiveContextValue | null>(null);

export const LiveProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { data: diaryData, patchData, setMode, setScene, scene, mode } = useDiary();

  const [capabilities, setCapabilities] = useState<ServerCapabilities>({
    supabaseConfigured: false,
    geminiConfigured: false,
  });
  const [realtimeStatus, setRealtimeStatus] = useState<'disconnected' | 'connecting' | 'connected'>(
    'disconnected'
  );

  // Creator Auth
  const [creatorUser, setCreatorUser] = useState<User | null>(null);
  const [creatorAccessToken, setCreatorAccessToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Creator Workspace & Shared Live State
  const [activeDiary, setActiveDiary] = useState<CreatorDiarySummary | null>(null);
  const [controls, setControls] = useState<DiaryRuntimeControls | null>(null);
  const [sessions, setSessions] = useState<DiaryGuestSessionSummary[]>([]);
  const [messages, setMessages] = useState<DiaryMessage[]>([]);
  const [presence, setPresence] = useState<PresenceEntry[]>([]);
  const [lastShareUrl, setLastShareUrl] = useState<string | null>(null);
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveError, setLiveError] = useState('');

  // Guest Session (in-memory Bearer fallback paired with HttpOnly cookie)
  const guestUrlParams = useMemo(() => getGuestUrlParams(), []);
  const [isCloudGuest, setIsCloudGuest] = useState<boolean>(Boolean(guestUrlParams));
  const [guestSlug, setGuestSlug] = useState<string | null>(guestUrlParams?.slug ?? null);
  const [guestSessionId, setGuestSessionId] = useState<string | null>(null);
  const [guestRealtimeChannel, setGuestRealtimeChannel] = useState<string | null>(null);
  const [guestDiaryId, setGuestDiaryId] = useState<string | null>(null);
  const [guestPinVerified, setGuestPinVerified] = useState<boolean>(false);
  const [guestLoading, setGuestLoading] = useState<boolean>(Boolean(guestUrlParams));
  const [guestError, setGuestError] = useState<string>('');
  const [openingState, setOpeningState] = useState<OpeningStatePayload | null>(null);
  const [reactionSettings, setReactionSettings] = useState<EmojiReactionSettings>(
    DEFAULT_EMOJI_REACTION_SETTINGS
  );
  const reactionSettingsRef = useRef<EmojiReactionSettings>(DEFAULT_EMOJI_REACTION_SETTINGS);
  reactionSettingsRef.current = reactionSettings;
  const serverOffsetMsRef = useRef<number>(0);
  const guestTokenRef = useRef<string | null>(null);
  const lastProgressRef = useRef<number>(-1);
  const lastMessageAtRef = useRef<string | null>(null);
  const sceneRef = useRef<SceneId>(scene);
  const creatorPresenceChannelRef = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null>(null);
  const guestPresenceChannelRef = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null>(null);
  sceneRef.current = scene;

  const applyServerClock = useCallback((serverNow?: string) => {
    if (!serverNow) return;
    const ms = Date.parse(serverNow);
    if (!Number.isNaN(ms)) {
      serverOffsetMsRef.current = ms - Date.now();
    }
  }, []);

  const getAuthoritativeNowMs = useCallback(
    () => Date.now() + serverOffsetMsRef.current,
    []
  );

  const supabaseClient = useMemo(() => getSupabaseClient(), []);
  const supabaseReady = Boolean(supabaseClient && capabilities.supabaseConfigured);

  useEffect(() => {
    if (messages.length > 0) {
      lastMessageAtRef.current = messages[messages.length - 1].created_at;
    }
  }, [messages]);

  // 1. Check backend capabilities (never crashes if offline)
  useEffect(() => {
    let active = true;
    fetchServerCapabilities()
      .then((caps) => {
        if (active) setCapabilities(caps);
      })
      .catch(() => {
        // Keep conservative false defaults when server health endpoint is unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  // 2. Listen to Supabase Auth state for Creator
  useEffect(() => {
    if (!supabaseClient) {
      setAuthLoading(false);
      return;
    }

    supabaseClient.auth.getSession().then(({ data }) => {
      setCreatorUser(data.session?.user ?? null);
      setCreatorAccessToken(data.session?.access_token ?? null);
      setAuthLoading(false);
    });

    const { data: sub } = supabaseClient.auth.onAuthStateChange((_event, session) => {
      setCreatorUser(session?.user ?? null);
      setCreatorAccessToken(session?.access_token ?? null);
      if (!session) {
        setActiveDiary(null);
        setControls(null);
        setSessions([]);
        setMessages([]);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [supabaseClient]);

  const refreshCreatorWorkspace = useCallback(async () => {
    if (!creatorAccessToken) return;
    setLiveError('');
    try {
      const payload = await fetchCreatorWorkspace(creatorAccessToken);
      setActiveDiary(payload.activeDiary);
      setControls(payload.controls);
      setSessions(payload.sessions ?? []);
      setMessages(payload.messages ?? []);
      if (payload.openingState) setOpeningState(payload.openingState);
      if (payload.reactionSettings) setReactionSettings(payload.reactionSettings);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Unable to load live dashboard.');
    }
  }, [creatorAccessToken]);

  // Auto-load creator workspace after sign-in
  useEffect(() => {
    if (creatorAccessToken && !isCloudGuest && capabilities.supabaseConfigured) {
      void refreshCreatorWorkspace();
    }
  }, [capabilities.supabaseConfigured, creatorAccessToken, isCloudGuest, refreshCreatorWorkspace]);

  // 3. Guest session bootstrap from invite URL
  useEffect(() => {
    if (!guestUrlParams) return;
    let active = true;
    setGuestLoading(true);
    setGuestError('');

    startOrRecoverGuestSession({
      slug: guestUrlParams.slug,
      inviteToken: guestUrlParams.inviteToken || undefined,
      deviceLabel: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : undefined,
    })
      .then((res) => {
        if (!active) return;
        if (res.sessionToken) guestTokenRef.current = res.sessionToken;
        setIsCloudGuest(true);
        setGuestSlug(res.slug);
        setGuestDiaryId(res.diaryId);
        setGuestSessionId(res.sessionId);
        setGuestRealtimeChannel(res.realtimeChannel);
        setGuestPinVerified(res.pinVerified);
        setControls(res.controls);
        setMessages(res.messages ?? []);
        applyServerClock(res.serverNow);
        if (res.openingState) setOpeningState(res.openingState);
        if (res.reactionSettings) setReactionSettings(res.reactionSettings);
        if (res.publishedData) {
          patchData(normalizeDiaryData(res.publishedData as Partial<DiaryData>));
        }
        setMode('gift');
        setScene((res.pinVerified ? Math.max(1, res.currentScene) : 0) as SceneId);
      })
      .catch((err) => {
        if (!active) return;
        setGuestError(err instanceof Error ? err.message : 'Unable to open this birthday link.');
      })
      .finally(() => {
        if (active) setGuestLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyServerClock, guestUrlParams, patchData, setMode, setScene]);

  const refreshGuestOpeningState = useCallback(async (): Promise<OpeningStatePayload | null> => {
    if (!isCloudGuest || !guestSessionId) return null;
    try {
      const fresh = await fetchGuestBootstrap(guestTokenRef.current, lastMessageAtRef.current ?? undefined);
      applyServerClock(fresh.serverNow);
      if (fresh.openingState) setOpeningState(fresh.openingState);
      if (fresh.reactionSettings) setReactionSettings(fresh.reactionSettings);
      if (fresh.controls) setControls(fresh.controls);
      if (fresh.publishedData) {
        patchData(normalizeDiaryData(fresh.publishedData as Partial<DiaryData>));
      }
      if (fresh.messages?.length) {
        setMessages((prev) =>
          fresh.messages.reduce((acc, m) => mergeMessageIdempotent(acc, m), prev)
        );
      }
      return fresh.openingState ?? null;
    } catch {
      return null;
    }
  }, [applyServerClock, guestSessionId, isCloudGuest, patchData]);

  // Periodically re-sync authoritative opening clock while waiting (including tab wake)
  useEffect(() => {
    if (!isCloudGuest || !guestSessionId || !openingState || openingState.isOpened) return;
    const onVisible = () => {
      if (!document.hidden) void refreshGuestOpeningState();
    };
    const intervalId = window.setInterval(() => {
      if (!document.hidden) void refreshGuestOpeningState();
    }, 60_000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [guestSessionId, isCloudGuest, openingState, refreshGuestOpeningState]);

  // 4. Report guest scene progress (throttled on change)
  useEffect(() => {
    if (!isCloudGuest || !guestSessionId || mode !== 'gift') return;
    if (lastProgressRef.current === scene) return;
    lastProgressRef.current = scene;
    void postGuestProgress(guestTokenRef.current, scene).catch(() => {
      // Non-fatal progress sync blip
    });
  }, [guestSessionId, isCloudGuest, mode, scene]);

  // 5. Supabase Realtime for Creator (RLS-filtered postgres_changes + presence)
  useEffect(() => {
    if (!supabaseClient || !creatorAccessToken || !activeDiary?.id || isCloudGuest) return;
    const diaryId = activeDiary.id;
    setRealtimeStatus('connecting');

    const dbChannel = supabaseClient
      .channel(`creator:${diaryId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'diary_messages', filter: `diary_id=eq.${diaryId}` },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const row = payload.new as DiaryMessage;
            setMessages((prev) => mergeMessageIdempotent(prev, row));
          } else if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string })?.id;
            if (oldId) setMessages((prev) => prev.filter((m) => m.id !== oldId));
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'diary_runtime_controls',
          filter: `diary_id=eq.${diaryId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            setControls(payload.new as DiaryRuntimeControls);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'diary_guest_sessions',
          filter: `diary_id=eq.${diaryId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const row = payload.new as DiaryGuestSessionSummary;
            setSessions((prev) => {
              const idx = prev.findIndex((s) => s.id === row.id);
              if (idx >= 0) {
                const copy = [...prev];
                copy[idx] = row;
                return copy;
              }
              return [row, ...prev];
            });
          } else if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string })?.id;
            if (oldId) setSessions((prev) => prev.filter((s) => s.id !== oldId));
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected');
          void refreshCreatorWorkspace();
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          setRealtimeStatus('disconnected');
        }
      });

    const presenceChannel = supabaseClient
      .channel(`diary:${diaryId}:presence`, {
        config: { presence: { key: `creator-${creatorUser?.id ?? 'owner'}` } },
      })
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState<PresenceEntry>();
        const flat: PresenceEntry[] = [];
        Object.values(state).forEach((entries) => {
          entries.forEach((e) => flat.push(e));
        });
        setPresence(flat);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          creatorPresenceChannelRef.current = presenceChannel;
          await presenceChannel.track({
            role: 'creator',
            currentScene: sceneRef.current,
            onlineAt: new Date().toISOString(),
          });
        }
      });

    return () => {
      creatorPresenceChannelRef.current = null;
      void supabaseClient.removeChannel(dbChannel);
      void supabaseClient.removeChannel(presenceChannel);
      setRealtimeStatus('disconnected');
    };
  }, [activeDiary?.id, creatorAccessToken, creatorUser?.id, isCloudGuest, refreshCreatorWorkspace, supabaseClient]);

  // Update creator presence scene without tearing down realtime channels
  useEffect(() => {
    const ch = creatorPresenceChannelRef.current;
    if (!ch) return;
    void ch.track({
      role: 'creator',
      currentScene: scene,
      onlineAt: new Date().toISOString(),
    });
  }, [scene]);

  // 6. Supabase Realtime for Guest (session-scoped broadcast + presence)
  useEffect(() => {
    if (!supabaseClient || !isCloudGuest || !guestRealtimeChannel || !guestDiaryId) return;
    setRealtimeStatus('connecting');

    const broadcastChannel = supabaseClient
      .channel(guestRealtimeChannel)
      .on('broadcast', { event: 'chat_message' }, ({ payload }) => {
        const incoming = (payload as { message?: DiaryMessage })?.message;
        if (incoming) {
          setMessages((prev) => mergeMessageIdempotent(prev, incoming));
          if (incoming.sender_role !== 'guest') {
            emitCompanion({
              expression: incoming.expression ?? 'happy',
              message: incoming.content.slice(0, 140),
            });
          }
        }
      })
      .on('broadcast', { event: 'runtime_controls' }, ({ payload }) => {
        if (payload && typeof payload === 'object') {
          setControls(payload as DiaryRuntimeControls);
        }
      })
      .on('broadcast', { event: 'mascot_event' }, ({ payload }) => {
        const ev = (payload as { event?: DiaryMascotEvent })?.event;
        if (ev) {
          emitCompanion({
            expression: ev.expression,
            message: ev.message ?? undefined,
            popCracker: ev.pop_cracker,
          });
        }
      })
      .on('broadcast', { event: 'opening_state' }, ({ payload }) => {
        const data = payload as { serverNow?: string; openingState?: OpeningStatePayload } | undefined;
        if (data?.serverNow) applyServerClock(data.serverNow);
        if (data?.openingState) {
          setOpeningState(data.openingState);
          if (data.openingState.isOpened) {
            void refreshGuestOpeningState();
          }
        }
      })
      .on('broadcast', { event: 'emoji_reaction' }, ({ payload }) => {
        if (!reactionSettingsRef.current.enabled) return;
        const incoming = (payload as { reaction?: EmojiReactionPayload })?.reaction;
        if (incoming?.emoji && incoming?.id) {
          emitEmojiReaction(incoming, 'live');
        }
      })
      .on('broadcast', { event: 'reaction_settings' }, ({ payload }) => {
        const next = (payload as { reactionSettings?: EmojiReactionSettings })?.reactionSettings;
        if (next && typeof next.enabled === 'boolean') {
          setReactionSettings(next);
        }
      })
      .on('broadcast', { event: 'diary_updated' }, () => {
        void refreshGuestOpeningState();
      })
      .on('broadcast', { event: 'session_revoked' }, () => {
        setGuestError('This invite session was closed by the sender.');
        setGuestPinVerified(false);
        setGuestSessionId(null);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected');
          void fetchGuestBootstrap(guestTokenRef.current, lastMessageAtRef.current ?? undefined)
            .then((fresh) => {
              applyServerClock(fresh.serverNow);
              if (fresh.openingState) setOpeningState(fresh.openingState);
              if (fresh.reactionSettings) setReactionSettings(fresh.reactionSettings);
              setControls(fresh.controls);
              if (fresh.messages?.length) {
                setMessages((prev) =>
                  fresh.messages.reduce((acc, m) => mergeMessageIdempotent(acc, m), prev)
                );
              }
            })
            .catch(() => {
              // ignore initial noop
            });
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          setRealtimeStatus('disconnected');
        }
      });

    const presenceChannel = supabaseClient
      .channel(`diary:${guestDiaryId}:presence`, {
        config: { presence: { key: `guest-${guestSessionId ?? 'visitor'}` } },
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          guestPresenceChannelRef.current = presenceChannel;
          await presenceChannel.track({
            role: 'guest',
            sessionId: guestSessionId ?? undefined,
            currentScene: sceneRef.current,
            onlineAt: new Date().toISOString(),
          });
        }
      });

    return () => {
      guestPresenceChannelRef.current = null;
      void supabaseClient.removeChannel(broadcastChannel);
      void supabaseClient.removeChannel(presenceChannel);
      setRealtimeStatus('disconnected');
    };
  }, [applyServerClock, guestDiaryId, guestRealtimeChannel, guestSessionId, isCloudGuest, refreshGuestOpeningState, supabaseClient]);

  // Update guest presence scene without tearing down the chat broadcast channel
  useEffect(() => {
    const ch = guestPresenceChannelRef.current;
    if (!ch || !isCloudGuest) return;
    void ch.track({
      role: 'guest',
      sessionId: guestSessionId ?? undefined,
      currentScene: scene,
      onlineAt: new Date().toISOString(),
    });
  }, [guestSessionId, isCloudGuest, scene]);

  // Creator Auth actions
  const signInCreator = useCallback(
    async (email: string, password: string) => {
      if (!supabaseClient) throw new Error('Supabase client is not configured yet.');
      const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
    },
    [supabaseClient]
  );

  const signUpCreator = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      if (!supabaseClient) throw new Error('Supabase client is not configured yet.');
      const { data, error } = await supabaseClient.auth.signUp({ email, password });
      if (error) throw new Error(error.message);
      if (!data.session) {
        return 'Account created! Check your email to confirm, then sign in.';
      }
      return null;
    },
    [supabaseClient]
  );

  const signOutCreator = useCallback(async () => {
    if (!supabaseClient) return;
    await supabaseClient.auth.signOut();
  }, [supabaseClient]);

  // Creator Live actions
  const saveDraftToCloud = useCallback(
    async (slug?: string): Promise<CreatorDiarySummary | null> => {
      if (!creatorAccessToken) {
        setLiveError('Sign in first to save your diary to Supabase.');
        return null;
      }
      setLiveBusy(true);
      setLiveError('');
      try {
        const res = await saveCreatorDraft(creatorAccessToken, {
          diaryId: activeDiary?.id ?? null,
          slug,
          draftData: diaryData,
        });
        setActiveDiary(res.diary);
        return res.diary;
      } catch (err) {
        setLiveError(err instanceof Error ? err.message : 'Could not save draft.');
        return null;
      } finally {
        setLiveBusy(false);
      }
    },
    [activeDiary?.id, creatorAccessToken, diaryData]
  );

  const publishToCloud = useCallback(
    async (rotateInvite = false, slug?: string): Promise<string | null> => {
      if (!creatorAccessToken) {
        setLiveError('Sign in first to publish your diary.');
        return null;
      }
      setLiveBusy(true);
      setLiveError('');
      try {
        let targetId = activeDiary?.id ?? null;
        if (!targetId) {
          const created = await saveCreatorDraft(creatorAccessToken, {
            slug,
            draftData: diaryData,
          });
          targetId = created.diary.id;
          setActiveDiary(created.diary);
        }
        const res = await publishCreatorDiary(creatorAccessToken, targetId, diaryData, rotateInvite);
        setActiveDiary(res.diary);
        if (res.shareUrl) setLastShareUrl(res.shareUrl);
        return res.shareUrl;
      } catch (err) {
        setLiveError(err instanceof Error ? err.message : 'Could not publish diary.');
        return null;
      } finally {
        setLiveBusy(false);
      }
    },
    [activeDiary?.id, creatorAccessToken, diaryData]
  );

  const patchControls = useCallback(
    async (
      partial: Partial<
        Pick<DiaryRuntimeControls, 'chat_enabled' | 'ai_enabled' | 'chat_mode' | 'auto_react_enabled'>
      >
    ) => {
      if (!creatorAccessToken || !activeDiary?.id) return;
      setLiveError('');
      try {
        const res = await updateCreatorControls(creatorAccessToken, activeDiary.id, partial);
        setControls(res.controls);
      } catch (err) {
        setLiveError(err instanceof Error ? err.message : 'Could not update live controls.');
      }
    },
    [activeDiary?.id, creatorAccessToken]
  );

  const updateOpeningControls = useCallback(
    async (partial: {
      enabled?: boolean;
      openDate?: string;
      openTime?: string;
      timezone?: string;
      manualOverride?: 'auto' | 'open' | 'closed';
      countdownChatEnabled?: boolean;
    }): Promise<OpeningStatePayload | null> => {
      if (!creatorAccessToken || !activeDiary?.id) return null;
      setLiveError('');
      try {
        const res = await updateCreatorOpening(creatorAccessToken, activeDiary.id, partial);
        applyServerClock(res.serverNow);
        setOpeningState(res.openingState);
        return res.openingState;
      } catch (err) {
        setLiveError(err instanceof Error ? err.message : 'Could not update opening controls.');
        return null;
      }
    },
    [activeDiary?.id, applyServerClock, creatorAccessToken]
  );

  const sendCreatorChat = useCallback(
    async (content: string, replyToId?: string | null, expression: MascotExpression = 'happy') => {
      if (!creatorAccessToken || !activeDiary?.id) return;
      setLiveError('');
      const clientMessageId = `cr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await postCreatorMessage(creatorAccessToken, activeDiary.id, {
        content,
        replyToId,
        expression,
        clientMessageId,
      });
      setMessages((prev) => mergeMessageIdempotent(prev, res.message));
    },
    [activeDiary?.id, creatorAccessToken]
  );

  const runCreatorAiReply = useCallback(
    async (replyToId: string) => {
      if (!creatorAccessToken || !activeDiary?.id) return;
      setLiveError('');
      setLiveBusy(true);
      try {
        const res = await triggerCreatorAiReply(creatorAccessToken, activeDiary.id, replyToId);
        if (res.message) {
          setMessages((prev) => mergeMessageIdempotent(prev, res.message!));
        }
      } catch (err) {
        setLiveError(err instanceof Error ? err.message : 'Could not trigger Shin-chan AI reply.');
      } finally {
        setLiveBusy(false);
      }
    },
    [activeDiary?.id, creatorAccessToken]
  );

  const sendMascotReaction = useCallback(
    async (params: { expression: MascotExpression; message?: string; popCracker?: boolean }) => {
      if (!creatorAccessToken || !activeDiary?.id) return;
      setLiveError('');
      await postCreatorReaction(creatorAccessToken, activeDiary.id, params);
      // Also mirror gently inside creator's own corner mascot for immediate feedback
      emitCompanion({
        expression: params.expression,
        message: params.message,
        popCracker: params.popCracker,
      });
    },
    [activeDiary?.id, creatorAccessToken]
  );

  const updateEmojiSettings = useCallback(
    async (partial: Partial<EmojiReactionSettings>) => {
      if (!creatorAccessToken || !activeDiary?.id) return;
      setLiveError('');
      const prev = reactionSettingsRef.current;
      const optimistic = { ...prev, ...partial };
      setReactionSettings(optimistic);
      try {
        const res = await patchCreatorEmojiSettings(creatorAccessToken, activeDiary.id, partial);
        setReactionSettings(res.reactionSettings);
      } catch (err) {
        setReactionSettings(prev);
        setLiveError(err instanceof Error ? err.message : 'Could not update emoji reaction settings.');
      }
    },
    [activeDiary?.id, creatorAccessToken]
  );

  const sendEmojiReaction = useCallback(
    async (params: {
      emoji: string;
      mode: EmojiReactionMode;
      intensity: EmojiReactionIntensity;
      message?: string;
    }): Promise<{ ok: boolean; deliveredSessions: number; error?: string }> => {
      if (!creatorAccessToken || !activeDiary?.id) {
        return { ok: false, deliveredSessions: 0, error: 'Sign in and save your diary first.' };
      }
      setLiveError('');
      try {
        const clientEventId = `er-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const res = await postCreatorEmojiReaction(creatorAccessToken, activeDiary.id, {
          ...params,
          clientEventId,
        });
        return { ok: res.ok, deliveredSessions: res.deliveredSessions };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Could not send live reaction.';
        return { ok: false, deliveredSessions: 0, error: message };
      }
    },
    [activeDiary?.id, creatorAccessToken]
  );

  const generateResumeCodeForSession = useCallback(
    async (sessionId: string) => {
      if (!creatorAccessToken || !activeDiary?.id) return null;
      return createSessionResumeCode(creatorAccessToken, activeDiary.id, sessionId);
    },
    [activeDiary?.id, creatorAccessToken]
  );

  const revokeSession = useCallback(
    async (sessionId: string) => {
      if (!creatorAccessToken || !activeDiary?.id) return;
      await revokeGuestSession(creatorAccessToken, activeDiary.id, sessionId);
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, revoked_at: new Date().toISOString() } : s))
      );
    },
    [activeDiary?.id, creatorAccessToken]
  );

  // Guest actions
  const recoverGuestWithCode = useCallback(
    async (slug: string, code: string): Promise<boolean> => {
      setGuestLoading(true);
      setGuestError('');
      try {
        const res = await startOrRecoverGuestSession({ slug, resumeCode: code });
        if (res.sessionToken) guestTokenRef.current = res.sessionToken;
        setIsCloudGuest(true);
        setGuestSlug(res.slug);
        setGuestDiaryId(res.diaryId);
        setGuestSessionId(res.sessionId);
        setGuestRealtimeChannel(res.realtimeChannel);
        setGuestPinVerified(res.pinVerified);
        setControls(res.controls);
        setMessages(res.messages ?? []);
        applyServerClock(res.serverNow);
        if (res.openingState) setOpeningState(res.openingState);
        if (res.reactionSettings) setReactionSettings(res.reactionSettings);
        if (res.publishedData) {
          patchData(normalizeDiaryData(res.publishedData as Partial<DiaryData>));
        }
        setMode('gift');
        setScene((res.pinVerified ? Math.max(1, res.currentScene) : 0) as SceneId);
        return true;
      } catch (err) {
        setGuestError(err instanceof Error ? err.message : 'Recovery code failed.');
        return false;
      } finally {
        setGuestLoading(false);
      }
    },
    [applyServerClock, patchData, setMode, setScene]
  );

  const unlockCloudGuestPin = useCallback(
    async (pin: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await submitGuestPinUnlock(guestTokenRef.current, pin);
        setGuestPinVerified(true);
        if (res.publishedData) {
          patchData(normalizeDiaryData(res.publishedData as Partial<DiaryData>));
        }
        if (res.messages) setMessages(res.messages);
        if (res.controls) setControls(res.controls);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Incorrect PIN.',
        };
      }
    },
    [patchData]
  );

  const sendGuestChat = useCallback(
    async (content: string, sceneIndex: number): Promise<{ aiError?: string }> => {
      const clientMessageId = `g-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await postGuestMessage(guestTokenRef.current, {
        content,
        sceneIndex,
        clientMessageId,
      });
      setMessages((prev) => {
        let next = mergeMessageIdempotent(prev, res.guestMessage);
        if (res.aiMessage) next = mergeMessageIdempotent(next, res.aiMessage);
        return next;
      });
      if (res.aiMessage) {
        emitCompanion({
          expression: res.aiMessage.expression ?? 'happy',
          message: res.aiMessage.content.slice(0, 140),
          popCracker: res.aiMessage.expression === 'celebrating',
        });
      }
      return { aiError: res.aiError };
    },
    []
  );

  const sendSandboxPreviewChat = useCallback(
    async (
      message: string,
      sceneIndex: number,
      previewData: DiaryData,
      history: { sender_role: string; content: string }[]
    ) => {
      if (!creatorAccessToken) {
        throw new Error('Sign in to your creator account in the Live tab to test AI replies.');
      }
      return requestSandboxAiChat(creatorAccessToken, {
        message,
        sceneIndex,
        diaryData: previewData,
        history,
      });
    },
    [creatorAccessToken]
  );

  const guestOnlineCount = useMemo(
    () => presence.filter((p) => p.role === 'guest').length,
    [presence]
  );

  const value = useMemo<LiveContextValue>(
    () => ({
      capabilities,
      supabaseReady,
      realtimeStatus,
      creatorUser,
      creatorAccessToken,
      authLoading,
      signInCreator,
      signUpCreator,
      signOutCreator,
      activeDiary,
      controls,
      sessions,
      messages,
      presence,
      guestOnlineCount,
      lastShareUrl,
      liveBusy,
      liveError,
      clearLiveError: () => setLiveError(''),
      refreshCreatorWorkspace,
      saveDraftToCloud,
      publishToCloud,
      patchControls,
      updateOpeningControls,
      sendCreatorChat,
      runCreatorAiReply,
      sendMascotReaction,
      reactionSettings,
      updateEmojiSettings,
      sendEmojiReaction,
      generateResumeCodeForSession,
      revokeSession,
      isCloudGuest,
      guestSlug,
      guestSessionId,
      guestPinVerified,
      guestLoading,
      guestError,
      openingState,
      getAuthoritativeNowMs,
      refreshGuestOpeningState,
      recoverGuestWithCode,
      unlockCloudGuestPin,
      sendGuestChat,
      sendSandboxPreviewChat,
    }),
    [
      activeDiary,
      authLoading,
      capabilities,
      controls,
      creatorAccessToken,
      creatorUser,
      generateResumeCodeForSession,
      getAuthoritativeNowMs,
      guestError,
      guestLoading,
      guestOnlineCount,
      guestPinVerified,
      guestSessionId,
      guestSlug,
      isCloudGuest,
      lastShareUrl,
      liveBusy,
      liveError,
      messages,
      openingState,
      patchControls,
      presence,
      publishToCloud,
      reactionSettings,
      realtimeStatus,
      recoverGuestWithCode,
      refreshCreatorWorkspace,
      refreshGuestOpeningState,
      revokeSession,
      runCreatorAiReply,
      saveDraftToCloud,
      sendCreatorChat,
      sendEmojiReaction,
      sendGuestChat,
      sendMascotReaction,
      sendSandboxPreviewChat,
      sessions,
      signInCreator,
      signOutCreator,
      signUpCreator,
      supabaseReady,
      unlockCloudGuestPin,
      updateEmojiSettings,
      updateOpeningControls,
    ]
  );

  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
};

export function useLive(): LiveContextValue {
  const ctx = useContext(LiveContext);
  if (!ctx) throw new Error('useLive must be used inside LiveProvider');
  return ctx;
}
