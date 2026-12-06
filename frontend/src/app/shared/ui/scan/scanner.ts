/**
 * Barcode reading from the camera. Uses the browser's own BarcodeDetector when
 * it has one (Android, macOS, ChromeOS) and otherwise a bundled ZXing
 * WebAssembly reader, served by the app itself (`/wasm/zxing_reader.wasm`) so
 * it also works on Windows, iPhone and offline. The fallback is loaded lazily:
 * it costs nothing until someone opens the camera.
 */

export interface DetectedCode {
  rawValue: string;
}

export interface CodeDetector {
  detect(source: HTMLVideoElement): Promise<DetectedCode[]>;
}

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'];

let detectorPromise: Promise<CodeDetector> | null = null;

interface NativeDetectorCtor {
  new (options: { formats: string[] }): CodeDetector;
  getSupportedFormats(): Promise<string[]>;
}

export function createDetector(): Promise<CodeDetector> {
  detectorPromise ??= (async () => {
    const native = (globalThis as unknown as { BarcodeDetector?: NativeDetectorCtor }).BarcodeDetector;
    if (native) {
      try {
        const supported = await native.getSupportedFormats();
        if (supported.includes('ean_13')) {
          return new native({ formats: FORMATS.filter((f) => supported.includes(f)) });
        }
      } catch {
        // fall through to the bundled reader
      }
    }
    const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
    prepareZXingModule({
      overrides: {
        locateFile: (path: string, prefix: string) =>
          path.endsWith('.wasm') ? new URL('wasm/' + path, document.baseURI).href : prefix + path,
      },
    });
    return new BarcodeDetector({ formats: FORMATS as never }) as unknown as CodeDetector;
  })();
  detectorPromise.catch(() => (detectorPromise = null));
  return detectorPromise;
}

/** Whether this device can open a camera at all (secure context + media devices). */
export function cameraAvailable(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

/** Short confirmation feedback: a beep and, on phones, a vibration. */
export function scanFeedback(ok = true): void {
  try {
    navigator.vibrate?.(ok ? 60 : [40, 60, 40]);
  } catch {
    /* not supported */
  }
  try {
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = ok ? 1320 : 300;
    gain.gain.value = 0.08;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.09 : 0.2));
    osc.onended = () => ctx.close();
  } catch {
    /* audio blocked */
  }
}
