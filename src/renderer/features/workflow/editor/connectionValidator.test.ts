import { describe, expect, it } from 'vitest'
import { validateConnection } from './connectionValidator'

describe('validateConnection', () => {
  it('accepts scope output on the vshale scope port', () => {
    expect(validateConnection('scope', 'scope', 'vshale', 'scope')).toEqual({
      valid: true,
      reason: null,
    })
  })

  it('accepts scope list output on the vshale scope port', () => {
    expect(validateConnection('scope', 'wells', 'vshale', 'scope')).toEqual({
      valid: true,
      reason: null,
    })
  })

  it('rejects run summary to scope', () => {
    expect(validateConnection('vshale', 'summary', 'vshale', 'scope')).toEqual({
      valid: false,
      reason: 'Cannot connect run_summary to scope',
    })
  })

  it('accepts curve outputs on crossplot axis ports', () => {
    expect(validateConnection('vshale', 'result', 'plot_crossplot', 'x')).toEqual({
      valid: true,
      reason: null,
    })
    expect(validateConnection('vshale', 'result', 'plot_crossplot', 'y')).toEqual({
      valid: true,
      reason: null,
    })
  })

  it('accepts scope outputs on crossplot axis ports', () => {
    expect(validateConnection('scope', 'scope', 'plot_crossplot', 'x')).toEqual({
      valid: true,
      reason: null,
    })
  })

  it('accepts curve outputs on pickett plot axis ports', () => {
    expect(validateConnection('vshale', 'result', 'plot_pickett', 'x')).toEqual({
      valid: true,
      reason: null,
    })
    expect(validateConnection('vshale', 'result', 'plot_pickett', 'y')).toEqual({
      valid: true,
      reason: null,
    })
  })

  it('rejects scope lists on crossplot axis ports because they have no curve identity', () => {
    expect(validateConnection('scope', 'wells', 'plot_crossplot', 'y')).toEqual({
      valid: false,
      reason: 'Cannot connect scope_list to crossplot Y curve',
    })
  })

  it('accepts the train model output on the predict model port', () => {
    expect(validateConnection('ml_train_regressor', 'model', 'ml_predict', 'model')).toEqual({
      valid: true,
      reason: null,
    })
  })

  it('rejects model output on a scope port', () => {
    expect(validateConnection('ml_train_regressor', 'model', 'ml_predict', 'scope')).toEqual({
      valid: false,
      reason: 'Cannot connect model to scope',
    })
  })

  it('rejects raw scope on the train scope port (QC gate)', () => {
    expect(validateConnection('scope', 'scope', 'ml_train_regressor', 'scope')).toEqual({
      valid: false,
      reason: 'Connect the QC Audit clean_scope output instead of the raw scope — Train and Benchmark require the QC split plan for leak-free fitting',
    })
  })

  it('rejects raw scope on the benchmark scope port (QC gate)', () => {
    expect(validateConnection('scope', 'scope', 'ml_model_benchmark', 'scope')).toEqual({
      valid: false,
      reason: 'Connect the QC Audit clean_scope output instead of the raw scope — Train and Benchmark require the QC split plan for leak-free fitting',
    })
  })

  it('accepts QC clean_scope on the train and benchmark scope ports', () => {
    expect(validateConnection('ml_qc_audit', 'clean_scope', 'ml_train_regressor', 'scope')).toEqual({
      valid: true,
      reason: null,
    })
    expect(validateConnection('ml_qc_audit', 'clean_scope', 'ml_model_benchmark', 'scope')).toEqual({
      valid: true,
      reason: null,
    })
  })

  it('still accepts raw scope on the predict scope port', () => {
    expect(validateConnection('scope', 'scope', 'ml_predict', 'scope')).toEqual({
      valid: true,
      reason: null,
    })
  })

  it('accepts the benchmark ranking on the train benchmark port', () => {
    expect(validateConnection('ml_model_benchmark', 'summary', 'ml_train_regressor', 'benchmark')).toEqual({
      valid: true,
      reason: null,
    })
  })

  it('accepts scope on the physics prior scope port', () => {
    expect(validateConnection('scope', 'scope', 'physics_prior', 'scope')).toEqual({
      valid: true,
      reason: null,
    })
  })
})
