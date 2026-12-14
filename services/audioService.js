import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

let playerInstance = null;
let isAudioModeConfigured = false;
let audioModePromise = null;

const PAGE_TURN_SOUND = require('../assets/page-turn.mp3');

const PAGE_TURN_AUDIO_MODE = {
  interruptionModeAndroid: 'mixWithOthers',
  interruptionMode: 'mixWithOthers',
  playsInSilentMode: false,
  shouldPlayInBackground: false,
};

/**
 * Configures expo-audio session mode so short page-turn effects overlay
 * quietly over background music without interrupting or ducking external apps.
 */
export async function ensureAudioMode(forceRefresh = false) {
  if (isAudioModeConfigured && !forceRefresh) {
    return true;
  }

  if (audioModePromise && !forceRefresh) {
    return audioModePromise;
  }

  audioModePromise = (async () => {
    try {
      if (typeof setAudioModeAsync === 'function') {
        await setAudioModeAsync(PAGE_TURN_AUDIO_MODE);
        isAudioModeConfigured = true;
        return true;
      }
      return false;
    } catch (err) {
      isAudioModeConfigured = false;
      console.warn('[audioService] Failed to configure audio mode:', err?.message || err);
      return false;
    } finally {
      audioModePromise = null;
    }
  })();

  return audioModePromise;
}

// Configure audio mode eagerly on module initialization (never throws)
try {
  ensureAudioMode().catch(() => {});
} catch {
  // Safe fallback if audio native module is unavailable
}

/**
 * Loads and caches the page-turn sound player instance at subtle 0.45 volume.
 */
function getPlayerInstance() {
  if (playerInstance) return playerInstance;
  try {
    ensureAudioMode().catch(() => {});
    if (typeof createAudioPlayer === 'function') {
      playerInstance = createAudioPlayer(PAGE_TURN_SOUND, {
        keepAudioSessionActive: false,
      });
      if (playerInstance) {
        playerInstance.volume = 0.45;
      }
      return playerInstance;
    }
    return null;
  } catch (err) {
    console.warn('[audioService] Failed to create audio player:', err?.message || err);
    return null;
  }
}

/**
 * Plays the subtle page-turn sound overlaid cleanly over any active background audio.
 * Ensures audio mode stays 'mixWithOthers', seeks to start, and plays at 0.45 volume.
 */
export async function playPageTurnSound() {
  try {
    await ensureAudioMode(true);

    const player = getPlayerInstance();
    if (!player) return;

    try {
      player.volume = 0.45;
      if (typeof player.seekTo === 'function') {
        player.seekTo(0);
      }
      if (typeof player.play === 'function') {
        player.play();
      }
    } catch (playErr) {
      console.warn('[audioService] Error during playback:', playErr?.message || playErr);
    }
  } catch (err) {
    console.warn('[audioService] Error playing page turn sound:', err?.message || err);
  }
}

/**
 * Cleans up and releases the cached player instance on unmount.
 */
export async function unloadPageTurnSound() {
  try {
    if (playerInstance) {
      if (typeof playerInstance.pause === 'function') {
        playerInstance.pause();
      }
      if (typeof playerInstance.release === 'function') {
        playerInstance.release();
      }
      playerInstance = null;
    }
  } catch (err) {
    console.warn('[audioService] Error unloading sound:', err?.message || err);
    playerInstance = null;
  }
}
