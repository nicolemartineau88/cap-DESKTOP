/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { DesktopLayout } from './layouts/DesktopLayout.tsx';

// Page Imports
import { Dashboard } from './pages/Dashboard.tsx';
import { ApiProviders } from './pages/ApiProviders.tsx';
import { AiProviders } from './pages/AiProviders.tsx';
import { BlurtAccounts } from './pages/BlurtAccounts.tsx';
import { SupabaseManager } from './pages/SupabaseManager.tsx';
import { ArticleEditor } from './pages/ArticleEditor.tsx';
import { Preview } from './pages/Preview.tsx';
import { Scheduler } from './pages/Scheduler.tsx';
import { Logs } from './pages/Logs.tsx';
import { SettingsPage } from './pages/Settings.tsx';
import { About } from './pages/About.tsx';
import { StyleManager } from './pages/StyleManager.tsx';
import TopicManager from './pages/TopicManager.tsx';

const AppContent: React.FC = () => {
  const { activePage } = useApp();

  const renderActivePage = () => {
    switch (activePage) {
      case 'dashboard':
        return <Dashboard />;
      case 'api-providers':
        return <ApiProviders />;
      case 'ai-providers':
        return <AiProviders />;
      case 'style-manager':
        return <StyleManager />;
      case 'topic-manager':
        return <TopicManager />;
      case 'blurt-accounts':
        return <BlurtAccounts />;
      case 'supabase-manager':
        return <SupabaseManager />;
      case 'article-editor':
        return <ArticleEditor />;
      case 'preview':
        return <Preview />;
      case 'scheduler':
        return <Scheduler />;
      case 'logs':
        return <Logs />;
      case 'settings':
        return <SettingsPage />;
      case 'about':
        return <About />;
      default:
        return <Dashboard />;
    }
  };

  return <DesktopLayout>{renderActivePage()}</DesktopLayout>;
};

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
