import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import gsap from 'gsap';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import confetti from 'canvas-confetti';
import { Wind, Mic, MicOff, CakeSlice, PartyPopper, Scissors, Sparkles, Music, Play, Square } from 'lucide-react';
import { useDiary } from '../../context/DiaryContext';
import { useTimeoutRegistry } from '../../hooks/useTimeoutRegistry';
import { DEFAULT_FINALE_CONFIG } from '../../data/sampleDiary';
import { diaryAudio } from '../../utils/audio';
import { emitCompanion } from '../../utils/companionEvents';
import { formatDaysTogether } from '../../utils/imageCompress';
import { HappyBirthdayScript } from '../illustrations/HappyBirthdayScript';
import { PencilCircleWord, PressedFlowerBloom } from '../illustrations/HandDrawnSVGs';
import { FinaleVideoStage } from './finale/FinaleVideoStage';
import { FinaleAudioSetup, type MicReadyPayload } from './finale/FinaleAudioSetup';
import { LayeredBirthdayCake } from './finale/LayeredBirthdayCake';
import { FinaleSurpriseReveal } from './finale/FinaleSurpriseReveal';
import { BirthdayPartyBackdrop } from './finale/BirthdayPartyBackdrop';
import { CelebrationFireworks } from './finale/CelebrationFireworks';
import { DEFAULT_MASCOT_EXPRESSIONS } from '../../assets/mascot/defaultMascotAssets';
import type { MascotExpression } from '../../types/diary';

gsap.registerPlugin(DrawSVGPlugin);

type FinaleStage = 'video' | 'setup' | 'candles' | 'cutting' | 'surprise';

interface Scene10FinaleProps {
  onReplay: () => void;
}

const CELEBRATION_PALETTE = ['#D98E9B', '#E3B04B', '#8FA68A', '#C4694A', '#F7EFE2', '#FFF8EC'];

export const Scene10Finale: React.FC<Scene10FinaleProps> = ({ onReplay }) => {
  const {
    data,
    prefersReducedMotion,
    volume,
    setVolume,
    muted,
    toggleMute,
    startDiaryMusic,
    stopDiaryMusic,
  } = useDiary();
  const finale = data.finale ?? DEFAULT_FINALE_CONFIG;
  const candleCount = finale.candleCount;

  const initialStage: FinaleStage = finale.videoEnabled ? 'video' : 'setup';
  const [stage, setStage] = useState<FinaleStage>(initialStage);
  const [candleLevels, setCandleLevels] = useState<number[]>(() => Array(candleCount).fill(1));
  const [breathStrength, setBreathStrength] = useState(0);
  const [micActive, setMicActive] = useState(false);
  const [micStatusNote, setMicStatusNote] = useState('');
  const [blowingFeedback, setBlowingFeedback] = useState(false);
  const [showFireworks, setShowFireworks] = useState(false);
  const [cutProgress, setCutProgress] = useState(0);
  const [bdaySongActive, setBdaySongActive] = useState(false);
  const [bdaySongNeedsTap, setBdaySongNeedsTap] = useState(false);

  const hasBirthdaySong = Boolean(finale.birthdaySong?.enabled && finale.birthdaySong?.url);

  const scriptWrapRef = useRef<HTMLDivElement | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number>(0);
  const ambientLevelRef = useRef<number>(0.06);
  const candleLevelsRef = useRef<number[]>(Array(candleCount).fill(1));
  const celebrationFiredRef = useRef(false);
  const { schedule } = useTimeoutRegistry();

  const totalDays = useMemo(() => formatDaysTogether(data.togetherDate), [data.togetherDate]);

  useEffect(() => {
    candleLevelsRef.current = candleLevels;
  }, [candleLevels]);

  // Reset candle array if creator edits candleCount live in preview
  useEffect(() => {
    if (stage === 'candles' || stage === 'setup' || stage === 'video') {
      const fresh = Array(candleCount).fill(1);
      candleLevelsRef.current = fresh;
      setCandleLevels(fresh);
    }
  }, [candleCount, stage]);

  const stopMicPipeline = useCallback(() => {
    if (micRafRef.current) {
      window.cancelAnimationFrame(micRafRef.current);
      micRafRef.current = 0;
    }
    if (micCtxRef.current) {
      if (micCtxRef.current.state !== 'closed') {
        void micCtxRef.current.close().catch(() => {});
      }
      micCtxRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    setMicActive(false);
    setBreathStrength(0);
    setBlowingFeedback(false);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    return () => {
      stopMicPipeline();
      diaryAudio.stopBirthdaySong(true);
    };
  }, [stopMicPipeline]);

  const startBirthdaySongIfConfigured = useCallback(async () => {
    const songCfg = finale.birthdaySong;
    if (!songCfg?.enabled || !songCfg.url) return false;
    setBdaySongNeedsTap(false);
    const started = await diaryAudio.playBirthdaySong(songCfg.url, {
      volume: songCfg.volume ?? 0.85,
      loop: false,
      onEnded: () => setBdaySongActive(false),
      onError: () => {
        setBdaySongActive(false);
        setBdaySongNeedsTap(false);
      },
    });
    if (started) {
      setBdaySongActive(true);
      setBdaySongNeedsTap(false);
    } else {
      setBdaySongActive(false);
      setBdaySongNeedsTap(true);
    }
    return started;
  }, [finale.birthdaySong]);

  const fireCelebrationBursts = useCallback(() => {
    if (prefersReducedMotion) return;
    void confetti({
      particleCount: 72,
      spread: 98,
      startVelocity: 35,
      origin: { x: 0.5, y: 0.4 },
      colors: CELEBRATION_PALETTE,
      scalar: 1.06,
      gravity: 0.62,
      ticks: 240,
    });
    schedule(() => {
      diaryAudio.playFireworkPop();
      void confetti({
        particleCount: 44,
        angle: 60,
        spread: 60,
        origin: { x: 0.14, y: 0.52 },
        colors: CELEBRATION_PALETTE,
        gravity: 0.56,
        ticks: 210,
      });
      void confetti({
        particleCount: 44,
        angle: 120,
        spread: 60,
        origin: { x: 0.86, y: 0.52 },
        colors: CELEBRATION_PALETTE,
        gravity: 0.56,
        ticks: 210,
      });
    }, 320);
  }, [prefersReducedMotion, schedule]);

  const completeAllCandles = useCallback(() => {
    if (celebrationFiredRef.current) return;
    celebrationFiredRef.current = true;
    stopMicPipeline();
    const out = Array(candleCount).fill(0);
    candleLevelsRef.current = out;
    setCandleLevels(out);
    setShowFireworks(true);
    diaryAudio.playBlow();
    fireCelebrationBursts();

    emitCompanion({
      expression: 'celebrating',
      eventKey: 'cakeCutting',
      message: 'Yayy! Saari candles bujh gayi! Ab cake kaato!',
      popCracker: true,
      hopToCenter: true,
    });

    schedule(() => {
      diaryAudio.playChime();
      if (hasBirthdaySong) {
        void startBirthdaySongIfConfigured();
      } else {
        startDiaryMusic();
      }
    }, 360);

    schedule(() => {
      setStage('cutting');
    }, prefersReducedMotion ? 500 : 1900);
  }, [candleCount, fireCelebrationBursts, hasBirthdaySong, prefersReducedMotion, schedule, startBirthdaySongIfConfigured, startDiaryMusic, stopMicPipeline]);

  // Animate DrawSVG Happy Birthday script whenever fireworks/lettering appears
  useEffect(() => {
    if (!showFireworks || !scriptWrapRef.current) return;
    const paths = scriptWrapRef.current.querySelectorAll('.hb-draw');
    if (prefersReducedMotion) {
      gsap.set(paths, { drawSVG: '100%' });
      return;
    }
    gsap.set(paths, { drawSVG: '0%' });
    const tween = gsap.to(paths, {
      drawSVG: '100%',
      duration: 0.42,
      stagger: 0.075,
      delay: 0.12,
      ease: 'power2.inOut',
    });
    return () => {
      tween.kill();
    };
  }, [prefersReducedMotion, showFireworks]);

  // Real-time calibrated microphone breath detection
  const startBreathDetector = useCallback(
    (stream: MediaStream, ambient: number) => {
      stopMicPipeline();
      micStreamRef.current = stream;
      ambientLevelRef.current = ambient;

      try {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctx();
        micCtxRef.current = ctx;
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.6;
        source.connect(analyser);

        const dataArr = new Uint8Array(analyser.frequencyBinCount);
        setMicActive(true);
        setMicStatusNote('Blow gently toward your mic to dim the flames!');
        let sustainedFrames = 0;

        const tick = () => {
          if (!micCtxRef.current || micCtxRef.current.state === 'closed') return;
          analyser.getByteFrequencyData(dataArr);
          let sum = 0;
          for (let i = 0; i < dataArr.length; i += 1) sum += dataArr[i];
          const norm = Math.min(1, sum / (dataArr.length * 155));
          const threshold = Math.max(0.16, ambientLevelRef.current + 0.12);

          if (norm > threshold) {
            sustainedFrames += 1;
            const strength = Math.min(1, (norm - threshold) / 0.28 + 0.35);
            setBreathStrength(strength);
            setBlowingFeedback(true);

            // Require a short sustained breath (not a random click/pop) before shrinking flames
            if (sustainedFrames >= 5) {
              const decay = 0.018 + strength * 0.026;
              let litLeft = 0;
              const next = candleLevelsRef.current.map((lvl, idx) => {
                if (lvl <= 0.04) return 0;
                // Slightly stagger outer candles so they go out organically
                const factor = 0.8 + ((idx * 37) % 10) * 0.04;
                const updated = Math.max(0, lvl - decay * factor);
                if (updated > 0.04) litLeft += 1;
                return updated;
              });
              candleLevelsRef.current = next;
              setCandleLevels(next);

              if (litLeft === 0) {
                completeAllCandles();
                return;
              }
            }
          } else {
            sustainedFrames = Math.max(0, sustainedFrames - 1);
            setBreathStrength((prev) => (prev > 0.04 ? prev * 0.82 : 0));
            setBlowingFeedback(false);
          }

          micRafRef.current = window.requestAnimationFrame(tick);
        };

        micRafRef.current = window.requestAnimationFrame(tick);
      } catch {
        stopMicPipeline();
        setMicStatusNote('Mic listener unavailable — tap any candle to blow it out!');
      }
    },
    [completeAllCandles, stopMicPipeline]
  );

  const handleSetupProceed = useCallback(
    (payload: MicReadyPayload) => {
      celebrationFiredRef.current = false;
      setShowFireworks(false);
      setCutProgress(0);
      const fresh = Array(candleCount).fill(1);
      candleLevelsRef.current = fresh;
      setCandleLevels(fresh);
      setStage('candles');

      emitCompanion({
        expression: 'happy',
        message: payload.useMic
          ? 'Aankhein band karo, wish mango aur phoonk maaro!'
          : 'Aankhein band karo, wish mango aur candles tap karo!',
      });

      if (payload.useMic && payload.stream) {
        startBreathDetector(payload.stream, payload.ambientLevel);
      } else {
        setMicActive(false);
        setMicStatusNote('');
      }
    },
    [candleCount, startBreathDetector]
  );

  const handleTapCandle = useCallback(
    (index: number) => {
      if (stage !== 'candles') return;
      diaryAudio.playBlow();
      const next = [...candleLevelsRef.current];
      if ((next[index] ?? 0) <= 0.04) return;
      next[index] = 0;
      candleLevelsRef.current = next;
      setCandleLevels(next);
      setBreathStrength(0.65);
      schedule(() => setBreathStrength(0), 280);

      if (next.every((v) => v <= 0.04)) {
        completeAllCandles();
      }
    },
    [completeAllCandles, schedule, stage]
  );

  const handleBlowAllTap = useCallback(() => {
    if (stage !== 'candles') return;
    diaryAudio.playBlow();
    setBreathStrength(0.9);
    setBlowingFeedback(true);

    // Gently stagger extinguishing one by one rather than popping out instantaneously
    const indices = candleLevelsRef.current
      .map((v, i) => (v > 0.04 ? i : -1))
      .filter((i) => i >= 0);

    if (indices.length === 0) {
      completeAllCandles();
      return;
    }

    indices.forEach((candleIdx, order) => {
      schedule(() => {
        const next = [...candleLevelsRef.current];
        next[candleIdx] = 0;
        candleLevelsRef.current = next;
        setCandleLevels(next);
        if (next.every((v) => v <= 0.04)) {
          setBlowingFeedback(false);
          setBreathStrength(0);
          completeAllCandles();
        }
      }, prefersReducedMotion ? order * 40 : order * 150);
    });
  }, [completeAllCandles, prefersReducedMotion, schedule, stage]);

  const handleCutComplete = useCallback(() => {
    if (stage === 'surprise') return;
    fireCelebrationBursts();
    diaryAudio.playFireworkPop();
    emitCompanion({
      expression: 'celebrating',
      eventKey: 'cakeCutting',
      popCracker: true,
      hopToCenter: true,
    });
    setStage('surprise');
  }, [fireCelebrationBursts, stage]);

  const handleReplayCelebration = useCallback(() => {
    stopMicPipeline();
    diaryAudio.stopBirthdaySong(false);
    setBdaySongActive(false);
    setBdaySongNeedsTap(false);
    stopDiaryMusic();
    celebrationFiredRef.current = false;
    setShowFireworks(false);
    setCutProgress(0);
    const fresh = Array(candleCount).fill(1);
    candleLevelsRef.current = fresh;
    setCandleLevels(fresh);
    setStage(finale.videoEnabled ? 'video' : 'setup');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [candleCount, finale.videoEnabled, stopDiaryMusic, stopMicPipeline]);

  const litCount = candleLevels.filter((v) => v > 0.04).length;
  const inPartyRoom = stage === 'candles' || stage === 'cutting' || stage === 'surprise';
  const partyMood: 'candles' | 'cutting' | 'celebrating' =
    stage === 'surprise' || showFireworks ? 'celebrating' : stage === 'cutting' ? 'cutting' : 'candles';

  const stageCompanion: { expr: MascotExpression; line: string } = useMemo(() => {
    if (stage === 'surprise') {
      return { expr: 'celebrating', line: 'Happy Birthday! Best day ever!' };
    }
    if (stage === 'cutting') {
      if (cutProgress > 0.14) {
        return { expr: 'surprised', line: 'Ooh, neatest slice ever!' };
      }
      return { expr: 'happy', line: 'First slice goes to you!' };
    }
    if (showFireworks) {
      return { expr: 'celebrating', line: 'Yayy! Saari wish poori ho!' };
    }
    if (blowingFeedback) {
      return { expr: 'surprised', line: 'Phoonk maaro… almost out!' };
    }
    if (litCount < candleCount) {
      return { expr: 'happy', line: 'Keep going, almost there!' };
    }
    return { expr: 'thinking', line: 'Close your eyes & make a wish!' };
  }, [blowingFeedback, candleCount, cutProgress, litCount, showFireworks, stage]);

  const stageMascotSrc =
    data.mascot.expressions[stageCompanion.expr] || DEFAULT_MASCOT_EXPRESSIONS[stageCompanion.expr];

  const stepLabels: { id: FinaleStage; label: string }[] = [
    ...(finale.videoEnabled ? [{ id: 'video' as const, label: 'song' }] : []),
    { id: 'setup', label: 'sound' },
    { id: 'candles', label: 'candles' },
    { id: 'cutting', label: 'cut cake' },
    { id: 'surprise', label: 'wish' },
  ];

  return (
    <section
      className={`relative min-h-screen w-full flex flex-col items-center overflow-x-clip transition-colors duration-700 ${
        inPartyRoom ? 'bg-[#F8E6DE]' : 'bg-[#F7EFE2]'
      }`}
    >
      {/* Rich warm pastel birthday party room backdrop (after audio setup) */}
      {inPartyRoom && (
        <>
          <BirthdayPartyBackdrop mood={partyMood} prefersReducedMotion={prefersReducedMotion} />
          <CelebrationFireworks
            active={showFireworks || stage === 'surprise'}
            prefersReducedMotion={prefersReducedMotion}
          />
        </>
      )}

      {/* Subtle warm radial glow during audio setup */}
      {stage === 'setup' && (
        <div
          className="pointer-events-none fixed inset-0 z-0 opacity-60 transition-opacity duration-700"
          style={{
            background: 'radial-gradient(circle at 50% 34%, rgba(243,206,125,0.2) 0%, transparent 65%)',
          }}
          aria-hidden="true"
        />
      )}

      {/* Quiet editorial stage breadcrumbs */}
      <nav
        aria-label="Birthday finale moments"
        className="relative z-20 mt-16 sm:mt-14 mb-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 font-mono text-[11px] text-ink-muted"
      >
        {stepLabels.map((step, i) => {
          const isCurrent = step.id === stage;
          return (
            <React.Fragment key={step.id}>
              {i > 0 && <span aria-hidden="true">·</span>}
              <button
                type="button"
                onClick={() => {
                  if (step.id === 'video') {
                    stopMicPipeline();
                    stopDiaryMusic();
                  }
                  if (step.id === 'candles' || step.id === 'setup') {
                    celebrationFiredRef.current = false;
                    setShowFireworks(false);
                    setCutProgress(0);
                  }
                  if (step.id === 'cutting') {
                    setCutProgress(0);
                  }
                  setStage(step.id);
                }}
                className={`transition-colors cursor-pointer whitespace-nowrap ${
                  isCurrent ? 'text-terracotta font-medium underline underline-offset-4' : 'hover:text-ink'
                }`}
              >
                {step.label}
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      <div className="relative z-10 w-full flex-1 flex flex-col items-center">
        <AnimatePresence mode="wait">
          {stage === 'video' && (
            <motion.div
              key="finale-video"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="w-full"
            >
              <FinaleVideoStage
                config={finale}
                herName={data.herName}
                volume={volume}
                muted={muted}
                mascotImageUrl={data.mascot.expressions.happy}
                prefersReducedMotion={prefersReducedMotion}
                onComplete={() => setStage('setup')}
              />
            </motion.div>
          )}

          {stage === 'setup' && (
            <motion.div
              key="finale-setup"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.45 }}
              className="w-full"
            >
              <FinaleAudioSetup
                micAllowedByCreator={finale.micEnabled}
                volume={volume}
                muted={muted}
                onVolumeChange={setVolume}
                onToggleMute={toggleMute}
                onProceed={handleSetupProceed}
              />
            </motion.div>
          )}

          {(stage === 'candles' || stage === 'cutting' || stage === 'surprise') && (
            <motion.div
              key="finale-cake-flow"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="w-full flex flex-col items-center px-4 sm:px-6 pt-6 sm:pt-8 pb-14"
            >
              {/* Animated handwritten Happy Birthday banner once candles go out */}
              <AnimatePresence>
                {showFireworks && (
                  <motion.div
                    initial={{ opacity: 0, y: -10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    className="relative z-10 w-full max-w-[540px] flex flex-col items-center mb-1"
                  >
                    <div
                      ref={scriptWrapRef}
                      className="w-full flex justify-center drop-shadow-[0_4px_14px_rgba(243,198,108,0.45)]"
                    >
                      <HappyBirthdayScript />
                    </div>
                    <p className="font-hand text-3xl sm:text-4xl text-terracotta -mt-2 drop-shadow-[0_1px_0_rgba(255,250,242,0.9)]">
                      {data.herName || 'my favourite person'}!
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Centerpiece Layered Artisan Birthday Cake + playful side Shin-chan peek */}
              <div className="relative w-full max-w-[780px] flex flex-col md:flex-row items-center justify-center">
                <div className="relative z-10 flex justify-center w-full max-w-[560px]">
                  <LayeredBirthdayCake
                    flavor={finale.cakeFlavor}
                    topping={finale.cakeTopping}
                    candleCount={candleCount}
                    candleLevels={candleLevels}
                    breathStrength={breathStrength}
                    mode={stage === 'surprise' ? 'cut' : stage}
                    prefersReducedMotion={prefersReducedMotion}
                    onTapCandle={stage === 'candles' ? handleTapCandle : undefined}
                    onCutProgress={stage === 'cutting' ? setCutProgress : undefined}
                    onCutComplete={handleCutComplete}
                  />
                </div>

                {/* Non-intrusive stage-side Shin-chan reaction (desktop side peek, compact row on mobile) */}
                {stage !== 'surprise' && (
                  <motion.div
                    key={`${stageCompanion.expr}-${stage}`}
                    initial={prefersReducedMotion ? undefined : { opacity: 0.6, y: 6, scale: 0.94 }}
                    animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                    className="pointer-events-none relative md:absolute md:right-0 md:bottom-10 z-20 mt-1 md:mt-0 flex md:flex-col items-center gap-2 select-none"
                    aria-hidden="true"
                  >
                    <motion.div
                      animate={
                        prefersReducedMotion
                          ? undefined
                          : stageCompanion.expr === 'celebrating'
                          ? { y: [0, -8, 0], rotate: [-4, 4, -4] }
                          : stageCompanion.expr === 'surprised'
                          ? { scale: [1, 1.08, 1], y: [0, -4, 0] }
                          : { y: [0, -4, 0] }
                      }
                      transition={{
                        repeat: Infinity,
                        duration: stageCompanion.expr === 'celebrating' ? 1.1 : 2.8,
                        ease: 'easeInOut',
                      }}
                      className="w-16 h-16 md:w-24 md:h-24 order-1 md:order-2 drop-shadow-[0_8px_14px_rgba(72,44,34,0.18)]"
                    >
                      <img
                        src={stageMascotSrc}
                        alt=""
                        className="w-full h-full object-contain"
                      />
                    </motion.div>
                    <span className="order-2 md:order-1 max-w-[180px] md:max-w-[160px] rounded-2xl bg-[#FFFDF8]/92 backdrop-blur-sm border border-[#3a2a24]/12 px-3 py-1.5 font-hand text-lg md:text-[1.15rem] leading-tight text-ink text-center shadow-[0_6px_16px_-6px_rgba(58,42,36,0.2)]">
                      {stageCompanion.line}
                    </span>
                  </motion.div>
                )}
              </div>

              {/* Stage-specific interactive prompt */}
              <AnimatePresence mode="wait">
                {stage === 'candles' && (
                  <motion.div
                    key="prompt-candles"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="mt-4 flex flex-col items-center text-center gap-3.5 max-w-lg"
                  >
                    <div className="flex items-center gap-2 text-ink-muted font-mono text-xs">
                      <PressedFlowerBloom type="buttercup" size={20} bloomed />
                      <span className="tabular-nums">
                        {litCount} of {candleCount} candles glowing
                      </span>
                    </div>

                    <h2
                      className="font-display-tight text-ink"
                      style={{ fontSize: 'clamp(1.75rem, 4vw, 2.7rem)' }}
                    >
                      Close your eyes &amp; make a <PencilCircleWord>wish</PencilCircleWord>
                    </h2>

                    <p className="font-hand text-2xl text-ink-soft leading-snug">
                      {blowingFeedback
                        ? 'Keep blowing gently… the flames are dancing!'
                        : micActive
                        ? 'Blow softly toward your mic, or tap any candle directly.'
                        : 'Tap individual candles on the cake, or press the button below.'}
                    </p>

                    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                      <button type="button" onClick={handleBlowAllTap} className="cloth-btn">
                        <Wind className="w-4 h-4" />
                        <span>Blow out candles</span>
                      </button>

                      {micActive && (
                        <button
                          type="button"
                          onClick={stopMicPipeline}
                          className="linen-btn text-xs py-2.5 px-4"
                        >
                          <MicOff className="w-3.5 h-3.5 text-ink-muted" />
                          <span>Turn off mic</span>
                        </button>
                      )}
                    </div>

                    {micStatusNote && (
                      <p className="font-mono text-[11px] text-ink-muted flex items-center gap-1.5">
                        <Mic className={`w-3.5 h-3.5 ${blowingFeedback ? 'text-sage-deep' : 'text-terracotta'}`} />
                        <span>{micStatusNote}</span>
                      </p>
                    )}
                  </motion.div>
                )}

                {stage === 'cutting' && (
                  <motion.div
                    key="prompt-cutting"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="mt-4 flex flex-col items-center text-center gap-3.5 max-w-lg"
                  >
                    <p className="font-label text-terracotta flex items-center gap-1.5">
                      <Scissors className="w-3.5 h-3.5" />
                      <span>now cut the first slice</span>
                    </p>
                    <h2
                      className="font-display-tight text-ink"
                      style={{ fontSize: 'clamp(1.65rem, 3.8vw, 2.5rem)' }}
                    >
                      Slide the knife across the <PencilCircleWord>cake</PencilCircleWord>
                    </h2>
                    <p className="font-hand text-2xl text-ink-soft leading-snug">
                      Drag the knife down through the dashed line — or tap below to slice cleanly.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          diaryAudio.playSliceCut();
                          handleCutComplete();
                        }}
                        className="cloth-btn"
                      >
                        <CakeSlice className="w-4 h-4" />
                        <span>Cut the cake</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          fireCelebrationBursts();
                          diaryAudio.playFireworkPop();
                          emitCompanion({ expression: 'celebrating', popCracker: true });
                        }}
                        className="linen-btn"
                      >
                        <PartyPopper className="w-4 h-4 text-honey" />
                        <span>Pop confetti</span>
                      </button>
                      {hasBirthdaySong && (
                        <button
                          type="button"
                          onClick={() => {
                            if (bdaySongActive) {
                              diaryAudio.stopBirthdaySong(true);
                              setBdaySongActive(false);
                            } else {
                              void startBirthdaySongIfConfigured();
                            }
                          }}
                          className="linen-btn text-xs py-2.5 px-3.5"
                        >
                          {bdaySongActive ? (
                            <Square className="w-3.5 h-3.5 text-terracotta fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 text-terracotta fill-current" />
                          )}
                          <span>{bdaySongActive ? 'Stop song' : bdaySongNeedsTap ? 'Play birthday song' : 'Replay song'}</span>
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}

                {stage === 'surprise' && (
                  <motion.div
                    key="prompt-surprise"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="w-full mt-2 flex flex-col items-center"
                  >
                    <div className="flex flex-wrap items-center justify-center gap-2.5 mb-5">
                      <button
                        type="button"
                        onClick={() => {
                          fireCelebrationBursts();
                          diaryAudio.playFireworkPop();
                          emitCompanion({ expression: 'celebrating', popCracker: true });
                        }}
                        className="linen-btn text-xs py-2 px-4"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-honey" />
                        <span>Send another sparkle</span>
                      </button>
                      {hasBirthdaySong && (
                        <button
                          type="button"
                          onClick={() => {
                            if (bdaySongActive) {
                              diaryAudio.stopBirthdaySong(true);
                              setBdaySongActive(false);
                            } else {
                              void startBirthdaySongIfConfigured();
                            }
                          }}
                          className="linen-btn text-xs py-2 px-4"
                        >
                          <Music className="w-3.5 h-3.5 text-terracotta" />
                          <span>{bdaySongActive ? 'Pause song' : 'Play birthday song'}</span>
                        </button>
                      )}
                    </div>

                    <FinaleSurpriseReveal
                      config={finale}
                      herName={data.herName}
                      yourName={data.yourName}
                      totalDays={totalDays}
                      mascotImageUrl={data.mascot.expressions.celebrating}
                      onReplayCelebration={handleReplayCelebration}
                      onRevisitScrapbook={onReplay}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
};
