import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { RotateCw } from 'lucide-react';
import { useDiary } from '../../../context/DiaryContext';
import { GENERATED_ASSETS } from '../../../types/diary';
import { diaryAudio } from '../../../utils/audio';
import { emitCompanion } from '../../../utils/companionEvents';
import { SafeImage } from '../../ui/SafeImage';
import { PencilCircleWord, WashiTapeStrip } from '../../illustrations/HandDrawnSVGs';
import { RoomFrame, fireRoomSparkle } from './RoomFrame';

interface Room8LetterProps {
  onBack: () => void;
  onNext: () => void;
}

export const Room8Letter: React.FC<Room8LetterProps> = ({ onBack, onNext }) => {
  const { data, prefersReducedMotion } = useDiary();
  const [opened, setOpened] = useState(false);
  const [typedCount, setTypedCount] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const letterMoodTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (letterMoodTimerRef.current) window.clearTimeout(letterMoodTimerRef.current);
    };
  }, []);

  const fullText =
    data.letter.trim().length > 0
      ? data.letter
      : `Happy Birthday ${data.herName || 'you'} — every moment together has been my favourite story.`;

  useEffect(() => {
    if (!opened) return;
    if (prefersReducedMotion) {
      setTypedCount(fullText.length);
      return;
    }
    if (typedCount >= fullText.length) return;
    const t = window.setTimeout(() => {
      setTypedCount((c) => Math.min(fullText.length, c + 3));
    }, 22);
    return () => window.clearTimeout(t);
  }, [fullText.length, opened, prefersReducedMotion, typedCount]);

  const handleBreakSeal = () => {
    if (opened) return;
    diaryAudio.playSnap();
    window.setTimeout(() => diaryAudio.playPaperRustle(), 120);
    if (!prefersReducedMotion) {
      void confetti({
        particleCount: 24,
        spread: 60,
        startVelocity: 22,
        origin: { x: 0.5, y: 0.52 },
        colors: ['#C4694A', '#A65236', '#D98E9B', '#E3B04B'],
        scalar: 0.85,
      });
    }
    setOpened(true);
    fireRoomSparkle(prefersReducedMotion);
    emitCompanion({ expression: 'surprised', eventKey: 'envelopeOpen' });
    if (letterMoodTimerRef.current) window.clearTimeout(letterMoodTimerRef.current);
    letterMoodTimerRef.current = window.setTimeout(() => {
      emitCompanion({ expression: 'crying', eventKey: 'personalLetter' });
    }, 1500);
  };

  return (
    <RoomFrame
      sceneNumber={8}
      chapterLabel="chapter 8 / the sealed letter"
      heading={
        <>
          Break the wax <PencilCircleWord>seal</PencilCircleWord>
        </>
      }
      instruction={
        opened
          ? 'Read slowly, then flip the page over for the P.S.'
          : 'Tap the terracotta wax seal to crack it open and slide out the letter.'
      }
      bgColor="#F4E4E6"
      completed={opened}
      completionLine="Jo baat samne kehne mein sharm aati hai, woh kagaz pe likh di."
      onBack={onBack}
      onNext={onNext}
      nextDisabled={!opened}
    >
      <div className="w-full max-w-[680px] flex flex-col items-center">
        {!opened ? (
          <motion.button
            type="button"
            onClick={handleBreakSeal}
            whileHover={{ scale: 1.025, rotate: -0.8 }}
            whileTap={{ scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            className="relative group cursor-pointer max-w-[460px] w-full rounded-[22px] bg-[#fbf6ed] p-4 shadow-xl"
            aria-label="Break the wax seal to open the letter"
          >
            <SafeImage
              src={GENERATED_ASSETS.waxEnvelope}
              alt="Kraft envelope sealed with terracotta wax seal"
              className="w-full h-auto rounded-[14px] blend-paper"
            />
            <span className="mt-3 block text-center font-hand text-2xl text-terracotta group-hover:text-ink transition-colors">
              tap the seal to open for {data.herName || 'you'}
            </span>
          </motion.button>
        ) : (
          <div className="w-full [perspective:1400px]">
            <motion.div
              initial={{ opacity: 0, y: 40, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1, rotateY: flipped ? 180 : 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 24 }}
              className="relative w-full min-h-[380px] [transform-style:preserve-3d]"
            >
              {/* Front: Typewriter Letter */}
              <div className="diary-card lined-paper stitched-inset p-7 sm:p-11 [backface-visibility:hidden] min-h-[380px] flex flex-col justify-between">
                <div className="hidden sm:block absolute -top-3.5 left-10">
                  <WashiTapeStrip color="sage" rotate={-5} />
                </div>
                <div className="whitespace-pre-line font-hand text-[1.45rem] sm:text-[1.6rem] leading-[32px] text-ink">
                  {fullText.slice(0, typedCount)}
                  {typedCount < fullText.length && (
                    <span className="inline-block w-[2px] h-5 bg-terracotta align-middle ml-0.5 animate-pulse" />
                  )}
                </div>

                <div className="pt-6 mt-6 border-t border-dashed border-[#3a2a24]/18 flex flex-wrap items-center justify-between gap-3">
                  {typedCount < fullText.length ? (
                    <button
                      type="button"
                      onClick={() => setTypedCount(fullText.length)}
                      className="font-mono text-xs text-ink-muted underline underline-offset-4 hover:text-ink cursor-pointer"
                    >
                      show full letter
                    </button>
                  ) : (
                    <span className="font-signature text-4xl text-ink">
                      {data.yourName || 'Yours'}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      diaryAudio.playPaperRustle();
                      setFlipped(true);
                    }}
                    className="linen-btn text-xs py-2 px-3.5"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Flip for P.S.</span>
                  </button>
                </div>
              </div>

              {/* Back: P.S. Side */}
              <div className="absolute inset-0 diary-card bg-[#FBF4E6] stitched-inset p-8 sm:p-12 [backface-visibility:hidden] [transform:rotateY(180deg)] flex flex-col items-center justify-center text-center gap-5">
                <span className="font-label text-terracotta">on the back of the letter</span>
                <p className="font-hand text-3xl sm:text-4xl text-ink leading-snug max-w-md">
                  {data.ps || 'P.S. Save me the corner slice of cake.'}
                </p>
                <p className="font-signature text-5xl text-terracotta mt-1">
                  {data.herName} &amp; {data.yourName}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    diaryAudio.playPaperRustle();
                    setFlipped(false);
                  }}
                  className="linen-btn text-xs py-2 px-3.5 mt-2"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Flip back</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </div>
    </RoomFrame>
  );
};
