import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { registerRootComponent } from 'expo';

// On the web, Skia's CanvasKit (WebAssembly) must load before any drawing code runs.
LoadSkiaWeb({ locateFile: (file: string) => `/${file}` }).then(async () => {
  const App = (await import('./App')).default;
  registerRootComponent(App);
});
