import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { AgeMode } from '../types';

type BuddyMood = 'idle' | 'happy' | 'curious' | 'excited' | 'proud' | 'shy' | 'celebrate';

interface BuddyReaction {
  mood: Exclude<BuddyMood, 'idle' | 'celebrate'>;
  secondaryMessage: string;
  primaryMessage: string;
}

const CLICK_REACTIONS: BuddyReaction[] = [
  {
    mood: 'happy',
    secondaryMessage: 'Hey! Ready to log what you finished today?',
    primaryMessage: 'Yay! Tell your team what cool thing you made today!',
  },
  {
    mood: 'curious',
    secondaryMessage: 'Tip: Dropping a screenshot or file verifies your work automatically.',
    primaryMessage: 'Tip: Snap a photo of your work so your teacher can cheer for you!',
  },
  {
    mood: 'excited',
    secondaryMessage: 'Steady progress beats last-minute rushing every time!',
    primaryMessage: 'High five! Doing a little bit each day makes you a superstar!',
  },
  {
    mood: 'proud',
    secondaryMessage: 'Shout out a helpful teammate in your Teamwork Pulse!',
    primaryMessage: 'Give a star to a friend who helped your team today!',
  },
  {
    mood: 'shy',
    secondaryMessage: 'Hehe, that tickles! Click me again if you want another tip.',
    primaryMessage: 'Hehe, that tickles! Tap me anytime you want a cheer!',
  },
];

interface StudentBuddyRailProps {
  studentName: string;
  ageMode: AgeMode;
  inRoom: boolean;
  celebrationSignal: number;
}

export function StudentBuddyRail({
  studentName,
  ageMode,
  inRoom,
  celebrationSignal,
}: StudentBuddyRailProps) {
  const isPrimary = ageMode === 'primary';
  const trackRef = useRef<HTMLDivElement>(null);

  const [trackWidth, setTrackWidth] = useState(720);
  const [xPos, setXPos] = useState(48);
  const [facing, setFacing] = useState<'right' | 'left'>('right');
  const [isWalking, setIsWalking] = useState(false);
  const [isPausedByUser, setIsPausedByUser] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);

  const [mood, setMood] = useState<BuddyMood>('idle');
  const [reactionKey, setReactionKey] = useState(0);
  const [speechText, setSpeechText] = useState<string | null>(null);
  const [tapCount, setTapCount] = useState(0);

  const reactionIndexRef = useRef(0);
  const reactionTimerRef = useRef<number | null>(null);
  const walkEndTimerRef = useRef<number | null>(null);
  const lastCelebrationRef = useRef(celebrationSignal);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => {
      const next = el.clientWidth;
      setTrackWidth(next);
      setXPos((prev) => Math.max(12, Math.min(prev, Math.max(12, next - 72))));
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Gentle idle blinking
  useEffect(() => {
    const id = window.setInterval(() => {
      setIsBlinking(true);
      window.setTimeout(() => setIsBlinking(false), 150);
    }, 4200);
    return () => window.clearInterval(id);
  }, []);

  // Roam calmly across the top rail unless paused, hovered, or reacting
  useEffect(() => {
    if (isPausedByUser || isHovered || mood !== 'idle') {
      setIsWalking(false);
      return;
    }

    const stepToNextSpot = () => {
      const maxTravel = Math.max(24, trackWidth - 78);
      if (maxTravel <= 30) return;

      setXPos((current) => {
        const minGap = Math.min(120, maxTravel * 0.35);
        let target = 16 + Math.random() * (maxTravel - 16);
        if (Math.abs(target - current) < minGap) {
          target = current > maxTravel / 2 ? 20 + Math.random() * (maxTravel * 0.3) : maxTravel - 20;
        }
        target = Math.max(14, Math.min(maxTravel, Math.round(target)));
        setFacing(target >= current ? 'right' : 'left');
        setIsWalking(true);

        if (walkEndTimerRef.current) window.clearTimeout(walkEndTimerRef.current);
        walkEndTimerRef.current = window.setTimeout(() => {
          setIsWalking(false);
        }, 2500);

        return target;
      });
    };

    const initialTimer = window.setTimeout(stepToNextSpot, 900);
    const interval = window.setInterval(stepToNextSpot, 4200);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      if (walkEndTimerRef.current) window.clearTimeout(walkEndTimerRef.current);
    };
  }, [isPausedByUser, isHovered, mood, trackWidth]);

  // Trigger celebratory hop when student submits a check-in
  useEffect(() => {
    if (celebrationSignal === lastCelebrationRef.current) return;
    lastCelebrationRef.current = celebrationSignal;
    setMood('celebrate');
    setReactionKey((k) => k + 1);
    setIsWalking(false);
    setSpeechText(
      isPrimary
        ? `Woohoo, ${studentName.split(' ')[0]}! Your check-in is saved!`
        : `Awesome check-in, ${studentName.split(' ')[0]}! Your progress is logged.`,
    );
    if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = window.setTimeout(() => {
      setMood('idle');
      setSpeechText(null);
    }, 4000);
  }, [celebrationSignal, isPrimary, studentName]);

  useEffect(() => {
    return () => {
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
      if (walkEndTimerRef.current) window.clearTimeout(walkEndTimerRef.current);
    };
  }, []);

  const handleClickBuddy = () => {
    const next = CLICK_REACTIONS[reactionIndexRef.current % CLICK_REACTIONS.length];
    reactionIndexRef.current += 1;
    setTapCount((c) => c + 1);
    setMood(next.mood);
    setReactionKey((k) => k + 1);
    setIsWalking(false);
    setSpeechText(isPrimary ? next.primaryMessage : next.secondaryMessage);

    if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = window.setTimeout(() => {
      setMood('idle');
      setSpeechText(null);
    }, 3600);
  };

  const bubbleAlignRight = xPos > trackWidth * 0.56;
  const bodyMotionClass =
    mood === 'happy' || mood === 'celebrate' || mood === 'proud'
      ? 'buddy-hop'
      : mood === 'excited' || mood === 'shy'
        ? 'buddy-wiggle'
        : isWalking
          ? 'buddy-walking'
          : '';

  const showSparkles = mood === 'happy' || mood === 'excited' || mood === 'proud' || mood === 'celebrate';

  return (
    <section
      aria-label="Pip the study buddy companion"
      className="no-print mb-5 rounded-2xl bg-gradient-to-r from-indigo-50/90 via-sky-50/80 to-emerald-50/90 px-3.5 pt-2.5 pb-2 shadow-[0_1px_2px_rgba(15,23,42,0.06),0_0_0_1px_rgba(99,102,241,0.14)]"
    >
      {/* Top micro header */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 text-slate-600">
          <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          <span className="font-semibold text-slate-700">
            Pip{inRoom ? ' — Study Buddy' : ' — Room Helper'}
          </span>
          <span className="hidden text-slate-500 sm:inline">
            Click Pip for a reaction or tip
          </span>
          {tapCount > 0 && (
            <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-indigo-700 tabular-nums shadow-[0_0_0_1px_rgba(99,102,241,0.15)]">
              {tapCount} {tapCount === 1 ? 'high-five' : 'high-fives'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsPausedByUser((prev) => !prev)}
          className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-white/85 px-2 py-1 text-[11px] font-semibold text-slate-600 shadow-[0_0_0_1px_rgba(15,23,42,0.08)] transition-transform hover:text-indigo-700 active:scale-[0.96]"
          aria-pressed={isPausedByUser}
        >
          {isPausedByUser ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
          <span>{isPausedByUser ? 'Let Pip walk' : 'Pause'}</span>
        </button>
      </div>

      {/* Roaming Runway */}
      <div ref={trackRef} className="relative mt-1 h-[64px] w-full overflow-visible">
        {/* Subtle dotted runway track */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-2 bottom-2 left-2 border-b-2 border-dashed border-indigo-200/80"
        />

        {/* Moving character wrapper */}
        <div
          className="absolute bottom-0.5 left-0 will-change-transform"
          style={{
            transform: `translate3d(${xPos}px, 0, 0)`,
            transitionProperty: 'transform',
            transitionDuration: isWalking ? '2500ms' : '250ms',
            transitionTimingFunction: 'cubic-bezier(0.42, 0, 0.58, 1)',
          }}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          {/* Floating Speech Bubble on Click / Celebration */}
          {speechText && (
            <div
              role="status"
              aria-live="polite"
              className={`pointer-events-none absolute -top-11 z-20 w-max max-w-[230px] rounded-xl bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-800 shadow-[0_6px_20px_-4px_rgba(15,23,42,0.16),0_0_0_1px_rgba(99,102,241,0.22)] sm:max-w-[280px] ${
                bubbleAlignRight ? 'right-0' : 'left-0'
              }`}
            >
              {speechText}
            </div>
          )}

          {/* Clickable Character Button (generous >= 48x48 hit target) */}
          <button
            type="button"
            onClick={handleClickBuddy}
            aria-label="Interact with Pip the study buddy"
            className="group relative flex h-[56px] w-[56px] cursor-pointer items-end justify-center rounded-xl transition-transform focus:ring-2 focus:ring-indigo-500/40 focus:outline-none active:scale-[0.96]"
          >
            {/* Sparkle / Star burst on reaction */}
            {showSparkles && (
              <svg
                key={`sp-${reactionKey}`}
                viewBox="0 0 64 32"
                className="buddy-sparkle pointer-events-none absolute -top-3 left-0 h-7 w-14 overflow-visible"
                aria-hidden="true"
              >
                <path
                  d="M12 18 L14 12 L16 18 L22 20 L16 22 L14 28 L12 22 L6 20 Z"
                  fill="#F59E0B"
                />
                <path
                  d="M48 10 L49.5 5 L51 10 L56 11.5 L51 13 L49.5 18 L48 13 L43 11.5 Z"
                  fill="#6366F1"
                />
                <circle cx="32" cy="7" r="3" fill="#10B981" />
              </svg>
            )}

            {/* Custom Cute Sprout-Bot / Owl Buddy SVG */}
            <svg
              key={`body-${mood}-${reactionKey}`}
              viewBox="0 0 64 64"
              className={`h-[52px] w-[52px] overflow-visible ${bodyMotionClass}`}
              style={{
                transform:
                  mood === 'curious'
                    ? `${facing === 'left' ? 'scaleX(-1)' : 'scaleX(1)'} rotate(8deg)`
                    : facing === 'left'
                      ? 'scaleX(-1)'
                      : 'scaleX(1)',
                transitionProperty: 'transform',
                transitionDuration: '220ms',
              }}
              aria-hidden="true"
            >
              {/* Soft ground shadow */}
              <ellipse cx="32" cy="60" rx="16" ry="3.5" fill="rgba(79, 70, 229, 0.16)" />

              {/* Cute little feet */}
              <ellipse
                cx="24"
                cy="55"
                rx="5.5"
                ry="3.5"
                fill="#4338CA"
                className={isWalking ? 'buddy-foot-l' : ''}
              />
              <ellipse
                cx="40"
                cy="55"
                rx="5.5"
                ry="3.5"
                fill="#4338CA"
                className={isWalking ? 'buddy-foot-r' : ''}
              />

              {/* Leaf Sprout Antenna on top */}
              <path
                d="M32 16 C32 10, 33 7, 36 5"
                stroke="#059669"
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="none"
              />
              <path d="M35 6 C41 2, 46 6, 42 11 C39 14, 34 11, 35 6 Z" fill="#10B981" />
              <path d="M31 9 C26 5, 22 9, 26 13 C28 15, 32 12, 31 9 Z" fill="#34D399" />

              {/* Round Chubby Body */}
              <rect
                x="11"
                y="15"
                width="42"
                height="40"
                rx="20"
                fill={mood === 'celebrate' ? '#4F46E5' : '#6366F1'}
              />
              {/* Soft Highlight */}
              <ellipse cx="24" cy="22" rx="7" ry="3.5" fill="rgba(255,255,255,0.28)" />

              {/* Warm Cream Belly / Face Patch */}
              <rect x="16" y="24" width="32" height="26" rx="14" fill="#F8FAFC" />

              {/* Rosy Cheeks */}
              <ellipse
                cx="21"
                cy="39"
                rx={mood === 'shy' ? '4.8' : '3.6'}
                ry={mood === 'shy' ? '2.8' : '2.1'}
                fill={mood === 'shy' ? '#FB7185' : '#FDA4AF'}
                opacity={mood === 'shy' ? '0.9' : '0.75'}
              />
              <ellipse
                cx="43"
                cy="39"
                rx={mood === 'shy' ? '4.8' : '3.6'}
                ry={mood === 'shy' ? '2.8' : '2.1'}
                fill={mood === 'shy' ? '#FB7185' : '#FDA4AF'}
                opacity={mood === 'shy' ? '0.9' : '0.75'}
              />

              {/* Expressive Eyes */}
              {mood === 'happy' || mood === 'celebrate' || mood === 'shy' ? (
                <>
                  <path
                    d="M21 34 Q24.5 29.5 28 34"
                    stroke="#1E293B"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M36 34 Q39.5 29.5 43 34"
                    stroke="#1E293B"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    fill="none"
                  />
                </>
              ) : mood === 'excited' || mood === 'proud' ? (
                <>
                  <circle cx="24.5" cy="33.5" r="3.6" fill="#1E293B" />
                  <circle cx="39.5" cy="33.5" r="3.6" fill="#1E293B" />
                  <circle cx="25.8" cy="32" r="1.4" fill="#FFFFFF" />
                  <circle cx="40.8" cy="32" r="1.4" fill="#FFFFFF" />
                  <circle cx="23.4" cy="34.8" r="0.8" fill="#FFFFFF" />
                  <circle cx="38.4" cy="34.8" r="0.8" fill="#FFFFFF" />
                </>
              ) : isBlinking ? (
                <>
                  <line
                    x1="21.5"
                    y1="34"
                    x2="27.5"
                    y2="34"
                    stroke="#1E293B"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                  <line
                    x1="36.5"
                    y1="34"
                    x2="42.5"
                    y2="34"
                    stroke="#1E293B"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </>
              ) : (
                <>
                  <circle cx="24.5" cy="34" r={mood === 'curious' ? '3.8' : '3.1'} fill="#1E293B" />
                  <circle cx="39.5" cy="34" r={mood === 'curious' ? '2.7' : '3.1'} fill="#1E293B" />
                  <circle cx="25.6" cy="32.7" r="1.1" fill="#FFFFFF" />
                  <circle cx="40.6" cy="32.7" r="1.1" fill="#FFFFFF" />
                </>
              )}

              {/* Cute Smile / Expression */}
              {mood === 'curious' ? (
                <circle cx="32" cy="40.5" r="2.2" fill="#334155" />
              ) : mood === 'excited' || mood === 'celebrate' ? (
                <path
                  d="M27.5 39.5 Q32 45.5 36.5 39.5 Z"
                  fill="#F43F5E"
                  stroke="#1E293B"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              ) : (
                <path
                  d="M28.5 40 Q32 43.2 35.5 40"
                  stroke="#1E293B"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  fill="none"
                />
              )}

              {/* Little Waving Arms */}
              <ellipse
                cx="10"
                cy={mood === 'celebrate' || mood === 'happy' ? '31' : '37'}
                rx="3.8"
                ry="6"
                transform={
                  mood === 'celebrate' || mood === 'happy'
                    ? 'rotate(-35 10 31)'
                    : 'rotate(14 10 37)'
                }
                fill="#4F46E5"
              />
              <ellipse
                cx="54"
                cy={mood === 'celebrate' || mood === 'happy' ? '31' : '37'}
                rx="3.8"
                ry="6"
                transform={
                  mood === 'celebrate' || mood === 'happy'
                    ? 'rotate(35 54 31)'
                    : 'rotate(-14 54 37)'
                }
                fill="#4F46E5"
              />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}
