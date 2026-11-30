import React, { useState } from 'react';
import studentBoyVectorImg from '../assets/images/student_boy_vector_1794932599198.jpg';
import studentGirlVectorImg from '../assets/images/student_girl_vector_1794932599413.jpg';
import totalStudentsVectorImg from '../assets/images/total_students_vector_1795083149884.jpg';
import scholarRegisterHeroVectorImg from '../assets/images/scholar_register_hero_vector_1795083135145.jpg';
import ledgerBookActiveVectorImg from '../assets/images/ledger_book_active_vector_1795083133085.jpg';
import ledgerBookArchiveVectorImg from '../assets/images/ledger_book_archive_vector_1795083132031.jpg';
import dashboardEducationVectorImg from '../assets/images/dashboard_education_vector_1795083962564.jpg';
import studentRegistryVectorImg from '../assets/images/student_registry_vector_1795083964752.jpg';
import registerStudentVectorImg from '../assets/images/register_student_vector_1795083963647.jpg';
import aiOcrScanVectorImg from '../assets/images/ai_ocr_scan_vector_1795083963650.jpg';
import transferCertificateVectorImg from '../assets/images/transfer_certificate_vector_1795083961938.jpg';
import studentStatsVectorImg from '../assets/images/student_stats_vector_1795083965555.jpg';
import categoryStatsVectorImg from '../assets/images/category_stats_vector_1795083970754.jpg';
import excelCsvHubVectorImg from '../assets/images/excel_csv_hub_vector_1795083961239.jpg';
import backupRestoreVectorImg from '../assets/images/backup_restore_vector_1795083964815.jpg';
import backupDownloadVectorImg from '../assets/images/backup_download_vector_1795083962905.jpg';
import userPermissionsVectorImg from '../assets/images/user_permissions_vector_1795083965068.jpg';
import settingsConfigVectorImg from '../assets/images/settings_config_vector_1795083962205.jpg';
import aboutSchoolPortalVectorImg from '../assets/images/about_school_portal_vector_1795083965910.jpg';
import printRegisterVectorImg from '../assets/images/print_register_vector_1795083964604.jpg';
import emptyLedgerMagnifierVectorImg from '../assets/images/empty_ledger_magnifier_vector_1795083962600.jpg';
import enrollmentGrowthRocketVectorImg from '../assets/images/enrollment_growth_rocket_vector_1795083981703.jpg';
import developerCrownVectorImg from '../assets/images/developer_crown_vector_1795084817483.jpg';
import operatorClerkVectorImg from '../assets/images/operator_clerk_vector_1795084817363.jpg';
import cloudDriveSyncVectorImg from '../assets/images/cloud_drive_sync_vector_1795084818598.jpg';
import databaseHealthShieldVectorImg from '../assets/images/database_health_shield_vector_1795084817600.jpg';

// Unified Realistic Editorial Medallion Wrapper with Zero-Broken-Image SVG Fallback
const RealisticVectorMedallion: React.FC<{
  src: string;
  alt: string;
  bgClassName: string;
  scaleClassName?: string;
  className?: string;
  fallback: React.ReactNode;
}> = ({
  src,
  alt,
  bgClassName,
  scaleClassName = 'scale-[1.14]',
  className = 'w-16 h-16',
  fallback,
}) => {
  const [imgError, setImgError] = useState(false);

  if (!imgError) {
    return (
      <span
        className={`relative overflow-hidden rounded-full inline-flex items-center justify-center ${bgClassName} ${className}`}
      >
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`w-full h-full object-cover ${scaleClassName} select-none pointer-events-none`}
        />
      </span>
    );
  }

  return <>{fallback}</>;
};

// ============================================================================
// CORE PORTAL NAVIGATION & MODULE REALISTIC VECTOR SUITE
// ============================================================================

export const EducationHeroVector: React.FC<{ className?: string }> = ({ className = 'w-32 h-32' }) => (
  <RealisticVectorMedallion
    src={dashboardEducationVectorImg}
    alt="Dashboard Education Mortarboard and Textbooks Vector"
    bgClassName="bg-gradient-to-br from-sky-100 via-blue-100 to-indigo-200"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="100" cy="100" r="75" fill="#DBEAFE" opacity="0.7" />
        <path d="M45 130 L100 155 L155 130 L100 105 Z" fill="#2563EB" />
        <polygon points="100,35 155,55 100,75 45,55" fill="#1E3A8A" />
        <path d="M100 55 L135 75 L135 90" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
      </svg>
    }
  />
);

export const RegisterStudentVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={registerStudentVectorImg}
    alt="Register Student Admission Clipboard Vector"
    bgClassName="bg-gradient-to-br from-sky-100 via-cyan-50 to-blue-100"
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#E0F2FE" />
        <rect x="35" y="25" width="90" height="115" rx="14" fill="#FFFFFF" stroke="#2563EB" strokeWidth="4" />
        <circle cx="120" cy="115" r="22" fill="#10B981" />
        <path d="M120 103 L120 127 M108 115 L132 115" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
      </svg>
    }
  />
);

export const StudentRegistryVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={studentRegistryVectorImg}
    alt="Student Registry Dossier Archive Vector"
    bgClassName="bg-gradient-to-br from-indigo-100 via-violet-100 to-blue-100"
    scaleClassName="scale-[1.08]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#EEF2FF" />
        <rect x="35" y="42" width="90" height="86" rx="12" fill="#4F46E5" />
        <rect x="46" y="50" width="68" height="62" rx="8" fill="#FFFFFF" />
        <circle cx="118" cy="114" r="18" fill="#2563EB" stroke="#FFFFFF" strokeWidth="3" />
      </svg>
    }
  />
);

export const ExcelCsvHubVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={excelCsvHubVectorImg}
    alt="Excel and CSV Spreadsheet Database Hub Vector"
    bgClassName="bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#ECFDF5" />
        <rect x="35" y="30" width="90" height="105" rx="14" fill="#FFFFFF" stroke="#10B981" strokeWidth="4" />
        <rect x="35" y="30" width="90" height="28" rx="12" fill="#059669" />
      </svg>
    }
  />
);

export const BackupRestoreVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={backupRestoreVectorImg}
    alt="Backup and Restore Database Vault Vector"
    bgClassName="bg-gradient-to-br from-amber-100 via-orange-50 to-yellow-100"
    scaleClassName="scale-[1.10]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#FEF3C7" />
        <rect x="40" y="38" width="80" height="86" rx="14" fill="#D97706" />
        <circle cx="118" cy="116" r="20" fill="#059669" stroke="#FFFFFF" strokeWidth="3" />
      </svg>
    }
  />
);

export const TransferCertificateVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={transferCertificateVectorImg}
    alt="Official Transfer Certificate Diploma Scroll Vector"
    bgClassName="bg-gradient-to-br from-amber-50 via-orange-50 to-yellow-100"
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#FFFBEB" />
        <rect x="32" y="36" width="96" height="88" rx="10" fill="#FFFFFF" stroke="#D97706" strokeWidth="4" />
        <circle cx="114" cy="110" r="18" fill="#DC2626" />
      </svg>
    }
  />
);

export const IdCardPhotoVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={studentRegistryVectorImg}
    alt="Student ID Card and Photo Vector"
    bgClassName="bg-gradient-to-br from-rose-100 via-pink-50 to-indigo-100"
    scaleClassName="scale-[1.08]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#FCE7F3" />
        <rect x="35" y="40" width="90" height="105" rx="14" fill="#FFFFFF" stroke="#EC4899" strokeWidth="4" />
      </svg>
    }
  />
);

export const SettingsConfigVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={settingsConfigVectorImg}
    alt="System Settings Mechanical Gears and Sliders Vector"
    bgClassName="bg-gradient-to-br from-slate-100 via-sky-50 to-blue-100"
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#F1F5F9" />
        <circle cx="80" cy="80" r="34" fill="#0284C7" />
        <circle cx="80" cy="80" r="14" fill="#FFFFFF" />
      </svg>
    }
  />
);

export const ReportsAnalyticsVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={studentStatsVectorImg}
    alt="Reports and Analytics Chart Vector"
    bgClassName="bg-gradient-to-br from-purple-100 via-indigo-50 to-blue-100"
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#FAF5FF" />
        <rect x="30" y="34" width="100" height="92" rx="12" fill="#FFFFFF" stroke="#7E22CE" strokeWidth="4" />
      </svg>
    }
  />
);

export const UserPermissionsVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={userPermissionsVectorImg}
    alt="Users and Permissions Security Shield and Keys Vector"
    bgClassName="bg-gradient-to-br from-sky-100 via-blue-100 to-indigo-100"
    scaleClassName="scale-[1.10]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#E0F2FE" />
        <path d="M80 24 L126 40 C126 85, 100 120, 80 136 C60 120, 34 85, 34 40 Z" fill="#1D4ED8" />
      </svg>
    }
  />
);

export const PrintRegisterVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={printRegisterVectorImg}
    alt="Print Official Register Laser Printer Vector"
    bgClassName="bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-100"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#EFF6FF" />
        <rect x="35" y="58" width="90" height="50" rx="12" fill="#1E293B" />
        <rect x="48" y="88" width="64" height="46" rx="6" fill="#FFFFFF" stroke="#2563EB" strokeWidth="3" />
      </svg>
    }
  />
);

export const OfflineDatabaseVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={backupRestoreVectorImg}
    alt="Offline Sync Database Vault Vector"
    bgClassName="bg-gradient-to-br from-amber-100 via-yellow-50 to-emerald-100"
    scaleClassName="scale-[1.10]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#FEF3C7" />
        <rect x="40" y="35" width="80" height="90" rx="14" fill="#FFFFFF" stroke="#D97706" strokeWidth="4" />
      </svg>
    }
  />
);

export const CertificateBadgeVector: React.FC<{ className?: string }> = ({ className = 'w-24 h-24' }) => (
  <RealisticVectorMedallion
    src={transferCertificateVectorImg}
    alt="Official School Certificate Seal Vector"
    bgClassName="bg-gradient-to-br from-amber-50 via-yellow-50 to-orange-100"
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="60" cy="52" r="40" fill="#F59E0B" />
        <circle cx="60" cy="52" r="30" fill="#FFFFFF" />
      </svg>
    }
  />
);

export const DirectoryEmptyVector: React.FC<{ className?: string }> = ({ className = 'w-32 h-32' }) => (
  <RealisticVectorMedallion
    src={emptyLedgerMagnifierVectorImg}
    alt="Empty Directory Ledger Search Vector"
    bgClassName="bg-gradient-to-br from-indigo-100 via-slate-50 to-blue-100"
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#EEF2FF" />
        <rect x="36" y="42" width="88" height="76" rx="10" fill="#2563EB" />
      </svg>
    }
  />
);

export const SearchStudentVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={studentRegistryVectorImg}
    alt="Search Student Record Vector"
    bgClassName="bg-gradient-to-br from-cyan-100 via-sky-50 to-indigo-100"
    scaleClassName="scale-[1.08]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#ECFEFF" />
        <circle cx="76" cy="76" r="32" stroke="#0284C7" strokeWidth="8" />
        <path d="M100 100 L124 124" stroke="#0284C7" strokeWidth="8" strokeLinecap="round" />
      </svg>
    }
  />
);

export const StudentDetailsVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={studentRegistryVectorImg}
    alt="Student Profile Details Vector"
    bgClassName="bg-gradient-to-br from-violet-100 via-indigo-50 to-blue-100"
    scaleClassName="scale-[1.08]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#F5F3FF" />
        <rect x="34" y="30" width="92" height="100" rx="14" fill="#FFFFFF" stroke="#7C3AED" strokeWidth="4" />
      </svg>
    }
  />
);

export const CharacterCertificateVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={transferCertificateVectorImg}
    alt="Character Certificate Vector"
    bgClassName="bg-gradient-to-br from-emerald-50 via-amber-50 to-yellow-100"
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#ECFDF5" />
        <rect x="35" y="25" width="90" height="115" rx="12" fill="#FFFFFF" stroke="#059669" strokeWidth="4" />
      </svg>
    }
  />
);

export const PassportPhotoMakerVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={registerStudentVectorImg}
    alt="Passport Photo Maker Vector"
    bgClassName="bg-gradient-to-br from-rose-100 via-pink-50 to-sky-100"
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#FFF1F2" />
        <rect x="35" y="45" width="90" height="75" rx="14" fill="#FFFFFF" stroke="#E11D48" strokeWidth="4" />
      </svg>
    }
  />
);

export const ImportExcelVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={excelCsvHubVectorImg}
    alt="Import Excel Spreadsheet Vector"
    bgClassName="bg-gradient-to-br from-emerald-100 via-green-50 to-teal-100"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#ECFDF5" />
        <rect x="35" y="30" width="90" height="105" rx="14" fill="#FFFFFF" stroke="#10B981" strokeWidth="4" />
      </svg>
    }
  />
);

export const ExportExcelVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={excelCsvHubVectorImg}
    alt="Export Excel Workbook Vector"
    bgClassName="bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#ECFDF5" />
        <rect x="35" y="30" width="90" height="105" rx="14" fill="#FFFFFF" stroke="#10B981" strokeWidth="4" />
      </svg>
    }
  />
);

export const ImportCsvVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={excelCsvHubVectorImg}
    alt="Import CSV Data Vector"
    bgClassName="bg-gradient-to-br from-sky-100 via-cyan-50 to-blue-100 ring-1 ring-sky-300/60"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#E0F2FE" />
        <rect x="35" y="30" width="90" height="105" rx="14" fill="#FFFFFF" stroke="#0284C7" strokeWidth="4" />
      </svg>
    }
  />
);

export const ExportCsvVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={excelCsvHubVectorImg}
    alt="Export CSV Data Vector"
    bgClassName="bg-gradient-to-br from-sky-100 via-cyan-50 to-blue-100 ring-1 ring-sky-300/60"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#E0F2FE" />
        <rect x="35" y="30" width="90" height="105" rx="14" fill="#FFFFFF" stroke="#0284C7" strokeWidth="4" />
      </svg>
    }
  />
);

export const IndexRegisterVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={scholarRegisterHeroVectorImg}
    alt="Index Register Ledger Vector"
    bgClassName="bg-gradient-to-br from-indigo-100 via-sky-50 to-blue-100"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#EEF2FF" />
        <rect x="35" y="25" width="90" height="115" rx="12" fill="#FFFFFF" stroke="#4F46E5" strokeWidth="4" />
      </svg>
    }
  />
);

export const NotificationsVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={settingsConfigVectorImg}
    alt="Portal Notifications Vector"
    bgClassName="bg-gradient-to-br from-amber-100 via-yellow-50 to-orange-100"
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#FEF3C7" />
        <path d="M80 30 C60 30, 50 45, 50 70 C50 90, 40 95, 40 100 L120 100 C120 95, 110 90, 110 70 C110 45, 100 30, 80 30 Z" fill="#F59E0B" />
      </svg>
    }
  />
);

export const AboutPortalVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={aboutSchoolPortalVectorImg}
    alt="About School Portal Heritage Building Vector"
    bgClassName="bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-100"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#EFF6FF" />
        <path d="M80 25 L130 55 L30 55 Z" fill="#3B82F6" />
        <rect x="40" y="55" width="80" height="75" rx="6" fill="#FFFFFF" stroke="#2563EB" strokeWidth="4" />
      </svg>
    }
  />
);

export const HelpSupportVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={aboutSchoolPortalVectorImg}
    alt="Help and Support Vector"
    bgClassName="bg-gradient-to-br from-cyan-100 via-sky-50 to-blue-100"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#ECFEFF" />
        <circle cx="80" cy="80" r="36" fill="#0891B2" />
      </svg>
    }
  />
);

export const RegisterManagementVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={scholarRegisterHeroVectorImg}
    alt="Scholar Admission Register Ledger Vector"
    bgClassName="bg-gradient-to-br from-teal-50 via-sky-50 to-blue-100"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="regBookGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1E3A8A" />
            <stop offset="55%" stopColor="#1D4ED8" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>
          <linearGradient id="goldSpine" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>
        <circle cx="80" cy="80" r="72" fill="#E0F2FE" opacity="0.75" />
        <rect x="34" y="30" width="94" height="104" rx="12" fill="#0F172A" opacity="0.16" />
        <rect x="28" y="24" width="94" height="104" rx="12" fill="url(#regBookGrad)" stroke="#1E3A8A" strokeWidth="3" />
        <path d="M28 24 H44 V128 H28 C23 128, 28 24, 28 24 Z" fill="url(#goldSpine)" />
        <rect x="52" y="42" width="58" height="34" rx="6" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="2" />
        <rect x="52" y="86" width="58" height="4" rx="2" fill="#93C5FD" />
        <rect x="52" y="96" width="44" height="4" rx="2" fill="#60A5FA" />
      </svg>
    }
  />
);

export const LedgerBookVector: React.FC<{ isActive?: boolean; className?: string }> = ({
  isActive = false,
  className = 'w-16 h-16',
}) => (
  <RealisticVectorMedallion
    src={isActive ? ledgerBookActiveVectorImg : ledgerBookArchiveVectorImg}
    alt={isActive ? 'Active Scholar Ledger Book Vector' : 'Archived Bound Scholar Ledger Vector'}
    bgClassName={
      isActive
        ? 'bg-gradient-to-br from-sky-50 via-blue-100 to-indigo-100'
        : 'bg-gradient-to-br from-slate-100 via-slate-50 to-indigo-100'
    }
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="60" cy="60" r="56" fill={isActive ? '#E0F2FE' : '#F1F5F9'} />
        <rect x="26" y="22" width="68" height="76" rx="10" fill={isActive ? '#1D4ED8' : '#334155'} stroke="#0F172A" strokeWidth="2.5" />
        <rect x="26" y="22" width="12" height="76" rx="4" fill="#F59E0B" />
        <rect x="46" y="36" width="38" height="22" rx="4" fill="#FFFFFF" opacity="0.95" />
        <rect x="46" y="68" width="34" height="4" rx="2" fill="#93C5FD" />
        <rect x="46" y="76" width="24" height="4" rx="2" fill="#CBD5E1" />
      </svg>
    }
  />
);

export const StudentStatsVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={studentStatsVectorImg}
    alt="Student Statistics Bar Chart and Growth Line Vector"
    bgClassName="bg-gradient-to-br from-blue-100 via-indigo-100 to-violet-100"
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#EEF2FF" />
        <rect x="25" y="30" width="110" height="100" rx="14" fill="#FFFFFF" stroke="#6366F1" strokeWidth="3" />
        <rect x="40" y="70" width="18" height="45" rx="4" fill="#2563EB" />
        <rect x="62" y="55" width="18" height="60" rx="4" fill="#EC4899" />
      </svg>
    }
  />
);

export const CategoryStatsVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={categoryStatsVectorImg}
    alt="Category Statistics Multi-Segment Donut Analytics Vector"
    bgClassName="bg-gradient-to-br from-emerald-100 via-sky-50 to-indigo-100"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#F0FDF4" />
        <circle cx="80" cy="80" r="45" stroke="#10B981" strokeWidth="16" strokeDasharray="70 210" fill="none" />
        <circle cx="80" cy="80" r="45" stroke="#6366F1" strokeWidth="16" strokeDasharray="60 220" strokeDashoffset="-70" fill="none" />
      </svg>
    }
  />
);

export const BackupVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={backupDownloadVectorImg}
    alt="Download Database Backup Archive Vector"
    bgClassName="bg-gradient-to-br from-amber-100 via-yellow-50 to-orange-100"
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#FEF3C7" />
        <circle cx="120" cy="115" r="22" fill="#D97706" />
        <path d="M120 103 L120 123 M112 115 L120 123 L128 115" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    }
  />
);

export const RestoreVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={backupRestoreVectorImg}
    alt="Restore Database Backup Vault Vector"
    bgClassName="bg-gradient-to-br from-emerald-100 via-amber-50 to-yellow-100"
    scaleClassName="scale-[1.10]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#FEF3C7" />
        <circle cx="120" cy="115" r="22" fill="#059669" />
        <path d="M120 123 L120 103 M112 111 L120 103 L128 111" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    }
  />
);

export const AIRegisterOcrVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={aiOcrScanVectorImg}
    alt="AI Register Optical OCR Scanner Vector"
    bgClassName="bg-gradient-to-br from-indigo-100 via-violet-100 to-sky-100"
    scaleClassName="scale-[1.06]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#E0E7FF" />
        <rect x="35" y="30" width="90" height="100" rx="10" fill="#FFFFFF" stroke="#4F46E5" strokeWidth="4" />
        <circle cx="120" cy="115" r="20" fill="#4F46E5" />
      </svg>
    }
  />
);

// ============================================================================
// HIGH-FIDELITY REALISTIC VECTOR SUITE (SHOWCASE, AVATARS, EMPTY STATES & BADGES)
// ============================================================================

/** 1. Excel & CSV Hub Dominant Vector */
export const ExcelStreamingDatabaseVector: React.FC<{ className?: string }> = ({ className = 'w-32 h-32' }) => (
  <RealisticVectorMedallion
    src={excelCsvHubVectorImg}
    alt="Excel Spreadsheet Streaming to Database Cylinder Vector"
    bgClassName="bg-gradient-to-br from-emerald-100 via-teal-50 to-green-100"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="100" cy="100" r="85" fill="#ECFDF5" />
        <rect x="36" y="36" width="128" height="128" rx="18" fill="#10B981" />
      </svg>
    }
  />
);

/** 2. Student Profile Male Schoolboy Avatar */
export const SchoolboyAvatarVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={studentBoyVectorImg}
    alt="Male Student Vector Portrait"
    bgClassName="bg-gradient-to-br from-sky-100 to-blue-200"
    scaleClassName="scale-[1.16]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="60" cy="60" r="58" fill="#BAE6FD" />
        <path d="M22 118 C24 91, 40 84, 60 84 C80 84, 96 91, 98 118 Z" fill="#1E3A8A" />
        <circle cx="60" cy="50" r="22" fill="#F2B896" />
      </svg>
    }
  />
);

/** 2a. Student Profile Female Schoolgirl Avatar */
export const SchoolgirlAvatarVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={studentGirlVectorImg}
    alt="Female Student Vector Portrait"
    bgClassName="bg-gradient-to-br from-rose-100 via-purple-100 to-indigo-200"
    scaleClassName="scale-[1.16]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="60" cy="60" r="58" fill="#FCE7F3" />
        <path d="M24 118 C26 91, 41 84, 60 84 C79 84, 94 91, 96 118 Z" fill="#1E3A8A" />
        <circle cx="60" cy="50" r="22" fill="#E8AC8B" />
      </svg>
    }
  />
);

/** 2b. Total Enrolled Students (Male & Female Together) Modern Realistic Vector Portrait */
export const TotalStudentsAvatarVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={totalStudentsVectorImg}
    alt="Total Enrolled Male and Female Students Vector Portrait"
    bgClassName="bg-gradient-to-br from-indigo-100 via-sky-100 to-blue-200"
    scaleClassName="scale-[1.14]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="60" cy="60" r="58" fill="#E0E7FF" />
        <circle cx="42" cy="46" r="14" fill="#F2B896" />
        <path d="M22 102 C24 80, 32 74, 42 74 C52 74, 60 80, 62 102 Z" fill="#1E3A8A" />
        <circle cx="78" cy="46" r="14" fill="#E8AC8B" />
        <path d="M58 102 C60 80, 68 74, 78 74 C88 74, 96 80, 98 102 Z" fill="#1D4ED8" />
      </svg>
    }
  />
);

/** 3. Empty State Ledger Viewport */
export const EmptyLedgerMagnifierVector: React.FC<{ className?: string }> = ({ className = 'w-32 h-32' }) => (
  <RealisticVectorMedallion
    src={emptyLedgerMagnifierVectorImg}
    alt="Open Archival Ledger Book with Magnifying Glass Vector"
    bgClassName="bg-gradient-to-br from-indigo-100 via-slate-50 to-blue-100"
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 180 180" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="90" cy="90" r="76" fill="#EEF2FF" />
        <rect x="32" y="32" width="104" height="114" rx="12" fill="#1E3A8A" />
        <circle cx="122" cy="118" r="24" fill="#E0F2FE" stroke="#2563EB" strokeWidth="6" />
      </svg>
    }
  />
);

/** 4. Character Certificate Standalone Vector */
export const FiveStarCharacterMedalVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <RealisticVectorMedallion
    src={transferCertificateVectorImg}
    alt="Character Certificate Official Seal Medal Vector"
    bgClassName="bg-gradient-to-br from-amber-100 via-yellow-50 to-orange-100"
    scaleClassName="scale-[1.12]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="82" r="46" fill="#F59E0B" stroke="#B45309" strokeWidth="4" />
        <circle cx="80" cy="82" r="32" fill="#FFFBEB" />
      </svg>
    }
  />
);

/** 5. Users & Permissions Hero Vector */
export const SecurityShieldKeysVector: React.FC<{ className?: string }> = ({ className = 'w-20 h-20' }) => (
  <RealisticVectorMedallion
    src={userPermissionsVectorImg}
    alt="Security Shield and Golden Access Keys Vector"
    bgClassName="bg-gradient-to-br from-sky-100 via-blue-100 to-indigo-100"
    scaleClassName="scale-[1.10]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="72" fill="#EFF6FF" />
        <path d="M80 24 L126 40 C126 85, 100 120, 80 136 C60 120, 34 85, 34 40 Z" fill="#1D4ED8" />
      </svg>
    }
  />
);

/** 5a. Developer Crown Vector Emblem for Admin User Rows */
export const DeveloperCrownVector: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <RealisticVectorMedallion
    src={developerCrownVectorImg}
    alt="Developer Admin Royal Crown Emblem"
    bgClassName="bg-gradient-to-br from-amber-100 via-yellow-50 to-orange-100"
    scaleClassName="scale-[1.15]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M3 17 L21 17 L20 20 L4 20 Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1" />
        <path d="M3 17 L4 8 L8.5 13 L12 5 L15.5 13 L20 8 L21 17 Z" fill="#FBBF24" stroke="#B45309" strokeWidth="1" strokeLinejoin="round" />
      </svg>
    }
  />
);

/** 5b. Operator Clerk Vector Emblem for Staff User Rows */
export const OperatorClerkVector: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <RealisticVectorMedallion
    src={operatorClerkVectorImg}
    alt="Operator Staff Badge and Monitor Emblem"
    bgClassName="bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-100"
    scaleClassName="scale-[1.06]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="2" y="3" width="13" height="10" rx="1.5" fill="#0284C7" stroke="#0369A1" strokeWidth="1" />
        <circle cx="18" cy="9" r="3.5" fill="#FED7AA" stroke="#EA580C" strokeWidth="0.8" />
        <path d="M14 18 C14 14, 22 14, 22 18 Z" fill="#2563EB" stroke="#1D4ED8" strokeWidth="0.8" />
      </svg>
    }
  />
);

/** 5c. Cloud Drive Sync Vector Emblem */
export const CloudDriveSyncVector: React.FC<{ className?: string }> = ({ className = 'w-12 h-12' }) => (
  <RealisticVectorMedallion
    src={cloudDriveSyncVectorImg}
    alt="Cloud Drive Sync Storage Emblem"
    bgClassName="bg-gradient-to-br from-sky-100 via-blue-50 to-cyan-100"
    scaleClassName="scale-[1.30]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="32" cy="32" r="30" fill="#E0F2FE" />
        <path d="M46 39H20C15.5 39 12 35.5 12 31C12 26.8 15.2 23.4 19.3 23C20.8 17.8 25.5 14 31.2 14C37.8 14 43.2 19 43.8 25.4C47.8 26 51 29.5 51 33.6C51 36.6 48.8 39 46 39Z" fill="#0284C7" />
      </svg>
    }
  />
);

/** 5d. Database Health & Integrity Shield Vector Emblem */
export const DatabaseHealthShieldVector: React.FC<{ className?: string }> = ({ className = 'w-12 h-12' }) => (
  <RealisticVectorMedallion
    src={databaseHealthShieldVectorImg}
    alt="Database Health Integrity Shield Emblem"
    bgClassName="bg-gradient-to-br from-emerald-100 via-teal-50 to-cyan-100"
    scaleClassName="scale-[1.34]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="32" cy="32" r="30" fill="#ECFDF5" />
        <path d="M32 10L50 17V32C50 43.5 42.3 51.8 32 56C21.7 51.8 14 43.5 14 32V17L32 10Z" fill="#059669" />
        <path d="M24 32L29.5 37.5L40.5 26.5" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    }
  />
);

/** 6. Analytics Statistics: Rising 3D Step-Growth Staircase & Soaring Progress Rocket */
export const EnrollmentGrowthRocketVector: React.FC<{ className?: string }> = ({ className = 'w-24 h-24' }) => (
  <RealisticVectorMedallion
    src={enrollmentGrowthRocketVectorImg}
    alt="Enrollment Growth Rocket and Rising Steps Vector"
    bgClassName="bg-gradient-to-br from-emerald-100 via-sky-50 to-indigo-100"
    scaleClassName="scale-[1.10]"
    className={className}
    fallback={
      <svg className={className} viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="80" cy="80" r="70" fill="#F0FDF4" />
        <rect x="28" y="96" width="28" height="36" rx="4" fill="#3B82F6" />
        <rect x="64" y="76" width="28" height="56" rx="4" fill="#6366F1" />
        <rect x="100" y="54" width="28" height="78" rx="4" fill="#10B981" />
      </svg>
    }
  />
);

/** 7. About Portal Dialog: Govt. Model H.S. School, Dhar Heritage Building Facade */
export const SchoolBuildingFacadeVector: React.FC<{ className?: string }> = ({ className = 'w-full h-36' }) => {
  const [imgError, setImgError] = useState(false);

  if (!imgError) {
    return (
      <span
        className={`relative overflow-hidden rounded-2xl bg-gradient-to-b from-sky-100 via-blue-50 to-emerald-50 dark:from-slate-800 dark:via-slate-800 dark:to-slate-900 border border-sky-200/70 dark:border-slate-700/70 inline-flex items-center justify-center p-1.5 ${className}`}
      >
        <img
          src={aboutSchoolPortalVectorImg}
          alt="Govt. Model Higher Secondary School Dhar Building Vector"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-auto max-w-full object-contain rounded-full select-none pointer-events-none"
        />
      </span>
    );
  }

  return (
    <svg className={className} viewBox="0 0 420 150" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="420" height="150" rx="16" fill="#EFF6FF" />
      <rect x="85" y="54" width="250" height="70" rx="6" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" />
      <polygon points="210,24 166,46 254,46" fill="#DC2626" />
      <rect x="176" y="46" width="68" height="78" rx="3" fill="#FFFFFF" stroke="#B45309" strokeWidth="2" />
    </svg>
  );
};

/** 8. Income Tax & Annual Pay Account (APA) Ledger Medallion Vector (Admin-Only) */
export const IncomeTaxApaVector: React.FC<{ className?: string }> = ({ className = 'w-16 h-16' }) => (
  <span
    className={`relative overflow-hidden rounded-full inline-flex items-center justify-center bg-gradient-to-br from-emerald-100 via-teal-50 to-indigo-100 ring-1 ring-emerald-300/60 ${className}`}
  >
    <svg className="w-[82%] h-[82%]" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="18" y="16" width="66" height="86" rx="8" fill="#FFFFFF" stroke="#0F766E" strokeWidth="4" />
      <rect x="18" y="16" width="66" height="20" rx="6" fill="#0F766E" />
      <line x1="28" y1="48" x2="74" y2="48" stroke="#94A3B8" strokeWidth="4" strokeLinecap="round" />
      <line x1="28" y1="62" x2="66" y2="62" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
      <line x1="28" y1="76" x2="58" y2="76" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
      <circle cx="84" cy="82" r="24" fill="#4F46E5" stroke="#FFFFFF" strokeWidth="3.5" />
      <path d="M76 72H92M76 79H92M82 72C86.5 72 88.5 74.8 88.5 78C88.5 81.5 85.8 84 80.5 84H77L88.5 94" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </span>
);

