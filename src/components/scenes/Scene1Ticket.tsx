import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, RotateCcw, ArrowLeft } from 'lucide-react';
import { useDiary } from '../../context/DiaryContext';
import { GENERATED_ASSETS } from '../../types/diary';
import { diaryAudio } from '../../utils/audio';
import { emitCompanion } from '../../utils/companionEvents';
import { formatDaysTogether, formatPrettyDate } from '../../utils/imageCompress';
import {
  FlowerBorderStrip,
  PencilCircleWord,
  PressedFlowerBloom,
  StickerIcon,
  WashiTapeStrip,
} from '../illustrations/HandDrawnSVGs';
import { SafeImage } from '../ui/SafeImage';

interface Scene1TicketProps {
  onEnterStory: () => void;
}

export const Scene1Ticket: React.FC<Scene1TicketProps> = ({ onEnterStory }) => {
  const { data, startDiaryMusic, setScene } = useDiary();
  const [opened, setOpened] = useState(false);

  const days = formatDaysTogether(data.togetherDate);
  const birthdayLabel = formatPrettyDate(data.herBirthday);

  const handleOpenDiary = () => {
    if (opened) return;
    diaryAudio.playPaperRustle();
    diaryAudio.playChime();
    // Music starts strictly here on user tap (never autoplayed)
    startDiaryMusic();
    emitCompanion({
      expression: 'surprised',
      eventKey: 'envelopeOpen',
    });
    setOpened(true);
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-4 sm:px-6 py-20">
      <div className="w-full max-w-[920px] mx-auto flex flex-col items-center">
        <p className="font-label text-ink-muted mb-6 text-center">
          scene 1 / the admission ticket
        </p>

        {/* 3D Book Flip Stage (perspective 1600px, rotateY 900ms) */}
        <div className="book-stage w-full max-w-[760px] relative">
          <div className="relative min-h-[470px] sm:min-h-[500px] w-full">
            {/* INSIDE RIGHT SPREAD (revealed when the front cover flips open) */}
            <div
              className="diary-card stitched-inset w-full min-h-[470px] sm:min-h-[500px] p-7 sm:p-11 flex flex-col justify-between gap-6"
              style={{ backgroundColor: '#FBF5EA' }}
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-7 items-center my-auto">
                <div className="md:col-span-6 space-y-4 text-left">
                  <p className="font-label text-terracotta">
                    chapter 1 / opening page
                  </p>
                  <h2
                    className="font-display-tight text-ink"
                    style={{ fontSize: 'clamp(2rem, 4vw, 3rem)' }}
                  >
                    From me to <PencilCircleWord>you.</PencilCircleWord>
                  </h2>
                  <p className="font-hand text-2xl text-ink-soft leading-snug">
                    Aaj tumhare liye har woh chhoti yaad samet ke rakhi hai jo mere dil ke sabse kareeb hai.
                  </p>
                  <div className="pt-2 space-y-1 font-mono text-xs text-ink-muted">
                    <div>{days.toLocaleString()} days of us · since {formatPrettyDate(data.togetherDate)}</div>
                    <div>birthday edition · {birthdayLabel}</div>
                  </div>
                </div>

                <div className="md:col-span-6 flex justify-center">
                  <div className="relative polaroid-frame pb-4 -rotate-1">
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <WashiTapeStrip color="rose" rotate={-4} />
                    </div>
                    <SafeImage
                      src={GENERATED_ASSETS.heroCouple}
                      alt="Gouache illustration of a couple forehead to forehead"
                      fallbackLabel="Illustration unavailable"
                      loading="eager"
                      className="w-full max-w-[290px] rounded-[4px] blend-paper object-cover"
                    />
                    <p className="mt-2.5 text-center font-hand text-xl text-ink-soft">
                      {data.herName} &amp; {data.yourName}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-dashed border-[#3a2a24]/18 flex flex-wrap items-center justify-between gap-4">
                <span className="font-label text-ink-muted">
                  turn the page · chapter 2 awaits
                </span>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      diaryAudio.playPaperRustle();
                      setOpened(false);
                    }}
                    className="linen-btn text-xs py-2 px-3.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Close cover</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      diaryAudio.playPaperRustle();
                      setScene(0);
                    }}
                    className="linen-btn text-xs py-2 px-3.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Lock again</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      diaryAudio.playPaperRustle();
                      onEnterStory();
                    }}
                    className="cloth-btn text-xs py-2 px-4"
                  >
                    <span>Begin reading</span>
                  </button>
                </div>
              </div>
            </div>

            {/* FRONT COVER LAYER (flips open in 3D on tap!) */}
            <div
              className={`book-cover-3d absolute inset-0 z-20 ${opened ? 'is-open pointer-events-none' : ''}`}
            >
              {/* Front Face: Torn Ticket + Handwritten Note */}
              <div
                className="book-face absolute inset-0 rounded-[24px] p-6 sm:p-10 flex flex-col items-center justify-between linen-weave"
                style={{
                  backgroundColor: '#F3E8D5',
                  boxShadow:
                    '-6px 0 0 #CBB496, 0 1px 1px rgba(58,42,36,0.08), 0 14px 28px -10px rgba(58,42,36,0.24), 0 32px 64px -16px rgba(58,42,36,0.26)',
                }}
              >
                <div
                  className="absolute inset-3 rounded-[18px] pointer-events-none"
                  style={{ border: '1.5px dashed rgba(120,92,70,0.34)' }}
                  aria-hidden="true"
                />

                <FlowerBorderStrip className="max-w-md opacity-70" />

                {/* Torn vintage ticket stub */}
                <motion.div
                  initial={{ opacity: 0, y: 18, rotate: -1.8 }}
                  animate={{ opacity: 1, y: 0, rotate: -1.5 }}
                  transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                  className="relative w-full max-w-[540px]"
                >
                  <div className="hidden sm:block absolute -top-3.5 left-10 z-20">
                    <WashiTapeStrip color="honey" rotate={-9} />
                  </div>
                  <div className="hidden sm:block absolute -top-3.5 right-10 z-20">
                    <WashiTapeStrip color="rose" rotate={8} />
                  </div>

                  <div className="ticket-stub px-7 py-6 sm:px-9 sm:py-7 border border-[#3a2a24]/16 flex flex-col sm:flex-row items-center gap-5 sm:gap-7">
                    <div className="flex flex-col items-center sm:items-start text-center sm:text-left flex-1">
                      <span className="font-label text-terracotta tracking-[0.2em]">
                        admit one · {data.herName || 'you'} · today
                      </span>
                      <h1
                        className="font-display-tight text-ink mt-2"
                        style={{ fontSize: 'clamp(1.75rem, 3.6vw, 2.55rem)' }}
                      >
                        A quiet birthday walk through <PencilCircleWord>us</PencilCircleWord>
                      </h1>
                      <p className="font-hand text-2xl text-ink-soft mt-3 leading-snug">
                        &ldquo;Chai garam hai, diary khuli hai — aaram se padhna.&rdquo;
                      </p>
                      <span className="font-mono text-[11px] text-ink-muted mt-3">
                        seat: right next to {data.yourName || 'me'} · valid forever
                      </span>
                    </div>

                    {/* Perforated tear divider */}
                    <div
                      className="hidden sm:flex flex-col items-center justify-between self-stretch py-1 px-1 border-l-2 border-dashed border-[#3a2a24]/20"
                      aria-hidden="true"
                    >
                      <PressedFlowerBloom type="daisy" size={44} bloomed />
                      <StickerIcon name="chai" size={28} />
                      <span className="font-mono text-[10px] text-ink-muted tracking-widest [writing-mode:vertical-rl] rotate-180">
                        no. 01 · birthday
                      </span>
                    </div>
                  </div>
                </motion.div>

                {/* Primary CTA cloth tag button */}
                <div className="relative z-10 flex flex-col items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleOpenDiary}
                    className="cloth-btn text-base px-8 py-3.5"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Open the diary</span>
                  </button>
                  <span className="font-mono text-[11px] text-ink-muted">
                    {data.soundtrack?.enabled !== false &&
                    ((data.soundtrack?.source === 'custom' && data.soundtrack.customUrl) ||
                      data.music !== 'none')
                      ? 'music begins when you turn the cover'
                      : 'sound effects ready'}
                  </span>
                </div>
              </div>

              {/* Back Face (inside left cover visible while rotating open) */}
              <div
                className="book-face book-face-back absolute inset-0 rounded-[24px] p-8 flex flex-col items-center justify-center text-center"
                style={{
                  backgroundColor: '#EFE4D0',
                  boxShadow: 'inset -12px 0 24px rgba(58,42,36,0.12)',
                }}
                aria-hidden="true"
              >
                <PressedFlowerBloom type="cosmos" size={64} bloomed />
                <p className="font-signature text-5xl text-ink mt-4">
                  {data.herName} &amp; {data.yourName}
                </p>
                <p className="font-label text-ink-muted mt-3">
                  ex libris · pressed between pages
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
