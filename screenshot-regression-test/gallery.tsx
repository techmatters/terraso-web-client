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

// Gallery entry point for the screenshot regression test suite.
//
// Exposes `window.mount({ story, props })` / `window.unmount()`, resolving
// stories by id (`<file-base>/<ExportName>`, e.g. `landscape-view/View`).
// See screenshot-regression-test/README.md.

import { Component, ComponentType, ReactNode } from 'react';
import { clearApiFixtures } from './fixtures/api';
import { clearMapRegistry, installMapRegistry } from './fixtures/mapRegistry';
import { createRoot, Root } from 'react-dom/client';

import mapboxgl from 'terraso-web-client/gis/mapbox';

// Self-hosted fonts: no network at capture time.
import '@fontsource/lato/400.css';
import '@fontsource/lato/700.css';
import 'terraso-web-client/index.css';

// ------------------------------------------------------- determinism

// Animations/transitions/carets/scrollbars are the usual "same commit, one
// pixel different" suspects. The style is injected at module load, before the
// first story renders, and uses !important because app styles land later.
const DETERMINISM_CSS = `
*, *::before, *::after {
  animation: none !important;
  transition: none !important;
  caret-color: transparent !important;
}
html {
  scrollbar-width: none !important;
  color-scheme: light !important;
}
html ::-webkit-scrollbar,
body ::-webkit-scrollbar {
  display: none !important;
  width: 0 !important;
  height: 0 !important;
}
::selection {
  background: transparent !important;
  color: inherit !important;
}
`;

const determinismStyle = document.createElement('style');
determinismStyle.dataset.screenshotRegressionTestDeterminism = '';
determinismStyle.textContent = DETERMINISM_CSS;
document.head.appendChild(determinismStyle);
document.documentElement.style.setProperty('color-scheme', 'light');

// `EVENTS_URL` is an accessor on mapbox's config object, so plain assignment
// throws in ESM (strict mode). Overriding it disables telemetry *and* the
// map-sessions auth request, which otherwise wipes the WebGL canvas on a 401.
if (mapboxgl.config.EVENTS_URL) {
  try {
    mapboxgl.config.EVENTS_URL = '';
  } catch {
    // accessor-only property, fall through
  }
}
if (mapboxgl.config.EVENTS_URL) {
  Object.defineProperty(mapboxgl.config, 'EVENTS_URL', {
    value: '',
    configurable: true,
    writable: true,
  });
}

// Register every mapbox map the stories create. Stories that render `<Map>`
// directly cannot include `<MapReady>`, so `shot()` waits on this instead.
installMapRegistry();

type MountRequest = {
  story: string;
  props?: Record<string, unknown>;
};

// ---------------------------------------------------------------- stories

const storyModules = import.meta.glob<Record<string, unknown>>(
  './stories/*.story.tsx',
  { eager: true }
);

const registry = new Map<string, ComponentType>();

Object.entries(storyModules).forEach(([path, module]) => {
  const base = path.replace(/^\.\/stories\//, '').replace(/\.story\.tsx$/, '');
  Object.entries(module).forEach(([exportName, value]) => {
    if (typeof value === 'function') {
      registry.set(`${base}/${exportName}`, value as ComponentType);
    }
  });
});

// ---------------------------------------------------------- error capture

const errors: unknown[] = [];

const recordError = (error: unknown) => {
  errors.push(error);
};

window.addEventListener('error', event => {
  recordError(event.error ?? event.message);
});
window.addEventListener('unhandledrejection', event => {
  recordError(event.reason);
});

class VisualErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    recordError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// ------------------------------------------------------------ mount/unmount

const nextFrame = () =>
  new Promise<void>(resolve => {
    requestAnimationFrame(() => resolve());
  });

let root: Root | null = null;

const mount = async ({ story, props }: MountRequest) => {
  // No fixture leaks between stories, even when a story sets fixtures at
  // module scope or a previous mount failed midway.
  clearApiFixtures();

  const Story = registry.get(story);

  if (!Story) {
    throw new Error(
      `[screenshot-regression-test] Unknown story "${story}". Available stories: ` +
        `${[...registry.keys()].sort().join(', ') || '(none)'}`
    );
  }

  const container = document.getElementById('root');
  if (!container) {
    throw new Error('[screenshot-regression-test] gallery is missing #root');
  }

  errors.length = 0;
  delete document.documentElement.dataset.screenshotRegressionTestReady;

  root?.unmount();
  clearMapRegistry();
  root = createRoot(container);
  root.render(
    <VisualErrorBoundary>
      <Story {...props} />
    </VisualErrorBoundary>
  );

  // Let React commit, effects run, and mapbox issue its first requests.
  await nextFrame();
  await nextFrame();

  if (errors.length > 0) {
    const [first] = errors;
    throw first instanceof Error ? first : new Error(String(first));
  }
};

const unmount = () => {
  root?.unmount();
  root = null;
  clearMapRegistry();
  delete document.documentElement.dataset.screenshotRegressionTestReady;
};

declare global {
  interface Window {
    mount: (request: MountRequest) => Promise<void>;
    unmount: () => void;
    screenshotRegressionTestStories: string[];
  }
}

window.mount = mount;
window.unmount = unmount;
window.screenshotRegressionTestStories = [...registry.keys()].sort();
