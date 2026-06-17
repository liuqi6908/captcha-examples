/// <reference types="vite/client" />

import type { CapWidget } from 'cap-widget'
import type React from 'react'

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'cap-widget': React.DetailedHTMLProps<React.HTMLAttributes<CapWidget>, CapWidget> & {
        'required'?: boolean | ''
        'data-cap-api-endpoint'?: string
        'data-cap-lang'?: string
      }
    }
  }
}
