import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ActiveTab,
  FilterOptions,
  HeatmapConfig,
  ManualSyncResult,
  PrintReportConfig,
  SharePointCompetencyDef,
  SkillItem,
  SyncState,
  TeamMember
} from './types/skills';

import {
  buildCompetencyDefMap,
  computeSkillStats,
  getEvaluatedScore,
  isRatedLevel,
  normalizeRating
} from './utils/competencyUtils';
import { Header } from './components/Header';
import { StatsOverview } from './components/StatsOverview';
import { FilterBar } from './components/FilterBar';
import { SkillMatrixTable } from './components/SkillMatrixTable';
import { RealtimeCharts } from './components/RealtimeCharts';
import { MemberProfileModal } from './components/MemberProfileModal';
import { CompetencyDefinitionModal } from './components/CompetencyDefinitionModal';
import { ENTERPRISE_STACK_ORDER, SortOrganizeModal, SortStrategy } from './components/SortOrganizeModal';
import { HeatmapConfigModal, DEFAULT_HEATMAP_CONFIG } from './components/HeatmapConfigModal';
import { PrintReportView, createDefaultPrintConfig } from './components/PrintReportView';
import { PrintCustomizationModal } from './components/PrintCustomizationModal';
import { AdminPage } from './components/AdminPage';
import { LoginPage } from './components/LoginPage';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthUser, canExportOrSync } from './types/auth';
import { auth, signOut } from './firebase';
import { exportSkillsToCSV, exportSkillsToExcel } from './utils/exportUtils';
import { recordPageAccess } from './utils/accessLogger';
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, X } from 'lucide-react';

const normalizePath = (path: string): string => {
  const trimmed = (path || '/').replace(/\/+$/, '');
  return trimmed || '/';
};

const AVATAR_PALETTE = [
  'from-blue-600 to-indigo-700',
  'from-emerald-600 to-teal-700',
  'from-amber-600 to-orange-700',
  'from-sky-600 to-indigo-800',
  'from-violet-600 to-purple-800',
  'from-cyan-600 to-blue-700',
  'from-rose-600 to-pink-700',
  'from-indigo-600 to-blue-800'
];

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(() =>
    normalizePath(window.location.pathname)
  );

  // Global in-memory auth state (never stored in localStorage/sessionStorage)
  const [authStatusLoading, setAuthStatusLoading] = useState<boolean>(true);
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authNotice, setAuthNotice] = useState<string>('');

  // Sync browser Back/Forward navigation
  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = useCallback((targetPath: string) => {
    const next = normalizePath(targetPath);
    if (normalizePath(window.location.pathname) !== next) {
      window.history.pushState({}, '', next);
    }
    setCurrentPath(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Check whether first-run Super Admin setup is required
  useEffect(() => {
    let cancelled = false;
    async function checkAuthStatus() {
      try {
        const res = await fetch('/api/auth/status', { cache: 'no-store' });
        const data = await res.json();
        if (!cancelled && res.ok && data.success) {
          setNeedsSetup(Boolean(data.needsSetup));
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setAuthStatusLoading(false);
      }
    }
    checkAuthStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  // Automatically record website access (IP, timestamp, path, browser/OS/device) to Firebase Firestore & server
  useEffect(() => {
    recordPageAccess(currentPath, authToken);
  }, [currentPath, authToken]);

  const handleAuthSuccess = useCallback(
    (token: string, user: AuthUser) => {
      setAuthToken(token);
      setCurrentUser(user);
      setNeedsSetup(false);
      setAuthNotice('');
      if (currentPath === '/login') {
        navigateTo('/');
      }
    },
    [currentPath, navigateTo]
  );

  const handleSessionExpired = useCallback(() => {
    setAuthToken(null);
    setCurrentUser(null);
    setIsChangePasswordModalOpen(false);
    setAuthNotice('Phiên đăng nhập đã hết hạn hoặc tài khoản vừa bị thay đổi. Vui lòng đăng nhập lại.');
    signOut(auth).catch(() => {});
  }, []);

  const handleLogout = useCallback(async () => {
    const tokenToRevoke = authToken;
    setAuthToken(null);
    setCurrentUser(null);
    setIsChangePasswordModalOpen(false);
    setAuthNotice('');
    await signOut(auth).catch(() => {});
    if (tokenToRevoke) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenToRevoke}` }
        });
      } catch {
        // ignore
      }
    }
    navigateTo('/login');
  }, [authToken, navigateTo]);

  // Ensure permanent light theme mode and clear any legacy mock/custom localStorage caches
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'light');
    try {
      localStorage.removeItem('skill_matrix_theme');
      localStorage.removeItem('skill_matrix_custom_skills');
      localStorage.removeItem('skill_matrix_custom_members');
      localStorage.removeItem('skill_matrix_custom_projects');
    } catch {}
  }, []);

  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [competencyDefs, setCompetencyDefs] = useState<SharePointCompetencyDef[]>([]);
  const [isLoadingMatrix, setIsLoadingMatrix] = useState<boolean>(true);

  const [activeTab, setActiveTab] = useState<ActiveTab>('matrix');
  const [groupByDomain, setGroupByDomain] = useState<boolean>(true);

  // Sync state & View Modals
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isCompetencyModalOpen, setIsCompetencyModalOpen] = useState<boolean>(false);
  const [syncToast, setSyncToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isSortModalOpen, setIsSortModalOpen] = useState<boolean>(false);
  const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState<boolean>(false);
  const [selectedProfileMember, setSelectedProfileMember] = useState<TeamMember | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success', durationMs = 5000) => {
    setSyncToast({ message, type });
    setTimeout(() => {
      setSyncToast(prev => (prev?.message === message ? null : prev));
    }, durationMs);
  }, []);

  // Visual Heatmap Customization state (display-only preference)
  const [heatmapConfig, setHeatmapConfig] = useState<HeatmapConfig>(() => {
    try {
      const saved = localStorage.getItem('skill_matrix_heatmap_config');
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return DEFAULT_HEATMAP_CONFIG;
  });
  const [isHeatmapConfigModalOpen, setIsHeatmapConfigModalOpen] = useState<boolean>(false);

  const handleSaveHeatmapConfig = (updated: HeatmapConfig) => {
    setHeatmapConfig(updated);
    try {
      localStorage.setItem('skill_matrix_heatmap_config', JSON.stringify(updated));
    } catch {
      // ignore
    }
    showToast('Đã cập nhật tùy biến hiển thị màu sắc Heatmap thành công!', 'success', 3500);
  };

  // Print & PDF Customization state
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [printConfig, setPrintConfig] = useState<PrintReportConfig>(() =>
    createDefaultPrintConfig([], [])
  );

  // Dynamic domains list strictly from synced SharePoint skills
  const currentDomains = useMemo(() => {
    return Array.from(new Set(skills.map(s => s.domain).filter(Boolean))).sort();
  }, [skills]);

  const competencyDefMap = useMemo(
    () => buildCompetencyDefMap(competencyDefs),
    [competencyDefs]
  );

  const handleOpenPrintModal = (customPresetConfig?: Partial<PrintReportConfig>) => {
    if (customPresetConfig) {
      setPrintConfig(prev => ({
        ...prev,
        ...customPresetConfig,
        visibleColumns: {
          ...prev.visibleColumns,
          ...(customPresetConfig.visibleColumns || {})
        }
      }));
    } else if (filter.selectedDomain !== 'all') {
      setPrintConfig(prev => ({
        ...prev,
        selectedDomains: [filter.selectedDomain],
        departmentTitle: `BÁO CÁO NĂNG LỰC PHÂN KHÚC: ${filter.selectedDomain.toUpperCase()}`
      }));
    }
    setIsPrintModalOpen(true);
  };

  const handleSavePrintConfig = (updated: PrintReportConfig) => {
    setPrintConfig(updated);
  };

  const handleExecutePrint = (finalConfig: PrintReportConfig) => {
    setPrintConfig(finalConfig);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  // Filter state
  const [filter, setFilter] = useState<FilterOptions>({
    searchQuery: '',
    selectedDomain: 'all',
    selectedMember: 'all',
    selectedProject: 'all',
    minLevel: 'all',
    roleStatus: 'all',
    sortBy: 'id',
    sortOrder: 'asc'
  });

  // Apply synced SharePoint skills & members strictly without inferring or inventing attributes
  const updateSkillsAndMembersFromSync = useCallback(
    (
      syncedSkills: SkillItem[],
      syncedMembers?: string[],
      syncedCompDefs?: SharePointCompetencyDef[]
    ) => {
      const orderedMemberNames: string[] = [];
      const seenNormalized = new Set<string>();

      const pushMember = (rawName: string) => {
        const clean = (rawName || '').trim();
        if (!clean) return;
        const norm = clean.toLowerCase();
        if (!seenNormalized.has(norm)) {
          seenNormalized.add(norm);
          orderedMemberNames.push(clean);
        }
      };

      if (Array.isArray(syncedMembers) && syncedMembers.length > 0) {
        syncedMembers.forEach(pushMember);
      } else {
        syncedSkills.forEach(s => {
          if (s.ratings) {
            Object.keys(s.ratings).forEach(pushMember);
          }
        });
      }

      const activeMemberSet = new Set(orderedMemberNames);

      const cleanedSkills: SkillItem[] = syncedSkills.map(s => {
        const cleanRatings: Record<string, SkillItem['ratings'][string]> = {};
        if (orderedMemberNames.length > 0) {
          orderedMemberNames.forEach(mName => {
            cleanRatings[mName] = normalizeRating(s.ratings?.[mName]);
          });
        } else if (s.ratings) {
          Object.entries(s.ratings).forEach(([k, v]) => {
            cleanRatings[k] = normalizeRating(v);
          });
        }

        const normalizeRoleMember = (val?: string) => {
          const cleanVal = (val || '').trim();
          if (!cleanVal || activeMemberSet.size === 0) return cleanVal;
          return activeMemberSet.has(cleanVal) ? cleanVal : '';
        };

        return {
          ...s,
          domain: (s.domain || '').trim(),
          skill: (s.skill || '').trim(),
          ratings: cleanRatings,
          owner: normalizeRoleMember(s.owner),
          backup: normalizeRoleMember(s.backup),
          sme: normalizeRoleMember(s.sme),
          evidence: (s.evidence || '').trim()
        };
      });

      setSkills(cleanedSkills);

      if (Array.isArray(syncedCompDefs)) {
        setCompetencyDefs(syncedCompDefs);
      }

      const updatedMemberList: TeamMember[] = orderedMemberNames.map((name, idx) => {
        const slug =
          name
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || `member-${idx + 1}`;

        return {
          id: slug,
          name,
          avatarColor: AVATAR_PALETTE[idx % AVATAR_PALETTE.length],
          primaryDomains: []
        };
      });

      setMembers(updatedMemberList);

      // Keep filters, modal selection, and print config aligned with active SharePoint columns/domains
      const domainList = Array.from(new Set(cleanedSkills.map(s => s.domain).filter(Boolean))).sort();
      setFilter(prev =>
        prev.selectedMember !== 'all' && !activeMemberSet.has(prev.selectedMember)
          ? { ...prev, selectedMember: 'all' }
          : prev
      );
      setSelectedProfileMember(prev =>
        prev && !activeMemberSet.has(prev.name) ? null : prev
      );
      setPrintConfig(prev => {
        const currentMemSet = new Set(prev.visibleColumns.members);
        const retainedMembers = prev.visibleColumns.members.filter(m => activeMemberSet.has(m));
        const newMembers = orderedMemberNames.filter(m => !currentMemSet.has(m));
        const finalMembers =
          prev.visibleColumns.members.length === 0 ? orderedMemberNames : [...retainedMembers, ...newMembers];

        const prevDomainSet = new Set(prev.selectedDomains);
        const retainedDomains = prev.selectedDomains.filter(d => domainList.includes(d));
        const finalDomains =
          prev.selectedDomains.length === 0
            ? domainList
            : [...retainedDomains, ...domainList.filter(d => !prevDomainSet.has(d))];

        return {
          ...prev,
          selectedDomains: finalDomains,
          visibleColumns: {
            ...prev.visibleColumns,
            members: finalMembers
          }
        };
      });
    },
    []
  );

  // Fetch initial matrix strictly from server-side SharePoint cache (authenticated)
  const fetchBackendData = useCallback(async () => {
    if (!authToken) {
      setIsLoadingMatrix(false);
      return;
    }
    setIsLoadingMatrix(true);
    try {
      const res = await fetch('/api/matrix', {
        headers: { Authorization: `Bearer ${authToken}` },
        cache: 'no-store'
      });
      if (res.status === 401) {
        handleSessionExpired();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (data.state) {
          setSyncState(data.state);
        }
        const compDefs = data.competencyDefinitions || data.state?.competencyDefinitions || [];
        if (Array.isArray(data.skills)) {
          updateSkillsAndMembersFromSync(data.skills, data.members, compDefs);
        }
      }
    } catch {
      // Backend unreachable
    } finally {
      setIsLoadingMatrix(false);
    }
  }, [authToken, handleSessionExpired, updateSkillsAndMembersFromSync]);

  useEffect(() => {
    if (authToken) {
      fetchBackendData();
    }
  }, [authToken, fetchBackendData]);

  const formatSyncToast = (data: ManualSyncResult, fallbackMsg: string) => {
    const baseMsg = data.message || fallbackMsg;
    const memberNotes: string[] = [];
    if (data.addedMembers && data.addedMembers.length > 0) {
      memberNotes.push(`Thêm thành viên: ${data.addedMembers.join(', ')}`);
    }
    if (data.removedMembers && data.removedMembers.length > 0) {
      memberNotes.push(`Xóa thành viên: ${data.removedMembers.join(', ')}`);
    }
    return memberNotes.length > 0 ? `${baseMsg} (${memberNotes.join(' · ')})` : baseMsg;
  };

  // One-click pull update from pre-configured SharePoint source (Manager+)
  const handleOneClickUpdate = async (): Promise<void> => {
    if (isSyncing || !authToken) return;
    setIsSyncing(true);
    try {
      const res = await fetch('/api/manual-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ force: true })
      });
      if (res.status === 401) {
        handleSessionExpired();
        return;
      }
      const data: ManualSyncResult = await res.json();
      if (data.success && Array.isArray(data.skills)) {
        const compDefs = data.competencyDefinitions || (data as any).state?.competencyDefinitions || [];
        updateSkillsAndMembersFromSync(data.skills, data.members, compDefs);
        if ((data as any).state) {
          setSyncState((data as any).state);
        }
        showToast(formatSyncToast(data, 'Đã cập nhật dữ liệu mới nhất từ SharePoint thành công!'), 'success', 6000);
      } else {
        showToast(data.error || 'Không thể cập nhật dữ liệu từ SharePoint đã cấu hình.', 'error', 7000);
      }
    } catch (err: any) {
      showToast(err?.message || 'Lỗi kết nối khi cập nhật dữ liệu từ SharePoint.', 'error', 7000);
    } finally {
      setIsSyncing(false);
    }
  };

  // View-only sorting of displayed skills in memory
  const handleSortSkills = (strategy: SortStrategy) => {
    const sorted = [...skills];

    const getAvgScore = (item: SkillItem) => computeSkillStats(item, members).avgScore ?? -1;

    switch (strategy) {
      case 'enterprise_stack':
        sorted.sort((a, b) => {
          let idxA = ENTERPRISE_STACK_ORDER.indexOf(a.domain);
          let idxB = ENTERPRISE_STACK_ORDER.indexOf(b.domain);
          if (idxA === -1) idxA = 99;
          if (idxB === -1) idxB = 99;
          if (idxA !== idxB) return idxA - idxB;
          return a.skill.localeCompare(b.skill);
        });
        break;

      case 'domain_az':
        sorted.sort((a, b) => {
          const dComp = a.domain.localeCompare(b.domain);
          if (dComp !== 0) return dComp;
          return a.skill.localeCompare(b.skill);
        });
        break;

      case 'skill_az':
        sorted.sort((a, b) => a.skill.localeCompare(b.skill));
        break;

      case 'score_desc':
        sorted.sort((a, b) => getAvgScore(b) - getAvgScore(a));
        break;

      case 'score_asc':
        sorted.sort((a, b) => getAvgScore(a) - getAvgScore(b));
        break;
    }

    setSkills(sorted);
    showToast('Đã sắp xếp thứ tự hiển thị bảng kỹ năng (chế độ chỉ xem).', 'success', 3500);
  };

  // Filter skills based on criteria (strictly evaluating actual rated cells)
  const filteredSkills = useMemo(() => {
    return skills.filter(item => {
      if (filter.searchQuery.trim()) {
        const q = filter.searchQuery.toLowerCase().trim();
        const matchName = item.skill.toLowerCase().includes(q);
        const matchDomain = item.domain.toLowerCase().includes(q);
        const matchOwner = (item.owner || '').toLowerCase().includes(q);
        const matchSME = (item.sme || '').toLowerCase().includes(q);
        if (!matchName && !matchDomain && !matchOwner && !matchSME) return false;
      }

      if (filter.selectedDomain !== 'all' && item.domain !== filter.selectedDomain) {
        return false;
      }

      if (filter.selectedMember !== 'all') {
        const rawRating = item.ratings[filter.selectedMember];
        if (!isRatedLevel(rawRating)) return false;
        if (filter.minLevel !== 'all') {
          const reqScore = getEvaluatedScore(filter.minLevel) ?? 0;
          const memScore = getEvaluatedScore(rawRating) ?? 0;
          if (memScore < reqScore) return false;
        }
      } else if (filter.minLevel !== 'all') {
        const reqScore = getEvaluatedScore(filter.minLevel) ?? 0;
        const hasMember = members.some(m => {
          const score = getEvaluatedScore(item.ratings[m.name]);
          return score !== null && score >= reqScore;
        });
        if (!hasMember) return false;
      }

      if (filter.roleStatus === 'pending_only' && item.status !== 'pending') return false;
      if (filter.roleStatus === 'has_owner' && !item.owner) return false;
      if (filter.roleStatus === 'no_owner' && item.owner) return false;
      if (filter.roleStatus === 'has_backup' && !item.backup) return false;
      if (filter.roleStatus === 'no_backup' && item.backup) return false;
      if (filter.roleStatus === 'has_sme' && !item.sme) return false;
      if (filter.roleStatus === 'no_sme' && item.sme) return false;
      if (filter.roleStatus === 'risk_spof') {
        const isSPOF = (item.sme || item.owner) && !item.backup;
        if (!isSPOF) return false;
      }
      if (filter.roleStatus === 'fully_covered') {
        if (!item.sme || !item.backup) return false;
      }

      return true;
    });
  }, [skills, filter, members]);

  const handleResetFilters = () => {
    setFilter({
      searchQuery: '',
      selectedDomain: 'all',
      selectedMember: 'all',
      selectedProject: 'all',
      minLevel: 'all',
      roleStatus: 'all',
      sortBy: 'id',
      sortOrder: 'asc'
    });
  };

  const handleKPIFilterClick = (type: 'spof' | 'ready' | 'all') => {
    setActiveTab('matrix');
    if (type === 'spof') {
      setFilter(prev => ({ ...prev, roleStatus: 'risk_spof' }));
    } else if (type === 'ready') {
      setFilter(prev => ({ ...prev, minLevel: 'L2' }));
    } else {
      handleResetFilters();
    }
  };

  const handleFilterMember = (memberName: string) => {
    setFilter(prev => ({ ...prev, selectedMember: memberName }));
    setActiveTab('matrix');
  };

  const handleOpenMemberProfile = (memberName: string) => {
    const mem = members.find(m => m.name === memberName);
    if (mem) {
      setSelectedProfileMember(mem);
    }
  };

  if (authStatusLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-700 font-sans">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
          <p className="text-xs font-semibold text-slate-600">Đang kiểm tra trạng thái hệ thống...</p>
        </div>
      </div>
    );
  }

  if (!authToken || !currentUser || currentPath === '/login') {
    return (
      <ErrorBoundary onResetHome={() => navigateTo('/')}>
        <LoginPage
          needsSetup={needsSetup}
          initialError={authNotice}
          onAuthSuccess={handleAuthSuccess}
        />
      </ErrorBoundary>
    );
  }

  if (currentPath === '/admin') {
    return (
      <ErrorBoundary onResetHome={() => navigateTo('/')}>
        <AdminPage
          authToken={authToken}
          currentUser={currentUser}
          onUserUpdated={setCurrentUser}
          onAuthRefreshed={(newToken, updatedUser) => {
            setAuthToken(newToken);
            setCurrentUser(updatedUser);
          }}
          onNavigateHome={() => navigateTo('/')}
          onLogout={handleLogout}
          onSessionExpired={handleSessionExpired}
        />
      </ErrorBoundary>
    );
  }

  const allowEmptyStateUpdate = canExportOrSync(currentUser.role);

  return (
    <ErrorBoundary onResetHome={() => navigateTo('/')}>
      <div
        data-theme="light"
        className="min-h-screen flex flex-col font-sans bg-slate-50 text-slate-900 transition-colors duration-150"
      >
      {/* Toast Notification Banner */}
      {syncToast && (
        <div
          className={`px-4 py-2 text-xs flex items-center justify-between no-print animate-in slide-in-from-top duration-200 ${
            syncToast.type === 'error' ? 'bg-rose-800 text-white' : 'bg-indigo-900 text-white'
          }`}
        >
          <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {syncToast.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span className="font-medium">{syncToast.message}</span>
            </div>
            <button
              onClick={() => setSyncToast(null)}
              className="text-white/80 hover:text-white p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 1. Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onExportCSV={() => exportSkillsToCSV(filteredSkills, members, competencyDefs)}
        onExportExcel={() => exportSkillsToExcel(skills, members, competencyDefs)}
        onPrintPDF={handleOpenPrintModal}
        totalSkills={skills.length}
        totalMembers={members.length}
        isSyncing={isSyncing}
        lastSyncTime={syncState?.lastSyncTime}
        onUpdateFromSharePoint={handleOneClickUpdate}
        onOpenCompetencyModal={() => setIsCompetencyModalOpen(true)}
        onOpenAdmin={() => navigateTo('/admin')}
        onOpenChangePassword={() => setIsChangePasswordModalOpen(true)}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      {/* 2. Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {isLoadingMatrix ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
            <p className="text-sm font-semibold text-slate-700">Đang tải dữ liệu thực tế từ SharePoint...</p>
          </div>
        ) : skills.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto border border-indigo-200">
              <RefreshCw className={`w-6 h-6 ${isSyncing ? 'animate-spin' : ''}`} />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">Chưa có dữ liệu đồng bộ từ file SharePoint</h2>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Hệ thống chỉ hiển thị dữ liệu thực tế từ file Excel SharePoint đã khai báo sẵn.
              </p>
            </div>
            {allowEmptyStateUpdate && (
              <button
                type="button"
                onClick={handleOneClickUpdate}
                disabled={isSyncing}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg shadow-xs cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Đang Update...' : 'Update'}</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {activeTab === 'matrix' && (
              <div className="space-y-4">
                <StatsOverview
                  skills={skills}
                  members={members}
                  onFilterClick={handleKPIFilterClick}
                />

                <FilterBar
                  filter={filter}
                  setFilter={setFilter}
                  domains={currentDomains}
                  members={members}
                  totalCount={skills.length}
                  filteredCount={filteredSkills.length}
                  skills={skills}
                  onReset={handleResetFilters}
                />

                <SkillMatrixTable
                  skills={filteredSkills}
                  members={members}
                  competencyDefs={competencyDefs}
                  groupByDomain={groupByDomain}
                  setGroupByDomain={setGroupByDomain}
                  onSelectMember={handleOpenMemberProfile}
                  onOpenSortModal={() => setIsSortModalOpen(true)}
                  onOpenCompetencyModal={() => setIsCompetencyModalOpen(true)}
                  heatmapConfig={heatmapConfig}
                  onUpdateHeatmapConfig={handleSaveHeatmapConfig}
                  onOpenHeatmapConfigModal={() => setIsHeatmapConfigModalOpen(true)}
                />
              </div>
            )}

            {activeTab === 'charts' && (
              <RealtimeCharts
                skills={skills}
                members={members}
                competencyDefs={competencyDefs}
                onOpenPrintModal={allowEmptyStateUpdate ? handleOpenPrintModal : undefined}
              />
            )}
          </>
        )}
      </main>

      {/* 3. Footer */}
      <footer className="bg-white border-t border-slate-200 py-6 text-center text-xs text-slate-500 no-print mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/vidaco_logo_ceade89e.png"
              alt="VIDACO Logo"
              className="h-6 w-auto object-contain opacity-85"
            />
            <span className="font-bold text-slate-700">Viendat Technology & Systems Integration</span>
            <span>·</span>
            <span>{currentDomains.length} Domains · {skills.length} Kỹ Năng</span>
          </div>
          <div className="flex items-center gap-2 text-slate-400">
            <span className="w-2 h-2 rounded-full bg-indigo-500" />
            <span>Chỉ xem · Dữ liệu thực tế từ SharePoint</span>
          </div>
        </div>
      </footer>

      {/* 4. View & Sync Modals */}
      <MemberProfileModal
        member={selectedProfileMember}
        onClose={() => setSelectedProfileMember(null)}
        skills={skills}
        competencyDefs={competencyDefs}
        onFilterMember={handleFilterMember}
      />

      <CompetencyDefinitionModal
        isOpen={isCompetencyModalOpen}
        onClose={() => setIsCompetencyModalOpen(false)}
        competencyDefs={competencyDefs}
        onExportExcel={() => exportSkillsToExcel(skills, members, competencyDefs)}
      />

      <SortOrganizeModal
        isOpen={isSortModalOpen}
        onClose={() => setIsSortModalOpen(false)}
        onApplySort={handleSortSkills}
      />

      <HeatmapConfigModal
        isOpen={isHeatmapConfigModalOpen}
        onClose={() => setIsHeatmapConfigModalOpen(false)}
        config={heatmapConfig}
        competencyDefMap={competencyDefMap}
        onSaveConfig={handleSaveHeatmapConfig}
      />

      <PrintCustomizationModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        skills={skills}
        members={members}
        domains={currentDomains}
        competencyDefs={competencyDefs}
        currentConfig={printConfig}
        onSaveConfig={handleSavePrintConfig}
        onPrint={handleExecutePrint}
      />

      <ChangePasswordModal
        isOpen={isChangePasswordModalOpen}
        onClose={() => setIsChangePasswordModalOpen(false)}
        authToken={authToken}
        currentUser={currentUser}
        onSessionExpired={handleSessionExpired}
        onAuthRefreshed={(newToken, updatedUser) => {
          setAuthToken(newToken);
          setCurrentUser(updatedUser);
        }}
        onSuccess={(msg) => showToast(msg, 'success', 4000)}
      />

      {/* 5. Print-Only Report Container */}
      <PrintReportView
        skills={skills}
        members={members}
        competencyDefs={competencyDefs}
        config={printConfig}
      />
      </div>
    </ErrorBoundary>
  );
}
