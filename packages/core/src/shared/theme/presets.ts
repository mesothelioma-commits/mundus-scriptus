import type { Theme } from './tokens.js';

/**
 * Built-in themes. Read-only: users duplicate one to customize it.
 * Each preset only lists what differs from the defaults for its mode.
 */
export const PRESET_THEMES: Theme[] = [
  // Light
  { id: 'atlas', name: 'Atlas', mode: 'light', builtIn: true, tokens: {} },
  {
    id: 'parchment',
    name: 'Parchment',
    mode: 'light',
    builtIn: true,
    tokens: {
      bg: '#efe8da',
      surface: '#f8f3e8',
      raised: '#fffbf2',
      panel: '#e5dcc9',
      ink: '#2b2118',
      muted: '#655849',
      line: '#d8ccb4',
      'line-strong': '#8c7c5f',
      accent: '#7b3f2a',
      'accent-hover': '#66331f',
      'on-accent': '#fbf6ee',
      detect: '#9a7a1c',
      focus: '#7b3f2a',
      'radius-card': '0.375rem',
      'radius-panel': '0.5rem',
    },
  },
  {
    id: 'clean-slate',
    name: 'Clean slate',
    mode: 'light',
    builtIn: true,
    tokens: {
      bg: '#f6f7f9',
      surface: '#ffffff',
      raised: '#ffffff',
      panel: '#eceef2',
      ink: '#1a1d24',
      muted: '#5f6673',
      line: '#dde1e7',
      'line-strong': '#848d9b',
      accent: '#3557b7',
      'accent-hover': '#2a4799',
      'on-accent': '#ffffff',
      detect: '#c08a17',
      focus: '#3557b7',
      'font-heading': "'Schibsted Grotesk Variable', system-ui, sans-serif",
    },
  },

  // Dark
  { id: 'night-chart', name: 'Night chart', mode: 'dark', builtIn: true, tokens: {} },
  {
    id: 'ember',
    name: 'Ember',
    mode: 'dark',
    builtIn: true,
    tokens: {
      bg: '#1c1714',
      surface: '#241e1a',
      raised: '#2d2520',
      panel: '#161210',
      ink: '#ece2d4',
      muted: '#a8998a',
      line: '#3a302a',
      'line-strong': '#86705f',
      accent: '#e0a15e',
      'accent-hover': '#ebb57a',
      'on-accent': '#1c1410',
      detect: '#c9b26a',
      focus: '#ebb57a',
    },
  },
  {
    id: 'deep-forest',
    name: 'Deep forest',
    mode: 'dark',
    builtIn: true,
    tokens: {
      bg: '#121a16',
      surface: '#18231d',
      raised: '#1f2c25',
      panel: '#0d1410',
      ink: '#dfe6dc',
      muted: '#93a296',
      line: '#26352c',
      'line-strong': '#5d7a68',
      accent: '#9cc77a',
      'accent-hover': '#b0d692',
      'on-accent': '#0f170f',
      detect: '#d8bf6a',
      focus: '#b0d692',
    },
  },
];

export const DEFAULT_LIGHT_THEME = 'atlas';
export const DEFAULT_DARK_THEME = 'night-chart';
