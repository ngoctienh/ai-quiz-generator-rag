import {
  Activity, AlertCircle, AlertTriangle, ArrowLeft, Award, BarChart3, BookOpen, Bot,
  Check, CheckCircle, CheckCircle2, Clock, Compass, Construction, Database, Eye, EyeOff,
  FileText, FileUp, FolderOpen, GraduationCap, HardDrive, Home, Info, Key, Layers,
  ListChecks, Lock, LogIn, LogOut, Mail, MessageCircle, MessageSquare, PenLine, Play,
  PlayCircle, Plus, RefreshCw, Rocket, Save, School, Search, Send, Settings2, ShieldCheck,
  Sparkles, ThumbsUp, Timer, UploadCloud, UserCheck, UserCog, UserPlus, Users, X, Zap,
} from 'lucide-react';

// Tên kebab-case (như `data-lucide` trong bản HTML) -> component lucide-react
const ICONS = {
  'activity': Activity,
  'alert-circle': AlertCircle,
  'alert-triangle': AlertTriangle,
  'arrow-left': ArrowLeft,
  'award': Award,
  'bar-chart-3': BarChart3,
  'book-open': BookOpen,
  'bot': Bot,
  'check': Check,
  'check-circle': CheckCircle,
  'check-circle-2': CheckCircle2,
  'clock': Clock,
  'compass': Compass,
  'construction': Construction,
  'database': Database,
  'eye': Eye,
  'eye-off': EyeOff,
  'file-text': FileText,
  'file-up': FileUp,
  'folder-open': FolderOpen,
  'graduation-cap': GraduationCap,
  'hard-drive': HardDrive,
  'home': Home,
  'info': Info,
  'key': Key,
  'layers': Layers,
  'list-checks': ListChecks,
  'lock': Lock,
  'log-in': LogIn,
  'log-out': LogOut,
  'mail': Mail,
  'message-circle': MessageCircle,
  'message-square': MessageSquare,
  'pen-line': PenLine,
  'play': Play,
  'play-circle': PlayCircle,
  'plus': Plus,
  'refresh-cw': RefreshCw,
  'rocket': Rocket,
  'save': Save,
  'school': School,
  'search': Search,
  'send': Send,
  'settings-2': Settings2,
  'shield-check': ShieldCheck,
  'sparkles': Sparkles,
  'thumbs-up': ThumbsUp,
  'timer': Timer,
  'upload-cloud': UploadCloud,
  'user-check': UserCheck,
  'user-cog': UserCog,
  'user-plus': UserPlus,
  'users': Users,
  'x': X,
  'zap': Zap,
};

export default function Icon({ name, className = 'w-4 h-4', ...props }) {
  const Cmp = ICONS[name];
  if (!Cmp) {
    if (import.meta.env.DEV) console.warn(`[Icon] Chưa đăng ký icon "${name}"`);
    return null;
  }
  return <Cmp className={className} {...props} />;
}
