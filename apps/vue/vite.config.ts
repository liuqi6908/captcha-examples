import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { loadRootCapEnv, rootEnvDir } from '../../shared/cap-env'
import { capVerifyPlugin } from '../../shared/cap-vite-plugin'

export default defineConfig(({ mode }) => {
  const env = loadRootCapEnv(mode)

  return {
    envDir: rootEnvDir,
    plugins: [
      vue({
        template: {
          compilerOptions: {
            isCustomElement: tag => tag.startsWith('cap-'),
          },
        },
      }),
      capVerifyPlugin({ env }),
    ],
    server: {
      port: 5174,
      strictPort: true,
    },
    preview: {
      port: 6174,
      strictPort: true,
    },
  }
})
