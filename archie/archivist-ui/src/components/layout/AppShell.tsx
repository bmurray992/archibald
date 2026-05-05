import Header from './Header';
import Sidebar from './Sidebar';
import MainContent from './MainContent';

type Section = 'dashboard' | 'files' | 'memories' | 'system';

interface Props {
  section: Section;
  onSectionChange: (s: Section) => void;
  renderContent: () => React.ReactNode;
}

// Note: This is a legacy component. The app now uses ArchieAppShell.tsx
export default function AppShell({ section, onSectionChange, renderContent }: Props) {
  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-900">
      <Sidebar section={section} onSectionChange={onSectionChange} />
      <div className="flex flex-1 flex-col">
        <Header />
        <MainContent>{renderContent()}</MainContent>
      </div>
    </div>
  );
}
