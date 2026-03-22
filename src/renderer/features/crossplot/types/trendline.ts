export type CrossplotSelectionTool = 'pan' | 'box' | 'brush' | 'polygon' | 'lasso';

export interface CrossplotGroup {
  groupId: string;
  name: string;
  depths: string[];
  color: string;
  visible: boolean;
}

export interface CrossplotTrendline {
  trendlineId: string; label: string; type: string; algorithm?: string; degree?: number;
  applyTo: 'all' | 'filtered' | 'selection' | string; visible: boolean; color: string;
  r2?: number; rmse?: number; cvR2Mean?: number | null; equationStr?: string;
  curvePoints?: { x: number; y: number }[]; ciUpper?: { x: number; y: number }[];
  ciLower?: { x: number; y: number }[]; workflowInstanceId?: string | null;
}
