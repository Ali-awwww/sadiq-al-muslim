import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetMediaSessionPositionThrottle,
  clearMediaSession,
  isMediaSessionSupported,
  setMediaSessionHandlers,
  setMediaSessionMetadata,
  setMediaSessionPlaybackState,
  updateMediaSessionPosition,
} from '../src/lib/mediaSession';

function installMockSession() {
  const handlers = new Map<string, ((details?: never) => void) | null>();
  const session = {
    metadata: null as unknown,
    playbackState: 'none',
    setActionHandler: vi.fn(
      (action: string, handler: ((details?: never) => void) | null) => {
        handlers.set(action, handler);
      }
    ),
    setPositionState: vi.fn(),
  };
  class FakeMediaMetadata {
    title: string;
    artist: string;
    album: string;
    constructor(init: { title: string; artist: string; album: string }) {
      this.title = init.title;
      this.artist = init.artist;
      this.album = init.album;
    }
  }
  vi.stubGlobal('navigator', { mediaSession: session });
  vi.stubGlobal('MediaMetadata', FakeMediaMetadata);
  return { session, handlers };
}

describe('158 - MediaSession (lock-screen / notification controls)', () => {
  beforeEach(() => {
    __resetMediaSessionPositionThrottle();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is a silent no-op where MediaSession is unsupported (no navigator)', () => {
    vi.stubGlobal('navigator', undefined);
    expect(isMediaSessionSupported()).toBe(false);
    expect(() => {
      setMediaSessionMetadata({ title: 'سورة البقرة', artist: 'المنشاوي', album: 'صديق المسلم' });
      setMediaSessionHandlers({
        onPlay: () => {},
        onPause: () => {},
        onPreviousTrack: () => {},
        onNextTrack: () => {},
        onSeekTo: () => {},
      });
      setMediaSessionPlaybackState('playing');
      updateMediaSessionPosition({ durationSeconds: 100, positionSeconds: 10, playbackRate: 1 });
      clearMediaSession();
    }).not.toThrow();
  });

  it('sets surah + reciter metadata and registers all five actions', () => {
    const { session, handlers } = installMockSession();
    expect(isMediaSessionSupported()).toBe(true);

    const onPlay = vi.fn();
    const onPause = vi.fn();
    const onPreviousTrack = vi.fn();
    const onNextTrack = vi.fn();
    const onSeekTo = vi.fn();
    setMediaSessionMetadata({
      title: 'سورة البقرة',
      artist: 'المنشاوي',
      album: 'صديق المسلم',
    });
    setMediaSessionHandlers({ onPlay, onPause, onPreviousTrack, onNextTrack, onSeekTo });

    expect(session.metadata).toMatchObject({
      title: 'سورة البقرة',
      artist: 'المنشاوي',
      album: 'صديق المسلم',
    });
    for (const action of ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto']) {
      expect(session.setActionHandler).toHaveBeenCalledWith(
        action,
        expect.any(Function)
      );
    }

    handlers.get('play')?.();
    expect(onPlay).toHaveBeenCalledTimes(1);
    handlers.get('pause')?.();
    expect(onPause).toHaveBeenCalledTimes(1);
    handlers.get('previoustrack')?.();
    expect(onPreviousTrack).toHaveBeenCalledTimes(1);
    handlers.get('nexttrack')?.();
    expect(onNextTrack).toHaveBeenCalledTimes(1);
    handlers.get('seekto')?.({ seekTime: 42 } as never);
    expect(onSeekTo).toHaveBeenCalledWith(42);

    setMediaSessionPlaybackState('playing');
    expect(session.playbackState).toBe('playing');
  });

  it('updates the position bar, throttled to changes >= 1s', () => {
    const { session } = installMockSession();

    updateMediaSessionPosition({ durationSeconds: 300, positionSeconds: 10, playbackRate: 1 });
    expect(session.setPositionState).toHaveBeenCalledTimes(1);
    expect(session.setPositionState).toHaveBeenCalledWith({
      duration: 300,
      position: 10,
      playbackRate: 1,
    });

    // +0.5s: throttled away.
    updateMediaSessionPosition({ durationSeconds: 300, positionSeconds: 10.5, playbackRate: 1 });
    expect(session.setPositionState).toHaveBeenCalledTimes(1);

    // +2s: sent.
    updateMediaSessionPosition({ durationSeconds: 300, positionSeconds: 12, playbackRate: 1 });
    expect(session.setPositionState).toHaveBeenCalledTimes(2);

    // No duration: never sent.
    updateMediaSessionPosition({ durationSeconds: 0, positionSeconds: 0, playbackRate: 1 });
    expect(session.setPositionState).toHaveBeenCalledTimes(2);
  });

  it('clearMediaSession removes metadata, handlers and playback state', () => {
    const { session, handlers } = installMockSession();
    setMediaSessionMetadata({ title: 'سورة البقرة', artist: 'المنشاوي', album: 'صديق المسلم' });
    setMediaSessionPlaybackState('playing');
    clearMediaSession();
    expect(session.metadata).toBeNull();
    expect(session.playbackState).toBe('none');
    for (const action of ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto']) {
      expect(handlers.get(action)).toBeNull();
    }
  });
});
