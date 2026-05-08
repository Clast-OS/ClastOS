import React, { ReactElement } from 'react'
import { render, RenderOptions } from '@testing-library/react'

// You can add your providers here (Zustand, Theme, etc.)
// For now, it's a simple wrapper that can be extended.
const AllTheProviders = ({ children }: { children: React.ReactNode }) => {
  return (
    <>
      {children}
    </>
  )
}

const customRender = (
  ui: ReactElement,
  options?: Omit<RenderOptions, 'wrapper'>,
) => render(ui, { wrapper: AllTheProviders, ...options })

export * from '@testing-library/react'
export { customRender as render }
