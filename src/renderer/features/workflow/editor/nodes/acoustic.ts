import { AudioWaveform, Waves } from 'lucide-react'

import { openSonicLabForNode } from '../openSonicLab'
import type { WorkflowNodeRegistration } from './types'

/**
 * Acoustic formatting.
 *
 * Not a file picker: the DLIS is already loaded through the normal ClastOS
 * data path. The node resolves the loaded source from the well in scope and
 * detects the tool and waveform arrays before caching them.
 */
export const AcousticFormatNode: WorkflowNodeRegistration = {
  type: 'acoustic_format',
  displayName: 'Acoustic Formatter',
  description:
    'Format the sonic waveforms already loaded for the well in scope. Detects the acoustic tool and waveform channel, validates the array geometry, and caches the gather for STC.',
  icon: AudioWaveform,
  category: 'Computation',
  kind: 'compute',
  color: 'var(--color-accentColor)',
  inputs: [{ id: 'scope', name: 'Scope', type: 'scope', required: true, multiple: false }],
  outputs: [
    { id: 'waveform', name: 'Waveforms', type: 'acoustic_waveform', required: true, multiple: false },
    { id: 'summary', name: 'Format summary', type: 'run_summary', required: true, multiple: false },
  ],
  defaultConfig: {
    nodeLabel: 'Acoustic Formatter',
    channel: '',
    frame: '',
    depthChannel: '',
    sampleIntervalUs: 10,
    refReceiver: 6,
    forceReextract: false,
  },
  configFields: [
    {
      key: 'nodeLabel',
      label: 'Node label',
      type: 'text',
      helpText: 'Optional label shown on the canvas.',
      placeholder: 'Acoustic Formatter',
      required: false,
      defaultValue: 'Acoustic Formatter',
    },
    {
      key: 'channel',
      label: 'Waveform channel',
      type: 'text',
      helpText: 'Blank auto-selects the far-monopole WFA3_MONO. Set a channel only to override detection.',
      placeholder: 'auto (WFA3_MONO)',
      required: false,
      defaultValue: '',
    },
    {
      key: 'frame',
      label: 'Frame',
      type: 'text',
      helpText: 'Blank searches the DLIS for the frame that holds the waveform array.',
      placeholder: 'auto',
      required: false,
      defaultValue: '',
    },
    {
      key: 'depthChannel',
      label: 'Depth channel',
      type: 'text',
      helpText: 'Empty uses the frame index channel.',
      placeholder: 'auto (TDEP)',
      required: false,
      defaultValue: '',
    },
    {
      key: 'sampleIntervalUs',
      label: 'Sample interval (us)',
      type: 'number',
      helpText: 'Waveform digitising interval. SonicScanner monopole is 10 us.',
      placeholder: '10',
      required: true,
      defaultValue: 10,
    },
    {
      key: 'refReceiver',
      label: 'Reference receiver',
      type: 'number',
      helpText: 'Zero-based receiver used as the depth anchor; R7 is index 6.',
      placeholder: '6',
      required: true,
      defaultValue: 6,
    },
    {
      key: 'forceReextract',
      label: 'Re-extract even if cached',
      type: 'toggle',
      helpText: 'Off reuses the cache when the sha256, size, and mtime still match.',
      placeholder: null,
      required: false,
      defaultValue: false,
    },
  ],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: false },
  scopeHints: { autoAttachScope: true },
  onDoubleClick: ({ getWorkflow, nodeId }) => {
    openSonicLabForNode(getWorkflow(), nodeId)
  },
  defaultCanvasTemplate: null,
}

export const AcousticStcNode: WorkflowNodeRegistration = {
  type: 'acoustic_stc',
  displayName: 'Sonic STC',
  description:
    'Slowness-time coherence on sonic gathers. Receiver mode averages seven subarrays; transmitter mode stacks a ±3 shot window. Writes versioned STC_P_*/STC_S_* curves.',
  icon: Waves,
  category: 'Computation',
  kind: 'compute',
  color: 'var(--color-accentColor)',
  inputs: [{ id: 'waveform', name: 'Waveforms', type: 'acoustic_waveform', required: true, multiple: false }],
  outputs: [
    { id: 'slowness', name: 'P slowness', type: 'curve_float', required: true, multiple: false },
    { id: 'coherence', name: 'P coherence', type: 'curve_float', required: false, multiple: false },
    { id: 'projection', name: 'STC map', type: 'acoustic_map', required: false, multiple: false },
    { id: 'summary', name: 'Run summary', type: 'run_summary', required: true, multiple: false },
  ],
  defaultConfig: {
    nodeLabel: 'Sonic STC',
    mode: 'RT',
    cohThr: 0.35,
    pLo: 40,
    pHi: 200,
    sLo: 200,
    sHi: 500,
    winUs: 351,
    execution: 'async',
    curveName: '',
    writeEnabled: true,
    depthMin: null,
    depthMax: null,
  },
  configFields: [
    {
      key: 'nodeLabel',
      label: 'Node label',
      type: 'text',
      helpText: 'Optional label shown on the canvas.',
      placeholder: 'Sonic STC',
      required: false,
      defaultValue: 'Sonic STC',
    },
    {
      key: 'mode',
      label: 'Mode',
      type: 'select',
      helpText:
        'Receiver averages subarrays referenced to R1; transmitter stacks a ±3 depth window. RT runs both for cross-checking.',
      placeholder: null,
      required: true,
      defaultValue: 'RT',
      options: [
        { label: 'Receiver + transmitter', value: 'RT' },
        { label: 'Receiver only', value: 'R' },
        { label: 'Transmitter only', value: 'T' },
      ],
    },
    {
      key: 'cohThr',
      label: 'Coherence threshold',
      type: 'number',
      helpText: 'Picks below this coherence are gap-filled and counted as weak.',
      placeholder: '0.35',
      required: true,
      defaultValue: 0.35,
    },
    {
      key: 'pLo',
      label: 'P band low (us/ft)',
      type: 'number',
      helpText: 'Lower bound of the compressional search band.',
      placeholder: '40',
      required: true,
      defaultValue: 40,
    },
    {
      key: 'pHi',
      label: 'P band high (us/ft)',
      type: 'number',
      helpText: 'Upper bound of the compressional search band.',
      placeholder: '200',
      required: true,
      defaultValue: 200,
    },
    {
      key: 'sLo',
      label: 'S band low (us/ft)',
      type: 'number',
      helpText: 'Lower bound of the shear search band.',
      placeholder: '200',
      required: true,
      defaultValue: 200,
    },
    {
      key: 'sHi',
      label: 'S band high (us/ft)',
      type: 'number',
      helpText: 'Upper bound of the shear search band.',
      placeholder: '500',
      required: true,
      defaultValue: 500,
    },
    {
      key: 'winUs',
      label: 'Window (us)',
      type: 'number',
      helpText: 'STC window length. Default 351 us is 35 samples at 10 us.',
      placeholder: '351',
      required: true,
      defaultValue: 351,
    },
    {
      key: 'execution',
      label: 'Execution',
      type: 'select',
      helpText:
        'Async queues the run and returns a handle. Use sync when a downstream node must read the curve in the same run.',
      placeholder: null,
      required: true,
      defaultValue: 'async',
      options: [
        { label: 'Async (background job)', value: 'async' },
        { label: 'Sync (block this run)', value: 'sync' },
      ],
    },
    {
      key: 'depthMin',
      label: 'Depth from (m)',
      type: 'number',
      helpText: 'Empty processes the whole log.',
      placeholder: 'all',
      required: false,
      defaultValue: null,
    },
    {
      key: 'depthMax',
      label: 'Depth to (m)',
      type: 'number',
      helpText: 'Empty processes to the bottom of the log.',
      placeholder: 'all',
      required: false,
      defaultValue: null,
    },
  ],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: true },
  onDoubleClick: ({ getWorkflow, nodeId }) => {
    openSonicLabForNode(getWorkflow(), nodeId)
  },
  defaultCanvasTemplate: null,
}
