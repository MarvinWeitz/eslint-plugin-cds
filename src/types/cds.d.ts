// Type definitions for CDS
export interface CSN {
  definitions?: Record<string, Definition>;
  [key: string]: any;
}

interface Definition {
  kind?: string;
  query?: Query;
  elements?: Record<string, Element>;
  [key: string]: any;
}

interface Query {
  SELECT?: SelectClause;
  [key: string]: any;
}

interface SelectClause {
  from?: any;
  columns?: Column[];
  groupBy?: GroupByItem[];
  [key: string]: any;
}

export interface Column {
  ref?: string | string[];
  as?: string;
  key?: boolean;
  func?: string;
  args?: any[];
  [key: string]: any;
}

interface GroupByItem {
  ref?: string | string[];
  [key: string]: any;
}

interface Element {
  type?: string;
  key?: boolean;
  [key: string]: any;
}
