import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowDown } from 'lucide-react';
import { useDiary } from '../../../context/DiaryContext';
import { diaryAudio } from '../../../utils/audio';
import { emitCompanion } from '../../../utils/companionEvents';
import { PencilCircleWord } from '../../illustrations/HandDrawnSVGs';
import { RoomFrame, fireRoomSparkle } from './RoomFrame';

const RIBBON_COLORS = [
  { bg: '#D98E9B', edge: '#B66A78' },
  { bg: '#8FA68A', edge: '#657C60' },
  { bg: '#E3B04B', edge: '#BD8C2D' },
  { bg: '#C4694A', edge: '#9D4C30' },
];

interface Room5RibbonsProps {
  onBack: () => void;
  onNext: () => void;
}

export const Room5Ribbons: React.FC<Room5RibbonsProps> = ({ onBack, onNext }) => {
  const { data, prefersReducedMotion } = useDiary();
  const notes = data.notes.map((n) => n.trim()).filter(Boolean).slice(0, 8);
  const [pulled, setPulled] = useState<number[]>([]);
  const [activeNote, setActiveNote] = useState<number | null>(null);

  const requiredPulls = Math.min(5, notes.length);
  const unlocked = requiredPulls === 0 || pulled.length >= requiredPulls;

  const pullRibbon = (idx: number) => {
    setActiveNote(idx);
    diaryAudio.playRibbonSnip();
    const isNew = !pulled.includes(idx);
    if (!isNew) return;

    const next = [...pulled, idx];
    setPulled(next);
    if (next.length === requiredPulls) {
      fireRoomSparkle(prefersReducedMotion);
      emitCompanion({
        expression: 'celebrating',
        eventKey: 'gameComplete',
      });
    } else {
      diaryAudio.playPop();
      emitCompanion({
        expression: 'happy',
        silent: true,
      });
    }
  };

  return (
    <RoomFrame
      sceneNumber={5}
      chapterLabel="chapter 5 / the ribbon drawer"
      heading={
        <>
          Pull a hanging <PencilCircleWord>ribbon</PencilCircleWord>
        </>
      }
      instruction={
        requiredPulls === 0
          ? 'No ribbon notes added yet — continue whenever you are ready.'
          : `Drag down or tap any silk ribbon to unroll a little note. Pull ${requiredPulls} to unlock the next room.`
      }
      bgColor="#F4E4E6"
      completed={unlocked}
      completionLine={`${requiredPulls} chhote raaz khul gaye — baaki bonus mein padh lena!`}
      onBack={onBack}
      onNext={onNext}
      nextDisabled={!unlocked}
    >
      <div className="w-full max-w-[780px] space-y-6">
        <div className="flex items-center justify-between px-1 font-mono text-xs text-ink-soft tabular-nums">
          <span>{requiredPulls === 0 ? 'no notes saved' : `${pulled.length} / ${requiredPulls} ribbons needed`}</span>
          <span>{pulled.length} of {notes.length} unrolled</span>
        </div>

        {/* Drawer rail + hanging ribbons */}
        <div className="relative diary-card bg-[#EFE4D3] p-5 sm:p-7 stitched-inset overflow-hidden">
          {/* Wooden top rod */}
          <div
            className="w-full h-3 rounded-full bg-[#A28164] shadow-inner mb-2"
            aria-hidden="true"
          />

          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5 sm:gap-3 pt-1">
            {notes.map((_, idx) => {
              const color = RIBBON_COLORS[idx % RIBBON_COLORS.length];
              const isPulled = pulled.includes(idx);
              const isActive = activeNote === idx;
              return (
                <div key={idx} className="flex flex-col items-center">
                  <motion.button
                    type="button"
                    drag="y"
                    dragConstraints={{ top: 0, bottom: 52 }}
                    dragElastic={0.28}
                    onDragEnd={(_, info) => {
                      if (info.offset.y > 22) pullRibbon(idx);
                    }}
                    onClick={() => pullRibbon(idx)}
                    animate={{ y: isPulled ? 18 : 0 }}
                    whileHover={{ y: isPulled ? 22 : 8 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                    className="relative w-12 sm:w-14 h-28 sm:h-32 cursor-grab active:cursor-grabbing flex flex-col items-center justify-between pt-3 pb-5 shadow-md"
                    style={{
                      backgroundColor: color.bg,
                      borderLeft: `1px dashed ${color.edge}`,
                      borderRight: `1px dashed ${color.edge}`,
                      clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 84%, 0 100%)',
                    }}
                    aria-label={`Pull ribbon ${idx + 1}`}
                  >
                    <span className="font-mono text-[11px] font-medium text-[#fffaf2] tabular-nums">
                      0{idx + 1}
                    </span>
                    <ArrowDown
                      className={`w-3.5 h-3.5 text-[#fffaf2]/90 transition-transform ${
                        isPulled ? 'rotate-180 opacity-60' : ''
                      }`}
                    />
                  </motion.button>
                  <span
                    className={`mt-5 font-mono text-[10px] ${
                      isActive ? 'text-terracotta font-medium' : isPulled ? 'text-sage-deep' : 'text-ink-muted'
                    }`}
                  >
                    {isPulled ? 'read' : 'pull'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Unrolled note parchment card */}
        <motion.div
          key={activeNote ?? 'empty'}
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24 }}
          className="diary-card lined-paper p-6 sm:p-8 text-center min-h-[120px] flex flex-col items-center justify-center"
        >
          {activeNote === null ? (
            <p className="font-hand text-2xl text-ink-muted">
              Pull your first ribbon above to unroll a handwritten reason…
            </p>
          ) : (
            <>
              <span className="font-label text-terracotta mb-2">
                reason no. {String(activeNote + 1).padStart(2, '0')}
              </span>
              <p className="font-hand text-3xl text-ink leading-snug max-w-xl">
                &ldquo;{notes[activeNote]}&rdquo;
              </p>
            </>
          )}
        </motion.div>
      </div>
    </RoomFrame>
  );
};
