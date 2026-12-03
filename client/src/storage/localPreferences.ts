import {
  MIN_NICKNAME_LENGTH,
  isValidArmStyle,
  isValidDrinkChoice,
  sanitizeNickname,
  type ArmStyle,
  type DrinkChoice
} from '../../../shared/protocol.js';

export interface AudioSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
}

export interface SavedProfile {
  nickname: string;
  armStyle: ArmStyle;
  drinkStyle: DrinkChoice;
}

export interface ResolvedSavedProfile extends SavedProfile {
  genderOverridden: boolean;
}

export const AUDIO_STORAGE_KEY = 'prettydecision.audio';
export const PROFILE_STORAGE_KEY = 'prettydecision.profile';
export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  sfxEnabled: true,
  musicEnabled: true
};

function getBrowserStorage(override?: Storage | null): Storage | null {
  if (override !== undefined) {
    return override;
  }
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadAudioSettings(storage?: Storage | null): AudioSettings {
  const store = getBrowserStorage(storage);
  if (!store) {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
  try {
    const raw = store.getItem(AUDIO_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_AUDIO_SETTINGS };
    }
    const parsed = JSON.parse(raw) as Partial<AudioSettings> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_AUDIO_SETTINGS };
    }
    return {
      sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : DEFAULT_AUDIO_SETTINGS.sfxEnabled,
      musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : DEFAULT_AUDIO_SETTINGS.musicEnabled
    };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

export function saveAudioSettings(settings: AudioSettings, storage?: Storage | null): void {
  const store = getBrowserStorage(storage);
  if (!store) {
    return;
  }
  try {
    store.setItem(
      AUDIO_STORAGE_KEY,
      JSON.stringify({
        sfxEnabled: Boolean(settings.sfxEnabled),
        musicEnabled: Boolean(settings.musicEnabled)
      })
    );
  } catch {
  }
}

export function loadSavedProfile(storage?: Storage | null): SavedProfile | null {
  const store = getBrowserStorage(storage);
  if (!store) {
    return null;
  }
  try {
    const raw = store.getItem(PROFILE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<SavedProfile> | null;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.nickname !== 'string') {
      return null;
    }
    const nickname = sanitizeNickname(parsed.nickname);
    if (nickname.length < MIN_NICKNAME_LENGTH || !isValidArmStyle(parsed.armStyle) || !isValidDrinkChoice(parsed.drinkStyle)) {
      return null;
    }
    return {
      nickname,
      armStyle: parsed.armStyle,
      drinkStyle: parsed.drinkStyle
    };
  } catch {
    return null;
  }
}

export function saveProfile(profile: SavedProfile, storage?: Storage | null): void {
  const store = getBrowserStorage(storage);
  if (!store) {
    return;
  }
  const nickname = sanitizeNickname(profile.nickname);
  if (nickname.length < MIN_NICKNAME_LENGTH || !isValidArmStyle(profile.armStyle) || !isValidDrinkChoice(profile.drinkStyle)) {
    return;
  }
  try {
    store.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({
        nickname,
        armStyle: profile.armStyle,
        drinkStyle: profile.drinkStyle
      })
    );
  } catch {
  }
}

export function updateSavedProfileDrinkStyle(drinkStyle: DrinkChoice, storage?: Storage | null): void {
  const existing = loadSavedProfile(storage);
  if (!existing || !isValidDrinkChoice(drinkStyle)) {
    return;
  }
  saveProfile({ ...existing, drinkStyle }, storage);
}

export function resolveSavedProfileEntry(
  profile: SavedProfile,
  lockedArm: ArmStyle | null
): ResolvedSavedProfile {
  if (lockedArm && lockedArm !== profile.armStyle) {
    return {
      nickname: profile.nickname,
      armStyle: lockedArm,
      drinkStyle: profile.drinkStyle,
      genderOverridden: true
    };
  }
  return {
    nickname: profile.nickname,
    armStyle: profile.armStyle,
    drinkStyle: profile.drinkStyle,
    genderOverridden: false
  };
}
