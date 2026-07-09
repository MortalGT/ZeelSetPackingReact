/// <reference types="vite/client" />

// xlsx-js-style ships without full TypeScript types; it is API-compatible
// with SheetJS, so re-use the xlsx typings.
declare module 'xlsx-js-style' {
  export * from 'xlsx';
}
