const Loader = ({ size = 'md', fullScreen = false }) => {
  const sizes = {
    sm: 'w-6 h-6 border-2',
    md: 'w-12 h-12 border-[3px]',
    lg: 'w-16 h-16 border-4',
    xl: 'w-24 h-24 border-4',
  };

  const sizeClass = sizes[size] || sizes.md;

  const loader = (
    <div className="flex flex-col items-center justify-center space-y-4">
      <div className="relative flex items-center justify-center">
        <div className={`${sizeClass} border-white/10 rounded-full`} />
        <div
          className={`absolute inset-0 ${sizeClass} border-primary border-t-transparent rounded-full animate-spin shadow-glow-sm`}
        />
      </div>
      <p className="text-gray-400 text-sm font-medium tracking-wide animate-pulse">
        Loading...
      </p>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 bg-dark-100/95 backdrop-blur-sm flex items-center justify-center z-50">
        {loader}
      </div>
    );
  }

  return <div className="flex items-center justify-center py-12">{loader}</div>;
};

export default Loader;
