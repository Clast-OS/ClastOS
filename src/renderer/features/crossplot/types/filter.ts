export interface CrossplotFilterCondition {
  operator: '>' | '<' | '>=' | '<=' | '=' | '!=' | 'between';
  value: number;
  value2?: number;
  logic: 'AND' | 'OR';
}

export interface CrossplotFilter {
  filterId: string;
  type: 'depth_range' | 'formation' | 'cluster' | 'curve_expression' | 'well';
  label: string; enabled: boolean; logic: 'AND' | 'OR'; inverted: boolean;
  color: string | null; depthFrom?: number; depthTo?: number; formationNames?: string[];
  clusterCurveId?: string; clusterIds?: number[]; expressionCurveId?: string;
  expressionCurveName?: string; expressionMeasurement?: string; conditions?: CrossplotFilterCondition[]; wellIds?: string[];
}
