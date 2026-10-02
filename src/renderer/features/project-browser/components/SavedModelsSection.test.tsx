// @vitest-environment jsdom
import { act } from 'react'
import ReactDOMClient from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SavedModelsSection from './SavedModelsSection'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const model = {
  model_id: 'm-1',
  name: 'DT model',
  algorithm: 'extratrees',
  target: 'DT',
  summary_json: null,
  created_at: null,
  updated_at: null,
}

describe('SavedModelsSection', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('lists saved models with their algorithm and opens on click', async () => {
    const onOpenModel = vi.fn()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = ReactDOMClient.createRoot(container)
    await act(async () => {
      root.render(
        <SavedModelsSection models={[model]} expanded selectedNode={null} onToggle={() => {}} onOpenModel={onOpenModel} />,
      )
    })

    expect(container.textContent).toContain('Saved Models')
    expect(container.textContent).toContain('DT model')
    expect(container.textContent).toContain('extratrees')

    const row = Array.from(container.querySelectorAll('button')).find((button) => button.textContent?.includes('DT model'))
    expect(row).toBeTruthy()
    await act(async () => {
      row?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(onOpenModel).toHaveBeenCalledWith(model)
  })
})
