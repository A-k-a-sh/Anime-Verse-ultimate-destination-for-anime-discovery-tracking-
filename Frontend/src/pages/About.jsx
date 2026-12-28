import { Link } from 'react-router-dom';
import { 
  HeartIcon, 
  RocketLaunchIcon, 
  UserGroupIcon,
  SparklesIcon 
} from '@heroicons/react/24/outline';

const About = () => {
  const features = [
    {
      icon: RocketLaunchIcon,
      title: 'Discover New Anime',
      description: 'Explore thousands of anime titles with our powerful search and filtering system. Find your next favorite series effortlessly.'
    },
    {
      icon: HeartIcon,
      title: 'Track Your Progress',
      description: 'Keep track of what you\'re watching, completed series, and your plan-to-watch list. Never lose track of your anime journey.'
    },
    {
      icon: UserGroupIcon,
      title: 'Join the Community',
      description: 'Share your thoughts, read reviews, and connect with fellow anime enthusiasts from around the world.'
    },
    {
      icon: SparklesIcon,
      title: 'Personalized Recommendations',
      description: 'Get tailored anime recommendations based on your watch history and preferences. Discover hidden gems you\'ll love.'
    }
  ];

  return (
    <div className="relative min-h-screen py-12 overflow-x-clip">
      {/* Ambient Glow Backdrop */}
      <div className="w-[26rem] h-[26rem] bg-primary/12 rounded-full blur-[140px] pointer-events-none absolute top-0 left-1/4 -z-10" />
      <div className="w-96 h-96 bg-secondary/10 rounded-full blur-[140px] pointer-events-none absolute top-40 right-1/4 -z-10" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Hero Section */}
        <div className="text-center mb-14 py-8 rounded-3xl bg-[radial-gradient(#ffffff10_1px,transparent_1px)] [background-size:24px_24px]">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/15 border border-primary/25 text-primary text-xs font-extrabold uppercase tracking-wider mb-5">
            <SparklesIcon className="w-4 h-4" />
            <span>Our Mission</span>
          </div>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-display font-black tracking-tight text-white mb-4">
            About <span className="text-gradient">AnimeVerse</span>
          </h1>
          <p className="text-lg sm:text-xl text-gray-400 max-w-3xl mx-auto leading-relaxed">
            Your ultimate destination for anime discovery, tracking, and community engagement.
          </p>
        </div>

        {/* Story Section */}
        <div className="relative overflow-hidden bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-8 mb-12">
          <div className="absolute top-0 inset-x-10 h-[1px] bg-gradient-to-r from-transparent via-primary/35 to-transparent pointer-events-none" />
          <div className="flex items-center gap-3 mb-6 pb-3 border-b border-white/10">
            <span className="p-2 rounded-xl bg-primary/15 text-primary">
              <HeartIcon className="w-5 h-5" />
            </span>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-white">Our Story</h2>
          </div>
          <div className="space-y-4 text-gray-300 leading-relaxed">
            <p>
              AnimeVerse was born from a passion for anime and a desire to create the perfect platform for fans to discover, track, and share their love for Japanese animation. We understand that finding your next favorite anime can be overwhelming with thousands of titles available.
            </p>
            <p>
              That's why we built AnimeVerse - a comprehensive platform that combines powerful discovery tools, intuitive tracking features, and a vibrant community all in one place. Whether you're a seasoned otaku or just starting your anime journey, AnimeVerse is designed to enhance your viewing experience.
            </p>
            <p>
              Powered by data from MyAnimeList, we provide accurate and up-to-date information on anime series, movies, and OVAs. Our goal is to make anime discovery as enjoyable as watching anime itself.
            </p>
          </div>
        </div>

        {/* Features Grid */}
        <div className="mb-12">
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-white mb-8 text-center">
            What We Offer
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {features.map((feature, index) => (
              <div 
                key={index}
                className="group bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] hover:border-primary/40 p-6 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] hover:-translate-y-1 hover:shadow-primary/10 transition-all duration-300"
              >
                <span className="inline-flex p-3 rounded-xl bg-primary/15 border border-primary/20 text-primary mb-4 group-hover:scale-105 transition-transform">
                  <feature.icon className="w-7 h-7" />
                </span>
                <h3 className="text-xl font-display font-bold text-white mb-2 group-hover:text-primary transition-colors">
                  {feature.title}
                </h3>
                <p className="text-gray-400 text-sm leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Stats Section */}
        <div className="bg-gradient-to-r from-primary/15 via-[#141728]/60 to-secondary/15 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-8 mb-12">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            <div>
              <div className="text-3xl sm:text-4xl font-display font-black text-primary mb-1.5">10K+</div>
              <p className="text-gray-300 text-sm font-medium">Anime Titles</p>
            </div>
            <div>
              <div className="text-3xl sm:text-4xl font-display font-black text-secondary mb-1.5">5K+</div>
              <p className="text-gray-300 text-sm font-medium">Manga Titles</p>
            </div>
            <div>
              <div className="text-3xl sm:text-4xl font-display font-black text-primary mb-1.5">24/7</div>
              <p className="text-gray-300 text-sm font-medium">Access</p>
            </div>
            <div>
              <div className="text-3xl sm:text-4xl font-display font-black text-secondary mb-1.5">100%</div>
              <p className="text-gray-300 text-sm font-medium">Free</p>
            </div>
          </div>
        </div>

        {/* CTA Section */}
        <div className="relative overflow-hidden text-center bg-[#141728]/60 backdrop-blur-xl rounded-3xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-10 sm:p-12">
          <div className="absolute top-0 inset-x-10 h-[1px] bg-gradient-to-r from-transparent via-primary/35 to-transparent pointer-events-none" />
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-white mb-4">
            Ready to Start Your Journey?
          </h2>
          <p className="text-gray-400 mb-8 max-w-2xl mx-auto text-sm sm:text-base">
            Join AnimeVerse today and discover your next favorite anime. Track your progress, get recommendations, and connect with the community.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <Link
              to="/register"
              className="px-8 py-3 bg-gradient-to-r from-primary to-secondary text-white font-bold text-sm rounded-xl shadow-lg hover:shadow-glow-md transform hover:scale-105 active:scale-95 transition-all duration-200"
            >
              Get Started
            </Link>
            <Link
              to="/browse"
              className="px-8 py-3 bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 hover:border-white/25 text-white font-semibold text-sm rounded-xl transition-all duration-200"
            >
              Browse Anime
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default About;
