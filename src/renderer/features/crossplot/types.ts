export interface CanvasTheme {
    id: string;
    name: string;
    background: string;
    gridLines: string;
    wellPalette: string[];      // 8 distinct colors
    gammaRay: string;
    bulkDensity: string;
    neutronPorosity: string;
    deepResistivity: string;
    mediumResistivity: string;
    shallowResistivity: string;
    sonic: string;
    caliper: string;
    fluidOil: string;
    fluidGas: string;
    fluidWater: string;
    fluidTransition: string;
    sandstone: string;
    limestone: string;
    dolomite: string;
    selection: string;
    depthBand: string;
    agentPurple: '#8B5CF6';     // LOCKED — never changes in any theme
}
