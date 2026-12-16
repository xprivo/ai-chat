import React, { useState, useRef, useEffect } from 'react';
import { Wind, Droplets, Thermometer, ChevronLeft, ChevronRight } from 'lucide-react';

export interface WeatherHourly {
  dt: number;
  temp: number;
  feels_like: number;
  humidity: number;
  wind_speed: number;
  pop: number;
  weather: { id: number; main: string; description: string; icon: string }[];
}

export interface WeatherDaily {
  dt: number;
  temp: { min: number; max: number; day: number };
  weather: { id: number; main: string; description: string; icon: string }[];
  pop: number;
  humidity: number;
  wind_speed: number;
  rain?: number;
  snow?: number;
}

export interface WeatherCurrent {
  dt: number;
  temp: number;
  feels_like: number;
  humidity: number;
  wind_speed: number;
  visibility: number;
  uvi: number;
  clouds: number;
  weather: { id: number; main: string; description: string; icon: string }[];
  rain?: { '1h': number };
  snow?: { '1h': number };
}

export interface WeatherData {
  lat: number;
  lon: number;
  timezone: string;
  location_name: string;
  current: WeatherCurrent;
  hourly: WeatherHourly[];
  daily: WeatherDaily[];
}

interface WeatherWidgetProps {
  data: WeatherData;
  t: (key: string) => string;
}

function getWeatherIcon(weatherId: number, isDay = true): string {
  if (weatherId >= 200 && weatherId < 300) return '⛈';
  if (weatherId >= 300 && weatherId < 400) return '🌦';
  if (weatherId >= 500 && weatherId < 600) {
    if (weatherId === 511) return '🌨';
    return '🌧';
  }
  if (weatherId >= 600 && weatherId < 700) return '❄️';
  if (weatherId >= 700 && weatherId < 800) {
    if (weatherId === 741) return '🌫';
    if (weatherId === 781) return '🌪';
    return '🌫';
  }
  if (weatherId === 800) return isDay ? '☀️' : '🌙';
  if (weatherId === 801) return isDay ? '🌤' : '🌤';
  if (weatherId === 802) return '⛅';
  if (weatherId === 803 || weatherId === 804) return '☁️';
  return '🌡';
}

function WeatherIconPlaceholder({ weatherId, isDay = true, size = 'md' }: { weatherId: number; isDay?: boolean; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const emoji = getWeatherIcon(weatherId, isDay);
  const sizeClass = size === 'sm' ? 'text-xl' : size === 'md' ? 'text-3xl' : size === 'lg' ? 'text-5xl' : 'text-6xl';
  return (
    <span className={`${sizeClass} select-none leading-none`} role="img" aria-label="weather icon">
      {emoji}
    </span>
  );
}

function formatTemp(temp: number): number {
  return Math.round(temp);
}

function formatTime(dt: number, timezone?: string): string {
  const date = new Date(dt * 1000);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: timezone });
}

function formatDayShort(dt: number, timezone?: string, locale = 'en'): string {
  const date = new Date(dt * 1000);
  return date.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', timeZone: timezone });
}

function isCurrentlyDay(dt: number): boolean {
  const hour = new Date(dt * 1000).getUTCHours();
  return hour >= 6 && hour < 20;
}

const COL_W = 64;
const COL_GAP = 16;
const PAD_X = 24;

const ROW_CURVE_TOP = 12;
const ROW_CURVE_BOT = 52;
const ROW_TIME_Y = 74;
const ROW_ICON_Y = 96;
const ROW_TEMP_Y = 122;
const SVG_H = 138;

function colCenterX(i: number): number {
  return PAD_X + i * (COL_W + COL_GAP) + COL_W / 2;
}

function tempToY(temp: number, minT: number, maxT: number): number {
  const range = maxT - minT || 1;
  const normalized = (temp - minT) / range;
  return ROW_CURVE_BOT - normalized * (ROW_CURVE_BOT - ROW_CURVE_TOP);
}

function buildCurvePath(points: { x: number; y: number }[]): string {
  if (points.length < 2) return '';
  let d = `M ${points[0].x},${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
  }
  return d;
}

export function WeatherWidget({ data, t }: WeatherWidgetProps) {
  const [unit, setUnit] = useState<'C' | 'F'>('C');
  const [selectedDay, setSelectedDay] = useState(0);
  const hourlyScrollRef = useRef<HTMLDivElement>(null);
  const dailyScrollRef = useRef<HTMLDivElement>(null);

  const toDisplay = (celsius: number) => unit === 'C' ? formatTemp(celsius) : formatTemp(celsius * 9 / 5 + 32);
  const unitLabel = unit === 'C' ? '°C' : '°F';

  const current = data.current;
  const currentWeather = current.weather[0];
  const isDay = isCurrentlyDay(current.dt);

  const nowTs = Math.floor(Date.now() / 1000);

  const hourlyToShow = selectedDay === 0
    ? data.hourly.slice(0, 24)
    : data.hourly.filter(h => {
        const d = new Date(h.dt * 1000);
        const sel = new Date(data.daily[selectedDay]?.dt * 1000);
        return d.getUTCDate() === sel.getUTCDate() && d.getUTCMonth() === sel.getUTCMonth();
      }).slice(0, 24);

  const hasHourlyForSelectedDay = hourlyToShow.length > 0;
  const displayedHourly = hasHourlyForSelectedDay ? hourlyToShow : data.hourly.slice(0, 24);

  const nowIndex = selectedDay === 0
    ? displayedHourly.findIndex((h, i) => {
        const next = displayedHourly[i + 1];
        return next ? h.dt <= nowTs && nowTs < next.dt : true;
      })
    : -1;

  const precipitation = current.rain?.['1h'] ?? current.snow?.['1h'] ?? 0;

  const svgW = PAD_X + displayedHourly.length * (COL_W + COL_GAP) - COL_GAP + PAD_X;

  const temps = displayedHourly.map(h => h.temp);
  const minT = temps.length ? Math.min(...temps) : 0;
  const maxT = temps.length ? Math.max(...temps) : 1;

  const curvePoints = displayedHourly.map((h, i) => ({
    x: colCenterX(i),
    y: tempToY(h.temp, minT, maxT),
  }));

  const linePath = buildCurvePath(curvePoints);
  const fillPath = linePath
    ? `${linePath} L ${curvePoints[curvePoints.length - 1].x},${ROW_CURVE_BOT + 6} L ${curvePoints[0].x},${ROW_CURVE_BOT + 6} Z`
    : '';

  const selectedDayData = data.daily[selectedDay];

  const scrollHourly = (dir: 'left' | 'right') => {
    if (hourlyScrollRef.current) {
      hourlyScrollRef.current.scrollBy({ left: dir === 'right' ? 200 : -200, behavior: 'smooth' });
    }
  };

  return (
    <div className="mt-4 mb-4 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-700/60 shadow-sm">
      <div className="p-5">
        <div className="flex items-start justify-between mb-1">
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white leading-tight">
              {data.location_name}
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
              {new Date(current.dt * 1000).toLocaleDateString(undefined, { weekday: 'long', timeZone: data.timezone })}
              {' · '}
              <span className="capitalize">{currentWeather.description}</span>
            </p>
          </div>
          <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 rounded-full px-1 py-1">
            <button
              onClick={() => setUnit('C')}
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold transition-colors ${unit === 'C' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}
            >
              °C
            </button>
            <button
              onClick={() => setUnit('F')}
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold transition-colors ${unit === 'F' ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}
            >
              °F
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between mt-4">
          <div className="flex items-end gap-3">
            <div>
              <div className="flex items-baseline gap-1">
                <span className="text-6xl font-light text-gray-900 dark:text-white leading-none">
                  {selectedDay === 0 ? toDisplay(current.temp) : toDisplay(selectedDayData?.temp.day ?? current.temp)}
                </span>
                <button
                  onClick={() => setUnit(u => u === 'C' ? 'F' : 'C')}
                  className="flex flex-col items-start mb-1 ml-0.5"
                >
                  <span className={`text-lg font-medium leading-none ${unit === 'C' ? 'text-blue-600 dark:text-blue-400' : 'text-gray-400 dark:text-gray-500'}`}>°C</span>
                  <span className="text-xs text-gray-300 dark:text-gray-600 leading-none">——</span>
                  <span className={`text-sm leading-none ${unit === 'F' ? 'text-blue-600 dark:text-blue-400' : 'text-gray-400 dark:text-gray-500'}`}>°F</span>
                </button>
              </div>
            </div>
          </div>

          <WeatherIconPlaceholder weatherId={currentWeather.id} isDay={isDay} size="xl" />

          <div className="text-right text-sm space-y-1">
            {selectedDay === 0 && precipitation > 0 && (
              <div className="flex items-center justify-end gap-1.5 text-gray-600 dark:text-gray-300">
                <span className="font-medium">{precipitation.toFixed(2)}mm</span>
                <Droplets size={14} className="text-blue-500 flex-shrink-0" />
              </div>
            )}
            <div className="flex items-center justify-end gap-1.5 text-gray-600 dark:text-gray-300">
              <span>{Math.round((selectedDay === 0 ? current.wind_speed : (selectedDayData?.wind_speed ?? current.wind_speed)) * 3.6)} {t('weather_widget_kmh')}</span>
              <Wind size={14} className="text-gray-400 flex-shrink-0" />
            </div>
            <div className="flex items-center justify-end gap-1.5 text-gray-600 dark:text-gray-300">
              <span>{selectedDay === 0 ? current.humidity : (selectedDayData?.humidity ?? current.humidity)}%</span>
              <Droplets size={14} className="text-gray-400 flex-shrink-0" />
            </div>
          </div>
        </div>

        {hasHourlyForSelectedDay ? (
          <>
            <div className="relative mt-5 -mx-1">
              <button
                onClick={() => scrollHourly('left')}
                className="absolute left-0 top-1/2 -translate-y-1/2 z-10 p-1 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm rounded-full shadow-sm border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition-colors"
                style={{ top: '50%' }}
              >
                <ChevronLeft size={14} />
              </button>
              <div ref={hourlyScrollRef} style={{ overflowX: 'auto', overflowY: 'visible' }} className="scrollbar-hide">
                <svg
                  height={SVG_H}
                  viewBox={`0 0 ${svgW} ${SVG_H}`}
                  style={{ display: 'block', width: svgW, minWidth: svgW, flexShrink: 0 }}
                >
                  <defs>
                    <linearGradient id="tempFillGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.18" />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {fillPath && <path d={fillPath} fill="url(#tempFillGrad)" />}
                  {linePath && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#3b82f6"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {curvePoints.map((pt, i) => (
                    <circle key={`dot-${i}`} cx={pt.x} cy={pt.y} r="3" fill="#3b82f6" />
                  ))}

                  {displayedHourly.map((h, i) => {
                    const hWeather = h.weather[0];
                    const hIsDay = isCurrentlyDay(h.dt);
                    const isNow = i === nowIndex;
                    const cx = colCenterX(i);
                    const timeColor = isNow ? '#2563eb' : '#9ca3af';

                    return (
                      <g key={h.dt}>
                        <text
                          x={cx}
                          y={ROW_TIME_Y}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight={isNow ? '600' : '500'}
                          fill={timeColor}
                        >
                          {isNow ? t('weather_widget_now') : formatTime(h.dt, data.timezone)}
                        </text>

                        <text
                          x={cx}
                          y={ROW_ICON_Y}
                          textAnchor="middle"
                          fontSize="20"
                          dominantBaseline="middle"
                        >
                          {getWeatherIcon(hWeather.id, hIsDay)}
                        </text>

                        <text
                          x={cx}
                          y={ROW_TEMP_Y}
                          textAnchor="middle"
                          fontSize="13"
                          fontWeight="500"
                          className="fill-gray-800 dark:fill-gray-200"
                        >
                          {toDisplay(h.temp)}{unitLabel.replace('°C', '°').replace('°F', '°')}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <button
                onClick={() => scrollHourly('right')}
                className="absolute right-0 top-1/2 -translate-y-1/2 z-10 p-1 bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm rounded-full shadow-sm border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition-colors"
                style={{ top: '50%' }}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </>
        ) : (
          <div className="mt-5 grid grid-cols-3 gap-3">
            <div className="flex flex-col items-center gap-1 bg-gray-50 dark:bg-gray-800/50 rounded-xl px-3 py-3">
              <Thermometer size={15} className="text-orange-400" />
              <span className="text-xs text-gray-500 dark:text-gray-400">{t('weather_widget_high_low')}</span>
              <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                {toDisplay(selectedDayData?.temp.max ?? 0)}° / {toDisplay(selectedDayData?.temp.min ?? 0)}°
              </span>
            </div>
            <div className="flex flex-col items-center gap-1 bg-gray-50 dark:bg-gray-800/50 rounded-xl px-3 py-3">
              <Wind size={15} className="text-blue-400" />
              <span className="text-xs text-gray-500 dark:text-gray-400">{t('weather_widget_wind')}</span>
              <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                {Math.round((selectedDayData?.wind_speed ?? 0) * 3.6)} {t('weather_widget_kmh')}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1 bg-gray-50 dark:bg-gray-800/50 rounded-xl px-3 py-3">
              <Droplets size={15} className="text-cyan-400" />
              <span className="text-xs text-gray-500 dark:text-gray-400">{t('weather_widget_humidity')}</span>
              <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                {selectedDayData?.humidity ?? 0}%
              </span>
            </div>
          </div>
        )}

        {data.daily.length > 0 && (
          <div className="mt-4">
            <div ref={dailyScrollRef} className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
              {data.daily.slice(0, 8).map((day, i) => {
                const dWeather = day.weather[0];
                const isSelected = selectedDay === i;
                return (
                  <button
                    key={day.dt}
                    onClick={() => setSelectedDay(i)}
                    className={`flex-shrink-0 flex flex-col items-center gap-1.5 px-3 py-2.5 rounded-xl border transition-all min-w-[72px] ${
                      isSelected
                        ? 'border-blue-500 dark:border-blue-400 bg-blue-50 dark:bg-blue-900/20 shadow-sm'
                        : 'border-gray-200 dark:border-gray-700/60 bg-gray-50 dark:bg-gray-800/50 hover:border-gray-300 dark:hover:border-gray-600'
                    }`}
                  >
                    <span className={`text-xs font-semibold ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400'}`}>
                      {i === 0 ? t('weather_widget_today') : formatDayShort(day.dt, data.timezone)}
                    </span>
                    <WeatherIconPlaceholder weatherId={dWeather.id} isDay={true} size="sm" />
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-gray-900 dark:text-gray-100">{toDisplay(day.temp.max)}°</span>
                      <span className="text-xs text-gray-400 dark:text-gray-500">{toDisplay(day.temp.min)}°</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="px-5 py-2.5 border-t border-gray-100 dark:border-gray-800 flex items-center justify-end">
        <span className="text-xs text-gray-400 dark:text-gray-500">openweathermap.org</span>
      </div>
    </div>
  );
} 