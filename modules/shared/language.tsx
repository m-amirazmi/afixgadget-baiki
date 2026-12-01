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
    repairIssueSettingsTitle: "Repair issue presets",
    repairIssueSettingsDescription:
      "Manage the selectable repair issues available during intake for each device category.",
    repairIssueCategory: "Repair device category",
    repairIssueOptionLabel: "Issue option",
    repairIssueSortOrder: "Display order",
    repairIssueAdd: "Add issue option",
    repairIssueEdit: "Edit",
    repairIssueSave: "Save option",
    repairIssueCancel: "Cancel",
    repairIssueDeactivate: "Deactivate",
    repairIssueReactivate: "Reactivate",
    repairIssueInactive: "Inactive",
    repairIssueNoOptions: "No issue options have been added for this category.",
    repairIssueSaved: "Issue option saved.",
    repairIssueUpdated: "Issue option status updated.",
    repairIssueLoadError: "Unable to load repair issue options.",
    repairIssueManageHelp:
      "Inactive options are hidden from new repairs. Existing tickets keep the issue label they were created with.",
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
    emailShort: "EMAIL",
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
    intakeTitle: "NEW REPAIR INTAKE",
    intakeSubtitle:
      "Capture the device, customer, and repair details to create a ticket.",
    intakeStepDevice: "DEVICE TYPE",
    intakeStepModel: "BRAND & MODEL",
    intakeStepIssue: "ISSUE",
    intakeStepCustomer: "CUSTOMER",
    intakeStepTerms: "TECH & TERMS",
    intakeStepReview: "SUMMARY",
    intakeStepCount: "STEP {current} OF {total}",
    intakeModelCount: "{count} models",
    intakeBranch: "Branch",
    intakeSelectCategory: "Select a repair device type",
    intakeSelectCategoryDescription:
      "Choose a device category to see its available brands and models.",
    intakeSelectBrand: "Select a brand",
    intakeSelectModel: "Select a model",
    intakeSelectModelDescription:
      "Choose from the models already configured for this brand.",
    intakeNoCategories: "No repairable device categories are configured.",
    intakeNoModels: "No models are configured for this brand.",
    intakeReportedIssue: "Reported issue",
    intakeReportedIssueDescription:
      "Select one or more issue types, then add any details the customer provides.",
    intakeIssueOptionsLabel: "Select issue types",
    intakeIssueNoOptions:
      "No issue options are configured for this category. Ask the owner to add them in Settings.",
    intakeIssueDetails: "Additional details (optional)",
    intakeIssueDetailsPlaceholder:
      "Describe what the customer says is wrong...",
    intakeIssuePlaceholder: "Describe the reported issue...",
    intakeEstimatedPrice: "Estimated price (RM)",
    intakeDeviceSerial: "IMEI or serial number",
    intakeDevicePasscode: "Device passcode",
    intakeOptional: "Optional",
    intakeCustomerDetails: "Customer details",
    intakeCustomerName: "Customer name",
    intakeCustomerPhone: "Phone number",
    intakeCustomerNotes: "Customer notes",
    intakePhoneLookupHint:
      "Enter an existing customer's phone number to find their record and last repaired device.",
    intakeSearchingCustomer: "Searching customers...",
    intakeCustomerFound:
      "Existing customer details loaded. Their last repaired device was selected when available.",
    intakeUseSameDevice: "Use same device",
    intakeCustomerNotFound: "No existing customer found. Enter their details.",
    intakeCustomerLookupError: "Customer lookup failed.",
    intakeTechnician: "Assign technician",
    intakeUnassigned: "Leave unassigned",
    intakeAssignToMyself: "Assign to myself",
    intakeTechnicianSearch: "Search technicians",
    intakeTechnicianNoResults: "No technicians match your search.",
    intakeTechnicianQueue:
      "Unassigned tickets will appear in the technician intake queue.",
    intakeTermsTitle: "Terms & Conditions",
    intakeTermsDescription:
      "The current shop terms will be saved as a snapshot on this repair ticket.",
    intakeTermsNotConfigured: "No Terms & Conditions have been configured.",
    intakeTermsReadAndAccept: "Read and accept terms",
    intakeTermsReview: "Review terms and signature",
    intakeTermsAccepted: "Terms accepted",
    intakeTermsNotAccepted: "Terms have not been accepted",
    intakeTermsUseLightTheme: "Use light reading theme",
    intakeTermsUseAppTheme: "Use app theme",
    intakeTermsAgree: "I have read and agree to the Terms & Conditions.",
    intakeTermsScrollHint: "Scroll to the end of the terms to continue.",
    intakeTermsAcceptButton: "Accept and continue",
    intakeTermsDone: "Done",
    intakeTermsAcceptanceRequired: "Read and accept the Terms & Conditions to continue.",
    intakeSignature: "Customer signature",
    intakeSignatureCaptured: "Captured",
    intakeSignatureNotCaptured: "Not captured",
    intakeSignatureHint:
      "Ask the customer to sign to acknowledge the Terms & Conditions. A signature is optional.",
    intakeClearSignature: "Clear signature",
    intakeReview: "Review repair intake",
    intakeReviewDescription:
      "Confirm these details before creating the repair ticket.",
    intakeDevice: "Device",
    intakeCustomer: "Customer",
    intakeIssue: "Reported issue",
    intakeTechnicianLabel: "Technician",
    intakeEstimate: "Estimated total",
    intakeBack: "Previous",
    intakeContinue: "Continue",
    intakeCancel: "Cancel intake",
    intakeCreateTicket: "Create repair ticket",
    intakeSubmitting: "Creating ticket...",
    intakeSubmitError: "Unable to create the repair ticket.",
    intakeInitialDataError: "Unable to load required intake data.",
    intakeImageLoadError: "Some taxonomy images could not be loaded.",
    intakeTicketCreated: "Repair ticket created",
    intakeTicketNumber: "Ticket number",
    intakeTrackerHint:
      "Print this receipt and share the QR code so the customer can track the repair.",
    intakePrintReceipt: "Print 80mm receipt",
    intakeStartAnother: "Start another intake",
    intakeNameRequired: "Enter the customer name to continue.",
    intakePhoneRequired: "Enter a valid customer phone number to continue.",
    intakeCategoryRequired: "Select a device category to continue.",
    intakeModelRequired: "Select a device model to continue.",
    intakeIssueRequired: "Select at least one issue type to continue.",
    trackerIssueDetails: "Additional details",
    intakeSummaryNoTechnician: "Not assigned",
    intakeLookupCustomer: "Look up customer",
    trackerTitle: "REPAIR TRACKER",
    trackerDescription: "View the latest progress for this repair ticket.",
    trackerStatus: "CURRENT STATUS",
    trackerTicket: "TICKET",
    trackerDevice: "DEVICE",
    trackerIssue: "REPORTED ISSUE",
    trackerSerial: "IMEI / SERIAL",
    trackerEstimate: "ESTIMATED PRICE",
    trackerTechnicianNotes: "TECHNICIAN UPDATE",
    trackerTimeline: "STATUS HISTORY",
    trackerNoUpdates: "No status updates are available yet.",
    trackerParts: "PARTS & SERVICES",
    trackerNoItems: "No parts or services have been added yet.",
    trackerDescriptionColumn: "ITEM",
    trackerQuantity: "QTY",
    trackerUnitPrice: "UNIT PRICE",
    trackerLineTotal: "TOTAL",
    trackerTerms: "TERMS & CONDITIONS",
    trackerSignature: "CUSTOMER SIGNATURE",
    trackerSignedAt: "Signed",
    trackerNotSigned: "No customer signature was recorded.",
    trackerPhotos: "REPAIR PHOTOS",
    trackerPhotosUnavailable: "Repair photos are temporarily unavailable.",
    trackerOutlet: "REPAIR OUTLET",
    trackerCallOutlet: "Call outlet",
    trackerStatusIntake: "Received",
    trackerStatusDiagnosing: "Diagnosing",
    trackerStatusWaitingParts: "Waiting for parts",
    trackerStatusInProgress: "Repair in progress",
    trackerStatusReady: "Ready for collection",
    trackerStatusCompleted: "Completed",
    trackerStatusCancelled: "Cancelled",
    trackerStageIntake: "Intake",
    trackerStageDiagnostic: "Diagnostic",
    trackerStageAfterRepair: "After repair",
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
    repairIssueSettingsTitle: "Pilihan masalah pembaikan",
    repairIssueSettingsDescription:
      "Urus jenis masalah pembaikan yang boleh dipilih semasa penerimaan mengikut kategori peranti.",
    repairIssueCategory: "Kategori peranti pembaikan",
    repairIssueOptionLabel: "Pilihan masalah",
    repairIssueSortOrder: "Susunan paparan",
    repairIssueAdd: "Tambah pilihan masalah",
    repairIssueEdit: "Edit",
    repairIssueSave: "Simpan pilihan",
    repairIssueCancel: "Batal",
    repairIssueDeactivate: "Nyahaktifkan",
    repairIssueReactivate: "Aktifkan semula",
    repairIssueInactive: "Tidak aktif",
    repairIssueNoOptions: "Tiada pilihan masalah untuk kategori ini.",
    repairIssueSaved: "Pilihan masalah disimpan.",
    repairIssueUpdated: "Status pilihan masalah dikemas kini.",
    repairIssueLoadError: "Tidak dapat memuatkan pilihan masalah pembaikan.",
    repairIssueManageHelp:
      "Pilihan tidak aktif disembunyikan daripada pembaikan baharu. Tiket sedia ada mengekalkan label masalah asal.",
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
    emailShort: "EMEL",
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
    intakeTitle: "PENERIMAAN BAIKI BAHARU",
    intakeSubtitle:
      "Rekod peranti, pelanggan dan maklumat pembaikan untuk membuat tiket.",
    intakeStepDevice: "JENIS PERANTI",
    intakeStepModel: "JENAMA & MODEL",
    intakeStepIssue: "MASALAH",
    intakeStepCustomer: "PELANGGAN",
    intakeStepTerms: "JURUTEKNIK & TERMA",
    intakeStepReview: "RINGKASAN",
    intakeStepCount: "LANGKAH {current} DARIPADA {total}",
    intakeModelCount: "{count} model",
    intakeBranch: "Cawangan",
    intakeSelectCategory: "Pilih jenis peranti untuk dibaiki",
    intakeSelectCategoryDescription:
      "Pilih kategori peranti untuk melihat jenama dan model yang tersedia.",
    intakeSelectBrand: "Pilih jenama",
    intakeSelectModel: "Pilih model",
    intakeSelectModelDescription:
      "Pilih model yang telah didaftarkan untuk jenama ini.",
    intakeNoCategories: "Tiada kategori peranti untuk dibaiki dikonfigurasikan.",
    intakeNoModels: "Tiada model dikonfigurasikan untuk jenama ini.",
    intakeReportedIssue: "Masalah yang dilaporkan",
    intakeReportedIssueDescription:
      "Pilih satu atau lebih jenis masalah, kemudian tambah maklumat yang diberikan pelanggan.",
    intakeIssueOptionsLabel: "Pilih jenis masalah",
    intakeIssueNoOptions:
      "Tiada pilihan masalah dikonfigurasikan untuk kategori ini. Minta pemilik menambahkannya dalam Tetapan.",
    intakeIssueDetails: "Maklumat tambahan (pilihan)",
    intakeIssueDetailsPlaceholder:
      "Terangkan masalah yang pelanggan nyatakan...",
    intakeIssuePlaceholder: "Terangkan masalah yang dilaporkan...",
    intakeEstimatedPrice: "Anggaran harga (RM)",
    intakeDeviceSerial: "Nombor IMEI atau siri",
    intakeDevicePasscode: "Kod laluan peranti",
    intakeOptional: "Pilihan",
    intakeCustomerDetails: "Maklumat pelanggan",
    intakeCustomerName: "Nama pelanggan",
    intakeCustomerPhone: "Nombor telefon",
    intakeCustomerNotes: "Nota pelanggan",
    intakePhoneLookupHint:
      "Masukkan nombor telefon pelanggan sedia ada untuk mencari rekod dan peranti yang terakhir dibaiki.",
    intakeSearchingCustomer: "Sedang mencari pelanggan...",
    intakeCustomerFound:
      "Maklumat pelanggan sedia ada dimuatkan. Peranti terakhir yang dibaiki dipilih jika tersedia.",
    intakeUseSameDevice: "Guna peranti yang sama",
    intakeCustomerNotFound:
      "Pelanggan tidak ditemui. Masukkan maklumat mereka.",
    intakeCustomerLookupError: "Carian pelanggan gagal.",
    intakeTechnician: "Tugaskan juruteknik",
    intakeUnassigned: "Biarkan tanpa tugasan",
    intakeAssignToMyself: "Tugaskan kepada saya",
    intakeTechnicianSearch: "Cari juruteknik",
    intakeTechnicianNoResults: "Tiada juruteknik sepadan dengan carian.",
    intakeTechnicianQueue:
      "Tiket tanpa tugasan akan muncul dalam giliran penerimaan juruteknik.",
    intakeTermsTitle: "Terma & Syarat",
    intakeTermsDescription:
      "Terma kedai semasa akan disimpan sebagai salinan pada tiket pembaikan ini.",
    intakeTermsNotConfigured: "Terma & Syarat belum dikonfigurasikan.",
    intakeTermsReadAndAccept: "Baca dan terima terma",
    intakeTermsReview: "Semak terma dan tandatangan",
    intakeTermsAccepted: "Terma telah diterima",
    intakeTermsNotAccepted: "Terma belum diterima",
    intakeTermsUseLightTheme: "Gunakan tema bacaan cerah",
    intakeTermsUseAppTheme: "Gunakan tema aplikasi",
    intakeTermsAgree: "Saya telah membaca dan bersetuju dengan Terma & Syarat.",
    intakeTermsScrollHint: "Tatal hingga ke penghujung terma untuk meneruskan.",
    intakeTermsAcceptButton: "Terima dan teruskan",
    intakeTermsDone: "Selesai",
    intakeTermsAcceptanceRequired: "Baca dan terima Terma & Syarat untuk meneruskan.",
    intakeSignature: "Tandatangan pelanggan",
    intakeSignatureCaptured: "Telah dirakam",
    intakeSignatureNotCaptured: "Belum dirakam",
    intakeSignatureHint:
      "Minta pelanggan menandatangani sebagai pengakuan Terma & Syarat. Tandatangan adalah pilihan.",
    intakeClearSignature: "Padam tandatangan",
    intakeReview: "Semak penerimaan pembaikan",
    intakeReviewDescription:
      "Sahkan maklumat ini sebelum membuat tiket pembaikan.",
    intakeDevice: "Peranti",
    intakeCustomer: "Pelanggan",
    intakeIssue: "Masalah dilaporkan",
    intakeTechnicianLabel: "Juruteknik",
    intakeEstimate: "Jumlah anggaran",
    intakeBack: "Kembali",
    intakeContinue: "Teruskan",
    intakeCancel: "Batal penerimaan",
    intakeCreateTicket: "Buat tiket pembaikan",
    intakeSubmitting: "Sedang membuat tiket...",
    intakeSubmitError: "Tidak dapat membuat tiket pembaikan.",
    intakeInitialDataError: "Tidak dapat memuatkan data penerimaan yang diperlukan.",
    intakeImageLoadError: "Sesetengah imej taksonomi tidak dapat dimuatkan.",
    intakeTicketCreated: "Tiket pembaikan telah dibuat",
    intakeTicketNumber: "Nombor tiket",
    intakeTrackerHint:
      "Cetak resit ini dan berikan kod QR supaya pelanggan boleh menjejak pembaikan.",
    intakePrintReceipt: "Cetak resit 80mm",
    intakeStartAnother: "Mulakan penerimaan baharu",
    intakeNameRequired: "Masukkan nama pelanggan untuk meneruskan.",
    intakePhoneRequired: "Masukkan nombor telefon pelanggan yang sah untuk meneruskan.",
    intakeCategoryRequired: "Pilih kategori peranti untuk meneruskan.",
    intakeModelRequired: "Pilih model peranti untuk meneruskan.",
    intakeIssueRequired: "Pilih sekurang-kurangnya satu jenis masalah untuk meneruskan.",
    trackerIssueDetails: "Maklumat tambahan",
    intakeSummaryNoTechnician: "Belum ditugaskan",
    intakeLookupCustomer: "Cari pelanggan",
    trackerTitle: "PENJEJAK PEMBAIKAN",
    trackerDescription: "Lihat perkembangan terkini tiket pembaikan ini.",
    trackerStatus: "STATUS SEMASA",
    trackerTicket: "TIKET",
    trackerDevice: "PERANTI",
    trackerIssue: "MASALAH DILAPORKAN",
    trackerSerial: "IMEI / SIRI",
    trackerEstimate: "ANGGARAN HARGA",
    trackerTechnicianNotes: "KEMAS KINI JURUTEKNIK",
    trackerTimeline: "SEJARAH STATUS",
    trackerNoUpdates: "Tiada kemas kini status buat masa ini.",
    trackerParts: "ALAT GANTI & SERVIS",
    trackerNoItems: "Tiada alat ganti atau servis ditambah lagi.",
    trackerDescriptionColumn: "ITEM",
    trackerQuantity: "KUANTITI",
    trackerUnitPrice: "HARGA UNIT",
    trackerLineTotal: "JUMLAH",
    trackerTerms: "TERMA & SYARAT",
    trackerSignature: "TANDATANGAN PELANGGAN",
    trackerSignedAt: "Ditandatangani",
    trackerNotSigned: "Tiada tandatangan pelanggan direkodkan.",
    trackerPhotos: "GAMBAR PEMBAIKAN",
    trackerPhotosUnavailable: "Gambar pembaikan tidak tersedia buat sementara.",
    trackerOutlet: "CAWANGAN PEMBAIKAN",
    trackerCallOutlet: "Hubungi cawangan",
    trackerStatusIntake: "Diterima",
    trackerStatusDiagnosing: "Sedang diperiksa",
    trackerStatusWaitingParts: "Menunggu alat ganti",
    trackerStatusInProgress: "Pembaikan sedang dijalankan",
    trackerStatusReady: "Sedia untuk diambil",
    trackerStatusCompleted: "Selesai",
    trackerStatusCancelled: "Dibatalkan",
    trackerStageIntake: "Penerimaan",
    trackerStageDiagnostic: "Diagnosis",
    trackerStageAfterRepair: "Selepas pembaikan",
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
const DEFAULT_THEME = "dark";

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
  return (readSavedTheme() ?? DEFAULT_THEME) === "dark";
}

function getServerLanguageSnapshot(): AppLanguage {
  return "en";
}

function getServerThemeSnapshot(): boolean {
  return DEFAULT_THEME === "dark";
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
