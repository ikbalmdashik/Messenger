/** @type {import('next').NextConfig} */
const nextConfig = {
  // Production builds drop debug console.log calls
  // (errors and warnings are kept).
  compiler: {
    removeConsole:
      process.env.NODE_ENV === "production"
        ? { exclude: ["error", "warn"] }
        : false,
  },

  // Bundle only the icons / components actually used.
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "react-icons",
      "@radix-ui/themes",
      "framer-motion",
    ],
  },

  /*
   * Old /pages/... URLs (bookmarks, emailed links)
   * keep working.
   */
  async redirects() {
    return [
      { source: "/pages/home", destination: "/", permanent: true },
      { source: "/pages/auth/login", destination: "/login", permanent: true },
      // Registration is now "Create account" on the login page.
      { source: "/pages/auth/register", destination: "/login", permanent: true },
      { source: "/register", destination: "/login", permanent: true },
      { source: "/pages/chat", destination: "/chat", permanent: true },
      { source: "/pages/settings", destination: "/settings", permanent: true },
      { source: "/pages/validation/:token", destination: "/verify/:token", permanent: true },
      { source: "/pages/404", destination: "/404", permanent: true },
    ];
  },
};

export default nextConfig;
