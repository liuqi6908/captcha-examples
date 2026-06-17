import { defineConfig } from 'vite'
import { loadRootCapEnv, rootEnvDir } from '../../shared/cap-env'
import { capVerifyPlugin } from '../../shared/cap-vite-plugin'

export default defineConfig(({ mode }) => {
  const env = loadRootCapEnv(mode)

  return {
    envDir: rootEnvDir,
    plugins: [
      capVerifyPlugin({ env }),
    ],
    server: {
      port: 5175,
      strictPort: true,
    },
    preview: {
      port: 6175,
      strictPort: true,
    },
  }
})
