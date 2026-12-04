/// <reference types="vite-plugin-pwa/client" />
/// <reference types="vite-plugin-pwa/react" />

declare module 'bwip-js' {
  export interface ToBufferOptions {
    bcid: string;
    text: string;
    scale?: number;
    height?: number;
    includetext?: boolean;
    textxalign?: string;
    backgroundcolor?: string;
    [key: string]: any;
  }
  export function toBuffer(opts: ToBufferOptions): Promise<Buffer>;
  export function toSVG(opts: ToBufferOptions): string;
  const bwipjs: {
    toBuffer(opts: ToBufferOptions): Promise<Buffer>;
    toSVG(opts: ToBufferOptions): string;
  };
  export default bwipjs;
}

// Fichier livré avec l'application par Vite (lecteur code-barres WebAssembly).
declare module '*.wasm?url' {
  const url: string;
  export default url;
}

// Injectés au build par vite.config.ts (version affichée dans Réglages).
declare const __APP_COMMIT__: string;
declare const __PONT_APK__: boolean;
declare const __APP_BUILT_AT__: string;
