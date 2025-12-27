
export const COLORS = {
  PRIMARY: '#8b5cf6', // Violet 500
  SECONDARY: '#ec4899', // Pink 500
  ACCENT: '#06b6d4', // Cyan 500
  BG_DARK: '#0f172a',
  BG_LIGHT: '#1e293b'
};

export const INITIAL_BLOCK_SIZE = 10;
export const BLOCK_HEIGHT = 2;
export const MOVE_AMOUNT = 12;
export const BASE_SPEED = 0.15;
export const SPEED_INCREMENT = 0.005;

export const MODE_CONFIGS = {
  '1v1 Live Battle': {
    targetHeight: 30,
    timeLimit: 0,
    description: "First to reach 30 blocks wins!"
  },
  'Survival': {
    targetHeight: 999,
    timeLimit: 0,
    description: "Keep stacking. One miss and you're out. Last one standing wins."
  },
  'Speed Stack': {
    targetHeight: 999,
    timeLimit: 60,
    description: "Stack as high as you can in 60 seconds!"
  }
};
