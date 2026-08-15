import { Injectable, inject, signal, NgZone } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, map, throwError } from 'rxjs';
import { WeatherData } from '../models/weather.model';

@Injectable({
  providedIn: 'root',
})
export class WeatherService {
  private readonly http = inject(HttpClient);
  private readonly ngZone = inject(NgZone);

  // Default to relative paths; fallback to localhost:3000 / localhost:3001 if served on standalone dev server
  private readonly apiUrl =
    window.location.port === '4200'
      ? 'http://localhost:3000/api/weather'
      : '/api/weather';

  private readonly sseBaseUrl =
    window.location.port === '4200'
      ? 'http://localhost:3001/sse'
      : '/sse';

  readonly weather = signal<WeatherData | null>(null);
  readonly loading = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly lastFetchTime = signal<Date | null>(null);
  readonly history = signal<WeatherData[]>([]);

  // SSE State
  readonly sseConnected = signal<boolean>(false);
  readonly subscribedCity = signal<string>('Amsterdam');
  readonly lastSseEventTime = signal<Date | null>(null);

  private eventSource: EventSource | null = null;

  fetchWeather(location: string = 'Amsterdam'): Observable<WeatherData> {
    this.loading.set(true);
    this.error.set(null);

    const url = `${this.apiUrl}?location=${encodeURIComponent(location)}`;

    return this.http.get<WeatherData>(url).pipe(
      map((data) => {
        this.weather.set(data);
        this.lastFetchTime.set(new Date());
        this.loading.set(false);

        // Keep last 10 historical readings
        this.history.update((prev) => [data, ...prev.slice(0, 9)]);
        return data;
      }),
      catchError((err: HttpErrorResponse) => {
        this.loading.set(false);
        const errorMessage =
          err.status === 0
            ? 'Unable to connect to Weather API service. Please ensure the backend is running.'
            : `Failed to fetch weather data: ${err.message}`;
        this.error.set(errorMessage);
        return throwError(() => new Error(errorMessage));
      }),
    );
  }

  subscribeToCitySse(city: string = 'Amsterdam'): void {
    const normalizedCity = city.trim().toLowerCase();
    this.subscribedCity.set(city.trim());

    // 1. Register city at SSE server
    const registerUrl = `${this.sseBaseUrl}/register`;
    this.http.post(registerUrl, { city: normalizedCity }).subscribe({
      next: () => {
        // 2. Open SSE stream for this specific city
        this.connectSseStream(normalizedCity);
      },
      error: (err: unknown) => {
        console.warn('Failed to register city at SSE server:', err);
        // Still connect stream
        this.connectSseStream(normalizedCity);
      },
    });
  }

  private connectSseStream(city: string): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }

    const streamUrl = `${this.sseBaseUrl}/stream/${encodeURIComponent(city)}`;
    this.eventSource = new EventSource(streamUrl);

    this.eventSource.onopen = () => {
      this.ngZone.run(() => {
        this.sseConnected.set(true);
      });
    };

    this.eventSource.addEventListener('connected', (event: MessageEvent) => {
      this.ngZone.run(() => {
        this.sseConnected.set(true);
        this.lastSseEventTime.set(new Date());
      });
    });

    this.eventSource.addEventListener('weather_update', (event: MessageEvent) => {
      this.ngZone.run(() => {
        try {
          const parsed = JSON.parse(event.data) as {
            city: string;
            payload: Partial<WeatherData> & {
              temperature?: number;
              windSpeed?: number;
              temp?: number;
              wind?: number;
            };
          };

          const payload = parsed.payload;
          const temp = payload.temperature ?? payload.temp;
          const wind = payload.windSpeed ?? payload.wind;

          if (temp !== undefined || wind !== undefined) {
            const updatedWeather: WeatherData = {
              temperature: temp ?? this.weather()?.temperature ?? 20.0,
              temperatureUnit: this.weather()?.temperatureUnit ?? '°C',
              windSpeed: wind ?? this.weather()?.windSpeed ?? 12.0,
              windSpeedUnit: this.weather()?.windSpeedUnit ?? 'km/h',
              timestamp: new Date().toISOString(),
              location: this.subscribedCity(),
            };

            this.weather.set(updatedWeather);
            this.lastFetchTime.set(new Date());
            this.lastSseEventTime.set(new Date());
            this.history.update((prev) => [updatedWeather, ...prev.slice(0, 9)]);
          }
        } catch (e) {
          console.error('Error parsing SSE event data:', e);
        }
      });
    });

    this.eventSource.onerror = () => {
      this.ngZone.run(() => {
        this.sseConnected.set(false);
      });
    };
  }

  disconnectSse(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
      this.sseConnected.set(false);
    }
  }

  getBeaufortDescription(windSpeedKmH: number): {
    label: string;
    level: number;
    color: string;
  } {
    if (windSpeedKmH < 1) return { label: 'Calm', level: 0, color: '#10b981' };
    if (windSpeedKmH <= 5) return { label: 'Light Air', level: 1, color: '#10b981' };
    if (windSpeedKmH <= 11) return { label: 'Light Breeze', level: 2, color: '#06b6d4' };
    if (windSpeedKmH <= 19) return { label: 'Gentle Breeze', level: 3, color: '#0ea5e9' };
    if (windSpeedKmH <= 28) return { label: 'Moderate Breeze', level: 4, color: '#3b82f6' };
    if (windSpeedKmH <= 38) return { label: 'Fresh Breeze', level: 5, color: '#f59e0b' };
    if (windSpeedKmH <= 49) return { label: 'Strong Breeze', level: 6, color: '#f97316' };
    if (windSpeedKmH <= 61) return { label: 'High Wind', level: 7, color: '#ef4444' };
    return { label: 'Gale / Storm', level: 8, color: '#dc2626' };
  }
}
