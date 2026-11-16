// The parts of a parsed CSN model (flavor "parsed") that the rules read.

export interface Location {
  file?: string;
  line?: number;
  col?: number;
  endLine?: number;
  endCol?: number;
}

export interface CSN {
  definitions?: Record<string, Definition>;
  extensions?: Extension[];
}

export interface Definition {
  kind?: string;
  query?: Query;
  elements?: Record<string, Element>;
  $location?: Location;
  [annotation: `@${string}`]: unknown;
}

export interface Extension {
  annotate?: string;
  extend?: string;
  elements?: Record<string, Element>;
  $location?: Location;
  [annotation: `@${string}`]: unknown;
}

export interface Query {
  SELECT?: Select;
  SET?: { op?: string; args?: Query[] };
}

export interface Select {
  from?: Source;
  columns?: (Column | "*")[];
  groupBy?: Expression[];
  $location?: Location;
}

export interface Source {
  ref?: (string | { id: string })[];
  as?: string;
  join?: string;
  args?: Source[];
  SELECT?: Select;
}

export interface Expression {
  ref?: (string | { id: string })[];
  func?: string;
  args?: Expression[];
  xpr?: unknown[];
  val?: unknown;
  $location?: Location;
}

export interface Column extends Expression {
  as?: string;
  key?: boolean;
}

export interface Element {
  key?: boolean;
  notNull?: boolean;
  type?: unknown;
  $location?: Location;
}
