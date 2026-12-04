import Icon from '../../components/ui/Icon.jsx';

export default function UnderConstruction() {
  return (
    <div className="card p-10 text-center text-xs text-slate-400">
      <Icon name="construction" className="w-10 h-10 mx-auto mb-3 text-slate-300" />
      <div className="text-sm font-semibold">Màn hình đang được phát triển</div>
    </div>
  );
}
