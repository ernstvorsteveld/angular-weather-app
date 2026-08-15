import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { WeatherService } from './services/weather.service';
import { SessionStore } from './store/session.store';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit, OnDestroy {
  readonly weatherService = inject(WeatherService);
  readonly sessionStore = inject(SessionStore);

  // Client identifier from Signal Store
  readonly clientId = this.sessionStore.clientId;
  readonly clientIdInput = signal<string>(this.sessionStore.clientId());
  readonly clientIdSavedNotice = signal<boolean>(false);

  readonly currentCity = signal<string>('Amsterdam');
  readonly searchInput = signal<string>('Amsterdam');
  readonly tempUnit = signal<'C' | 'F'>('C');
  readonly windUnit = signal<'km/h' | 'm/s' | 'mph'>('km/h');
  readonly autoRefresh = signal<boolean>(true);
  readonly refreshIntervalSec = 10;
  readonly countdown = signal<number>(this.refreshIntervalSec);

  readonly presetCities = [
    'Amsterdam',
    'Rotterdam',
    'Utrecht',
    'The Hague',
    'Groningen',
    'Eindhoven',
  ];

  // Computed values
  readonly weather = this.weatherService.weather;
  readonly isLoading = this.weatherService.loading;
  readonly error = this.weatherService.error;
  readonly history = this.weatherService.history;
  readonly sseConnected = this.weatherService.sseConnected;
  readonly subscribedCity = this.weatherService.subscribedCity;

  readonly displayTemperature = computed(() => {
    const w = this.weather();
    if (!w) return null;
    if (this.tempUnit() === 'F') {
      return ((w.temperature * 9) / 5 + 32).toFixed(1);
    }
    return w.temperature.toFixed(1);
  });

  readonly displayWindSpeed = computed(() => {
    const w = this.weather();
    if (!w) return null;
    const kmh = w.windSpeed;
    if (this.windUnit() === 'm/s') {
      return (kmh / 3.6).toFixed(1);
    }
    if (this.windUnit() === 'mph') {
      return (kmh * 0.621371).toFixed(1);
    }
    return kmh.toFixed(1);
  });

  readonly beaufortInfo = computed(() => {
    const w = this.weather();
    if (!w) return null;
    return this.weatherService.getBeaufortDescription(w.windSpeed);
  });

  readonly tempCategory = computed(() => {
    const w = this.weather();
    if (!w) return { label: 'Unknown', color: '#94a3b8' };
    const t = w.temperature;
    if (t < 0) return { label: 'Freezing', color: '#38bdf8' };
    if (t < 10) return { label: 'Cold', color: '#60a5fa' };
    if (t < 18) return { label: 'Cool', color: '#34d399' };
    if (t < 25) return { label: 'Pleasant & Mild', color: '#10b981' };
    if (t < 30) return { label: 'Warm', color: '#fbbf24' };
    return { label: 'Hot', color: '#f87171' };
  });

  private timerId: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.clientIdInput.set(this.sessionStore.clientId());
    this.loadCity(this.currentCity());
    this.startAutoRefreshTimer();
  }

  ngOnDestroy(): void {
    this.stopAutoRefreshTimer();
    this.weatherService.disconnectSse();
  }

  loadCity(city: string): void {
    this.fetchCurrentWeather();
    this.weatherService.subscribeToCitySse(city);
  }

  updateClientId(): void {
    const newId = this.clientIdInput().trim();
    if (newId) {
      this.sessionStore.setClientId(newId);
      this.clientIdSavedNotice.set(true);
      setTimeout(() => this.clientIdSavedNotice.set(false), 2500);
    }
  }

  generateNewClientId(): void {
    const generated = this.sessionStore.generateNewClientId();
    this.clientIdInput.set(generated);
    this.clientIdSavedNotice.set(true);
    setTimeout(() => this.clientIdSavedNotice.set(false), 2500);
  }

  fetchCurrentWeather(): void {
    this.weatherService.fetchWeather(this.currentCity()).subscribe({
      next: () => {
        this.countdown.set(this.refreshIntervalSec);
      },
      error: () => {},
    });
  }

  selectCity(city: string): void {
    this.currentCity.set(city);
    this.searchInput.set(city);
    this.loadCity(city);
  }

  onSearchSubmit(): void {
    const query = this.searchInput().trim();
    if (query) {
      this.currentCity.set(query);
      this.loadCity(query);
    }
  }

  toggleTempUnit(): void {
    this.tempUnit.update((u) => (u === 'C' ? 'F' : 'C'));
  }

  toggleWindUnit(): void {
    this.windUnit.update((u) => {
      if (u === 'km/h') return 'm/s';
      if (u === 'm/s') return 'mph';
      return 'km/h';
    });
  }

  toggleAutoRefresh(): void {
    this.autoRefresh.update((v) => !v);
    if (this.autoRefresh()) {
      this.countdown.set(this.refreshIntervalSec);
      this.startAutoRefreshTimer();
    } else {
      this.stopAutoRefreshTimer();
    }
  }

  private startAutoRefreshTimer(): void {
    this.stopAutoRefreshTimer();
    if (!this.autoRefresh()) return;

    this.timerId = setInterval(() => {
      const current = this.countdown();
      if (current <= 1) {
        this.countdown.set(this.refreshIntervalSec);
        this.fetchCurrentWeather();
      } else {
        this.countdown.set(current - 1);
      }
    }, 1000);
  }

  private stopAutoRefreshTimer(): void {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  formatTime(isoString: string | undefined): string {
    if (!isoString) return '--:--:--';
    const date = new Date(isoString);
    return date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
}
