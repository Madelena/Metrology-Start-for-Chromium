// =============================================================================
// WEATHER
// =============================================================================
// Reads forecasts and place names from Open-Meteo, which needs no key or
// account. Its data is under CC BY 4.0, credited in the weather tile's options.

import { fetchText, LiveError } from "./http.js";

const FORECAST = "https://api.open-meteo.com/v1/forecast";
const PLACES = "https://geocoding-api.open-meteo.com/v1/search";

// The countries that measure weather in Fahrenheit.
const FAHRENHEIT = ["US", "BS", "BZ", "KY", "PW", "FM", "MH", "LR", "PR", "GU", "VI", "AS", "MP"];

// Each icon's sky, in styles/tiles.css, by day and at night.
const SKIES = {
  sunny: "clear", night: "night", partlyDay: "fair", partlyNight: "dim", cloudy: "dull", fog: "dull", snow: "snow",
};

// Each WMO weather code's icon, in src/view/icons.js, and its text.
const CONDITIONS = {
  0: ["clear", "weatherClear"],
  1: ["partly", "weatherMostlyClear"],
  2: ["partly", "weatherPartlyCloudy"],
  3: ["cloudy", "weatherCloudy"],
  45: ["fog", "weatherFog"],
  48: ["fog", "weatherFog"],
  51: ["drizzle", "weatherDrizzle"],
  53: ["drizzle", "weatherDrizzle"],
  55: ["drizzle", "weatherDrizzle"],
  56: ["sleet", "weatherFreezingRain"],
  57: ["sleet", "weatherFreezingRain"],
  61: ["rain", "weatherLightRain"],
  63: ["rain", "weatherRain"],
  65: ["rain", "weatherHeavyRain"],
  66: ["sleet", "weatherFreezingRain"],
  67: ["sleet", "weatherFreezingRain"],
  71: ["snow", "weatherLightSnow"],
  73: ["snow", "weatherSnow"],
  75: ["snow", "weatherHeavySnow"],
  77: ["snow", "weatherSnow"],
  80: ["rain", "weatherShowers"],
  81: ["rain", "weatherShowers"],
  82: ["rain", "weatherHeavyRain"],
  85: ["snow", "weatherSnow"],
  86: ["snow", "weatherHeavySnow"],
  95: ["thunder", "weatherThunder"],
  96: ["thunder", "weatherThunder"],
  99: ["thunder", "weatherThunder"],
};


// CONDITION READER
// Reads a WMO code as an icon's name and a text key.
export function condition(code, isDay = true) {
  const [name, text] = CONDITIONS[code] ?? ["cloudy", "weatherCloudy"];
  if (name === "clear") return { icon: isDay ? "sunny" : "night", text };
  if (name === "partly") return { icon: isDay ? "partlyDay" : "partlyNight", text };
  return { icon: name, text };
}


// SKY FINDER
// Finds the sky that goes with a condition's icon.
export function skyOf(icon, isDay) {
  const sky = SKIES[icon] ?? "wet";
  return isDay || sky === "night" ? sky : "dim";
}


// FORECAST URL MAKER
// Makes the request for a place given as "latitude,longitude", rounded to about
// a kilometer so it says no more than it must.
export function forecastUrl(place) {
  const [latitude, longitude] = place.split(",").map((n) => Number(n).toFixed(2));
  return `${FORECAST}?` + new URLSearchParams({
    latitude, longitude, timezone: "auto", timeformat: "unixtime", forecast_days: "7",
    current: "temperature_2m,apparent_temperature,weather_code,is_day",
    hourly: "temperature_2m,weather_code,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
  });
}


// FORECAST FETCHER
// Fetches a place's forecast, in Celsius.
export async function fetchWeather(place) {
  const { text } = await fetchText(forecastUrl(place));
  return readForecast(parseJson(text));
}


// JSON PARSER
// Parses a reply, or throws the error a source status can show.
function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new LiveError("format");
  }
}


// FORECAST READER
// Reads Open-Meteo's reply into the current weather, hours and days.
export function readForecast(json) {
  const { current, hourly, daily, utc_offset_seconds: offset } = json ?? {};
  if (!current || !hourly?.time || !daily?.time) throw new LiveError("format");
  return {
    offset: offset ?? 0,
    now: {
      temp: current.temperature_2m, feels: current.apparent_temperature,
      code: current.weather_code, isDay: current.is_day === 1,
    },
    hours: hourly.time.map((time, i) => ({
      time, temp: hourly.temperature_2m[i], code: hourly.weather_code[i], isDay: hourly.is_day[i] === 1,
    })),
    days: daily.time.map((time, i) => ({
      time, code: daily.weather_code[i], max: daily.temperature_2m_max[i],
      min: daily.temperature_2m_min[i], rain: daily.precipitation_probability_max?.[i] ?? null,
    })),
  };
}


// PLACE FINDER
// Finds up to 6 places by name, each with its position and a name that tells it
// from others like it.
export async function findPlaces(name, language = "en") {
  const { text } = await fetchText(`${PLACES}?` + new URLSearchParams({
    name, count: "6", language, format: "json",
  }));
  return (parseJson(text).results ?? []).map((place) => ({
    id: `${place.latitude.toFixed(2)},${place.longitude.toFixed(2)}`,
    name: place.name,
    region: [place.admin1, place.country].filter((part) => part && part !== place.name).join(", "),
  }));
}


// UNIT CHOOSER
// Chooses Fahrenheit or not for a tile's units setting, going by the browser's
// region while Automatic.
export function usesFahrenheit(units, locale = navigator.language) {
  if (units !== "automatic") return units === "fahrenheit";
  return FAHRENHEIT.includes(new Intl.Locale(locale).maximize().region);
}


// TEMPERATURE WRITER
// Writes a Celsius temperature in the tile's units, without the letter.
export function degrees(celsius, fahrenheit) {
  const value = Math.round(fahrenheit ? celsius * 1.8 + 32 : celsius);
  // Rounding -0.4 gives -0, which would show its sign.
  return `${value === 0 ? 0 : value}\u00b0`;
}


// COMING HOURS PICKER
// Picks `n` hours of a forecast, `every` hours apart, from the next full hour.
export function comingHours(forecast, now, n, every = 1) {
  const next = forecast.hours.findIndex((h) => h.time > now);
  if (next < 0) return [];
  return Array.from({ length: n }, (_, i) => forecast.hours[next + i * every]).filter(Boolean);
}
