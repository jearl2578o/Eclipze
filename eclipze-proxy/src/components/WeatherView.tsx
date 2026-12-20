import React, { useCallback, useEffect, useState } from 'react';
import {
  CloudSun,
  MapPin,
  Wind,
  Droplets,
  Gauge,
  Sun,
  Sunrise,
  Sunset,
  Cloud,
  RefreshCw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';

interface WeatherDetailPayload {
  location: string;
  unit: 'F' | 'C';
  current: {
    temp: number;
    feelsLike: number;
    humidity: number;
    windMph: number;
    pressureHpa?: number;
    cloudCover?: number;
    uvMax?: number;
    sunrise?: string;
    sunset?: string;
    condition: string;
    code: number;
  };
  hourly?: Array<{
    time: string;
    temp: number;
    condition: string;
    precipChance: number;
  }>;
  forecast: Array<{
    date: string;
    condition: string;
    max: number;
    min: number;
    precipChance?: number;
    uvMax?: number;
  }>;
}

interface WeatherViewProps {
  city: string;
  unit: 'fahrenheit' | 'celsius';
  onUpdateWeatherSettings: (city: string, unit: 'fahrenheit' | 'celsius') => void;
}

const PRESET_CITIES = ['Los Angeles', 'New York', 'Tokyo', 'London', 'Paris', 'Toronto', 'Miami', 'Chicago'];

export const WeatherView: React.FC<WeatherViewProps> = ({
  city,
  unit,
  onUpdateWeatherSettings,
}) => {
  const [searchCity, setSearchCity] = useState(city || 'Los Angeles');
  const [weather, setWeather] = useState<WeatherDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savedCities, setSavedCities] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('eclipse_weather_cities');
      return saved ? JSON.parse(saved) : ['Los Angeles', 'New York', 'Tokyo'];
    } catch {
      return ['Los Angeles', 'New York', 'Tokyo'];
    }
  });

  useEffect(() => {
    localStorage.setItem('eclipse_weather_cities', JSON.stringify(savedCities));
  }, [savedCities]);

  const fetchForecast = useCallback(async (targetCity: string, targetUnit: 'fahrenheit' | 'celsius') => {
    setLoading(true);
    setError('');
    try {
      const resp = await fetch(`/api/weather?city=${encodeURIComponent(targetCity)}&unit=${targetUnit}`);
      const data = await resp.json();
      if (!resp.ok || data.error) {
        setError(data.error || 'Could not load weather for that city.');
      } else {
        setWeather(data);
      }
    } catch {
      setError('Weather station temporarily unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSearchCity(city || 'Los Angeles');
    fetchForecast(city || 'Los Angeles', unit || 'fahrenheit');
  }, [city, unit, fetchForecast]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchCity.trim()) return;
    onUpdateWeatherSettings(searchCity.trim(), unit);
  };

  const toggleSaveCity = (name: string) => {
    const clean = name.split(',')[0].trim();
    setSavedCities((prev) =>
      prev.some((c) => c.toLowerCase() === clean.toLowerCase())
        ? prev.filter((c) => c.toLowerCase() !== clean.toLowerCase())
        : [clean, ...prev].slice(0, 8)
    );
  };

  const shortLocationName = (weather?.location || city).split(',')[0].trim();
  const isCitySaved = savedCities.some((c) => c.toLowerCase() === shortLocationName.toLowerCase());

  return (
    <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header & City Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
            <CloudSun className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Weather Station</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live conditions, 12-hour forecast, 7-day outlook, UV index, and saved cities
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 focus-within:border-sky-500">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchCity}
                onChange={(e) => setSearchCity(e.target.value)}
                placeholder="Search any city..."
                className="w-44 sm:w-56 bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
            >
              Update
            </button>
          </form>

          <button
            onClick={() => onUpdateWeatherSettings(city, unit === 'celsius' ? 'fahrenheit' : 'celsius')}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 text-xs font-mono font-bold text-slate-800 dark:text-white"
            title="Switch temperature unit"
          >
            °{unit === 'celsius' ? 'C' : 'F'}
          </button>

          <button
            onClick={() => fetchForecast(city, unit)}
            className="p-2 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-sky-500"
            title="Refresh forecast"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Saved / Quick Cities Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mr-1">
          Cities:
        </span>
        {Array.from(new Set([...savedCities, ...PRESET_CITIES])).map((c) => {
          const active = c.toLowerCase() === shortLocationName.toLowerCase();
          return (
            <div key={c} className="inline-flex items-center">
              <button
                onClick={() => onUpdateWeatherSettings(c, unit)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'bg-sky-600 text-white'
                    : 'bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-sky-500/50'
                }`}
              >
                {c}
              </button>
              {savedCities.includes(c) && savedCities.length > 1 && (
                <button
                  onClick={() => toggleSaveCity(c)}
                  className="-ml-1 p-1 text-slate-400 hover:text-rose-500"
                  title={`Remove ${c}`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {loading ? (
        <div className="p-12 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] text-center text-sm text-slate-500">
          Loading weather station telemetry...
        </div>
      ) : error || !weather ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-[#11111b] border border-rose-500/30 text-center text-sm text-rose-500">
          {error || 'Weather unavailable'}
        </div>
      ) : (
        <>
          {/* Hero Current Conditions + Atmosphere Metrics */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 p-6 rounded-2xl bg-gradient-to-br from-sky-600/15 via-indigo-600/10 to-transparent bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] flex flex-col justify-between gap-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-sky-500">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{weather.location}</span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-4">
                    <span className="text-5xl sm:text-6xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {weather.current.temp}°{weather.unit}
                    </span>
                    <div>
                      <div className="text-lg font-semibold text-slate-900 dark:text-white">
                        {weather.current.condition}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Feels like {weather.current.feelsLike}°{weather.unit} · High {weather.forecast[0]?.max ?? '--'}° / Low {weather.forecast[0]?.min ?? '--'}°
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => toggleSaveCity(shortLocationName)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    isCitySaved
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-500'
                      : 'bg-white/60 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" fill={isCitySaved ? 'currentColor' : 'none'} />
                  {isCitySaved ? 'Saved City' : 'Save City'}
                </button>
              </div>

              {/* 12-Hour Strip */}
              {weather.hourly && weather.hourly.length > 0 && (
                <div className="pt-4 border-t border-slate-200/70 dark:border-white/[0.08]">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
                    Next 12 Hours
                  </div>
                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                    {weather.hourly.map((hr) => (
                      <div
                        key={hr.time}
                        className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.06] min-w-[74px] text-center shrink-0"
                      >
                        <div className="text-[10px] font-mono text-slate-500">{hr.time}</div>
                        <div className="text-sm font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-1">
                          {hr.temp}°
                        </div>
                        <div className="text-[10px] text-sky-500 mt-0.5">{hr.precipChance}% rain</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Atmospheric Details Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Droplets className="w-3.5 h-3.5 text-sky-500" />
                  Humidity
                </div>
                <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                  {weather.current.humidity}%
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Wind className="w-3.5 h-3.5 text-indigo-400" />
                  Wind
                </div>
                <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                  {weather.current.windMph} mph
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  Max UV Index
                </div>
                <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                  {weather.current.uvMax ?? 4}
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Gauge className="w-3.5 h-3.5 text-emerald-500" />
                  Pressure
                </div>
                <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                  {weather.current.pressureHpa ?? 1013} hPa
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Sunrise className="w-3.5 h-3.5 text-amber-400" />
                  Sunrise
                </div>
                <div className="text-xl font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                  {weather.current.sunrise || '06:30'}
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Sunset className="w-3.5 h-3.5 text-rose-400" />
                  Sunset / Cloud
                </div>
                <div className="text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums flex items-center gap-2">
                  <span>{weather.current.sunset || '17:30'}</span>
                  <span className="text-xs text-slate-400 inline-flex items-center gap-0.5">
                    <Cloud className="w-3 h-3" /> {weather.current.cloudCover ?? 0}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 7-Day Forecast Table */}
          <section className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">7-Day Extended Forecast</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {weather.forecast.map((day) => {
                const dayLabel = new Date(day.date + 'T12:00:00').toLocaleDateString([], {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                });
                return (
                  <div
                    key={day.date}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.06] space-y-1.5"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">{dayLabel}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{day.condition}</div>
                    <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums pt-1">
                      {day.max}° <span className="text-slate-400 font-normal">/ {day.min}°</span>
                    </div>
                    <div className="text-[10px] text-sky-500 font-mono">
                      Precip {day.precipChance ?? 0}% · UV {day.uvMax ?? 4}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
