import { DataProvider } from '../context/DataContext.jsx';
import { AppProvider } from '../context/AppContext.jsx';
import { ModalProvider } from '../context/ModalContext.jsx';
import { ToastProvider } from '../context/ToastContext.jsx';
import AppLayout from '../components/layout/AppLayout.jsx';
import ModalHost from '../components/modals/ModalHost.jsx';

export default function AdminRoutes() {
  return (
    <ToastProvider>
      <DataProvider>
        <AppProvider>
          <ModalProvider>
            <AppLayout />
            <ModalHost />
          </ModalProvider>
        </AppProvider>
      </DataProvider>
    </ToastProvider>
  );
}
