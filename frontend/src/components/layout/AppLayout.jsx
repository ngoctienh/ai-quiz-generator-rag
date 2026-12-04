import { useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { SCREENS, UnderConstruction } from '../../admin/index.js';
import Sidebar from './Sidebar.jsx';
import Topbar from './Topbar.jsx';

/** Tầng 3: khung ứng dụng sau đăng nhập = Topbar + Sidebar + vùng nội dung. */
export default function AppLayout() {
  const { view } = useApp();
  const mainRef = useRef(null);
  const Screen = SCREENS[view] ?? UnderConstruction;

  // Về đầu trang khi đổi màn hình
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [view]);

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[#f8fafc]">
      <Topbar />
      <div className="flex-1 flex overflow-hidden">
        <Sidebar />
        <main ref={mainRef} className="flex-1 overflow-y-auto p-5 md:p-7">
          {/* key={view} để chạy lại animation slide-in mỗi lần đổi màn hình */}
          <div key={view} className="max-w-5xl mx-auto space-y-5 slide-in">
            <Screen />
          </div>
        </main>
      </div>
    </div>
  );
}
