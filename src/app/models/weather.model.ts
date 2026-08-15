export interface WeatherData {
  temperature: number;
  temperatureUnit: string;
  windSpeed: number;
  windSpeedUnit: string;
  timestamp: string;
  location?: string;
}

export interface WeatherMetricCard {
  label: string;
  value: string | number;
  unit: string;
  description: string;
  icon: string;
}
