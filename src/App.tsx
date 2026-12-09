import { HashRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { ErrorBoundary } from './components/ErrorBoundary'
import { AppsPage } from './pages/AppsPage'
import { CountdownEditorPage } from './pages/CountdownEditorPage'
import { CountdownsPage } from './pages/CountdownsPage'
import { DashboardPage } from './pages/DashboardPage'
import { SettingsPage } from './pages/SettingsPage'
import { TimetablePage } from './pages/TimetablePage'
import { TodosPage } from './pages/TodosPage'
import { TransferPage } from './pages/TransferPage'
import { WatchPage } from './pages/WatchPage'

export function App() {
  return (
    <ErrorBoundary>
      <HashRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="apps" element={<AppsPage />} />
            <Route path="timetable" element={<TimetablePage />} />
            <Route path="countdowns" element={<CountdownsPage />} />
            <Route path="countdowns/new" element={<CountdownEditorPage />} />
            <Route path="countdowns/:id/edit" element={<CountdownEditorPage />} />
            <Route path="todos" element={<TodosPage />} />
            <Route path="watch" element={<WatchPage />} />
            <Route path="transfer" element={<TransferPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<DashboardPage />} />
          </Route>
        </Routes>
      </HashRouter>
    </ErrorBoundary>
  )
}
