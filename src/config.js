export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ?? 'http://localhost:3001';

export const COLORS = [
  '#2b2b2b', // Charcoal black
  '#7f8c8d', // Slate grey
  '#ffffff', // Chalk white
  '#d64545', // Crayon red
  '#e67e22', // Orange
  '#f1c40f', // Sun yellow
  '#27ae60', // Meadow green
  '#16a085', // Teal
  '#2980b9', // Sky blue
  '#8e44ad', // Grape purple
  '#e84393', // Rose pink
  '#8d6e63', // Warm brown
  '#4e342e', // Deep bark
];

export const BRUSH_SIZES = [3, 6, 12, 20, 32];

export const TOOLS = [
  { id: 'draw', label: 'Crayon', hint: 'B', icon: '🖍' },
  { id: 'marker', label: 'Marker', hint: 'M', icon: '🖊' },
  { id: 'fill', label: 'Fill', hint: 'F', icon: '🪣' },
  { id: 'erase', label: 'Eraser', hint: 'E', icon: '◻' },
];
