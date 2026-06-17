import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { loadRootCapEnv, rootEnvDir } from '../../shared/cap-env'
import { capVerifyPlugin } from '../../shared/cap-vite-plugin'

export default defineConfig(({ mode }) => {
  const env = loadRootCapEnv(mode)

  return {
    envDir: rootEnvDir,
    plugins: [
      react(),
      capVerifyPlugin({ env }),
    ],
    server: {
      port: 5173,
      strictPort: true,
    },
    preview: {
      port: 6173,
      strictPort: true,
    },
  }
})
