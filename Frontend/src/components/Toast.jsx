import { useEffect } from 'react';
import { CheckCircleIcon, XCircleIcon, XMarkIcon } from '@heroicons/react/24/solid';
import { motion, AnimatePresence } from 'framer-motion';

const Toast = ({ message, type = 'success', onClose, duration = 3000 }) => {
  useEffect(() => {
    if (duration) {
      const timer = setTimeout(onClose, duration);
      return () => clearTimeout(timer);
    }
  }, [duration, onClose]);

  const accentBorder =
    type === 'success'
      ? 'border-emerald-500/30 shadow-emerald-500/10'
      : 'border-red-500/30 shadow-red-500/10';
  const iconColor = type === 'success' ? 'text-emerald-400' : 'text-red-400';
  const Icon = type === 'success' ? CheckCircleIcon : XCircleIcon;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -24, scale: 0.96 }}
        transition={{ duration: 0.2 }}
        className={`fixed top-5 right-5 z-50 bg-[#141728]/85 backdrop-blur-xl border border-white/[0.12] ${accentBorder} text-white px-4 py-3 rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] flex items-center gap-3 min-w-[300px] max-w-md`}
      >
        <Icon className={`w-6 h-6 flex-shrink-0 ${iconColor}`} />
        <p className="flex-1 text-sm font-medium text-gray-100">{message}</p>
        <button
          onClick={onClose}
          className="p-1 text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
          aria-label="Close notification"
        >
          <XMarkIcon className="w-4 h-4" />
        </button>
      </motion.div>
    </AnimatePresence>
  );
};

export default Toast;
