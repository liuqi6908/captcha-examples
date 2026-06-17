import antfu from '@antfu/eslint-config'

export default antfu(
  {
    vue: true,
    react: true,
    typescript: true,
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '.pnpm-store/**',
    ],
  },
)
