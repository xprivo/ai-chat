import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, RotateCcw, Plus, Minus, Timer, Watch } from 'lucide-react';
import { StopwatchMode, ParsedTimerDuration } from '../../utils/stopwatchDetector';

interface StopwatchTimerWidgetProps {
  initialMode?: StopwatchMode;
  initialDuration?: ParsedTimerDuration | null;
  t: (key: string) => string;
}

interface Lap {
  id: number;
  time: number;
  delta: number;
}

function pad(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function formatMs(ms: number): { h: string; m: string; s: string; cs: string } {
  const totalSecs = Math.floor(ms / 1000);
  const cs = Math.floor((ms % 1000) / 10);
  const secs = totalSecs % 60;
  const mins = Math.floor(totalSecs / 60) % 60;
  const hrs = Math.floor(totalSecs / 3600);
  return { h: pad(hrs), m: pad(mins), s: pad(secs), cs: pad(cs) };
}

function formatSecsDisplay(totalSecs: number): { h: string; m: string; s: string } {
  const s = totalSecs % 60;
  const m = Math.floor(totalSecs / 60) % 60;
  const h = Math.floor(totalSecs / 3600);
  return { h: pad(h), m: pad(m), s: pad(s) };
}

export function StopwatchTimerWidget({ initialMode = 'stopwatch', initialDuration, t }: StopwatchTimerWidgetProps) {
  const [mode, setMode] = useState<StopwatchMode>(initialMode);

  const [swRunning, setSwRunning] = useState(false);
  const [swElapsed, setSwElapsed] = useState(0);
  const [laps, setLaps] = useState<Lap[]>([]);
  const swStartRef = useRef<number | null>(null);
  const swAccRef = useRef(0);
  const swRafRef = useRef<number | null>(null);
  const lapCountRef = useRef(0);

  const defaultTimerSecs = initialDuration?.totalSeconds ?? 60;
  const [timerTarget, setTimerTarget] = useState(defaultTimerSecs);
  const [timerRemaining, setTimerRemaining] = useState(defaultTimerSecs);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerDone, setTimerDone] = useState(false);
  const timerStartRef = useRef<number | null>(null);
  const timerAccRef = useRef(defaultTimerSecs);
  const timerRafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const swTick = useCallback(() => {
    if (swStartRef.current === null) return;
    const now = performance.now();
    setSwElapsed(swAccRef.current + (now - swStartRef.current));
    swRafRef.current = requestAnimationFrame(swTick);
  }, []);

  const timerTick = useCallback(() => {
    if (timerStartRef.current === null) return;
    const now = performance.now();
    const elapsed = (now - timerStartRef.current) / 1000;
    const rem = timerAccRef.current - elapsed;
    if (rem <= 0) {
      setTimerRemaining(0);
      setTimerRunning(false);
      setTimerDone(true);
      timerStartRef.current = null;
      playAlarm();
      return;
    }
    setTimerRemaining(rem);
    timerRafRef.current = requestAnimationFrame(timerTick);
  }, []);

  useEffect(() => {
    return () => {
      if (swRafRef.current) cancelAnimationFrame(swRafRef.current);
      if (timerRafRef.current) cancelAnimationFrame(timerRafRef.current);
    };
  }, []);

  useEffect(() => {
    if (initialDuration) {
      setTimerTarget(initialDuration.totalSeconds);
      setTimerRemaining(initialDuration.totalSeconds);
      timerAccRef.current = initialDuration.totalSeconds;
    }
  }, [initialDuration]);

  function playAlarm() {
    try {
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const beeps = [0, 0.3, 0.6];
      beeps.forEach(t => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.value = 880;
        osc.type = 'sine';
        gain.gain.setValueAtTime(0.5, ctx.currentTime + t);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + t + 0.25);
        osc.start(ctx.currentTime + t);
        osc.stop(ctx.currentTime + t + 0.26);
      });
    } catch {}
  }

  const startStopwatch = () => {
    swStartRef.current = performance.now();
    setSwRunning(true);
    swRafRef.current = requestAnimationFrame(swTick);
  };

  const pauseStopwatch = () => {
    if (swStartRef.current !== null) {
      swAccRef.current += performance.now() - swStartRef.current;
      swStartRef.current = null;
    }
    if (swRafRef.current) cancelAnimationFrame(swRafRef.current);
    setSwRunning(false);
  };

  const resetStopwatch = () => {
    pauseStopwatch();
    swAccRef.current = 0;
    setSwElapsed(0);
    setLaps([]);
    lapCountRef.current = 0;
    setSwRunning(false);
  };

  const recordLap = () => {
    const now = swAccRef.current + (swStartRef.current ? performance.now() - swStartRef.current : 0);
    const lastLap = laps.length > 0 ? laps[laps.length - 1].time : 0;
    lapCountRef.current += 1;
    setLaps(prev => [...prev, { id: lapCountRef.current, time: now, delta: now - lastLap }]);
  };

  const startTimer = () => {
    if (timerRemaining <= 0) return;
    timerStartRef.current = performance.now();
    timerAccRef.current = timerRemaining;
    setTimerRunning(true);
    setTimerDone(false);
    timerRafRef.current = requestAnimationFrame(timerTick);
  };

  const pauseTimer = () => {
    if (timerStartRef.current !== null) {
      timerAccRef.current = timerRemaining;
      timerStartRef.current = null;
    }
    if (timerRafRef.current) cancelAnimationFrame(timerRafRef.current);
    setTimerRunning(false);
  };

  const resetTimer = () => {
    pauseTimer();
    setTimerRemaining(timerTarget);
    timerAccRef.current = timerTarget;
    setTimerDone(false);
    setTimerRunning(false);
  };

  const adjustTimer = (delta: number) => {
    if (timerRunning) return;
    const newVal = Math.max(1, timerTarget + delta);
    setTimerTarget(newVal);
    setTimerRemaining(newVal);
    timerAccRef.current = newVal;
    setTimerDone(false);
  };

  const swFormatted = formatMs(swElapsed);
  const showHours = parseInt(swFormatted.h) > 0;

  const timerSecs = Math.ceil(timerRemaining);
  const timerFormatted = formatSecsDisplay(timerSecs);
  const timerShowHours = parseInt(timerFormatted.h) > 0 || timerTarget >= 3600;

  const timerPct = timerTarget > 0 ? Math.max(0, timerRemaining / timerTarget) : 0;
  const circumference = 2 * Math.PI * 54;

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden shadow-sm mt-4 mb-2">
      <div className="flex border-b border-gray-100 dark:border-gray-700">
        <button
          onClick={() => setMode('stopwatch')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold transition-colors ${
            mode === 'stopwatch'
              ? 'bg-gray-900 dark:bg-gray-950 text-white'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-750'
          }`}
        >
          <Watch size={15} />
          {t('stopwatch_tab')}
        </button>
        <button
          onClick={() => setMode('timer')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold transition-colors ${
            mode === 'timer'
              ? 'bg-gray-900 dark:bg-gray-950 text-white'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-750'
          }`}
        >
          <Timer size={15} />
          {t('stopwatch_timer_tab')}
        </button>
      </div>

      {mode === 'stopwatch' ? (
        <StopwatchView
          elapsed={swElapsed}
          running={swRunning}
          formatted={swFormatted}
          showHours={showHours}
          laps={laps}
          onStart={startStopwatch}
          onPause={pauseStopwatch}
          onReset={resetStopwatch}
          onLap={recordLap}
          t={t}
        />
      ) : (
        <TimerView
          remaining={timerRemaining}
          target={timerTarget}
          running={timerRunning}
          done={timerDone}
          formatted={timerFormatted}
          showHours={timerShowHours}
          pct={timerPct}
          circumference={circumference}
          onStart={startTimer}
          onPause={pauseTimer}
          onReset={resetTimer}
          onAdjust={adjustTimer}
          t={t}
        />
      )}
    </div>
  );
}

interface SwProps {
  elapsed: number;
  running: boolean;
  formatted: { h: string; m: string; s: string; cs: string };
  showHours: boolean;
  laps: Lap[];
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onLap: () => void;
  t: (key: string) => string;
}

function StopwatchView({ elapsed, running, formatted, showHours, laps, onStart, onPause, onReset, onLap, t }: SwProps) {
  const fastestLap = laps.length > 1 ? Math.min(...laps.map(l => l.delta)) : null;
  const slowestLap = laps.length > 1 ? Math.max(...laps.map(l => l.delta)) : null;

  return (
    <div className="p-5">
      <div className="text-center mb-6">
        <div className="font-mono font-thin text-gray-900 dark:text-white tracking-tight leading-none select-none"
          style={{ fontSize: showHours ? '3rem' : '4rem' }}>
          {showHours && <span>{formatted.h}:</span>}
          <span>{formatted.m}</span>
          <span className="text-gray-400 dark:text-gray-500">:</span>
          <span>{formatted.s}</span>
          <span className="text-2xl text-gray-400 dark:text-gray-500 ml-1">.{formatted.cs}</span>
        </div>
      </div>

      <div className="flex gap-3 justify-center mb-4">
        <button
          onClick={onReset}
          className="w-12 h-12 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
        >
          <RotateCcw size={18} />
        </button>

        <button
          onClick={running ? onPause : onStart}
          className={`w-16 h-16 flex items-center justify-center rounded-full text-white shadow-lg transition-all active:scale-95 ${
            running
              ? 'bg-gray-800 dark:bg-gray-600 hover:bg-gray-700 dark:hover:bg-gray-500'
              : 'bg-gray-900 dark:bg-white dark:text-gray-900 hover:bg-gray-800 dark:hover:bg-gray-100'
          }`}
        >
          {running ? <Pause size={24} /> : <Play size={24} className="ml-0.5" />}
        </button>

        <button
          onClick={onLap}
          disabled={!running && elapsed === 0}
          className="w-12 h-12 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors disabled:opacity-30"
        >
          <span className="text-xs font-bold">{t('stopwatch_lap')}</span>
        </button>
      </div>

      {laps.length > 0 && (
        <div className="border-t border-gray-100 dark:border-gray-700 pt-3 max-h-40 overflow-y-auto">
          {[...laps].reverse().map(lap => {
            const d = formatMs(lap.delta);
            const tLap = formatMs(lap.time);
            const isFastest = fastestLap !== null && lap.delta === fastestLap;
            const isSlowest = slowestLap !== null && lap.delta === slowestLap;
            return (
              <div key={lap.id} className="flex items-center justify-between py-1.5 text-xs font-mono">
                <span className="text-gray-400 dark:text-gray-500 w-10">#{lap.id}</span>
                <span className={`flex-1 text-center font-semibold ${
                  isFastest ? 'text-emerald-600 dark:text-emerald-400' :
                  isSlowest ? 'text-red-500 dark:text-red-400' :
                  'text-gray-700 dark:text-gray-300'
                }`}>
                  {d.m}:{d.s}.{d.cs}
                </span>
                <span className="text-gray-400 dark:text-gray-500 w-24 text-right">
                  {tLap.m}:{tLap.s}.{tLap.cs}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface TimerProps {
  remaining: number;
  target: number;
  running: boolean;
  done: boolean;
  formatted: { h: string; m: string; s: string };
  showHours: boolean;
  pct: number;
  circumference: number;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onAdjust: (delta: number) => void;
  t: (key: string) => string;
}

function TimerView({ remaining, target, running, done, formatted, showHours, pct, circumference, onStart, onPause, onReset, onAdjust, t }: TimerProps) {
  const dashOffset = circumference * (1 - pct);
  const isUrgent = remaining <= 10 && remaining > 0;

  return (
    <div className="p-5">
      <div className="flex items-center justify-center mb-5">
        <div className="relative w-36 h-36">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor"
              className="text-gray-100 dark:text-gray-700" strokeWidth="6" />
            <circle cx="60" cy="60" r="54" fill="none"
              stroke={done ? '#ef4444' : isUrgent ? '#f97316' : '#3b82f6'}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: running ? 'none' : 'stroke-dashoffset 0.3s ease' }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className={`font-mono font-light tracking-tight leading-none select-none ${
              done ? 'text-red-500' : isUrgent ? 'text-orange-500' : 'text-gray-900 dark:text-white'
            }`} style={{ fontSize: showHours ? '1.5rem' : '2rem' }}>
              {showHours && <span>{formatted.h}:</span>}
              <span>{formatted.m}</span>
              <span className="opacity-50">:</span>
              <span>{formatted.s}</span>
            </div>
            {done && <span className="text-xs text-red-500 font-semibold mt-1">{t('stopwatch_done')}</span>}
          </div>
        </div>
      </div>

      {!running && !done && (
        <div className="flex items-center justify-center gap-3 mb-4">
          {[
            [-3600, `-1${t('stopwatch_h')}`], 
            [-600, `-10${t('stopwatch_min')}`], 
            [-60, `-1${t('stopwatch_min')}`], 
            [-10, `-10${t('stopwatch_s')}`]
          ].map(([delta, label]) => (
            <button key={label as string} onClick={() => onAdjust(delta as number)}
              className="text-xs px-2 py-1 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors font-mono">
              {label}
            </button>
          ))}
          {[
            [10, `+10${t('stopwatch_s')}`], 
            [60, `+1${t('stopwatch_min')}`], 
            [600, `+10${t('stopwatch_min')}`], 
            [3600, `+1${t('stopwatch_h')}`]
          ].map(([delta, label]) => (
            <button key={label as string} onClick={() => onAdjust(delta as number)}
              className="text-xs px-2 py-1 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors font-mono">
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="flex gap-3 justify-center">
        <button onClick={onReset}
          className="w-12 h-12 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors">
          <RotateCcw size={18} />
        </button>

        <button
          onClick={running ? onPause : onStart}
          disabled={remaining <= 0 && !done}
          className={`w-16 h-16 flex items-center justify-center rounded-full text-white shadow-lg transition-all active:scale-95 disabled:opacity-40 ${
            done ? 'bg-red-500 hover:bg-red-400' :
            running ? 'bg-gray-800 dark:bg-gray-600 hover:bg-gray-700' :
            'bg-gray-900 dark:bg-white dark:text-gray-900 hover:bg-gray-800 dark:hover:bg-gray-100'
          }`}
        >
          {running ? <Pause size={24} /> : <Play size={24} className="ml-0.5" />}
        </button>

        <div className="w-12 h-12" />
      </div>

      {!running && !done && (
        <div className="flex flex-wrap gap-2 justify-center mt-4 pt-3 border-t border-gray-100 dark:border-gray-700">
          {[
            [60, `1 ${t('stopwatch_min')}`], 
            [180, `3 ${t('stopwatch_min')}`], 
            [300, `5 ${t('stopwatch_min')}`], 
            [600, `10 ${t('stopwatch_min')}`], 
            [1800, `30 ${t('stopwatch_min')}`], 
            [3600, `1 ${t('stopwatch_h')}`]
          ].map(([secs, label]) => (
            <button
              key={secs as number}
              onClick={() => {
                const s = secs as number;
                onAdjust(s - target);
              }}
              className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors border ${
                target === secs
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
} 