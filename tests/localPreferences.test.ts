import { afterEach, describe, expect, it } from 'bun:test';
import {
  DEFAULT_AUDIO_SETTINGS,
  loadAudioSettings,
  loadSavedProfile,
  resolveSavedProfileEntry,
  saveAudioSettings,
  saveProfile,
  updateSavedProfileDrinkStyle
} from '../client/src/storage/localPreferences.js';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    }
  };
}

describe('localPreferences', () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;

  afterEach(() => {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  });

  it('defaults audio settings to enabled and persists toggles in localStorage', () => {
    const storage = createMemoryStorage();
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);

    saveAudioSettings({ sfxEnabled: false, musicEnabled: true }, storage);
    expect(loadAudioSettings(storage)).toEqual({ sfxEnabled: false, musicEnabled: true });

    saveAudioSettings({ sfxEnabled: false, musicEnabled: false }, storage);
    expect(loadAudioSettings(storage)).toEqual({ sfxEnabled: false, musicEnabled: false });

    storage.setItem('prettydecision.audio', '{broken-json');
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
  });

  it('saves, loads, validates, and updates profile drinkStyle in localStorage', () => {
    const storage = createMemoryStorage();
    expect(loadSavedProfile(storage)).toBeNull();

    saveProfile({ nickname: '  Luna  ', armStyle: 'female', drinkStyle: 'mate' }, storage);
    expect(loadSavedProfile(storage)).toEqual({
      nickname: 'Luna',
      armStyle: 'female',
      drinkStyle: 'mate'
    });

    updateSavedProfileDrinkStyle('coffee', storage);
    expect(loadSavedProfile(storage)).toEqual({
      nickname: 'Luna',
      armStyle: 'female',
      drinkStyle: 'coffee'
    });

    storage.setItem('prettydecision.profile', JSON.stringify({ nickname: 'A', armStyle: 'female', drinkStyle: 'mate' }));
    expect(loadSavedProfile(storage)).toBeNull();
  });

  it('resolves saved profile gender conflict cleanly when the other player already took it', () => {
    const profile = { nickname: 'Luna', armStyle: 'female' as const, drinkStyle: 'mate' as const };
    expect(resolveSavedProfileEntry(profile, null)).toEqual({
      nickname: 'Luna',
      armStyle: 'female',
      drinkStyle: 'mate',
      genderOverridden: false
    });
    expect(resolveSavedProfileEntry(profile, 'male')).toEqual({
      nickname: 'Luna',
      armStyle: 'male',
      drinkStyle: 'mate',
      genderOverridden: true
    });
  });
});
