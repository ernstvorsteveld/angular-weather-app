import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { AppComponent } from './app.component';
import { WeatherService } from './services/weather.service';
import { SessionStore } from './store/session.store';
import { WeatherData } from './models/weather.model';

describe('AppComponent', () => {
  const mockWeatherData: WeatherData = {
    temperature: 21.5,
    temperatureUnit: '°C',
    windSpeed: 14.0,
    windSpeedUnit: 'km/h',
    timestamp: '2026-08-15T12:00:00.000Z',
    location: 'Amsterdam',
  };

  let mockWeatherService: jasmine.SpyObj<WeatherService>;

  beforeEach(async () => {
    mockWeatherService = jasmine.createSpyObj(
      'WeatherService',
      ['fetchWeather', 'getBeaufortDescription', 'subscribeToCitySse', 'disconnectSse'],
      {
        weather: () => mockWeatherData,
        loading: () => false,
        error: () => null,
        history: () => [mockWeatherData],
        lastFetchTime: () => new Date(),
        sseConnected: () => true,
        subscribedCity: () => 'Amsterdam',
      },
    );
    mockWeatherService.fetchWeather.and.returnValue(of(mockWeatherData));
    mockWeatherService.getBeaufortDescription.and.returnValue({
      label: 'Gentle Breeze',
      level: 3,
      color: '#0ea5e9',
    });

    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WeatherService, useValue: mockWeatherService },
        SessionStore,
      ],
    }).compileComponents();
  });

  it('should create the app and subscribe to city SSE', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
    expect(mockWeatherService.subscribeToCitySse).toHaveBeenCalledWith('Amsterdam');
  });

  it('should render brand title', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.brand-title')?.textContent).toContain(
      'Weather Scope',
    );
  });

  it('should render client identifier from signal store', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const store = TestBed.inject(SessionStore);
    store.setClientId('test-user-42');
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.active-id-code')?.textContent).toContain(
      'test-user-42',
    );
  });

  it('should render temperature reading', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.reading-value')?.textContent).toContain(
      '21.5',
    );
  });
});
