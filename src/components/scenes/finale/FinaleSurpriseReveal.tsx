import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, BookOpen, MessageCircle, Mail, Heart } from 'lucide-react';
import type { FinaleConfig } from '../../../types/diary';
import { DEFAULT_MASCOT_EXPRESSIONS } from '../../../assets/mascot/defaultMascotAssets';
import { diaryAudio } from '../../../utils/audio';
import { SafeImage } from '../../ui/SafeImage';
import {
  FlowerBorderStrip,
  PencilCircleWord,
  PressedFlowerBloom,
  WashiTapeStrip,
} from '../../illustrations/HandDrawnSVGs';

interface FinaleSurpriseRevealProps {
  config: FinaleConfig;
  herName: string;
  yourName: string;
  totalDays: number;
  mascotImageUrl?: string;
  onReplayCelebration: () => void;
  onRevisitScrapbook: () => void;
}

export const FinaleSurpriseReveal: React.FC<FinaleSurpriseRevealProps> = ({
  config,
  herName,
  yourName,
  totalDays,
  mascotImageUrl,
  onReplayCelebration,
  onRevisitScrapbook,
}) => {
  const [letterOpen, setLetterOpen] = useState(false);

  const whatsappHref = useMemo(() => {
    const msg = `Thank you ${yourName || 'so much'}! Main abhi apni Pressed-Flower Diary ka birthday finale dekh rahi thi — best surprise ever.`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }, [yourName]);

  const celebMascot = mascotImageUrl || DEFAULT_MASCOT_EXPRESSIONS.celebrating;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="relative w-full max-w-[860px] mx-auto px-4 sm:px-6 pt-6 pb-16 flex flex-col items-center gap-7"
    >
      {/* Celebratory personal message card */}
      <div className="relative w-full diary-card lined-paper stitched-inset p-7 sm:p-11 text-center backdrop-blur-[2px] shadow-[0_22px_58px_-16px_rgba(184,126,72,0.32),0_4px_18px_-4px_rgba(58,42,36,0.12)] border border-[#E7C68E]/40">
        <div className="hidden sm:block absolute -top-3.5 left-12 z-20">
          <WashiTapeStrip color="rose" rotate={-7} />
        </div>
        <div className="hidden sm:block absolute -top-3.5 right-12 z-20">
          <WashiTapeStrip color="sage" rotate={6} />
        </div>
        <div className="pointer-events-none hidden sm:block absolute -bottom-5 -left-5 -rotate-12">
          <PressedFlowerBloom type="rose" size={62} bloomed />
        </div>
        <div className="pointer-events-none hidden sm:block absolute -bottom-5 -right-5 rotate-12">
          <PressedFlowerBloom type="cosmos" size={56} bloomed />
        </div>

        <div className="w-20 h-20 mx-auto mb-3">
          <img
            src={celebMascot}
            alt="Shin-chan celebrating"
            className="w-full h-full object-contain drop-shadow-sm select-none"
          />
        </div>

        <p className="font-label text-terracotta mb-2">
          the final surprise · kept for {herName || 'you'}
        </p>
        <h2
          className="font-display-tight text-ink"
          style={{ fontSize: 'clamp(1.8rem, 4.2vw, 2.85rem)' }}
        >
          {config.finaleHeading || (
            <>
              Happy Birthday, <PencilCircleWord>{herName || 'you'}</PencilCircleWord>
            </>
          )}
        </h2>
        <p className="mt-4 font-hand text-2xl sm:text-[1.75rem] leading-[1.42] text-ink-soft max-w-2xl mx-auto">
          {config.finaleMessage}
        </p>

        {/* Quiet days-of-us keepsake stamp */}
        <div className="mt-7 inline-flex flex-col items-center stamp-seal px-7 py-3.5">
          <span className="font-display font-semibold text-3xl sm:text-4xl text-ink tabular-nums leading-none">
            {totalDays.toLocaleString()}
          </span>
          <span className="font-hand text-2xl text-terracotta leading-none mt-1">days of us</span>
        </div>

        <p className="font-signature text-5xl sm:text-6xl text-ink mt-6 leading-none">
          {herName || 'you'} &amp; {yourName || 'me'}
        </p>
      </div>

      {/* Optional surprise Polaroid + bonus secret letter */}
      {(config.surprisePhotoUrl || config.surpriseLetter.trim()) && (
        <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {config.surprisePhotoUrl && (
            <div className="relative bg-[#fffdf8] rounded-[18px] p-3.5 pb-5 shadow-md -rotate-1 border border-[#3a2a24]/10">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-10">
                <WashiTapeStrip color="honey" rotate={-4} />
              </div>
              <div className="aspect-[4/3] w-full overflow-hidden rounded-[12px] bg-[#efe5d5]">
                <SafeImage
                  src={config.surprisePhotoUrl}
                  alt={config.surprisePhotoCaption || 'Surprise birthday memory'}
                  fallbackLabel="Memory photo"
                  className="w-full h-full object-cover"
                />
              </div>
              <p className="mt-3 font-hand text-2xl text-ink text-center leading-snug">
                {config.surprisePhotoCaption || 'One last favourite photo.'}
              </p>
            </div>
          )}

          {config.surpriseLetter.trim() && (
            <div className={`${!config.surprisePhotoUrl ? 'md:col-span-2 max-w-xl mx-auto w-full' : ''}`}>
              <AnimatePresence mode="wait">
                {!letterOpen ? (
                  <motion.button
                    key="closed-envelope"
                    type="button"
                    whileHover={{ scale: 1.015 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => {
                      diaryAudio.playWaxCrack();
                      setLetterOpen(true);
                    }}
                    className="w-full diary-card stitched-inset p-7 text-center flex flex-col items-center gap-3 cursor-pointer bg-[#f6ebd9] border border-[#3a2a24]/10"
                  >
                    <span className="w-12 h-12 rounded-full bg-[#c4694a] text-[#fff8ee] flex items-center justify-center shadow-md">
                      <Mail className="w-5 h-5" />
                    </span>
                    <span className="font-label text-terracotta">one extra sealed note</span>
                    <span className="font-hand text-2xl text-ink">
                      Tap to open my final birthday P.S.
                    </span>
                  </motion.button>
                ) : (
                  <motion.div
                    key="open-letter"
                    initial={{ opacity: 0, rotateX: -12, y: 8 }}
                    animate={{ opacity: 1, rotateX: 0, y: 0 }}
                    className="relative diary-card lined-paper stitched-inset p-6 sm:p-7 text-left"
                  >
                    <div className="flex items-center gap-2 mb-2 text-terracotta">
                      <Heart className="w-4 h-4 fill-current" />
                      <span className="font-label">final p.s.</span>
                    </div>
                    <p className="font-hand text-2xl text-ink leading-[1.45] whitespace-pre-line">
                      {config.surpriseLetter}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      )}

      {/* Action buttons */}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => {
            diaryAudio.playPaperRustle();
            onReplayCelebration();
          }}
          className="linen-btn"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Replay celebration</span>
        </button>

        <button
          type="button"
          onClick={() => {
            diaryAudio.playPaperRustle();
            onRevisitScrapbook();
          }}
          className="linen-btn"
        >
          <BookOpen className="w-4 h-4 text-sage-deep" />
          <span>Revisit scrapbook</span>
        </button>

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => diaryAudio.playChime()}
          className="cloth-btn no-underline"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Reply on WhatsApp</span>
        </a>
      </div>

      <footer className="w-full max-w-md mx-auto pt-4 flex flex-col items-center gap-2.5 text-center">
        <FlowerBorderStrip className="max-w-sm opacity-65" />
        <p className="font-label text-ink-muted">kept by hand, for one person</p>
      </footer>
    </motion.div>
  );
};
