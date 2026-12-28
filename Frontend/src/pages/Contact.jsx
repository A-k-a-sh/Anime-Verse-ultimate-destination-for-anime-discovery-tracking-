import { useState, useRef, useEffect } from 'react';
import { 
  EnvelopeIcon, 
  MapPinIcon,
  ChatBubbleLeftRightIcon 
} from '@heroicons/react/24/outline';

const Contact = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: ''
  });
  const [submitted, setSubmitted] = useState(false);
  const submitTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (submitTimerRef.current) clearTimeout(submitTimerRef.current);
    };
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    // In a real app, this would send to a backend
    console.log('Contact form submitted:', formData);
    setSubmitted(true);
    if (submitTimerRef.current) clearTimeout(submitTimerRef.current);
    submitTimerRef.current = setTimeout(() => {
      setSubmitted(false);
      setFormData({ name: '', email: '', subject: '', message: '' });
    }, 3000);
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  return (
    <div className="relative min-h-screen py-12 overflow-x-clip">
      {/* Ambient Glow Backdrop */}
      <div className="w-[26rem] h-[26rem] bg-primary/12 rounded-full blur-[140px] pointer-events-none absolute top-0 right-1/4 -z-10" />
      <div className="w-96 h-96 bg-secondary/10 rounded-full blur-[140px] pointer-events-none absolute top-48 left-1/4 -z-10" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-12 py-8 rounded-3xl bg-[radial-gradient(#ffffff10_1px,transparent_1px)] [background-size:24px_24px]">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/15 border border-primary/25 text-primary text-xs font-extrabold uppercase tracking-wider mb-5">
            <EnvelopeIcon className="w-4 h-4" />
            <span>Support</span>
          </div>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-display font-black tracking-tight text-white mb-4">
            Get in <span className="text-gradient">Touch</span>
          </h1>
          <p className="text-lg sm:text-xl text-gray-400 max-w-2xl mx-auto leading-relaxed">
            Have a question or feedback? We'd love to hear from you. Send us a message and we'll respond as soon as possible.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
          {/* Contact Info Cards */}
          <div className="group bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] hover:border-primary/40 hover:-translate-y-1 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6 text-center transition-all duration-300">
            <span className="inline-flex p-3 rounded-xl bg-primary/15 border border-primary/20 text-primary mb-4">
              <EnvelopeIcon className="w-7 h-7" />
            </span>
            <h3 className="text-lg font-display font-bold text-white mb-1.5">Email Us</h3>
            <p className="text-gray-400 text-sm">support@animeverse.com</p>
          </div>

          <div className="group bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] hover:border-secondary/40 hover:-translate-y-1 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6 text-center transition-all duration-300">
            <span className="inline-flex p-3 rounded-xl bg-secondary/15 border border-secondary/20 text-secondary mb-4">
              <ChatBubbleLeftRightIcon className="w-7 h-7" />
            </span>
            <h3 className="text-lg font-display font-bold text-white mb-1.5">Live Chat</h3>
            <p className="text-gray-400 text-sm">Available 24/7</p>
          </div>

          <div className="group bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] hover:border-primary/40 hover:-translate-y-1 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-6 text-center transition-all duration-300">
            <span className="inline-flex p-3 rounded-xl bg-primary/15 border border-primary/20 text-primary mb-4">
              <MapPinIcon className="w-7 h-7" />
            </span>
            <h3 className="text-lg font-display font-bold text-white mb-1.5">Location</h3>
            <p className="text-gray-400 text-sm">Global Service</p>
          </div>
        </div>

        {/* Contact Form */}
        <div className="relative overflow-hidden max-w-3xl mx-auto bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] p-8">
          <div className="absolute top-0 inset-x-10 h-[1px] bg-gradient-to-r from-transparent via-primary/35 to-transparent pointer-events-none" />
          <h2 className="text-2xl font-display font-bold text-white mb-6 pb-3 border-b border-white/10">
            Send us a Message
          </h2>
          
          {submitted && (
            <div className="mb-6 p-4 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-emerald-300 text-sm font-medium backdrop-blur-sm">
              ✓ Thank you! Your message has been sent successfully. We'll get back to you soon.
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-gray-300 mb-2">
                  Name *
                </label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  required
                  className="w-full bg-white/[0.05] border border-white/[0.10] rounded-xl px-4 py-3 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-all"
                  placeholder="Your name"
                />
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-300 mb-2">
                  Email *
                </label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  className="w-full bg-white/[0.05] border border-white/[0.10] rounded-xl px-4 py-3 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-all"
                  placeholder="your@email.com"
                />
              </div>
            </div>

            <div>
              <label htmlFor="subject" className="block text-sm font-medium text-gray-300 mb-2">
                Subject *
              </label>
              <input
                type="text"
                id="subject"
                name="subject"
                value={formData.subject}
                onChange={handleChange}
                required
                className="w-full bg-white/[0.05] border border-white/[0.10] rounded-xl px-4 py-3 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-all"
                placeholder="How can we help?"
              />
            </div>

            <div>
              <label htmlFor="message" className="block text-sm font-medium text-gray-300 mb-2">
                Message *
              </label>
              <textarea
                id="message"
                name="message"
                value={formData.message}
                onChange={handleChange}
                required
                rows={6}
                className="w-full bg-white/[0.05] border border-white/[0.10] rounded-xl px-4 py-3 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-all resize-none"
                placeholder="Tell us more about your inquiry..."
              />
            </div>

            <button
              type="submit"
              className="w-full px-6 py-3.5 bg-gradient-to-r from-primary to-secondary text-white font-bold text-sm rounded-xl shadow-lg hover:shadow-glow-md transform hover:scale-[1.01] active:scale-[0.99] transition-all duration-200"
            >
              Send Message
            </button>
          </form>
        </div>

        {/* FAQ Section */}
        <div className="mt-16 max-w-3xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-white mb-8 text-center">
            Frequently Asked Questions
          </h2>
          <div className="space-y-4">
            {[
              {
                q: 'How do I create an account?',
                a: 'Click the "Sign Up" button in the navigation bar and fill in your details. It\'s completely free!'
              },
              {
                q: 'Is AnimeVerse free to use?',
                a: 'Yes! AnimeVerse is completely free. We believe anime discovery should be accessible to everyone.'
              },
              {
                q: 'Where does the anime data come from?',
                a: 'We use the Jikan API which provides data from MyAnimeList, ensuring accurate and up-to-date information.'
              },
              {
                q: 'Can I suggest new features?',
                a: 'Absolutely! We love hearing from our users. Use the contact form above to share your ideas.'
              }
            ].map((faq, index) => (
              <div
                key={index}
                className="bg-[#141728]/60 backdrop-blur-xl rounded-2xl border border-white/[0.12] hover:border-white/[0.15] p-6 shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors"
              >
                <h3 className="text-lg font-display font-semibold text-white mb-2">{faq.q}</h3>
                <p className="text-gray-400 text-sm leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Contact;
