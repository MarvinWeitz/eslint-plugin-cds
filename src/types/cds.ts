// The parts of a parsed CSN model (flavor "parsed") that the rules read.

export interface Location {
  file?: string;
  line?: number;
  col?: number;
  endLine?: number;
  endCol?: number;
}

export interface CSN {
  requires?: string[];
  definitions?: Record<string, Definition>;
  extensions?: Extension[];
}

/** An entity, aspect, type or other definition. As a type, it has the properties of an element. */
export interface Definition extends Element {
  kind?: string;
  query?: Query;
  projection?: Select;
  includes?: string[];
}

export interface Extension {
  annotate?: string;
  extend?: string;
  includes?: string[];
  elements?: Record<string, Element>;
  columns?: (Column | "*")[];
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
  excluding?: string[];
  mixin?: Record<string, Element>;
  where?: Xpr;
  groupBy?: Expression[];
  $location?: Location;
}

export interface Source {
  ref?: Ref;
  as?: string;
  join?: string;
  args?: Source[];
  SELECT?: Select;
}

/** A path such as `author[role = 'editor'].name`. A segment with a filter is an object. */
export type Ref = RefSegment[];
export type RefSegment = string | { id: string; where?: Xpr };

/** The operands and operators of an expression, such as `[{ref: ["a"]}, "=", {val: 1}]`. */
export type Xpr = (Expression | string)[];

export interface Expression {
  ref?: Ref;
  /** The `ref` is a parameter of the view, like `:year`. */
  param?: boolean;
  func?: string;
  args?: (Expression | string)[] | Record<string, Expression>;
  xpr?: Xpr;
  list?: Expression[];
  val?: unknown;
  SELECT?: Select;
  SET?: unknown;
  $location?: Location;
}

export interface Column extends Expression {
  as?: string;
  key?: boolean;
  virtual?: boolean;
  cast?: Element;
  inline?: (Column | "*")[];
  expand?: (Column | "*")[];
}

export interface Element {
  /** `extend` on a structured element that an `extend` statement adds elements to. */
  kind?: string;
  key?: boolean;
  notNull?: boolean;
  virtual?: boolean;
  /** The name of a type, or a path for `type of`. */
  type?: string | { ref: string[] };
  length?: number;
  /** A calculated element. */
  value?: { stored?: boolean };
  cardinality?: { max?: number | "*" };
  /** A name, or the elements of an inline aspect in `Composition of many { … }`. */
  target?: string | { elements?: Record<string, Element> };
  targetAspect?: string | { elements?: Record<string, Element> };
  on?: Xpr;
  /** The explicit foreign keys of an association. */
  keys?: { ref: Ref; as?: string }[];
  items?: Element;
  elements?: Record<string, Element>;
  $location?: Location;
  [annotation: `@${string}`]: unknown;
}
