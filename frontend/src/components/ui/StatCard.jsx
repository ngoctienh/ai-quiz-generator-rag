import { TONES } from '../../utils/tones.js';
import Icon from './Icon.jsx';

/** Thẻ số liệu: icon màu + nhãn + giá trị. */
export default function StatCard({ icon, label, value, tone = 'indigo', colorValue = false, size = 'lg', gap = 'gap-4' }) {
  const t = TONES[tone];
  return (
    <div className={`card p-5 flex items-center ${gap}`}>
      <div className={`w-10 h-10 rounded-xl ${t.iconBox} flex items-center justify-center shrink-0`}>
        <Icon name={icon} className="w-5 h-5" />
      </div>
      <div>
        <div className="text-xs text-slate-500 font-medium">{label}</div>
        <div className={`${size === 'lg' ? 'text-2xl' : 'text-xl'} font-bold mt-0.5 ${colorValue ? t.text : 'text-slate-900'}`}>
          {value}
        </div>
      </div>
    </div>
  );
}
