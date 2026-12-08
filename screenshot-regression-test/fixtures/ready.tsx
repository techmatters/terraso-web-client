/*
 * Copyright © 2021-2023 Technology Matters
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program. If not, see https://www.gnu.org/licenses/.
 */

// Shared readiness helpers. A story signals "the pixels are final" by letting
// `useVisualReady` set `document.documentElement.dataset.screenshotRegressionTestReady`; `shot()`
// waits for that flag before capturing.

import { useEffect } from 'react';
import { AppState, useSelector } from 'terraso-web-client/terrasoApi/store';

import { useMap } from 'terraso-web-client/gis/components/Map';

const nextFrame = () =>
  new Promise<void>(resolve => {
    requestAnimationFrame(() => resolve());
  });

const waitTwoFrames = async () => {
  await nextFrame();
  await nextFrame();
};

/**
 * Marks the gallery ready once `ready` is true, after fonts and two animation
 * frames. Use for stories whose data/render is synchronous.
 */
export const useVisualReady = (ready = true) => {
  useEffect(() => {
    if (!ready) {
      return undefined;
    }

    let cancelled = false;

    document.fonts.ready
      .then(waitTwoFrames)
      .then(() => {
        if (!cancelled) {
          document.documentElement.dataset.screenshotRegressionTestReady =
            'true';
        }
      })
      .catch(() => {
        if (!cancelled) {
          document.documentElement.dataset.screenshotRegressionTestReady =
            'true';
        }
      });

    return () => {
      cancelled = true;
      delete document.documentElement.dataset.screenshotRegressionTestReady;
    };
  }, [ready]);
};

const MAP_READY_TIMEOUT = 20_000;

type MapLike = {
  loaded: () => boolean;
  areTilesLoaded: () => boolean;
  isStyleLoaded: () => boolean;
  getStyle: () => { sources?: Record<string, unknown> } | undefined;
  isSourceLoaded: (id: string) => boolean;
  triggerRepaint: () => void;
  on: (event: 'idle', listener: () => void) => void;
  off: (event: 'idle', listener: () => void) => void;
};

/**
 * Rendered inside `<Map>`: calls `onReady` when mapbox has loaded its style,
 * sources and tiles, with a 20s cap so a loading-state bug fails a screenshot
 * instead of hanging the test.
 */
export const MapReady = ({
  onReady,
  timeout = MAP_READY_TIMEOUT,
}: {
  onReady: () => void;
  timeout?: number;
}) => {
  const { map } = useMap() as { map: MapLike | null };

  useEffect(() => {
    if (!map) {
      return undefined;
    }

    let finished = false;
    let attempts = 0;

    const signal = () => {
      if (finished) {
        return;
      }
      finished = true;
      onReady();
    };

    const isReady = () => {
      try {
        const sources = Object.keys(map.getStyle()?.sources ?? {});
        const sourcesLoaded = sources.every(id => map.isSourceLoaded(id));
        return (
          map.isStyleLoaded() &&
          map.loaded() &&
          map.areTilesLoaded() &&
          sourcesLoaded
        );
      } catch {
        return false;
      }
    };

    const onIdle = () => {
      if (finished) {
        return;
      }
      if (isReady()) {
        signal();
        return;
      }
      attempts += 1;
      if (attempts > 300) {
        signal();
        return;
      }
      map.triggerRepaint();
    };

    map.on('idle', onIdle);
    // 'idle' may have fired before this effect ran.
    onIdle();
    const timer = window.setTimeout(signal, timeout);

    return () => {
      finished = true;
      window.clearTimeout(timer);
      map.off('idle', onIdle);
    };
  }, [map, onReady, timeout]);

  return null;
};

/**
 * Signals ready as soon as `selector(state)` is truthy. Use for pages that
 * fetch through redux thunks (the gallery's API fixtures resolve asynchronously).
 */
export const useSelectorReady = (selector: (state: AppState) => unknown) => {
  const ready = useSelector((state: AppState) => Boolean(selector(state)));
  useVisualReady(ready);
  return ready;
};
