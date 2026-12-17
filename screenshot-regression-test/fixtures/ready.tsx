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
// `useVisualReady` set `document.documentElement.dataset.screenshotRegressionTestReady`;
// `shot()` waits for that flag before capturing.

import { useEffect } from 'react';
import { AppState, useSelector } from 'terraso-web-client/terrasoApi/store';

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

/**
 * Signals ready as soon as `selector(state)` is truthy. Use for pages that
 * fetch through redux thunks (the gallery's API fixtures resolve asynchronously).
 */
export const useSelectorReady = (selector: (state: AppState) => unknown) => {
  const ready = useSelector((state: AppState) => Boolean(selector(state)));
  useVisualReady(ready);
  return ready;
};
