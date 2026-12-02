import React, { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { CommandProvider, useCommand } from './context/CommandContext';
import { LandingPage } from './components/LandingPage';
import { LoginPage } from './components/LoginPage';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { OverviewView } from './components/views/OverviewView';
import { LiveMapView } from './components/views/LiveMapView';
import { PersonnelView } from './components/views/PersonnelView';
import { DutyAssignmentView } from './components/views/DutyAssignmentView';
import { GeofencingView } from './components/views/GeofencingView';
import { IncidentsView } from './components/views/IncidentsView';
import { EmergencyAlertsView } from './components/views/EmergencyAlertsView';
import { VideoMonitoringView } from './components/views/VideoMonitoringView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { EventManagementView } from './components/views/EventManagementView';
import { CommunicationView } from './components/views/CommunicationView';
import { AuditLogsView } from './components/views/AuditLogsView';
import { SettingsView } from './components/views/SettingsView';
import { WorkflowWalkthrough } from './components/common/WorkflowWalkthrough';
import { canAccessTab } from './utils/rbac';

const CommandAppContent: React.FC = () => {
  const {
    currentUser,
    isAuthenticated,
    activeTab,
    setActiveTab,
    permissionError,
    clearPermissionError,
  } = useCommand();

  const [viewMode, setViewMode] = useState<'landing' | 'login' | 'dashboard'>('landing');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  // If session restored via valid JWT while on landing/login or logged out while on dashboard
  React.useEffect(() => {
    if (!isAuthenticated && viewMode === 'dashboard') {
      setViewMode('login');
    }
  }, [isAuthenticated, viewMode]);

  if (viewMode === 'landing') {
    return (
      <LandingPage
        onEnterApp={() => setViewMode(isAuthenticated ? 'dashboard' : 'login')}
        onOpenLogin={() => setViewMode('login')}
      />
    );
  }

  if (viewMode === 'login' || !isAuthenticated) {
    return (
      <LoginPage
        onBackToLanding={() => setViewMode('landing')}
        onSuccess={() => setViewMode('dashboard')}
      />
    );
  }

  const renderActiveView = () => {
    if (!canAccessTab(currentUser?.role, activeTab)) {
      return (
        <div className="p-6 max-w-xl mx-auto mt-12 bg-white border border-red-200 rounded-xl shadow-sm text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">Access Restricted by RBAC Policy</h2>
          <p className="text-xs text-slate-600">
            Your active role (<strong>{currentUser?.role}</strong>) is not authorized to view the{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded">{activeTab}</code> module.
          </p>
          <button
            onClick={() => setActiveTab('overview')}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold"
          >
            Return to Dashboard
          </button>
        </div>
      );
    }

    switch (activeTab) {
      case 'overview':
        return <OverviewView />;
      case 'live-map':
        return <LiveMapView />;
      case 'personnel':
        return <PersonnelView />;
      case 'duty-assignments':
        return <DutyAssignmentView />;
      case 'geofencing':
        return <GeofencingView />;
      case 'incidents':
        return <IncidentsView />;
      case 'emergency-alerts':
        return <EmergencyAlertsView />;
      case 'video-monitoring':
        return <VideoMonitoringView />;
      case 'analytics':
        return <AnalyticsView />;
      case 'events':
        return <EventManagementView />;
      case 'communication':
        return <CommunicationView />;
      case 'audit-logs':
        return <AuditLogsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <OverviewView />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans select-none antialiased">
      {/* Top Command Header */}
      <Header
        onToggleSidebar={() => {
          if (window.innerWidth < 1024) {
            setMobileSidebarOpen(prev => !prev);
          } else {
            setSidebarCollapsed(prev => !prev);
          }
        }}
        onOpenNotifications={() => setActiveTab('emergency-alerts')}
      />

      {/* Main Body with Sidebar + View Viewport */}
      <div className="flex-1 flex overflow-hidden">
        {/* Navigation Sidebar */}
        <Sidebar
          collapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        {/* Viewport Content */}
        <main className="flex-1 overflow-y-auto bg-slate-100 relative">
          {permissionError && (
            <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-lg bg-red-50 border border-red-300 text-red-900 text-xs flex items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-red-600 flex-shrink-0" />
                <span className="font-medium">{permissionError}</span>
              </div>
              <button
                onClick={clearPermissionError}
                className="p-1 text-red-600 hover:bg-red-100 rounded"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {renderActiveView()}
        </main>
      </div>

      {/* Evaluator Interactive Stepper / Walkthrough Helper */}
      <WorkflowWalkthrough />
    </div>
  );
};

export function App() {
  return (
    <CommandProvider>
      <CommandAppContent />
    </CommandProvider>
  );
}

export default App;
