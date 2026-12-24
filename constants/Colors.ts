// Brand Colors - "The Training Log" (see DESIGN.md)
const BrandColors = {
  // Tint - the one interactive colour (buttons, links, header actions, selection).
  // Deep coral in light mode and brighter coral in dark so it passes 4.5:1 as text in both.
  primary: { light: '#C0283F', dark: '#FF7186' },
  // Accent - brand Effort Coral (PR tags, rest countdown, decorative fills; not body text in light mode)
  accent: { light: '#E94560', dark: '#E94560' },
  // Success - Done Mint (completed sets, progress)
  success: { light: '#06D6A0', dark: '#06D6A0' },
  // Warning - amber (stalls, over target)
  warning: { light: '#FF9500', dark: '#FF9F0A' },
  // Error - its own red, never the PR coral
  error: { light: '#D70015', dark: '#FF6B6B' },
};

// Fills that carry white text: fixed in both modes so contrast never depends on appearance
const Fills = {
  primary: '#C0283F', // white text 5.8:1
  destructive: '#CC2B2B', // white text 5.3:1
  // White text and icons on the two fills above only (5.3:1 or better), the same in both modes
  onFill: '#FFFFFF',
  // Navy ink for text on light fills where white fails: Done Mint, amber, teal (about 9:1 on mint)
  onLightFill: '#1A1A2E',
};

// Macro data colours that aren't system colours. Fat is teal, never purple, and passes 4.5:1 as text
const MacroColors = {
  fat: { light: '#0A7C8C', dark: '#40C8E0' },
  // Protein and carbs keep system blue and orange for rings; as text in light mode those are
  // 4.0:1 and 2.2:1, so text uses these deeper shades (5.8:1 and 5.5:1 on white). Dark passes as is
  proteinText: { light: '#0062CC', dark: '#0A84FF' },
  carbsText: { light: '#A85000', dark: '#FF9F0A' },
};

// iOS System Colors (kept for compatibility)
const SystemColors = {
  blue: { light: '#007AFF', dark: '#0A84FF' },
  green: { light: '#34C759', dark: '#30D158' },
  red: { light: '#FF3B30', dark: '#FF453A' },
  orange: { light: '#FF9500', dark: '#FF9F0A' },
  yellow: { light: '#FFCC00', dark: '#FFD60A' },
  teal: { light: '#5AC8FA', dark: '#64D2FF' },
  pink: { light: '#FF2D55', dark: '#FF375F' },
};

// Grayscale colors - refined for the new palette
const Grays = {
  gray: { light: '#8E8E93', dark: '#8E8E93' },
  gray2: { light: '#AEAEB2', dark: '#636366' },
  gray3: { light: '#C7C7CC', dark: '#48484A' },
  gray4: { light: '#D1D1D6', dark: '#3A3A3C' },
  gray5: { light: '#E5E5EA', dark: '#2C2C2E' },
  gray6: { light: '#F2F2F7', dark: '#1C1C1E' },
};

const Colors = {
  light: {
    // Base colors
    text: '#1A1A2E', // Deep navy for better contrast than pure black
    textSecondary: '#3C3C43',
    textTertiary: '#6C6C70',
    textQuaternary: '#8E8E93',

    // Backgrounds - softer off-white
    background: '#F8F9FA',
    backgroundSecondary: '#FFFFFF',
    backgroundTertiary: '#F2F2F7',

    // Surfaces
    card: '#FFFFFF',
    chartBar: '#53647C',
    chartBarText: '#FFFFFF',
    cardElevated: '#FFFFFF',
    groupedBackground: '#F8F9FA',

    // Borders & separators
    separator: '#E5E5EA',
    separatorOpaque: '#D1D1D6',
    border: '#E5E5EA',

    // Brand colors
    primary: BrandColors.primary.light,
    accent: BrandColors.accent.light,
    success: BrandColors.success.light,
    warning: BrandColors.warning.light,
    error: BrandColors.error.light,

    // iOS system colors (for compatibility)
    systemBlue: SystemColors.blue.light,
    systemGreen: SystemColors.green.light,
    systemRed: SystemColors.red.light,
    systemOrange: SystemColors.orange.light,
    systemYellow: SystemColors.yellow.light,
    systemTeal: SystemColors.teal.light,
    systemPink: SystemColors.pink.light,

    // Grays
    systemGray: Grays.gray.light,
    systemGray2: Grays.gray2.light,
    systemGray3: Grays.gray3.light,
    systemGray4: Grays.gray4.light,
    systemGray5: Grays.gray5.light,
    systemGray6: Grays.gray6.light,

    // Interactive - using accent color for CTAs
    tint: BrandColors.primary.light,
    link: BrandColors.primary.light,

    // Input
    inputBackground: '#FFFFFF',
    // 5.2:1 on white (system grey was 3.3:1)
    inputPlaceholder: '#6C6C70',
    inputBorder: '#E5E5EA',

    // Button states
    buttonPrimary: Fills.primary,
    buttonDestructive: Fills.destructive,
    textOnFill: Fills.onFill,
    textOnLightFill: Fills.onLightFill,
    macroFat: MacroColors.fat.light,
    macroProteinText: MacroColors.proteinText.light,
    macroCarbsText: MacroColors.carbsText.light,
    buttonPrimaryText: '#FFFFFF',
    buttonSecondary: '#F2F2F7',
    buttonSecondaryText: '#1A1A2E',
    buttonDisabled: '#E5E5EA',
    buttonDisabledText: '#AEAEB2',

    // Tab bar
    tabIconDefault: '#8E8E93',
    tabIconSelected: BrandColors.primary.light,

    // Fill colors (for tinted backgrounds)
    fillPrimary: '#E5E5EA',
    fillSecondary: '#EBEBF0',
    fillTertiary: '#F2F2F7',
    fillQuaternary: '#F7F7F9',

    // Text-safe status colours (≥4.5:1 on light surfaces); base colours stay for fills and icons
    successText: '#037A5C',
    warningText: '#9A5200',
    accentText: '#C0283F',

    // Semantic colors for workout app
    prBadge: BrandColors.success.light, // Personal record
    streakActive: '#FF9500', // Active streak flame
    completedSet: BrandColors.success.light,
    pendingSet: '#E5E5EA',
    restTimer: BrandColors.accent.light,
    // The rest countdown as text: deep coral, 5:1 on the rest row's fill
    restTimerText: '#C0283F',
    // Dims behind a bottom sheet / a full-screen moment: navy ink, never pure black
    scrim: 'rgba(15, 15, 20, 0.45)',
    scrimStrong: 'rgba(15, 15, 20, 0.75)',
    // Toast: a navy bar with white text (17:1) and a light coral action (6.9:1)
    toastBackground: '#1A1A2E',
    toastText: '#FFFFFF',
    toastAction: '#FF7A8F',
    toastBorder: 'transparent',
  },
  dark: {
    // Base colors
    text: '#FFFFFF',
    textSecondary: '#EBEBF5',
    textTertiary: '#B6B6C3',
    textQuaternary: 'rgba(235, 235, 245, 0.3)',

    // Backgrounds - near black with slight blue tint
    background: '#0F0F14',
    backgroundSecondary: '#1A1A24',
    backgroundTertiary: '#252530',

    // Surfaces - elevated cards
    card: '#1A1A24',
    chartBar: '#99AAC3',
    chartBarText: '#101420',
    cardElevated: '#252530',
    groupedBackground: '#0F0F14',

    // Borders & separators
    separator: 'rgba(84, 84, 88, 0.6)',
    separatorOpaque: '#38383A',
    border: '#38383A',

    // Brand colors
    primary: BrandColors.primary.dark,
    accent: BrandColors.accent.dark,
    success: BrandColors.success.dark,
    warning: BrandColors.warning.dark,
    error: BrandColors.error.dark,

    // iOS system colors (for compatibility)
    systemBlue: SystemColors.blue.dark,
    systemGreen: SystemColors.green.dark,
    systemRed: SystemColors.red.dark,
    systemOrange: SystemColors.orange.dark,
    systemYellow: SystemColors.yellow.dark,
    systemTeal: SystemColors.teal.dark,
    systemPink: SystemColors.pink.dark,

    // Grays
    systemGray: Grays.gray.dark,
    systemGray2: Grays.gray2.dark,
    systemGray3: Grays.gray3.dark,
    systemGray4: Grays.gray4.dark,
    systemGray5: Grays.gray5.dark,
    systemGray6: Grays.gray6.dark,

    // Interactive
    tint: BrandColors.primary.dark,
    link: BrandColors.primary.dark,

    // Input
    inputBackground: 'rgba(118, 118, 128, 0.24)',
    inputPlaceholder: '#ABABBA',
    inputBorder: '#38383A',

    // Button states
    buttonPrimary: Fills.primary,
    buttonDestructive: Fills.destructive,
    textOnFill: Fills.onFill,
    textOnLightFill: Fills.onLightFill,
    macroFat: MacroColors.fat.dark,
    macroProteinText: MacroColors.proteinText.dark,
    macroCarbsText: MacroColors.carbsText.dark,
    buttonPrimaryText: '#FFFFFF',
    buttonSecondary: '#252530',
    buttonSecondaryText: '#FFFFFF',
    buttonDisabled: 'rgba(235, 235, 245, 0.3)',
    buttonDisabledText: 'rgba(235, 235, 245, 0.3)',

    // Tab bar
    tabIconDefault: '#8E8E93',
    tabIconSelected: BrandColors.primary.dark,

    // Fill colors (for tinted backgrounds)
    fillPrimary: 'rgba(120, 120, 128, 0.32)',
    fillSecondary: 'rgba(120, 120, 128, 0.28)',
    fillTertiary: 'rgba(118, 118, 128, 0.24)',
    fillQuaternary: 'rgba(120, 120, 128, 0.16)',

    // Text-safe status colours (base colours already pass on dark surfaces)
    successText: BrandColors.success.dark,
    warningText: BrandColors.warning.dark,
    accentText: BrandColors.accent.dark,

    // Semantic colors for workout app
    prBadge: BrandColors.success.dark,
    streakActive: '#FFD60A',
    completedSet: BrandColors.success.dark,
    pendingSet: '#38383A',
    restTimer: BrandColors.accent.dark,
    // Brand coral is only 3.4:1 on the dark rest row; this lighter coral is about 5:1
    restTimerText: '#FF7A8F',
    scrim: 'rgba(0, 0, 0, 0.5)',
    scrimStrong: 'rgba(0, 0, 0, 0.75)',
    // Toast: an elevated grey bar (white 13.9:1, action 5.6:1) with a hairline, since the bar is
    // close to the dark background
    toastBackground: '#2C2C2E',
    toastText: '#FFFFFF',
    toastAction: '#FF7A8F',
    toastBorder: '#48484A',
  },
};

export type ColorScheme = keyof typeof Colors;
export type ColorKey = keyof typeof Colors.light;

export default Colors;
