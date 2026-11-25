import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

let playerInstance = null;
let isAudioModeSet = false;

const PAGE_TURN_SOUND = require('../assets/page-turn.mp3');

/**
 * Configure audio mode once so page-turn sound can play cleanly
 */
async function ensureAudioMode() {
  if (isAudioModeSet) return;
  try {
    if (typeof setAudioModeAsync === 'function') {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldDuckAndroid: true,
        staysActiveInBackground: false,
      });
      isAudioModeSet = true;
    }
  } catch (err) {
    console.warn('[audioService] Failed to set audio mode:', err?.message || err);
  }
}

/**
 * Loads and caches the page-turn sound player instance
 */
function getPlayerInstance() {
  if (playerInstance) return playerInstance;
  try {
    ensureAudioMode().catch(() => {});
    if (typeof createAudioPlayer === 'function') {
      playerInstance = createAudioPlayer(PAGE_TURN_SOUND);
      if (playerInstance) {
        playerInstance.volume = 0.5;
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
 * Plays the crisp page turn sound using expo-audio.
 * Resets playhead with player.seekTo(0) followed by player.play()
 * so consecutive page turns play reliably.
 */
export async function playPageTurnSound() {
  try {
    const player = getPlayerInstance();
    if (!player) return;

    try {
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
 * Cleans up and releases the cached player instance on unmount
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
