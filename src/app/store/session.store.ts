import { Injectable, signal, computed, effect } from '@angular/core';

const STORAGE_KEY = 'weather_app_client_id';

function generateRandomClientId(): string {
  const randomPart = Math.random().toString(36).substring(2, 8);
  return `client-${randomPart}`;
}

@Injectable({
  providedIn: 'root',
})
export class SessionStore {
  // Initialize from localStorage or generate a default random client ID
  private readonly initialClientId =
    (typeof window !== 'undefined' && localStorage.getItem(STORAGE_KEY)) ||
    generateRandomClientId();

  readonly clientId = signal<string>(this.initialClientId);

  readonly hasValidClientId = computed(() => {
    return this.clientId().trim().length > 0;
  });

  constructor() {
    // Automatically sync clientId changes with localStorage
    effect(() => {
      const currentId = this.clientId();
      if (typeof window !== 'undefined') {
        if (currentId.trim()) {
          localStorage.setItem(STORAGE_KEY, currentId.trim());
        } else {
          localStorage.removeItem(STORAGE_KEY);
        }
      }
    });
  }

  setClientId(newId: string): void {
    this.clientId.set(newId.trim());
  }

  generateNewClientId(): string {
    const newId = generateRandomClientId();
    this.setClientId(newId);
    return newId;
  }
}
