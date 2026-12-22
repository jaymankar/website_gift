import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import confetti from 'canvas-confetti';
import { Lock, LockOpen, Delete, CornerDownLeft } from 'lucide-react';
import { useDiary } from '../../context/DiaryContext';
import { useLive } from '../../context/LiveContext';
import { useTimeoutRegistry } from '../../hooks/useTimeoutRegistry';
import { diaryAudio } from '../../utils/audio';
import { emitCompanion } from '../../utils/companionEvents';
import {
  PencilCircleWord,
  PressedFlowerBloom,
  WashiTapeStrip,
} from '../illustrations/HandDrawnSVGs';

const WRONG_LINES = [
  'Clasp atka raha — shayad ek digit idhar-udhar!',
  'Close tha yaar… thoda aur socho.',
  'Thumbtack wala yellow note padho chupke se.',
  'Lo, doosra rescue clue bhi khul gaya!',
];

interface Scene0LockProps {
  onUnlock: () => void;
}

export const Scene0Lock: React.FC<Scene0LockProps> = ({ onUnlock }) => {
  const { data, prefersReducedMotion } = useDiary();
  const { isCloudGuest, guestPinVerified, unlockCloudGuestPin } = useLive();
  const targetPin = (data.pin || '').padEnd(data.pinLength, '0').slice(0, data.pinLength);

  const [digits, setDigits] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [wrongMsg, setWrongMsg] = useState('');
  const [rattling, setRattling] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const checkingRef = useRef(false);
  const { schedule } = useTimeoutRegistry();

  // Subtle physical book tilt following cursor
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-4.5, 4.5]), { stiffness: 120, damping: 18 });
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [3.5, -3.5]), { stiffness: 120, damping: 18 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - rect.left) / rect.width - 0.5);
    my.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    mx.set(0);
    my.set(0);
  };

  const triggerUnlock = useCallback(() => {
    setUnlocked(true);
    setWrongMsg('');
    diaryAudio.playBrassUnlock();
    emitCompanion({
      expression: 'happy',
      eventKey: 'correctPin',
      hopToCenter: true,
    });
    schedule(() => diaryAudio.playChime(), 160);

    if (!prefersReducedMotion) {
      void confetti({
        particleCount: 48,
        spread: 84,
        startVelocity: 28,
        origin: { x: 0.45, y: 0.46 },
        colors: ['#D98E9B', '#E3B04B', '#8FA68A', '#C4694A', '#FFF8EC'],
        scalar: 0.96,
        ticks: 170,
        gravity: 0.66,
      });
    }

    schedule(() => {
      onUnlock();
    }, prefersReducedMotion ? 420 : 1080);
  }, [onUnlock, prefersReducedMotion, schedule]);

  const checkPin = useCallback(
    async (code: string) => {
      if (unlocked || checkingRef.current || code.length !== data.pinLength) return;
      checkingRef.current = true;

      let matched = false;
      let serverError = '';
      if (isCloudGuest && !guestPinVerified) {
        const res = await unlockCloudGuestPin(code);
        matched = res.ok;
        serverError = res.error ?? '';
      } else {
        matched = code === targetPin;
      }

      if (matched) {
        triggerUnlock();
      } else {
        diaryAudio.playRattle();
        setAttempts((prev) => {
          const next = prev + 1;
          setWrongMsg(serverError || WRONG_LINES[(next - 1) % WRONG_LINES.length]);
          return next;
        });
        emitCompanion({
          expression: 'confused',
          eventKey: 'wrongPin',
        });
        setRattling(true);
        schedule(() => {
          setRattling(false);
          setDigits('');
          checkingRef.current = false;
        }, 440);
      }
    },
    [data.pinLength, guestPinVerified, isCloudGuest, schedule, targetPin, triggerUnlock, unlockCloudGuestPin, unlocked],
  );

  const pushDigit = useCallback(
    (d: string) => {
      if (unlocked || rattling || checkingRef.current) return;
      setDigits((prev) => {
        if (prev.length >= data.pinLength) return prev;
        diaryAudio.playLatchClick();
        const next = prev + d;
        if (next.length === data.pinLength) {
          schedule(() => { void checkPin(next); }, 130);
        }
        return next;
      });
    },
    [checkPin, data.pinLength, rattling, schedule, unlocked],
  );

  const popDigit = useCallback(() => {
    if (unlocked || rattling) return;
    diaryAudio.playTick();
    setDigits((prev) => prev.slice(0, -1));
  }, [rattling, unlocked]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key >= '0' && e.key <= '9') {
        pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        popDigit();
      } else if (e.key === 'Enter' && digits.length === data.pinLength) {
        void checkPin(digits);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checkPin, data.pinLength, digits, popDigit, pushDigit]);

  const keypadKeys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center px-4 sm:px-6 py-20"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div className="w-full max-w-[940px] mx-auto flex flex-col items-center">
        <p className="font-label text-ink-muted mb-7 text-center">
          scene 0 / the clasped diary
        </p>

        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-9 lg:gap-10 items-center">
          {/* Left: Physical Stitched Linen Diary Cover with Hinged Brass Clasp */}
          <div className="lg:col-span-7 flex justify-center" style={{ perspective: '1200px' }}>
            <motion.section
              initial={{ opacity: 0, y: 22, rotate: -0.8 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              style={prefersReducedMotion ? undefined : { rotateX, rotateY, transformStyle: 'preserve-3d' }}
              transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-full max-w-[500px] rounded-[24px] p-7 sm:p-10 md:p-11 flex flex-col items-center text-center linen-weave"
              data-cover="diary"
            >
              {/* Layered stacked paper edges peeking out behind cover */}
              <div
                className="pointer-events-none absolute -right-2 top-3 bottom-3 w-4 rounded-r-[14px] border border-[#3a2a24]/15"
                style={{
                  background:
                    'repeating-linear-gradient(90deg, #FBF6ED 0px, #FBF6ED 2px, #E6D8C2 2px, #E6D8C2 3px)',
                }}
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute -right-1 top-2 bottom-2 w-3 rounded-r-[16px] border border-[#3a2a24]/12 bg-[#F4EAD8]"
                aria-hidden="true"
              />

              {/* Main clothbound cover surface with stitched spine shadow */}
              <div
                className="absolute inset-0 rounded-[24px] pointer-events-none"
                style={{
                  backgroundColor: '#F1E4CF',
                  backgroundImage:
                    'linear-gradient(90deg, rgba(110,80,58,0.16) 0%, rgba(110,80,58,0.03) 7%, transparent 14%)',
                  boxShadow:
                    'inset -2px 0 0 rgba(255,250,240,0.6), inset 0 1px 0 rgba(255,252,245,0.7), 0 14px 28px -10px rgba(58,42,36,0.28), 0 32px 60px -18px rgba(58,42,36,0.24)',
                  border: '1px solid rgba(90,66,48,0.22)',
                }}
                aria-hidden="true"
              />

              {/* Stitched perimeter cream thread */}
              <div
                className="absolute inset-2.5 rounded-[17px] pointer-events-none"
                style={{ border: '1.5px dashed rgba(124,92,68,0.42)' }}
                aria-hidden="true"
              />

              {/* Hanging silk rose ribbon bookmark */}
              <motion.div
                animate={prefersReducedMotion ? undefined : { rotate: [-2, 2.5, -2] }}
                transition={{ repeat: Infinity, duration: 4.8, ease: 'easeInOut' }}
                style={{ transformOrigin: 'top center' }}
                className="pointer-events-none absolute -bottom-11 left-12 z-0 w-6 h-14"
                aria-hidden="true"
              >
                <div
                  className="w-full h-full shadow-sm"
                  style={{
                    backgroundColor: '#D98E9B',
                    clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)',
                  }}
                />
              </motion.div>

              {/* Corner washi tape + tucked pressed flowers */}
              <div className="hidden sm:block absolute -top-3.5 left-10 z-20">
                <WashiTapeStrip color="sage" rotate={-8} />
              </div>
              <div className="hidden sm:block absolute -top-3 right-10 z-20">
                <WashiTapeStrip color="rose" rotate={7} />
              </div>

              <div className="pointer-events-none absolute top-5 left-5 z-10 opacity-75 -rotate-12">
                <PressedFlowerBloom type="lavender" size={38} bloomed />
              </div>
              <div className="pointer-events-none absolute bottom-5 right-6 z-10 opacity-75 rotate-12">
                <PressedFlowerBloom type="buttercup" size={34} bloomed />
              </div>

              {/* Hinged leather strap + brass padlock clasp */}
              <motion.div
                animate={
                  rattling
                    ? { x: [0, -10, 10, -7, 7, -3, 0] }
                    : unlocked
                    ? { rotate: -18, x: 18, y: -6, opacity: 0.9 }
                    : { rotate: 0, x: 0, y: 0 }
                }
                transition={{
                  duration: rattling ? 0.44 : 0.65,
                  ease: rattling ? 'easeInOut' : [0.22, 1, 0.36, 1],
                }}
                style={{ transformOrigin: 'right center' }}
                className="relative z-20 mb-5 flex items-center justify-center"
              >
                {/* Stitched leather clasp strap */}
                <div
                  className="hidden sm:flex items-center justify-end pr-2 h-8 w-20 -mr-5 rounded-l-full shadow-inner"
                  style={{
                    backgroundColor: '#A96B49',
                    border: '1px solid rgba(58,42,36,0.32)',
                    boxShadow: 'inset 0 1px 0 rgba(255,235,210,0.32), 0 3px 6px rgba(58,42,36,0.2)',
                  }}
                  aria-hidden="true"
                >
                  <span className="w-2 h-2 rounded-full bg-[#E8C57B] border border-[#3a2a24]/30" />
                </div>

                {/* Brass medallion lock */}
                <div
                  className="relative w-16 h-16 rounded-full flex items-center justify-center border border-[#3a2a24]/25 shadow-md"
                  style={{
                    background: unlocked
                      ? 'radial-gradient(circle at 32% 28%, #FCE9B4 0%, #DFAC47 62%, #B5812B 100%)'
                      : 'radial-gradient(circle at 32% 28%, #F4D891 0%, #CFA047 65%, #9B6E28 100%)',
                    boxShadow:
                      '0 6px 14px -4px rgba(58,42,36,0.36), inset 0 2px 3px rgba(255,248,220,0.55)',
                  }}
                >
                  <div className="absolute inset-1.5 rounded-full border border-dashed border-[#3a2a24]/22 pointer-events-none" />
                  {unlocked ? (
                    <LockOpen className="w-6 h-6 text-[#3a2a24]" />
                  ) : (
                    <Lock className="w-6 h-6 text-[#3a2a24]" />
                  )}
                </div>

                <div
                  className="hidden sm:flex items-center pl-2 h-8 w-10 -ml-3 rounded-r-full"
                  style={{
                    backgroundColor: '#A96B49',
                    border: '1px solid rgba(58,42,36,0.32)',
                  }}
                  aria-hidden="true"
                />
              </motion.div>

              {/* Embossed cream nameplate */}
              <div className="relative z-10 px-6 py-4 rounded-[14px] bg-[#FCF7EE]/92 border border-[#3a2a24]/14 shadow-[inset_0_1px_2px_rgba(255,255,255,0.8),0_2px_8px_rgba(58,42,36,0.08)]">
                <h1
                  className="font-display-tight text-ink"
                  style={{ fontSize: 'clamp(1.95rem, 4.4vw, 3rem)' }}
                >
                  For <PencilCircleWord>{data.herName || 'you'}</PencilCircleWord>
                </h1>
                <p className="mt-2 font-hand text-2xl text-ink-soft leading-snug">
                  Kept by {data.yourName || 'me'} · {data.pinLength}-digit secret clasp
                </p>
              </div>

              {/* Brass-eyelet stitched PIN slots */}
              <div
                className="relative z-10 mt-7 flex items-center justify-center gap-3"
                aria-label={`Enter ${data.pinLength}-digit passcode`}
              >
                {Array.from({ length: data.pinLength }).map((_, idx) => {
                  const filled = idx < digits.length;
                  const active = idx === digits.length && !unlocked;
                  return (
                    <motion.div
                      key={idx}
                      animate={filled ? { scale: [1, 1.18, 1] } : { scale: 1 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                      className={`w-11 h-13 sm:w-12 sm:h-14 rounded-xl flex items-center justify-center border transition-all ${
                        unlocked
                          ? 'bg-[#8FA68A]/25 border-[#5E7459]/45 shadow-inner'
                          : active
                          ? 'bg-[#fffdf9] border-terracotta shadow-[0_0_0_3px_rgba(196,105,74,0.16)]'
                          : filled
                          ? 'bg-[#fbf4e7] border-[#3a2a24]/28 shadow-inner'
                          : 'bg-[#e9dcc7]/70 border-[#3a2a24]/15'
                      }`}
                    >
                      {filled ? (
                        <motion.span
                          initial={{ scale: 0, rotate: -30 }}
                          animate={{ scale: 1, rotate: 0 }}
                          className={`w-3.5 h-3.5 rounded-full shadow-sm ${
                            unlocked ? 'bg-sage-deep' : 'bg-terracotta'
                          }`}
                        />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#3a2a24]/18" />
                      )}
                    </motion.div>
                  );
                })}
              </div>

              {/* Feedback message */}
              <div className="relative z-10 mt-5 h-7 flex items-center justify-center">
                <AnimatePresence mode="wait">
                  {unlocked ? (
                    <motion.p
                      key="ok"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="font-hand text-2xl text-sage-deep"
                    >
                      Clasp khul gaya — welcome inside.
                    </motion.p>
                  ) : wrongMsg ? (
                    <motion.p
                      key={wrongMsg}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="font-hand text-xl text-terracotta"
                    >
                      {wrongMsg}
                    </motion.p>
                  ) : (
                    <p className="font-mono text-[11px] text-ink-muted">
                      type on keyboard or press the paper keypad
                    </p>
                  )}
                </AnimatePresence>
              </div>
            </motion.section>
          </div>

          {/* Right: Pinned Sticky Clue Notes + Handcrafted Paper Keypad */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5 flex flex-col items-center gap-5"
          >
            {/* Hint 1 pinned with brass thumbtack */}
            <div
              className="relative w-full max-w-[320px] rounded-[14px] p-5 pt-6 shadow-md -rotate-1 border border-[#3a2a24]/10"
              style={{
                backgroundColor: '#FBF0C9',
                boxShadow: '0 8px 18px -8px rgba(58,42,36,0.22)',
              }}
            >
              {/* Brass thumbtack */}
              <span
                className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full border border-[#3a2a24]/28 shadow-sm"
                style={{
                  background: 'radial-gradient(circle at 35% 30%, #FCE7AC 0%, #C8933A 100%)',
                }}
                aria-hidden="true"
              />
              <p className="font-label text-ink-muted mb-1">hint 1</p>
              <p className="font-hand text-[1.48rem] leading-snug text-ink">
                {data.hint1 || 'A special date only we remember.'}
              </p>
            </div>

            {/* Hint 2 unfolds after 3 wrong tries */}
            <AnimatePresence>
              {attempts >= 3 && (
                <motion.div
                  initial={{ opacity: 0, y: -10, rotate: 2.5, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, rotate: 1.4, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 280, damping: 20 }}
                  className="relative w-full max-w-[320px] rounded-[14px] p-5 shadow-md border border-[#d98e9b]/40"
                  style={{ backgroundColor: '#F8E7EA' }}
                >
                  <div className="absolute -top-3 right-6">
                    <WashiTapeStrip color="rose" rotate={12} />
                  </div>
                  <p className="font-label text-terracotta mb-1">hint 2 · rescue clue</p>
                  <p className="font-hand text-[1.42rem] leading-snug text-ink">
                    {data.hint2 || (isCloudGuest ? 'Ask the sender for a tiny extra clue.' : `Try typing ${targetPin}.`)}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Tactile stitched paper keypad */}
            <div
              className="w-full max-w-[320px] diary-card stitched-inset p-5"
              style={{ backgroundColor: '#FBF6ED' }}
            >
              <div className="grid grid-cols-3 gap-2.5">
                {keypadKeys.map((k) => (
                  <motion.button
                    key={k}
                    type="button"
                    whileTap={{ scale: 0.92, y: 2 }}
                    onClick={() => pushDigit(k)}
                    className="linen-btn h-12 w-full justify-center p-0 font-mono text-lg font-medium tabular-nums"
                  >
                    {k}
                  </motion.button>
                ))}
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92, y: 2 }}
                  onClick={popDigit}
                  aria-label="Backspace"
                  className="linen-btn h-12 w-full justify-center p-0 text-ink-soft"
                >
                  <Delete className="w-4 h-4" />
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92, y: 2 }}
                  onClick={() => pushDigit('0')}
                  className="linen-btn h-12 w-full justify-center p-0 font-mono text-lg font-medium tabular-nums"
                >
                  0
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92, y: 2 }}
                  onClick={() => { void checkPin(digits); }}
                  aria-label="Unlock diary"
                  className="cloth-btn h-12 w-full justify-center p-0"
                >
                  <CornerDownLeft className="w-4 h-4" />
                </motion.button>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
};
