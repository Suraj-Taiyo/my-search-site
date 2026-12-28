const responseHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "public, max-age=300", // Cache weather for 5 minutes
};

function describeWeather(code) {
  if (code === 0) return "Clear sky";
  if (code === 1) return "Mainly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Foggy";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code === 85 || code === 86) return "Snow showers";
  if (code >= 95) return "Thunderstorm";
  return "Current conditions";
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const city = (url.searchParams.get("city") || "").trim();

  if (!city) {
    return Response.json(
      { error: "Please provide a city name." },
      { status: 400, headers: responseHeaders }
    );
  }

  if (city.length > 80) {
    return Response.json(
      { error: "City name is too long." },
      { status: 400, headers: responseHeaders }
    );
  }

  try {
    // 1. Find the city's coordinates
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      city
    )}&count=1&language=en&format=json`;

    const geoRes = await fetch(geoUrl);
    if (!geoRes.ok) {
      return Response.json(
        { error: "Could not look up that location." },
        { status: 502, headers: responseHeaders }
      );
    }

    const geoData = await geoRes.json();
    const place = geoData?.results?.[0];

    if (!place) {
      return Response.json(
        { error: "City not found." },
        { status: 404, headers: responseHeaders }
      );
    }

    // 2. Fetch live weather for those coordinates
    const wxUrl =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${place.latitude}&longitude=${place.longitude}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
      `&timezone=auto`;

    const wxRes = await fetch(wxUrl);
    if (!wxRes.ok) {
      return Response.json(
        { error: "Weather service is temporarily unavailable." },
        { status: 502, headers: responseHeaders }
      );
    }

    const wxData = await wxRes.json();
    const cur = wxData?.current;

    if (!cur) {
      return Response.json(
        { error: "No weather data available." },
        { status: 502, headers: responseHeaders }
      );
    }

    return Response.json(
      {
        city: place.name,
        country: place.country || "",
        temperature: Math.round(cur.temperature_2m),
        feelsLike: Math.round(cur.apparent_temperature),
        humidity: Math.round(cur.relative_humidity_2m),
        windSpeed: Math.round(cur.wind_speed_10m),
        condition: describeWeather(cur.weather_code),
      },
      { headers: responseHeaders }
    );
  } catch (_) {
    return Response.json(
      { error: "Could not fetch weather right now." },
      { status: 500, headers: responseHeaders }
    );
  }
}
