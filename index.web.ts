import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { registerRootComponent } from 'expo';

// In a phone browser the game owns every touch: no page scrolling, bouncing,
// pinch or double-tap zoom, text selection or long-press menus while you play.
function lockTouch() {
  const css = document.createElement('style');
  css.textContent = `
    html, body, #root { position: fixed; inset: 0; overflow: hidden; overscroll-behavior: none; }
    * { touch-action: manipulation; -webkit-user-select: none; user-select: none;
        -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }`;
  document.head.appendChild(css);
  const vp = document.querySelector('meta[name="viewport"]');
  vp?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
  const stop = (e: Event) => e.preventDefault();
  // menu lists still scroll; everywhere else a finger never moves the page
  const inScroller = (el: Element | null) => {
    for (; el && el !== document.body; el = el.parentElement) {
      const o = getComputedStyle(el);
      if (/(auto|scroll)/.test(o.overflowY + o.overflowX) && (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth)) return true;
    }
    return false;
  };
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1 || !inScroller(e.target as Element)) e.preventDefault();
  }, { passive: false });
  document.addEventListener('gesturestart', stop, { passive: false }); // iOS Safari pinch
  document.addEventListener('gesturechange', stop, { passive: false });
  document.addEventListener('dblclick', stop, { passive: false });
  document.addEventListener('contextmenu', stop);
}
lockTouch();

// On the web, Skia's CanvasKit (WebAssembly) must load before any drawing code runs.
// The path is relative so the build also works from a sub-folder.
LoadSkiaWeb({ locateFile: (file: string) => `./${file}` }).then(async () => {
  const App = (await import('./App')).default;
  registerRootComponent(App);
});
