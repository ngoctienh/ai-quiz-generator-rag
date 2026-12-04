import AAiConfig from './pages/AAiConfig.jsx';
import AClasses from './pages/AClasses.jsx';
import ADashboard from './pages/ADashboard.jsx';
import AMonitor from './pages/AMonitor.jsx';
import APerms from './pages/APerms.jsx';
import AStudents from './pages/AStudents.jsx';
import ATeachers from './pages/ATeachers.jsx';
import AVectorDb from './pages/AVectorDb.jsx';
import Profile from './pages/Profile.jsx';
import UnderConstruction from './pages/UnderConstruction.jsx';

export { UnderConstruction };

export const SCREENS = {
  'a-dashboard': ADashboard,
  'a-students': AStudents,
  'a-teachers': ATeachers,
  'a-classes': AClasses,
  'a-perms': APerms,
  'a-ai-config': AAiConfig,
  'a-monitor': AMonitor,
  'a-vectordb': AVectorDb,
  'profile': Profile,
};
