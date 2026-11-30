export const VERSION_SERIES = ['2.0.1', '2.0.2', '3.0.1', '3.0.2', '4.0.1', '4.0.2', '5.0.1', '5.0.2', '6.1.864'] as const;

export const VERSION_BUILD_DATES: Record<string, string> = {
  '2.0.1': '2026.09.20',
  '2.0.2': '2026.09.24',
  '3.0.1': '2026.09.27',
  '3.0.2': '2026.11.17',
  '4.0.1': '2026.11.20',
  '4.0.2': '2026.11.28',
  '5.0.1': '2026.11.28',
  '6.1.864': '24.11.2026',
};

// Permanently fixed release version & build date (locked per user instruction)
export const CURRENT_VERSION: string = '6.1.864';
export const FINAL_BUILD_DATE: string = '24.11.2026';

export const getNextVersionInSeries = (_current: string = CURRENT_VERSION): string => {
  return CURRENT_VERSION;
};

export const getDynamicBuildNumber = (): string => {
  return FINAL_BUILD_DATE;
};

export const DYNAMIC_BUILD_NUMBER = FINAL_BUILD_DATE;

export const APP_CONFIG = {
  appName: 'Student Management System (SMS)',
  subTitle: 'शासकीय मॉडल उच्चतर माध्यमिक विद्यालय, धार (म.प्र.)',
  version: CURRENT_VERSION,
  buildNumber: DYNAMIC_BUILD_NUMBER,
  releaseDate: FINAL_BUILD_DATE,
  releaseChannel: 'Production',
  database: 'Cloud SQL + IndexedDB Cache',
  cloudBackup: 'Google Drive Enabled',
  synchronization: 'Protected',
  dataIntegrity: 'Verified',
  auditLogging: 'Enabled',
  developer: 'Mishu_Tech',
  schoolName: 'शासकीय मॉडल उच्चतर माध्यमिक विद्यालय, धार (म.प्र.)'
};
