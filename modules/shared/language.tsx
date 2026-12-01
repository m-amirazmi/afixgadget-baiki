"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

const translations = {
  en: {
    operations: "OPERATIONS",
    management: "MANAGEMENT",
    posCheckout: "POS Checkout",
    repairIntake: "Repair Intake",
    repairWorkbench: "Repair Workbench",
    stockCatalog: "Stock & Catalog",
    staffPins: "Staff & PINs",
    shopSettings: "Shop Settings",
    closeMenu: "Close menu",
    openMenu: "Open menu",
    collapseMenu: "Collapse menu",
    expandMenu: "Expand menu",
    counterSystem: "COUNTER SYSTEM • BAIKI POS",
    branch: "BRANCH",
    staff: "STAFF",
    headOffice: "HQ",
    lockCounter: "LOCK COUNTER",
    switchUser: "Switch user",
    endSession: "End session",
    sessionActionFailed: "Unable to update the terminal session. Try again.",
    unlocking: "VERIFYING PIN...",
    continueWithPin: "Enter your 4-digit PIN to continue.",
    pinVerificationFailed: "Unable to verify your PIN. Try again.",
    language: "LANGUAGE",
    appearance: "APPEARANCE",
    darkMode: "DARK",
    lightMode: "LIGHT",
    baikiPosSystem: "BAIKI POS SYSTEM",
    terminalActive: "TERMINAL ACTIVE",
    activationRequired: "ACTIVATION REQUIRED",
    counterService: "COUNTER & REPAIR SYSTEM",
    counterLoginHeading: "COUNTER PIN & STORE MANAGEMENT",
    terminalVerifiedPrompt:
      "Terminal verified. Enter your 4-digit staff PIN to start your counter shift.",
    newTerminalPrompt:
      "New terminal detected. Sign in with an Owner or Outlet Manager account to activate it.",
    terminalStatus: "TERMINAL STATUS",
    currentBranch: "CURRENT BRANCH",
    branchNotSelected: "NOT SELECTED",
    registeredBranches: "REGISTERED BRANCHES",
    keyboardHint: "KEYBOARD: [0-9] • [BACKSPACE] • [ESC]",
    staffPin: "STAFF PIN",
    ownerManager: "OWNER / MANAGER",
    loginMethod: "Sign-in method",
    chooseBranch: "Choose a branch",
    change: "CHANGE",
    close: "CLOSE",
    pinTabLabel: "Counter staff PIN",
    emailTabLabel: "Owner or manager sign-in",
    activateTerminalPrompt:
      "Activate the terminal in the Owner / Manager tab first.",
    verifyingPin: "VERIFYING PIN...",
    invalidPin: "Invalid PIN.",
    pinRateLimited: "Too many failed PIN attempts.",
    invalidPinFormat: "Enter a valid 4-digit PIN.",
    clear: "CLEAR",
    deleteDigit: "Delete one digit",
    emailLoginTitle: "OWNER / MANAGER SIGN-IN",
    emailLoginDescription:
      "Enter your management email and password to activate this counter.",
    emailAddress: "EMAIL ADDRESS",
    password: "PASSWORD",
    signingIn: "SIGNING IN...",
    signInActivate: "SIGN IN & ACTIVATE COUNTER",
    terminalNotActivated:
      "Terminal is not activated. Sign in using the Owner / Manager tab first.",
    counterPinDescription: "Enter your 4-digit PIN to open the POS session.",
    tryAgainIn: "Try again in",
    counterShellReady: "COUNTER SYSTEM READY",
    posCheckoutFor: "POS CHECKOUT",
    signedInAs: "Signed in as",
    posComingSoon:
      "The full POS checkout workflow is the next counter feature to build.",
    workInProgress: "WORK IN PROGRESS",
    workInProgressDescription:
      "This section is not available yet. Its features are still being built.",
    defaultShopName: "AFIX GADGET",
  },
  ms: {
    operations: "OPERASI",
    management: "PENGURUSAN",
    posCheckout: "Daftar Jualan POS",
    repairIntake: "Terima Baiki",
    repairWorkbench: "Meja Kerja Baiki",
    stockCatalog: "Stok & Katalog",
    staffPins: "Staf & PIN",
    shopSettings: "Tetapan Kedai",
    closeMenu: "Tutup menu",
    openMenu: "Buka menu",
    collapseMenu: "Kecilkan menu",
    expandMenu: "Besarkan menu",
    counterSystem: "SISTEM KAUNTER • BAIKI POS",
    branch: "CAWANGAN",
    staff: "STAF",
    headOffice: "HQ",
    lockCounter: "KUNCI KAUNTER",
    switchUser: "Tukar pengguna",
    endSession: "Tamatkan sesi",
    sessionActionFailed: "Tidak dapat mengemas kini sesi terminal. Cuba lagi.",
    unlocking: "MENGESAHKAN PIN...",
    continueWithPin: "Masukkan PIN 4 digit anda untuk meneruskan.",
    pinVerificationFailed: "Tidak dapat mengesahkan PIN. Cuba lagi.",
    language: "BAHASA",
    appearance: "PENAMPILAN",
    darkMode: "GELAP",
    lightMode: "CERAH",
    baikiPosSystem: "SISTEM POS BAIKI",
    terminalActive: "TERMINAL AKTIF",
    activationRequired: "PENGAKTIFAN DIPERLUKAN",
    counterService: "SISTEM KAUNTER & BAIKI",
    counterLoginHeading: "PIN KAUNTER & PENGURUSAN KEDAI",
    terminalVerifiedPrompt:
      "Terminal telah disahkan. Masukkan PIN staf 4 digit untuk memulakan syif kaunter.",
    newTerminalPrompt:
      "Terminal baharu dikesan. Log masuk menggunakan akaun Owner atau Pengurus Cawangan untuk mengaktifkannya.",
    terminalStatus: "STATUS TERMINAL",
    currentBranch: "CAWANGAN SEMASA",
    branchNotSelected: "BELUM DIPILIH",
    registeredBranches: "CAWANGAN BERDAFTAR",
    keyboardHint: "PAPAN KEKUNCI: [0-9] • [BACKSPACE] • [ESC]",
    staffPin: "PIN STAF",
    ownerManager: "OWNER / PENGURUS",
    loginMethod: "Kaedah log masuk",
    chooseBranch: "Pilih cawangan",
    change: "TUKAR",
    close: "TUTUP",
    pinTabLabel: "PIN staf kaunter",
    emailTabLabel: "Log masuk Owner atau Pengurus",
    activateTerminalPrompt:
      "Aktifkan terminal melalui tab Owner / Pengurus terlebih dahulu.",
    verifyingPin: "MENGESAHKAN PIN...",
    invalidPin: "PIN tidak sah.",
    pinRateLimited: "Terlalu banyak percubaan PIN yang gagal.",
    invalidPinFormat: "Masukkan PIN 4 digit yang sah.",
    clear: "KOSONGKAN",
    deleteDigit: "Padam satu digit",
    emailLoginTitle: "LOG MASUK OWNER / PENGURUS",
    emailLoginDescription:
      "Masukkan emel dan kata laluan pengurusan untuk mengaktifkan kaunter ini.",
    emailAddress: "ALAMAT EMEL",
    password: "KATA LALUAN",
    signingIn: "SEDANG LOG MASUK...",
    signInActivate: "LOG MASUK & AKTIFKAN KAUNTER",
    terminalNotActivated:
      "Terminal belum diaktifkan. Log masuk melalui tab Owner / Pengurus terlebih dahulu.",
    counterPinDescription:
      "Masukkan PIN 4 digit untuk membuka sesi POS.",
    tryAgainIn: "Cuba semula dalam",
    counterShellReady: "SISTEM KAUNTER SEDIA",
    posCheckoutFor: "DAFTAR JUALAN POS",
    signedInAs: "Log masuk sebagai",
    posComingSoon:
      "Aliran daftar jualan POS penuh ialah ciri kaunter seterusnya yang akan dibina.",
    workInProgress: "SEDANG DIBANGUNKAN",
    workInProgressDescription:
      "Bahagian ini belum tersedia. Ciri-cirinya masih dalam pembangunan.",
    defaultShopName: "AFIX GADGET",
  },
} as const;

export type AppLanguage = keyof typeof translations;
export type TranslationKey = keyof typeof translations.en;

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
  isDark: boolean;
  setIsDark: (isDark: boolean) => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);
const LANGUAGE_CHANGE_EVENT = "baiki-language-change";
const THEME_CHANGE_EVENT = "baiki-theme-change";

function readSavedLanguage(): AppLanguage | null {
  const savedLanguage = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith("baiki_locale="))
    ?.slice("baiki_locale=".length);

  return savedLanguage === "en" || savedLanguage === "ms"
    ? savedLanguage
    : null;
}

function readSavedTheme(): "dark" | "light" | null {
  const savedTheme = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith("baiki_theme="))
    ?.slice("baiki_theme=".length);

  return savedTheme === "dark" || savedTheme === "light" ? savedTheme : null;
}

function subscribeToPreferences(onChange: () => void) {
  window.addEventListener(LANGUAGE_CHANGE_EVENT, onChange);
  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener(LANGUAGE_CHANGE_EVENT, onChange);
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
  };
}

function getLanguageSnapshot(): AppLanguage {
  return readSavedLanguage() ?? "en";
}

function getThemeSnapshot(): boolean {
  return readSavedTheme() !== "light";
}

function getServerLanguageSnapshot(): AppLanguage {
  return "en";
}

function getServerThemeSnapshot(): boolean {
  return true;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const language = useSyncExternalStore(
    subscribeToPreferences,
    getLanguageSnapshot,
    getServerLanguageSnapshot,
  );
  const isDark = useSyncExternalStore(
    subscribeToPreferences,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  const setLanguage = useCallback((nextLanguage: AppLanguage) => {
    document.cookie = `baiki_locale=${nextLanguage}; path=/; max-age=31536000; samesite=lax`;
    window.dispatchEvent(new Event(LANGUAGE_CHANGE_EVENT));
  }, []);

  const setIsDark = useCallback((nextIsDark: boolean) => {
    document.cookie = `baiki_theme=${nextIsDark ? "dark" : "light"}; path=/; max-age=31536000; samesite=lax`;
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }, []);

  useEffect(() => {
    document.documentElement.lang = language === "ms" ? "ms-MY" : "en";
  }, [language]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
  }, [isDark]);

  const t = useCallback(
    (key: TranslationKey) => translations[language][key],
    [language],
  );
  const value = useMemo(
    () => ({ language, setLanguage, isDark, setIsDark, t }),
    [language, setLanguage, isDark, setIsDark, t],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within LanguageProvider.");
  }
  return context;
}
