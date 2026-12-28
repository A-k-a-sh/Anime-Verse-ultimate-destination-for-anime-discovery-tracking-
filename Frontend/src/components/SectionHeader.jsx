import { Link } from 'react-router-dom';
import { ChevronRightIcon } from '@heroicons/react/24/outline';

const ACCENT_STYLES = {
  primary: {
    pill: 'bg-primary/20 text-primary',
    link: 'text-primary hover:text-primary/80',
  },
  purple: {
    pill: 'bg-purple-500/20 text-purple-400',
    link: 'text-purple-400 hover:text-purple-300',
  },
  amber: {
    pill: 'bg-amber-500/20 text-amber-400',
    link: 'text-amber-400 hover:text-amber-300',
  },
};

const SectionHeader = ({
  title,
  subtitle,
  linkTo,
  linkText = 'View All',
  icon: Icon,
  accent = 'primary',
}) => {
  const accentStyle = ACCENT_STYLES[accent] || ACCENT_STYLES.primary;

  return (
    <div className="flex items-center justify-between gap-4 mb-6 pb-3 border-b border-white/[0.10]">
      <div className="flex items-center gap-2.5 min-w-0">
        {Icon && (
          <span className={`p-1.5 rounded-lg flex-shrink-0 ${accentStyle.pill}`}>
            <Icon className="w-5 h-5" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-white truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-gray-400 mt-0.5 truncate">{subtitle}</p>
          )}
        </div>
      </div>
      {linkTo && (
        <Link
          to={linkTo}
          className={`flex items-center gap-1 flex-shrink-0 text-sm font-semibold transition-colors duration-200 group ${accentStyle.link}`}
        >
          <span>{linkText}</span>
          <ChevronRightIcon className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-200" />
        </Link>
      )}
    </div>
  );
};

export default SectionHeader;
