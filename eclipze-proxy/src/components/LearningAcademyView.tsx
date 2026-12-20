import React, { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  Flame,
  Heart,
  Sparkles,
  Trophy,
  Lightbulb,
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  BookOpen,
  Code2,
  Calculator,
  Atom,
  Wrench,
  Languages,
  PenTool,
  Crown,
  Zap,
  Compass,
  RefreshCw,
} from 'lucide-react';
import {
  buildSubjectLessons,
  LearningLesson,
  LearningQuestion,
  SUBJECT_CATALOG,
  SubjectId,
  WORLD_LANGUAGES,
} from '../data/learningCurriculum';

interface AcademyProgress {
  xp: number;
  streak: number;
  hearts: number;
  lastActiveDay: string;
  completedLessons: Record<string, number>; // lessonId -> mastery 1..3
  weakLessonIds: string[];
  placementDone: Record<string, boolean>;
}

const DEFAULT_PROGRESS: AcademyProgress = {
  xp: 0,
  streak: 1,
  hearts: 5,
  lastActiveDay: new Date().toISOString().slice(0, 10),
  completedLessons: {},
  weakLessonIds: [],
  placementDone: {},
};

const SUBJECT_ICONS: Record<SubjectId, React.ComponentType<{ className?: string }>> = {
  coding: Code2,
  math: Calculator,
  science: Atom,
  engineering: Wrench,
  languages: Languages,
  ela: PenTool,
  chess: Crown,
};

const PIECE_UNICODE: Record<string, string> = {
  wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔',
  bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚',
};

function runUserJsSandbox(code: string): { logs: string[]; error?: string } {
  const logs: string[] = [];
  const fakeConsole = {
    log: (...args: unknown[]) => {
      logs.push(args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' '));
    },
  };
  try {
    const fn = new Function('console', `"use strict";\n${code}`);
    fn(fakeConsole);
    return { logs };
  } catch (err) {
    return { logs, error: err instanceof Error ? err.message : 'Runtime error' };
  }
}

const MiniChessPuzzle: React.FC<{
  fen: string;
  expectedUci: string;
  solved: boolean;
  onAttemptMove: (uci: string) => void;
}> = ({ fen, expectedUci, solved, onAttemptMove }) => {
  const [selectedSq, setSelectedSq] = useState<string | null>(null);
  const chess = useMemo(() => new Chess(fen), [fen]);
  const board = chess.board();
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  const legalTargets = useMemo(() => {
    if (!selectedSq) return new Set<string>();
    const moves = chess.moves({ square: selectedSq as never, verbose: true });
    return new Set(moves.map((m) => m.to));
  }, [chess, selectedSq]);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="grid grid-cols-8 w-64 sm:w-72 aspect-square rounded-xl overflow-hidden border-2 border-white/15 shadow-xl select-none">
        {board.map((row, rIdx) =>
          row.map((sq, cIdx) => {
            const squareName = `${files[cIdx]}${8 - rIdx}`;
            const isLight = (rIdx + cIdx) % 2 === 0;
            const isSelected = selectedSq === squareName;
            const isTarget = legalTargets.has(squareName);
            const isSolvedDest = solved && expectedUci.slice(2, 4) === squareName;
            const glyph = sq ? PIECE_UNICODE[`${sq.color}${sq.type}`] : '';

            return (
              <button
                key={squareName}
                type="button"
                disabled={solved}
                onClick={() => {
                  if (solved) return;
                  if (selectedSq && legalTargets.has(squareName)) {
                    const uci = `${selectedSq}${squareName}`;
                    setSelectedSq(null);
                    onAttemptMove(uci);
                    return;
                  }
                  if (sq && sq.color === chess.turn()) {
                    setSelectedSq(squareName);
                  } else {
                    setSelectedSq(null);
                  }
                }}
                className={`relative flex items-center justify-center text-xl sm:text-2xl font-bold transition-colors ${
                  isSolvedDest
                    ? 'bg-emerald-500/80'
                    : isSelected
                    ? 'bg-amber-400/75'
                    : isLight
                    ? 'bg-[#eeeed2] text-slate-900'
                    : 'bg-[#769656] text-slate-900'
                }`}
              >
                {glyph}
                {isTarget && !sq && <span className="w-2.5 h-2.5 rounded-full bg-black/30 pointer-events-none" />}
                {isTarget && sq && <span className="absolute inset-0.5 rounded-full border-2 border-rose-600/80 pointer-events-none" />}
              </button>
            );
          })
        )}
      </div>
      <span className="text-[11px] text-slate-400">Tap a piece, then tap the target square to execute the move.</span>
    </div>
  );
};

export const LearningAcademyView: React.FC<{
  onClose?: () => void;
}> = ({ onClose }) => {
  const [progress, setProgress] = useState<AcademyProgress>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('eclipse_learning_progress_v1') || 'null');
      if (saved && typeof saved === 'object') return { ...DEFAULT_PROGRESS, ...saved };
    } catch {}
    return DEFAULT_PROGRESS;
  });

  useEffect(() => {
    localStorage.setItem('eclipse_learning_progress_v1', JSON.stringify(progress));
  }, [progress]);

  const [subjectId, setSubjectId] = useState<SubjectId>('coding');
  const [languageCode, setLanguageCode] = useState('es');
  const [levelFilter, setLevelFilter] = useState<'all' | LearningLesson['levelLabel']>('all');

  // Active lesson session state
  const [activeLesson, setActiveLesson] = useState<LearningLesson | null>(null);
  const [showPrimer, setShowPrimer] = useState(true);
  const [qIndex, setQIndex] = useState(0);
  const [selectedMcq, setSelectedMcq] = useState('');
  const [typedAns, setTypedAns] = useState('');
  const [tileChoice, setTileChoice] = useState<string[]>([]);
  const [codeValue, setCodeValue] = useState('');
  const [codeOutput, setCodeOutput] = useState<string>('');
  const [codeError, setCodeError] = useState<string>('');
  const [hintsShown, setHintsShown] = useState(0);
  const [feedback, setFeedback] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [lessonCombo, setLessonCombo] = useState(0);
  const [sessionComplete, setSessionComplete] = useState(false);

  // Placement Quiz modal
  const [placementOpen, setPlacementOpen] = useState(false);
  const [placementStep, setPlacementStep] = useState(0);
  const [placementScore, setPlacementScore] = useState(0);

  const lessons = useMemo(
    () => buildSubjectLessons(subjectId, languageCode),
    [subjectId, languageCode]
  );

  const filteredLessons = useMemo(() => {
    if (levelFilter === 'all') return lessons;
    return lessons.filter((l) => l.levelLabel === levelFilter);
  }, [lessons, levelFilter]);

  const completedInSubject = useMemo(
    () => lessons.filter((l) => (progress.completedLessons[l.id] || 0) > 0).length,
    [lessons, progress.completedLessons]
  );

  const placementQuestions = useMemo(() => {
    if (lessons.length < 3) return [];
    const picks = [lessons[2], lessons[Math.floor(lessons.length * 0.4)], lessons[Math.floor(lessons.length * 0.78)]];
    return picks.map((l) => l.questions[0]).filter(Boolean);
  }, [lessons]);

  const resetQuestionInputs = (q?: LearningQuestion) => {
    setSelectedMcq('');
    setTypedAns('');
    setTileChoice([]);
    setCodeValue(q?.starterCode || '');
    setCodeOutput('');
    setCodeError('');
    setHintsShown(0);
    setFeedback('idle');
  };

  const startLesson = (lesson: LearningLesson, skipPrimer = false) => {
    setActiveLesson(lesson);
    setShowPrimer(!skipPrimer);
    setQIndex(0);
    setLessonCombo(0);
    setSessionComplete(false);
    resetQuestionInputs(lesson.questions[0]);
  };

  const startReviewQueue = () => {
    const weak = lessons.find((l) => progress.weakLessonIds.includes(l.id)) || lessons[0];
    if (weak) startLesson(weak, false);
  };

  const refillHeartsWithPractice = () => {
    setProgress((p) => ({ ...p, hearts: 5, xp: p.xp + 15 }));
  };

  const currentQuestion = activeLesson?.questions[qIndex];

  const handleCheckAnswer = (overrideAnswer?: string) => {
    if (!currentQuestion || !activeLesson || feedback !== 'idle') return;
    let userVal = '';
    if (overrideAnswer !== undefined) {
      userVal = overrideAnswer;
    } else if (currentQuestion.kind === 'mcq') {
      userVal = selectedMcq;
    } else if (currentQuestion.kind === 'tiles') {
      userVal = tileChoice.join(' ');
    } else if (currentQuestion.kind === 'code') {
      const res = runUserJsSandbox(codeValue);
      setCodeOutput(res.logs.join('\n'));
      setCodeError(res.error || '');
      userVal = res.logs.join('\n').trim();
    } else {
      userVal = typedAns;
    }

    const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
    const isCorrect = norm(userVal) === norm(currentQuestion.correctAnswer);

    if (isCorrect) {
      setFeedback('correct');
      setLessonCombo((c) => c + 1);
      setProgress((p) => ({
        ...p,
        xp: p.xp + 15 + lessonCombo * 5,
        weakLessonIds: p.weakLessonIds.filter((id) => id !== activeLesson.id),
      }));
    } else {
      setFeedback('wrong');
      setLessonCombo(0);
      setProgress((p) => ({
        ...p,
        hearts: Math.max(0, p.hearts - 1),
        weakLessonIds: p.weakLessonIds.includes(activeLesson.id)
          ? p.weakLessonIds
          : [activeLesson.id, ...p.weakLessonIds].slice(0, 30),
      }));
    }
  };

  const handleAdvanceQuestion = () => {
    if (!activeLesson) return;
    if (qIndex + 1 < activeLesson.questions.length) {
      const nextIdx = qIndex + 1;
      setQIndex(nextIdx);
      resetQuestionInputs(activeLesson.questions[nextIdx]);
    } else {
      setSessionComplete(true);
      setProgress((p) => ({
        ...p,
        xp: p.xp + 30,
        completedLessons: {
          ...p.completedLessons,
          [activeLesson.id]: Math.min(3, (p.completedLessons[activeLesson.id] || 0) + 1),
        },
      }));
    }
  };

  const completePlacement = (correctCount: number) => {
    const unlockCount =
      correctCount >= 3
        ? Math.floor(lessons.length * 0.65)
        : correctCount === 2
        ? Math.floor(lessons.length * 0.35)
        : correctCount === 1
        ? 8
        : 0;
    const nextMap = { ...progress.completedLessons };
    for (let i = 0; i < unlockCount; i++) {
      if (!nextMap[lessons[i].id]) nextMap[lessons[i].id] = 2;
    }
    setProgress((p) => ({
      ...p,
      xp: p.xp + correctCount * 25,
      completedLessons: nextMap,
      placementDone: { ...p.placementDone, [`${subjectId}-${languageCode}`]: true },
    }));
    setPlacementOpen(false);
    setPlacementStep(0);
    setPlacementScore(0);
  };

  return (
    <div className="min-h-full space-y-6 animate-eclipze-fade-in">
      {/* Top Academy Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10">
        <div className="flex items-center gap-3">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          )}
          <div className="w-9 h-9 rounded-xl eclipze-accent-bg text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              Eclipze Academy — Universal Mastery Hub
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Zero-knowledge primers, worked hints, live coding sandbox, 12 languages, STEM &amp; Chess
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-500">
            <Flame className="w-3.5 h-3.5" />
            {progress.streak}d Streak
          </span>
          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-500/15 text-indigo-400">
            <Zap className="w-3.5 h-3.5" />
            {progress.xp.toLocaleString()} XP
          </span>
          <button
            type="button"
            onClick={refillHeartsWithPractice}
            title="Click to practice & refill hearts to 5/5"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
          >
            <Heart className="w-3.5 h-3.5 fill-current" />
            {progress.hearts}/5
          </button>
        </div>
      </div>

      {/* Subject Hub Tabs */}
      {!activeLesson && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {SUBJECT_CATALOG.map((subj) => {
              const Icon = SUBJECT_ICONS[subj.id];
              const active = subjectId === subj.id;
              return (
                <button
                  key={subj.id}
                  type="button"
                  onClick={() => {
                    setSubjectId(subj.id);
                    setLevelFilter('all');
                  }}
                  className={`p-3 rounded-2xl border text-left transition-all flex flex-col gap-1.5 ${
                    active
                      ? 'eclipze-accent-bg text-white border-transparent shadow-lg'
                      : 'bg-white dark:bg-[#11111b] border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 hover:border-[var(--eclipze-accent)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <div className="text-xs font-bold leading-tight">{subj.name}</div>
                  <div className={`text-[10px] ${active ? 'text-white/80' : 'text-slate-500'}`}>
                    {subj.unitCountLabel}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Language Picker inside World Languages */}
          {subjectId === 'languages' && (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 space-y-2.5">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Choose Target Language (12 Complete Courses · 55 Units Each):
              </div>
              <div className="flex flex-wrap gap-2">
                {WORLD_LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setLanguageCode(lang.code)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                      languageCode === lang.code
                        ? 'eclipze-accent-bg text-white border-transparent'
                        : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200 dark:border-white/10'
                    }`}
                  >
                    {lang.name} ({lang.nativeName})
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Subject Overview + Adaptive Placement + Spaced Repetition */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider eclipze-accent-text">
                {SUBJECT_CATALOG.find((s) => s.id === subjectId)?.name}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {SUBJECT_CATALOG.find((s) => s.id === subjectId)?.tagline}
              </p>
              <div className="pt-1 flex items-center gap-3 text-xs">
                <span className="font-mono font-bold">
                  Progress: {completedInSubject} / {lessons.length} units mastered
                </span>
                <div className="w-36 h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full eclipze-accent-bg transition-all"
                    style={{ width: `${Math.round((completedInSubject / Math.max(1, lessons.length)) * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => startLesson(lessons[0], false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Start From Zero
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlacementStep(0);
                  setPlacementScore(0);
                  setPlacementOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl eclipze-accent-bg text-white text-xs font-bold"
              >
                <Compass className="w-3.5 h-3.5" />
                Jump Ahead / Placement Quiz
              </button>
              <button
                type="button"
                onClick={startReviewQueue}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.08] text-xs font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5 text-amber-500" />
                Spaced Review ({progress.weakLessonIds.length})
              </button>
            </div>
          </div>

          {/* Level Filter Strip */}
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'Foundations', 'Core', 'Intermediate', 'Advanced', 'Mastery'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize ${
                  levelFilter === lvl
                    ? 'eclipze-accent-bg text-white'
                    : 'bg-white dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                }`}
              >
                {lvl === 'all' ? `All Levels (${lessons.length})` : lvl}
              </button>
            ))}
          </div>

          {/* Full Progressive Unit Map */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[540px] overflow-y-auto pr-1">
            {filteredLessons.map((lesson) => {
              const mastery = progress.completedLessons[lesson.id] || 0;
              return (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => startLesson(lesson, false)}
                  className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2.5 ${
                    mastery >= 3
                      ? 'bg-emerald-500/10 border-emerald-500/40'
                      : mastery > 0
                      ? 'bg-white dark:bg-[#141422] border-[var(--eclipze-accent)]'
                      : 'bg-white dark:bg-[#11111b] border-slate-200 dark:border-white/10 hover:border-[var(--eclipze-accent)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10">
                      Unit {lesson.unitIndex + 1} · {lesson.levelLabel}
                    </span>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3].map((tier) => (
                        <Crown
                          key={tier}
                          className={`w-3.5 h-3.5 ${
                            mastery >= tier ? 'text-amber-400 fill-amber-400' : 'text-slate-400/40'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{lesson.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">
                      {lesson.primer[0]}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Active Interactive Lesson / Practice Runner */}
      {activeLesson && (
        <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 space-y-5 animate-eclipze-pop">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => setActiveLesson(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-white"
            >
              <ArrowLeft className="w-4 h-4" />
              Exit Lesson
            </button>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Unit {activeLesson.unitIndex + 1}: {activeLesson.title}
            </div>
            <button
              type="button"
              onClick={() => setShowPrimer((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-xs font-semibold"
            >
              <BookOpen className="w-3.5 h-3.5 eclipze-accent-text" />
              {showPrimer ? 'Hide Primer' : 'Teach Me First'}
            </button>
          </div>

          {sessionComplete ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 mx-auto flex items-center justify-center">
                <Trophy className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-black text-slate-900 dark:text-white">Unit Mastered!</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                +30 Completion XP earned · Mastery Crown upgraded. Keep building your daily streak!
              </p>
              <div className="flex justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveLesson(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-semibold"
                >
                  Back to Path
                </button>
                {activeLesson.unitIndex + 1 < lessons.length && (
                  <button
                    type="button"
                    onClick={() => startLesson(lessons[activeLesson.unitIndex + 1], false)}
                    className="px-5 py-2 rounded-xl eclipze-accent-bg text-white text-xs font-bold"
                  >
                    Next Unit -&gt;
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Zero-Knowledge Concept Primer */}
              {showPrimer && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider eclipze-accent-text">
                    Zero-Knowledge Primer (Read First)
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {activeLesson.primer.map((p, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono font-bold eclipze-accent-text">{i + 1}.</span>
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Question Area */}
              {currentQuestion && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                    <span>
                      Step {qIndex + 1} of {activeLesson.questions.length} · {currentQuestion.conceptTag}
                    </span>
                    {lessonCombo > 0 && <span className="text-amber-500 font-bold">{lessonCombo}x Combo!</span>}
                  </div>

                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                    {currentQuestion.prompt}
                  </h3>

                  {currentQuestion.kind === 'mcq' && currentQuestion.options && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {currentQuestion.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={feedback !== 'idle'}
                          onClick={() => setSelectedMcq(opt)}
                          className={`p-3.5 rounded-xl border text-left text-xs sm:text-sm font-semibold transition-all ${
                            selectedMcq === opt
                              ? 'eclipze-accent-bg text-white border-transparent'
                              : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200 dark:border-white/10 hover:border-[var(--eclipze-accent)]'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  )}

                  {currentQuestion.kind === 'input' && (
                    <input
                      type="text"
                      disabled={feedback !== 'idle'}
                      value={typedAns}
                      onChange={(e) => setTypedAns(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleCheckAnswer()}
                      placeholder="Type your exact answer..."
                      className="w-full max-w-md px-4 py-3 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/15 text-sm font-mono focus:outline-none focus:border-[var(--eclipze-accent)]"
                    />
                  )}

                  {currentQuestion.kind === 'tiles' && currentQuestion.wordBank && (
                    <div className="space-y-3">
                      <div className="min-h-[52px] p-3 rounded-xl bg-slate-50 dark:bg-black/40 border border-dashed border-slate-300 dark:border-white/20 flex flex-wrap gap-2 items-center">
                        {tileChoice.length === 0 ? (
                          <span className="text-xs text-slate-400">Tap word tiles below in order...</span>
                        ) : (
                          tileChoice.map((word, idx) => (
                            <button
                              key={`${word}-${idx}`}
                              type="button"
                              disabled={feedback !== 'idle'}
                              onClick={() => setTileChoice((prev) => prev.filter((_, i) => i !== idx))}
                              className="px-3 py-1.5 rounded-lg eclipze-accent-bg text-white text-xs font-bold"
                            >
                              {word}
                            </button>
                          ))
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {currentQuestion.wordBank.map((word, idx) => {
                          const usedCount = tileChoice.filter((w) => w === word).length;
                          const availCount = currentQuestion.wordBank!.filter((w) => w === word).length;
                          const alreadyUsed = usedCount >= availCount && idx < availCount;
                          return (
                            <button
                              key={`${word}-${idx}`}
                              type="button"
                              disabled={feedback !== 'idle' || (tileChoice.filter((w) => w === word).length >= availCount)}
                              onClick={() => setTileChoice((prev) => [...prev, word])}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all disabled:opacity-30 ${
                                alreadyUsed
                                  ? 'bg-slate-200 dark:bg-white/5'
                                  : 'bg-white dark:bg-white/[0.06] border-slate-200 dark:border-white/15 hover:border-[var(--eclipze-accent)]'
                              }`}
                            >
                              {word}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {currentQuestion.kind === 'code' && (
                    <div className="space-y-2.5">
                      <textarea
                        value={codeValue}
                        onChange={(e) => setCodeValue(e.target.value)}
                        spellCheck={false}
                        rows={5}
                        className="w-full p-3.5 rounded-xl bg-[#09090d] text-emerald-300 font-mono text-xs border border-white/15 focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const res = runUserJsSandbox(codeValue);
                            setCodeOutput(res.logs.join('\n'));
                            setCodeError(res.error || '');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Run Code
                        </button>
                        <button
                          type="button"
                          onClick={() => setCodeValue(currentQuestion.starterCode || '')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-xs"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reset Starter
                        </button>
                      </div>
                      {(codeOutput || codeError) && (
                        <div className="p-2.5 rounded-xl bg-black/50 border border-white/10 font-mono text-xs">
                          {codeOutput && <div className="text-cyan-300">Output: {codeOutput}</div>}
                          {codeError && <div className="text-rose-400">Error: {codeError}</div>}
                        </div>
                      )}
                    </div>
                  )}

                  {currentQuestion.kind === 'chess_puzzle' && currentQuestion.fen && (
                    <MiniChessPuzzle
                      fen={currentQuestion.fen}
                      expectedUci={currentQuestion.correctAnswer}
                      solved={feedback === 'correct'}
                      onAttemptMove={(uci) => handleCheckAnswer(uci)}
                    />
                  )}

                  {/* Khan Academy Worked Hint Ladder */}
                  {hintsShown > 0 && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1 text-xs text-amber-200">
                      {currentQuestion.hints.slice(0, hintsShown).map((h, i) => (
                        <div key={i}>
                          <strong>Hint {i + 1}:</strong> {h}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      disabled={hintsShown >= currentQuestion.hints.length}
                      onClick={() => setHintsShown((h) => h + 1)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-xs font-semibold disabled:opacity-35"
                    >
                      <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                      {hintsShown === 0 ? 'Show Worked Hint' : 'Next Hint'}
                    </button>

                    {feedback === 'idle' && currentQuestion.kind !== 'chess_puzzle' && (
                      <button
                        type="button"
                        onClick={() => handleCheckAnswer()}
                        className="px-6 py-2.5 rounded-xl eclipze-accent-bg text-white text-xs font-bold"
                      >
                        Check Answer
                      </button>
                    )}
                  </div>

                  {/* Explanation Feedback Banner */}
                  {feedback !== 'idle' && (
                    <div
                      className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        feedback === 'correct'
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 text-xs">
                        {feedback === 'correct' ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                        ) : (
                          <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                        )}
                        <div>
                          <div className="font-bold text-sm">
                            {feedback === 'correct'
                              ? 'Spot on! +15 XP'
                              : `Not quite — Answer: ${currentQuestion.correctAnswer}`}
                          </div>
                          <p className="mt-0.5 opacity-90">{currentQuestion.explanation}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleAdvanceQuestion}
                        className="px-5 py-2 rounded-xl bg-white text-slate-900 text-xs font-bold shrink-0"
                      >
                        Continue
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Adaptive Placement Diagnostic Modal */}
      {placementOpen && placementQuestions.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/15 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Placement Diagnostic ({placementStep + 1}/{placementQuestions.length})
              </h3>
              <button type="button" onClick={() => setPlacementOpen(false)} className="text-xs text-slate-400">
                Cancel
              </button>
            </div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {placementQuestions[placementStep]?.prompt}
            </p>
            {placementQuestions[placementStep]?.options ? (
              <div className="space-y-2">
                {placementQuestions[placementStep].options!.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      const hit = opt === placementQuestions[placementStep].correctAnswer ? 1 : 0;
                      const nextScore = placementScore + hit;
                      if (placementStep + 1 >= placementQuestions.length) {
                        completePlacement(nextScore);
                      } else {
                        setPlacementScore(nextScore);
                        setPlacementStep((s) => s + 1);
                      }
                    }}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-white/[0.05] hover:border-[var(--eclipze-accent)] border border-slate-200 dark:border-white/10 text-left text-xs font-semibold"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => completePlacement(placementScore + 1)}
                  className="px-4 py-2 rounded-xl eclipze-accent-bg text-white text-xs font-bold"
                >
                  Apply Placement &amp; Unlock Units
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
