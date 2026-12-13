/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    // Transformers.js corre no browser (Web Worker). Estes módulos são
    // apenas para Node e não devem entrar no bundle do cliente.
    config.resolve.alias = {
      ...config.resolve.alias,
      sharp$: false,
      "onnxruntime-node$": false,
    };
    return config;
  },
};

export default nextConfig;
